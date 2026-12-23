/**
 * Restaurante Panela Torta e o estacionamento dele, em coordenadas próprias: a rua fica em Z negativo,
 * +X é para onde anda a mão única, e o zero de Y é o piso do lote.
 * Entra-se pelo portão de baixo (+X), dá-se a volta por trás e sai-se pelo de cima.
 */
export const LOTE = { x0: -17, x1: 17, z0: 0, z1: 29.2, parede: 0.15 } as const;

/** Salão do restaurante, de frente para a calçada. */
export const SALAO = { x0: -9.5, x1: 6, z0: 0, z1: 10, altura: 4.4 } as const;
export const PORTA = { x: -2.4, largura: 1.9 } as const;
export const QUADRO = { x: 1.9, largura: 1.1 } as const;

export const PORTOES = {
  entrada: { x0: 8.1, x1: 11.8 },
  saida: { x0: -14.6, x1: -10.9 },
} as const;

/** Faixa em que o cliente larga o carro: do portão de entrada para dentro, ao longo do salão, um pouco inclinada para ele. */
export const FAIXA = { portao: [9.45, 0], fim: [8.06, 12.7], largura: 2.3 } as const;

/** Porta de lado do salão, que dá para a faixa: por ela entra quem largou o carro. */
export const PORTA_DO_PATIO = { z: 9.025, largura: 0.95 } as const;

/** Andar de cima, a céu aberto. A laje começa atrás do salão. */
export const ANDAR = { y: 2.75, laje: 0.3, z0: 10.3, mureta: 0.95 } as const;

/** Rampa reta encostada no muro do fundo, subindo para -X. */
export const RAMPA = { x0: 5.6, x1: -9.6, z0: 25.85, z1: 29.05, curva: 2.4, boca: 4.8 } as const;

export const ESCADA = { x0: -10.8, x1: -9.6, z0: 5.5, z1: 10.3, degraus: 16 } as const;

export const VAGA = { largura: 2.4, comprimento: 4.8 } as const;

/** Pilares do térreo (centro), quadrados, na divisa entre duas vagas. */
export const PILAR = 0.3;
export const PILARES: readonly (readonly [x: number, z: number])[] = [
  [6.85, 10.5], [12.4, 10.8], [12.4, 15.6], [12.4, 20.4], [12.4, 25.2],
  ...[-9.75, -4.8, 0, 4.95].flatMap((x) => [16.4, 20.6, 25.2].map((z) => [x, z] as const)),
  [-14.8, 13.2], [-14.8, 18.85],
];

/** Parede que fecha o depósito, atrás das balizas. */
export const DEPOSITO = { z: 19, x1: -9.9 } as const;

/** Postes de luz do andar de cima. */
export const POSTES_ALTOS: readonly (readonly [x: number, z: number, vira: 1 | -1])[] = [[-11.2, 10.8, 1], [3.6, 25.75, -1], [16.6, 25.4, -1]];
