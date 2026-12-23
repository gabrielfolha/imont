import { menorAngulo } from '../pessoas/anim/passos';
import type { Pessoa } from '../pessoas/mente/pessoa';
import { Trajeto } from '../pessoas/mente/rede';
import type { Porta } from '../real/portas';
import type { P2 } from '../transito/linha';

/*
 * O que uma pessoa faz, em ordem, escrito como se conta: cada função para no `yield` e continua no passo seguinte.
 * Quem chama passa os segundos do passo em `relogio.dt`.
 */
export type Roteiro<T = void> = Generator<void, T, void>;
export interface Relogio {
  dt: number;
  /** O passo é o da própria multidão: o desenho desliza de um para o outro. */
  daMultidao?: true;
}

export function* esperar(r: Relogio, segundos: number): Roteiro {
  for (let t = 0; t < segundos; t += r.dt) yield;
}

/** Derrubada ou sacudindo a roupa: nada do roteiro anda antes de ela estar de pé. */
export const ocupada = (p: Pessoa): boolean => !!p.caida || (p.manca > 0 && p.gesticulando);

/** Vai por um caminho, contado de novo se alguma coisa a tirar dele. Devolve se chegou. */
export function* seguir(p: Pessoa, caminho: () => Trajeto | null, vezes = 5): Roteiro<boolean> {
  for (let i = 0; i < vezes; i++) {
    while (ocupada(p)) yield;
    const t = caminho();
    if (!t) return false;
    p.guia = 'mente';
    p.seguir(t);
    while (p.trajeto === t && !p.caida && p.empacada < 9) yield;
    if (p.trajeto === null && !p.caida) {
      const [x, , z] = t.pontos.at(-1)!;
      if (Math.hypot(x - p.x, z - p.z) < 1.4) return true;
    }
    p.trajeto = null;
  }
  return false;
}

/** Vai reto por estes pontos, sem desviar de nada: por uma porta, entre dois carros parados. */
export function* reto(r: Relogio, p: Pessoa, pontos: readonly P2[]): Roteiro {
  for (const [i, [x, z]] of pontos.entries()) {
    const ultimo = i === pontos.length - 1;
    for (;;) {
      if (ocupada(p)) {
        yield;
        continue;
      }
      p.guia = 'cena';
      p.trajeto = p.parada = null;
      const [dx, dz] = [x - p.x, z - p.z];
      const d = Math.hypot(dx, dz);
      if (d < (ultimo ? 0.06 : 0.3)) break;
      const quer = ultimo ? Math.min(p.ritmo, 0.25 + d * 2.6) : p.ritmo;
      const v = Math.min(quer, Math.hypot(p.vx, p.vz) + 4 * r.dt);
      const anda = Math.min(d, v * r.dt);
      Object.assign(p, { vx: (dx / d) * v, vz: (dz / d) * v, x: p.x + (dx / d) * anda, z: p.z + (dz / d) * anda });
      const falta = menorAngulo(Math.atan2(dx, dz) - p.rumo);
      if (d > 0.12) p.rumo = menorAngulo(p.rumo + Math.sign(falta) * Math.min(Math.abs(falta), 6 * r.dt));
      if (!r.daMultidao) Object.assign(p.antes, { x: p.x, z: p.z, rumo: p.rumo });
      yield;
    }
  }
  p.vx = p.vz = 0;
}

/** Vira o corpo sem sair do lugar. */
export function* virar(r: Relogio, p: Pessoa, rumo: number): Roteiro {
  p.guia = 'cena';
  for (let falta = 1; Math.abs(falta) > 0.02 && !p.caida;) {
    falta = menorAngulo(rumo - p.rumo);
    p.rumo = menorAngulo(p.rumo + Math.sign(falta) * Math.min(Math.abs(falta), 3.4 * r.dt));
    yield;
  }
}

/** Mais longe que isto do meio da calçada, em metros, a porta fica para dentro do lote. */
export const PERTO_DA_CALCADA = 3.5;

/** Um passo para dentro da porta. */
export const paraDentro = (p: Porta): P2 => [p.x - Math.sin(p.rumo) * 0.9, p.z - Math.cos(p.rumo) * 0.9];

/** Sai de vista: entrou numa porta. */
export function sumir(p: Pessoa): void {
  p.largar(1e4 + p.id * 10, 1e4, 0);
  p.guia = 'fora';
  p.paciencia = null;
}

/** Junta dois caminhos num só: o segundo começa onde o primeiro acaba. */
export function emendar(a: Trajeto, b: Trajeto): Trajeto {
  const pontos = [...a.pontos, ...b.pontos];
  const de = new Trajeto(pontos, []).total - b.total;
  return new Trajeto(pontos, [...a.trechos, { s0: a.total, s1: de, meia: 0.4, travessia: null }, ...b.trechos.map((t) => ({ ...t, s0: t.s0 + de, s1: t.s1 + de }))]);
}
