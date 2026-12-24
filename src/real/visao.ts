import type { PerspectiveCamera } from 'three';
import type { Predio } from './formato';
import { alturaPredio } from './predios';

type P2 = readonly [x: number, z: number];

/** Daqui para lá, em metros, um carro é um pontinho no fim da rua. */
const LONGE = 175;
/** Fora do quadro ainda há o espelho e a virada da câmera: até aqui, conta como visto. */
const DE_COSTAS = 48;
/** Quem está parado há muito tempo some mais de perto: só o espelho o via, e ele não se mexia. */
const NO_ESPELHO = 20;
/** De perto ninguém surge, nem atrás de um muro. */
const PERTO = 24;
const FOLGA = 0.2;
/** Metade da largura de quem se procura, em metros: atrás da quina, o corpo inteiro tem de caber. */
const CORPO = 0.4;
/** A parede a menos disto do ponto não conta: é a que está atrás dele, e o contorno pode avançar um palmo na calçada. */
const ENCOSTADO = 1;
const TRECHO = 45;
/** Do chão até os olhos de quem joga, quando não há câmera, e até o alto de quem não pode ser visto. */
const [OLHOS, CABECA] = [2.2, 1.8];

/** O que quem joga pode estar vendo da cidade: carro e gente só surgem e somem onde ela diz que não se vê. */
export class Visao {
  private x = 0;
  private z = 0;
  private y = OLHOS;
  private rumo = 0;
  private meia = 1;
  /** Quem mais está olhando para esta rua: em sala, o que surge ou some não pode ser visto por nenhum deles. */
  outros: readonly Visao[] = [];

  /** `chao` é a altura do chão: do alto de um morro se vê a rua de baixo por cima das casas. */
  constructor(private readonly predios: (x: number, z: number, raio: number) => readonly Predio[], private readonly chao: (x: number, z: number) => number) {}

  /** Uma vez por quadro. */
  olhar(camera: PerspectiveCamera): void {
    const m = camera.matrixWorld.elements;
    this.apontar(m[12]!, m[14]!, Math.atan2(-m[8]!, -m[10]!), Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect), m[13]!);
  }

  /** `meia` é metade da abertura, em radianos; `y`, a altura dos olhos. */
  apontar(x: number, z: number, rumo: number, meia: number, y = this.chao(x, z) + OLHOS): void {
    Object.assign(this, { x, y, z, rumo, meia });
  }

  /** Outros olhos na mesma cidade. */
  outra(): Visao {
    return new Visao(this.predios, this.chao);
  }

  escondido = (x: number, z: number): boolean => this.naoVe(x, z) && this.outros.every((o) => o.naoVe(x, z));

  /** O mesmo só daqui, seja lá o que os outros vejam. */
  naoVe(x: number, z: number): boolean {
    const [dx, dz] = [x - this.x, z - this.z];
    const longe = Math.hypot(dx, dz);
    if (longe > LONGE) return true;
    if (longe < PERTO) return false;
    return (this.giro(dx, dz) > this.meia + FOLGA && longe > DE_COSTAS) || [-CORPO, CORPO].every((l) => this.tapado(x + (dz / longe) * l, z - (dx / longe) * l));
  }

  /** Está fora do quadro, ainda que no espelho, ou atrás de uma parede? */
  foraDaTela = (x: number, z: number): boolean => this.foraDaDaqui(x, z) && this.outros.every((o) => o.foraDaDaqui(x, z));

  private foraDaDaqui(x: number, z: number): boolean {
    const [dx, dz] = [x - this.x, z - this.z];
    const longe = Math.hypot(dx, dz);
    return longe > NO_ESPELHO && (this.giro(dx, dz) > this.meia + FOLGA || this.naoVe(x, z));
  }

  /** Quanto a câmera teria de virar para olhar nesta direção, em radianos. */
  private giro(dx: number, dz: number): number {
    const a = Math.atan2(dx, dz) - this.rumo;
    return Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
  }

  /** Há uma parede entre quem joga e este ponto, mais alta do que a linha de vista? */
  private tapado(x: number, z: number): boolean {
    const longe = Math.hypot(x - this.x, z - this.z);
    const [ux, uz] = [(x - this.x) / longe, (z - this.z) / longe];
    let alvo: number | null = null;
    // a linha de vista passa por cima deste topo, a `s` metros daqui?
    const porCima = (s: number, topo: number): boolean => this.y + (((alvo ??= this.chao(x, z) + CABECA) - this.y) * s) / longe > topo;
    // a linha de vista para nesta parede? `ao` é quanto se anda por ela até o canto, e `de` quanto o canto fica para o lado
    const para = ([ax, az]: P2, [bx, bz]: P2, topo: number): boolean => {
      const [deA, deB] = [(ax - this.x) * uz - (az - this.z) * ux, (bx - this.x) * uz - (bz - this.z) * ux];
      if (deA > 0 === deB > 0) return false;
      const [aoA, aoB] = [(ax - this.x) * ux + (az - this.z) * uz, (bx - this.x) * ux + (bz - this.z) * uz];
      const s = aoA + ((aoB - aoA) * deA) / (deA - deB);
      return s > 0 && s < longe - ENCOSTADO && !porCima(s, topo);
    };
    for (let a = 0; a < longe; a += TRECHO) {
      const m = (a + Math.min(longe, a + TRECHO)) / 2;
      const perto = this.predios(this.x + ux * m, this.z + uz * m, TRECHO / 2 + 12);
      // um terreno baldio só tem o muro da frente: não tapa nada
      if (perto.some((q) => q.uso !== 'terreno' && q.contorno.some((p, i) => para(p, q.contorno[(i + 1) % q.contorno.length]!, q.yFrente + alturaPredio(q))))) return true;
    }
    return false;
  }
}
