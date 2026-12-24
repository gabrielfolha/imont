import type { Predio, UsoPredio } from './formato';
import type { P3, Tecelao } from './malha';

/*
 * O que a cidade sabe de cada prédio sem desenhá-lo: a altura e o volume em que o carro bate.
 * Quem desenha é src/real/fachadas.ts, com as construções do cenário.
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
const ALTOS: Partial<Record<UsoPredio, number>> = { galpao: 6.5, esporte: 8, mercado: 6, igreja: 8.5, posto: 5.2, edicula: 2.6, terreno: 2.1 };
const COM_TELHA: readonly UsoPredio[] = ['casa', 'sobrado', 'edicula', 'igreja', 'restaurante'];

/** Altura das paredes acima do chão da frente. */
export function alturaPredio(p: Predio): number {
  return (p.uso === 'galpao' && p.altura ? Math.max(3.8, p.altura - 0.5) : ALTOS[p.uso]) ?? p.andares * PE_DIREITO + (COM_TELHA.includes(p.uso) ? 0 : 0.9);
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

/** As paredes do prédio como obstáculo da física: um prisma do contorno, do chão mais baixo do lote até o topo. Não é desenhado. */
export function tecerColisao(t: Tecelao, p: Predio, chao: (x: number, z: number) => number): void {
  const c = p.contorno;
  const topo = p.yFrente + alturaPredio(p);
  const base = Math.min(p.yFrente, ...c.map(([x, z]) => chao(x, z))) - 0.5;
  for (let i = 0; i < c.length; i++) {
    // terreno murado: só o muro da frente segura o carro
    if (p.uso === 'terreno' && i !== p.frente) continue;
    const [a, b] = [c[i]!, c[(i + 1) % c.length]!];
    const comprimento = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (comprimento < 0.05) continue;
    // para fora de um contorno anti-horário visto de cima: (-dz, dx)
    const fora: P3 = [-(b[1] - a[1]) / comprimento, 0, (b[0] - a[0]) / comprimento];
    const q = [t.ponto('colisao', [a[0], base, a[1]]), t.ponto('colisao', [b[0], base, b[1]]), t.ponto('colisao', [a[0], topo, a[1]]), t.ponto('colisao', [b[0], topo, b[1]])];
    t.tri('colisao', q[0]!, q[1]!, q[2]!, fora);
    t.tri('colisao', q[1]!, q[3]!, q[2]!, fora);
  }
}
