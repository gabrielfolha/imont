import { bordar } from './costuras';
import { ALTO, type Folha, LARGO, PECAS, type Peca, TAMANHO } from './pecas';

export * from './pecas';

/**
 * Mapa de relevo da roupa, da pele e do cabelo, numa textura só: uma faixa por peça, que dá a volta em `u`.
 * As pregas vêm de tecido solto em volta do corpo (ferramentas/corpo/roupas.mjs); costura, pele e fios são desenhados aqui.
 */
interface Relevo {
  pecas: string[];
  colunas: number;
  fileiras: number;
  h: Int8Array;
}
let relevos: Relevo | null = null;

/** Recebe o arquivo já descomprimido. */
export function porPregas(b: Uint8Array): void {
  const t = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  const c = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + t))) as Omit<Relevo, 'h'>;
  const h = Int8Array.from(b.subarray(4 + t));
  const n = c.colunas * c.fileiras;
  for (let i = 0; i < h.length; i++) if (i % n >= c.colunas) h[i]! += h[i - c.colunas]!;
  relevos = { ...c, h };
}

/** Altura da prega, em metros. `u` dá a volta; `v` vai de 0 a 1. */
export function relevo(p: Peca, u: number, v: number): number {
  const k = relevos?.pecas.indexOf(p === 'moletom' ? 'camiseta' : p) ?? -1;
  if (k < 0) return 0;
  const { colunas: N, fileiras: F, h } = relevos!;
  const [x, y] = [(u - Math.floor(u)) * N, Math.min(1, Math.max(0, v)) * (F - 1)];
  const [i, j] = [Math.floor(x), Math.min(F - 2, Math.floor(y))];
  const [a, b] = [x - i, y - j];
  const q = (c: number, l: number) => h[k * N * F + (j + l) * N + ((i + c) % N)]!;
  return ((q(0, 0) * (1 - a) + q(1, 0) * a) * (1 - b) + (q(0, 1) * (1 - a) + q(1, 1) * a) * b) / 10000;
}

/** Aumenta o relevo guardado com uma curva macia, sem degraus. */
function ampliar(p: Peca, h: Float32Array): void {
  // o moletom cai com as pregas da camiseta
  const k = relevos?.pecas.indexOf(p === 'moletom' ? 'camiseta' : p) ?? -1;
  if (k < 0) return;
  const { colunas: N, fileiras: F, h: l } = relevos!;
  const peso = (t: number) => [((1 - t) ** 3) / 6, (3 * t ** 3 - 6 * t * t + 4) / 6, (-3 * t ** 3 + 3 * t * t + 3 * t + 1) / 6, t ** 3 / 6] as const;
  const linha = new Float32Array(LARGO * F);
  for (let x = 0; x < LARGO; x++) {
    const q = (x / LARGO) * N;
    const i = Math.floor(q);
    const w = peso(q - i);
    for (let j = 0; j < F; j++) {
      const b = (k * F + j) * N;
      linha[j * LARGO + x] = (l[b + ((i + N - 1) % N)]! * w[0] + l[b + (i % N)]! * w[1] + l[b + ((i + 1) % N)]! * w[2] + l[b + ((i + 2) % N)]! * w[3]) / 10000;
    }
  }
  const em = (j: number) => Math.min(F - 1, Math.max(0, j)) * LARGO;
  for (let y = 0; y < ALTO; y++) {
    const q = (y / (ALTO - 1)) * (F - 1);
    const j = Math.floor(q);
    const w = peso(q - j);
    const [a, b, c, d] = [em(j - 1), em(j), em(j + 1), em(j + 2)];
    for (let x = 0; x < LARGO; x++) h[y * LARGO + x] = linha[a + x]! * w[0] + linha[b + x]! * w[1] + linha[c + x]! * w[2] + linha[d + x]! * w[3];
  }
}

/** Quanto cabe num canal: inclinação de 1,2 para cada lado. */
export const INCLINA = 1.2;

/** Pinta uma peça na textura: inclinação em volta e ao longo, tom e máscara. */
export function pintar(p: Peca, saida: Uint8Array): void {
  const n = LARGO * ALTO;
  const f: Folha = { h: new Float32Array(n), tom: new Float32Array(n).fill(1), mascara: new Float32Array(n) };
  ampliar(p, f.h);
  // o jeans é grosso: dobra mais raso que o pano solto que foi simulado
  if (p === 'jeans') for (let i = 0; i < n; i++) f.h[i]! *= 0.6;
  // no fundo da prega chega menos luz
  if (p !== 'pele' && p !== 'fios' && p !== 'cachos') for (let i = 0; i < n; i++) f.tom[i] = 1 + Math.max(-0.15, Math.min(0.07, f.h[i]! * 14));
  bordar(p, f);
  const [cu, cv] = [(2 * TAMANHO[p][0]) / LARGO, (2 * TAMANHO[p][1]) / ALTO];
  const base = PECAS.indexOf(p) * n * 4;
  const oito = (x: number) => Math.max(0, Math.min(255, Math.round(x)));
  for (let y = 0, i = 0; y < ALTO; y++) {
    const [cima, baixo] = [y > 0 ? -LARGO : 0, y < ALTO - 1 ? LARGO : 0];
    for (let x = 0; x < LARGO; x++, i++) {
      const [e, d] = [x > 0 ? i - 1 : i + LARGO - 1, x < LARGO - 1 ? i + 1 : i - LARGO + 1];
      const o = base + i * 4;
      saida[o] = oito(127.5 + (((f.h[d]! - f.h[e]!) / cu) * 127.5) / INCLINA);
      saida[o + 1] = oito(127.5 + (((f.h[i + baixo]! - f.h[i + cima]!) / cv) * 127.5) / INCLINA);
      saida[o + 2] = oito(f.tom[i]! * 127.5);
      saida[o + 3] = oito(f.mascara[i]! * 255);
    }
  }
}

let mapa: Uint8Array | null = null;
let feitas = 0;
/** A textura inteira, pintada de uma vez se ainda não estiver pronta. */
export function mapaDePregas(): Uint8Array {
  const m = (mapa ??= new Uint8Array(LARGO * ALTO * PECAS.length * 4));
  while (feitas < PECAS.length) pintar(PECAS[feitas++]!, m);
  return m;
}

/** O mesmo, uma peça por vez, para a abertura do jogo não engasgar. */
export async function pintarAosPoucos(): Promise<void> {
  mapa ??= new Uint8Array(LARGO * ALTO * PECAS.length * 4);
  while (feitas < PECAS.length) {
    pintar(PECAS[feitas++]!, mapa);
    await new Promise((r) => setTimeout(r));
  }
}
