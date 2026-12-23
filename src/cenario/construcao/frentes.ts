import { type Acabamento, acabamento } from '../camadas';
import type { Malha } from '../malha';
import { type TipoPortao, portao } from './aberturas';
import { interfone, medidor } from './miudezas';
import { type Pendurada, type Velhice, desenharPendurada, desenharVelhice } from './muro-velho';
import { CONCRETO, FIO, type Paleta, type Sorte, TIJOLO, ZINCO, chance, entre } from './paleta';
import { sorteio } from '../ruido';

export type TipoFrente = 'gradeBaixa' | 'muroAlto' | 'pedra' | 'cerca' | 'mureta' | 'tijolo';

export interface Frente {
  tipo: TipoFrente;
  /** Comprimento da frente do terreno. */
  largura: number;
  /** Altura do chão da calçada ao longo da frente. */
  chao(a: number): number;
  /** Nível do quintal: onde ele é mais alto que a calçada, o muro segura a terra. */
  quintal: number;
  /** Portão de carro e portão de gente, em metros a partir da esquerda. */
  carro?: readonly [number, number];
  gente?: readonly [number, number];
  portao: TipoPortao;
  /** Altura da parte cheia. Sem ela, é sorteada na medida do tipo. */
  altura?: number;
  /** De que lado fica o padrão de luz. Sem ele, é sorteado; nulo é trecho sem padrão. */
  padrao?: 'esquerda' | 'direita' | null;
}

/** Lado do pilar em que o portão se prende. */
export const PILAR = 0.24;
/** O portão quase não recua: a colisão da frente do terreno é uma parede só, na linha do muro. */
const RECUO_PORTAO = -0.02;
/** Espessura do que está na linha da rua: cabe dentro da caixa de colisão do muro. */
const ESPESSURA = 0.16;
const PASSO_DEGRAU = 2.5;
/** Em quantos degraus se corta um trecho de muro: na ladeira ele não acompanha o chão, desce aos pedaços. */
export const degrausDoMuro = (comprimento: number, desnivel: number): number => (Math.abs(desnivel) > 0.12 ? Math.max(1, Math.round(comprimento / PASSO_DEGRAU)) : 1);
/** Altura do portão acima da ponta mais alta da calçada dele. */
export const altoDoPortao = (tipo: TipoFrente, muro: number, carro: boolean): number => (tipo === 'cerca' ? 1.1 : Math.max(carro ? 2.0 : 1.95, tipo === 'muroAlto' ? muro : 0));

/** O pilar do padrão de luz: meio lado, altura e quanto entra no quintal. Sai para trás da cerca, e ali também se bate. */
export const PADRAO = { meio: 0.2, alto: 2.45, z0: -0.26, z1: 0.005 };
/** O meio do pilar do padrão, na divisa. Toco de muro entre dois prédios não tem, nem a frente em que ele cairia no portão. */
export function lugarDoPadrao(largura: number, vaos: readonly (readonly [number, number])[], lado: 'esquerda' | 'direita'): number | null {
  const x = lado === 'esquerda' ? PADRAO.meio : largura - PADRAO.meio;
  return largura > 3.5 && !vaos.some((v) => x > v[0] - 0.45 && x < v[1] + 0.45) ? x : null;
}

/** Um pedaço do fecho que um carro derruba sozinho, com a caixa em que se bate, no quadro da frente: ao longo dela, para cima e para a rua. */
export interface TrechoDeFecho {
  nome: 'muro' | 'portao';
  x0: number;
  x1: number;
  y0: number;
  y1: number;
  z0: number;
  z1: number;
  /** Até onde sobe o que é de tijolo. Portão e cerca não têm. */
  cheio?: number;
  /** Altura do chão ali, de onde a umidade sobe. */
  solo: number;
  feito:
    | { parte: 'corrida'; pe: number; topo: number; grade: number; eletrica: boolean; interfone?: number; semente: number; chao: readonly [number, number]; velhice?: Velhice; verde?: Pendurada }
    | { parte: 'portao'; tipo: TipoPortao; de: number; topo: number }
    | { parte: 'pilar'; topo: number }
    | { parte: 'padrao'; x: number; topo: number };
}

/** O fecho inteiro de uma frente, já decidido: o mesmo plano é desenhado, posto na física e, na batida, desenhado de novo aos pedaços. */
export interface Fechado {
  tipo: TipoFrente;
  cores: Pick<Paleta, 'parede' | 'ferro' | 'detalhe'>;
  trechos: TrechoDeFecho[];
}

/** Um fecho no lugar dele: o começo da linha, para onde ela vai e o desgaste do que se pinta ali. As alturas dos pedaços já são do mapa. */
export interface Cercado extends Fechado {
  x: number;
  z: number;
  dx: number;
  dz: number;
  semente: number;
}

/** Topo do que segura o carro em cada fecho, acima do chão. */
export const topoFrente = (f: TipoFrente, h: number): number => (f === 'gradeBaixa' || f === 'pedra' ? h + 0.7 : f === 'cerca' ? 1.1 : h);
const corpoDe = ({ tipo, cores }: Fechado): Acabamento => (tipo === 'pedra' ? PEDRA : tipo === 'tijolo' ? TIJOLO : tipo === 'cerca' ? CONCRETO : cores.parede);
const PEDRA = acabamento('pedra', '#a7a39c', { sujeira: 0.6 });

/**
 * Muro, grade ou cerca na frente do terreno, em degraus onde a rua sobe, com os portões abertos nele.
 * Devolve também a altura do topo quando ele é fechado e reto, para a trepadeira passar por cima, e a ponta do cano do padrão, onde chega o fio da rua.
 */
export function planejarFrente(f: Frente, p: Fechado['cores'], r: Sorte): Fechado & { topo: number | null; padrao?: readonly [a: number, y: number] } {
  const vaos = [f.carro, f.gente].filter((v) => v !== undefined).sort((a, b) => a[0] - b[0]);
  const alturas = { gradeBaixa: entre(r, 0.35, 0.8), muroAlto: entre(r, 1.85, 2.35), pedra: entre(r, 0.5, 0.9), cerca: 0.12, mureta: entre(r, 0.75, 1.05), tijolo: entre(r, 1.8, 2.2) };
  const h = f.altura ?? alturas[f.tipo];
  const alto = f.tipo === 'muroAlto' || f.tipo === 'tijolo' ? h : f.tipo === 'cerca' ? 1.15 : f.tipo === 'mureta' ? h : entre(r, 1.5, 1.95);
  const cerca = f.tipo === 'cerca';
  const trechos: TrechoDeFecho[] = [];
  const g = f.gente ?? f.carro;
  // o interfone fica ao lado do portão de quem chega a pé
  let interfone = NaN;
  if (g && f.tipo === 'muroAlto') {
    const q = g[1] + PILAR / 2 < f.largura ? g[1] + PILAR / 2 : g[0] - PILAR / 2;
    const lado = q > g[1] ? q + 0.25 : q - 0.75;
    if (lado > 0.1 && lado < f.largura - 0.7) interfone = lado;
  }
  const corrida = (a: number, b: number): void => {
    const partes = degrausDoMuro(b - a, f.chao(a) - f.chao(b));
    for (let i = 0; i < partes; i++) {
      const [x0, x1] = [a + ((b - a) * i) / partes, a + ((b - a) * (i + 1)) / partes];
      const [c0, c1] = [f.chao(x0), f.chao(x1)];
      const [baixo, cima] = [Math.min(c0, c1), Math.max(c0, c1)];
      // onde o quintal é mais alto que a rua, o muro vira arrimo
      const pe = Math.max(cima, f.quintal > cima + 0.15 ? f.quintal : cima);
      const topo = pe + h;
      trechos.push({
        nome: 'muro', x0, x1, y0: baixo - 0.4, y1: pe + topoFrente(f.tipo, h), z0: cerca ? -0.08 : -ESPESSURA, z1: 0, ...(!cerca && { cheio: topo }), solo: (c0 + c1) / 2,
        feito: {
          parte: 'corrida', pe, topo, grade: pe + alto, eletrica: f.tipo === 'muroAlto' && (partes === 1 || i % 2 === 0), semente: cerca ? Math.floor(r() * 1e9) : 0, chao: [c0, c1],
          ...(interfone + 0.22 > x0 && interfone + 0.22 <= x1 && { interfone }),
        },
      });
    }
  };
  let x = 0;
  for (const v of [...vaos, [f.largura, f.largura] as const]) {
    if (v[0] - x > 0.05) corrida(x, v[0]);
    x = v[1];
  }
  for (const v of vaos) {
    const [c0, c1] = [f.chao(v[0]), f.chao(v[1])];
    const solo = Math.min(c0, c1);
    const topo = Math.max(c0, c1) + altoDoPortao(f.tipo, h, v === f.carro);
    trechos.push({ nome: 'portao', x0: v[0], x1: v[1], y0: solo, y1: topo, z0: -0.08, z1: 0, solo, feito: { parte: 'portao', tipo: cerca ? 'tubos' : f.portao, de: solo + 0.03, topo } });
    // pilares dos lados
    for (const q of [v[0] - PILAR, v[1]]) {
      if (q < -0.01 || q + PILAR > f.largura + 0.01) continue;
      trechos.push({ nome: 'muro', x0: q, x1: q + PILAR, y0: solo - 0.4, y1: topo + 0.08, z0: -PILAR, z1: 0, ...(!cerca && { cheio: topo + 0.08 }), solo, feito: { parte: 'pilar', topo } });
    }
  }
  // o padrão de luz fica num pilar próprio; o sorteio sai sempre, para não mudar o que vem depois dele
  const sorteado = chance(r, 0.5) ? 'esquerda' : 'direita';
  const xp = f.padrao === null ? null : lugarDoPadrao(f.largura, vaos, f.padrao ?? sorteado);
  let padrao: readonly [number, number] | undefined;
  if (xp !== null) {
    const y = f.chao(xp);
    const t = y + PADRAO.alto;
    padrao = [xp + 0.1, t + 1.75];
    trechos.push({ nome: 'muro', x0: xp - PADRAO.meio, x1: xp + PADRAO.meio, y0: y - 0.4, y1: t, z0: PADRAO.z0, z1: PADRAO.z1, cheio: t, solo: y, feito: { parte: 'padrao', x: xp, topo: t } });
  }
  const [c0, c1] = [f.chao(0.05), f.chao(f.largura - 0.05)];
  const reto = alto === h && h > 1.5 && Math.abs(c0 - c1) < 0.12;
  return { tipo: f.tipo, cores: { parede: p.parede, ferro: p.ferro, detalhe: p.detalhe }, trechos, topo: reto ? Math.max(c0, c1, f.quintal > Math.max(c0, c1) + 0.15 ? f.quintal : -Infinity) + h : null, padrao };
}

/**
 * Planeja e desenha. Cada pedaço é uma peça que se derruba; `soCarro` é para quem só tem corpo próprio no portão de
 * carro: o de gente vai com o muro.
 */
export function fechar(m: Malha, f: Frente, p: Paleta, r: Sorte, soCarro = false): Pick<ReturnType<typeof planejarFrente>, 'topo' | 'padrao'> {
  const plano = planejarFrente(f, p, r);
  desenharFrente(m, plano, soCarro ? f.carro?.[0] ?? NaN : undefined);
  return plano;
}

/** Desenha o fecho todo, uma peça para cada pedaço, na ordem deles. Com `carro`, só o portão que começa ali se solta como portão. */
export function desenharFrente(m: Malha, f: Fechado, carro?: number): void {
  for (const t of f.trechos) {
    const nome = t.nome === 'portao' && carro !== undefined && t.x0 !== carro ? 'muro' : t.nome;
    m.peca(nome, (t.x0 + t.x1) / 2, 0, () => desenharTrecho(m, f, t), (t.x1 - t.x0) / 2);
  }
}

/** Um pedaço só, igual todas as vezes. */
export function desenharTrecho(m: Malha, f: Fechado, t: TrechoDeFecho): void {
  const { x0, x1, y0, solo, feito } = t;
  const { cores: p, tipo } = f;
  const cerca = tipo === 'cerca';
  m.com({ solo }, () => {
    if (feito.parte === 'corrida') {
      corrida(m, f, t, feito);
      const { velhice, verde } = feito;
      return m.calado(() => {
        if (velhice) desenharVelhice(m, t, feito, velhice, tipo === 'tijolo');
        if (verde) desenharPendurada(m, verde, feito.topo);
      });
    }
    if (feito.parte === 'portao') {
      m.marcar('portao');
      m.alvenaria(x0, x1, -Infinity);
      return portao(m, x0 + 0.02, x1 - 0.02, feito.de, feito.topo, RECUO_PORTAO, feito.tipo, cerca ? p.detalhe : p.ferro);
    }
    if (feito.parte === 'pilar') {
      const topo = feito.topo + 0.08;
      m.marcar('portao');
      m.caixa(x0, x1, y0, topo, -PILAR, 0, cerca ? p.detalhe : tipo === 'pedra' ? p.parede : corpoDe(f), 'ftedc', { topo });
      m.caixa(x0 - 0.03, x1 + 0.03, topo, topo + 0.05, -PILAR - 0.03, 0.03, CONCRETO);
      return;
    }
    const { x, topo } = feito;
    m.marcar('padrao');
    m.caixa(x0, x1, y0, topo, PADRAO.z0, PADRAO.z1, p.parede, 'ftedc', { topo });
    medidor(m, x, solo, 0.005, topo + 1.7);
    m.tubo([x + 0.1, topo, 0], [x + 0.1, topo + 1.75, 0], 0.03, ZINCO, 6);
  });
}

function corrida(m: Malha, f: Fechado, { x0, x1, y0, solo }: TrechoDeFecho, { topo, grade, eletrica, interfone: q, semente }: Extract<TrechoDeFecho['feito'], { parte: 'corrida' }>): void {
  const { tipo, cores: p } = f;
  const cerca = tipo === 'cerca';
  m.marcar('muro');
  m.alvenaria(x0, x1, cerca ? -Infinity : topo);
  m.caixa(x0, x1, y0, topo, -ESPESSURA, 0, corpoDe(f), 'fted', { topo });
  if (cerca) return ripas(m, x0, x1, topo, grade, p.detalhe, sorteio(semente));
  m.caixa(x0 - 0.01, x1 + 0.01, topo, topo + 0.05, -ESPESSURA - 0.035, 0.035, tipo === 'tijolo' ? { ...CONCRETO, falha: 0.5 } : CONCRETO, 'ftedcb');
  if (tipo === 'gradeBaixa' || tipo === 'pedra') {
    const vaos = Math.max(1, Math.round((x1 - x0) / 2.4));
    for (let k = 0; k <= vaos; k++) {
      const q = x0 + ((x1 - x0 - 0.2) * k) / vaos;
      m.caixa(q, q + 0.2, topo + 0.05, grade + 0.04, -ESPESSURA - 0.02, 0.01, p.parede, 'ftedc', { topo: grade });
      m.caixa(q - 0.025, q + 0.225, grade + 0.04, grade + 0.08, -ESPESSURA - 0.045, 0.035, CONCRETO);
    }
    m.com({ classe: 'miudo' }, () => {
      const barras = Math.round((x1 - x0) / 0.12);
      for (let k = 0; k < barras; k++) {
        const q = x0 + 0.06 + ((x1 - x0 - 0.12) * k) / Math.max(1, barras - 1);
        m.caixa(q - 0.009, q + 0.009, topo + 0.05, grade, -0.065, -0.047, p.ferro, 'fedt');
      }
    });
    for (const y of [topo + 0.14, grade - 0.14]) m.caixa(x0, x1, y, y + 0.03, -0.072, -0.04, p.ferro, 'ftcb');
  }
  if (eletrica) cercaEletrica(m, x0, x1, topo + 0.05);
  if (q === undefined) return;
  m.marcar('interfone');
  interfone(m, q, solo, 0);
}

/** Haste e fios da cerca elétrica no alto do muro. */
function cercaEletrica(m: Malha, x0: number, x1: number, y: number): void {
  m.com({ classe: 'miudo' }, () => {
    const n = Math.max(1, Math.round((x1 - x0) / 2.2));
    for (let i = 0; i <= n; i++) {
      const x = x0 + 0.08 + ((x1 - x0 - 0.16) * i) / n;
      m.caixa(x - 0.01, x + 0.01, y, y + 0.62, -0.1, -0.075, ZINCO, 'fedt');
    }
    for (let k = 0; k < 4; k++) m.caixa(x0 + 0.08, x1 - 0.08, y + 0.14 + k * 0.15, y + 0.146 + k * 0.15, -0.08, -0.074, FIO, 'fc');
  });
}

/** Cerca de ripa pintada, com a ponta cortada e uma ou outra fora de prumo. */
function ripas(m: Malha, x0: number, x1: number, y0: number, y1: number, a: Acabamento, r: Sorte): void {
  const n = Math.round((x1 - x0) / 0.135);
  for (const y of [y0 + 0.22, y1 - 0.25]) m.caixa(x0, x1, y, y + 0.07, -0.058, -0.018, a, 'ftcb');
  for (let i = 0; i < n; i++) {
    const x = x0 + ((x1 - x0) * (i + 0.5)) / n;
    const [t, h] = [(r() - 0.5) * 0.018, y1 + (r() - 0.5) * 0.04];
    const [e, z] = [0.042, -0.013];
    m.face([[x - e, y0 + 0.03, z], [x + e, y0 + 0.03, z], [x + e + t, h - 0.05, z], [x + t, h, z], [x - e + t, h - 0.05, z]], a, { topo: h });
    m.face([[x + e, y0 + 0.03, z - 0.02], [x - e, y0 + 0.03, z - 0.02], [x - e + t, h - 0.05, z - 0.02], [x + t, h, z - 0.02], [x + e + t, h - 0.05, z - 0.02]], a);
    m.face([[x + e, y0 + 0.03, z], [x + e, y0 + 0.03, z - 0.02], [x + e + t, h - 0.05, z - 0.02], [x + e + t, h - 0.05, z]], a);
    m.face([[x - e, y0 + 0.03, z - 0.02], [x - e, y0 + 0.03, z], [x - e + t, h - 0.05, z], [x - e + t, h - 0.05, z - 0.02]], a);
  }
}
