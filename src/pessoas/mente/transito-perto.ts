import type { FichaCarro } from '../../carros';
import type { V3 } from '../../fisica/matematica';
import { type Forma2, distancia, formaDoCarro } from './plano';
import type { Travessia } from './rede';

/** Um carro que se mexe (ou pode se mexer), como quem está a pé o vê. */
export interface CarroVisto {
  forma: Forma2 & { tipo: 'caixa' };
  vx: number;
  vz: number;
  /** Alguém para o trânsito ali com a mão: ninguém dá a volta nem vai embora, espera. */
  segura?: true;
  /** As luzes que quem vem atrás enxerga: a de ré, o pisca-alerta e a seta, 1 para a esquerda. */
  re?: boolean;
  seta?: -1 | 0 | 1;
  alerta?: boolean;
}

/** Um carro da física, visto por quem anda na rua. */
export const carroNaRua = (f: FichaCarro, [x, , z]: V3, rumo: number, v: number): CarroVisto => ({ forma: formaDoCarro(f, x, z, rumo), vx: Math.sin(rumo) * v, vz: Math.cos(rumo) * v });

export const velocidade = (c: CarroVisto): number => Math.hypot(c.vx, c.vz);

/** Onde o carro vai estar daqui a `t` segundos, se seguir assim. */
export const daqui = (c: CarroVisto, t: number): Forma2 => ({ ...c.forma, x: c.forma.x + c.vx * t, z: c.forma.z + c.vz * t });

export interface Aproximacao {
  /** Menor distância entre os dois nos próximos instantes. */
  d: number;
  /** Em quantos segundos. */
  t: number;
}

const INSTANTES = [0, 0.15, 0.3, 0.45, 0.6, 0.8, 1, 1.25, 1.5, 1.8, 2.2] as const;

/** Quão perto o carro vai passar de quem anda assim. Para na primeira vez em que encosta. */
export function aproximar(c: CarroVisto, x: number, z: number, vx: number, vz: number, raio: number): Aproximacao {
  let melhor: Aproximacao = { d: Infinity, t: 0 };
  for (const t of INSTANTES) {
    const d = distancia(daqui(c, t), x + vx * t, z + vz * t).d - raio;
    if (d < melhor.d - 0.01) melhor = { d, t };
    if (d <= 0) break;
  }
  return melhor;
}

/** A parte da faixa que fica na pista, com uma folga para os lados. */
export function areaDaFaixa(t: Travessia, folga = 0.35): Forma2 & { tipo: 'caixa' } {
  const [a, b] = t.pontos;
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
  return { tipo: 'caixa', x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, rumo: Math.atan2(b[0] - a[0], b[2] - a[2]), hx: t.largura / 2 + folga, hz: Math.max(0.5, l / 2 - 0.5) };
}

/** Pontos do contorno do carro, para saber se ele está em cima de uma área. */
function beiras(f: Forma2 & { tipo: 'caixa' }): [number, number][] {
  const [s, c] = [Math.sin(f.rumo), Math.cos(f.rumo)];
  const saida: [number, number][] = [];
  for (const q of [-1, -0.5, 0, 0.5, 1]) for (const l of [-1, 0, 1]) saida.push([f.x + s * f.hz * q + c * f.hx * l, f.z + c * f.hz * q - s * f.hx * l]);
  return saida;
}

/** Do meio da forma até o ponto mais longe dela. */
const alcance = (f: Forma2): number => (f.tipo === 'circulo' ? f.r : Math.hypot(f.hx, f.hz));

/** Dois carros a menos de `folga` metros um do outro? */
export const encostados = (a: Forma2 & { tipo: 'caixa' }, b: Forma2, folga = 0.25): boolean =>
  Math.hypot(a.x - b.x, a.z - b.z) < alcance(a) + alcance(b) + folga && (beiras(a).some(([x, z]) => distancia(b, x, z).d < folga) || (b.tipo === 'caixa' && beiras(b).some(([x, z]) => distancia(a, x, z).d < folga)));

export const emCima = (c: CarroVisto, area: Forma2, t = 0): boolean => beiras(c.forma).some(([x, z]) => distancia(area, x + c.vx * t, z + c.vz * t).d < 0);

export type Vez = 'livre' | 'carro' | 'parado em cima';

/**
 * Dá para atravessar agora? Precisa de `tempo` segundos na faixa. Quem vem devagar está deixando passar:
 * basta não chegar nos próximos dois segundos e meio.
 */
export function vezDeAtravessar(t: Travessia, tempo: number, carros: readonly CarroVisto[]): { vez: Vez; carro: CarroVisto | null } {
  const area = areaDaFaixa(t);
  let emCimaDela: CarroVisto | null = null;
  for (const c of carros) {
    const v = velocidade(c);
    const [dx, dz] = [area.x - c.forma.x, area.z - c.forma.z];
    const longe = Math.hypot(dx, dz);
    const toca = alcance(area) + alcance(c.forma);
    if (longe > 12 + v * tempo) continue;
    if (v < 0.35) {
      if (longe < toca && emCima(c, area)) emCimaDela = c;
      continue;
    }
    // só nos instantes em que ele passa perto dela é que vale medir direito
    const [quando, falta] = [(dx * c.vx + dz * c.vz) / (v * v), toca / v];
    const ate = Math.min(v < 2.2 ? 2.5 : tempo, quando + falta);
    for (let q = Math.max(0, Math.floor((quando - falta) * 4) / 4); q <= ate; q += 0.25) if (emCima(c, area, q)) return { vez: 'carro', carro: c };
  }
  return emCimaDela ? { vez: 'parado em cima', carro: emCimaDela } : { vez: 'livre', carro: null };
}
