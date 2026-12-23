import type { TipoVia } from '../real/formato';
import type { Enderecos, RuaInteira } from './enderecos';

/*
 * A busca do mapa: o que se escreve vira ruas e lugares. Não guarda nada do que foi escrito.
 */

/** Um lugar do jogo que se acha pelo nome. */
export interface LugarComNome {
  id: string;
  nome: string;
  rotulo: string;
}

export type Achado<L extends LugarComNome = LugarComNome> =
  | { lugar: L }
  | { rua: RuaInteira; /** Nulo se não foi escrito. */ numero: number | null };

const TIPOS: Record<string, string> = {
  rua: 'rua', r: 'rua', avenida: 'avenida', av: 'avenida', ave: 'avenida', travessa: 'travessa', tv: 'travessa', trav: 'travessa',
  rodovia: 'rodovia', rod: 'rodovia', estrada: 'estrada', estr: 'estrada', est: 'estrada', alameda: 'alameda', ladeira: 'ladeira',
};
const MIUDAS = new Set(['de', 'da', 'do', 'das', 'dos', 'e', 'a', 'o']);
const ABREVIADAS: Record<string, string> = {
  dr: 'doutor', dra: 'doutora', prof: 'professor', profa: 'professora', dep: 'deputado', ver: 'vereador', pref: 'prefeito', gov: 'governador', pres: 'presidente',
  mal: 'marechal', gen: 'general', cel: 'coronel', cap: 'capitao', ten: 'tenente', sgt: 'sargento', sto: 'santo', sta: 'santa', pe: 'padre', eng: 'engenheiro', sen: 'senador', pio: 'pioneiro',
};
const POR_EXTENSO = ['', 'um', 'dois', 'tres', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove', 'dez', 'onze', 'doze', 'treze', 'quatorze', 'quinze', 'dezesseis', 'dezessete', 'dezoito',
  'dezenove', 'vinte', 'vinteeum', 'vinteedois', 'vinteetres', 'vinteequatro', 'vinteecinco', 'vinteeseis', 'vinteesete', 'vinteeoito', 'vinteenove', 'trinta', 'trintaeum'];
/** Como mais se chama cada lugar do jogo. */
const APELIDOS: Record<string, string> = {
  casa: 'lar', restaurante: 'trabalho servico emprego', posto: 'gasolina combustivel abastecer', mercado: 'supermercado compras', farmacia: 'drogaria remedio', hospital: 'hospital medico',
  lavagem: 'lavar lavagem', borracharia: 'pneu borracheiro', carro: 'carro', 'conhecido:matriz': 'catedral',
};
/** Notas daqui em diante só saem com erro de letra. */
const ERRADO = 3;

/** Minúsculas, sem acento nem pontuação, em palavras. As datas ficam por extenso: "7 de setembro" e "sete de setembro" são a mesma rua. */
export function palavras(texto: string): string[] {
  const l = texto.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  return l.map((p, i) => (/^\d+$/.test(p) && l[i + 1] === 'de' && POR_EXTENSO[Number(p)]) || p);
}

/** O nome de uma rua sem o "Rua", que quase ninguém escreve. */
const separar = (l: readonly string[]): { tipo: string | null; nome: string[] } => {
  const tipo = TIPOS[l[0] ?? ''] ?? null;
  const nome = (tipo ? l.slice(1) : l).filter((p) => !MIUDAS.has(p));
  return { tipo, nome };
};

/** Quantas letras trocar, pôr, tirar ou inverter para uma palavra virar o começo da outra, e a outra inteira. */
export function letrasErradas(escrita: string, certa: string): { comeco: number; inteira: number } {
  let antes: number[] = [];
  let linha = Array.from({ length: certa.length + 1 }, (_, k) => k);
  for (let i = 1; i <= escrita.length; i++) {
    const nova = [i];
    for (let k = 1; k <= certa.length; k++) {
      let v = Math.min(nova[k - 1]! + 1, linha[k]! + 1, linha[k - 1]! + Number(escrita[i - 1] !== certa[k - 1]));
      if (i > 1 && k > 1 && escrita[i - 1] === certa[k - 2] && escrita[i - 2] === certa[k - 1]) v = Math.min(v, antes[k - 2]! + 1);
      nova.push(v);
    }
    [antes, linha] = [linha, nova];
  }
  return { comeco: Math.min(...linha), inteira: linha.at(-1)! };
}

/** Quanto uma palavra escrita se afasta de uma do nome; infinito se não tem nada a ver. */
function afastada(escrita: string, certa: string): number {
  if (escrita === certa || ABREVIADAS[escrita] === certa || POR_EXTENSO[Number(escrita)] === certa) return 0;
  if (certa.startsWith(escrita)) return 0.6;
  if (escrita.length >= 3 && certa.includes(escrita)) return 1.5;
  const folga = /\d/.test(escrita) ? 0 : escrita.length >= 8 ? 2 : escrita.length >= 4 ? 1 : 0;
  if (!folga) return Infinity;
  const { comeco, inteira } = letrasErradas(escrita, certa);
  return Math.min(inteira <= folga ? ERRADO + inteira : Infinity, comeco <= folga ? ERRADO + 0.5 + comeco : Infinity);
}

/** Quanto o que se escreveu se afasta de um nome. Toda palavra escrita precisa estar nele. */
function nota(escritas: readonly string[], nome: readonly string[]): number {
  let [soma, pior] = [0, 0];
  for (const e of escritas) {
    const v = Math.min(...nome.map((n) => afastada(e, n)));
    soma += v;
    pior = Math.max(pior, v);
  }
  // "patobranco" também acha "Pato Branco"
  const [junta, junto] = [escritas.join(''), nome.join('')];
  if (pior >= ERRADO && junta.length >= 4 && junto.includes(junta)) return 1.5;
  if (soma === Infinity) return Infinity;
  const primeira = afastada(escritas[0]!, nome[0]!) < 1 ? 0 : 0.3;
  return (pior >= ERRADO ? ERRADO : 0) + soma / escritas.length + primeira + (nome.length - escritas.length) * 0.05;
}

/** "Tupi, 1200", "tupi nº 1200", "tupi 1200": o número da casa é o que vem no fim. */
export function separarNumero(texto: string): { escritas: string[]; numero: number | null } {
  const l = palavras(texto);
  const ultima = l.at(-1) ?? '';
  if (l.length < 2 || !/^\d{1,5}$/.test(ultima) || !Number(ultima)) return { escritas: l, numero: null };
  const resto = l.slice(0, -1);
  if (resto.length > 1 && /^(n|no|num|numero)$/.test(resto.at(-1)!)) resto.pop();
  return { escritas: resto, numero: Number(ultima) };
}

const PESO: Record<TipoVia, number> = { avenida: 0, rodovia: 0.02, coletora: 0.02, rua: 0.04, servico: 0.1 };

/** Acha ruas e lugares pelo que se escreve, com pouca letra ou com letra trocada. */
export class Busca {
  private readonly ruas: { nome: string; tipo: string | null; palavras: string[] }[];

  constructor(private readonly enderecos: Enderecos) {
    this.ruas = [...enderecos.nomes].map((nome) => {
      const { tipo, nome: l } = separar(palavras(nome));
      return { nome, tipo, palavras: l };
    });
  }

  /** Os melhores, em ordem. `lugares` são os do jogo, que vêm antes das ruas parecidas. */
  procurar<L extends LugarComNome>(texto: string, lugares: readonly L[], limite = 6): Achado<L>[] {
    const inteiro = palavras(texto);
    if (inteiro.join('').length < 2) return [];
    const { escritas, numero } = separarNumero(texto);
    // o número também pode ser do nome, como na BR-158
    const comNumero = numero === null ? [] : this.nomes(escritas).map((r) => ({ ...r, numero }));
    const semNumero = this.nomes(inteiro).map((r) => ({ ...r, numero: null }));
    const ruas = [...semNumero, ...comNumero].filter((r) => r.nota < Infinity);
    const doJogo = numero === null ? this.lugares(inteiro, lugares) : [];
    const melhor = Math.min(...ruas.map((r) => r.nota), ...doJogo.map((r) => r.nota));
    // quem acertou as letras não precisa ver as parecidas
    const vale = (n: number) => melhor >= ERRADO || n < ERRADO;
    const achados: { nota: number; achado: Achado<L> }[] = doJogo.filter((d) => vale(d.nota)).map(({ nota: n, lugar }) => ({ nota: n - 0.45, achado: { lugar } }));
    const boas = ruas.filter((r) => vale(r.nota)).sort((a, b) => a.nota - b.nota).slice(0, limite * 3);
    for (const { nome, nota: n, numero: k } of boas) {
      for (const rua of this.enderecos.comNome(nome)) achados.push({ nota: n + PESO[rua.tipo] + (k !== null && (k > rua.ultimo + 12 || k < rua.primeiro - 12) ? 0.03 : 0), achado: { rua, numero: k } });
    }
    return achados.sort((a, b) => a.nota - b.nota).slice(0, limite).map((a) => a.achado);
  }

  private nomes(escritas: readonly string[]): { nome: string; nota: number }[] {
    const { tipo, nome } = separar(escritas);
    // só "avenida": todas as avenidas. Só "rua" ainda não diz nada
    if (!nome.length) return tipo && tipo !== 'rua' ? this.ruas.filter((r) => r.tipo === tipo).map((r) => ({ nome: r.nome, nota: 1 })) : [];
    return this.ruas.flatMap((r) => {
      if (!r.palavras.length) return [];
      const n = nota(nome, r.palavras);
      return n === Infinity ? [] : [{ nome: r.nome, nota: n - (tipo && tipo === r.tipo ? 0.2 : 0) }];
    });
  }

  private lugares<L extends LugarComNome>(escritas: readonly string[], lugares: readonly L[]): { lugar: L; nota: number }[] {
    const uteis = escritas.filter((p) => !MIUDAS.has(p));
    if (!uteis.length) return [];
    return lugares.flatMap((lugar) => {
      const nomes = [lugar.rotulo, lugar.nome, APELIDOS[lugar.id] ?? ''].map((t) => palavras(t).filter((p) => !MIUDAS.has(p))).filter((l) => l.length);
      // de um lado o nome dele, do outro como todo mundo chama
      const n = Math.min(...nomes.map((l) => nota(uteis, l)), ...nomes.flatMap((l) => l.map((p) => nota(uteis, [p]))));
      return n === Infinity ? [] : [{ lugar, nota: n }];
    });
  }
}
