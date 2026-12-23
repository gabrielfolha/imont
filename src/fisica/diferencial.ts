import type { Tracao } from '../carros/tipos';

/** Parte da força do motor que vai para cada eixo. */
export function forcaPorEixo(tracao: Tracao, divisaoFrente = 0.5): { dianteiro: number; traseiro: number } {
  const dianteiro = tracao === 'dianteira' ? 1 : tracao === 'traseira' ? 0 : divisaoFrente;
  return { dianteiro, traseiro: 1 - dianteiro };
}

/** Divide o torque do eixo entre as duas rodas, conhecendo o giro de cada uma. */
export type Diferencial = (torque: number, omegaEsquerda: number, omegaDireita: number) => [esquerda: number, direita: number];

/** Aberto: metade para cada lado, sempre. Se uma roda patina, a outra não ganha força. */
export const aberto: Diferencial = (torque) => [torque / 2, torque / 2];
