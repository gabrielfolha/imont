import type { Pose } from '../../mapa/vaga';

/** Um carro da rua parado há tanto tempo (s) é obstáculo: enguiçou, bateu, estacionou ou está na fila do sinal. Quem vem de longe já troca de linha. */
const PARADO = 1.5;
/** Andou menos que isto (m) desde que se olhou, está parado. */
const NO_LUGAR = 0.15;
/** Meias medidas de um carro do trânsito, com uma folga, em metros. */
const [MEIO_COMPRIDO, MEIA_LARGURA] = [2.4, 1];

/** Quem, no trânsito, está andando e quem virou obstáculo. O turno só recebe do trânsito onde cada um está. */
export class Encalhados {
  private vistos: readonly { onde: Pose; ha: number }[] = [];

  olhar(dt: number, naRua: readonly Pose[]): void {
    this.vistos = naRua.map((p) => {
      const o = this.vistos.find(({ onde }) => Math.hypot(onde.x - p.x, onde.z - p.z) < NO_LUGAR);
      return o ? { onde: o.onde, ha: o.ha + dt } : { onde: { ...p }, ha: 0 };
    });
  }

  get parados(): Pose[] {
    return this.vistos.filter((v) => v.ha >= PARADO).map((v) => v.onde);
  }

  get andando(): Pose[] {
    return this.vistos.filter((v) => v.ha < PARADO).map((v) => v.onde);
  }
}

/** O carro visto de cima, no mundo. */
export function contornoDaPose({ x, z, rumo }: Pose): [x: number, z: number][] {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  return ([[1, 1], [1, -1], [-1, -1], [-1, 1]] as const).map(([f, l]) => [x + s * f * MEIO_COMPRIDO + c * l * MEIA_LARGURA, z + c * f * MEIO_COMPRIDO - s * l * MEIA_LARGURA]);
}
