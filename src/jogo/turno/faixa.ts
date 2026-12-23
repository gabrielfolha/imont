import type { FichaCarro } from '../../carros';
import { pontas } from '../../fisica/forma';
import type { Frente } from '../../lugares/restaurante/frente';
import { FAIXA } from '../../lugares/restaurante/medidas';
import { type Pose, noMapa } from '../../mapa/vaga';
import { type Caminho, type Ponto, ate, em, maisPerto, metros } from './caminho';
import { cantosDo, dentroDo } from './lugar';

const { portao: NO_PORTAO, fim: NO_FIM } = FAIXA;
export const RUMO_DA_FAIXA = Math.atan2(NO_FIM[0] - NO_PORTAO[0], NO_FIM[1] - NO_PORTAO[1]);
export const FIM_DA_FAIXA = NO_FIM[1];
/** O meio dela, a `z` metros da rua. */
export const naFaixaEm = (z: number): Ponto => [NO_PORTAO[0] + (NO_FIM[0] - NO_PORTAO[0]) * (z / FIM_DA_FAIXA), z];

/** O chão que ela ocupa, com folga para quem parou torto. */
const AREA = { x0: 6.3, x1: 10.7, z0: -2.6, z1: FIM_DA_FAIXA + 0.7 };
/** Entre um para-choque e outro, em metros. */
const VAO = 0.8;
/** Quanto a traseira do último pode passar da guia, em metros: menos que um para-choque. */
const SOBRA = 0.25;
/** Mais de lado que isto (m) do meio dela, o carro não está na fila. */
const DE_LADO = 1.9;

/** O carro está parado na faixa de entrega, no caminho de quem chega. */
export const naFaixa = (p: Pose): boolean => (p.y ?? 0) < 1.4 && dentroDo(AREA, p.x, p.z);

/** Quantos metros antes do fim da faixa está a ponta de trás deste carro; nulo se ele não está nela. */
function traseira(c: Caminho, s: readonly number[], f: FichaCarro, p: Pose): number | null {
  if (!naFaixa(p)) return null;
  const { frente, traseira: tras } = pontas(f);
  const longe = [frente, tras].flatMap((d) => {
    const q = maisPerto(c, s, noMapa(p, d, 0));
    return q.longe < DE_LADO ? [s.at(-1)! - q.em] : [];
  });
  return longe.length ? Math.max(...longe) : null;
}

export interface NaFila {
  /** O caminho até parar, para o meio do eixo de trás. */
  caminho: Ponto[];
  /** Metros do fim da faixa até a ponta de trás dele, para quem vier depois. */
  ocupa: number;
}

/**
 * O lugar deste carro na faixa, atrás do último: `parados` são os carros que estão ali, e `reservado` é até onde vai o
 * lugar de quem já vem vindo. `c` é o caminho da rua até o fim dela. Nulo: não cabe sem ficar com a traseira na rua.
 */
export function lugarNaFaixa(c: Caminho, f: FichaCarro, parados: readonly { ficha: FichaCarro; pose: Pose }[], reservado: number, { guia }: Frente): NaFila | null {
  const s = metros(c);
  const ultimo = Math.max(reservado, ...parados.map((p) => traseira(c, s, p.ficha, p.pose) ?? 0));
  const frente = ultimo > 0 ? ultimo + VAO : 0;
  const para = s.at(-1)! - frente - f.entreEixos / 2 - pontas(f).frente;
  const { x, z, rumo } = em(c, s, para);
  const pose: Pose = { x: x + (Math.sin(rumo) * f.entreEixos) / 2, z: z + (Math.cos(rumo) * f.entreEixos) / 2, rumo };
  if (cantosDo(f, pose).some((q) => q[1] < -guia - SOBRA)) return null;
  return { caminho: ate(c, s, para), ocupa: frente + f.comprimento };
}
