/** Todas as superfícies moram num só par de texturas em camadas: um material desenha a rua inteira. A ordem é o número da camada. */
const LISTA = [
  // nome, metros por repetição
  ['liso', 2], ['reboco', 2], ['mofo', 2.6], ['tijolo', 1.2], ['tijolinho', 1.7], ['concreto', 2.2], ['madeira', 1.6], ['telha', 3.5],
  ['fibrocimento', 1.8], ['enrolar', 2], ['asfalto', 4], ['asfaltoVelho', 3.4], ['cimentado', 2.4], ['cimentadoVelho', 2.3], ['lajota', 1.7],
  ['bloquete', 1.8], ['petitPave', 1.8], ['paralelepipedo', 2], ['pedraIrregular', 3], ['grama', 2.5], ['terra', 2], ['pedra', 1.7], ['casca', 1], ['pastilha', 0.6],
  ['ladrilho', 1.6],
] as const;

export type Camada = (typeof LISTA)[number][0];
export const CAMADAS = LISTA.map((l) => l[0]) as readonly Camada[];
export const LADRILHOS: readonly number[] = LISTA.map((l) => l[1]);
export const CAMADA = Object.fromEntries(CAMADAS.map((n, i) => [n, i])) as Record<Camada, number>;

export type Cor = readonly [r: number, g: number, b: number];

/** De '#rrggbb' para 0..1, ainda em sRGB. */
export const cor = (h: string): Cor => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as unknown as Cor;

/**
 * grosso: paredes, telhados e o que se vê de longe, com sombra. miudo: grade, moldura e cano, some ao longe.
 * chao: recebe sombra e não faz; tinta é o que fica colado em cima dele. longe: morros e casas do fundo, fora da sombra.
 * folha: copa e trepadeira, some na câmera de cima; folhaBaixa: moita e cerca-viva; mato: capim, some ao longe; caidas: folha no chão;
 * folhaLonge: mata dos morros, sem sombra. escrito: letreiro e cartaz, com a imagem das letras.
 */
export const CLASSES = ['grosso', 'miudo', 'escrito', 'chao', 'tinta', 'longe', 'vidro', 'folha', 'folhaBaixa', 'mato', 'caidas', 'folhaLonge'] as const;
export type Classe = (typeof CLASSES)[number];

/** Como uma face é acabada: a superfície, a tinta por cima e o quanto o tempo passou. */
export interface Acabamento {
  camada: Camada;
  tinta: Cor;
  /** O que aparece onde a tinta descascou ou o piso falhou. */
  baixo: Camada;
  /** Quanto falhou, de 0 a 1. */
  falha: number;
  /** Escorrido, umidade do chão e poeira, de 0 a 1. */
  sujeira: number;
  /** Multiplica a aspereza: menos de 1 brilha. */
  aspereza: number;
  metal: boolean;
  /** Quanto da luz do céu chega, para o que fica dentro de garagem. */
  luz?: number;
  /** Onde se desenha, quando não é a classe em uso. */
  classe?: Classe;
}

const BRANCO: Cor = [1, 1, 1];

export function acabamento(camada: Camada, tinta: string | Cor = BRANCO, o: Partial<Omit<Acabamento, 'camada' | 'tinta'>> = {}): Acabamento {
  return { camada, tinta: typeof tinta === 'string' ? cor(tinta) : tinta, baixo: 'concreto', falha: 0, sujeira: 0, aspereza: 1, metal: false, ...o };
}

/** Mistura a cor com outra; `t` 1 é toda a outra. */
export const misturarCor = (a: Cor, b: Cor, t: number): Cor => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
