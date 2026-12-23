import type { PontoDeGente } from '../marcos/conhecidos/marco';
import type { Porta } from '../real/portas';

/** Quantos há na rua em volta de quem joga. */
export interface Lotacao {
  carros: number;
  gente: number;
}

/** O máximo que se cria: mais do que isto a placa de vídeo não aguenta. */
export const TETO: Lotacao = { carros: 22, gente: 36 };
/** Numa rua só de casas, na hora de mais movimento. */
const DE_CASAS: Lotacao = { carros: 7, gente: 9 };
/** De tão longe, em metros, conta o que há em volta, e tantas lojas ali já são o centro. */
const [EM_VOLTA, CENTRO] = [130, 34];
/** Quanto do movimento há a cada hora do dia: de manhã, no almoço e no fim da tarde, mais gente. */
const HORAS: readonly (readonly [hora: number, quanto: number])[] = [
  [0, 0.15], [5, 0.12], [6.5, 0.55], [7.5, 1], [9, 0.8], [11.5, 0.9], [12.5, 1], [14, 0.8], [16.5, 0.9], [17.5, 1], [18.5, 1], [20, 0.55], [22, 0.3], [24, 0.15],
];

/** Quanto movimento há nesta hora, de 0 a 1. */
export function naHora(minutos: number): number {
  const h = (minutos / 60) % 24;
  const k = HORAS.findIndex(([q]) => q > h);
  const [[h0, a], [h1, b]] = [HORAS[k - 1]!, HORAS[k]!];
  return a + ((b - a) * (h - h0)) / (h1 - h0);
}

/** Loja puxa carro e gente, praça puxa gente, rua de casas é calma, e de noite quase não há ninguém. */
export function lotacao(portas: readonly Porta[], lugares: readonly PontoDeGente[], x: number, z: number, minutos: number): Lotacao {
  const perto = (p: { x: number; z: number }) => Math.hypot(p.x - x, p.z - z) < EM_VOLTA;
  const lojas = portas.filter((p) => p.tipo !== 'casa' && p.tipo !== 'predio' && perto(p)).length;
  const bancos = lugares.filter((l) => l.tipo !== 'brincar' && perto(l)).length;
  const [loja, praca] = [Math.min(1, lojas / CENTRO), Math.min(1, bancos / 60)];
  const quanto = naHora(minutos);
  const de = (casas: number, teto: number, u: number) => Math.round((casas + (teto - casas) * Math.min(1, u)) * quanto);
  return { carros: de(DE_CASAS.carros, TETO.carros, loja), gente: de(DE_CASAS.gente, TETO.gente, loja * 0.8 + praca * 0.4) };
}
