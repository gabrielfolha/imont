import type { FichaCarro } from '../carros';
import { GARAGEM, RUA } from './rua';

/** Retângulo no chão, alinhado ao mapa. */
export interface Vaga {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

export interface Missao {
  id: string;
  nome: string;
  /** O objetivo em uma frase, para o menu e a apresentação. */
  instrucao: string;
  /** Como se entra: de lado, em S, ou de ré em ângulo reto. Livre: tanto faz, quem decide é o juiz da partida. */
  entrada: 'paralela' | 'reta' | 'livre';
  /** Por onde se guia o motorista: "passe do ..." */
  referencia: string;
  /** `y` diz o andar, onde há mais de um. */
  inicio: { x: number; z: number; rumo: number; y?: number };
  /** O lugar marcado. Numa missão livre, a área inteira que serve. */
  vaga: Vaga;
  /** Altura do chão da vaga, onde há mais de um andar. */
  andar?: number;
  /** Rumo certo do carro na vaga. */
  rumo: number;
  /** Guia de referência para medir a distância, se houver. */
  guia: 'direita' | null;
  tempoBom: number;
  manobrasBoas: number;
  /** Parada obrigatória antes da vaga (ladeira). */
  parada?: { vaga: Vaga; segundos: number };
}

/** Folga da baliza além do comprimento do carro. */
export const FOLGA_BALIZA = 1.5;
/** Vaga na rua: largura do carro mais isto, contando o que sobra até a guia. */
const FOLGA_LADO = 0.55;

/** As missões na medida do carro: a vaga cresce com ele, a dificuldade não muda. */
export function criarMissoes(f: FichaCarro): Missao[] {
  const naRua = (z0: number, folga: number): Vaga => ({ x0: -RUA.meiaLargura, x1: -RUA.meiaLargura + f.largura + FOLGA_LADO, z0, z1: z0 + f.comprimento + folga });
  return [
    {
      id: 'baliza',
      nome: 'Baliza',
      instrucao: 'Estacione entre os carros parados, à direita.',
      entrada: 'paralela',
      referencia: 'carro branco',
      inicio: { x: -1.35, z: 3.2, rumo: 0 },
      vaga: naRua(6, FOLGA_BALIZA),
      rumo: 0,
      guia: 'direita',
      tempoBom: 75,
      manobrasBoas: 4,
    },
    {
      id: 'garagem',
      nome: 'Entrar na garagem',
      instrucao: 'Guarde o carro na garagem do prédio, à direita.',
      entrada: 'reta',
      referencia: 'portão',
      inicio: { x: -1.3, z: -21.5, rumo: 0 },
      vaga: { x0: -12.35 - Math.max(4.65, f.comprimento + 0.6), x1: -12.35, z0: GARAGEM.z - 1.28, z1: GARAGEM.z + 1.28 },
      rumo: Math.PI / 2,
      guia: null,
      tempoBom: 75,
      manobrasBoas: 3,
    },
    {
      id: 'ladeira',
      nome: 'Ladeira',
      instrucao: 'Pare 3 segundos na faixa amarela e estacione lá em cima, à direita.',
      entrada: 'paralela',
      referencia: 'vaga',
      inicio: { x: -1.3, z: 22, rumo: 0 },
      parada: { vaga: { x0: -2.55, x1: -0.15, z0: 46, z1: 46 + f.comprimento + 1.39 }, segundos: 3 },
      vaga: naRua(60, 2.59),
      rumo: 0,
      guia: 'direita',
      tempoBom: 80,
      manobrasBoas: 3,
    },
  ];
}
