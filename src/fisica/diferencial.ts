import type { FichaCarro } from '../carros';

/** Parte da força do motor que vai para cada eixo. Um 4x4 futuro só precisa de outra linha aqui. */
export function forcaPorEixo(tracao: FichaCarro['tracao']): { dianteiro: number; traseiro: number } {
  if (tracao === 'integral') return { dianteiro: 0.5, traseiro: 0.5 };
  return tracao === 'dianteira' ? { dianteiro: 1, traseiro: 0 } : { dianteiro: 0, traseiro: 1 };
}

/** Divide o torque do eixo entre as duas rodas, conhecendo o giro de cada uma. */
export type Diferencial = (torque: number, omegaEsquerda: number, omegaDireita: number) => [esquerda: number, direita: number];

/** Aberto: metade para cada lado, sempre. Se uma roda patina, a outra não ganha força. */
export const aberto: Diferencial = (torque) => [torque / 2, torque / 2];
