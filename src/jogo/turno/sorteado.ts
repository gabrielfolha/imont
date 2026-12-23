import { catalogo } from '../../garagem/catalogo';
import { VAGAS, vagaDe } from '../../lugares/restaurante/vagas';
import { type CarroEscalado, type PedidoDoTurno, TURNOS, type TurnoEscalado } from './escala';
import { sorteio } from './frota';
import { ENQUANTO_ISSO, FREGUESES, type Fregues } from './fregueses';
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

/** Em que ordem os clientes aparecem: quem deixa o carro só volta depois de outro ter sido atendido, se há outro. */
function ordem(r: Sorte, dentro: readonly Fregues[], fora: readonly Fregues[]): { tipo: PedidoDoTurno['tipo']; quem: Fregues }[] {
  const fila: { tipo: PedidoDoTurno['tipo']; quem: Fregues }[] = [];
  const chegam = [...fora];
  const saem = [...dentro];
  let ultimo: Fregues | null = null;
  while (chegam.length || saem.length) {
    const podem = saem.filter((f) => f !== ultimo);
    const chega = chegam.length > 0 && (!podem.length || r() < 0.55);
    const quem = chega ? chegam.shift()! : um(r, podem.length ? podem : saem);
    if (chega) saem.push(quem);
    else saem.splice(saem.indexOf(quem), 1);
    fila.push({ tipo: chega ? 'guardar' : 'buscar', quem });
    ultimo = quem;
  }
  return fila;
}

/**
 * O turno de um dia qualquer, depois dos cinco primeiros: `n` é quantos dias ele já trabalhou, contando este. O mesmo dia e
 * a mesma semente dão sempre o mesmo turno. O movimento cresce nas primeiras semanas, e dia sim, dia não, alguém está preso
 * atrás de outro carro.
 */
export function turnoSorteado(n: number, semente: number): TurnoEscalado {
  const r = sorteio(semente * 131 + n * 17);
  const forca = Math.min(1, Math.max(0, (n - 6) / (CHEIO - 6)));
  const quantos = 3 + (forca > 0.3 ? 1 : 0) + (r() < forca * 0.6 ? 1 : 0);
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
  const pressa = 1 - 0.2 * forca;
  const pedidos = ordem(r, dentro, fora).map(({ tipo, quem: f }, i): PedidoDoTurno => {
    if (tipo === 'guardar') return { tipo, carro: f.id, fala: um(r, f.chega) };
    const calma = (onde.get(f) === preso && preso ? 180 : 120) * f.calma * pressa;
    return { tipo, carro: f.id, fala: um(r, f.pede), passou: i ? passou[i % passou.length]! : '', base: f.base, calma: Math.round(calma), limite: Math.round(calma * 2.7) };
  });
  const [nome, resumo] = um(r, NOMES);
  return { id: `dia-${n}`, nome, resumo, semente, vazias: livres, carros, pedidos };
}

/** O turno do dia de trabalho `n`: os cinco primeiros são contados, e daí para a frente cada um é sorteado. */
export const turnoDoDia = (n: number, semente: number): TurnoEscalado => TURNOS[n - 1] ?? turnoSorteado(n, semente);
