import { type No, type Rua, montarBairro } from './bairro';
import type { Bairro } from './rede';

/** Quatro cruzamentos tortos de propósito, dois com farol, com ruas que continuam para fora: serve de ensaio para o trânsito. */
export const NOS: readonly No[] = [
  { id: 'a', x: 0, z: 0, farol: { verde: 14, pes: 13 } },
  { id: 'b', x: -4, z: 66 },
  { id: 'c', x: 72, z: -6 },
  { id: 'd', x: 78, z: 70, farol: { verde: 12, pes: 13, atraso: 20 } },
  { id: 'a-sul', x: 3, z: -58 }, { id: 'a-oeste', x: -56, z: 4 },
  { id: 'b-norte', x: -8, z: 122 }, { id: 'b-oeste', x: -60, z: 60 },
  { id: 'c-sul', x: 70, z: -62 }, { id: 'c-leste', x: 128, z: -14 },
  { id: 'd-norte', x: 84, z: 126 }, { id: 'd-leste', x: 134, z: 78 },
];

const rua = (de: string, ate: string, resto: Partial<Rua> = {}): Rua => ({ id: `${de}-${ate}`, de, ate, pista: 7.4, calcada: 2.6, ...resto });

export const RUAS: readonly Rua[] = [
  rua('a', 'b'),
  rua('a', 'c', { pista: 8 }),
  // a avenida faz uma curva
  rua('b', 'd', { pista: 8, preferencial: true, meio: [[24, 72], [50, 64]] }),
  rua('c', 'd', { preferencial: true }),
  rua('a-sul', 'a'), rua('a-oeste', 'a'),
  rua('b', 'b-norte'), rua('b-oeste', 'b', { pista: 8, preferencial: true }),
  rua('c-sul', 'c', { preferencial: true }),
  rua('c', 'c-leste', { maoUnica: true, pista: 5.5 }),
  rua('d', 'd-norte', { preferencial: true }), rua('d', 'd-leste', { pista: 8 }),
];

/** A linha de ônibus do ensaio: as ruas que faz e a que metro de cada uma fica o ponto. */
export const LINHA: readonly string[] = ['b-oeste-b:ida', 'b-d:ida', 'd-d-leste:ida'];

export const bairroDeTeste = (): Bairro => ({ ...montarBairro(NOS, RUAS), pontos: new Map([['b-oeste-b:ida', 34], ['b-d:ida', 46]]) });
