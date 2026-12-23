import type { V3 } from '../../fisica/matematica';
import type { Esqueleto } from '../esqueleto';
import type { DadosDoCorpo } from './dados';
import { degrau, mistura, norma } from './contas';
import { type Molde, P, normaisDe } from './molde';
import { type Peca, relevo } from './pregas';

/** A roupa por cima da pele, ponto a ponto do corpo. Onde a pessoa não veste nada, é a própria pele. */
export interface Casca {
  pos: Float32Array;
  nor: Float32Array;
}

interface Vizinhos {
  ini: Uint32Array;
  l: Uint16Array;
}
const vizinhanca = new WeakMap<Uint16Array, Vizinhos>();
function vizinhos(d: DadosDoCorpo, nivel: number): Vizinhos {
  const { faces } = d.niveis[nivel]!;
  let v = vizinhanca.get(faces);
  if (v) return v;
  const c = Array.from({ length: d.pontos }, () => new Set<number>());
  for (let t = 0; t < faces.length; t += 3) for (let k = 0; k < 3; k++) c[faces[t + k]!]!.add(faces[t + ((k + 1) % 3)]!).add(faces[t + ((k + 2) % 3)]!);
  const ini = new Uint32Array(d.pontos + 1);
  c.forEach((s, i) => (ini[i + 1] = ini[i]! + s.size));
  const l = new Uint16Array(ini[d.pontos]!);
  c.forEach((s, i) => l.set([...s], ini[i]!));
  v = { ini, l };
  vizinhanca.set(faces, v);
  return v;
}

/** Voltas de alisar em cada nível: a malha de longe já é lisa. */
const VOLTAS = [12, 5, 2] as const;

export interface Feitio {
  /** Folga do pano em cada ponto do corpo, em metros da pessoa média; nulo onde a peça não passa. */
  folga(i: number): number | null;
  /** O menos que o pano se afasta da pele. */
  min: number;
  /** Quantas vezes mais o pano estica: malha solta atravessa os vales do corpo. */
  estica?: number;
  /** Outra peça que fica por baixo desta. */
  sobre?: Casca;
}

/**
 * Para que lado o pano se afasta da pele em cada ponto: para fora do membro, sem subir nem descer.
 * Assim bolso, costura e cinto continuam na altura em que foram desenhados.
 */
function lados(m: Molde, e: Esqueleto): Float32Array {
  const { d, mapa } = m;
  const nor = m.nor.slice();
  const { braco, antebraco, mao, coxa, canela, pe } = e.juntas;
  const eixo = (a: V3, b: V3) => norma([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
  const [b1, b2, p1, p2] = [eixo(braco, antebraco), eixo(antebraco, mao), eixo(coxa, canela), eixo(canela, pe)];
  const { ini } = vizinhos(d, m.nivel);
  const r = nor;
  for (let i = 0; i < d.pontos; i++) {
    if (ini[i] === ini[i + 1]) continue;
    const parte = mapa.parte[i]!;
    const s = mapa.s[i]!;
    const a = i * 3;
    if (parte === P.tronco) {
      // no quadril o pano se afasta do meio do corpo, sem repetir as nádegas
      const [px, py, pz] = [mapa.p[a]!, mapa.p[a + 1]!, mapa.p[a + 2]!];
      const longe = Math.hypot(px, pz);
      const redondo = 0.8 * degrau(0.25, 0.13, py) * degrau(0.05, 0.09, longe);
      if (redondo > 0) nor.set(norma([mistura(nor[a]!, px / longe, redondo), mistura(nor[a + 1]!, 0, redondo), mistura(nor[a + 2]!, pz / longe, redondo)]), a);
    }
    let [x, y, z, w] = [0, 1, 0, 0];
    if (parte === P.tronco) w = degrau(0.53, 0.45, mapa.p[i * 3 + 1]!);
    else if (ehBraco(parte)) {
      [x, y, z] = s > 1 ? b2 : b1;
      w = degrau(0.1, 0.4, s);
    } else if (ehPerna(parte) || parte === P.peE || parte === P.peD) {
      [x, y, z] = s > 1 ? p2 : p1;
      w = degrau(0.05, 0.3, s);
    }
    if (w === 0) continue;
    x *= d.lado[i]!;
    const n = nor[a]! * x + nor[a + 1]! * y + nor[a + 2]! * z;
    const v: V3 = [nor[a]! - x * n, nor[a + 1]! - y * n, nor[a + 2]! - z * n];
    // onde a pele olha para baixo (entre as pernas) não há lado de fora
    w *= degrau(0.25, 0.6, Math.hypot(...v));
    const f = norma([nor[a]! - x * n * w, nor[a + 1]! - y * n * w, nor[a + 2]! - z * n * w]);
    r.set(f, a);
  }
  return r;
}
const ladosDe = new WeakMap<Molde, Float32Array>();

/** Estica o pano por cima do corpo: ele pula os vales e só encosta no que é alto. */
export function assentar(m: Molde, e: Esqueleto, f: Feitio): Casca {
  const { d, pos: pele, nivel } = m;
  let fora = ladosDe.get(m);
  if (!fora) ladosDe.set(m, (fora = lados(m, e)));
  const k = e.escala;
  const { ini, l } = vizinhos(d, nivel);
  const chao = f.sobre?.pos ?? pele;
  const pos = chao.slice();
  const min = f.min * k;
  const dentro: number[] = [];
  const cabe = new Uint8Array(d.pontos);
  for (let i = 0; i < d.pontos; i++) {
    if (ini[i + 1] === ini[i]) continue;
    const q = f.folga(i);
    // o vizinho sem pano segura a beirada cortada por cima do que está embaixo
    for (let c = i * 3; c < i * 3 + 3; c++) pos[c] = q === null ? pos[c]! + fora[c]! * min : pele[c]! + fora[c]! * q * k;
    if (q === null) continue;
    dentro.push(i);
    cabe[i] = 1;
  }
  const anda = new Float32Array(d.pontos);
  for (let volta = 0; volta < VOLTAS[nivel]! * (f.estica ?? 1); volta++) {
    for (const i of dentro) {
      const a = i * 3;
      const [nx, ny, nz] = [fora[a]!, fora[a + 1]!, fora[a + 2]!];
      let [soma, n] = [0, 0];
      for (let j = ini[i]!; j < ini[i + 1]!; j++) {
        const o = l[j]!;
        if (!cabe[o]) continue;
        soma += (pos[o * 3]! - pos[a]!) * nx + (pos[o * 3 + 1]! - pos[a + 1]!) * ny + (pos[o * 3 + 2]! - pos[a + 2]!) * nz;
        n++;
      }
      const folga = (pos[a]! - chao[a]!) * nx + (pos[a + 1]! - chao[a + 1]!) * ny + (pos[a + 2]! - chao[a + 2]!) * nz;
      anda[i] = Math.max(n < 3 ? 0 : (soma / n) * 0.6, min - folga);
    }
    for (const i of dentro) for (let c = i * 3; c < i * 3 + 3; c++) pos[c]! += fora[c]! * anda[i]!;
  }
  return { pos, nor: normaisDe(pos, d.niveis[nivel]!.faces, d.pontos) };
}

export interface Tubo {
  /** Juntas do lado esquerdo, na pele aberta. */
  a: V3;
  b: V3;
  c: V3;
  partes: readonly number[];
  /** Raio que o pano quer ter em `s`, dado o raio médio do membro ali. */
  raio(s: number, medio: number): number;
  /** Quanto o pano obedece, de 0 a 1. */
  quanto(s: number): number;
  min: number;
}

const CASAS = 16;

/** Lugar do eixo do membro mais perto do ponto (já no lado esquerdo). */
function noEixo(t: Tubo, x: number, y: number, z: number, s: number): V3 {
  const [o, f] = s > 1 ? [t.b, t.c] : [t.a, t.b];
  const [dx, dy, dz] = [f[0] - o[0], f[1] - o[1], f[2] - o[2]];
  const u = ((x - o[0]) * dx + (y - o[1]) * dy + (z - o[2]) * dz) / (dx * dx + dy * dy + dz * dz);
  const q = s > 1 ? Math.max(0, u) : Math.min(1, u);
  return [o[0] + dx * q, o[1] + dy * q, o[2] + dz * q];
}

/** Manga e perna de calça são tubos: o pano cai redondo em volta do membro, sem repetir o músculo. */
export function arredondar(m: Molde, c: Casca, t: Tubo): void {
  const { mapa, pos: pele, d } = m;
  const soma = new Float32Array(CASAS + 1);
  const conta = new Float32Array(CASAS + 1);
  const quem: [number, number, V3, number][] = [];
  const usados = vizinhos(d, m.nivel).ini;
  for (let i = 0; i < d.pontos; i++) {
    if (!t.partes.includes(mapa.parte[i]!)) continue;
    if (usados[i] === usados[i + 1]) continue;
    const l = d.lado[i]!;
    const s = mapa.s[i]!;
    const [x, y, z] = [pele[i * 3]! * l, pele[i * 3 + 1]!, pele[i * 3 + 2]!];
    const o = noEixo(t, x, y, z, s);
    const r = Math.hypot(x - o[0], y - o[1], z - o[2]);
    const casa = Math.min(CASAS, Math.max(0, Math.round(s * (CASAS / 2))));
    soma[casa]! += r;
    conta[casa]!++;
    quem.push([i, s, o, r]);
  }
  const medio = (s: number) => {
    let [q, n] = [0, 0];
    const x = s * (CASAS / 2);
    for (let j = Math.max(0, Math.floor(x) - 1); j <= Math.min(CASAS, Math.ceil(x) + 1); j++) {
      const w = Math.max(0, 1.6 - Math.abs(j - x)) * (conta[j]! > 0 ? 1 : 0);
      if (w > 0) q += (soma[j]! / conta[j]!) * w;
      n += w;
    }
    return n > 0 ? q / n : 0.04;
  };
  for (const [i, s, o, r] of quem) {
    const w = t.quanto(s);
    if (w <= 0) continue;
    const a = i * 3;
    const l = d.lado[i]!;
    const v: V3 = [c.pos[a]! * l - o[0], c.pos[a + 1]! - o[1], c.pos[a + 2]! - o[2]];
    const agora = Math.hypot(...v) || 1e-6;
    const quer = Math.max(r + t.min, t.raio(s, medio(s)));
    const f = 1 + (quer / agora - 1) * w;
    c.pos[a] = (o[0] + v[0] * f) * l;
    c.pos[a + 1] = o[1] + v[1] * f;
    c.pos[a + 2] = o[2] + v[2] * f;
  }
}

const FATIAS = 32;
/** Camisa solta cai reto do peito e da barriga, em vez de entrar na cintura: cada altura herda um pouco do volume de cima. */
export function pender(m: Molde, c: Casca, quanto: number): void {
  const { mapa, d } = m;
  const quem = Array.from({ length: d.pontos }, (_, i) => i).filter((i) => (mapa.parte[i] === P.tronco || ehPerna(mapa.parte[i]!)) && mapa.p[i * 3 + 1]! < 0.5 && mapa.p[i * 3 + 1]! > 0.015);
  quem.sort((a, b) => c.pos[b * 3 + 1]! - c.pos[a * 3 + 1]!);
  const volume = new Float32Array(FATIAS);
  let y0 = Infinity;
  for (const i of quem) {
    const a = i * 3;
    const [x, y, z] = [c.pos[a]!, c.pos[a + 1]!, c.pos[a + 2]!];
    if (y0 < Infinity) for (let f = 0; f < FATIAS; f++) volume[f]! -= (y0 - y) * 0.16;
    y0 = y;
    const r = Math.hypot(x, z) || 1e-6;
    const u = ((Math.atan2(x, z) / Math.PI / 2 + 1) % 1) * FATIAS;
    const [f, w] = [Math.floor(u) % FATIAS, u - Math.floor(u)];
    const g = (f + 1) % FATIAS;
    let cheio = volume[f]! * (1 - w) + volume[g]! * w;
    // e atravessa o vale de um lado ao outro, como pano esticado
    for (let q = 2; q <= 4; q++) {
      const [e, dd] = [volume[(f - q + 1 + FATIAS) % FATIAS]!, volume[(f + q) % FATIAS]!];
      const [ae, ad] = [((w + q - 1) / FATIAS) * Math.PI * 2, ((q - w) / FATIAS) * Math.PI * 2];
      if (e > 0 && dd > 0) cheio = Math.max(cheio, (e * dd * Math.sin(ae + ad)) / (e * Math.sin(ae) + dd * Math.sin(ad)));
    }
    const novo = r + Math.max(0, cheio - r) * quanto;
    volume[f] = Math.max(volume[f]!, r * (1 - w) + volume[f]! * w);
    volume[g] = Math.max(volume[g]!, r * w + volume[g]! * (1 - w));
    c.pos[a] = (x / r) * novo;
    c.pos[a + 2] = (z / r) * novo;
  }
}

/** Amassa o pano pelo relevo da peça. O desenho fino fica para o shader; aqui vai o que muda o contorno. */
export function amassar(m: Molde, c: Casca, onde: (i: number) => readonly [peca: Peca, u: number, v: number, forca: number] | null): void {
  if (m.nivel > 1) return;
  const { ini } = vizinhos(m.d, m.nivel);
  for (let i = 0; i < m.d.pontos; i++) {
    if (ini[i] === ini[i + 1]) continue;
    const q = onde(i);
    if (!q || q[3] <= 0) continue;
    const h = relevo(q[0], q[1], q[2]) * q[3];
    for (let k = i * 3; k < i * 3 + 3; k++) c.pos[k]! += c.nor[k]! * h;
  }
}

/** Depois de amassar, nenhuma prega entra no que está por baixo. */
export function segurar(m: Molde, c: Casca, onde: (i: number) => boolean, chao: Float32Array, min: number): void {
  const fora = ladosDe.get(m)!;
  for (let i = 0; i < m.d.pontos; i++) {
    if (!onde(i)) continue;
    const a = i * 3;
    const folga = (c.pos[a]! - chao[a]!) * fora[a]! + (c.pos[a + 1]! - chao[a + 1]!) * fora[a + 1]! + (c.pos[a + 2]! - chao[a + 2]!) * fora[a + 2]!;
    if (folga < min) for (let k = a; k < a + 3; k++) c.pos[k]! += fora[k]! * (min - folga);
  }
}

export const refazerNormais = (m: Molde, c: Casca): void => {
  c.nor = normaisDe(c.pos, m.d.niveis[m.nivel]!.faces, m.d.pontos);
};

export const ehPerna = (parte: number): boolean => parte === P.pernaE || parte === P.pernaD;
export const ehBraco = (parte: number): boolean => parte === P.bracoE || parte === P.bracoD;
