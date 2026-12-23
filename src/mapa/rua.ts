/**
 * Medidas da rua, em metros. É a única fonte: a física e o desenho leem daqui,
 * então o que se vê é exatamente o que as rodas sentem.
 * A rua corre no eixo Z. Quem anda para +Z tem a mão direita em -X.
 */
export const RUA = {
  /** Do eixo da rua até a face da guia. */
  meiaLargura: 4.5,
  sarjeta: 0.4,
  larguraGuia: 0.14,
  alturaGuia: 0.13,
  /** Do eixo da rua até a linha dos muros. */
  linhaMuro: 7.5,
  /** Até onde vai o piso por trás dos muros (chão da garagem). */
  fundo: 18,
  zInicio: -48,
  zFim: 104,
  ladeira: { inicio: 34, fim: 74, inclinacao: 0.2, curva: 7 },
} as const;

/** Trechos em que a guia é rebaixada para entrada de carro. */
export interface GuiaRebaixada {
  lado: 'esquerdo' | 'direito';
  z: number;
  largura: number;
}

export const GARAGEM = {
  z: -14,
  /** Vão livre do portão. */
  abertura: 3.4,
  altura: 2.55,
} as const;

export const GUIAS_REBAIXADAS: GuiaRebaixada[] = [
  { lado: 'direito', z: GARAGEM.z, largura: 4.2 },
  { lado: 'esquerdo', z: -27, largura: 3.2 },
  { lado: 'esquerdo', z: 21, largura: 3.2 },
];

/** Inclinação longitudinal da rua (subida por metro) na posição z. */
export function inclinacaoRua(z: number): number {
  const { inicio, fim, inclinacao, curva } = RUA.ladeira;
  const sobe = Math.min(1, Math.max(0, (z - inicio) / curva));
  const desce = Math.min(1, Math.max(0, (fim - z) / curva));
  return inclinacao * Math.min(sobe, desce);
}

/** Altura da rua em z, integral exata da inclinação. */
export function alturaRua(z: number): number {
  const { inicio, fim, inclinacao, curva } = RUA.ladeira;
  if (z <= inicio) return 0;
  const rampa = (d: number) => (inclinacao * d * d) / (2 * curva);
  if (z <= inicio + curva) return rampa(z - inicio);
  const meio = rampa(curva) + inclinacao * (Math.min(z, fim - curva) - inicio - curva);
  if (z <= fim - curva) return meio;
  return meio + rampa(curva) - rampa(Math.max(0, fim - z));
}
