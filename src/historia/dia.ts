/** O dia do personagem: acorda em casa, trabalha se quiser, tem o tempo livre e dorme. Só regras: não sabe de tela, de física nem de onde se guarda. */

import type { Dia as DiaNaTela } from '../tela/relogio-dia';

/** Minutos do jogo por segundo de quem joga: um turno de almoço são nove minutos. */
export const RITMO = 0.5;
/** De acordar à hora de entrar há pelo menos tantos segundos de quem joga: dá para atravessar a cidade sem correr. */
const DA_CAMA_AO_TRABALHO = 450;
/** Quantos turnos já vêm prontos, um por dia de trabalho da primeira semana. Depois são por regra. */
export const PRONTOS = 5;
/** O quinto turno é o de sexta à noite: só cabe numa sexta. */
const DE_SEXTA = 5;
const SEXTA = 4;

/** Até quantos minutos depois da hora ninguém repara, e a partir de quantos o patrão corta meia diária. */
const [TOLERA, CORTA] = [10, 60];
/** Faltando isto para fechar, já não adianta chegar. */
const FECHANDO = 90;
/** O recado do patrão chega isto antes da hora. */
const LEMBRA = 75;
/** Com menos que isto até o trabalho, ninguém chama para outra coisa. */
const SOBRA = 120;
/** Passado isto da hora, ele escolheu fazer outra coisa. */
const NAO_VEM = 45;
export const DIARIA = 40;
/** A madrugada não passa daqui: o dia só vira quando ele dorme. */
const MADRUGADA = 27 * 60;

export interface Horario {
  nome: string;
  acorda: number;
  /** Nulo é folga. */
  turno: { entra: number; sai: number } | null;
}

const almoco = (nome: string): Horario => ({ nome, acorda: 600, turno: { entra: 690, sai: 960 } });
export const SEMANA: readonly Horario[] = [
  almoco('Segunda'), almoco('Terça'), almoco('Quarta'),
  { nome: 'Quinta', acorda: 780, turno: { entra: 1020, sai: 1290 } },
  { nome: 'Sexta', acorda: 900, turno: { entra: 1140, sai: 1410 } },
  almoco('Sábado'),
  { nome: 'Domingo', acorda: 600, turno: null },
];

export interface Dia {
  /** 1 é a primeira segunda-feira. */
  n: number;
  /** Minutos desde a meia-noite em que o dia começou. Passa de 1440 na madrugada. */
  minuto: number;
  /** O trabalho de hoje. `perdido`: não foi e já não dá tempo. */
  turno: 'antes' | 'dentro' | 'feito' | 'perdido' | 'folga';
  /** Dos turnos prontos, os que já fez. */
  feitos: number[];
  /** Quantos por regra já fez. */
  extras: number;
  /** Minutos de atraso no turno em curso. */
  atraso: number;
  /** Faltas seguidas. */
  faltas: number;
  /** O que já foi avisado hoje. */
  avisos: Aviso[];
}

export type Aviso = 'chama' | 'atrasou' | 'perdeu';

export const horarioDe = (n: number): Horario => SEMANA[(n - 1) % 7]!;

const amanhecer = (n: number): Pick<Dia, 'n' | 'minuto' | 'turno' | 'atraso' | 'avisos'> => {
  const h = horarioDe(n);
  return { n, minuto: h.acorda, turno: h.turno ? 'antes' : 'folga', atraso: 0, avisos: [] };
};

export const diaNovo = (): Dia => ({ ...amanhecer(1), feitos: [], extras: 0, faltas: 0 });

/** Quantos turnos ele já fez na vida. */
export const turnosFeitos = (d: Dia): number => d.feitos.length + d.extras;

/** O dia como a tela do jogo o escreve. */
export const naTela = (d: Dia, dinheiro: number): DiaNaTela => ({ numero: d.n, semana: horarioDe(d.n).nome.toLowerCase(), minutos: d.minuto, dinheiro });

/** "11h30". */
export function hora(minuto: number): string {
  const m = Math.floor(minuto) % 1440;
  return `${Math.floor(m / 60)}h${String(m % 60).padStart(2, '0')}`;
}

/** O relógio espera um pouco por quem ainda vai trabalhar: quantos minutos do jogo passam por segundo até a hora de entrar. */
function antesDeEntrar(d: Dia): { ate: number; ritmo: number } | null {
  const { acorda, turno } = horarioDe(d.n);
  const ritmo = turno ? (turno.entra - acorda) / DA_CAMA_AO_TRABALHO : RITMO;
  return turno && d.turno === 'antes' && d.minuto < turno.entra && ritmo < RITMO ? { ate: turno.entra, ritmo } : null;
}

/** Segundos de quem joga até esta hora do dia. */
export function segundosAte(d: Dia, minuto: number): number {
  const a = antesDeEntrar(d);
  const devagar = a ? Math.max(0, Math.min(minuto, a.ate) - d.minuto) : 0;
  return (a ? devagar / a.ritmo : 0) + (minuto - d.minuto - devagar) / RITMO;
}

/** Passa o tempo e devolve o que aconteceu nele. No turno o relógio espera a hora de sair. */
export function andar(d: Dia, segundos: number): Aviso[] {
  const { turno } = horarioDe(d.n);
  const teto = d.turno === 'dentro' && turno ? Math.max(turno.sai, d.minuto) : MADRUGADA;
  const a = antesDeEntrar(d);
  const devagar = a ? Math.min(segundos, (a.ate - d.minuto) / a.ritmo) : 0;
  d.minuto = Math.min(teto, d.minuto + (a ? devagar * a.ritmo : 0) + (segundos - devagar) * RITMO);
  if (!turno || d.turno !== 'antes') return [];
  const horas: Record<Aviso, number> = { chama: turno.entra - LEMBRA, atrasou: turno.entra + TOLERA, perdeu: turno.sai - FECHANDO };
  const novos = (Object.keys(horas) as Aviso[]).filter((a) => d.minuto >= horas[a] && !d.avisos.includes(a));
  d.avisos.push(...novos);
  if (novos.includes('perdeu')) d.turno = 'perdido';
  return novos;
}

/** Dá para combinar outra coisa agora: depois do trabalho, na folga, com horas de sobra antes dele ou quando está claro que ele não vai. */
export function livre(d: Dia): boolean {
  if (d.turno !== 'antes') return d.turno !== 'dentro';
  const falta = horarioDe(d.n).turno!.entra - d.minuto;
  return falta > SOBRA || falta < -NAO_VEM;
}

/** Qual turno é o de hoje: os prontos na ordem, o de sexta só na sexta, e os por regra no resto. */
export function turnoDeHoje(d: Dia): { n: number; semente: number } {
  const sexta = (d.n - 1) % 7 === SEXTA;
  const falta = Array.from({ length: PRONTOS }, (_, i) => i + 1).filter((n) => !d.feitos.includes(n));
  const n = sexta && falta.includes(DE_SEXTA) && d.feitos.length >= 2 ? DE_SEXTA : falta.find((v) => v !== DE_SEXTA);
  return { n: n ?? PRONTOS + 1 + d.extras, semente: 1000 + d.n };
}

export interface PedidoDeTurno {
  /** De 1 a 5 são os prontos, na ordem; daí para cima, por regra. */
  n: number;
  semente: number;
  /** Minutos do jogo depois da hora de entrar. */
  atraso: number;
}

/** O que o restaurante conta quando o turno acaba. */
export interface ResultadoDoTurno {
  /** Reais. */
  gorjeta: number;
  /** O humor do patrão com o serviço, de -1 a 1. */
  humor: number;
  estrelas: 1 | 2 | 3;
  toques: number;
  /** Quantos carros passaram pela mão dele. */
  servicos: number;
}

/** Pega no trabalho. Chegar cedo não obriga a esperar: o relógio vai até a hora de abrir. Nulo se hoje não há turno a fazer. */
export function comecarTurno(d: Dia): PedidoDeTurno | null {
  const { turno } = horarioDe(d.n);
  if (!turno || d.turno !== 'antes') return null;
  d.atraso = Math.max(0, Math.floor(d.minuto - turno.entra));
  d.minuto = Math.max(d.minuto, turno.entra);
  d.turno = 'dentro';
  return { ...turnoDeHoje(d), atraso: d.atraso };
}

/** Saiu no meio (fechou a página, por exemplo): o turno volta a esperar por ele. */
export function largarTurno(d: Dia): void {
  if (d.turno === 'dentro') d.turno = 'antes';
}

/** Como o dono do restaurante se despede. A chave é a do banco de falas. */
export type Despedida = 'ivo.atraso' | 'ivo.raspao' | 'ivo.bom' | 'ivo.meio' | 'ivo.ruim';

export interface Acerto {
  diaria: number;
  gorjeta: number;
  /** Quanto muda a relação com o patrão. */
  ivo: number;
  fala: Despedida;
}

/** Fim do expediente: o dinheiro, a cara do patrão e a hora de sair. */
export function acabarTurno(d: Dia, r: ResultadoDoTurno): Acerto {
  const { n } = turnoDeHoje(d);
  if (n <= PRONTOS) d.feitos.push(n);
  else d.extras++;
  d.turno = 'feito';
  d.faltas = 0;
  d.minuto = Math.max(d.minuto, horarioDe(d.n).turno?.sai ?? 0);
  const atrasado = d.atraso > TOLERA;
  const ivo = Math.round(r.humor * 6) + (atrasado ? -Math.min(6, 2 + Math.floor(d.atraso / 30)) : 1);
  const fala = atrasado ? 'ivo.atraso' : r.toques > 1 ? 'ivo.raspao' : r.humor > 0.35 ? 'ivo.bom' : r.humor < -0.2 ? 'ivo.ruim' : 'ivo.meio';
  return { diaria: d.atraso > CORTA ? DIARIA / 2 : DIARIA, gorjeta: Math.round(r.gorjeta), ivo, fala };
}

/** Dorme e acorda no dia seguinte. Quem não trabalhou num dia de trabalho faltou: não ganha, e o patrão lembra. */
export function dormir(d: Dia): { faltou: boolean; ivo: number } {
  const faltou = d.turno === 'antes' || d.turno === 'perdido';
  if (faltou) d.faltas++;
  Object.assign(d, amanhecer(d.n + 1));
  return { faltou, ivo: faltou ? -Math.min(12, 4 + d.faltas * 2) : 0 };
}

const TURNOS_DO_DIA: readonly Dia['turno'][] = ['antes', 'dentro', 'feito', 'perdido', 'folga'];

/** Aceita só o que faz sentido; de uma versão mais velha ou de um dado estragado, começa na primeira segunda. */
export function limparDia(bruto: unknown): Dia {
  const novo = diaNovo();
  if (typeof bruto !== 'object' || bruto === null) return novo;
  const b = bruto as Partial<Dia>;
  const inteiro = (v: unknown, padrao: number, min: number) => (Number.isInteger(v) && (v as number) >= min ? (v as number) : padrao);
  const n = inteiro(b.n, 1, 1);
  const hoje = amanhecer(n);
  const minuto = typeof b.minuto === 'number' && Number.isFinite(b.minuto) ? Math.min(MADRUGADA, Math.max(hoje.minuto, b.minuto)) : hoje.minuto;
  const turno = TURNOS_DO_DIA.includes(b.turno!) && (b.turno === 'folga') === (hoje.turno === 'folga') ? b.turno! : hoje.turno;
  return {
    n, minuto, turno,
    feitos: [...new Set(Array.isArray(b.feitos) ? b.feitos : [])].filter((v) => Number.isInteger(v) && v >= 1 && v <= PRONTOS),
    extras: inteiro(b.extras, 0, 0), atraso: inteiro(b.atraso, 0, 0), faltas: inteiro(b.faltas, 0, 0),
    avisos: (Array.isArray(b.avisos) ? b.avisos : []).filter((a) => a === 'chama' || a === 'atrasou' || a === 'perdeu'),
  };
}
