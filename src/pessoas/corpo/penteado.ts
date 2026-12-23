import type { V3 } from '../../fisica/matematica';
import { altura, fita, naPessoa, pontosDe } from './achar';
import { O } from '../esqueleto';
import type { Casca } from './casca';
import { curva, degrau, mistura, norma } from './contas';
import { P } from './molde';
import { type Corte, type Obra, assentado } from './obra';
import { naFaixa } from './pregas';
import type { Pesar, Pesos } from './tecelao';

const CABECA: Pesar = [['cabeca', 1]];
const fio = (u: number, v: number, cobre: number) => [u, naFaixa('fios', v), cobre, 1] as const;

interface Mecha {
  /** Ponto do recorte do cabelo de onde a mecha sai. */
  i: number;
  desce: V3;
  longa: number;
  larga: number;
  sobe: number;
  torta: number;
}
const escolhidas = new WeakMap<Corte, Mecha[]>();

/** Mechas soltas por cima do cabelo: na franja, na costeleta, na nuca e no cocuruto. Quebram o contorno liso. */
function escolher(c: Corte, redemoinho: V3): Mecha[] {
  let l = escolhidas.get(c);
  if (l) return l;
  l = [];
  const ate = c.r.ate[0]!;
  let s = 7;
  const r = () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
  const ordem = c.r.mapa.map((q, i) => ({ q, i, x: r() })).sort((a, b) => a.x - b.x);
  for (const { q, i } of ordem) {
    const { p } = q;
    if (ate[i]! < 0.022 || l.length >= 120) continue;
    const beirada = ate[i]! < 0.034;
    // dos lados e na nuca o corte é rente: mecha solta só no alto
    if (Math.abs(p[0]) > 0.05 || p[2] < -0.02) continue;
    const perto = beirada ? 0.0095 : 0.019;
    if (l.some((m) => { const o = c.r.mapa[m.i]!.p; return Math.hypot(o[0] - p[0], o[1] - p[1], o[2] - p[2]) < perto; })) continue;
    // do redemoinho para fora, com um pouco de queda
    const d = norma([p[0] - redemoinho[0], p[1] - redemoinho[1] - 0.03, p[2] - redemoinho[2]]);
    l.push({ i, desce: d, longa: Math.min((beirada ? 0.02 : 0.034) * (0.7 + 0.6 * r()), ate[i]! - 0.008), larga: 0.0026 + 0.0028 * r(), sobe: (beirada ? 0.0012 : 0.0034) * (0.3 + r()), torta: (r() - 0.5) * 0.5 });
  }
  escolhidas.set(c, l);
  return l;
}

export function tecerMechas(o: Obra, c: Corte, m: Casca, grossa: (i: number) => number, tamanho = 1): void {
  const { t, nivel } = o;
  if (nivel > 0) return;
  const g = assentado(c.r, m, grossa);
  const k = o.e.escala;
  escolher(c, [0.012, 0.915, -0.012]).forEach((x, j) => {
    const [p, n] = [g.pos[x.i]!, g.nor[x.i]!];
    const f = x.desce[0] * n[0] + x.desce[1] * n[1] + x.desce[2] * n[2];
    const d0 = norma([x.desce[0] - n[0] * f, x.desce[1] - n[1] * f, x.desce[2] - n[2] * f]);
    const l0: V3 = [d0[1] * n[2] - d0[2] * n[1], d0[2] * n[0] - d0[0] * n[2], d0[0] * n[1] - d0[1] * n[0]];
    const d = norma([0, 1, 2].map((q) => d0[q]! + l0[q]! * x.torta) as unknown as V3);
    const l: V3 = [d[1] * n[2] - d[2] * n[1], d[2] * n[0] - d[0] * n[2], d[0] * n[1] - d[1] * n[0]];
    const tira = [0, 0.4, 0.75, 1].map((q) => {
      const anda = x.longa * tamanho * q * k;
      // a cabeça é uma bola: a mecha acompanha a curva e só a ponta se solta
      const alto = (-(anda * anda) / 0.2) / k + (x.sobe * q * q + 0.0012 * Math.sin(q * Math.PI) - 0.0008) * k;
      const w = x.larga * k * (1 - 0.94 * q ** 1.8);
      return [-1, 1].map((lado) => {
        const h = alto;
        const onde = [0, 1, 2].map((e) => p[e]! + d[e]! * anda + n[e]! * h + l[e]! * w * lado) as unknown as V3;
        // a luz é a do cabelo embaixo, um pouco virada para o lado e para a ponta
        const luz = norma([0, 1, 2].map((e) => n[e]! + l[e]! * lado * 0.3 + d[e]! * anda * 6) as unknown as V3);
        return t.pontoPronto(onde, luz, [O.cabeca], [255], j * 0.137 + lado * 0.012, naFaixa('fios', 0.1 + 0.4 * q), 0.9 + 0.1 * q, q === 1 ? 0.12 : q > 0.7 ? 0.62 : 1, 1);
      });
    });
    for (let q = 0; q + 1 < tira.length; q++) t.coser(tira[q]!, tira[q + 1]!, false);
  });
}

/** Cabelo solto que cai em volta da cabeça, atrás do rosto: longo pelas costas ou chanel no queixo. */
export function tecerSolto(o: Obra, roupa: Casca, fim: number, folga: number): void {
  const { t, m, e, nivel } = o;
  const k = e.escala;
  const [filas, n] = [[11, 40], [6, 20], [3, 11]][nivel] as [number, number];
  const longo = fim < 0.68;
  const z0 = e.juntas.cabeca[2] + 0.022 * k;
  const cabeca = pontosDe(o, m, (parte) => parte === P.cabeca);
  const debaixo = [...pontosDe(o, m, (parte, y) => (parte === P.cabeca && y < 0.72) || (parte === P.tronco && y > 0.6)), ...pontosDe(o, roupa, (parte, y) => parte === P.tronco && y > 0.42)];
  const topo = fita(cabeca, altura(o, 0.846), 0.014 * k, z0);
  const orelhas = fita(cabeca, altura(o, 0.785), 0.022 * k, z0);
  const g0 = longo ? 1.16 : 1.02;
  // costas: o fundo do corpo (menor z) perto de cada lugar, com o vizinho de lado valendo cada vez menos
  const costas = (x: number, y: number) => debaixo.reduce((z, q) => (Math.abs(q[1] - y) < 0.026 * k ? Math.min(z, q[2] + ((q[0] - x) / (0.05 * k)) ** 2 * 0.02 * k) : z), Infinity);
  const ondas = (c: number) => Math.sin(c * 2.1) * 0.5 + Math.sin(c * 5.3 + 1) * 0.5;
  const linhas = Array.from({ length: filas + 1 }, (_, f) => Array.from({ length: n + 1 }, (_, c): V3 => {
    const q = f / filas;
    const lado = (c / n) * 2 - 1;
    const frente = Math.abs(lado) ** 4;
    // as pontas não acabam todas na mesma altura
    const y = mistura(0.868, fim + ondas(c) * 0.006 + (longo ? 0.03 * frente : -0.012 * frente), q);
    // o comprido passa por trás dos ombros e cai nas costas
    const ang = Math.PI + (Math.PI - g0) * lado * (longo ? mistura(1, 0.75, degrau(0.745, 0.665, y)) : 1);
    // nasce por baixo do cabelo de cima e engrossa aos poucos, sem beirada à mostra
    const r0 = topo(ang) + (folga * degrau(0.868, 0.79, y) - 0.011 * degrau(0.84, 0.868, y)) * k;
    const r1 = Math.max(r0, orelhas(ang) + 0.004 * k);
    let r = mistura(r0, r1, degrau(0.835, 0.79, y));
    r *= longo ? mistura(1, 0.93, degrau(0.76, 0.66, y)) : mistura(1, 0.9, degrau(0.745, fim, y));
    r += ondas(c + f * 0.35) * 0.0022 * k * degrau(0.1, 0.5, q);
    let p: V3 = [Math.sin(ang) * r, altura(o, y), z0 + Math.cos(ang) * r];
    if (longo && y < 0.75) {
      const x = -lado * (0.092 + 0.012 * degrau(0.66, 0.5, y)) * k;
      const w = degrau(0.75, 0.675, y);
      const z = Math.min(costas(x, p[1]), z0) - (0.012 + 0.012 * (1 - lado * lado) + 0.003 * ondas(c * 1.7)) * k;
      p = [mistura(p[0], x, w), p[1], mistura(p[2], z, w)];
    } else if (y < 0.72) p = afastar(p, debaixo, 0.011 * k);
    return p;
  }));
  const pesar = (p: V3): Pesos => {
    const s = degrau(altura(o, 0.74), altura(o, 0.6), p[1]);
    return [['cabeca', 1 - s], ['pescoco', s * 0.35], ['peito', s * 0.65]];
  };
  const tecer = (dentro: boolean) => {
    t.sombra = dentro ? () => 0.8 : ([, y]) => mistura(0.72, 1, degrau(altura(o, fim), altura(o, 0.82), y));
    const pontos = linhas.map((l, f) => l.map((p, c) => {
      const lado = Math.abs((c / n) * 2 - 1);
      const s = dentro ? 0.95 : 1;
      const cobre = Math.min(degrau(1.02, 0.86, f / filas) * 0.85 + 0.15, 0.45 + 0.55 * degrau(1, 0.94, lado));
      return t.ponto([p[0] * s, p[1], z0 + (p[2] - z0) * s], pesar, 0, 0, fio((c / n) * 3.4, 0.05 + (0.9 * f) / filas, cobre));
    }));
    for (let f = 0; f < filas; f++) dentro ? t.coser(pontos[f]!, pontos[f + 1]!, false) : t.coser(pontos[f + 1]!, pontos[f]!, false);
  };
  tecer(false);
  if (nivel < 2) tecer(true);
  t.sombra = () => 1;
}

function afastar(p: V3, l: readonly V3[], min: number): V3 {
  // só para trás e para os lados: empurra até sair da roupa
  let sai = 0;
  const d = norma([p[0], 0, p[2] + 0.02]);
  for (const q of l) {
    if (Math.abs(q[1] - p[1]) > 0.03) continue;
    const v: V3 = [q[0] - p[0], 0, q[2] - p[2]];
    const ao = v[0] * d[0] + v[2] * d[2];
    const lado = Math.hypot(v[0] - d[0] * ao, v[2] - d[2] * ao);
    if (lado < 0.03) sai = Math.max(sai, ao + min * (1 - lado / 0.06));
  }
  return [p[0] + d[0] * sai, p[1], p[2] + d[2] * sai];
}

/** Quem prende o cabelo deixa uma mecha solta de cada lado, na frente da orelha. */
export function tecerTemporas(o: Obra): void {
  const { t, nivel } = o;
  if (nivel > 1) return;
  const k = o.e.escala;
  const caminho = [[0.0675, 0.846, 0.06], [0.0735, 0.822, 0.067], [0.0775, 0.79, 0.0725], [0.0785, 0.762, 0.0725], [0.0745, 0.736, 0.07], [0.0665, 0.715, 0.0735]] as const;
  for (const s of [1, -1]) {
    for (const [j, [larga, sai, curta]] of ([[0.0062, 0, 0], [0.0036, 0.0022, 1]] as const).entries()) {
      const linha = caminho.slice(0, caminho.length - curta);
      const filas = linha.map(([x, y, z], i) => {
        const q = i / (linha.length - 1);
        const p = naPessoa(o, [s * (x + sai * q), y, z + (j ? 0.004 : -0.002)]);
        const w = larga * k * (0.75 + 0.5 * Math.sin(q * Math.PI)) * (q === 1 ? 0.25 : 1);
        // virada um pouco para a frente, para aparecer também de cara
        return [-1, 1].map((l) => t.ponto([p[0] + s * (0.003 * Math.sin(q * Math.PI) * k - l * w * 0.7), p[1], p[2] + l * w * 0.75], CABECA, 0, 0, fio(0.31 * (j + 1) + l * w * 3, 0.08 + 0.62 * q, q === 0 ? 0.4 : q === 1 ? 0.25 : q > 0.7 ? 0.75 : 1)));
      });
      for (let i = 0; i + 1 < filas.length; i++) s > 0 ? t.coser(filas[i]!, filas[i + 1]!, false) : t.coser(filas[i + 1]!, filas[i]!, false);
    }
  }
}

/** Rabo de cavalo: um feixe que sobe do elástico e cai atrás. Quem é jovem prende mais alto. */
export function tecerRabo(o: Obra): void {
  const { t, a, e, nivel } = o;
  const k = e.escala;
  const alto = a.idade === 'jovem' && a.chapeu === 'nenhum';
  const base = naPessoa(o, alto ? [0, 0.893, -0.033] : [0, 0.862, -0.05]);
  const n = [12, 8, 5][nivel]!;
  const caminho = (alto ? [[-0.002, 0.004, 0.012], [0.012, -0.008, 0.0115], [0.032, -0.024, 0.023], [0.02, -0.055, 0.03], [-0.04, -0.078, 0.031], [-0.11, -0.076, 0.028], [-0.175, -0.066, 0.02], [-0.225, -0.06, 0.006]] as const : [[0, 0.004, 0.012], [0.004, -0.01, 0.0115], [0.004, -0.03, 0.022], [-0.022, -0.05, 0.029], [-0.075, -0.056, 0.03], [-0.13, -0.05, 0.026], [-0.18, -0.043, 0.018], [-0.215, -0.04, 0.006]] as const).filter((_, i) => nivel < 2 || i % 2 === 1);
  const filas = caminho.map(([y, z, r], i) => {
    const [ay, az] = caminho[Math.max(0, i - 1)]!;
    const [by, bz] = caminho[Math.min(caminho.length - 1, i + 1)]!;
    const tam = Math.hypot(by - ay, bz - az) || 1;
    const [ty, tz] = [(by - ay) / tam, (bz - az) / tam];
    return Array.from({ length: n + 1 }, (_, c) => {
      const g = (c / n) * Math.PI * 2;
      const q = r * (1 + 0.1 * Math.sin(g * 4 + i * 0.6));
      // o corte do feixe fica de frente para o caminho
      const [s, w] = [Math.sin(g) * q, Math.cos(g) * q * 0.8];
      return t.ponto([base[0] + s * k, base[1] + (y + tz * w) * k, base[2] + (z - ty * w) * k], [['cabeca', 0.88], ['pescoco', 0.12]], 0, 0, fio(c / n, 0.05 + (0.9 * i) / (caminho.length - 1), i === caminho.length - 1 ? 0.5 : 1));
    });
  });
  for (let i = 0; i + 1 < filas.length; i++) t.coser(filas[i]!, filas[i + 1]!, false);
  for (const f of filas) t.emendar(f[0]!, f[n]!);
  if (nivel > 0) return;
  t.vestir({ cor: a.corDetalhe === a.corCabelo ? '#d8453a' : a.corDetalhe, aspereza: 0.8 });
  const aro = [[0.0085, 0], [0.0145, -0.004], [0.0145, -0.011], [0.0085, -0.015]].map(([r, z]) => Array.from({ length: 12 }, (_, c) => t.ponto([base[0] + Math.sin((c / 12) * Math.PI * 2) * r! * k, base[1] + (0.003 + Math.cos((c / 12) * Math.PI * 2) * r!) * k, base[2] + z! * k], CABECA)));
  for (let i = 0; i + 1 < aro.length; i++) t.coser(aro[i]!, aro[i + 1]!, true);
}

/** Coque enrolado: no cocuruto, ou mais baixo nas senhoras. */
export function tecerCoque(o: Obra): void {
  const { t, a, e, nivel } = o;
  const k = e.escala;
  const alto = a.idade !== 'idoso';
  const c = naPessoa(o, alto ? [0, 0.909, -0.018] : [0, 0.877, -0.043]);
  const [n, m] = [[16, 9], [10, 6], [6, 4]][nivel] as [number, number];
  const raio = curva([[0, 0], [0.2, 0.6], [0.5, 1], [0.8, 0.72], [1, 0]]);
  const eixo = norma(alto ? [0, 0.93, -0.36] : [0, 0.62, -0.78]);
  const ao: V3 = [0, eixo[2], -eixo[1]];
  const filas = Array.from({ length: m + 1 }, (_, f) => Array.from({ length: n + 1 }, (_, i) => {
    const [q, g] = [f / m, (i / n) * Math.PI * 2];
    const espiral = 1 + 0.045 * Math.sin(g * 2 + q * 16);
    const r = 0.036 * Math.max(0.02, raio(q)) * espiral * k;
    const h = (-0.012 + 0.05 * q) * k;
    return t.ponto([0, 1, 2].map((x) => c[x]! + eixo[x]! * h + (x === 0 ? Math.sin(g) * r : ao[x]! * Math.cos(g) * r)) as unknown as V3, CABECA, 0, 0, fio(q * 0.5, 0.1 + 0.8 * (i / n), 1));
  }));
  for (let f = 0; f < m; f++) t.coser(filas[f + 1]!, filas[f]!, false);
  for (const f of filas) t.emendar(f[0]!, f[n]!);
}
