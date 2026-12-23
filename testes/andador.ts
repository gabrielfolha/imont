import type { FichaCarro } from '../src/carros';
import { type Objeto, SEM_GIRO } from '../src/mapa/objetos';
import type { ComandoAPe } from '../src/pessoas/andante';
import { caminhos } from '../src/planejador/busca';
import { Colisao } from '../src/planejador/colisao';
import type { Vivo } from './motorista';

/** O que quem anda enxerga. */
export interface Calcada {
  readonly aqui: { x: number; z: number; rapidez: number };
  /** Os carros parados e o que mais fecha a passagem. */
  parados(): readonly Objeto[];
  vivos(): Vivo[];
  /** Dá para pisar: calçada ou rua, fora dos lotes. */
  pisavel(x: number, z: number): boolean;
  altura(x: number, z: number): number;
  readonly ficha: FichaCarro;
}

/** Meia largura de uma pessoa com folga, em metros. */
const CORPO = 0.36;
/** De quantos em quantos segundos olha de novo o caminho todo: o trânsito para e anda. */
const OLHA = 1.5;
const RUMOS = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);

/** Alguém que vai a pé até um ponto, por fora dos carros e das casas, só com as teclas de andar e o giro da câmera. */
export class Andador {
  /** Para onde a câmera deve olhar: W anda para lá. */
  rumo = 0;
  metros = 0;
  private ate!: (p: { x: number; z: number; rumo: number }) => number;
  private espera = 0;
  private olhou = 0;
  private preso = 0;
  private deLado = 0;
  private lado: 1 | -1 = 1;
  private antes: { x: number; z: number };

  constructor(private readonly rua: Calcada, private readonly alvo: { x: number; z: number }) {
    this.antes = rua.aqui;
    this.olhar();
  }

  get falta(): number {
    const { x, z } = this.rua.aqui;
    return Math.hypot(this.alvo.x - x, this.alvo.z - z);
  }

  /** O mapa do chão livre, com o que há ali agora: os carros parados na guia e os do trânsito que não andam. */
  private olhar(): void {
    const { rua, alvo } = this;
    this.olhou = OLHA;
    const fila = rua.vivos().filter((v) => !v.daGuia && v.raio > 0.6 && Math.hypot(v.vx, v.vz) < 0.3)
      .map(({ x, z, raio }): Objeto => ({ nome: 'cone', forma: { tipo: 'cilindro', raio, altura: 1.5 }, pos: [x, rua.altura(x, z) + 0.75, z], rot: SEM_GIRO }));
    for (const mais of fila.length ? [fila, []] : [[]]) {
      const planta = new Colisao(rua.ficha, [...rua.parados(), ...mais], { altura: (x, z) => rua.altura(x, z), rodavel: (x, z) => rua.pisavel(x, z) });
      this.ate = caminhos(planta, { ...alvo, rumo: 0 }, { ...rua.aqui, rumo: 0 }, CORPO);
      // cercado pela fila, ou com ela em cima de onde vai: segue como se ela fosse andar
      if (this.haPasso) return;
    }
  }

  private get haPasso(): boolean {
    const { x, z } = this.rua.aqui;
    return RUMOS.some((r) => Number.isFinite(this.ate({ x: x + Math.sin(r) * 0.6, z: z + Math.cos(r) * 0.6, rumo: 0 })));
  }

  /** `dt` são os segundos do jogo desde a última vez. */
  comando(dt: number): ComandoAPe {
    const { x, z, rapidez } = this.rua.aqui;
    this.metros += Math.hypot(x - this.antes.x, z - this.antes.z);
    this.antes = { x, z };
    if ((this.espera -= dt) <= 0) {
      this.espera = 0.12;
      if ((this.olhou -= 0.12) <= 0) this.olhar();
      this.apontar(x, z);
    }
    if (this.vemCarro(x, z)) return { frente: 0, lado: 0, correr: false };
    if ((this.deLado -= dt) > 0) return { frente: 0.25, lado: this.lado, correr: false };
    this.preso = rapidez < 0.25 ? this.preso + dt : 0;
    if (this.preso > 0.9) {
      // um poste, uma lixeira ou alguém: passo para o lado, uma vez para cada um
      [this.preso, this.deLado, this.lado] = [0, 0.7, this.lado === 1 ? -1 : 1];
      this.olhar();
    }
    return { frente: 1, lado: 0, correr: this.falta > 14 };
  }

  private apontar(x: number, z: number): void {
    const { alvo } = this;
    const direto = Math.atan2(alvo.x - x, alvo.z - z);
    this.rumo = direto;
    if (this.falta < 1.3) return;
    let menor = Infinity;
    for (const r of RUMOS) {
      // dois passos à frente, com o do meio livre também
      const [s, c] = [Math.sin(direto + r), Math.cos(direto + r)];
      const [perto, longe] = [this.ate({ x: x + s * 0.6, z: z + c * 0.6, rumo: 0 }), this.ate({ x: x + s * 1.2, z: z + c * 1.2, rumo: 0 })];
      if (Number.isFinite(perto) && longe < menor) [menor, this.rumo] = [longe, direto + r];
    }
  }

  /** Um carro andando passa por aqui, ou pelo próximo passo, em menos de dois segundos. */
  private vemCarro(x: number, z: number): boolean {
    const [px, pz] = [x + Math.sin(this.rumo) * 1.2, z + Math.cos(this.rumo) * 1.2];
    return this.rua.vivos().some((v) => {
      if (v.raio < 0.6 || Math.hypot(v.vx, v.vz) < 1.2) return false;
      return [0.3, 0.8, 1.3, 1.8].some((t) => Math.hypot(v.x + v.vx * t - px, v.z + v.vz * t - pz) < v.raio + 0.5) && Math.hypot(v.x - x, v.z - z) > v.raio + 0.6;
    });
  }
}
