import { type Acabamento, acabamento } from '../camadas';
import type { Malha } from '../malha';
import { type TipoPortao, portao } from './aberturas';
import { interfone, medidor } from './miudezas';
import { CONCRETO, FIO, type Paleta, type Sorte, TIJOLO, ZINCO, chance, entre } from './paleta';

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

/**
 * Muro, grade ou cerca na frente do terreno, em degraus onde a rua sobe, com os portões abertos nele.
 * Devolve a altura do topo quando ele é fechado e reto, para a trepadeira passar por cima, e a ponta do cano do padrão, onde chega o fio da rua.
 */
export function fechar(m: Malha, f: Frente, p: Paleta, r: Sorte): { topo: number | null; padrao?: readonly [a: number, y: number] } {
  const vaos = [f.carro, f.gente].filter((v) => v !== undefined).sort((a, b) => a[0] - b[0]);
  const alturas = { gradeBaixa: entre(r, 0.35, 0.8), muroAlto: entre(r, 1.85, 2.35), pedra: entre(r, 0.5, 0.9), cerca: 0.12, mureta: entre(r, 0.75, 1.05), tijolo: entre(r, 1.8, 2.2) };
  const h = f.altura ?? alturas[f.tipo];
  const alto = f.tipo === 'muroAlto' || f.tipo === 'tijolo' ? h : f.tipo === 'cerca' ? 1.15 : f.tipo === 'mureta' ? h : entre(r, 1.5, 1.95);
  const corpo: Acabamento = f.tipo === 'pedra' ? acabamento('pedra', '#a7a39c', { sujeira: 0.6 }) : f.tipo === 'tijolo' ? TIJOLO : f.tipo === 'cerca' ? CONCRETO : p.parede;
  let x = 0;
  for (const v of [...vaos, [f.largura, f.largura] as const]) {
    if (v[0] - x > 0.05) corrida(m, f, p, r, x, v[0], h, alto, corpo);
    x = v[1];
  }
  const ferro = p.ferro;
  for (const v of vaos) {
    const [c0, c1] = [f.chao(v[0]), f.chao(v[1])];
    const base = Math.max(c0, c1);
    const carro = v === f.carro;
    const topo = base + altoDoPortao(f.tipo, h, carro);
    m.marcar('portao');
    m.com({ solo: Math.min(c0, c1) }, () => {
      const desenhar = () => portao(m, v[0] + 0.02, v[1] - 0.02, Math.min(c0, c1) + 0.03, topo, RECUO_PORTAO, f.tipo === 'cerca' ? 'tubos' : f.portao, f.tipo === 'cerca' ? p.detalhe : ferro);
      if (carro) m.peca('portao', (v[0] + v[1]) / 2, 0, desenhar);
      else desenhar();
      m.alvenaria(v[0], v[1], -Infinity);
      // pilares dos lados
      for (const q of [v[0] - PILAR, v[1]]) {
        if (q < -0.01 || q + PILAR > f.largura + 0.01) continue;
        m.caixa(q, q + PILAR, Math.min(c0, c1) - 0.4, topo + 0.08, -PILAR, 0, f.tipo === 'cerca' ? p.detalhe : f.tipo === 'pedra' ? p.parede : corpo, 'ftedc', { topo: topo + 0.08 });
        m.caixa(q - 0.03, q + PILAR + 0.03, topo + 0.08, topo + 0.13, -PILAR - 0.03, 0.03, CONCRETO);
      }
    });
  }
  m.marcar('padrao');
  const g = f.gente ?? f.carro;
  if (g && f.tipo !== 'cerca') {
    const q = g[1] + PILAR / 2 < f.largura ? g[1] + PILAR / 2 : g[0] - PILAR / 2;
    if (f.tipo === 'muroAlto') {
      const lado = q > g[1] ? q + 0.25 : q - 0.75;
      if (lado > 0.1 && lado < f.largura - 0.7) interfone(m, lado, f.chao(lado), 0);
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
    m.com({ solo: y }, () => {
      m.caixa(xp - PADRAO.meio, xp + PADRAO.meio, y - 0.4, t, PADRAO.z0, PADRAO.z1, p.parede, 'ftedc', { topo: t });
      medidor(m, xp, y, 0.005, t + 1.7);
      m.tubo([xp + 0.1, t, 0], [xp + 0.1, t + 1.75, 0], 0.03, ZINCO, 6);
    });
  }
  const [c0, c1] = [f.chao(0.05), f.chao(f.largura - 0.05)];
  const reto = alto === h && h > 1.5 && Math.abs(c0 - c1) < 0.12;
  return { topo: reto ? Math.max(c0, c1, f.quintal > Math.max(c0, c1) + 0.15 ? f.quintal : -Infinity) + h : null, padrao };
}

function corrida(m: Malha, f: Frente, p: Paleta, r: Sorte, a: number, b: number, h: number, alto: number, corpo: Acabamento): void {
  const partes = degrausDoMuro(b - a, f.chao(a) - f.chao(b));
  for (let i = 0; i < partes; i++) {
    const [x0, x1] = [a + ((b - a) * i) / partes, a + ((b - a) * (i + 1)) / partes];
    const [c0, c1] = [f.chao(x0), f.chao(x1)];
    const [baixo, cima] = [Math.min(c0, c1), Math.max(c0, c1)];
    // onde o quintal é mais alto que a rua, o muro vira arrimo
    const pe = Math.max(cima, f.quintal > cima + 0.15 ? f.quintal : cima);
    const topo = pe + h;
    m.marcar('muro');
    m.alvenaria(x0, x1, f.tipo === 'cerca' ? -Infinity : topo);
    m.com({ solo: (c0 + c1) / 2 }, () => {
      m.caixa(x0, x1, baixo - 0.4, topo, -ESPESSURA, 0, corpo, 'fted', { topo });
      if (f.tipo !== 'cerca') m.caixa(x0 - 0.01, x1 + 0.01, topo, topo + 0.05, -ESPESSURA - 0.035, 0.035, f.tipo === 'tijolo' ? { ...CONCRETO, falha: 0.5 } : CONCRETO, 'ftedcb');
      if (f.tipo === 'muroAlto') {
        if (partes === 1 || i % 2 === 0) cercaEletrica(m, x0, x1, topo + 0.05);
        return;
      }
      if (f.tipo === 'mureta' || f.tipo === 'tijolo') return;
      const g1 = pe + alto;
      if (f.tipo === 'cerca') ripas(m, x0, x1, topo, g1, p.detalhe, r);
      else {
        const vaos = Math.max(1, Math.round((x1 - x0) / 2.4));
        for (let k = 0; k <= vaos; k++) {
          const q = x0 + ((x1 - x0 - 0.2) * k) / vaos;
          m.caixa(q, q + 0.2, topo + 0.05, g1 + 0.04, -ESPESSURA - 0.02, 0.01, p.parede, 'ftedc', { topo: g1 });
          m.caixa(q - 0.025, q + 0.225, g1 + 0.04, g1 + 0.08, -ESPESSURA - 0.045, 0.035, CONCRETO);
        }
        m.com({ classe: 'miudo' }, () => {
          const barras = Math.round((x1 - x0) / 0.12);
          for (let k = 0; k < barras; k++) {
            const q = x0 + 0.06 + ((x1 - x0 - 0.12) * k) / Math.max(1, barras - 1);
            m.caixa(q - 0.009, q + 0.009, topo + 0.05, g1, -0.065, -0.047, p.ferro, 'fedt');
          }
        });
        for (const y of [topo + 0.14, g1 - 0.14]) m.caixa(x0, x1, y, y + 0.03, -0.072, -0.04, p.ferro, 'ftcb');
      }
    });
  }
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
