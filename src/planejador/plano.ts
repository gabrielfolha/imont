import type { Pose } from '../mapa/vaga';

/** Trecho de volante parado: anda `metros` (negativo é de ré) com `curva` = 1/raio (positivo vira para a esquerda). */
export interface Trecho {
  curva: number;
  metros: number;
}

/** Solução de uma missão para um carro. As poses são do meio do eixo traseiro. */
export interface Plano {
  trechos: Trecho[];
  /** Menor distância até qualquer coisa ao longo do caminho, em metros. */
  folga: number;
}

/** Anda um trecho a partir de uma pose, em arco exato. */
export function andar(p: Pose, curva: number, metros: number): Pose {
  if (Math.abs(curva) < 1e-9) return { x: p.x + Math.sin(p.rumo) * metros, z: p.z + Math.cos(p.rumo) * metros, rumo: p.rumo };
  const rumo = p.rumo + curva * metros;
  return { x: p.x + (Math.cos(p.rumo) - Math.cos(rumo)) / curva, z: p.z + (Math.sin(rumo) - Math.sin(p.rumo)) / curva, rumo };
}

/** Do meio do entre-eixos (origem do carro no jogo) para o meio do eixo traseiro, e de volta com sinal trocado. */
export const recuar = (p: Pose, metros: number): Pose => andar(p, 0, -metros);

export interface PontoCaminho extends Pose {
  /** Trecho a que o ponto pertence e metros já andados nele. */
  trecho: number;
  andado: number;
}

/** Pontos do caminho a cada `passo` metros, com o começo e o fim de cada trecho. */
export function percorrer(inicio: Pose, trechos: readonly Trecho[], passo: number): PontoCaminho[] {
  const saida: PontoCaminho[] = [{ ...inicio, trecho: 0, andado: 0 }];
  let p = inicio;
  trechos.forEach((t, i) => {
    const n = Math.max(1, Math.ceil(Math.abs(t.metros) / passo));
    for (let k = 1; k <= n; k++) saida.push({ ...andar(p, t.curva, (t.metros * k) / n), trecho: i, andado: (Math.abs(t.metros) * k) / n });
    p = andar(p, t.curva, t.metros);
  });
  return saida;
}

/** Junta trechos vizinhos iguais e tira os que não andam nada. */
export function juntarTrechos(trechos: readonly Trecho[]): Trecho[] {
  const saida: Trecho[] = [];
  for (const t of trechos) {
    const u = saida.at(-1);
    if (Math.abs(t.metros) < 1e-4) continue;
    if (u && Math.abs(u.curva - t.curva) < 1e-6 && Math.sign(u.metros) === Math.sign(t.metros)) u.metros += t.metros;
    else saida.push({ ...t });
  }
  return saida;
}

/** O mesmo caminho feito de trás para a frente. */
export const inverter = (trechos: readonly Trecho[]): Trecho[] => [...trechos].reverse().map((t) => ({ curva: t.curva, metros: -t.metros }));

/** Quantas vezes o carro muda de sentido, como a partida conta. */
export function contarManobras(trechos: readonly Trecho[]): number {
  let n = 0;
  for (let i = 1; i < trechos.length; i++) if (Math.sign(trechos[i]!.metros) !== Math.sign(trechos[i - 1]!.metros)) n++;
  return n;
}

export const comprimento = (trechos: readonly Trecho[]): number => trechos.reduce((s, t) => s + Math.abs(t.metros), 0);
