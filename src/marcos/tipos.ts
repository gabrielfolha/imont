import type { PinturaDePredio } from '../cenario/construcao/bairro/cor-de-predio';
import type { Ponto } from '../cenario/construcao/paredes';
import type { TelhadoVisto } from '../cenario/construcao/telhados';
import type { Feitio, NomeCoisa } from '../mapa/coisas';
import type { TipoComercio } from './nomes';

export type { Ponto, TipoComercio };

/** Uma loja embaixo de um prédio, com o que se lê na testeira dela. */
export interface LojaDoTerreo {
  tipo: TipoComercio;
  nome: string;
}

/** Onde e como erguer um comércio. Tudo nas coordenadas do mapa: x e z em metros, y para cima. */
export interface Lugar {
  tipo: TipoComercio;
  /** Contorno do prédio, em qualquer sentido. No posto é a área toda: cobertura e loja. */
  contorno: readonly Ponto[];
  /** Linha da frente, da esquerda para a direita de quem olha da rua. */
  frente: readonly [Ponto, Ponto];
  /** Altura do chão a `a` metros do começo da frente e a `d` metros dela para a rua (negativo entra no lote). */
  chao(a: number, d?: number): number;
  andares: number;
  semente: number;
  /** Metros livres entre a frente e a calçada: com 5 ou mais cabem vagas. */
  recuo?: number;
  /** Largura da calçada pública logo depois do recuo: ali cabem mesa, cavalete e mercadoria encostados na parede. */
  calcada?: number;
  /** Metros de um ponto até a calçada mais perto, medido como em `chao`: diz que lado do prédio dá para outra rua. */
  borda?(a: number, d?: number): number;
  /** Lados do contorno (o `k` vai do ponto k ao seguinte) que são parede de divisa: nada passa deles e não têm janela. */
  divisas?: readonly number[];
  /** O telhado como o satélite o vê, quando se sabe. */
  telhado?: TelhadoVisto;
  /** As cores e o jeito da fachada de um prédio alto. Sem isto são sorteados. */
  pintura?: PinturaDePredio;
  /** O que vai no letreiro. Sem isto, um nome inventado do tipo. */
  nome?: string;
  /** Quantos andares tem o lote vizinho que cobre um ponto, medido como em `chao`: 0 é terreno vazio e -1 é não haver nenhum. */
  vizinho?(a: number, d?: number): number;
  /** Lojas do térreo, da esquerda para a direita, quando se sabe quais são. */
  terreo?: readonly LojaDoTerreo[];
  /** No centro da cidade: loja embaixo e construção colada na calçada. */
  centro?: boolean;
}

/** Lugar em que o carro para e alguma coisa acontece. */
export interface Parada {
  tipo: 'abastecer' | 'calibrar';
  x: number;
  y: number;
  z: number;
  /** Para onde o carro aponta, em radianos: 0 é +Z e cresce para +X, como no resto do jogo. */
  rumo: number;
}

export interface VagaFrente {
  x: number;
  y: number;
  z: number;
  rumo: number;
  largura: number;
  comprimento: number;
  reservada: boolean;
}

/** Caixa sólida girada em pé, para a física. */
export interface Solido {
  x: number;
  y: number;
  z: number;
  rumo: number;
  /** Metade da largura, da altura e do comprimento. */
  meia: readonly [number, number, number];
}

/** Parede em pé para a física: um contorno no mapa, do pé ao topo. */
export interface Corpo {
  contorno: Ponto[];
  base: number;
  topo: number;
}

/** Coisa que a loja só apoia na calçada, no mapa: (dx, dz) é para onde vai o comprido dela. Quem desenha e dá corpo é a rua. */
export interface CoisaLeve extends Feitio {
  nome: NomeCoisa;
  x: number;
  y: number;
  z: number;
  dx: number;
  dz: number;
}

/** O que o jogo precisa saber de um comércio pronto. */
export interface Erguido {
  nome: string;
  tipo: TipoComercio;
  /** Falso quando se anda por dentro do contorno (posto, estacionamento). */
  fechado: boolean;
  /** As paredes do prédio onde se vê cada uma: porta e vitrine recuadas são recuadas aqui também. Vazio em lote aberto. */
  corpo: Corpo[];
  paradas: Parada[];
  vagas: VagaFrente[];
  /** Tudo que se desenha na altura do carro fora das paredes: mureta, pilar, bomba. */
  solidos: Solido[];
  /** O que um carro leva embora: mesa, cadeira, cavalete, bandeira, corrente. Não está no desenho nem nos sólidos daqui. */
  leves: CoisaLeve[];
  /** Porta principal, na calçada: ponto de entrega e de encontro. */
  porta: { x: number; y: number; z: number };
}
