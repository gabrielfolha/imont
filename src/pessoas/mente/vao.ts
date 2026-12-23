import { ABERTURA, ABERTURA_MINIMA, type MedidasDaCabine, lugarDaPorta } from '../embarque';
import type { LadoCarro } from '../portas';
import { type Forma2, distancia } from './plano';

/** Onde o carro está, visto de cima. */
export interface NoMapa {
  x: number;
  z: number;
  rumo: number;
}

/** Um ponto do carro no mapa. */
export const noMapa = (c: NoMapa, x: number, z: number): [number, number] => {
  const [s, k] = [Math.sin(c.rumo), Math.cos(c.rumo)];
  return [c.x + x * k + z * s, c.z - x * s + z * k];
};

/** Um ponto do mapa no carro. */
export const noCarro = (c: NoMapa, x: number, z: number): [number, number] => {
  const [s, k] = [Math.sin(c.rumo), Math.cos(c.rumo)];
  const [dx, dz] = [x - c.x, z - c.z];
  return [dx * k - dz * s, dx * s + dz * k];
};

export interface Vao {
  lado: LadoCarro;
  /** Espaço livre ao lado da lata, em metros. */
  folga: number;
  /** Até onde a porta abre sem encostar em nada, em radianos. */
  abre: number;
  /** Onde ficar de pé para abrir, no mapa. */
  x: number;
  z: number;
  rumo: number;
}

/** Meio corpo de lado mais um dedo. */
const CORPO = 0.24;
const longeDe = (parados: readonly Forma2[], [x, z]: [number, number]): number => Math.min(9, ...parados.map((f) => distancia(f, x, z).d));

/** O espaço para abrir a porta deste lado e passar por ela; nulo se não dá. */
export function vaoDaPorta(c: MedidasDaCabine, lado: LadoCarro, carro: NoMapa, parados: readonly Forma2[]): Vao | null {
  const s = lado === 'E' ? 1 : -1;
  let folga = 1.4;
  for (const z of [c.tras - 0.25, c.tras, c.tras + 0.3, c.tras + 0.6]) {
    for (let d = 0.04; d < folga; d += 0.04) if (longeDe(parados, noMapa(carro, s * (c.lata + d), z)) < 0.03) folga = d;
  }
  if (folga < 0.47) return null;
  const tamanho = c.dobradica.z - c.tras;
  let abre = 0;
  for (let a = 0.04; a <= ABERTURA + 1e-6; a += 0.04) {
    const cabe = [0.35, 0.55, 0.75, 0.9, 1].every((k) => longeDe(parados, noMapa(carro, s * (c.dobradica.x + Math.sin(a) * tamanho * k), c.dobradica.z - Math.cos(a) * tamanho * k)) > 0.035);
    if (!cabe) break;
    abre = a;
  }
  if (abre < ABERTURA_MINIMA) return null;
  const l = lugarDaPorta(c, lado, folga);
  const [x, z] = noMapa(carro, l.x, l.z);
  if (longeDe(parados, [x, z]) < CORPO) return null;
  return { lado, folga, abre, x, z, rumo: carro.rumo + l.rumo };
}

/** Caminho a pé até um ponto do lado do carro, dando a volta nele se ele estiver no meio. */
export function darAVolta(forma: Forma2 & { tipo: 'caixa' }, de: [number, number], ate: [number, number]): [number, number][] {
  const cruza = (a: [number, number], b: [number, number]) => {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.1);
    for (let i = 1; i < n; i++) if (distancia(forma, a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n).d < 0.2) return true;
    return false;
  };
  if (!cruza(de, ate)) return [ate];
  const F = 0.42;
  const [s, k] = [Math.sin(forma.rumo), Math.cos(forma.rumo)];
  const cantos = ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([l, q]): [number, number] => {
    const [x, z] = [l * (forma.hx + F), q * (forma.hz + F)];
    return [forma.x + x * k + z * s, forma.z - x * s + z * k];
  });
  let melhor: [number, number][] = [ate];
  let menor = Infinity;
  const medir = (pontos: [number, number][]) => {
    let t = 0;
    let p = de;
    for (const q of pontos) {
      if (cruza(p, q)) return;
      t += Math.hypot(q[0] - p[0], q[1] - p[1]);
      p = q;
    }
    if (t < menor) [menor, melhor] = [t, pontos];
  };
  cantos.forEach((a, i) => {
    medir([a, ate]);
    medir([a, cantos[(i + 1) % 4]!, ate]);
    medir([a, cantos[(i + 3) % 4]!, ate]);
  });
  return melhor;
}
