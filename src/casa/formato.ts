import type { Camada } from '../cenario/camadas';

/**
 * Uma casa em que se entra, descrita só por dados: é daqui que saem as paredes, as portas, os corpos da física e o desenho.
 *
 * Medidas em metros. A planta é vista como quem olha da rua: `x` cresce da esquerda para a direita, `z` da calçada para o fundo
 * do lote e `y` para cima, com o piso do térreo em 0. As paredes são retas e andam em `x` ou em `z`.
 */
export interface Planta {
  /** O lote inteiro: largura na calçada e profundidade. */
  lote: { frente: number; fundo: number };
  /** Onde a casa fica dentro do lote: o que está abaixo vem nas coordenadas dela. Portão, muros e quintal são do lote. */
  casa: { x: number; z: number };
  /** Os acabamentos, pelo nome com que o resto da planta os chama. */
  tintas: Record<string, Tinta>;
  /** Acabamento da parede que dá para fora. */
  fora: string;
  andares: readonly Andar[];
  escadas: readonly Escada[];
  /** O que não é parede: moldura da fachada, vigas, platibanda, pilares. */
  blocos: readonly Bloco[];
  guardas: readonly Guarda[];
  portao: Portao;
  muros: readonly Muro[];
  /** Lanternas de cima do muro, acesas de noite: o pé de cada uma, em coordenadas do lote. */
  lanternas: readonly (readonly [x: number, y: number, z: number])[];
  quintal: readonly Chao[];
  /** O que se vê da rua e não segura ninguém: interfone, medidor, prateleira da garagem. Nas coordenadas do lote, com `y` do pátio. */
  enfeites: readonly Movel[];
}

/** Retângulo no chão: x0, z0, x1, z1. */
export type Ret = readonly [x0: number, z0: number, x1: number, z1: number];

export interface Tinta {
  camada: Camada;
  cor: string;
  /** O que aparece onde falhou, e quanto falhou, de 0 a 1. */
  baixo?: Camada;
  falha?: number;
  sujeira?: number;
  /** Menos de 1 brilha. */
  aspereza?: number;
  metal?: boolean;
  /**
   * O que se desenha por cima: `placas` são as juntas do porcelanato, de tantos em tantos metros; `espinha` são os blocos
   * soltos em espinha de peixe; `ripado` são ripas em pé.
   */
  relevo?: { tipo: 'placas'; lado: number; junta: string } | { tipo: 'espinha'; bloco: number; junta: string; tons: readonly string[] } | { tipo: 'ripado'; passo: number };
}

export interface Andar {
  /** Altura do piso pronto. */
  y: number;
  /** Do piso ao forro. */
  pe: number;
  /** Espessura da laje debaixo deste piso. O térreo não tem. */
  laje?: number;
  /** Onde há laje: o que falta é o vazio da escada. */
  lajes?: readonly Ret[];
  comodos: readonly Comodo[];
  paredes: readonly Parede[];
  moveis: readonly Movel[];
}

export interface Comodo {
  nome: string;
  area: Ret;
  /** Sem piso é um vazio, ou o chão é de outro. */
  piso?: string;
  parede: string;
  /** Até esta altura do piso a parede tem outro acabamento. */
  barrado?: { ate: number; tinta: string };
  forro?: string;
  rodape?: string;
  /** Aberto para fora, como garagem e sacada: aparece de longe, com a fachada. */
  aberto?: boolean;
  /** Cômodos com o mesmo nome aqui são um vão de ar só, sem porta no meio: dividem a luz da janela e a da lâmpada. */
  junto?: string;
  /** De noite a luz daqui fica acesa mesmo sem ninguém. */
  acesa?: boolean;
  /** Onde fica a lâmpada do teto. */
  lampada?: readonly [x: number, z: number];
}

export interface Parede {
  /** A linha do meio, de ponta a ponta. */
  linha: Ret;
  grossura: number;
  /** Altura própria, a partir do piso. Sem ela, vai até o forro. */
  alto?: number;
  vaos?: readonly Vao[];
  /** Acabamento de cada lado, quando não é o do cômodo: `menos` olha para x ou z menor, `mais` para o maior. */
  menos?: string;
  mais?: string;
}

export interface Vao {
  /** `porta` é de madeira e gira; `correr` é de vidro até o chão; `vazio` é só o vão. */
  tipo: 'vazio' | 'porta' | 'correr' | 'janela' | 'basculante';
  /** Onde começa e acaba ao longo da parede. */
  de: number;
  ate: number;
  /** Do piso até a soleira e até o alto do vão. */
  base?: number;
  topo: number;
  tinta?: string;
}

export type Rumo = 'x+' | 'x-' | 'z+' | 'z-';

/** Um lance reto. Dois lances e um patamar fazem uma escada em U. */
export interface Escada {
  area: Ret;
  /** Para que lado se sobe. */
  para: Rumo;
  y0: number;
  y1: number;
  /** Quantos espelhos; o último chega no patamar ou no andar. Zero faz da área um patamar em `y1`. */
  degraus: number;
  piso: string;
  corpo: string;
  /** De que lado do lance há guarda-corpo. */
  guarda?: Rumo;
}

export interface Bloco {
  /** x0, y0, z0, x1, y1, z1. */
  caixa: readonly [number, number, number, number, number, number];
  tinta: string;
  nome?: 'parede' | 'pilar' | 'laje';
}

export interface Guarda {
  linha: Ret;
  y: number;
  alto: number;
  tipo: 'vidro' | 'ferro';
  tinta: string;
}

/** Um móvel do catálogo (`moveis.ts`). `x` e `z` são o meio dele e `giro` são quartos de volta: em 0 ele olha para a rua. */
export interface Movel {
  tipo: string;
  x: number;
  z: number;
  giro?: 0 | 1 | 2 | 3;
  /** Largura, fundura e altura, quando não são as de sempre. */
  l?: number;
  f?: number;
  a?: number;
  /** Altura do pé dele acima do piso. */
  y?: number;
  tinta?: string;
}

/** O portão de correr. Fica por dentro do muro e corre atrás dele. */
export interface Portao {
  /** O vão, em x do lote. */
  de: number;
  ate: number;
  alto: number;
  /** Para que lado ele corre ao abrir. */
  abre: 'esquerda' | 'direita';
  desenho: 'barras' | 'chapa' | 'ripas';
  tinta: string;
}

/** Muro do lote, em coordenadas do lote. */
export interface Muro {
  linha: Ret;
  alto: number;
  tinta: string;
  /** Gradil por cima do muro, até esta altura do chão. */
  gradil?: { ate: number; tinta: string };
  /** Portãozinho de gente. */
  portinha?: { de: number; ate: number; alto: number; tinta: string };
}

/** Um pedaço de chão do lote, em coordenadas do lote. */
export interface Chao {
  area: Ret;
  tinta: string;
}
