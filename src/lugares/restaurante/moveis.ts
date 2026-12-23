import type { NomeObjeto } from '../../mapa/objetos';
import { noMapa } from '../../mapa/vaga';
import { VAGAS } from './vagas';

/** Coisa parada do estacionamento em que se pode bater. O desenho e a física leem as mesmas medidas. */
export interface Movel {
  nome: Extract<NomeObjeto, 'guarita' | 'cancela' | 'extintor'>;
  x0: number;
  x1: number;
  z0: number;
  z1: number;
  base: number;
  topo: number;
}

/** Cabine da saída, no canto morto entre o portão, o salão e o pé da escada. */
export const CABINE: Movel = { nome: 'guarita', x0: -10.72, x1: -9.56, z0: 0.42, z1: 2.2, base: -0.1, topo: 2.3 };

/** Pé das cancelas, ao lado dos portões e fora do caminho do carro. O braço fica levantado: quem trabalha aqui não espera. */
export const CANCELAS: readonly Movel[] = [
  { nome: 'cancela', x0: -10.72, x1: -10.44, z0: 2.36, z1: 2.64, base: -0.1, topo: 1.4 },
  { nome: 'cancela', x0: 7.68, x1: 7.96, z0: 0.3, z1: 0.58, base: -0.1, topo: 1.4 },
];

/** Armário da mangueira de incêndio, preso numa parede que olha para -Z. */
export const ABRIGOS: readonly Movel[] = [
  { nome: 'extintor', x0: -11.4, x1: -10.8, z0: 18.83, z1: 19, base: 0.75, topo: 1.6 },
  { nome: 'extintor', x0: 15.9, x1: 16.5, z0: 28.88, z1: 29.05, base: 0.75, topo: 1.6 },
];

export const EXTINTORES: readonly Movel[] = [
  { nome: 'extintor', x0: -10.56, x1: -10.4, z0: 18.84, z1: 19, base: 0.55, topo: 1.15 },
  { nome: 'extintor', x0: 15.5, x1: 15.66, z0: 28.89, z1: 29.05, base: 0.55, topo: 1.15 },
  { nome: 'extintor', x0: 6, x1: 6.16, z0: 9.7, z1: 9.86, base: 0.55, topo: 1.15 },
];

export const MOVEIS: readonly Movel[] = [CABINE, ...CANCELAS, ...ABRIGOS, ...EXTINTORES];

/** Barra no piso, atravessada no fundo da vaga, onde a roda de trás encosta. O carro sobe nela se insistir. */
export interface BateRodas {
  x: number;
  z: number;
  /** Piso do andar. */
  y: number;
  rumo: number;
}
/** Metade da grossura e do comprimento no pé, altura, e quanto cada face entra até chegar no topo. */
export const BARRA = { grossura: 0.085, comprimento: 0.85, alto: 0.12, face: 0.03 } as const;
/** Do fundo da vaga ao meio da barra. Carro parado no meio da vaga fica a pelo menos três dedos dela, seja qual for. */
const DO_FUNDO = 0.53;

/**
 * Só nas vagas que terminam em parede. A 122 e a 123 não têm: elas ficam no corredor, e quem sai
 * das vagas do lado passa por cima do fundo delas.
 */
const terminaEmParede = (n: number): boolean => n <= 10 || (n >= 17 && n <= 22) || (n >= 106 && n <= 121) || n === 124 || n === 125;
export const BATE_RODAS: readonly BateRodas[] = VAGAS.filter((v) => terminaEmParede(Number(v.id))).map(({ vaga }) => {
  const [x, z] = noMapa(vaga, DO_FUNDO - vaga.comprimento / 2, 0);
  return { x, z, y: vaga.y ?? 0, rumo: vaga.rumo };
});

/** Quanto falta para sair da barra, na grossura e no comprimento dela. Negativo: já está fora. */
function dentroDaBarra(b: BateRodas, x: number, z: number): [grossura: number, comprimento: number] {
  const [dx, dz] = [Math.abs(x - b.x), Math.abs(z - b.z)];
  const [atraves, ao] = Math.abs(Math.sin(b.rumo)) > 0.7 ? [dx, dz] : [dz, dx];
  return [BARRA.grossura - atraves, BARRA.comprimento - ao];
}
/** Com o eixo da roda a esta distância da barra, o pneu já está encostando nela. */
const RODA = 0.23;
/** As barras de cada andar por quadrado de chão, para quem pergunta o piso milhões de vezes não olhar todas. */
const QUADRADO = 2;
const chave = (x: number, z: number): number => Math.floor(x / QUADRADO) * 1000 + Math.floor(z / QUADRADO);
const porAndar = [false, true].map((alto) => {
  const grade = new Map<number, BateRodas[]>();
  const m = BARRA.comprimento + RODA;
  for (const b of BATE_RODAS) {
    if (b.y > 1 !== alto) continue;
    for (const k of new Set([-m, 0, m].flatMap((dx) => [-m, 0, m].map((dz) => chave(b.x + dx, b.z + dz))))) grade.set(k, [...(grade.get(k) ?? []), b]);
  }
  return grade;
});
const perto = (x: number, z: number, noAlto: boolean): readonly BateRodas[] => porAndar[Number(noAlto)]!.get(chave(x, z)) ?? [];
/** Quanto a barra levanta o piso neste ponto. */
export function alturaDaBarra(x: number, z: number, noAlto: boolean): number {
  for (const b of perto(x, z, noAlto)) {
    const [g, c] = dentroDaBarra(b, x, z);
    if (g > 0 && c > 0) return BARRA.alto * Math.min(1, g / BARRA.face, c / BARRA.face);
  }
  return 0;
}
export const encostaNaBarra = (x: number, z: number, noAlto: boolean): boolean =>
  perto(x, z, noAlto).some((b) => dentroDaBarra(b, x, z).every((d, i) => d > (i === 0 ? -RODA : 0)));

/** Lâmpadas tubulares do térreo, pelo meio. `deLado`: o tubo corre ao longo de X. */
export interface Tubo {
  x: number;
  z: number;
  deLado?: boolean;
  /** A que está para queimar. */
  pisca?: boolean;
}
export const TUBOS: readonly Tubo[] = [
  { x: 9.6, z: 12.6 }, { x: 9.6, z: 17.2 }, { x: 9.6, z: 21.8 }, { x: 9.6, z: 26.6 },
  { x: 3.6, z: 13.4, deLado: true }, { x: -2.4, z: 13.4, deLado: true }, { x: -7.6, z: 13.4, deLado: true, pisca: true }, { x: -12.6, z: 13.4, deLado: true },
  { x: 2.4, z: 20.6, deLado: true }, { x: -2.4, z: 20.6, deLado: true }, { x: -7.2, z: 20.6, deLado: true },
];
