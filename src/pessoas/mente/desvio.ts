import { type Forma2, distancia } from './plano';
import { type CarroVisto, daqui, velocidade } from './transito-perto';

/** Outra pessoa andando por perto. */
export interface Vizinho {
  x: number;
  z: number;
  vx: number;
  vz: number;
  raio: number;
}

export interface Quadro {
  x: number;
  z: number;
  raio: number;
  /** Para onde e com que pressa gostaria de ir. */
  querX: number;
  querZ: number;
  /** O que escolheu da última vez, para não ficar mudando de ideia. */
  vx: number;
  vz: number;
  /** Tem de sair da frente de um carro: vale correr e pisar onde não devia. */
  perigo: boolean;
  /** Está empacada: de 0 a 1, aceita passar mais apertado e pisar para fora da calçada. */
  aflicao: number;
  parados: readonly Forma2[];
  vizinhos: readonly Vizinho[];
  carros: readonly CarroVisto[];
  /** Quanto custa estar neste ponto por sair do caminho, de 0 (na calçada) em diante. */
  fora(x: number, z: number): number;
}

const INSTANTES = [0.2, 0.45, 0.75, 1.1, 1.5, 2] as const;
const ANGULOS = [0, -0.22, 0.24, -0.48, 0.52, -0.8, 0.86, -1.2, 1.28, -1.7, 1.8, 2.5, -2.5, Math.PI] as const;

/** Custo de passar a `d` metros de alguma coisa daqui a `t` segundos. */
const aperto = (d: number, folga: number, t: number): number => {
  if (d >= folga) return 0;
  const perto = 1 - t / 2.6;
  return d < 0.02 ? 4 * perto + 1.5 : (1 - d / folga) * 0.9 * perto;
};

function custo(q: Quadro, vx: number, vz: number, bom: number): number {
  let c = (Math.hypot(vx - q.querX, vz - q.querZ) / bom) * (q.perigo ? 0.18 : 1 + (vx || vz ? 0 : q.aflicao * 1.5)) + (Math.hypot(vx - q.vx, vz - q.vz) / bom) * 0.12;
  for (const t of INSTANTES) {
    const [x, z] = [q.x + vx * t, q.z + vz * t];
    let pior = 0;
    for (const f of q.parados) pior = Math.max(pior, aperto(distancia(f, x, z).d - q.raio, 0.22, t));
    for (const o of q.vizinhos) pior = Math.max(pior, aperto(Math.hypot(x - o.x - o.vx * t, z - o.z - o.vz * t) - q.raio - o.raio, 0.38 - 0.28 * q.aflicao, t) * 0.8);
    for (const k of q.carros) {
      const v = velocidade(k);
      pior = Math.max(pior, aperto(distancia(daqui(k, t), x, z).d - q.raio, 0.3 + Math.min(0.9, v * 0.16), t) * (1 + Math.min(2.5, v)));
    }
    c += pior;
  }
  return c + (q.fora(q.x + vx * 0.5, q.z + vz * 0.5) + q.fora(q.x + vx * 1.1, q.z + vz * 1.1)) * (q.perigo ? 0.12 : 1 - 0.7 * q.aflicao);
}

/** Escolhe o melhor passo entre algumas direções e velocidades. É o que faz a pessoa contornar poste, gente e carro. */
export function desviar(q: Quadro): { vx: number; vz: number } {
  const quer = Math.hypot(q.querX, q.querZ);
  const bom = Math.max(quer, 1);
  const base = quer > 0.05 ? Math.atan2(q.querX, q.querZ) : Math.atan2(q.vx, q.vz);
  const ritmos = q.perigo ? [3.3, 2, quer] : quer > 0.05 ? [quer, quer * 0.5] : [0.7];
  let melhor = { vx: 0, vz: 0 };
  let menor = custo(q, 0, 0, bom);
  for (const a of ANGULOS) {
    const [s, c] = [Math.sin(base + a), Math.cos(base + a)];
    for (const r of ritmos) {
      if (r < 0.05) continue;
      const k = custo(q, s * r, c * r, bom);
      if (k < menor - 1e-9) [menor, melhor] = [k, { vx: s * r, vz: c * r }];
    }
  }
  return melhor;
}
