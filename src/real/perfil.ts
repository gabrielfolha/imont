import type { Estacao, TipoVia } from './formato';
import type { NomeMalha } from './malha';

/*
 * Corte transversal de meia rua, do eixo para fora. As mesmas nove linhas valem para a peça de rua e para a esquina:
 * 0 eixo · 1 beira do asfalto · 2 pé da guia · 3 e 4 face da guia · 5 fundo da guia · 6 meio da calçada · 7 fora · 8 pé da saia.
 * Sem calçada (estrada, via de serviço) as linhas 3 a 7 viram um acostamento baixo, com a mesma contagem.
 */
export const LINHAS = 9;
export const SARJETA = 0.4;
/** Comprimento da rampa de cada lado da guia rebaixada. */
export const RAMPA_REBAIXO = 0.6;
export const ALTURA_CALCADA = 0.165;
const ACOSTAMENTO = 0.6;

const mix = (a: number, b: number, t: number) => a + (b - a) * t;

/** Quanto o meio da pista fica acima do pé da guia. */
export const coroa = (g: number): number => Math.min(0.065, g * 0.0145);

/** Do eixo até a borda de fora do que a via ocupa. */
export const raioVia = (g: number, calcada: number): number => g + (calcada > 0 ? calcada : ACOSTAMENTO);
/** Altura da borda de fora em relação ao eixo sem a coroa. */
export const alturaBorda = (calcada: number): number => (calcada > 0 ? ALTURA_CALCADA : -0.03);

/** Distância ao eixo de cada linha. */
export function foraDe(g: number, calcada: number): number[] {
  if (calcada <= 0) return [0, g - SARJETA, g, g + 0.1, g + 0.2, g + 0.3, g + 0.45, g + ACOSTAMENTO, g + ACOSTAMENTO];
  return [0, g - SARJETA, g, g + 0.012, g + 0.024, g + 0.14, g + Math.min(1.5, 0.14 + (calcada - 0.14) * 0.55), g + calcada, g + calcada];
}

/** Altura de cada linha acima do eixo sem a coroa. `rebaixo` vai de 0 (guia normal) a 1 (entrada de carro). */
export function altoDe(g: number, calcada: number, rebaixo: number): number[] {
  if (calcada <= 0) return [coroa(g), 0.012, 0, -0.005, -0.01, -0.015, -0.022, -0.03, -0.9];
  return [coroa(g), 0.018, 0, mix(0.118, 0.018, rebaixo), mix(0.13, 0.026, rebaixo), mix(0.132, 0.036, rebaixo), mix(0.147, 0.155, rebaixo), ALTURA_CALCADA, -1.3];
}

/** Um ponto do eixo com a direção para a esquerda de quem segue as estações. */
export interface Quadro {
  x: number;
  y: number;
  z: number;
  nx: number;
  nz: number;
}

export const quadroDe = (e: Estacao): Quadro => ({ x: e.x, y: e.y, z: e.z, nx: Math.cos(e.rumo), nz: -Math.sin(e.rumo) });

/** Ponto a `fora` metros do eixo (positivo para a esquerda) e `alto` acima dele. */
export const noQuadro = (q: Quadro, fora: number, alto: number): [number, number, number] => [q.x + q.nx * fora, q.y + alto, q.z + q.nz * fora];

/**
 * De que é feita a calçada: ondas de pedra portuguesa só nas avenidas e coletoras do centro; nos bairros, lajota,
 * cimento ou cimento com uma faixa de grama junto à guia. A rua inteira usa o mesmo, sorteado pelo nome dela.
 * Devolve o material da faixa junto à guia e o do resto.
 */
export function calcadaDe(tipo: TipoVia, nome: string, x: number, z: number): [junto: NomeMalha, resto: NomeMalha] {
  if ((tipo === 'avenida' || tipo === 'coletora') && Math.hypot(x, z) < 650) return ['calcadaOndas', 'calcadaOndas'];
  let h = 7;
  for (let i = 0; i < nome.length; i++) h = (Math.imul(h, 31) + nome.charCodeAt(i)) >>> 0;
  if (h % 3 === 0) return ['calcadaLajota', 'calcadaLajota'];
  return h % 3 === 1 || tipo !== 'rua' ? ['calcada', 'calcada'] : ['canteiro', 'calcada'];
}
