import { catalogo } from '../../garagem/catalogo';
import { VAGAS, vagaDe } from '../../lugares/restaurante/vagas';
import { type CarroEscalado, type Jantar, TURNOS, type TurnoEscalado } from './escala';
import { sorteio } from './frota';
import type { Cuidado } from './cuidado';
import { COM_CUIDADO, ENQUANTO_ISSO, FREGUESES, type Fregues } from './fregueses';
import { cabeNaVaga } from './patio';

/** Até este dia de trabalho o movimento cresce; depois, varia. */
const CHEIO = 16;
const NOMES: readonly (readonly [nome: string, resumo: string])[] = [
  ['Dia de rodízio', 'Ninguém sai com pressa. Até a hora em que sai.'],
  ['Reserva para trinta', 'O salão lotou, e o estacionamento foi junto.'],
  ['Prato do dia', 'O de sempre: um chega, outro sai, e o carro que você quer está lá no fundo.'],
  ['Aniversário na mesa 12', 'Vai ter parabéns, bolo e todo mundo indo embora ao mesmo tempo.'],
  ['Feijoada completa', 'Entram com fome e saem devagar. O carro, não.'],
  ['Mesa na janela', 'De lá se vê o estacionamento inteiro. Capriche.'],
  ['Couvert opcional', 'Gorjeta também é.'],
  ['A cozinha atrasou', 'Os clientes já chegam contando os minutos.'],
];

type Sorte = () => number;
const inteiro = (r: Sorte, de: number, ate: number): number => de + Math.floor(r() * (ate - de + 1));
const um = <T>(r: Sorte, l: readonly T[]): T => l[Math.floor(r() * l.length)]!;
const embaralhar = <T>(r: Sorte, l: readonly T[]): T[] => l.map((v) => ({ v, k: r() })).sort((a, b) => a.k - b.k).map(({ v }) => v);

const emCima = (id: string): boolean => Number(id) > 100;
/** As da fileira de trás: quem para nelas depende de quem para na frente. */
const DE_TRAS = VAGAS.filter(({ id }) => Number(id) >= 17 && Number(id) <= 22).map((v) => v.id);
const DA_FRENTE = VAGAS.filter(({ id }) => Number(id) >= 11 && Number(id) <= 16).map((v) => v.id);
/** Entre os pilares da fileira de trás só passa carro estreito. */
const cabeAtras = ({ modelo }: Fregues): boolean => catalogo.some(({ id, ficha }) => id === modelo && cabeNaVaga(ficha, vagaDe(DE_TRAS[0]!)));
const SOLTAS = VAGAS.filter(({ id }) => !DE_TRAS.includes(id) && !vagaDe(id).prende.length).map((v) => v.id);

/** Um cliente ao volante leva uns 15 s da esquina à faixa: chegando de tantos em tantos segundos, um já vê o outro parado. */
const QUASE_JUNTOS = [8, 14] as const;
/** Quanto se fica à mesa, em segundos; quem avisa que é rapidinho, e quem avisa que vai longe. */
const MESA = [290, 400] as const;
const RAPIDINHO = [250, 275] as const;
const VAI_LONGE = [430, 470] as const;

/**
 * Quando cada um chega, em ondas: o começo é calmo, com um ou dois, depois vêm dois ou três quase juntos, e quem sobrar
 * chega espalhado.
 */
function chegadas(r: Sorte, n: number, comeco: number): number[] {
  const horas = [comeco];
  if (n > 3) horas.push(comeco + inteiro(r, 70, 100));
  const pico = Math.min(3, n - horas.length);
  let t = horas.at(-1)! + inteiro(r, 80, 115);
  for (let i = 0; i < pico; i++) horas.push((t += i ? inteiro(r, ...QUASE_JUNTOS) : 0));
  while (horas.length < n) horas.push((t += inteiro(r, 60, 90)));
  return horas.slice(0, n);
}

interface Mesa {
  janta: number;
  pista?: 'rapido' | 'demora';
}

/**
 * Quanto cada um janta. Todos pedem a conta mais ou menos na mesma hora, perto do fim; mas dos que chegaram quase juntos um
 * é rapidinho e outro vai longe, e avisam: é por aí que se escolhe quem fica na frente de quem.
 */
function jantas(r: Sorte, horas: readonly number[]): Mesa[] {
  const saida = (horas.at(-1) ?? 0) + inteiro(r, 300, 360);
  const mesas = horas.map((h, i): Mesa => ({ janta: Math.min(MESA[1], Math.max(MESA[0], i ? saida - h + inteiro(r, -25, 25) : inteiro(r, 290, 370))) }));
  const juntos = embaralhar(r, horas.flatMap((h, i) => (horas.some((o, k) => k !== i && Math.abs(o - h) <= QUASE_JUNTOS[1]) ? [i] : [])));
  const [ligeiro, folgado] = juntos;
  if (ligeiro !== undefined) mesas[ligeiro] = { janta: inteiro(r, ...RAPIDINHO), pista: 'rapido' };
  if (folgado !== undefined) mesas[folgado] = { janta: inteiro(r, ...VAI_LONGE), pista: 'demora' };
  return mesas;
}

/**
 * O turno de um dia qualquer, depois dos cinco primeiros: `n` é quantos dias ele já trabalhou, contando este. O mesmo dia e
 * a mesma semente dão sempre o mesmo turno. O movimento cresce nas primeiras semanas, e dia sim, dia não, alguém está preso
 * atrás de outro carro.
 */
export function turnoSorteado(n: number, semente: number): TurnoEscalado {
  const r = sorteio(semente * 131 + n * 17);
  const forca = Math.min(1, Math.max(0, (n - 6) / (CHEIO - 6)));
  const quantos = 4 + (forca > 0.3 ? 1 : 0) + (r() < forca * 0.6 ? 1 : 0);
  const quem = embaralhar(r, FREGUESES).slice(0, quantos);
  const jaDentro = inteiro(r, 1, 2);
  const preso = n % 2 === 0 ? um(r, DE_TRAS) : null;
  // o primeiro é o que vai estar preso
  if (preso && !cabeAtras(quem[0]!)) quem.push(...quem.splice(0, quem.findIndex(cabeAtras)));
  const [dentro, fora] = [quem.slice(0, jaDentro), quem.slice(jaDentro)];

  const vagas = embaralhar(r, SOLTAS);
  const onde = new Map(dentro.map((f, i) => [f, i === 0 && preso ? preso : vagas.pop()!]));
  // cada um que chega precisa de onde ficar, e sobra lugar para quem for tirar um carro da frente do outro
  const sobra = fora.length + 2 + Math.round((1 - forca) * 7);
  const livres = vagas.splice(0, sobra);
  // pelo menos uma em cada andar: nem todo mundo quer enfrentar a rampa, e nem sempre dá para fugir dela
  for (const [falta, onde] of [[(id: string) => !emCima(id), 'embaixo'], [emCima, 'em cima']] as const) {
    if (livres.some(falta)) continue;
    const outra = vagas.findIndex(falta);
    if (outra < 0) throw new Error(`Não há vaga ${onde}`);
    livres[onde === 'embaixo' ? 0 : 1] = vagas[outra]!;
  }
  // uma tentação: vaga fácil, na cara, que tranca quem está atrás
  if (r() < 0.6) livres.push(um(r, DA_FRENTE.filter((id) => !preso || !vagaDe(id).prende.includes(preso))));

  const carros: CarroEscalado[] = quem.map((f) => ({ id: f.id, dono: f.dono, cor: f.cor, modelo: f.modelo, vaga: onde.get(f) ?? null }));
  const passou = embaralhar(r, ENQUANTO_ISSO);
  const pressa = 1 - 0.15 * forca;
  // quem está preso pede logo no começo, e o primeiro a chegar dá tempo de resolver isso
  const horas = chegadas(r, fora.length, preso ? inteiro(r, 100, 130) : 3);
  const mesa = jantas(r, horas);
  // um dos que não disseram quanto demoram pede um cuidado com o carro; sombra, só se há vaga no térreo
  const calados = fora.flatMap((_, k) => (mesa[k]!.pista ? [] : [k]));
  const cuidadoso = r() < 0.75 && calados.length ? um(r, calados) : -1;
  const cuidado: Cuidado = r() < 0.5 && livres.filter((id) => !emCima(id)).length > 1 ? 'coberto' : 'macio';
  const diz = (f: Fregues, k: number): Pick<Jantar, 'entra' | 'pista' | 'cuidado' | 'janta'> => {
    const { janta, pista } = mesa[k]!;
    if (k === cuidadoso) return { janta, cuidado, entra: um(r, COM_CUIDADO[cuidado]) };
    return pista ? { janta, pista, entra: f.chega[pista] } : { janta, entra: um(r, f.chega.solto) };
  };
  const jantares = quem.map((f): Jantar => {
    const [i, k] = [dentro.indexOf(f), fora.indexOf(f)];
    const calma = Math.round(Math.max(60, (i === 0 && preso ? 130 : 95) * f.calma * pressa));
    const quando = i < 0 ? { chega: horas[k]!, ...diz(f, k) } : { chega: null, janta: i ? inteiro(r, 190, 250) : preso ? inteiro(r, 5, 15) : inteiro(r, 80, 120) };
    return { carro: f.id, ...quando, passou: passou[(i < 0 ? dentro.length + k : i) % passou.length]!, pede: um(r, f.pede), base: f.base, calma, limite: Math.round(calma * 3.6) };
  });
  const [nome, resumo] = um(r, NOMES);
  return { id: `dia-${n}`, nome, resumo, semente, vazias: livres, carros, jantares };
}

/** O turno do dia de trabalho `n`: os cinco primeiros são contados, e daí para a frente cada um é sorteado. */
export const turnoDoDia = (n: number, semente: number): TurnoEscalado => TURNOS[n - 1] ?? turnoSorteado(n, semente);
