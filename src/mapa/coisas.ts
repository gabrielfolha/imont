import type { Corpos } from './corpos';
import type { NomeObjeto } from './objetos';

export type NomeCoisa = Extract<NomeObjeto, 'lixeira' | 'cone' | 'cavalete' | 'saco' | 'orelhao' | 'banco' | 'propaganda' | 'banca' | 'ponto' | 'cacamba' | 'entulho' | 'grade' | 'mesa' | 'cadeira' | 'bandeirola' | 'corrente'>;

/** O que muda de uma para outra da mesma coisa: a cor e, no poste de corrente, quanto ela corre e sobe até o seguinte. */
export interface Feitio {
  tom?: string;
  medida?: number;
  sobe?: number;
}

/** O que se larga ou se planta na calçada e na beira da pista. */
export interface Coisa {
  nome: NomeCoisa;
  x: number;
  z: number;
  /** O comprido fica ao longo da rua, com a frente virada para a pista, e não atravessado nela. */
  aoLongo?: boolean;
}

/** Um pedaço do corpo, a partir do pé: `x` corre no comprido da coisa e `z` vai para a frente dela. A caixa pode começar no alto, em `de`. */
export type ParteCoisa =
  | { x0: number; x1: number; z0: number; z1: number; alto: number; de?: number }
  | { x: number; z: number; raio: number; alto: number };

const caixa = (l: number, f: number, alto: number, de = 0): ParteCoisa => ({ x0: -l / 2, x1: l / 2, z0: -f / 2, z1: f / 2, alto, de });

/** Medidas de cada uma, em metros. O desenho e a física leem daqui: o que afina para cima tem a largura que se vê na altura do para-choque. */
export const COISAS = {
  lixeira: [caixa(0.7, 0.42, 1.05)],
  cone: [{ x: 0, z: 0, raio: 0.1, alto: 0.7 }],
  cavalete: [caixa(1.2, 0.34, 1)],
  saco: [{ x: 0, z: 0, raio: 0.27, alto: 0.5 }],
  /** Só o cano: a concha fica acima da maioria dos tetos. */
  orelhao: [{ x: 0, z: 0, raio: 0.06, alto: 2 }],
  banco: [caixa(1.5, 0.52, 0.84)],
  propaganda: [caixa(0.6, 0.38, 0.98)],
  banca: [caixa(2.2, 0.96, 2.3)],
  /** Dois pés, o banco entre eles e o painel de propaganda na ponta. */
  ponto: [
    { x: -1.3, z: -0.36, raio: 0.06, alto: 2.3 }, { x: 1.3, z: -0.36, raio: 0.06, alto: 2.3 },
    { x0: -1.05, x1: 0.95, z0: -0.4, z1: 0.0, alto: 0.48 }, { x0: 1.24, x1: 1.36, z0: -0.42, z1: 0.44, alto: 2.1 },
  ],
  /** As pontas são inclinadas: mais curta embaixo. */
  cacamba: [caixa(2.2, 1.62, 0.6), caixa(2.46, 1.62, 0.9, 0.6), caixa(2.7, 1.62, 1.2, 0.9)],
  entulho: [{ x: 0, z: 0, raio: 0.5, alto: 0.5 }],
  /** Grade de isolar obra, de cano. */
  grade: [caixa(1.4, 0.06, 1)],
  mesa: [caixa(0.72, 0.72, 0.74)],
  /** Até o assento: por cima dele o capô passa até o encosto. */
  cadeira: [caixa(0.4, 0.4, 0.45)],
  /** Só o mastro: a lona cede. */
  bandeirola: [{ x: 0, z: 0, raio: 0.05, alto: 2.1 }],
  corrente: [{ x: 0, z: 0, raio: 0.055, alto: 0.85 }],
} as const satisfies Record<NomeCoisa, readonly ParteCoisa[]>;

/** Para onde vai o comprido, no plano da rua: quem olha da pista vê a coisa da esquerda para a direita. */
export const rumoDaCoisa = (c: Coisa): readonly [dx: number, dz: number] => (c.aoLongo ? [0, c.x > 0 ? 1 : -1] : [1, 0]);

export function porCoisa(corpos: Corpos, c: Coisa): void {
  const [dx, dz] = rumoDaCoisa(c);
  const no = (x: number, z: number): [number, number] => [c.x + x * dx - z * dz, c.z + x * dz + z * dx];
  // o pé fica no chão do meio dela, como no desenho: é dali que ela sai rolando
  const y = corpos.altura(c.x, c.z);
  for (const p of COISAS[c.nome] as readonly ParteCoisa[]) {
    if ('raio' in p) {
      corpos.cilindro(c.nome, ...no(p.x, p.z), p.raio, p.alto);
      continue;
    }
    const [a, b] = [no(p.x0, p.z0), no(p.x1, p.z1)];
    corpos.entre(c.nome, Math.min(a[0], b[0]), Math.max(a[0], b[0]), y + (p.de ?? 0), y + p.alto, Math.min(a[1], b[1]), Math.max(a[1], b[1]));
  }
}
