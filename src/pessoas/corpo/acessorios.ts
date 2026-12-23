import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { type Esqueleto, O, type Osso } from '../esqueleto';
import { type Rosto, rosto } from './cabeca';
import { type Lado, sinal } from './membros';
import { type Pesar, type Pesos, type Tecelao, anel, degrau, mistura } from './tecelao';
import { type Tronco, relevo } from './tronco';

const CABECA: Pesar = [['cabeca', 1]];
const PEITO: Pesar = [['peito', 1]];
const tom = (c: string, f: number, para = '#000000') => `#${new Color(c).lerp(new Color(para), f).getHexString()}`;

export function tecerChapeu(t: Tecelao, a: Aparencia, r: Rosto): void {
  if (a.chapeu === 'nenhum') return;
  const palha = a.chapeu === 'palha';
  t.vestir({ cor: a.corChapeu, cor2: tom(a.corChapeu, 0.25), estampa: palha ? 'xadrez' : 'lisa', aspereza: 0.9 });
  const n = t.lados(24, 8);
  const y0 = 0.112;
  const m = Math.max(3, Math.round(7 * t.detalhe));
  const volta = (y: number, f: number, dz = 0) => Array.from({ length: n }, (_, i) => {
    const g = (i / n) * Math.PI * 2;
    const [x, py, z] = rosto(g, y, f);
    // inclina um pouco para a testa
    return t.ponto(r.no([x, py - z * 0.1 - 0.004 * Math.cos(g), z + dz]), CABECA, g * 0.1, y);
  });
  const filas = [volta(y0, 0.002), volta(y0, 0.014)];
  for (let j = 1; j <= m; j++) {
    const u = j / m;
    filas.push(volta(mistura(y0, 0.205, 1 - (1 - u) ** 1.6), palha ? mistura(0.014, 0.05, degrau(0, 0.7, u)) : mistura(0.014, 0.024, degrau(0, 0.7, u))));
  }
  for (let j = 0; j + 1 < filas.length; j++) t.coser(filas[j]!, filas[j + 1]!, true);
  const abas = (de: number, ate: number, tamanho: (g: number) => number, cai: number) => {
    const c = palha ? n : Math.max(6, Math.round(n * 0.55));
    const linha = (u: number, dy: number) => Array.from({ length: c + 1 }, (_, i) => {
      const g = mistura(de, ate, i / c);
      const [x, , z] = rosto(g, y0, 0.012);
      const q = tamanho(g) * u;
      const [sx, sz] = [Math.sin(g), Math.cos(g)];
      return t.ponto(r.no([x + sx * q * (palha ? 1 : 0.35), y0 - z * 0.1 + dy - cai * u * u - (palha ? 0 : sx * sx * 0.03 * u), z + sz * q]), CABECA, g * 0.1, u * 0.08);
    });
    const [c0, c1, c2] = [linha(0, 0.004), linha(0.5, 0.004), linha(1, 0.002)];
    const [b0, b1, b2] = [linha(0, -0.001), linha(0.5, -0.001), linha(1, -0.001)];
    t.coser(c1, c0, false);
    t.coser(c2, c1, false);
    t.coser(b0, b1, false);
    t.coser(b1, b2, false);
    t.coser(b2, c2, false);
  };
  if (palha) {
    abas(-Math.PI, Math.PI, () => 0.085, 0.012);
    t.vestir({ cor: '#5a3a26', aspereza: 0.8 });
    const f1 = volta(y0 + 0.003, 0.0165);
    const f2 = volta(y0 + 0.028, 0.026);
    t.coser(f1, f2, true);
  } else abas(-1.05, 1.05, (g) => 0.074 * Math.cos(g * 0.95) ** 0.6 + 0.004, 0.014);
}

export function tecerOculos(t: Tecelao, a: Aparencia, r: Rosto): void {
  if (a.oculos === 'nenhum' || t.detalhe < 0.45) return;
  const sol = a.oculos === 'sol';
  const armacao = sol ? '#15161a' : a.silhueta === 'f' ? '#7a2f3a' : '#2b2320';
  const y = 0.054;
  const n = t.lados(16, 10);
  for (const s of [1, -1]) {
    const c: V3 = [s * 0.034, y, 0.0985];
    const aro = (rx: number, ry: number, dz: number) => Array.from({ length: n }, (_, i) => {
      const g = (i / n) * Math.PI * 2;
      const [cx, sy] = [Math.cos(g), Math.sin(g)];
      const q = 0.82;
      const x = Math.sign(cx) * Math.abs(cx) ** q * rx;
      return t.ponto(r.no([c[0] + x, c[1] + Math.sign(sy) * Math.abs(sy) ** q * ry, c[2] + dz - Math.max(0, s * x) * 0.35]), CABECA);
    });
    t.vestir({ cor: armacao, aspereza: 0.35 });
    const [f0, f1, f2] = [aro(0.0225, 0.018, 0.001), aro(0.0245, 0.0198, 0.0035), aro(0.0262, 0.0215, 0.0005)];
    t.coser(f1, f0, true);
    t.coser(f2, f1, true);
    if (sol) {
      t.vestir({ cor: '#1c2024', aspereza: 0.08 });
      const l = aro(0.0232, 0.0186, 0.0015);
      const meio = t.ponto(r.no([c[0], c[1], c[2] + 0.004]), CABECA);
      for (let i = 0; i < n; i++) t.tri(meio, l[i]!, l[(i + 1) % n]!);
    }
    // haste
    t.vestir({ cor: armacao, aspereza: 0.35 });
    const h = [[0.058, 0.0885], [0.0845, 0.05], [0.0865, 0.0]].map(([x, z]) => r.no([s * x!, y + 0.006, z!]));
    t.correia(h, 0.006 * r.k, 0.003 * r.k, CABECA, () => [s, 0, 0.3]);
  }
  t.correia([r.no([-0.012, y + 0.004, 0.0995]), r.no([0, y + 0.007, 0.103]), r.no([0.012, y + 0.004, 0.0995])], 0.004 * r.k, 0.003 * r.k, CABECA, () => [0, 0, 1]);
}

/** Gola da camisa, colete e gravata borboleta. */
export function tecerGola(t: Tecelao, a: Aparencia, e: Esqueleto, b: Tronco): void {
  const { k } = e.medidas;
  const c = b.corte(0.87, 0.006);
  if (a.cima === 'social' || a.cima === 'polo') {
    t.vestir({ cor: a.cima === 'polo' ? a.corDetalhe : tom(a.corCima, 0.04), aspereza: 0.85 });
    for (const s of [1, -1]) {
      const n = Math.max(4, Math.round(8 * t.detalhe));
      const linha = (dy: number, f: number, avanca: number) => Array.from({ length: n + 1 }, (_, i) => {
        const g = s * mistura(0.12 + avanca, Math.PI, i / n);
        const bico = Math.max(0, 1 - i / 2.2) * 0.02 * (dy < 0 ? 1 : 0);
        return t.ponto([Math.sin(g) * (c.rx + f * k), b.y(0.872) + (dy - bico) * k, c.c[2] + Math.cos(g) * ((Math.cos(g) > 0 ? c.rf : c.rt) + f * k)], [['pescoco', 0.6], ['peito', 0.4]]);
      });
      const [q0, q1, q2] = [linha(-0.008, 0.017, 0.16), linha(0.017, 0.008, 0), linha(0.016, 0.002, 0)];
      if (s > 0) {
        t.coser(q0, q1, false);
        t.coser(q1, q2, false);
      } else {
        t.coser(q1, q0, false);
        t.coser(q2, q1, false);
      }
    }
  }
  if (a.colete) tecerColete(t, a, e, b);
  if (a.gravata) {
    t.vestir({ cor: a.gravata, aspereza: 0.5 });
    const y = b.y(0.862);
    const z = c.c[2] + c.rf + 0.016 * k;
    for (const s of [1, -1]) t.bola([s * 0.021 * k, y, z], [0.022 * k, 0.016 * k, 0.009 * k], PEITO, 8, 5, (p) => [p[0], y + (p[1] - y) * mistura(0.45, 1.15, degrau(0.004 * k, 0.038 * k, Math.abs(p[0]))), p[2] - Math.abs(p[0]) * 0.18]);
    t.bola([0, y, z + 0.004 * k], [0.008 * k, 0.0095 * k, 0.008 * k], PEITO, 6, 4);
  }
}

/** Colete aberto em V, abotoado embaixo. */
function tecerColete(t: Tecelao, a: Aparencia, e: Esqueleto, b: Tronco): void {
  const { k } = e.medidas;
  const n = t.lados(30, 10);
  const fs = [-0.045, -0.04, 0.04, 0.12, 0.22, 0.32, 0.42, 0.52, 0.6, 0.68, 0.74, 0.785, 0.82, 0.845];
  const v = (f: number) => (f < 0.02 ? mistura(0.3, 0.012, degrau(-0.05, 0.02, f)) : mistura(0.012, 0.86, degrau(0.36, 0.84, f) ** 1.15));
  const volume = relevo(e, b);
  const linha = (f: number, folga: number) => {
    const c = b.corte(Math.min(f, 0.85), folga);
    return Array.from({ length: n + 1 }, (_, i) => {
      const g = mistura(v(f), Math.PI * 2 - v(f), i / n);
      const [s, q] = [Math.sin(g), Math.cos(g)];
      const p: V3 = [Math.sign(s) * Math.abs(s) ** 0.87 * c.rx, c.c[1], c.c[2] + Math.sign(q) * Math.abs(q) ** 0.87 * (q > 0 ? c.rf : c.rt)];
      return t.ponto(volume(p, g > Math.PI ? g - Math.PI * 2 : g), b.pesar);
    });
  };
  t.vestir({ cor: a.colete!, aspereza: 0.72 });
  const fora = fs.map((f, i) => linha(f, i === 0 ? 0.012 : 0.0225));
  for (let j = 0; j + 1 < fora.length; j++) t.coser(fora[j]!, fora[j + 1]!, false);
  // borda da abertura, com espessura
  const dentro = fs.map((f) => linha(f, 0.009));
  t.coser(fora.map((x) => x[0]!), dentro.map((x) => x[0]!), false);
  t.coser(dentro.map((x) => x[n]!), fora.map((x) => x[n]!), false);
  t.vestir({ cor: a.corDetalhe, aspereza: 0.3 });
  for (const f of [0.05, 0.14, 0.23, 0.32]) {
    const c = b.corte(f, 0.024);
    t.bola([0, c.c[1], c.c[2] + c.rf], [0.0065 * k, 0.0065 * k, 0.004 * k], b.pesar, 6, 4);
  }
  // crachá no peito
  t.vestir({ cor: '#f3efe4', aspereza: 0.4 });
  const c = b.corte(0.58, 0.026);
  t.caixa([0.075 * k, c.c[1], c.c[2] + c.rf * 0.9], [0.024 * k, 0.008 * k, 0.004 * k], PEITO, ([x, y, z]) => [x, y, z - x * 0.35 + 0.01 * k]);
}

export function tecerAvental(t: Tecelao, a: Aparencia, e: Esqueleto, b: Tronco): void {
  if (!a.avental) return;
  const { k, coxa } = e.medidas;
  t.vestir({ cor: a.avental, aspereza: 0.85 });
  const saia = (p: V3): Pesos => {
    const s = degrau(b.y(0.12), b.yCoxa - 0.1 * k, p[1]) * 0.85;
    const l = degrau(-0.09 * k, 0.09 * k, p[0]);
    return p[1] > b.y(0.12) ? (b.pesar as (q: V3) => Pesos)(p) : [['quadril', 1 - s], ['coxaE', s * l], ['coxaD', s * (1 - l)]];
  };
  const n = t.lados(14, 6);
  const linha = (f: number, largo: number, folga: number) => {
    const c = b.corte(Math.max(f, 0.02), folga);
    const y = f >= 0 ? b.y(f) : b.yCoxa + f * coxa;
    return Array.from({ length: n + 1 }, (_, i) => {
      const g = mistura(-largo, largo, i / n);
      return t.ponto([Math.sin(g) * c.rx, y, c.c[2] + Math.max(0, Math.cos(g)) ** 0.85 * c.rf], saia);
    });
  };
  const filas = [linha(-0.72, 1.12, 0.036), linha(-0.4, 1.18, 0.032), linha(-0.12, 1.25, 0.036), linha(0.05, 1.3, 0.036), linha(0.2, 1.3, 0.03), linha(0.24, 0.85, 0.03), linha(0.45, 0.72, 0.03), linha(0.57, 0.66, 0.032), linha(0.66, 0.6, 0.028)];
  for (let j = 0; j + 1 < filas.length; j++) t.coser(filas[j]!, filas[j + 1]!, false);
}

/** Mochila nas costas ou bolsa a tiracolo, com as alças. */
export function tecerBolsas(t: Tecelao, a: Aparencia, e: Esqueleto, b: Tronco): void {
  const { k } = e.medidas;
  const fora = (f: number, g: number, folga: number): V3 => {
    const c = b.corte(f, folga);
    const [s, q] = [Math.sin(g), Math.cos(g)];
    return [Math.sign(s) * Math.abs(s) ** 0.87 * c.rx, c.c[1], c.c[2] + Math.sign(q) * Math.abs(q) ** 0.87 * (q > 0 ? c.rf : c.rt)];
  };
  const paraFora = (p: V3): V3 => [p[0], 0, p[2] + 0.012];
  /** Caminho encostado no corpo: altura, ângulo e folga, com pontos no meio para não cortar a curva. */
  const colado = (l: readonly (readonly [number, number, number])[]): V3[] => l.flatMap((q, i) => {
    const p = l[i - 1];
    return p ? [1 / 3, 2 / 3, 1].map((u) => fora(mistura(p[0], q[0], u), mistura(p[1], q[1], u), mistura(p[2], q[2], u))) : [fora(...q)];
  });
  if (a.mochila) {
    t.vestir({ cor: a.mochila, aspereza: 0.8 });
    const z = -(b.corte(0.5).rt + 0.075 * k) - 0.012 * k;
    const no = (f: number, rx: number, rz: number, dz = 0) => anel(b.y(f), rx * k, (rz + 0.012) * k, rz * k, 0, z + dz * k);
    t.tubo([no(0.16, 0.09, 0.045, 0.012), no(0.18, 0.125, 0.065, 0.004), no(0.32, 0.138, 0.075), no(0.5, 0.135, 0.072), no(0.66, 0.122, 0.06, 0.006), no(0.75, 0.095, 0.045, 0.014), no(0.775, 0.05, 0.025, 0.02)], PEITO, { lados: 18, meios: 1, quina: 3.2, fechaInicio: true, fechaFim: true });
    t.vestir({ cor: tom(a.mochila, 0.22), aspereza: 0.8 });
    t.tubo([no(0.19, 0.075, 0.02, -0.068), no(0.21, 0.092, 0.03, -0.066), no(0.38, 0.092, 0.03, -0.066), no(0.41, 0.07, 0.018, -0.066)], PEITO, { lados: 12, meios: 0, quina: 3.4, fechaInicio: true, fechaFim: true });
    for (const s of [1, -1]) {
      const caminho = colado([[0.74, s * 2.5, 0.014], [0.805, s * 1.95, 0.016], [0.8, s * 1.0, 0.018], [0.7, s * 0.78, 0.02], [0.56, s * 0.86, 0.026], [0.42, s * 1.2, 0.02], [0.33, s * 1.9, 0.018], [0.3, s * 2.5, 0.018]]);
      t.correia(caminho, 0.036 * k, 0.007 * k, b.pesar, (p) => (p[1] > b.y(0.775) ? [p[0], 0.25 * k, p[2] + 0.012] : paraFora(p)));
    }
  }
  if (a.bolsa) {
    t.vestir({ cor: a.bolsa, aspereza: 0.55 });
    const c = b.corte(0.04, 0.02);
    const x = -(c.rx + 0.045 * k);
    const y = b.y(-0.02);
    const no = (dy: number, rx: number, rz: number) => anel(y + dy * k, rx * k, rz * k, rz * k, x, 0.02 * k);
    const presa: Pesar = [['quadril', 0.75], ['cintura', 0.25]];
    t.tubo([no(-0.095, 0.026, 0.085), no(-0.085, 0.036, 0.098), no(-0.02, 0.038, 0.1), no(0.05, 0.03, 0.09), no(0.075, 0.016, 0.08)], presa, { lados: 14, meios: 1, quina: 3.4, fechaInicio: true, fechaFim: true });
    const caminho = [[x, y + 0.07 * k, 0.05 * k] as V3, ...colado([[0.22, -1, 0.02], [0.4, -0.5, 0.024], [0.56, 0, 0.034], [0.7, 0.6, 0.022], [0.79, 1.15, 0.02], [0.812, 1.8, 0.02], [0.75, 2.5, 0.018], [0.56, 3.05, 0.02], [0.36, 3.68, 0.02], [0.2, 4.18, 0.022]]), [x, y + 0.07 * k, -0.03 * k] as V3];
    t.vestir({ cor: tom(a.bolsa, 0.2), aspereza: 0.6 });
    t.correia(caminho, 0.018 * k, 0.005 * k, (p) => (p[1] < b.y(0.12) ? presa : (b.pesar as (q: V3) => Pesos)(p)), (p) => (p[1] > b.y(0.775) ? [p[0], 0.25 * k, p[2] + 0.012] : paraFora(p)));
  }
}

/** O que vai na mão: aparece quando o osso ganha tamanho. */
export function tecerNaMao(t: Tecelao, a: Aparencia, e: Esqueleto): void {
  const { k } = e.medidas;
  for (const l of ['E', 'D'] as Lado[]) {
    const nome = `sacola${l}` as Osso;
    const [x, y, z] = e.lugar[O[nome]]!;
    const p: Pesar = [[nome, 1]];
    const s = sinal(l);
    // sacola de feira, com alça e coisas aparecendo
    t.vestir({ cor: a.sacola, aspereza: 0.55 });
    const no = (dy: number, rx: number, rz: number) => anel(y + dy * k, rx * k, rz * k, rz * k, x, z);
    t.tubo([no(-0.36, 0.03, 0.06), no(-0.352, 0.052, 0.088), no(-0.27, 0.064, 0.104), no(-0.17, 0.058, 0.1), no(-0.105, 0.05, 0.092)], p, { lados: 14, meios: 1, quina: 3, fechaInicio: true, moldar: ([qx, qy, qz], g) => [qx + Math.sin(g * 5) * 0.003, qy, qz + Math.cos(g * 7) * 0.003] });
    for (const d of [1, -1]) t.correia([[x + d * 0.045 * k, y - 0.11 * k, z + 0.05 * k], [x + d * 0.012 * k, y - 0.01 * k, z + 0.02 * k], [x + d * 0.004 * k, y + 0.012 * k, z], [x + d * 0.012 * k, y - 0.01 * k, z - 0.02 * k], [x + d * 0.045 * k, y - 0.11 * k, z - 0.05 * k]], 0.016 * k, 0.003 * k, p, () => [d, 0, 0]);
    if (t.detalhe > 0.45) {
      t.vestir({ cor: '#c98a45', aspereza: 0.9 });
      for (const dz of l === 'E' ? [0.03, -0.005] : [0.0]) t.tubo([anel(y - 0.2 * k, 0.018 * k, 0.018 * k, 0.018 * k, x, z + dz * k), anel(y - 0.06 * k, 0.023 * k, 0.023 * k, 0.023 * k, x + s * 0.01 * k, z + (dz * 1.6 + 0.01) * k), anel(y - 0.035 * k, 0.01 * k, 0.01 * k, 0.01 * k, x + s * 0.012 * k, z + (dz * 1.7 + 0.01) * k)], p, { lados: 8, meios: 1, fechaFim: true });
      t.vestir({ cor: '#4f8f3a', aspereza: 0.9 });
      t.bola([x - s * 0.01 * k, y - 0.09 * k, z - 0.05 * k], [0.035 * k, 0.04 * k, 0.038 * k], p, 9, 6, (q) => [q[0] + Math.sin(q[1] * 300) * 0.004, q[1], q[2] + Math.sin(q[0] * 280) * 0.004]);
    }
  }
  // celular, chave e nota ficam na palma da mão direita, com a tela virada para o corpo
  const [x, y, z] = e.lugar[O.celular]!;
  const cel: Pesar = [['celular', 1]];
  t.vestir({ cor: '#17181b', aspereza: 0.25 });
  t.caixa([x, y, z + 0.004 * k], [0.0045 * k, 0.072 * k, 0.036 * k], cel);
  t.vestir({ cor: '#9fd0ef', aspereza: 0.15 });
  t.caixa([x + 0.0048 * k, y, z + 0.004 * k], [0.0006 * k, 0.064 * k, 0.032 * k], cel);
  const cha: Pesar = [['chave', 1]];
  t.vestir({ cor: '#c9ccd0', aspereza: 0.3 });
  t.caixa([x, y - 0.052 * k, z], [0.002 * k, 0.026 * k, 0.005 * k], cha);
  t.vestir({ cor: '#1b1c1f', aspereza: 0.5 });
  t.caixa([x, y - 0.012 * k, z], [0.006 * k, 0.018 * k, 0.012 * k], cha);
  t.vestir({ cor: a.corDetalhe, aspereza: 0.5 });
  t.bola([x + 0.002 * k, y - 0.03 * k, z - 0.03 * k], [0.005 * k, 0.017 * k, 0.017 * k], cha, 10, 6);
  const nota: Pesar = [['nota', 1]];
  t.vestir({ cor: '#d9b25a', cor2: '#a87f35', estampa: 'faixa', aspereza: 0.9 });
  t.caixa([x, y - 0.045 * k, z], [0.0016 * k, 0.065 * k, 0.031 * k], nota);
}
