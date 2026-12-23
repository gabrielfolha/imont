import { hatch91 } from '../carros';
import { pontas } from '../fisica/forma';
import { GARAGEM, RUA } from './rua';

/** Retângulo no chão, alinhado ao mapa. */
export interface Vaga {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Missao {
  id: 'baliza' | 'garagem' | 'ladeira';
  nome: string;
  instrucao: string;
  inicio: { x: number; z: number; rumo: number };
  vaga: Vaga;
  /** Rumo certo do carro na vaga. */
  rumo: number;
  /** Guia de referência para medir a distância, se houver. */
  guia: 'direita' | null;
  tempoBom: number;
  manobrasBoas: number;
  /** Parada obrigatória antes da vaga (ladeira). */
  parada?: { vaga: Vaga; segundos: number };
}

const CARRO = pontas(hatch91);
export const FOLGA_BALIZA = 1.5;

/** Baliza: começa aqui e tem o comprimento do carro mais a folga. */
export const VAGA_BALIZA: Vaga = {
  x0: -RUA.meiaLargura,
  x1: -RUA.meiaLargura + 2.15,
  z0: 6,
  z1: 6 + hatch91.comprimento + FOLGA_BALIZA,
};

/** Centro do carro estacionado de modo que a ponta de trás ou da frente caia em z. */
export const zComTraseiraEm = (z: number): number => z - CARRO.traseira;
export const zComFrenteEm = (z: number): number => z - CARRO.frente;

export const X_ESTACIONADO = RUA.meiaLargura - 0.2 - (hatch91.bitolaTraseira + hatch91.larguraPneu) / 2;

export const MISSOES: Missao[] = [
  {
    id: 'baliza',
    nome: 'Baliza',
    instrucao: 'Estacione de ré entre os dois carros, à direita.',
    inicio: { x: -1.35, z: 3.2, rumo: 0 },
    vaga: VAGA_BALIZA,
    rumo: 0,
    guia: 'direita',
    tempoBom: 75,
    manobrasBoas: 4,
  },
  {
    id: 'garagem',
    nome: 'Garagem',
    instrucao: 'Entre de ré pelo portão do prédio, à direita. Cuidado com o pilar.',
    inicio: { x: -1.3, z: -21.5, rumo: 0 },
    vaga: { x0: -17.0, x1: -12.35, z0: GARAGEM.z - 1.28, z1: GARAGEM.z + 1.28 },
    rumo: Math.PI / 2,
    guia: null,
    tempoBom: 75,
    manobrasBoas: 3,
  },
  {
    id: 'ladeira',
    nome: 'Ladeira',
    instrucao: 'Pare na faixa amarela por 3 segundos, saia sem voltar e estacione lá em cima, à direita.',
    inicio: { x: -1.3, z: 22, rumo: 0 },
    parada: { vaga: { x0: -2.55, x1: -0.15, z0: 46, z1: 51.2 }, segundos: 3 },
    vaga: { x0: -RUA.meiaLargura, x1: -RUA.meiaLargura + 2.15, z0: 60, z1: 66.4 },
    rumo: 0,
    guia: 'direita',
    tempoBom: 70,
    manobrasBoas: 3,
  },
];
