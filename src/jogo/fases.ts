import { hatch91 } from '../carros';
import { criarMissoes } from '../mapa/missoes';
import { TURNOS, type TurnoEscalado } from './turno/escala';

/** Uma linha do menu: missão de autoescola ou turno do manobrista. */
export interface Fase {
  id: string;
  nome: string;
  nota: string;
  capitulo: string;
  /** Nas missões de autoescola, o número dela na partida. */
  aula: number | null;
  turno: TurnoEscalado | null;
}

export const FASES: readonly Fase[] = [
  // os nomes não dependem do carro
  ...criarMissoes(hatch91).map((m, aula) => ({ id: m.id, nome: m.nome, nota: m.instrucao, capitulo: 'Autoescola', aula, turno: null })),
  ...TURNOS.map((turno) => ({ id: turno.id, nome: turno.nome, nota: turno.resumo, capitulo: 'Manobrista do Panela Torta', aula: null, turno })),
];
