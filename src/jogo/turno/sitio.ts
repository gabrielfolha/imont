import { type V3, rumoDe } from '../../fisica/matematica';
import type { CarroDaRua } from '../../fisica/frota';
import { mapaDe } from '../../lugares/mapas';
import { type Frente, NA_PITANGUEIRA, ehRestaurante } from '../../lugares/restaurante/frente';
import type { Mapa } from '../../mapa/mapa';
import type { Vaga } from '../../mapa/missoes';
import { type Lugar3D, NO_LUGAR, levar, levarArea, levarPose, trazer } from '../../mapa/pedaco';
import type { Pose } from '../../mapa/vaga';
import type { Territorio } from '../palco';

/** O chão em volta e o lote assentado nele: a rua de desenho ou a cidade. */
export type Solo = Pick<Territorio, 'pecas' | 'altura' | 'rodavel'>;

/**
 * Onde o restaurante está assentado. O turno inteiro pensa nas coordenadas do restaurante, esteja ele onde e virado como
 * estiver; é só por aqui que se passa delas para as do mundo e de volta.
 */
export class Sitio<M extends Solo = Solo> {
  /** A calçada e a rua diante da porta. */
  readonly frente: Frente;

  constructor(readonly mapa: M, readonly lugar: Lugar3D = NO_LUGAR) {
    this.frente = mapa.pecas.map((p) => p.pedaco).find(ehRestaurante)?.frente ?? NA_PITANGUEIRA;
  }

  /** Do restaurante para o mundo. */
  levar<T extends Pose>(p: T): T {
    return levarPose(this.lugar, p);
  }

  ponto([x, z]: readonly [number, number]): [x: number, z: number] {
    const p = levar(this.lugar, [x, 0, z]);
    return [p[0], p[2]];
  }

  area(a: Vaga): Vaga {
    return this.lugar === NO_LUGAR ? a : levarArea(this.lugar, a);
  }

  /** Do mundo para o restaurante. */
  trazer(p: Pose): Pose {
    const { lugar } = this;
    if (lugar === NO_LUGAR) return p;
    const [x, z] = trazer(lugar, p.x, p.z);
    return { x, z, rumo: p.rumo - lugar.rumo, ...(p.y !== undefined && { y: p.y - lugar.y }) };
  }

  /** Onde este carro está, visto do restaurante. */
  poseDe({ objeto: { pos, rot } }: Pick<CarroDaRua, 'objeto'>): Pose {
    return this.trazer({ x: pos[0], z: pos[2], y: pos[1], rumo: rumoDe(rot) });
  }

  /** O pneu roda aqui sem subir em guia? */
  rodavel(x: number, z: number, y?: number): boolean {
    const [mx, mz] = this.ponto([x, z]);
    return this.mapa.rodavel(mx, mz, y === undefined ? undefined : y + this.lugar.y);
  }

  /** O ponto do mundo, com altura, em cima do chão que há ali. */
  noChao({ x, z, y }: Pose, acima = 0): V3 {
    const [mx, mz] = this.ponto([x, z]);
    return [mx, this.mapa.altura(mx, mz, y === undefined ? undefined : y + this.lugar.y) + acima, mz];
  }
}

/** O restaurante no lugar em que foi desenhado: é nele que se fazem as contas de quem passa por onde. */
let desenho: Sitio<Mapa> | null = null;
export const noDesenho = (): Sitio<Mapa> => (desenho ??= new Sitio(mapaDe('restaurante')));
