/*
 * Contrato da cidade: lugares, ruas, cruzamentos e calçadas em dados simples.
 *
 * Convenção do projeto: metros e radianos, Y para cima. Rumo 0 olha para +Z e positivo vira para +X,
 * que é a ESQUERDA de quem dirige. Mão de direção brasileira: anda-se pela direita, o lado -X de quem olha para +Z.
 * Tudo aqui está em coordenadas da cidade, já com a altura do chão. Nada depende de Three.js nem da física.
 * Os dados prontos ficam em src/cidade/malha.ts (`malhaDaCidade`).
 */

export type Ponto3 = readonly [x: number, y: number, z: number];

/** Uma faixa de rolamento ou de estacionar. */
export interface Faixa {
  /** Único na malha: `<trecho>:<ordem>`. */
  id: string;
  trecho: string;
  uso: 'carro' | 'estacionar';
  largura: number;
  /** Meio da faixa, no sentido em que se anda. Reta entre pontos vizinhos. */
  pontos: readonly Ponto3[];
}

/** Rua entre dois cruzamentos (ou entre um cruzamento e o fim do mapa). */
export interface TrechoRua {
  id: string;
  /** Nome inventado, para placa e GPS. */
  nome: string;
  /** Cruzamento em cada ponta; nulo se a rua acaba ali. */
  de: string | null;
  ate: string | null;
  /** Eixo da pista, de `de` para `ate`, só até a beira dos cruzamentos. */
  eixo: readonly Ponto3[];
  /** Do eixo até a face da guia. */
  meiaLargura: number;
  /** km/h. */
  limite: number;
  faixas: readonly Faixa[];
}

/** Caminho por dentro do cruzamento, do fim de uma faixa ao começo de outra. */
export interface Ligacao {
  id: string;
  /** Ids de faixa. */
  de: string;
  para: string;
  manobra: 'reto' | 'direita' | 'esquerda';
  pontos: readonly Ponto3[];
  /** Ligações do mesmo cruzamento que cruzam ou encostam nesta: não podem ser usadas ao mesmo tempo. */
  conflitos: readonly string[];
}

/** Uma rua chegando no cruzamento. */
export interface Chegada {
  trecho: string;
  /** Em qual ponta do trecho fica este cruzamento. */
  ponta: 'de' | 'ate';
  /** Direção de quem chega. */
  rumo: number;
  /** Linha de retenção, da guia ao eixo da pista: o para-choque para antes dela. */
  retencao: readonly [Ponto3, Ponto3];
  /** Ids das faixas que entram no cruzamento por aqui. */
  faixas: readonly string[];
  /** Quem tem de ceder a vez quando não há semáforo. */
  preferencial: boolean;
  /** Onde fica o poste do semáforo ou da placa, na calçada. */
  poste: Ponto3;
  /** Faixa de pedestre atravessando esta chegada, se houver. */
  travessia: string | null;
}

export interface Cruzamento {
  id: string;
  centro: Ponto3;
  /** Contorno da área onde as ruas se misturam, em sentido horário visto de cima. */
  contorno: readonly Ponto3[];
  controle: 'semaforo' | 'pare' | 'livre';
  /** Quais chegadas abrem juntas no semáforo: índices de `chegadas`, uma lista por fase. */
  fases: readonly (readonly number[])[];
  chegadas: readonly Chegada[];
  ligacoes: readonly Ligacao[];
}

/** Faixa de pedestre pintada, de calçada a calçada. */
export interface Travessia {
  id: string;
  /** Meio da faixa, começando e terminando em cima da calçada. */
  pontos: readonly [Ponto3, Ponto3];
  largura: number;
  /** Faixas de rolamento que ela corta (ids), com a distância do começo da faixa até a travessia. */
  corta: readonly { faixa: string; metros: number }[];
  /** Cruzamento a que pertence; nulo no meio da quadra. */
  cruzamento: string | null;
}

/** Caminho a pé: a parte livre da calçada, sem poste, árvore nem lixeira no meio. */
export interface Passeio {
  id: string;
  pontos: readonly Ponto3[];
  /** Largura livre para andar, com o caminho no meio. */
  largura: number;
  /** Onde começa e acaba: outros passeios ou travessias que se encontram na ponta. */
  ligaInicio: readonly string[];
  ligaFim: readonly string[];
  /** Trechos em que entra e sai carro (guia rebaixada), em metros desde o começo. */
  garagens: readonly { de: number; ate: number }[];
}

export interface MalhaDeRuas {
  trechos: readonly TrechoRua[];
  cruzamentos: readonly Cruzamento[];
  travessias: readonly Travessia[];
  passeios: readonly Passeio[];
}

export type IdLugar = 'rua' | 'garagem' | 'restaurante' | 'mercado' | 'posto' | 'borracharia' | 'casa';

/** Boca por onde o carro sai do lugar para a rua, nas coordenadas do próprio lugar. */
export interface Entrada {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Para onde olha quem está saindo do lugar. */
  rumo: number;
  largura: number;
}

export type TipoPonto = 'porta' | 'embarque' | 'chaves' | 'escada' | 'espera' | 'bomba' | 'calibrador' | 'elevador' | 'caixa' | 'doca';

/** Ponto com nome dentro de um lugar: onde alguém espera, por onde entra, onde se para o carro para um serviço. */
export interface PontoDoLugar {
  id: string;
  tipo: TipoPonto;
  x: number;
  y: number;
  z: number;
  /** Para onde olha quem está ali. */
  rumo: number;
}

/** Um lugar encaixado na cidade: gira em volta da origem dele e depois anda. */
export interface LugarNaCidade {
  lugar: IdLugar;
  x: number;
  y: number;
  z: number;
  /** Múltiplo de 90 graus. */
  rumo: number;
  /** Entradas e pontos já em coordenadas da cidade. */
  entradas: readonly Entrada[];
  pontos: readonly PontoDoLugar[];
}

export interface Cidade {
  /** Lados do mapa: tudo fica dentro deste retângulo. */
  limites: { x0: number; x1: number; z0: number; z1: number };
  lugares: readonly LugarNaCidade[];
  malha: MalhaDeRuas;
}
