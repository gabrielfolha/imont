import type { Predio, UsoPredio } from './formato';
import type { P3, Tecelao } from './malha';

/*
 * Volume provisório de cada prédio: paredes, laje ou telhado. É o lugar em que o gerador de fachadas entra:
 * ele recebe o mesmo `Predio` (contorno anti-horário, aresta da frente, altura do chão na frente, uso, andares e semente)
 * mais a altura do terreno, e devolve as malhas no lugar de `tecerPredio`.
 */

/** Sorteio com semente, igual ao do resto do jogo. */
export function sorteio(semente: number): () => number {
  let s = semente >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PE_DIREITO = 3;
const ALTOS: Partial<Record<UsoPredio, number>> = { galpao: 6.5, esporte: 8, mercado: 6, igreja: 8.5, posto: 5.2, edicula: 2.6 };
const COM_TELHA: readonly UsoPredio[] = ['casa', 'sobrado', 'edicula', 'igreja', 'restaurante'];

const TINTAS: P3[] = [
  [0.86, 0.82, 0.72], [0.9, 0.88, 0.82], [0.78, 0.66, 0.5], [0.82, 0.74, 0.6], [0.7, 0.76, 0.72], [0.86, 0.7, 0.56],
  [0.74, 0.78, 0.84], [0.9, 0.84, 0.62], [0.68, 0.7, 0.66], [0.8, 0.6, 0.5], [0.92, 0.9, 0.88], [0.62, 0.68, 0.74],
];
const CINZAS: P3[] = [[0.8, 0.8, 0.78], [0.7, 0.71, 0.72], [0.86, 0.85, 0.82], [0.62, 0.64, 0.66], [0.76, 0.74, 0.7]];
const TELHAS: P3[] = [[0.62, 0.3, 0.2], [0.55, 0.27, 0.19], [0.68, 0.36, 0.24], [0.42, 0.4, 0.4]];
const LAJE: P3 = [0.55, 0.55, 0.54];

/** Altura das paredes acima do chão da frente. */
export function alturaPredio(p: Predio): number {
  return ALTOS[p.uso] ?? p.andares * PE_DIREITO + (COM_TELHA.includes(p.uso) ? 0 : 0.9);
}

/** Corta um polígono simples em triângulos (orelhas). Devolve índices dos vértices. */
export function triangular(pts: readonly (readonly [number, number])[]): number[] {
  const n = pts.length;
  const area = pts.reduce((s, p, i) => s + p[0] * pts[(i + 1) % n]![1] - pts[(i + 1) % n]![0] * p[1], 0);
  const lista = pts.map((_, i) => i);
  if (area > 0) lista.reverse();
  const saida: number[] = [];
  // com a ordem acertada, toda quina saliente vira para o mesmo lado
  const vira = (a: number, b: number, c: number) => (pts[b]![0] - pts[a]![0]) * (pts[c]![1] - pts[a]![1]) - (pts[b]![1] - pts[a]![1]) * (pts[c]![0] - pts[a]![0]);
  let guarda = n * n;
  while (lista.length > 3 && guarda-- > 0) {
    let cortou = false;
    for (let i = 0; i < lista.length; i++) {
      const [a, b, c] = [lista[(i + lista.length - 1) % lista.length]!, lista[i]!, lista[(i + 1) % lista.length]!];
      if (vira(a, b, c) >= 0) continue;
      const dentro = lista.some((q) => q !== a && q !== b && q !== c && vira(a, b, q) < 0 && vira(b, c, q) < 0 && vira(c, a, q) < 0);
      if (dentro) continue;
      saida.push(a, b, c);
      lista.splice(i, 1);
      cortou = true;
      break;
    }
    if (!cortou) break;
  }
  if (lista.length >= 3) for (let i = 1; i + 1 < lista.length; i++) saida.push(lista[0]!, lista[i]!, lista[i + 1]!);
  return saida;
}

/** Volume simples do prédio. `chao` dá a altura do terreno: a parede desce até abaixo do ponto mais baixo do lote. */
export function tecerPredio(t: Tecelao, p: Predio, chao: (x: number, z: number) => number): void {
  const c = p.contorno;
  const n = c.length;
  const r = sorteio(p.semente);
  const comTelha = COM_TELHA.includes(p.uso);
  const alto = alturaPredio(p);
  const piso = p.yFrente;
  const topo = piso + alto;
  const base = Math.min(piso, ...c.map(([x, z]) => chao(x, z))) - 0.5;
  const tinta = (comTelha || p.uso === 'comercio' || p.uso === 'loja' ? TINTAS : p.uso === 'predio' ? [...CINZAS, ...TINTAS.slice(0, 5)] : CINZAS)[Math.floor(r() * 100) % (comTelha ? TINTAS.length : 5)]!;
  const semJanela = p.uso === 'galpao' || p.uso === 'esporte' || p.uso === 'edicula' || p.uso === 'posto';
  const mx = c.reduce((s, q) => s + q[0], 0) / n;
  const mz = c.reduce((s, q) => s + q[1], 0) / n;

  for (let i = 0; i < n; i++) {
    const [a, b] = [c[i]!, c[(i + 1) % n]!];
    const comprimento = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (comprimento < 0.05) continue;
    // para fora de um contorno anti-horário visto de cima: (-dz, dx)
    const fora: P3 = [-(b[1] - a[1]) / comprimento, 0, (b[0] - a[0]) / comprimento];
    // janelas: um módulo de 3 m por andar; alicerce e parede cega usam um canto liso da textura
    const modulos = Math.max(1, Math.round(comprimento / 3));
    const liso: [number, number] = [0.04, 0.04];
    const uv = (u: number, v: number): [number, number] => (semJanela ? liso : [u, v]);
    const andares = alto / PE_DIREITO;
    const q = [
      t.ponto('parede', [a[0], piso, a[1]], uv(0, 0), tinta), t.ponto('parede', [b[0], piso, b[1]], uv(modulos, 0), tinta),
      t.ponto('parede', [a[0], topo, a[1]], uv(0, comTelha ? p.andares : andares), tinta), t.ponto('parede', [b[0], topo, b[1]], uv(modulos, comTelha ? p.andares : andares), tinta),
    ];
    t.tri('parede', q[0]!, q[1]!, q[2]!, fora);
    t.tri('parede', q[1]!, q[3]!, q[2]!, fora);
    const escura: P3 = [tinta[0] * 0.7, tinta[1] * 0.7, tinta[2] * 0.7];
    const f = [
      t.ponto('parede', [a[0], base, a[1]], liso, escura), t.ponto('parede', [b[0], base, b[1]], liso, escura),
      t.ponto('parede', [a[0], piso, a[1]], liso, escura), t.ponto('parede', [b[0], piso, b[1]], liso, escura),
    ];
    t.tri('parede', f[0]!, f[1]!, f[2]!, fora);
    t.tri('parede', f[1]!, f[3]!, f[2]!, fora);
  }

  if (comTelha) {
    const telha = TELHAS[Math.floor(r() * TELHAS.length)]!;
    const subida = Math.min(2.2, 0.9 + Math.sqrt(Math.abs(areaDe(c))) * 0.07);
    let cumeeira: [P3, P3];
    if (n === 4) {
      // quatro águas com cumeeira no sentido do lado comprido
      const meio = (i: number): [number, number] => [(c[i]![0] + c[(i + 1) % 4]![0]) / 2, (c[i]![1] + c[(i + 1) % 4]![1]) / 2];
      const lado = (i: number) => Math.hypot(c[(i + 1) % 4]![0] - c[i]![0], c[(i + 1) % 4]![1] - c[i]![1]);
      const [m0, m1] = lado(0) < lado(1) ? [meio(0), meio(2)] : [meio(1), meio(3)];
      const ponto = (f: number): P3 => [m0[0] + (m1[0] - m0[0]) * f, topo + subida, m0[1] + (m1[1] - m0[1]) * f];
      cumeeira = [ponto(0.3), ponto(0.7)];
    } else cumeeira = [[mx, topo + subida, mz], [mx, topo + subida, mz]];
    for (let i = 0; i < n; i++) {
      const [a, b] = [c[i]!, c[(i + 1) % n]!];
      const perto = (q: readonly [number, number]) => (Math.hypot(q[0] - cumeeira[0][0], q[1] - cumeeira[0][2]) <= Math.hypot(q[0] - cumeeira[1][0], q[1] - cumeeira[1][2]) ? cumeeira[0] : cumeeira[1]);
      const [ca, cb] = [perto(a), perto(b)];
      const ids = [t.ponto('telhado', [a[0], topo, a[1]], undefined, telha), t.ponto('telhado', [b[0], topo, b[1]], undefined, telha), t.ponto('telhado', ca, undefined, telha), t.ponto('telhado', cb, undefined, telha)];
      t.tri('telhado', ids[0]!, ids[1]!, ids[2]!);
      if (ca !== cb) t.tri('telhado', ids[1]!, ids[3]!, ids[2]!);
    }
  } else {
    // laje um pouco abaixo do topo: a parede vira platibanda
    const y = topo - (ALTOS[p.uso] ? 0.25 : 0.7);
    const ids = c.map(([x, z]) => t.ponto('laje', [x, y, z], undefined, LAJE));
    const tri = triangular(c);
    for (let k = 0; k < tri.length; k += 3) t.tri('laje', ids[tri[k]!]!, ids[tri[k + 1]!]!, ids[tri[k + 2]!]!);
  }
}

const areaDe = (c: readonly (readonly [number, number])[]): number => c.reduce((s, p, i) => s + p[0] * c[(i + 1) % c.length]![1] - c[(i + 1) % c.length]![0] * p[1], 0) / 2;
