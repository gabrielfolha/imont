import type { Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';

export interface Motor {
  /** Torque com o pedal no fundo, em Nm, por rotação. Pontos em ordem crescente. */
  curva: readonly (readonly [rpm: number, torque: number])[];
  /** Rotação de lenta e de corte, em rpm. */
  lenta: number;
  corte: number;
  /** Motor e volante do motor, em kg·m². */
  inercia: number;
  /** Quanto o motor segura com o pé fora do pedal, em Nm: na lenta e no corte. */
  freioMotor: readonly [lenta: number, corte: number];
  /** Só nos turbos: segundos para a turbina encher depois que o pé desce. */
  turbo?: number;
}

export interface Transmissao {
  tipo: 'manual' | 'automatico' | 'duplaEmbreagem' | 'cvt';
  /** Relação de cada marcha, da primeira à última. No CVT, a mais curta e a mais longa. */
  marchas: readonly number[];
  re: number;
  diferencial: number;
  /** Parte da força do motor que chega às rodas, de 0 a 1. */
  rendimento: number;
  /** Só na integral: parte da força que vai para a frente, de 0 a 1. Sem isso, metade. */
  divisaoFrente?: number;
  /** Relação extra da caixa de transferência, só nos 4x4 que têm. */
  reduzida?: number;
  /**
   * Conversor de torque, no lugar da embreagem: giro que o motor alcança com o carro preso no freio
   * e o pé no fundo, e quantas vezes o torque aumenta nessa hora.
   */
  conversor?: { estol: number; multiplica: number };
  /** Controle de tração: corta o motor e freia só a roda que patina, para a outra puxar. */
  controleTracao?: boolean;
  /** Só na integral: torque, em Nm, que o acoplamento do meio passa sozinho para o eixo que ainda agarra. */
  acoplamento?: number;
  /** Diferenciais que o motorista pode travar por botão. Sem isso, todos são abertos. */
  travas?: readonly Trava[];
}

export type Trava = 'dianteira' | 'central' | 'traseira';

export interface EixoSuspensao {
  /** Balanços por segundo do carro sobre a mola: 1,2 é macio, 1,5 é carro comum, 2 é duro. */
  rigidez: number;
  /** Fração do amortecimento crítico: 0,2 fica balançando, 0,35 é carro comum, 0,5 é esportivo. */
  amortecimento: number;
  /** Barra estabilizadora, em fração da mola: segura a carroceria quando só um lado sobe. */
  barra: number;
  /** Curso para cima até o batente e para baixo até a roda pendurar, em metros. */
  sobe: number;
  desce: number;
  /** Quantas vezes o batente é mais duro que a mola. */
  batente: number;
  /** Amortecimento a mais só quando o carro inclina, em fração do amortecedor: carro novo deita e fica, velho balança. */
  firma?: number;
}

export interface Suspensao {
  dianteira: EixoSuspensao;
  traseira: EixoSuspensao;
}

/** Como o carro obedece ao volante. Sem isso, um carro neutro, que responde na hora. */
export interface Direcao {
  /** Força de lado que o pneu dá, contra a de frear. */
  lateral: number;
  /** Quanto a dianteira solta antes da traseira: com 0,05 o carro abre a curva no limite, com 0 ele pode rodar. */
  abre: number;
  /** Firmeza da borracha de lado, contra 1: quanto menor, mais ele demora a apontar. */
  firmeza: number;
  /** Segundos de folga e de coluna entre a mão e a roda. */
  atraso: number;
  /** Rapidez da mão no volante do teclado, contra 1. Sem direção hidráulica ela gira devagar. */
  rapidez: number;
  /** Graus que o teclado deixa virar a roda além do que o pneu aproveita, correndo. */
  exagero: number;
}

export type Tracao = 'dianteira' | 'traseira' | 'integral';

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
  /** Meio do vidro do retrovisor esquerdo, no espaço do carro. O direito fica do outro lado, na mesma altura. Sem isso, um lugar parecido. */
  espelho?: readonly [x: number, y: number, z: number];
  /** A lataria medida na malha. Sem isso, uma caixa de cantos arredondados. */
  lataria?: Lataria;
  vaoLivre: number;
  /** Rampa mais íngreme que o carro encara sem raspar a ponta, em graus, de frente e de ré. Sem isso, 15 e 19. */
  angulos?: readonly [entrada: number, saida: number];
  /** Sem isso, a de um carro de passeio (src/carros/suspensoes.ts). */
  suspensao?: Suspensao;
  /** Pressão recomendada dos pneus, em libras, na frente e atrás. Sem isso, 32. */
  calibragem?: readonly [dianteiros: number, traseiros: number];
  /** Litros que cabem no tanque. Sem isso, 47. */
  tanque?: number;
  /** Pneu de uso misto: agarra mais na terra e na lama, um pouco menos no asfalto. */
  pneuMisto?: boolean;
  /** Em ordem de marcha, com o motorista. */
  massa: number;
  alturaCG: number;
  /** Fração do peso no eixo dianteiro, de 0 a 1. */
  pesoDianteiro: number;
  tracao: Tracao;
  motor: Motor;
  transmissao: Transmissao;
  /** Carro antigo: pisando fundo a roda trava, canta e o volante para de obedecer. Sem isso, tem ABS. */
  semAbs?: true;
  /** Quanto o pneu agarra no piso duro, contra 1 de um pneu comum de rua. */
  aderencia?: number;
  /** Pisada funda acima de 30 km/h enche o freio na hora, como nos carros com ABS mais novos. */
  assistenteFreio?: boolean;
  /** Freio de mão de botão: andando, segurar freia as quatro rodas com ABS. Sem isso, alavanca, que trava só as de trás. */
  freioEletrico?: boolean;
  direcao?: Direcao;
  /** Controle de estabilidade: freia uma roda só e corta o motor quando o carro sai do traçado que o volante pede. */
  estabilidade?: boolean;
  /** Cx vezes a área frontal, em m². */
  arrasto: number;
  /** Diâmetro de giro entre guias, em metros, como nas fichas técnicas. */
  diametroGiro: number;
  /** Voltas do volante de batente a batente. */
  voltasVolante: number;
}

/**
 * A forma da carroceria, sem rodas nem retrovisores, medida na malha por ferramentas/medir-lataria.mjs.
 * Em milímetros, no espaço do carro, e só do lado esquerdo: o direito é o espelho dele.
 */
export interface Lataria {
  /** Cascos convexos que, juntos, são a lataria: x, y, z, x, y, z… */
  cascos: readonly (readonly number[])[];
  /** O contorno visto de cima, da frente para trás: x, z, x, z… */
  contorno: readonly number[];
  /** O mesmo, só do que está a menos de uns 30 cm do chão. */
  baixo: readonly number[];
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
  /** Escreve a placa desta unidade, na frente e atrás. Sem isso, fica a de demonstração do modelo. */
  definirPlaca?(texto: string): void;
  /** Leva a leitura do momento para o painel do carro. Só existe em carro com painel vivo (não no estacionado). */
  definirPainel?(leitura: LeituraPainel): void;
}

export interface LeituraPainel {
  /** Em km/h, sem sinal. */
  velocidade: number;
  rpm: number;
  /** Como aparece no câmbio: P, R, N, D, 1, 2... */
  marcha: string;
  /** Quanto do tanque está cheio, de 0 a 1. Sem isso, o carro está na vitrine: três quartos. */
  combustivel?: number;
}

export type Acabamento = 'solido' | 'metalico' | 'fosco';

export type FabricaCarro = (ficha: FichaCarro) => ModeloCarro;

/** Um carro da garagem. */
export interface ItemGaragem {
  ficha: FichaCarro;
  criar: FabricaCarro;
}
