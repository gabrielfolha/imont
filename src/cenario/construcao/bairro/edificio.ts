import { type Acabamento, acabamento } from '../../camadas';
import type { Malha, P3 } from '../../malha';
import { cercaViva } from '../../plantas/jardim';
import { sorteio } from '../../ruido';
import { enrolar, portao, vidro } from '../aberturas';
import { antena, arCondicionado, caixaDagua, descida } from '../miudezas';
import { CIMENTO_VELHO, CONCRETO, GRANITO, type Sorte, ZINCO, chance, entre } from '../paleta';
import { JUNTA, type Olhar, PASSA_CARRO, type Vizinho, empena, faixaNova, olharDe } from '../empena';
import { type Ponto, type Vao, crescer, parede, paredeDoAlto, retangulo, volume } from '../paredes';
import { subsolo } from '../subsolo';
import { type TelhadoVisto, chapaVista, cobertura, ondaDaChapa, platibanda } from '../telhados';
import { type PinturaDePredio, pinturaEm } from './cor-de-predio';
import { modeloEm } from './modelo';
import { type Caixote, type Guardado, frontal } from './morada';
import { guardaCorpoVidro, tapete } from './pecas';
import { Regiao, type Ret, areaRet, noLote } from './regiao';

/*
 * Os prédios que não são comércio: o residencial de três a cinco andares com os carros debaixo dos pilotis, a torre de sacadas
 * em cima da base de garagem, o galpão de chapa e a cooperativa com os silos na saída da cidade.
 *
 * Como nas casas (morada.ts), primeiro o plano e depois o desenho, e o que é sólido sai do plano. Mesmo quadro: x ao longo
 * da frente e z negativo para dentro do lote.
 */

export type TipoEdificio = 'pilotis' | 'torre' | 'galpao' | 'cooperativa' | 'silos';

export interface LoteDePredio {
  contorno: readonly Ponto[];
  frente: number;
  andares: number;
  semente: number;
  uso: 'moradia' | 'galpao';
  /** Altura medida do barracão, em metros, e o telhado como o satélite o vê. */
  altura?: number | undefined;
  telhado?: TelhadoVisto | undefined;
  /** As cores e o jeito da fachada. Sem isto saem do lugar no mapa. */
  pintura?: PinturaDePredio | undefined;
  chao(x: number, z: number): number;
  borda(x: number, z: number): number;
  assente(x: number, z: number): number;
  vizinho?: Vizinho;
}

export interface Edificio {
  tipo: TipoEdificio;
  solidos: Caixote[];
  pisos: P3[][];
  carros: Guardado[];
  /** Onde fica, na calçada, quem chega a pé à entrada. */
  porta: readonly [x: number, z: number];
  desenhar(m: Malha): void;
}

/** O que cada tipo planeja, no quadro da frente. */
interface Plano {
  solidos: { volta: readonly Ponto[]; base: number; topo: number }[];
  pisos: { a: Acabamento; quadros: P3[][] }[];
  carros: { x: number; z: number; semente: number }[];
  desenhar(m: Malha): void;
}

interface Contexto {
  reg: Regiao;
  andares: number;
  semente: number;
  pintura: PinturaDePredio;
  /** De 0 a 17 cada um, sem par repetido na vizinhança. */
  cor: number;
  acabado: number;
  /** Quanto há de terreno entre a frente e a calçada. */
  recuo: number;
  altura: number | undefined;
  telhado: TelhadoVisto | undefined;
  chao(x: number, z: number): number;
  assente(x: number, z: number): number;
  /** Para onde dá cada lado de um contorno que começa pela frente. Com `y0`, o lado em que a rua sobe até perto dessa altura não conta como frente: dali a sacada pegaria no carro. */
  olhares(c: readonly Ponto[], y0?: number): Olhar[];
}

const ALUMINIO = acabamento('liso', '#aeb3b5', { aspereza: 0.45, metal: true });
const BRANCA = acabamento('liso', '#e4e3dd', { aspereza: 0.55, sujeira: 0.15 });
const PRETA = acabamento('liso', '#26282a', { aspereza: 0.5 });
const BRONZE = acabamento('liso', '#54422f', { aspereza: 0.5, metal: true });
const PISO = acabamento('cimentado', '#c9c4b8', { baixo: 'cimentadoVelho', falha: 0.35 });
const PATIO = acabamento('cimentadoVelho', '#d6d0c2', { baixo: 'terra', falha: 0.3 });
const ESCURO = acabamento('liso', '#232526', { aspereza: 0.9 });

/** As mesmas quinas de um `tubo` em pé com tantos lados. */
const roda = (x: number, z: number, raio: number, lados: number): Ponto[] => Array.from({ length: lados }, (_, i): Ponto => [x + Math.sin((i / lados) * Math.PI * 2) * raio, z + Math.cos((i / lados) * Math.PI * 2) * raio]);
const volta = (r: Ret): Ponto[] => retangulo(r.x0, r.x1, r.z0, r.z1);

/** A folha da porta de enrolar fica este tanto à frente do fundo do vão. */
const FOLHA = 0.03;
/** Porta que fica para dentro da parede da frente: `fundo` é até onde o carro entra antes de bater nela. */
type Boca = Pick<Vao, 'x0' | 'x1' | 'y0' | 'y1'> & { fundo: number };

/**
 * As paredes de um contorno, com o lado 0 na rua, e as portas recuadas nele: quem encosta numa porta encosta onde a vê,
 * e em cima e embaixo do vão a parede continua. `folga` engorda tudo para caber a mureta e as colunas que saem da parede.
 */
function comBocas(c: readonly Ponto[], bocas: readonly Boca[], base: number, topo: number, folga = 0): Plano['solidos'] {
  const fora = folga ? crescer(c, folga) : c;
  const z = fora[0]![1];
  const vaos = [...bocas].sort((a, b) => a.x0 - b.x0).map((q) => ({ ...q, x0: c[0]![0] + q.x0, x1: c[0]![0] + q.x1, z0: c[0]![1] - q.fundo }));
  return [
    { volta: [fora[0]!, ...vaos.flatMap((q): Ponto[] => [[q.x0, z], [q.x0, q.z0], [q.x1, q.z0], [q.x1, z]]), ...fora.slice(1)], base, topo },
    ...vaos.flatMap((q) => ([[base, q.y0], [q.y1, topo]] as const).map(([de, ate]) => ({ volta: retangulo(q.x0, q.x1, q.z0, z), base: de, topo: ate }))),
  ];
}

type Vista = 'sacada' | 'quarto' | 'banho' | 'escada';
interface Coluna { x0: number; x1: number; vista: Vista }

/** Reparte a frente em apartamentos espelhados: a sacada de um encosta na do vizinho, com a escada no meio quando sobra. */
function repartir(l: number): Coluna[] {
  const escada = l > 13.5 ? 2.3 : 0;
  const n = Math.max(1, Math.round((l - escada) / 7.4));
  const w = (l - escada) / n;
  const partes: (readonly [Vista, number])[] = w > 6.2 ? [['banho', 0.17], ['quarto', 0.36], ['sacada', 0.47]] : w > 4.4 ? [['quarto', 0.45], ['sacada', 0.55]] : [['sacada', 1]];
  const saida: Coluna[] = [];
  let x = 0;
  for (let i = 0; i < n; i++) {
    if (escada && i === n >> 1) {
      saida.push({ x0: x, x1: x + escada, vista: 'escada' });
      x += escada;
    }
    for (const [vista, k] of i % 2 ? [...partes].reverse() : partes) {
      saida.push({ x0: x, x1: x + k * w, vista });
      x += k * w;
    }
  }
  return saida;
}

/** O jeito da frente: prumadas de sacada, sacada de ponta a ponta, só janelas entre pilastras ou peitoril corrido de pastilha. */
export type Feitio = 'sacadas' | 'corrida' | 'lisa' | 'faixas';
export type Guarda = 'vidro' | 'alvenaria' | 'ferro' | 'meia';
interface Sacada {
  x0: number; x1: number; y: number; pe: number; sai: number; guarda: Guarda; fechada: boolean;
  /** Lado que não encosta em parede nenhuma, à esquerda e à direita. */
  soltos: readonly [boolean, boolean];
  /** O feitio do andar (feitioDoAndar). */
  feitio: 0 | 1 | 2;
  /** Do conjunto enorme: lá em cima sai sem a testa da laje e só com os montantes do meio. */
  leve: boolean;
}

/**
 * Quantos andares levam o desenho completo. Dali para cima quem está na rua só vê forma e cor, e sai o mesmo prédio com um
 * quinto das faces; e do terceiro número para cima a parede fica plana, como nos lados. Quanto mais janela nas frentes, mais cedo.
 */
const FEITIOS = [[130, 1, 2], [90, 2, 4], [60, 2, 6], [0, 3, Infinity]] as const;
/** Com mais janelas que isto num andar só, o desenho completo fica no primeiro e a parede plana começa no quarto. */
const LARGO = 11;

/** O feitio de cada andar: 0 é completo, 1 é o do alto e 2 é o de parede plana. `janelas` é o total das frentes. */
export const feitioDoAndar = (andares: number, janelas: number): ((k: number) => 0 | 1 | 2) => {
  const [, a, b] = FEITIOS.find(([n]) => janelas > n) ?? FEITIOS[3];
  const [perto, plano] = janelas > LARGO * andares ? [1, Math.min(b, 3)] : [a, b];
  return (k) => (andares <= perto + 1 || k < perto ? 0 : k >= plano ? 2 : 1);
};

/** Os andares seguidos do mesmo feitio, com a altura da parede deles e de onde a chuva escorre. */
export function trechosDe({ andares, y0, pe }: { andares: number; y0: number; pe: number }, feitio: (k: number) => 0 | 1 | 2, alto: number): { de: number; ate: number; y0: number; y1: number; topo: number; feitio: 0 | 1 | 2 }[] {
  const inicios = Array.from({ length: andares }, (_, k) => k).filter((k) => !k || feitio(k) !== feitio(k - 1));
  return inicios.map((de, i) => {
    const ate = inicios[i + 1] ?? andares;
    const y1 = ate === andares ? alto : y0 + ate * pe;
    return { de, ate, y0: y0 + de * pe, y1, topo: ate === andares ? alto : y1 + 1, feitio: feitio(de) };
  });
}

type Quinas = readonly (readonly [Ponto, Ponto])[];

/** Uma sacada: laje, guarda-corpo e, quando o dono mandou fechar, o vidro até o teto. */
function sacada(m: Malha, s: Sacada, laje: Acabamento, guarda: Acabamento, esquadria: Acabamento, r: Sorte): void {
  const { x0, x1, y, pe, sai } = s;
  const h = 1.02;
  const macica = s.feitio === 2 && (s.guarda === 'alvenaria' || s.guarda === 'meia');
  const lados = `${s.soltos[0] ? 'e' : ''}${s.soltos[1] ? 'd' : ''}`;
  // no alto, laje e mureta são uma caixa só, com a laje marcada na frente
  if (macica) {
    m.caixa(x0, x1, y - 0.18, y, 0, sai, laje, 'b');
    if (laje !== guarda && !s.leve) m.placa(x0, x1, y - 0.18, y + 0.02, sai + 0.006, laje, { topo: y });
  } else m.caixa(x0, x1, y - 0.18, y + 0.02, 0, sai, laje, `f${lados}${s.feitio === 2 ? '' : 'c'}b`, { topo: y });
  const quinas: Quinas = [...(s.soltos[0] ? [[[x0, 0], [x0, sai]] as const] : []), ...(s.soltos[1] ? [[[x1, sai], [x1, 0]] as const] : [])];
  if (s.feitio) return sacadaDoAlto(m, s, lados, quinas, guarda, esquadria, r);
  const contorno: Quinas = [...quinas, [[x0, sai], [x1, sai]]];
  if (s.guarda === 'alvenaria' || s.guarda === 'meia') {
    const alto = s.guarda === 'meia' ? 0.5 : h;
    m.caixa(x0, x1, y, y + alto, sai - 0.1, sai, guarda, 'ftc', { topo: y + alto });
    for (const [solto, x] of [[s.soltos[0], x0], [s.soltos[1], x1 - 0.1]] as const) if (solto) m.caixa(x, x + 0.1, y, y + alto, 0, sai - 0.1, guarda, 'edc', { topo: y + alto });
  }
  if (s.guarda === 'vidro' || s.guarda === 'meia') {
    if (s.guarda === 'vidro') guardaCorpoVidro(m, x0, x1, y, sai, x0 * 7 % 2 > 1);
    else m.com({ classe: 'miudo' }, () => m.caixa(x0, x1, y + h - 0.05, y + h, sai - 0.06, sai - 0.01, ALUMINIO, 'fcb'));
    for (const [a, b] of quinas) m.entre(a, b, (l) => m.placa(0, l, y + 0.04, y + 0.98, -0.02, GUARDA_DE_LADO));
  } else if (s.guarda === 'ferro') {
    m.com({ classe: 'miudo' }, () => {
      for (const [a, b] of contorno) m.entre(a, b, (l) => {
        for (let x = 0.06; x < l; x += 0.13) m.placa(x - 0.01, x + 0.01, y, y + h, -0.018, guarda);
        m.caixa(0, l, y + h - 0.04, y + h, -0.045, 0, guarda, 'fcb');
      });
    });
  }
  if (!s.fechada) return;
  const [baixo, cima] = [y + (s.guarda === 'meia' ? 0.5 : h), y + pe - 0.2];
  const cortina = chance(r, 0.35) ? entre(r, 0.5, 1) : 0;
  for (const [a, b] of contorno) m.entre(a, b, (l) => {
    const n = Math.max(1, Math.round(l / 0.85));
    for (let i = 0; i < n; i++) vidro(m, (l * i) / n, (l * (i + 1)) / n, baixo, cima, -0.05, r, cortina);
    m.com({ classe: 'miudo' }, () => { for (let i = 0; i <= n; i++) m.placa(Math.max(0, (l * i) / n - 0.018), Math.min(l, (l * i) / n + 0.018), baixo, cima, -0.03, esquadria); });
    m.caixa(0, l, cima - 0.05, cima, -0.07, -0.02, esquadria, 'fb');
  });
}

const GUARDA_DE_LADO = acabamento('liso', '#93a8a2', { aspereza: 0.14 });

/** O que a sacada tem em cima da laje do quarto andar para cima: a guarda por fora e o vidro de quem fechou, com os montantes riscados nele. */
function sacadaDoAlto(m: Malha, s: Sacada, lados: string, quinas: Quinas, guarda: Acabamento, esquadria: Acabamento, r: Sorte): void {
  const { x0, x1, y, pe, sai } = s;
  const alto = s.guarda === 'meia' ? 0.5 : 1.02;
  if (s.guarda === 'vidro') guardaCorpoVidro(m, x0, x1, y, sai, x0 * 7 % 2 > 1, true);
  else m.caixa(x0, x1, s.feitio === 2 ? y - 0.18 : y, y + alto, 0, sai, guarda, `f${lados}`, { topo: y + alto });
  if (s.guarda === 'meia') m.com({ classe: 'miudo' }, () => m.placa(x0, x1, y + 0.97, y + 1.02, sai - 0.01, ALUMINIO));
  if (s.guarda !== 'alvenaria') for (const [a, b] of quinas) m.entre(a, b, (l) => m.placa(0, l, y + (s.guarda === 'meia' ? alto : 0.04), y + 0.98, -0.02, GUARDA_DE_LADO));
  if (!s.fechada) return;
  const cima = y + pe - 0.2;
  const cortina = chance(r, 0.35) ? entre(r, 0.5, 1) : 0;
  for (const [i, [a, b]] of [...quinas, [[x0, sai], [x1, sai]] as const].entries()) m.entre(a, b, (l) => {
    const n = Math.max(1, Math.round(l / 1.7));
    for (let i = 0; i < n; i++) vidro(m, (l * i) / n, (l * (i + 1)) / n, y + alto, cima, -0.05, r, cortina);
    // lá em cima, de lado, é só o vidro
    if (s.feitio === 2 && i < quinas.length) return;
    const folhas = s.feitio === 2 ? n : 2 * n;
    m.com({ classe: 'miudo' }, () => { for (let i = s.leve ? 1 : 0; i <= (s.leve ? folhas - 1 : folhas); i++) m.placa(Math.max(0, (l * i) / folhas - 0.02), Math.min(l, (l * i) / folhas + 0.02), y + alto, cima, -0.04, esquadria); });
  });
}

/** Vidro no fundo do vão, montante e peitoril. */
function janelaDeAndar(a: Acabamento, r: Sorte, folhas: number, peitoril: boolean, noAlto = false): NonNullable<Vao['desenhar']> {
  const cortina = chance(r, 0.35) ? 1 : entre(r, 0, 0.7);
  return (m, { x0, x1, y0, y1, recuo }) => {
    vidro(m, x0, x1, y0, y1, -recuo, r, cortina);
    if (noAlto) {
      m.com({ classe: 'miudo' }, () => { for (let i = 1; i < folhas; i++) m.placa(x0 + ((x1 - x0) * i) / folhas - 0.03, x0 + ((x1 - x0) * i) / folhas + 0.03, y0, y1, -recuo + 0.02, a); });
      if (peitoril) m.caixa(x0 - 0.04, x1 + 0.04, y0 - 0.05, y0, 0, 0.05, GRANITO, 'fb');
      return;
    }
    m.com({ classe: 'miudo' }, () => {
      for (let i = 1; i < folhas; i++) m.caixa(x0 + ((x1 - x0) * i) / folhas - 0.025, x0 + ((x1 - x0) * i) / folhas + 0.025, y0, y1, -recuo, -recuo + 0.04, a, 'fed');
      m.placa(x0, x1, y1 - 0.045, y1, -recuo + 0.03, a);
      m.placa(x0, x1, y0, y0 + 0.045, -recuo + 0.03, a);
    });
    if (peitoril) m.caixa(x0 - 0.04, x1 + 0.04, y0 - 0.05, y0, 0, 0.05, GRANITO, 'fcb');
  };
}

export interface Corpo {
  /** Contorno das paredes; o lado 0 é o da rua. */
  contorno: readonly Ponto[];
  y0: number;
  /** Onde começam as paredes dos lados que não dão para a rua, se não for em `y0`. */
  base?: number;
  feitio: Feitio;
  /** Para onde dá cada lado. Sem isto, só o primeiro é de rua. */
  olhares?: readonly Olhar[];
  /** Quanto dos lados encostados no vizinho é parede cega, de 0 a 1. */
  cegas: number;
  /** Altura até onde o lado `i` ganhou tinta mais nova. */
  repintada?(i: number): number | undefined;
  idade: number;
  andares: number;
  pe: number;
  parede: Acabamento;
  detalhe: Acabamento;
  esquadria: Acabamento;
  guarda: Guarda;
  sai: number;
  /** Quantos moradores fecharam a sacada com vidro, de 0 a 1. */
  fechadas: number;
  /** Pórtico claro em volta da prumada das sacadas. */
  portico: boolean;
  faixa: 'meio' | 'quinas' | '';
  semente: number;
  /** Pinta de uma vez as janelas de uma prumada, um retângulo só para todos os andares. Serve aos lados, ao alto das frentes e a tudo o que é de longe. */
  pintar?: (x0: number, x1: number, y0: number, y1: number, andares: number, banho: boolean) => void;
}

/** O que o jeito da fachada, quando se sabe, decide do corpo do prédio. */
export function noJeito({ jeito }: PinturaDePredio): Partial<Pick<Corpo, 'feitio' | 'guarda' | 'portico' | 'faixa' | 'fechadas'>> {
  switch (jeito) {
    case 'sacadas': return { feitio: 'sacadas', guarda: 'alvenaria', portico: false };
    case 'vidro': return { feitio: 'sacadas', guarda: 'vidro', portico: false, faixa: '', fechadas: 0.6 };
    case 'lisa': return { feitio: 'lisa', portico: false, faixa: 'meio' };
    case 'listras': return { feitio: 'faixas', portico: false, faixa: '' };
    case 'corrida': return { feitio: 'corrida', guarda: 'alvenaria', portico: false, faixa: '' };
    default: return {};
  }
}

/** Reparte a frente sem prumada de sacada: um apartamento a cada quatro metros e pouco, com o banheiro de vez em quando. */
function emFileira(l: number, vista: 'sacada' | 'quarto'): Coluna[] {
  const n = Math.max(1, Math.round(l / (vista === 'sacada' ? 4.6 : 3)));
  return Array.from({ length: n }, (_, i): Coluna => ({ x0: (l * i) / n, x1: (l * (i + 1)) / n, vista: vista === 'quarto' && n > 2 && i % 3 === 1 ? 'banho' : vista }));
}

/** As janelas de um lado com `l` metros: quarto e banheiro por apartamento, espelhados, para os banheiros se encontrarem na mesma prumada. */
function prumadas(l: number, jeito: 'cheia' | 'meio' | 'poco'): { cx: number; banho: boolean }[] {
  // no poço de luz ficam só os banheiros, e os quartos encostam nele
  if (jeito === 'poco') return [...(l > 12 ? [l / 2 - 3.6, l / 2 + 3.6].map((cx) => ({ cx, banho: false })) : []), ...[l / 2 - 0.75, l / 2 + 0.75].map((cx) => ({ cx, banho: true }))];
  const [x0, x1] = jeito === 'meio' ? [l * 0.2, l * 0.8] : [0, l];
  const n = Math.max(1, Math.round((x1 - x0) / 5));
  const w = (x1 - x0) / n;
  return Array.from({ length: n }, (_, i) => (i % 2 ? [0.2, 0.68] : [0.32, 0.8]).map((k, j) => ({ cx: x0 + w * (i + k), banho: (j === 1) !== (i % 2 === 1) }))).flat().filter((q) => w > 3 || !q.banho);
}

const colunasDe = (c: Corpo, l: number): Coluna[] => (c.feitio === 'sacadas' ? repartir(l) : emFileira(l, c.feitio === 'corrida' ? 'sacada' : 'quarto'));

/** Os vãos dos andares de `de` até antes de `ate`. */
function vaosDosAndares(c: Corpo, colunas: readonly Coluna[], de: number, ate: number, r: Sorte, noAlto: boolean): Vao[] {
  const vaos: Vao[] = [];
  for (let k = de; k < ate; k++) for (const q of colunas) {
    const y = c.y0 + k * c.pe;
    const [cx, w] = [(q.x0 + q.x1) / 2, q.x1 - q.x0];
    const [meia, a0, a1, recuo, folhas, peitoril] = ({
      sacada: [Math.min(1.2, w / 2 - 0.35), 0.05, 2.2, 0.12, 3, false],
      quarto: [Math.min(0.85, w / 2 - 0.3), 1, 2.2, 0.12, 2, true],
      banho: [0.3, 1.6, 2.2, 0.12, 1, true],
      escada: [0.45, 0.5, 1.9, 0.1, 1, false],
    } as const)[q.vista];
    vaos.push({ x0: cx - meia, x1: cx + meia, y0: y + a0, y1: y + a1, recuo, desenhar: janelaDeAndar(c.esquadria, r, folhas, peitoril, noAlto) });
  }
  return vaos;
}

/** Os últimos andares de um prédio muito janelado: parede inteira com o caixilho por cima, e a chuva escorrendo de peitoril a peitoril. */
export function paredePlana(m: Malha, l: number, y0: number, y1: number, pe: number, vaos: readonly Vao[], a: Acabamento, esquadria: Acabamento, topo: number, r: Sorte): void {
  const cortes = [y0];
  for (let y = y0 + 1; y < y1 - 1.2; y += pe) cortes.push(y);
  cortes.forEach((y, i) => m.placa(0, l, y, cortes[i + 1] ?? y1, 0, a, { topo: cortes[i + 1] ?? topo }));
  for (const v of vaos) {
    m.placa(v.x0 - 0.05, v.x1 + 0.05, v.y0 - 0.05, v.y1 + 0.05, 0.012, esquadria);
    vidro(m, v.x0, v.x1, v.y0, v.y1, 0.02, r, chance(r, 0.35) ? 1 : r() * 0.7);
    if (v.x1 - v.x0 > 1) m.com({ classe: 'miudo' }, () => m.placa((v.x0 + v.x1) / 2 - 0.025, (v.x0 + v.x1) / 2 + 0.025, v.y0, v.y1, 0.026, esquadria));
  }
}

/** Uma frente vista de longe: a parede, as janelas pintadas nela e o que faz a silhueta das sacadas. */
function frenteDeLonge(m: Malha, c: Corpo, l: number, colunas: readonly Coluna[], alto: number, fechou: () => boolean): void {
  m.placa(0, l, c.y0, alto, 0, c.parede, { topo: alto });
  if (c.pintar) for (const q of colunas) c.pintar(q.x0, q.x1, c.y0, c.y0 + c.andares * c.pe, c.andares, q.vista === 'banho');
  else for (const v of vaosDosAndares(c, colunas, 0, c.andares, () => 0.5, true)) vidro(m, v.x0, v.x1, v.y0, v.y1, 0.03, () => 0.5, 0.4);
  const laje = c.portico ? c.detalhe : CONCRETO;
  const guarda = c.guarda === 'vidro' ? acabamento('liso', '#8fa29d', { aspereza: 0.2 }) : c.guarda === 'ferro' ? PRETA : c.detalhe;
  const h = c.guarda === 'meia' ? 0.5 : 1.02;
  const uma = (x0: number, x1: number, y: number): void => {
    m.caixa(x0, x1, y - 0.18, y + 0.02, 0, c.sai, laje, 'fb', { topo: y });
    m.placa(x0, x1, y, y + h, c.sai, guarda, { topo: y + h });
  };
  const corrida = c.feitio === 'corrida';
  if (corrida) for (let k = 0; k < c.andares; k++) uma(0.12, l - 0.12, c.y0 + k * c.pe);
  for (const q of colunas) if (q.vista === 'sacada') for (let k = 0; k < c.andares; k++) {
    const y = c.y0 + k * c.pe;
    const [x0, x1] = corrida ? [q.x0 + 0.03, q.x1 - 0.03] : [q.x0 + 0.18, q.x1 - 0.18];
    if (!corrida) uma(x0, x1, y);
    if (fechou()) vidro(m, x0, x1, y + 1.02, y + c.pe - 0.18, c.sai - 0.04, () => 0.5, 0.35);
  }
}

/** Os andares de apartamento, da laje do térreo até a platibanda. Devolve o topo dela. */
export function apartamentos(m: Malha, c: Corpo): number {
  const r = sorteio(c.semente);
  // quem fechou a sacada é o mesmo de longe e de perto
  const quemFechou = sorteio(c.semente + 9);
  const fechou = (): boolean => quemFechou() < c.fechadas;
  const naRua = (i: number, l: number): boolean => i === 0 || (c.olhares?.[i] === 'rua' && l > 4);
  const larguras = c.contorno.map((a, i, v) => { const b = v[(i + 1) % v.length]!; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const janelas = c.andares * larguras.reduce((s, l, i) => s + (naRua(i, l) ? colunasDe(c, l).length : 0), 0);
  const feitio = feitioDoAndar(c.andares, janelas);
  // no conjunto enorme até a porta da sacada é pintada: de baixo só se vê a parte de cima dela
  const enorme = janelas > FEITIOS[0][0];
  // o prédio enorme não ganha aparelho por janela, e sim uma quantia parecida com a dos outros
  const ar = Math.min(1, 450 / (c.andares * larguras.reduce((s, l) => s + l, 0)));
  const topo = c.y0 + c.andares * c.pe;
  for (let k = 0; k < c.andares; k++) m.andar(c.y0 + k * c.pe, c.pe, c.contorno);
  const h = 1.0;
  const alto = topo + h;
  const pastilha: Acabamento = { ...c.detalhe, camada: 'pastilha' };
  c.contorno.forEach((a, i) => m.entre(a, c.contorno[(i + 1) % c.contorno.length]!, (l) => {
    const cortes = (y: number) => { if (!m.simples) m.placa(0, l, y - 0.03, y + 0.03, 0.004, c.detalhe, { topo: alto }); };
    if (naRua(i, l)) {
      if (i && c.base !== undefined) m.placa(0, l, c.base, c.y0, 0, c.parede, { topo: c.y0 });
      const colunas = colunasDe(c, l);
      if (m.simples) frenteDeLonge(m, c, l, colunas, alto, fechou);
      else {
        // cada trecho de andares do mesmo feitio é uma parede; a chuva escorre até a janela de cima
        for (const t of trechosDe(c, feitio, alto)) {
          const pintada = (q: Coluna): boolean => t.feitio === 2 && c.pintar !== undefined && (enorme || q.vista !== 'sacada');
          const vaos = vaosDosAndares(c, colunas.filter((q) => !pintada(q)), t.de, t.ate, r, t.feitio > 0);
          for (const q of colunas) if (pintada(q)) c.pintar!(q.x0, q.x1, t.y0, c.y0 + t.ate * c.pe, t.ate - t.de, q.vista === 'banho');
          if (t.feitio === 2) paredePlana(m, l, t.y0, t.y1, c.pe, vaos, c.parede, c.esquadria, t.topo, r);
          else (t.feitio ? paredeDoAlto : parede)(m, 0, l, t.y0, t.y1, vaos, c.parede, t.topo);
        }
      }
      for (const q of colunas) {
        if (q.vista === 'escada') {
          for (const [p0, p1] of [[q.x0, (q.x0 + q.x1) / 2 - 0.45], [(q.x0 + q.x1) / 2 + 0.45, q.x1]] as const) m.caixa(p0, p1, c.y0, alto + 0.7, 0, 0.12, c.detalhe, 'fedc', { topo: alto + 0.7 });
          m.caixa(q.x0, q.x1, alto - 0.6, alto + 0.7, 0, 0.12, c.detalhe, 'fbc', { topo: alto + 0.7 });
        }
        if (q.vista !== 'sacada') continue;
        const corrida = c.feitio === 'corrida';
        const [x0, x1] = corrida ? [q.x0 + (q.x0 < 0.1 ? 0.12 : 0.03), q.x1 - (q.x1 > l - 0.1 ? 0.12 : 0.03)] : [q.x0 + 0.18, q.x1 - 0.18];
        if (!m.simples) for (let k = 0; k < c.andares; k++) sacada(m, { x0, x1, y: c.y0 + k * c.pe, pe: c.pe, sai: c.sai, guarda: c.guarda, fechada: fechou(), soltos: corrida ? [q.x0 < 0.1, q.x1 > l - 0.1] : [true, true], feitio: c.guarda === 'ferro' ? 0 : feitio(k), leve: enorme }, c.portico ? c.detalhe : CONCRETO, c.guarda === 'ferro' ? PRETA : c.detalhe, c.esquadria, r);
        // na sacada corrida uma parede separa um vizinho do outro
        if (corrida) {
          if (q.x1 < l - 0.1) m.caixa(q.x1 - 0.08, q.x1 + 0.08, c.y0, topo, 0, c.sai - 0.02, c.parede, 'fed', { topo });
          m.caixa(x0, x1, topo - 0.14, topo + 0.04, 0, c.sai, CONCRETO, 'fedcb', { topo });
        } else if (c.portico) {
          for (const [p0, p1] of [[x0 - 0.18, x0], [x1, x1 + 0.18]] as const) m.caixa(p0, p1, c.y0, alto, 0, c.sai + 0.1, c.detalhe, 'fed', { topo: alto });
          m.caixa(x0 - 0.18, x1 + 0.18, topo - 0.1, alto, 0, c.sai + 0.1, c.detalhe, 'fedcb', { topo: alto });
        } else m.caixa(x0, x1, topo - 0.14, topo + 0.04, 0, c.sai, CONCRETO, 'fedcb', { topo });
      }
      if (c.feitio === 'faixas') for (let k = 0; k < c.andares; k++) m.caixa(0, l, c.y0 + k * c.pe - 0.12, c.y0 + k * c.pe + 0.93, 0, 0.06, pastilha, 'fedcb', { topo: c.y0 + k * c.pe + 0.93 });
      else if (c.feitio === 'lisa') {
        // pilastras de alto a baixo, uma sim outra não ou só nas quinas
        const quinas = colunas.flatMap((q, k) => (k && (c.portico || k % 2 === 0) ? [q.x0] : []));
        for (const x of [0.15, ...quinas, l - 0.15]) m.caixa(x - 0.15, x + 0.15, c.y0, alto, 0, 0.12, c.detalhe, 'fed', { topo: alto });
      } else for (let k = 1; k < c.andares; k++) cortes(c.y0 + k * c.pe);
      if (!m.simples) for (let k = 0; k < c.andares; k++) for (const q of colunas) if (q.vista === 'quarto' && r() < 0.35 * ar) arCondicionado(m, q.x0 + 0.1, c.y0 + k * c.pe + 0.2, 0, k > 0);
      return;
    }
    const base = c.base ?? c.y0;
    const sorte = sorteio(c.semente + 31 + i * 7);
    if (sorte() < c.cegas && (c.olhares?.[i] ?? 'lado') === 'lado' && Math.abs(a[0] - c.contorno[(i + 1) % c.contorno.length]![0]) < l * 0.5 && l > 3) {
      empena(m, { l, base, topo: alto, chao: c.y0 - 3, pisos: Array.from({ length: c.andares }, (_, k) => c.y0 + k * c.pe), parede: c.parede, detalhe: c.detalhe, esquadria: c.esquadria, idade: c.idade, semente: sorte(), repintada: c.repintada?.(i) });
      return;
    }
    // o revestimento da frente não dá a volta: do lado é reboco, com a junta da laje à mostra e a mancha que a chuva faz
    const lateral: Acabamento = { ...c.parede, camada: c.andares > 3 ? 'reboco' : c.parede.camada, sujeira: Math.max(c.parede.sujeira ?? 0, 0.35 + c.idade * 0.5), baixo: 'mofo', falha: Math.max(c.parede.falha ?? 0, 0.06 + c.idade * 0.3) };
    const junta = c.andares > 2 && sorte() < 0.5;
    const jeito = l > 9 && c.andares > 4 ? (['cheia', 'meio', 'poco', 'meio'] as const)[Math.floor(sorte() * 4)]! : 'cheia';
    m.placa(0, l, base, alto, 0, lateral, { topo: alto });
    const nova = c.repintada?.(i);
    if (nova !== undefined) faixaNova(m, l, base, nova, sorte());
    if (jeito === 'poco') m.placa(l / 2 - 1.5, l / 2 + 1.5, c.y0, alto, 0.006, { ...c.detalhe, camada: 'reboco' }, { topo: alto });
    else if (c.faixa && l > 7) for (const [p, q] of c.faixa === 'meio' ? [[l * 0.38, l * 0.62]] : [[0, 1.4], [l - 1.4, l]]) m.placa(p!, q!, c.y0, alto, 0.006, c.detalhe, { topo: alto });
    for (let k = 1; k < c.andares; k++) {
      if (junta) m.placa(0, l, c.y0 + k * c.pe - 0.13, c.y0 + k * c.pe + 0.01, 0.008, JUNTA, { topo: c.y0 + k * c.pe + 0.3 });
      else cortes(c.y0 + k * c.pe);
    }
    if (l < 3) return;
    for (const { cx, banho } of prumadas(l, jeito)) {
      const [w, a0, a1] = banho ? [0.3, 1.6, 2.2] : [0.72, 1, 2.2];
      if (c.pintar) {
        c.pintar(cx - w - 0.35, cx + w + 0.35, c.y0, c.y0 + c.andares * c.pe, c.andares, banho);
        if (!m.simples && !banho) for (let k = 0; k < c.andares; k++) if (r() < 0.16 * ar) arCondicionado(m, cx - 0.4, c.y0 + k * c.pe + 0.3, 0, k > 0);
        continue;
      }
      for (let k = 0; k < c.andares; k++) {
        const y = c.y0 + k * c.pe;
        if (!m.simples) {
          m.placa(cx - w - 0.05, cx + w + 0.05, y + a0 - 0.05, y + a1 + 0.05, 0.012, c.esquadria);
          // a água que pinga do peitoril
          if (!banho && k) m.placa(cx - w - 0.05, cx + w + 0.05, y + a0 - 0.85, y + a0 - 0.05, 0.004, lateral, { topo: y + a0 - 0.05 });
        }
        vidro(m, cx - w, cx + w, y + a0, y + a1, 0.02, m.simples ? () => 0.5 : r, m.simples ? 0.4 : r());
        if (!m.simples && !banho) {
          m.com({ classe: 'miudo' }, () => m.placa(cx - 0.025, cx + 0.025, y + a0, y + a1, 0.026, c.esquadria));
          if (r() < 0.16 * ar) arCondicionado(m, cx - 0.4, y + 0.3, 0, k > 0);
        }
      }
    }
  }));
  platibanda(m, c.contorno, topo, h, c.parede, CONCRETO);
  cobertura(m, c.contorno, topo + 0.08, CONCRETO, 0.01);
  return alto;
}

/** Casa de máquinas do elevador, a caixa-d'água em cima dela, que às vezes é de outra cor, e o para-raios. */
export function coroa(m: Malha, x: number, z: number, y: number, grande: boolean, a: Acabamento, deCima: Acabamento, r: Sorte): void {
  const [l, f] = grande ? [2.7, 2.4] : [1.7, 1.8];
  const caixa = (k: number, y0: number, h: number, cor: Acabamento): void => {
    const c = retangulo(x - l * k, x + l * k, z - f * k, z + f * k);
    volume(m, c, y0, y0 + h, cor);
    cobertura(m, c, y0 + h, CONCRETO, 0);
  };
  caixa(1, y - 0.1, 2.9, a);
  if (grande) caixa(0.72, y + 2.8, 2.3, deCima);
  if (m.simples) return;
  const t = y + (grande ? 5.1 : 2.8);
  if (!grande) caixaDagua(m, x - l * 0.3, t, z - 0.6, r);
  m.com({ classe: 'miudo' }, () => m.tubo([x + l * 0.4, t, z], [x + l * 0.4, t + 3.2, z], 0.03, ZINCO, 4));
  antena(m, x - l * 0.4, t, z + 0.4, r);
}

const sujo = (camada: 'reboco' | 'pastilha', c: string, idade: number): Acabamento => acabamento(camada, c, { sujeira: 0.15 + idade * 0.55, baixo: 'mofo', falha: idade > 0.5 ? (idade - 0.5) * 0.4 : 0 });

/** Rampa de cimento da garagem até a calçada, por cima do terreno. */
function entrada(x: Contexto, x0: number, x1: number, z0: number): Plano['pisos'][number] | null {
  return x.recuo > 0.6 ? { a: PISO, quadros: tapete({ x0, x1, z0, z1: z0 + Math.min(26, x.recuo) - 0.25 }, x.assente) } : null;
}

/** Três a cinco andares sem elevador, com os carros embaixo. */
function pilotis(x: Contexto): Plano | null {
  const { reg, chao, andares } = x;
  const r = sorteio(x.semente * 6151 + 5);
  const f = frontal(reg.contornos());
  const cx = reg.caixa;
  if (!f || f.x1 - f.x0 < 7.2 || cx.z1 - cx.z0 < 9 || reg.contornos().length !== 1) return null;
  const HALL = 2.7;
  const FUNDO = 5.4;
  const hallNaEsquerda = chance(r, 0.5);
  const aberto: Ret = { x0: hallNaEsquerda ? f.x0 + HALL : f.x0, x1: hallNaEsquerda ? f.x1 : f.x1 - HALL, z0: f.z - FUNDO, z1: f.z };
  const terreo = reg.menos({ ...aberto, z1: f.z + 9 });
  const paredes = terreo.contornos();
  if (paredes.length !== 1 || !terreo.tem((aberto.x0 + aberto.x1) / 2, aberto.z0 - 0.4)) return null;
  const vagas = Math.max(1, Math.floor((aberto.x1 - aberto.x0) / 2.65));
  const passo = (aberto.x1 - aberto.x0) / vagas;
  const alturas = [0, 0.25, 0.5, 0.75, 1].flatMap((t) => [f.z, f.z - FUNDO].map((z) => chao(f.x0 + (f.x1 - f.x0) * t, z)));
  const laje = Math.max(...alturas) + 2.75;
  const fundo = Math.min(...alturas, ...reg.contornos().flat().map((p) => chao(p[0], p[1]))) - 0.4;
  const idade = r();
  const { parede: c0, detalhe: c1 } = x.pintura;
  const parede0 = sujo('reboco', c0, idade);
  const detalhe = sujo(x.acabado % 4 === 0 ? 'pastilha' : 'reboco', c1, idade);
  const pe = 2.8;
  const topo = laje + (andares - 1) * pe + 1;
  const colunas: Ponto[] = [];
  for (let i = 0; i <= vagas; i += 2) colunas.push([Math.min(aberto.x1 - 0.14, Math.max(aberto.x0 + 0.14, aberto.x0 + passo * i)), f.z - 0.3]);
  if (vagas % 2) colunas.push([aberto.x1 - 0.14, f.z - 0.3]);
  const fechado = chance(r, x.recuo < 2.2 ? 0.55 : 0.2);
  const hall = hallNaEsquerda ? ([f.x0, f.x0 + HALL] as const) : ([f.x1 - HALL, f.x1] as const);
  const pisoHall = Math.max(chao(hall[0], f.z), chao(hall[1], f.z)) + 0.08;
  const volta0 = girarPara(reg.contornos()[0]!, f);
  const corpo: Corpo = {
    contorno: volta0, olhares: x.olhares(volta0, laje), y0: laje, andares: andares - 1, pe, parede: parede0, detalhe, esquadria: [ALUMINIO, BRANCA, BRANCA, BRONZE, PRETA][x.acabado % 5]!,
    guarda: (['alvenaria', 'ferro', 'meia', 'vidro', 'alvenaria', 'ferro'] as const)[x.acabado % 6]!, sai: 1.1, fechadas: entre(r, 0, 0.45), portico: x.acabado % 3 === 1, faixa: (['', 'meio', 'quinas'] as const)[x.cor % 3]!, semente: x.semente + 77,
    feitio: (['sacadas', 'lisa', 'sacadas', 'faixas', 'sacadas', 'corrida', 'lisa'] as const)[(x.acabado + x.cor) % 7]!, cegas: 0.4, idade, ...noJeito(x.pintura),
  };
  const pisos = [{ a: PISO, quadros: tapete(aberto, x.assente) }];
  const rampa = entrada(x, aberto.x0, aberto.x1, f.z);
  if (rampa) pisos.push(rampa);
  const carros = Array.from({ length: vagas }, (_, i) => ({ x: aberto.x0 + passo * (i + 0.5), z: f.z - 2.85, semente: Math.floor(r() * 1e9), tem: chance(r, 0.6) })).filter((c) => c.tem);
  const doHall = girarPara(paredes[0]!, { x0: hall[0], z: f.z });
  const doHallOlha = x.olhares(doHall, laje);
  const porta: Boca = { x0: 0.35, x1: HALL - 0.35, y0: pisoHall, y1: Math.min(pisoHall + 2.3, laje - 0.3), fundo: 0.25 };
  const solidos: Plano['solidos'] = [...comBocas(doHall, [porta], fundo, topo), { volta: volta(aberto), base: laje - 0.2, topo }, ...colunas.map(([px, pz]) => ({ volta: volta({ x0: px - 0.14, x1: px + 0.14, z0: pz - 0.28, z1: pz + 0.28 }), base: fundo, topo: laje }))];
  if (fechado) solidos.push({ volta: volta({ ...aberto, z0: f.z - 0.1, z1: f.z - 0.05 }), base: fundo, topo: laje });

  return { solidos, pisos, carros, desenhar: (m) => {
    const s = sorteio(x.semente * 31 + 3);
    m.com({ solo: Math.min(...alturas) }, () => {
      m.andar(pisoHall, laje - 0.2 - pisoHall, doHall);
      // o térreo que é fechado, com a porta de vidro do hall
      doHall.forEach((a, i, l) => aoPe(m, chao, a, l[(i + 1) % l.length]!, (c) => {
        const dentro = a[1] < f.z - 0.05 || l[(i + 1) % l.length]![1] < f.z - 0.05;
        // na esquina o térreo fechado tem as janelas altas da zeladoria e do depósito
        const v: Vao[] = i === 0 ? [{ ...porta, recuo: porta.fundo, desenhar: janelaDeAndar(PRETA, s, 2, false) }] : doHallOlha[i] !== 'rua' || c < 3.4 ? [] : Array.from({ length: Math.floor(c / 3.2) }, (_, k, q = c / Math.floor(c / 3.2)): Vao => ({ x0: q * (k + 0.5) - 0.7, x1: q * (k + 0.5) + 0.7, y0: laje - 1.25, y1: laje - 0.6, recuo: 0.12, desenhar: janelaDeAndar(corpo.esquadria, s, 2, true) }));
        parede(m, 0, c, fundo, laje, v, dentro && i !== 0 && Math.abs(a[1] - l[(i + 1) % l.length]![1]) < 0.01 ? parede0 : i === 0 ? detalhe : parede0, laje);
        if (i === 0) m.abertura('vidro', porta.x0, porta.x1, porta.y0, porta.y1, porta.fundo);
        if (i && doHallOlha[i] === 'rua' && c > 3.4) subsolo(m, c, laje - 2.75, aoLongo(chao, a, l[(i + 1) % l.length]!, c), sorteio(x.semente * 31 + 80 + i));
      }));
      if (!m.simples) m.com({ luz: 0.55 }, () => m.piso(aberto.x0, aberto.x1, laje - 0.2, aberto.z0, aberto.z1, parede0, true));
      m.caixa(f.x0, f.x1, laje - 0.42, laje + 0.02, f.z - 0.12, f.z + 0.03, detalhe, 'fedb', { topo: laje });
      for (const [px, pz] of colunas) m.caixa(px - 0.14, px + 0.14, fundo, laje - 0.2, pz - 0.28, pz + 0.28, detalhe, m.simples ? 'fed' : 'fted', { topo: laje });
      m.caixa(hall[0], hall[1], pisoHall + 2.42, pisoHall + 2.56, f.z, f.z + 0.9, CONCRETO, 'fedcb');
      if (fechado && !m.simples) {
        const ferro = [PRETA, BRANCA, ALUMINIO][x.cor % 3]!;
        for (let i = 0; i + 1 < colunas.length; i++) {
          const [p, q] = [colunas[i]![0] + 0.16, colunas[i + 1]![0] - 0.16];
          // na ladeira o portão desce até a ponta mais baixa: ninguém vê fresta onde bate
          const y = Math.min(chao(p, f.z), chao(q, f.z)) + 0.04;
          portao(m, p, q, y, laje - 0.45, f.z - 0.04, x.acabado % 2 ? 'tubos' : 'ripado', ferro);
        }
      }
    });
    const cume = apartamentos(m, corpo);
    const [mx, mz] = [(cx.x0 + cx.x1) / 2, (cx.z0 + cx.z1) / 2];
    if (reg.tem(mx, mz) && reg.tem(mx, mz - 2)) {
      if (areaRet(cx) > 150) coroa(m, mx, mz, cume - 0.9, false, parede0, detalhe, s);
      else if (!m.simples) caixaDagua(m, mx, cume - 0.9, mz, s);
    }
  } };
}

/** Põe o lado da frente em primeiro no contorno. */
function girarPara(c: readonly Ponto[], f: { x0: number; z: number }): Ponto[] {
  const k = Math.max(0, c.findIndex((p, i) => c[(i + 1) % c.length]![0] > p[0] + 0.01 && Math.abs(p[1] - f.z) < 0.02 && Math.abs(p[0] - f.x0) < 0.02));
  return [...c.slice(k), ...c.slice(0, k)];
}

/** Seis andares ou mais: base de garagem no lote inteiro e uma ou mais torres em cima, recuadas da calçada quando cabe. */
function torres(x: Contexto): Plano | null {
  const { reg, chao, andares } = x;
  const r = sorteio(x.semente * 5407 + 11);
  const voltas = reg.contornos();
  const f = frontal(voltas);
  const maior = reg.corpos(1)[0];
  if (!f || !maior || voltas.length !== 1 || f.x1 - f.x0 < 4) return null;
  const [larga, funda] = [maior.x1 - maior.x0, maior.z1 - maior.z0];
  const L = f.x1 - f.x0;
  const niveis = andares >= 7 && reg.area > 260 ? 2 : 1;
  const alturas = [0, 0.25, 0.5, 0.75, 1].map((t) => chao(f.x0 + L * t, f.z));
  const [baixo, alto] = [Math.min(...alturas), Math.max(...alturas)];
  const PE_BASE = 3.1;
  const y1 = alto + 3.5 + (niveis - 1) * PE_BASE;
  const fundo = Math.min(baixo, ...voltas.flat().map((p) => chao(p[0], p[1]))) - 0.4;
  const idade = r() * 0.8;
  const { parede: c0, detalhe: c1 } = x.pintura;
  const parede0 = sujo(x.acabado % 7 === 3 ? 'pastilha' : 'reboco', c0, idade);
  const detalhe = sujo('reboco', c1, idade);
  const embasamento = [acabamento('pedra', '#fff8ec', { sujeira: 0.3 }), acabamento('pastilha', '#7f8b8f', { sujeira: 0.35 }), acabamento('tijolinho', '#ffffff', { sujeira: 0.3 }), acabamento('liso', '#8a8178', { aspereza: 0.5, sujeira: 0.3 }), acabamento('liso', '#4a4845', { aspereza: 0.45, sujeira: 0.3 }), detalhe][x.acabado % 6]!;
  const pe = 2.9;

  // uma torre só em lote comum; terreno de condomínio leva duas ou mais, uma ao lado da outra
  const [mw, mf] = [22, 19];
  const quantas = Math.max(1, Math.min(4, Math.round(larga / 27)));
  const recuo = funda > 15 ? Math.min(3, (funda - 12) / 2) : funda > 12 ? 0.6 : 0;
  const deLado = (larga / quantas > 13 ? 1.6 : 0) + (quantas > 1 ? 1.4 : 0);
  const corpos: { ret: Ret; andares: number }[] = [];
  for (let i = 0; i < quantas; i++) {
    const [a, b] = [maior.x0 + (larga * i) / quantas + deLado, maior.x0 + (larga * (i + 1)) / quantas - deLado];
    const w = Math.min(mw, b - a);
    const m0 = (a + b) / 2;
    const z1 = maior.z1 - recuo;
    corpos.push({ ret: { x0: m0 - w / 2, x1: m0 + w / 2, z0: Math.max(maior.z0 + (funda > 15 ? 1 : 0), z1 - mf), z1 }, andares: Math.max(3, andares - niveis - (i % 2 ? 1 : 0)) });
  }

  // térreo: garagem numa ponta, hall de vidro na outra
  const naEsquerda = chance(r, 0.5);
  const g = L > 7.5 ? 3.2 : 2.7;
  const gx = naEsquerda ? 0.5 : L - 0.5 - g;
  const hx = L > 6.6 ? (naEsquerda ? L - 4 : 0.6) : naEsquerda ? Math.min(L - 1.3, gx + g + 0.4) : 0.3;
  const hw = L > 6.6 ? 3.4 : Math.max(0.95, L - g - 1.3);
  const pisoHall = Math.max(chao(f.x0 + hx, f.z), chao(f.x0 + hx + hw, f.z)) + 0.06;
  const pisoG = Math.max(chao(f.x0 + gx, f.z), chao(f.x0 + gx + g, f.z)) + 0.03;
  // em frente estreita não cabem os dois: fica só a garagem
  const temHall = hx > gx + g + 0.1 || hx + hw < gx - 0.1;
  const garagem: Boca = { x0: gx, x1: gx + g, y0: pisoG, y1: pisoG + 2.5, fundo: 0.3 - FOLHA };
  const hall: Boca = { x0: hx, x1: hx + hw, y0: pisoHall, y1: pisoHall + 2.6, fundo: 0.35 };
  const jeitoGuarda = (['vidro', 'meia', 'alvenaria', 'vidro', 'alvenaria', 'vidro'] as const)[x.acabado % 6]!;
  const pisos: Plano['pisos'] = [];
  const rampa = entrada(x, f.x0 + gx - 0.2, f.x0 + gx + g + 0.2, f.z);
  const caminho = temHall ? entrada(x, f.x0 + hx, f.x0 + hx + hw, f.z) : null;
  if (rampa) pisos.push(rampa);
  if (caminho) pisos.push(caminho);
  const topo = Math.max(...corpos.map((c) => y1 + c.andares * pe + 1));
  const c = girarPara(voltas[0]!, f);
  const olha = x.olhares(c);
  // guarita no jardim da frente, entre a rampa e o caminho de quem chega a pé
  const [vao0, vao1] = naEsquerda ? [gx + g + 0.35, hx - 0.2] : [hx + hw + 0.2, gx - 0.35];
  const cabine = temHall && x.recuo > 3.4 && vao1 - vao0 > 2 ? { x0: f.x0 + (naEsquerda ? vao0 : vao1 - 1.9), x1: f.x0 + (naEsquerda ? vao0 + 1.9 : vao1), z0: f.z + Math.min(x.recuo - 2, 6) - 0.2, z1: f.z + Math.min(x.recuo - 2, 6) + 1.6 } : null;
  const pisoCabine = cabine ? Math.max(...[cabine.x0, cabine.x1].flatMap((u) => [cabine.z0, cabine.z1].map((w) => x.assente(u, w)))) + 0.08 : 0;
  const solidos: Plano['solidos'] = [...comBocas(c, temHall ? [garagem, hall] : [garagem], fundo, y1 + 0.9), ...corpos.map((c) => ({ volta: volta(c.ret), base: y1, topo }))];
  if (cabine) solidos.push({ volta: volta(cabine), base: pisoCabine - 0.8, topo: pisoCabine + 2.5 });

  return { solidos, pisos, carros: [], desenhar: (m) => {
    const s = sorteio(x.semente * 37 + 9);
    if (cabine) guarita(m, cabine, pisoCabine, parede0, detalhe);
    m.andar(temHall ? pisoHall : pisoG, temHall ? Math.min(2.9, y1 - pisoHall) : 2.7, c);
    c.forEach((a, i) => aoPe(m, chao, a, c[(i + 1) % c.length]!, (l) => {
      const v: Vao[] = [];
      if (i === 0 && temHall) m.abertura('vidro', hx, hx + hw, hall.y0, hall.y1, hall.fundo);
      if (i === 0) {
        v.push({ ...garagem, recuo: garagem.fundo + FOLHA, desenhar: enrolar(acabamento('enrolar', ['#d9d7cf', '#4a4f52', '#8d9294', '#6b4a34'][x.cor % 4]!, { sujeira: 0.35 })) });
        if (temHall) v.push({ ...hall, recuo: hall.fundo, desenhar: janelaDeAndar(PRETA, s, hw > 2 ? 4 : 2, false) });
      }
      // a garagem respira por vãos com brise em cada nível
      const n = Math.floor(l / 3.4);
      const b = c[(i + 1) % c.length]!;
      for (let k = i && olha[i] === 'rua' ? 0 : 1; k < niveis; k++) for (let j = 0; j < n; j++) {
        const y = y1 - PE_BASE * (niveis - k);
        const [t0, t1] = [(j + 0.1) / n, (j + 0.9) / n].map((t) => chao(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)) as [number, number];
        if (y + 0.6 < Math.max(t0, t1)) continue;
        v.push({ x0: (l * j) / n + 0.3, x1: (l * (j + 1)) / n - 0.3, y0: y + 0.95, y1: y + 2.35, recuo: 0.25, desenhar: (mm, q) => {
          mm.com({ luz: 0.4 }, () => mm.placa(q.x0, q.x1, q.y0, q.y1, -q.recuo, ESCURO));
          for (let b = 0; b < 5; b++) mm.caixa(q.x0, q.x1, q.y0 + 0.1 + b * 0.27, q.y0 + 0.2 + b * 0.27, -0.2, -0.02, detalhe, 'fcb');
        } });
      }
      parede(m, 0, l, fundo, y1 + 0.9, m.simples ? [] : v, olha[i] === 'rua' ? embasamento : parede0, y1 + 0.9);
      if (i && olha[i] === 'rua' && l > 3.4) subsolo(m, l, y1 - PE_BASE * niveis, aoLongo(chao, a, b, l), sorteio(x.semente * 37 + 80 + i));
      if (m.simples && i === 0) m.placa(gx, gx + g, pisoG, pisoG + 2.5, 0.02, ALUMINIO);
      if (m.simples) for (const q of v.slice(i !== 0 ? 0 : temHall ? 2 : 1)) m.placa(q.x0, q.x1, q.y0, q.y1, 0.02, ESCURO);
      if (i !== 0) return;
      if (temHall) m.caixa(hx - 0.4, hx + hw + 0.4, pisoHall + 2.75, pisoHall + 2.98, 0, 1.5, detalhe, 'fedcb');
      m.caixa(0, l, y1 - 0.12, y1 + 0.04, 0, 0.08, detalhe, 'fcb');
      // tartaruga da garagem e o canteiro na beira da base
      if (!m.simples) m.com({ classe: 'miudo' }, () => m.caixa(gx + g + 0.08, gx + g + 0.24, pisoG + 2.2, pisoG + 2.45, 0, 0.12, acabamento('liso', '#d8a91f', { aspereza: 0.6 }), 'fedcb'));
    }));
    platibanda(m, c, y1, 0.9, embasamento, CONCRETO);
    cobertura(m, c, y1 + 0.03, PISO, 0);
    if (!m.simples && recuo > 1.4) m.calado(() => m.em({ x: f.x0, z: f.z, dx: 1, dz: 0 }, () => { for (let k = 0.8; k + 2.2 < L; k += 2.6) cercaViva(m, k, k + 2.2, y1 + 0.55, -0.45, 0.75, 0.5, s); }));
    corpos.forEach((t, i) => {
      const cume = apartamentos(m, {
        contorno: volta(t.ret), olhares: x.olhares(volta(t.ret), y1), y0: y1, andares: t.andares, pe, parede: parede0, detalhe, esquadria: [ALUMINIO, BRANCA, PRETA, BRONZE][x.acabado % 4]!, guarda: jeitoGuarda, sai: recuo > 1.4 || x.recuo > 2 ? 1.4 : 1.0,
        fechadas: (x.acabado % 5) * 0.2 + 0.1, portico: x.acabado % 2 === 0, faixa: (['meio', 'quinas', ''] as const)[x.cor % 3]!, semente: x.semente + 191 * (i + 1),
        feitio: (['sacadas', 'sacadas', 'corrida', 'sacadas', 'faixas', 'sacadas', 'corrida', 'lisa'] as const)[(x.acabado * 3 + x.cor + i) % 8]!, cegas: quantas > 1 || deLado > 1.5 ? 0.12 : 0.45, idade, ...noJeito(x.pintura),
      });
      coroa(m, (t.ret.x0 + t.ret.x1) / 2, (t.ret.z0 + t.ret.z1) / 2 - 1, cume - 0.9, Math.min(t.ret.x1 - t.ret.x0, t.ret.z1 - t.ret.z0) > 8, parede0, x.pintura.topo ? sujo('reboco', x.pintura.topo, idade) : parede0, s);
    });
  } };
}

/** Guarita do porteiro: uma cabine de alvenaria com vidro escuro em volta e a laje que passa da parede. */
function guarita(m: Malha, q: Ret, piso: number, parede0: Acabamento, detalhe: Acabamento): void {
  const teto = piso + 2.5;
  m.com({ solo: piso }, () => {
    volta(q).forEach((a, i, c) => m.entre(a, c[(i + 1) % c.length]!, (l) => {
      m.placa(0, l, piso - 0.8, teto, 0, parede0, { topo: teto });
      if (i === 2) return;
      vidro(m, 0.15, l - 0.15, piso + 1, piso + 2.1, 0.015, () => 0.5, 0.1);
      m.com({ classe: 'miudo' }, () => {
        for (const x of [0.13, l / 2 - 0.02, l - 0.17]) m.caixa(x, x + 0.04, piso + 1, piso + 2.1, 0, 0.035, PRETA, 'fed');
        m.caixa(0.1, l - 0.1, piso + 0.94, piso + 1, 0, 0.05, GRANITO, 'fcb');
      });
    }));
    m.caixa(q.x0 - 0.35, q.x1 + 0.35, teto, teto + 0.16, q.z0 - 0.35, q.z1 + 0.35, detalhe, 'ftedcb', { topo: teto + 0.16 });
  });
}

const CHAPAS = ['#d6d9d8', '#7f9aa8', '#c9c2ae', '#5f7f6b', '#e4e2da', '#8a5a4a', '#a9b1b4', '#3f5f7f', '#cfd4cf'] as const;
const FAIXAS = ['#2f5f8a', '#a5382c', '#2f6b48', '#d08a2a', '#3a3f43', '#1f4a6b', '#8f3f34'] as const;

/** Quanto a colisão do barracão passa da chapa: a mureta e as colunas dele saem da parede. */
const FOLGA_BARRACAO = 0.045;

/** As portas de caminhão na frente de um barracão de `l` metros. */
const portasDe = (g: Pick<Barracao, 'portas' | 'piso' | 'alto'>, l: number): Boca[] => Array.from({ length: g.portas }, (_, j) => {
  const cx = (l * (j + 0.5)) / g.portas;
  const w = Math.min(2.4, l / g.portas / 2 - 0.5);
  return { x0: cx - w, x1: cx + w, y0: g.piso, y1: g.piso + Math.min(4.6, g.alto - 1.4), fundo: 0.15 };
});

interface Barracao { reg: Regiao; alto: number; telha: Acabamento; chapa: Acabamento; faixa: Acabamento; fundo: number; piso: number; portas: number; chao: Contexto['chao'] }

/** A altura do chão ao longo do lado `a`-`b`, que tem `l` metros. */
const aoLongo = (chao: Contexto['chao'], a: Ponto, b: Ponto, l: number) => (x: number): number => chao(a[0] + ((b[0] - a[0]) * x) / l, a[1] + ((b[1] - a[1]) * x) / l);

/** Desenha uma parede com o barro do pé na altura do terreno dali, e não na da frente do prédio. */
function aoPe(m: Malha, chao: Contexto['chao'], a: Ponto, b: Ponto, desenhar: (l: number) => void): void {
  m.com({ solo: Math.min(chao(a[0], a[1]), chao((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), chao(b[0], b[1])) }, () => m.entre(a, b, desenhar));
}

const ZINCADA = acabamento('fibrocimento', '#dfe5e6', { sujeira: 0.2, baixo: 'mofo', falha: 0.12 });

/** Galpão de estrutura metálica: mureta de concreto, chapa, portas grandes e telhado de duas águas. */
function barracao(m: Malha, g: Barracao, r: Sorte): void {
  const [y1, k] = [g.piso + g.alto, 0.15];
  const f = frontal(g.reg.contornos())!;
  for (const c of g.reg.contornos()) m.andar(g.piso, g.alto - 0.3, girarPara(c, f));
  for (const c of g.reg.contornos()) girarPara(c, f).forEach((a, i, v) => aoPe(m, g.chao, a, v[(i + 1) % v.length]!, (l) => {
    const naRua = i === 0;
    const vaos = naRua ? portasDe(g, l).map((q): Vao => ({ ...q, recuo: q.fundo + FOLHA, desenhar: enrolar(acabamento('enrolar', '#b4b8b6', { sujeira: 0.45 }), chance(r, 0.25) ? 0.5 : 0, ESCURO) })) : [];
    parede(m, 0, l, g.fundo, y1, vaos, g.chapa, y1);
    const livre = (x0: number, x1: number) => !vaos.some((q) => q.x1 > x0 && q.x0 < x1);
    // mureta, coluna de aço a cada vão e a faixa da cor da firma
    let x = 0;
    for (const q of [...vaos, { x0: l, x1: l }]) {
      if (q.x0 - x > 0.1) m.caixa(x, q.x0, g.fundo, g.piso + 1.1, 0, 0.07, CONCRETO, 'fc', { topo: g.piso + 1.1 });
      x = q.x1;
    }
    m.placa(0, l, y1 - 0.95, y1 - 0.35, 0.012, g.faixa, { topo: y1 });
    const n = Math.max(1, Math.round(l / 5.5));
    if (!m.simples) for (let j = 0; j <= n; j++) {
      const px = Math.min(l - 0.12, Math.max(0.12, (l * j) / n));
      if (livre(px - 0.12, px + 0.12)) m.caixa(px - 0.12, px + 0.12, g.piso, y1, 0, 0.09, g.chapa, 'fed', { topo: y1 });
    }
    if (!naRua && l > 8) for (let j = 0; j < n; j++) vidro(m, (l * j) / n + 0.6, (l * (j + 1)) / n - 0.6, y1 - 2.1, y1 - 1.25, 0.03, m.simples ? () => 0.5 : r, 0.9);
    if (naRua) for (const q of vaos) m.caixa(q.x0 - 0.5, q.x1 + 0.5, q.y1 + 0.3, q.y1 + 0.42, 0, 1.6, ZINCO, 'fedcb');
    if (!m.simples && !naRua && l > 8) descida(m, 0.4, g.fundo + 0.4, y1, 0, 0.3);
  }));
  for (const q of g.reg.corpos(4)) {
    const deitado = q.x1 - q.x0 > (q.z1 - q.z0) * 1.15;
    const desenhar = (x0: number, x1: number, z0: number, z1: number): void => {
      const [b, aba, zm] = [0.35, 0.2, (z0 + z1) / 2];
      const base = y1 - b * k;
      const cume = y1 + ((z1 - z0) / 2) * k;
      const [a0, a1] = [x0 - aba, x1 + aba];
      for (const agua of [[[a0, base, z1 + b], [a1, base, z1 + b], [a1, cume, zm], [a0, cume, zm]], [[a1, base, z0 - b], [a0, base, z0 - b], [a0, cume, zm], [a1, cume, zm]]] as P3[][]) m.face(agua, g.telha, ondaDaChapa(g.telha, agua));
      m.placa(a0, a1, base - 0.2, base, z1 + b, ZINCO);
      m.face([[a1, base - 0.2, z0 - b], [a0, base - 0.2, z0 - b], [a0, base, z0 - b], [a1, base, z0 - b]], ZINCO);
      const oitao: P3[] = [[x1, y1 - 0.01, z1], [x1, y1 - 0.01, z0], [x1, cume - 0.02, zm]];
      m.face(oitao, g.chapa, { topo: cume });
      m.face(oitao.map(([, h, z]): P3 => [x0, h, z]).reverse(), g.chapa, { topo: cume });
      for (const [p, s] of [[a0, -1], [a1, 1]] as const) for (const [de, ate] of [[z1 + b, zm], [zm, z0 - b]] as const) {
        const [h0, h1] = de === zm ? [cume, base] : [base, cume];
        const t: P3[] = [[p, h0 - 0.2, de], [p, h1 - 0.2, ate], [p, h1, ate], [p, h0, de]];
        m.face(s > 0 ? t : t.reverse(), ZINCO);
      }
      // exaustores que giram com o vento
      if (!m.simples) for (let e = x0 + 4; e < x1 - 3; e += 7) {
        m.tubo([e, cume - 0.2, zm], [e, cume + 0.25, zm], 0.28, ZINCO, 8);
        m.tubo([e, cume + 0.25, zm], [e, cume + 0.62, zm], 0.36, ALUMINIO, 10, 0.2, true);
      }
    };
    if (deitado) desenhar(q.x0, q.x1, q.z0, q.z1);
    else m.em({ x: 0, z: 0, dx: 0, dz: -1 }, () => desenhar(-q.z1, -q.z0, q.x0, q.x1));
  }
}

function galpao(x: Contexto): Plano | null {
  const r = sorteio(x.semente * 4507 + 17);
  const voltas = x.reg.contornos();
  const f = frontal(voltas);
  if (!f || voltas.length !== 1 || f.x1 - f.x0 < 4) return null;
  const alturas = voltas.flat().map((p) => x.chao(p[0], p[1]));
  const [baixo, naFrente] = [Math.min(...alturas), Math.max(x.chao(f.x0, f.z), x.chao(f.x1, f.z))];
  const piso = naFrente + 0.06;
  // o que se mede de cima vai até perto da cumeeira; a parede para um pouco antes
  const alto = x.altura ? Math.min(13, Math.max(3.8, x.altura - 0.5)) : entre(r, 6, 8.2) * (x.reg.area < 350 ? 0.78 : 1);
  const g: Barracao = {
    reg: x.reg, chao: x.chao, piso, fundo: Math.min(baixo, naFrente) - 0.4, alto, telha: chapaVista(x.telhado, ZINCADA), portas: Math.max(1, Math.min(4, Math.round((f.x1 - f.x0) / 11))),
    chapa: acabamento('enrolar', CHAPAS[x.cor % CHAPAS.length]!, { sujeira: entre(r, 0.15, 0.6) }), faixa: acabamento('liso', FAIXAS[x.acabado % FAIXAS.length]!, { aspereza: 0.7, sujeira: 0.3 }),
  };
  const patio = x.recuo > 0.8 ? [{ a: PATIO, quadros: tapete({ x0: f.x0, x1: f.x1, z0: f.z, z1: f.z + Math.min(24, x.recuo) - 0.25 }, x.assente, 2.4) }] : [];
  return { solidos: comBocas(girarPara(voltas[0]!, f), portasDe(g, f.x1 - f.x0), g.fundo, piso + g.alto, FOLGA_BARRACAO), pisos: patio, carros: [], desenhar: (m) => m.com({ solo: naFrente }, () => barracao(m, g, sorteio(x.semente * 3 + 1))) };
}

/** Barracão medido com mais do que isto (m) não é barracão: é silo, moinho ou torre de elevador de grãos. */
const SILO = 16;
const ACO = acabamento('enrolar', '#d3d8da', { aspereza: 0.7, sujeira: 0.25, metal: true });
const LISO = acabamento('liso', '#c5cacc', { aspereza: 0.6, sujeira: 0.3, metal: true });

/** Um silo de chapa em pé: base de concreto em `baixo`, corpo de `base` até `alto` metros acima e a tampa em cone. */
function silo(m: Malha, px: number, pz: number, raio: number, baixo: number, base: number, alto: number): void {
  const lados = m.simples ? 12 : 24;
  m.tubo([px, baixo - 0.4, pz], [px, base + 0.5, pz], raio + 0.2, CONCRETO, lados);
  m.tubo([px, base + 0.5, pz], [px, base + 0.5 + alto, pz], raio, ACO, lados);
  m.tubo([px, base + 0.5 + alto, pz], [px, base + 0.5 + alto + raio * 0.5, pz], raio + 0.12, LISO, lados, 0.7, true);
  if (m.simples) return;
  for (let i = 0; i < 24; i += 2) {
    const [a, b] = [Math.cos((i / 24) * Math.PI * 2), Math.sin((i / 24) * Math.PI * 2)];
    m.tubo([px + a * (raio + 0.02), base + 0.5, pz + b * (raio + 0.02)], [px + a * (raio + 0.02), base + 0.5 + alto, pz + b * (raio + 0.02)], 0.05, LISO, 4);
  }
  // escada de marinheiro com gaiola
  m.com({ classe: 'miudo' }, () => {
    for (const d of [-0.25, 0.25]) m.tubo([px + d, base + 0.6, pz + raio + 0.12], [px + d, base + 0.5 + alto, pz + raio + 0.12], 0.025, ZINCO, 4);
    for (let y = base + 1; y < base + alto; y += 0.45) m.caixa(px - 0.25, px + 0.25, y, y + 0.03, pz + raio + 0.1, pz + raio + 0.13, ZINCO, 'fcb');
  });
}

/** A bateria de silos de um contorno alto e estreito, lado a lado, com a torre do elevador de grãos encostada na ponta. */
function silos(x: Contexto): Plano | null {
  const maior = x.reg.corpos(1)[0];
  if (!maior || !x.altura) return null;
  const [larga, funda] = [maior.x1 - maior.x0, maior.z1 - maior.z0];
  const [comprido, curto] = [Math.max(larga, funda), Math.min(larga, funda)];
  if (curto < 5 || curto > 20) return null;
  const T = 1.1;
  // a torre fica na ponta quando sobra lugar
  const n = Math.max(1, Math.min(6, Math.round((comprido - T * 2) / curto)));
  const raio = Math.min(curto, (comprido - T * 2 - 0.4) / n) / 2 - 0.25;
  if (raio < 2) return null;
  const no = (t: number): Ponto => (larga >= funda ? [maior.x0 + t, (maior.z0 + maior.z1) / 2] : [(maior.x0 + maior.x1) / 2, maior.z0 + t]);
  const passo = (comprido - T * 2 - 0.4) / n;
  const pes = Array.from({ length: n }, (_, i) => no(passo * (i + 0.5)));
  const [tx, tz] = no(comprido - T);
  const quinas = volta(maior).map((p) => x.chao(p[0], p[1]));
  const [baixo, base] = [Math.min(...quinas), Math.max(...quinas)];
  const alto = Math.min(34, x.altura - raio * 0.5 - 0.5);
  const alta = base + 0.5 + alto + raio * 0.5 + 4;
  return {
    pisos: [], carros: [],
    solidos: [...pes.map(([px, pz]) => ({ volta: roda(px, pz, raio + 0.2, 24), base: baixo - 0.4, topo: base + alto })), { volta: volta({ x0: tx - T, x1: tx + T, z0: tz - T, z1: tz + T }), base: baixo - 0.4, topo: alta }],
    desenhar: (m) => m.com({ solo: base }, () => {
      for (const [px, pz] of pes) silo(m, px, pz, raio, baixo, base, alto);
      m.caixa(tx - T, tx + T, baixo - 0.4, alta, tz - T, tz + T, ACO, 'fted', { topo: alta });
      m.caixa(tx - T - 0.15, tx + T + 0.15, alta, alta + 0.18, tz - T - 0.15, tz + T + 0.15, ZINCO, 'ftedcb');
      m.entre([tx, tz], pes[0]!, (l) => m.caixa(0, l, alta - 3, alta - 2.2, -0.45, 0.45, LISO, 'ftedcb'));
    }),
  };
}

/** Cooperativa: o armazém de um lado, a fila de silos do outro, a torre do elevador de grãos e a passarela em cima. */
function cooperativa(x: Contexto): Plano | null {
  const r = sorteio(x.semente * 3907 + 23);
  const maior = x.reg.corpos(1)[0];
  if (!maior || areaRet(maior) < 700) return null;
  const [larga, funda] = [maior.x1 - maior.x0, maior.z1 - maior.z0];
  const aoLado = larga >= funda;
  if (Math.max(larga, funda) < 34 || Math.min(larga, funda) < 13) return null;
  const parte = entre(r, 0.42, 0.52);
  const naDireita = chance(r, 0.5);
  // em lote fundo o armazém fica atrás e os silos na frente, que é por onde o caminhão entra
  const armazem: Ret = aoLado ? { ...maior, ...(naDireita ? { x1: maior.x0 + larga * parte } : { x0: maior.x1 - larga * parte }) } : { ...maior, z1: maior.z0 + funda * parte };
  const resto: Ret = aoLado ? { ...maior, ...(naDireita ? { x0: armazem.x1 + 4.4 } : { x1: armazem.x0 - 4.4 }) } : { ...maior, z0: armazem.z1 + 4.4 };
  const [rl, rf] = [resto.x1 - resto.x0, resto.z1 - resto.z0];
  const [comprido, curto] = [Math.max(rl, rf), Math.min(rl, rf)];
  const raio = Math.min(6.2, curto / 2 - 0.5, comprido / 4 - 0.4);
  if (raio < 2.4) return null;
  const n = Math.min(4, Math.floor(comprido / (raio * 2 + 0.8)));
  // com a altura medida de cima, os silos vão até ela
  const alto = x.altura && x.altura >= SILO ? Math.min(30, x.altura - raio * 0.5 - 0.5) : Math.min(17, raio * 2 + entre(r, 4, 6));
  const silos = Array.from({ length: n }, (_, i): Ponto => { const t = (comprido * (i + 0.5)) / n; return rl >= rf ? [resto.x0 + t, (resto.z0 + resto.z1) / 2] : [(resto.x0 + resto.x1) / 2, resto.z0 + t]; });
  const torre: Ponto = aoLado ? [naDireita ? armazem.x1 + 2.1 : armazem.x0 - 2.1, (resto.z0 + resto.z1) / 2] : [(resto.x0 + resto.x1) / 2, armazem.z1 + 2.1];
  const quinas = [...volta(maior).map((p) => x.chao(p[0], p[1])), ...silos.map((p) => x.chao(p[0], p[1]))];
  const [baixo, cima] = [Math.min(...quinas), Math.max(...quinas)];
  const piso = Math.max(x.chao(armazem.x0, armazem.z1), x.chao(armazem.x1, armazem.z1)) + 0.06;
  const base = Math.max(cima, piso);
  const g: Barracao = { reg: Regiao.doRet(armazem), chao: x.chao, piso, fundo: baixo - 0.4, alto: entre(r, 7, 8.6), telha: chapaVista(x.telhado, ZINCADA), portas: 1, chapa: acabamento('enrolar', CHAPAS[x.cor % CHAPAS.length]!, { sujeira: 0.35 }), faixa: acabamento('liso', FAIXAS[x.acabado % FAIXAS.length]!, { aspereza: 0.7, sujeira: 0.3 }) };
  const cumeSilo = base + 0.5 + alto + raio * 0.5;
  const patio = { a: PATIO, quadros: tapete(aoLado ? { ...maior, ...(naDireita ? { x0: armazem.x1 } : { x1: armazem.x0 }), z1: maior.z1 + Math.max(0, Math.min(24, x.recuo) - 0.25) } : { ...maior, z0: armazem.z1, z1: maior.z1 + Math.max(0, Math.min(24, x.recuo) - 0.25) }, x.assente, 2.4) };
  const T = 1.3;
  return {
    pisos: [patio], carros: [],
    solidos: [...comBocas(volta(armazem), portasDe(g, armazem.x1 - armazem.x0), g.fundo, piso + g.alto, FOLGA_BARRACAO), ...silos.map(([px, pz]) => ({ volta: roda(px, pz, raio + 0.2, 24), base: baixo - 0.4, topo: base + alto })), { volta: volta({ x0: torre[0] - T, x1: torre[0] + T, z0: torre[1] - T, z1: torre[1] + T }), base: baixo - 0.4, topo: cumeSilo + 6 }],
    desenhar: (m) => {
      const s = sorteio(x.semente * 5 + 1);
      m.com({ solo: piso }, () => barracao(m, g, s));
      m.com({ solo: base }, () => {
        for (const [px, pz] of silos) silo(m, px, pz, raio, baixo, base, alto);
        // a torre do elevador e a passarela que leva o grão até a boca de cada silo
        const [tx, tz] = torre;
        const alta = cumeSilo + 6;
        m.caixa(tx - T, tx + T, baixo - 0.4, alta, tz - T, tz + T, g.chapa, 'fted', { topo: alta });
        m.caixa(tx - T - 0.15, tx + T + 0.15, alta, alta + 0.18, tz - T - 0.15, tz + T + 0.15, ZINCO, 'ftedcb');
        const ultimo = silos.reduce((a, b) => (Math.hypot(b[0] - tx, b[1] - tz) > Math.hypot(a[0] - tx, a[1] - tz) ? b : a));
        m.entre([tx, tz], ultimo, (l) => {
          m.caixa(0, l, cumeSilo + 0.5, cumeSilo + 1.3, -0.5, 0.5, LISO, 'ftedcb');
          if (m.simples) return;
          m.com({ classe: 'miudo' }, () => { for (const z of [-0.95, 0.9]) { m.caixa(0, l, cumeSilo + 1.4, cumeSilo + 1.45, z, z + 0.05, g.faixa, 'ftc'); for (let p = 0.5; p < l; p += 1.6) m.caixa(p, p + 0.04, cumeSilo + 0.5, cumeSilo + 1.45, z, z + 0.04, g.faixa, 'fted'); } });
          m.caixa(0, l, cumeSilo + 0.42, cumeSilo + 0.5, -1, 1, ZINCO, 'ftb');
        });
        // tubo inclinado da torre para o armazém
        const alvo: P3 = [(armazem.x0 + armazem.x1) / 2, piso + g.alto + 1.2, (armazem.z0 + armazem.z1) / 2];
        m.tubo([tx, alta - 1.5, tz], alvo, 0.22, LISO, 8);
        if (!m.simples) m.caixa(tx - 2.6, tx + 2.6, base + 0.02, base + 0.05, tz + T + 0.4, tz + T + 4.5, CIMENTO_VELHO, 'c');
      });
    },
  };
}

/** Escolhe e planeja o prédio de um contorno. Nulo quando ele não tem quinas retas ou não cabe nada disto nele. */
export function planejarEdificio(l: LoteDePredio): Edificio | null {
  const lugar = noLote(l.contorno, l.frente);
  const reg = lugar && Regiao.de(l.contorno.map(lugar.local));
  if (!lugar || !reg || reg.area < 60) return null;
  const { q, c, mapa } = lugar;
  const cx = reg.caixa;
  const mo = modeloEm(...mapa((cx.x0 + cx.x1) / 2, (cx.z0 + cx.z1) / 2));
  const borda = (x: number, z: number): number => l.borda(...mapa(x, z));
  const ctx: Contexto = {
    pintura: l.pintura ?? pinturaEm(...mapa((cx.x0 + cx.x1) / 2, (cx.z0 + cx.z1) / 2)), reg, andares: l.andares, semente: l.semente, cor: mo.parede, acabado: mo.acabado, recuo: Math.max(0, Math.min(borda(0, 0), borda(c / 2, 0), borda(c, 0))), altura: l.altura, telhado: l.telhado,
    chao: (x, z) => l.chao(...mapa(x, z)), assente: (x, z) => l.assente(...mapa(x, z)),
    olhares: (v, y0 = Infinity) => v.map((p, i): Olhar => {
      const q = v[(i + 1) % v.length]!;
      const olhar = i === 0 ? 'rua' : olharDe(p, q, borda, l.vizinho && ((x, z) => l.vizinho!(...mapa(x, z))));
      const sobe = (t: number): boolean => l.chao(...mapa(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t)) > y0 - PASSA_CARRO;
      return i && olhar === 'rua' && [0, 0.25, 0.5, 0.75, 1].some(sobe) ? 'fundo' : olhar;
    }),
  };
  const [mx, mz] = mapa((cx.x0 + cx.x1) / 2, (cx.z0 + cx.z1) / 2);
  const candidatos: readonly [TipoEdificio, (x: Contexto) => Plano | null][] = l.uso === 'galpao'
    ? [...((l.altura ?? 0) >= SILO || (Math.hypot(mx, mz) > 2200 && l.semente % 4 === 0) ? [['cooperativa', cooperativa] as [TipoEdificio, typeof cooperativa]] : []), ...((l.altura ?? 0) >= SILO ? [['silos', silos] as [TipoEdificio, typeof silos]] : []), ['galpao', galpao]]
    : l.andares >= 6 || reg.area > 900 ? [['torre', torres]] : [['pilotis', pilotis], ['torre', torres]];
  for (const [tipo, planejar] of candidatos) {
    const p = planejar(ctx);
    if (!p) continue;
    const noMapa = (v: readonly Ponto[]): Ponto[] => v.map(([u, w]): Ponto => mapa(u, w));
    return {
      tipo,
      solidos: p.solidos.map((s) => ({ contorno: noMapa(s.volta), base: s.base, topo: s.topo })),
      pisos: p.pisos.flatMap((k) => k.quadros.map((n) => n.map(([x, y, z]): P3 => { const [u, w] = mapa(x, z); return [u, y, w]; }))),
      carros: p.carros.map((k): Guardado => { const eixo = (z: number): P3 => { const [u, w] = mapa(k.x, z); return [u, ctx.assente(k.x, z), w]; }; return { tras: eixo(k.z + 1.25), frente: eixo(k.z - 1.25), semente: k.semente }; }),
      porta: mapa(c / 2, Math.max(0, borda(c / 2, 0)) + 0.6),
      desenhar: (m) => m.em(q, () => m.com({ semente: (mo.parede * 18 + mo.acabado) / 324 }, () => {
        p.desenhar(m);
        m.com({ classe: m.simples ? 'longe' : 'chao' }, () => { for (const k of p.pisos) for (const n of k.quadros) m.face(n, k.a); });
      })),
    };
  }
  return null;
}
