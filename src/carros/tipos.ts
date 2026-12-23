import type { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';

/**
 * Convenção do projeto inteiro (igual à do Jolt):
 * metros, quilos, segundos, radianos. Y para cima, +Z é a frente do carro,
 * +X é o lado ESQUERDO do carro (lado do motorista no Brasil).
 * Origem do modelo: no chão, no meio do entre-eixos.
 */
export interface FichaCarro {
  id: string;
  /** Nome inventado que aparece no jogo. Nunca marca ou modelo real. */
  nome: string;
  comprimento: number;
  /** Largura da carroceria, sem retrovisores. */
  largura: number;
  altura: number;
  entreEixos: number;
  /** Do eixo dianteiro até a ponta do para-choque dianteiro. */
  balancoDianteiro: number;
  bitolaDianteira: number;
  bitolaTraseira: number;
  raioRoda: number;
  larguraPneu: number;
  vaoLivre: number;
  massa: number;
  alturaCG: number;
  /** Fração do peso no eixo dianteiro, de 0 a 1. */
  pesoDianteiro: number;
  tracao: 'dianteira' | 'traseira' | 'integral';
  /** Diâmetro de giro entre guias, em metros, como nas fichas técnicas. */
  diametroGiro: number;
  /** Voltas do volante de batente a batente. */
  voltasVolante: number;
}

export interface ModeloCarro {
  grupo: Group;
  /** Cada roda gira em X (rolagem) e em Y (esterço), com ordem de Euler 'YXZ'. Pivô no centro da roda. */
  rodas: { de: Group; dd: Group; te: Group; td: Group };
  /** Gira no próprio eixo Z local (+Z entra na coluna): positivo vira para a direita. */
  volante: Group;
  /** Planos do espelho, com UV de 0 a 1, prontos para receber a textura renderizada. */
  retrovisores: { esquerdo: Mesh; direito: Mesh; interno: Mesh };
  luzes: {
    freio: MeshStandardMaterial;
    re: MeshStandardMaterial;
    farol: MeshStandardMaterial;
    setaEsquerda: MeshStandardMaterial;
    setaDireita: MeshStandardMaterial;
  };
  /** Posição dos olhos do motorista, no espaço do modelo. */
  olhoMotorista: Vector3;
  /** Muda só a pintura desta unidade. Sem acabamento, usa o de fábrica do carro. */
  definirCor(cor: string, acabamento?: Acabamento): void;
  /** Troca as quatro rodas por uma do catálogo (src/carros/rodas). O pneu mantém o raio da ficha. */
  definirRoda(id: string): void;
  /** Leva a leitura do momento para o painel do carro. Só existe em carro com painel vivo (não no estacionado). */
  definirPainel?(leitura: LeituraPainel): void;
}

export interface LeituraPainel {
  /** Em km/h, sem sinal. */
  velocidade: number;
  rpm: number;
  /** Como aparece no câmbio: P, R, N, D, 1, 2... */
  marcha: string;
}

export type Acabamento = 'solido' | 'metalico' | 'fosco';

export type FabricaCarro = (ficha: FichaCarro) => ModeloCarro;

/** Um carro da garagem. */
export interface ItemGaragem {
  ficha: FichaCarro;
  criar: FabricaCarro;
}
