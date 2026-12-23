import type { CarroDaRua } from '../fisica/frota';
import type { Fechamento } from '../jogo/turno/turno';
import type { PedidoDeTurno, ResultadoDoTurno } from './dia';

/** O restaurante visto pelo dia: onde se pega no trabalho, começar e saber como foi. Quem o põe dentro da cidade implementa isto. */
export interface Trabalho {
  /** Quem está a pé aqui, em coordenadas da cidade, alcança o quadro de chaves. */
  pertoDoQuadro(x: number, z: number): boolean;
  comecar(p: PedidoDeTurno): void;
  aoAcabar: (r: ResultadoDoTurno) => void;
  /** Foi embora no meio: os clientes vão para casa sem ninguém ver, e `aoAcabar` não vem. */
  largar(): void;
  /** O turno que corre dentro da cidade; nulo fora do horário e enquanto ele acontece noutro mapa. */
  readonly emCurso?: TurnoEmCurso | null;
}

/** O que o turno sabe dos carros e a tecla F precisa enquanto ele corre. */
export interface TurnoEmCurso {
  dono(c: CarroDaRua): string | null;
  readonly esperado: CarroDaRua | null;
  barra(c: CarroDaRua): string | null;
  /** Este ponto da cidade é o restaurante, a calçada ou a rua na frente dele. */
  emCasa(x: number, z: number): boolean;
}

/** Do jeito que o turno fecha para o que o dia quer saber. O humor do patrão sai das estrelas e dos raspões. */
export const resultadoDe = (f: Pick<Fechamento, 'ganho' | 'estrelas' | 'toques' | 'servicos'>): ResultadoDoTurno => ({
  gorjeta: f.ganho, estrelas: f.estrelas, toques: f.toques, servicos: f.servicos.length,
  humor: Math.max(-1, Math.min(1, (f.estrelas - 1.6) * 0.6 - f.toques * 0.2)),
});
