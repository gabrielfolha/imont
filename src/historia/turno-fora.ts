import type { Jogo } from '../jogo';
import { FASES } from '../jogo/fases';
import { TURNOS } from '../jogo/turno/escala';
import type { PedidoDeTurno, ResultadoDoTurno } from './dia';
import { type Trabalho, resultadoDe } from './trabalho';

const CHAVE = 'imont.turno';
/** Onde a cidade começa pelo dia do personagem, e não por um ponto do mapa. */
export const NA_CIDADE = '?cidade=casa';
const ALCANCE = 2.6;

interface Bolso {
  pedido?: PedidoDeTurno;
  resultado?: ResultadoDoTurno;
}

function ler(): Bolso {
  try {
    return (JSON.parse(sessionStorage.getItem(CHAVE) ?? '{}') as Bolso | null) ?? {};
  } catch {
    return {};
  }
}
const guardar = (v: Bolso): void => sessionStorage.setItem(CHAVE, JSON.stringify(v));

/** Substituto enquanto o restaurante não está dentro da cidade: o turno acontece no mapa dele, e no fim se volta para a rua. */
export class TurnoEmOutroMapa implements Trabalho {
  aoAcabar: (r: ResultadoDoTurno) => void = () => undefined;

  constructor(private readonly porta: { x: number; z: number }) {}

  pertoDoQuadro(x: number, z: number): boolean {
    return Math.hypot(x - this.porta.x, z - this.porta.z) < ALCANCE;
  }

  comecar(p: PedidoDeTurno): void {
    guardar({ pedido: p });
    location.assign('?turno');
  }

  /** De volta à cidade: entrega o que aconteceu lá, uma vez só. */
  voltou(): void {
    const { resultado } = ler();
    sessionStorage.removeItem(CHAVE);
    if (resultado) this.aoAcabar(resultado);
  }
}

/** A página do turno: joga o que o dia pediu e volta para a cidade com o resultado. */
export function fazerTurno(jogo: Jogo): void {
  const { pedido } = ler();
  if (!pedido) return;
  const turno = TURNOS[(pedido.n - 1) % TURNOS.length]!;
  jogo.aoFecharTurno = (f) => {
    guardar({ resultado: resultadoDe(f) });
    location.assign(NA_CIDADE);
  };
  jogo.jogar(FASES.findIndex((f) => f.turno === turno), false);
}
