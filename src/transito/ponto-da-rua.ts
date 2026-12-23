import type { PecaVia } from '../real/formato';

/** O ponto de ônibus de uma peça de rua, em metros do trecho, sempre na guia da direita de quem segue as estações. */
export interface PontoDaRua {
  /** Onde para a frente do ônibus. */
  s: number;
  /** Guia livre para ele encostar e sair: aqui ninguém estaciona nem há árvore ou poste. */
  de: number;
  ate: number;
}

/** Metros de guia antes e depois da frente do ônibus. */
const [ATRAS, ADIANTE] = [20, 5];
/** Um trecho de rua a cada tantos tem ponto. */
const CADA = 3;

/**
 * Onde fica o ponto desta peça, se ela tem um. Só depende da peça, então quem desenha a rua, quem estaciona os carros
 * e o ônibus chegam ao mesmo lugar sem combinar.
 */
export function pontoDaRua(via: PecaVia): PontoDaRua | null {
  if ((via.tipo !== 'coletora' && via.tipo !== 'avenida') || via.calcada[1] < 2.3 || (Math.imul(via.trecho + 3, 2654435761) >>> 16) % CADA !== 0) return null;
  const [s0, s1] = [via.estacoes[0]!.s, via.estacoes.at(-1)!.s];
  // longe das faixas de pedestre e das garagens
  const presos: [number, number][] = [
    [-Infinity, s0 + (via.pontas[0].cruzamento ? 7 : 0.5)], [s1 - (via.pontas[1].cruzamento ? 7 : 0.5), Infinity],
    ...via.rebaixos.filter((r) => r.lado < 0).map((r): [number, number] => [r.s - r.largura / 2 - 0.6, r.s + r.largura / 2 + 0.6]),
    ...via.defeitos.filter((d) => d.tipo === 'lombada' || d.tipo === 'valeta').map((d): [number, number] => [d.s - 3, d.s + 3]),
  ];
  presos.sort((a, b) => a[0] - b[0]);
  let [fim, melhor, tamanho] = [-Infinity, 0, 0];
  for (const [a, b] of presos) {
    if (a - fim > tamanho) [melhor, tamanho] = [fim, a - fim];
    fim = Math.max(fim, b);
  }
  if (tamanho < ATRAS + ADIANTE) return null;
  const de = melhor + (tamanho - ATRAS - ADIANTE) / 2;
  return { s: de + ATRAS, de, ate: de + ATRAS + ADIANTE };
}
