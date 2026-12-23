import type { PerspectiveCamera } from 'three';
import type { Predio } from './formato';

type P2 = readonly [x: number, z: number];

/** Daqui para lá, em metros, um carro é um pontinho no fim da rua. */
const LONGE = 175;
/** Fora do quadro ainda há o espelho e a virada da câmera: até aqui, conta como visto. */
const DE_COSTAS = 48;
/** De perto ninguém surge, nem atrás de um muro. */
const PERTO = 24;
const FOLGA = 0.2;
/** Metade da largura de quem se procura, em metros: atrás da quina, o corpo inteiro tem de caber. */
const CORPO = 0.4;
/** A parede a menos disto do ponto não conta: é a que está atrás dele, e o contorno pode avançar um palmo na calçada. */
const ENCOSTADO = 1;
const TRECHO = 45;

/** O que quem joga pode estar vendo da cidade: carro e gente só surgem e somem onde ela diz que não se vê. */
export class Visao {
  private x = 0;
  private z = 0;
  private rumo = 0;
  private meia = 1;

  constructor(private readonly predios: (x: number, z: number, raio: number) => readonly Predio[]) {}

  /** Uma vez por quadro. */
  olhar(camera: PerspectiveCamera): void {
    const m = camera.matrixWorld.elements;
    this.apontar(m[12]!, m[14]!, Math.atan2(-m[8]!, -m[10]!), Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect));
  }

  /** `meia` é metade da abertura, em radianos. */
  apontar(x: number, z: number, rumo: number, meia: number): void {
    Object.assign(this, { x, z, rumo, meia });
  }

  escondido = (x: number, z: number): boolean => {
    const [dx, dz] = [x - this.x, z - this.z];
    const longe = Math.hypot(dx, dz);
    if (longe > LONGE) return true;
    if (longe < PERTO) return false;
    const giro = Math.abs(Math.atan2(Math.sin(Math.atan2(dx, dz) - this.rumo), Math.cos(Math.atan2(dx, dz) - this.rumo)));
    return (giro > this.meia + FOLGA && longe > DE_COSTAS) || [-CORPO, CORPO].every((l) => this.tapado(x + (dz / longe) * l, z - (dx / longe) * l));
  };

  /** Há uma parede entre quem joga e este ponto? */
  private tapado(x: number, z: number): boolean {
    const longe = Math.hypot(x - this.x, z - this.z);
    const [ux, uz] = [(x - this.x) / longe, (z - this.z) / longe];
    // a linha de vista cruza esta parede? `ao` é quanto se anda por ela até o canto, e `de` quanto o canto fica para o lado
    const cruza = ([ax, az]: P2, [bx, bz]: P2): boolean => {
      const [deA, deB] = [(ax - this.x) * uz - (az - this.z) * ux, (bx - this.x) * uz - (bz - this.z) * ux];
      if (deA > 0 === deB > 0) return false;
      const [aoA, aoB] = [(ax - this.x) * ux + (az - this.z) * uz, (bx - this.x) * ux + (bz - this.z) * uz];
      const s = aoA + ((aoB - aoA) * deA) / (deA - deB);
      return s > 0 && s < longe - ENCOSTADO;
    };
    for (let a = 0; a < longe; a += TRECHO) {
      const m = (a + Math.min(longe, a + TRECHO)) / 2;
      const perto = this.predios(this.x + ux * m, this.z + uz * m, TRECHO / 2 + 12);
      if (perto.some(({ contorno: c }) => c.some((p, i) => cruza(p, c[(i + 1) % c.length]!)))) return true;
    }
    return false;
  }
}
