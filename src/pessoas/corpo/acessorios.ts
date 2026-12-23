import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { type Esqueleto, O, type Osso } from '../esqueleto';
import { achar, altura, fita, naPessoa, pontosDe } from './achar';
import type { Casca } from './casca';
import { degrau, mistura } from './contas';
import { P } from './molde';
import { type Obra, assentado, cortar, costurar } from './obra';
import type { Linha } from './recorte';
import { type Pesar, type Pesos, type Tecelao, anel } from './tecelao';
import { norma } from './contas';

type Lado = 'E' | 'D';
const CABECA: Pesar = [['cabeca', 1]];
export const tom = (c: string, f: number, para = '#000000') => `#${new Color(c).lerp(new Color(para), f).getHexString()}`;

/** Onde o chapéu assenta: um dedo acima da orelha, subindo para a testa. */
export const acimaDoChapeu = ([, y, z]: V3): number => y - 0.842 - 0.2 * (z - 0.035);
const linhaDoChapeu: Linha = ({ p, parte }) => (parte === P.cabeca ? acimaDoChapeu(p) : -1);

export function tecerChapeu(o: Obra): void {
  const { t, a, m, e, nivel } = o;
  if (a.chapeu === 'nenhum') return;
  const palha = a.chapeu === 'palha';
  const k = e.escala;
  const corte = cortar(o, 'chapeu', () => ({ cabe: (p) => p === P.cabeca, cortes: [linhaDoChapeu], pano: ({ p }) => ['camiseta', Math.atan2(p[0], p[2] - 0.035) / Math.PI / 2, 0] }));
  t.vestir({ cor: a.corChapeu, cor2: tom(a.corChapeu, 0.25), estampa: palha ? 'xadrez' : 'lisa', aspereza: 0.92 }).medir('camiseta');
  const { mapa, ate } = corte.r;
  // a copa do boné é redonda; a do chapéu é mais alta e chata
  const grossa = (i: number) => {
    const y = mapa[i]!.p[1];
    const sobe = degrau(0, 0.045, ate[0]![i]!);
    return (palha ? 0.012 + 0.032 * sobe - 0.012 * degrau(0.9, 0.93, y) : 0.013 + 0.012 * sobe) * k;
  };
  const g = costurar(o, corte, m, { extra: grossa, luz: (_i, luz) => 0.6 + 0.4 * luz });
  const beira = corte.r.beiras.flatMap((b) => b.pontos);
  const volta = beira.map((i) => ({ p: g.pos[i]!, g: Math.atan2(mapa[i]!.p[0], mapa[i]!.p[2] - 0.035) })).sort((x, y) => x.g - y.g);
  const em = (ang: number): V3 => {
    const j = volta.findIndex((x) => x.g > ang);
    const [x, y] = [volta[(j < 0 ? 0 : j) - 1] ?? volta.at(-1)!, volta[j < 0 ? 0 : j]!];
    const vao = (y.g - x.g + Math.PI * 2) % (Math.PI * 2) || 1;
    const u = ((ang - x.g + Math.PI * 2) % (Math.PI * 2)) / vao;
    return [0, 1, 2].map((q) => mistura(x.p[q]!, y.p[q]!, u)) as unknown as V3;
  };
  const n = palha ? [28, 16, 9][nivel]! : [14, 8, 5][nivel]!;
  const ate1 = palha ? Math.PI : 0.98;
  const linha = (u: number, dy: number) => Array.from({ length: n + 1 }, (_, i) => {
    const ang = mistura(-ate1, ate1, i / n);
    const p = em(ang);
    const [s, c] = [Math.sin(ang), Math.cos(ang)];
    const lado = ang / ate1;
    const q = palha ? 0.082 : 0.074 * Math.max(0, 1 - lado * lado) ** 0.55;
    // a aba do boné cai dos lados; a do chapéu ondula de leve
    const cai = palha ? 0.014 * u * u + 0.004 * Math.sin(ang * 3) * u : 0.01 * u * u + 0.036 * lado * lado * u * (q / 0.074);
    return t.ponto([p[0] + s * q * u * (palha ? 1 : 0.3) * k, p[1] + (dy - cai + (palha ? 0.004 : 0.008) + 0.06 * c * u * 0.2) * k, p[2] + c * q * u * k], CABECA, ang * 0.1, u * 0.08);
  });
  const us = nivel === 0 ? [0, 0.35, 0.7, 1] : [0, 1];
  const cima = us.map((u) => linha(u, 0.002));
  const baixo = us.map((u) => linha(u, -0.0015));
  for (let i = 0; i + 1 < us.length; i++) {
    t.coser(cima[i + 1]!, cima[i]!, false);
    t.coser(baixo[i]!, baixo[i + 1]!, false);
  }
  t.coser(baixo.at(-1)!, cima.at(-1)!, false);
  if (nivel > 0) return;
  if (palha) {
    t.vestir({ cor: '#5a3a26', aspereza: 0.8 });
    const fitas = [0.004, 0.03].map((dy, i) => Array.from({ length: n + 1 }, (_, c) => {
      const ang = mistura(-Math.PI, Math.PI, c / n);
      const p = em(ang);
      const r = 0.003 + i * 0.011;
      return t.ponto([p[0] + Math.sin(ang) * r * k, p[1] + dy * k, p[2] + Math.cos(ang) * r * k], CABECA);
    }));
    t.coser(fitas[0]!, fitas[1]!, false);
  } else {
    const alto = assentado(corte.r, m, grossa).pos.reduce((x, y) => (y[1] > x[1] ? y : x));
    t.bola([alto[0], alto[1], alto[2]], [0.008 * k, 0.005 * k, 0.008 * k], CABECA, 8, 4);
  }
}

export function tecerOculos(o: Obra): void {
  const { t, a, e, nivel } = o;
  if (a.oculos === 'nenhum' || nivel > 1) return;
  const k = e.escala;
  const sol = a.oculos === 'sol';
  const armacao = sol ? '#15161a' : a.silhueta === 'f' ? '#7a2f3a' : '#2b2320';
  const [gx, gy, gz] = e.juntas.globo;
  const n = nivel === 0 ? 18 : 10;
  for (const s of [1, -1]) {
    const c: V3 = [s * gx * 1.09, gy - 0.002 * k, gz + 0.0205 * k];
    const aro = (rx: number, ry: number, dz: number) => Array.from({ length: n }, (_, i) => {
      const g = (i / n) * Math.PI * 2;
      const [cx, sy] = [Math.cos(g), Math.sin(g)];
      const x = Math.sign(cx) * Math.abs(cx) ** 0.82 * rx;
      // a lente acompanha a curva do rosto
      return t.ponto([c[0] + x * k, c[1] + Math.sign(sy) * Math.abs(sy) ** 0.82 * ry * k, c[2] + (dz - Math.max(0, s * x + 0.008) * 0.3) * k], CABECA);
    });
    t.vestir({ cor: armacao, aspereza: 0.3 });
    const [f0, f1, f2] = [aro(0.0215, 0.0165, 0.0005), aro(0.023, 0.0178, 0.0028), aro(0.0243, 0.0192, 0.0002)];
    t.coser(f1, f0, true);
    t.coser(f2, f1, true);
    if (sol) {
      t.vestir({ cor: '#14171a', aspereza: 0.08 });
      const l = aro(0.0222, 0.0171, 0.0012);
      const meio = t.ponto([c[0], c[1], c[2] + 0.0035 * k], CABECA);
      for (let i = 0; i < n; i++) t.tri(meio, l[i]!, l[(i + 1) % n]!);
    }
    t.vestir({ cor: armacao, aspereza: 0.3 });
    const orelha = naPessoa(o, [s * 0.0775, 0.809, 0.028]);
    const canto: V3 = [c[0] + s * 0.0235 * k, c[1] + 0.006 * k, c[2] - 0.0085 * k];
    const fora = Math.max(Math.abs(canto[0]), Math.abs(orelha[0]) + 0.002 * k);
    t.correia([canto, [canto[0] + s * 0.009 * k, canto[1] + 0.001 * k, canto[2] - 0.007 * k], [s * mistura(Math.abs(canto[0]) + 0.012 * k, fora, 0.5), canto[1] + 0.002 * k, canto[2] - 0.028 * k], [s * fora, (canto[1] + orelha[1]) / 2 + 0.002 * k, (canto[2] + orelha[2]) / 2], [s * fora, orelha[1] + 0.003 * k, orelha[2]], [s * (fora - 0.002 * k), orelha[1] - 0.012 * k, orelha[2] - 0.014 * k]], 0.0045 * k, 0.0022 * k, CABECA, () => [s, 0, 0.1]);
  }
  const x = gx * 1.09 - 0.0225 * k;
  t.correia([[-x, gy + 0.003 * k, gz + 0.0215 * k], [0, gy + 0.0055 * k, gz + 0.026 * k], [x, gy + 0.003 * k, gz + 0.0215 * k]], 0.0034 * k, 0.0022 * k, CABECA, () => [0, 0, 1]);
}

/** Caminho encostado na roupa, por pontos do peito e das costas; `cima` passa por cima do ombro. */
/** Brinco pequeno: uma bolinha, ou uma argola em quem é jovem. */
export function tecerBrincos(o: Obra): void {
  const { t, a, e, nivel } = o;
  if (a.silhueta !== 'f' || nivel > 1) return;
  const k = e.escala;
  const argola = a.idade === 'jovem';
  t.vestir({ cor: a.oculos === 'grau' ? '#e9e4da' : '#c9a052', aspereza: 0.25 });
  for (const s of [1, -1]) {
    const c = naPessoa(o, [s * 0.0795, 0.756, 0.0515]);
    const n = nivel === 0 ? 10 : 6;
    const aneis = argola
      ? [-1, 0, 1].map((l) => Array.from({ length: n }, (_, i) => {
        const g = (i / n) * Math.PI * 2;
        const r = (0.0085 + (l === 0 ? 0.0011 : 0)) * k;
        return t.ponto([c[0] + s * (0.001 + l * s * 0.0009) * k, c[1] - 0.007 * k + Math.cos(g) * r, c[2] + Math.sin(g) * r], CABECA);
      }))
      : [0.0006, 0.0034, 0.0026, 0.0004].map((r, f) => Array.from({ length: n }, (_, i) => {
        const g = (i / n) * Math.PI * 2;
        return t.ponto([c[0] + s * (f * 0.0019 - 0.002) * k, c[1] + Math.cos(g) * r * k, c[2] + Math.sin(g) * r * k], CABECA);
      }));
    for (let i = 0; i + 1 < aneis.length; i++) s > 0 || argola ? t.coser(aneis[i + 1]!, aneis[i]!, true) : t.coser(aneis[i]!, aneis[i + 1]!, true);
    if (argola) t.coser(aneis[0]!, aneis[2]!, true);
  }
}

function colado(o: Obra, c: Casca, l: readonly (readonly [x: number, y: number, frente: boolean])[], folga: number): { p: V3; n: V3; pesos: Pesos }[] {
  // mais pontos no meio, para a tira não cortar caminho por dentro do peito
  const fino = l.flatMap(([x, y, frente], i) => {
    const p = l[i - 1];
    return p && p[2] === frente ? [1 / 3, 2 / 3, 1].map((u) => [mistura(p[0], x, u), mistura(p[1], y, u), frente] as const) : [[x, y, frente] as const];
  });
  return fino.flatMap(([x, y, frente]) => {
    const q = achar(o, c, x, y, frente);
    return q ? [{ ...q, p: [0, 1, 2].map((i) => q.p[i]! + q.n[i]! * folga) as unknown as V3 }] : [];
  });
}
/** A alça por cima do ombro, da frente para as costas, esticada em volta da roupa nesta distância do meio. */
function noOmbro(o: Obra, c: Casca, x: number, folga: number): { p: V3; n: V3; pesos: Pesos }[] {
  const px = x * o.e.escala;
  const { faces } = o.m.d.niveis[o.nivel]!;
  // a roupa cortada nesta distância do meio: cada aresta que atravessa dá um ponto
  const fatia: { p: V3; n: V3 }[] = [];
  for (let t = 0; t < faces.length; t += 3) {
    if ([0, 1, 2].some((q) => o.m.mapa.p[faces[t + q]! * 3 + 1]! < 0.5 || o.m.mapa.parte[faces[t + q]!] !== P.tronco)) continue;
    for (let q = 0; q < 3; q++) {
      const [a, b] = [faces[t + q]! * 3, faces[t + ((q + 1) % 3)]! * 3];
      const u = (px - c.pos[a]!) / (c.pos[b]! - c.pos[a]!);
      if (!(u >= 0 && u <= 1)) continue;
      const entre = (l: Float32Array) => [0, 1, 2].map((e) => mistura(l[a + e]!, l[b + e]!, u)) as unknown as V3;
      fatia.push({ p: entre(c.pos), n: norma(entre(c.nor)) });
    }
  }
  if (!fatia.length) return [];
  const alto = fatia.reduce((m, q) => (q.p[1] > m.p[1] ? q : m)).p;
  const [y0, z0] = [alto[1] - 0.045 * o.e.escala, alto[2]];
  // o contorno é de fita esticada, de pé: 0 é a frente e um quarto de volta, o alto do ombro
  const r = fita(fatia.map(({ p }) => [p[1] - y0, 0, p[2] - z0] as V3), 0, 1);
  return [0.14, 0.24, 0.35, 0.45, 0.55, 0.65, 0.76, 0.86].map((u) => {
    const [cy, cz] = [Math.sin(u * Math.PI), Math.cos(u * Math.PI)];
    const d = r(u * Math.PI);
    const p: V3 = [px, y0 + cy * d, z0 + cz * d];
    const longe = (q: V3) => (q[1] - p[1]) ** 2 + (q[2] - p[2]) ** 2;
    const { n } = fatia.reduce((m, q) => (longe(q.p) < longe(m.p) ? q : m));
    return { p: [0, 1, 2].map((e) => p[e]! + n[e]! * folga) as unknown as V3, n, pesos: [['peito', 0.7], [x > 0 ? 'ombroE' : 'ombroD', 0.3]] };
  });
}
function alca(o: Obra, caminho: { p: V3; n: V3; pesos: Pesos }[], largura: number, grossura: number): void {
  const perto = (p: V3) => caminho.reduce((x, y) => (Math.hypot(y.p[0] - p[0], y.p[1] - p[1], y.p[2] - p[2]) < Math.hypot(x.p[0] - p[0], x.p[1] - p[1], x.p[2] - p[2]) ? y : x));
  o.t.correia(caminho.map((x) => x.p), largura, grossura, (p) => perto(p).pesos, (p) => perto(p).n);
}

/** O lado do corpo nesta altura: `s` 1 é o esquerdo. */
const noLado = (o: Obra, roupa: V3[], s: number, y: number, z: number, folga: number): { p: V3; n: V3; pesos: Pesos } => ({ p: [s * (fita(roupa, altura(o, y), 0.02 * o.e.escala)((s * Math.PI) / 2) + folga), altura(o, y), z * o.e.escala], n: [s, 0, 0], pesos: [['cintura', 0.6], ['peito', 0.4]] });

/** Mochila nas costas ou bolsa a tiracolo, com as alças. `c` é a peça de cima, `baixo` a calça. */
export function tecerBolsas(o: Obra, c: Casca, baixo: Casca | null): void {
  const { t, a, e, nivel } = o;
  const k = e.escala;
  const PEITO: Pesar = [['peito', 0.85], ['cintura', 0.15]];
  const roupa = pontosDe(o, c, (parte, y) => parte === P.tronco && y > 0.12);
  if (a.mochila) {
    const costas = -Math.min(...[0.3, 0.42, 0.52].map((y) => -fita(roupa, altura(o, y), 0.02 * k)(Math.PI)));
    const z = -costas - 0.056 * k;
    t.vestir({ cor: a.mochila, aspereza: 0.88 });
    const no = (y: number, rx: number, rz: number, dz = 0) => anel(altura(o, y), rx * k, (rz + 0.01) * k, rz * k, 0, z + dz * k);
    t.tubo([no(0.165, 0.09, 0.04, 0.012), no(0.178, 0.122, 0.058, 0.004), no(0.28, 0.136, 0.07), no(0.42, 0.133, 0.068), no(0.54, 0.12, 0.056, 0.006), no(0.595, 0.092, 0.04, 0.014), no(0.612, 0.05, 0.022, 0.02)], PEITO, { lados: 20, meios: 1, quina: 3.2, fechaInicio: true, fechaFim: true });
    t.vestir({ cor: tom(a.mochila, 0.22), aspereza: 0.88 });
    t.tubo([no(0.185, 0.075, 0.018, -0.062), no(0.2, 0.09, 0.027, -0.06), no(0.33, 0.09, 0.027, -0.06), no(0.36, 0.068, 0.016, -0.06)], PEITO, { lados: 14, meios: 0, quina: 3.4, fechaInicio: true, fechaFim: true });
    for (const s of [1, -1]) {
      const l = [...colado(o, c, [[s * 0.07, 0.5, false], [s * 0.082, 0.57, false]], 0.004), ...noOmbro(o, c, s * 0.092, 0.0165).reverse(), ...colado(o, c, [[s * 0.098, 0.555, true], [s * 0.104, 0.5, true], [s * 0.112, 0.43, true], [s * 0.128, 0.36, true], [s * 0.135, 0.32, true]], 0.008), noLado(o, roupa, s, 0.29, 0.02, 0.005), noLado(o, roupa, s, 0.265, -0.04, 0.002), ...colado(o, c, [[s * 0.09, 0.24, false]], 0.006)];
      if (nivel < 2 || s > 0) alca(o, l, 0.038 * k, 0.007 * k);
    }
  }
  if (a.bolsa) {
    t.vestir({ cor: a.bolsa, aspereza: 0.5 });
    const quadril = pontosDe(o, baixo ?? o.m, (parte, y) => parte === P.tronco && y < 0.2);
    const y = altura(o, 0.075);
    const x = -(fita([...quadril, ...roupa], y, 0.06 * k)(-Math.PI / 2) + 0.036 * k);
    const no = (dy: number, rx: number, rz: number) => anel(y + dy * k, rx * k, rz * k, rz * k, x, 0.02 * k);
    const presa: Pesar = [['quadril', 0.8], ['cintura', 0.2]];
    t.tubo([no(-0.095, 0.02, 0.082), no(-0.086, 0.03, 0.096), no(-0.02, 0.032, 0.1), no(0.045, 0.026, 0.092), no(0.068, 0.012, 0.082)], presa, { lados: 16, meios: 1, quina: 3.4, fechaInicio: true, fechaFim: true });
    if (nivel < 2) {
      t.vestir({ cor: tom(a.bolsa, 0.16), aspereza: 0.5 });
      t.tubo([no(-0.03, 0.033, 0.094), no(-0.026, 0.0345, 0.1), no(0.05, 0.029, 0.095)], presa, { lados: 16, meios: 0, quina: 3.4 });
    }
    const ponta = (z: number) => ({ p: [x, y + 0.06 * k, z * k] as V3, n: [-1, 0.2, 0] as V3, pesos: presa as Pesos });
    const l = [ponta(0.055), ...colado(o, c, [[-0.13, 0.27, true], [-0.098, 0.34, true], [-0.06, 0.405, true], [-0.015, 0.465, true], [0.035, 0.52, true], [0.072, 0.552, true]], 0.006), ...noOmbro(o, c, 0.092, 0.01), ...colado(o, c, [[0.075, 0.555, false], [0.035, 0.5, false], [-0.015, 0.44, false], [-0.06, 0.365, false], [-0.1, 0.295, false], [-0.125, 0.25, false]], 0.005), ponta(-0.02)];
    t.vestir({ cor: tom(a.bolsa, 0.25), aspereza: 0.55 });
    alca(o, l, 0.016 * k, 0.0045 * k);
  }
}

/** O que vai na mão: aparece quando o osso ganha tamanho. */
export function tecerNaMao(t: Tecelao, a: Aparencia, e: Esqueleto, nivel: number): void {
  const { k } = e.medidas;
  for (const l of ['E', 'D'] as Lado[]) {
    const nome = `sacola${l}` as Osso;
    const [x, y, z] = e.lugar[O[nome]]!;
    const p: Pesar = [[nome, 1]];
    const s = l === 'E' ? 1 : -1;
    // sacola de feira, com alça e coisas aparecendo
    t.vestir({ cor: a.sacola, aspereza: 0.55 });
    const no = (dy: number, rx: number, rz: number) => anel(y + dy * k, rx * k, rz * k, rz * k, x, z);
    t.tubo([no(-0.36, 0.03, 0.06), no(-0.352, 0.052, 0.088), no(-0.27, 0.064, 0.104), no(-0.17, 0.058, 0.1), no(-0.105, 0.05, 0.092)], p, { lados: nivel === 0 ? 12 : 8 / t.detalhe, meios: 0, quina: 3, fechaInicio: true, moldar: ([qx, qy, qz], g) => [qx + Math.sin(g * 5) * 0.003, qy, qz + Math.cos(g * 7) * 0.003] });
    if (nivel > 0) continue;
    for (const d of [1, -1]) t.correia([[x + d * 0.045 * k, y - 0.11 * k, z + 0.05 * k], [x + d * 0.012 * k, y - 0.01 * k, z + 0.02 * k], [x + d * 0.004 * k, y + 0.012 * k, z], [x + d * 0.012 * k, y - 0.01 * k, z - 0.02 * k], [x + d * 0.045 * k, y - 0.11 * k, z - 0.05 * k]], 0.016 * k, 0.003 * k, p, () => [d, 0, 0]);
    t.vestir({ cor: '#c98a45', aspereza: 0.9 });
    for (const dz of l === 'E' ? [0.03, -0.005] : [0.0]) t.tubo([anel(y - 0.2 * k, 0.018 * k, 0.018 * k, 0.018 * k, x, z + dz * k), anel(y - 0.06 * k, 0.023 * k, 0.023 * k, 0.023 * k, x + s * 0.01 * k, z + (dz * 1.6 + 0.01) * k), anel(y - 0.035 * k, 0.01 * k, 0.01 * k, 0.01 * k, x + s * 0.012 * k, z + (dz * 1.7 + 0.01) * k)], p, { lados: 7, meios: 0, fechaFim: true });
    t.vestir({ cor: '#4f8f3a', aspereza: 0.9 });
    t.bola([x - s * 0.01 * k, y - 0.09 * k, z - 0.05 * k], [0.035 * k, 0.04 * k, 0.038 * k], p, 7, 4, (q) => [q[0] + Math.sin(q[1] * 300) * 0.004, q[1], q[2] + Math.sin(q[0] * 280) * 0.004]);
  }
  // celular, chave e nota ficam na palma da mão direita, com a tela virada para o corpo
  const [x, y, z] = e.lugar[O.celular]!;
  const cel: Pesar = [['celular', 1]];
  t.vestir({ cor: '#17181b', aspereza: 0.25 });
  t.caixa([x, y, z + 0.004 * k], [0.0045 * k, 0.072 * k, 0.036 * k], cel);
  if (nivel > 1) return;
  t.vestir({ cor: '#9fd0ef', aspereza: 0.15 });
  t.caixa([x + 0.0048 * k, y, z + 0.004 * k], [0.0006 * k, 0.064 * k, 0.032 * k], cel);
  const cha: Pesar = [['chave', 1]];
  t.vestir({ cor: '#c9ccd0', aspereza: 0.3 });
  t.caixa([x, y - 0.052 * k, z], [0.002 * k, 0.026 * k, 0.005 * k], cha);
  t.vestir({ cor: '#1b1c1f', aspereza: 0.5 });
  t.caixa([x, y - 0.012 * k, z], [0.006 * k, 0.018 * k, 0.012 * k], cha);
  t.vestir({ cor: a.corDetalhe, aspereza: 0.5 });
  t.bola([x + 0.002 * k, y - 0.03 * k, z - 0.03 * k], [0.005 * k, 0.017 * k, 0.017 * k], cha, 8, 3);
  const nota: Pesar = [['nota', 1]];
  t.vestir({ cor: '#d9b25a', cor2: '#a87f35', estampa: 'faixa', aspereza: 0.9 });
  t.caixa([x, y - 0.045 * k, z], [0.0016 * k, 0.065 * k, 0.031 * k], nota);
}

