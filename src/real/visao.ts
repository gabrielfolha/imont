import type { PerspectiveCamera } from 'three';
import { dentroDoContorno } from './consulta';
import type { Predio } from './formato';

/** Daqui para lá, em metros, um carro é um pontinho no fim da rua. */
const LONGE = 175;
/** Fora do quadro ainda há o espelho e a virada da câmera: até aqui, conta como visto. */
const DE_COSTAS = 48;
/** De perto ninguém surge, nem atrás de um muro. */
const PERTO = 24;
const FOLGA = 0.2;
/** Passo de quem procura um prédio no meio do caminho; nenhum tem menos do que isto de fundo. */
const PASSO = 3;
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
    return (giro > this.meia + FOLGA && longe > DE_COSTAS) || this.tapado(dx / longe, dz / longe, longe);
  };

  /** Há um prédio inteiro no meio do caminho? */
  private tapado(ux: number, uz: number, longe: number): boolean {
    for (let a = 0; a < longe; a += TRECHO) {
      const b = Math.min(longe, a + TRECHO);
      const m = (a + b) / 2;
      const perto = this.predios(this.x + ux * m, this.z + uz * m, TRECHO / 2 + 12);
      for (let s = a; perto.length && s < b; s += PASSO) {
        const [px, pz] = [this.x + ux * s, this.z + uz * s];
        if (perto.some((p) => dentroDoContorno(px, pz, p.contorno))) return true;
      }
    }
    return false;
  }
}
