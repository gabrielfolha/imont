import { MeshStandardMaterial, Scene } from 'three';
import type { FichaCarro } from '../src/carros';
import { assentar } from '../src/casa/assentar';
import { Casa, type Morador } from '../src/casa/casa';
import type { Planta } from '../src/casa/formato';
import { sobrado } from '../src/casa/sobrado';
import type { MateriaisMalha } from '../src/cenario/malha';
import { Caminhante } from '../src/fisica/caminhante';
import { ChaoDosPneus } from '../src/fisica/chao-pneu';
import { CAMADA } from '../src/fisica/jolt';
import { type V3, rumoDe } from '../src/fisica/matematica';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { type Lugar3D, levar, trazer } from '../src/mapa/pedaco';
import { Andante } from '../src/pessoas/andante';
import { formaDoCarro } from '../src/pessoas/mente/plano';
import { Passeio } from '../src/real/passeio';
import { NADA, jolt, planoInclinado } from './apoio';

export const QUADRO = 1 / 60;
/** Um lote torto no mapa, três centímetros acima da rua: o que vale nele vale em qualquer lugar. */
const LUGAR: Lugar3D = { x: 14, y: 0.03, z: -9, rumo: 0.7 };

const materiais = (): MateriaisMalha => Object.fromEntries(['grosso', 'miudo', 'chao', 'longe', 'tinta', 'vidro', 'escrito', 'folha', 'folhaBaixa', 'mato', 'folhaLonge', 'caidas'].map((k) => [k, new MeshStandardMaterial()])) as unknown as MateriaisMalha;

/** A casa do personagem num chão plano, com um carro e alguém a pé. Tudo é dito nas coordenadas do lote. */
export class EnsaioDeCasa {
  tempo = 0;
  /** O que a física acusou de encosto do carro desde a última vez que se zerou. */
  toques = 0;
  private andante: Andante | null = null;
  private acabou = false;

  private constructor(readonly passeio: Passeio, readonly casa: Casa, readonly cena: Scene) {}

  static async abrir(ficha: FichaCarro, planta: Planta = assentar(sobrado)): Promise<EnsaioDeCasa> {
    const passeio = new Passeio(await jolt(), ficha, { ...AJUSTES_PADRAO }, 'automatico');
    const [rua] = planoInclinado(0, 90) as [ReturnType<typeof planoInclinado>[number]];
    passeio.mundo.chao = new ChaoDosPneus([rua]);
    passeio.mundo.porMalha(new Float32Array(rua.posicoes), new Uint32Array(rua.indices), [0, 0, 0], CAMADA.chao, 0.6);
    const cena = new Scene();
    return new EnsaioDeCasa(passeio, new Casa(planta, LUGAR, cena, passeio.mundo, passeio.quebra, materiais(), null), cena);
  }

  noMapa(u: number, v: number, y = 0): V3 {
    return levar(LUGAR, [u, y, v]);
  }

  /** O carro parado neste ponto do lote; `rumo` 0 olha para o fundo. */
  estacionar(u: number, v: number, rumo = 0): void {
    const [x, , z] = this.noMapa(u, v);
    if (!this.passeio.colocar(x, z, LUGAR.rumo + rumo, 2)) throw new Error('sem chão para o carro');
  }

  /** O carro já chega a `kmh` neste ponto do lote, solto, em ponto morto. */
  lancar(u: number, v: number, kmh: number, rumo = 0): void {
    this.estacionar(u, v, rumo);
    const { carro, mundo: { J } } = this.passeio;
    const r = LUGAR.rumo + rumo;
    const veloz = new J.Vec3((Math.sin(r) * kmh) / 3.6, 0, (Math.cos(r) * kmh) / 3.6);
    carro.corpo.SetLinearVelocity(veloz);
    J.destroy(veloz);
    for (const roda of carro.rodas) roda.omega = kmh / 3.6 / carro.ficha.raioRoda;
  }

  /** Onde o carro está, no lote. */
  get carro(): { u: number; v: number; y: number } {
    const [x, y, z] = this.passeio.dele.objeto.pos;
    const [u, v] = trazer(LUGAR, x, z);
    return { u, v, y: y - LUGAR.y };
  }

  descer(u: number, v: number, y = 0): Andante {
    this.andante?.caminhante.destruir();
    return (this.andante = new Andante(new Caminhante(this.passeio.mundo, this.noMapa(u, v, y + 0.02))));
  }

  /** Onde os pés estão, no lote. */
  get pe(): { u: number; v: number; y: number } {
    const [x, y, z] = this.andante!.caminhante.pos;
    const [u, v] = trazer(LUGAR, x, z);
    return { u, v, y: y - LUGAR.y };
  }

  morador(olha = 0): Morador {
    const { carro, cambio, frota, dele: { objeto: { pos, rot } } } = this.passeio;
    return {
      pe: this.andante?.caminhante.pos ?? null,
      olha: LUGAR.rumo + olha,
      carroNaMao: false,
      carro: { x: pos[0], z: pos[2], rumo: rumoDe(rot), velocidade: carro.velocidade, re: cambio.marcha === 'R' },
      carros: () => frota.carros.map(({ carro: { ficha }, objeto: o }) => formaDoCarro(ficha, o.pos[0], o.pos[2], rumoDe(o.rot))),
    };
  }

  /** O jogo anda; `aCada` devolve o pedal, ou nada. */
  rodar(segundos: number, aCada: () => { frente?: number; tras?: number; volante?: number } | void = () => undefined): void {
    for (const ate = this.tempo + segundos; this.tempo < ate; this.tempo += QUADRO) {
      const c = { ...NADA, ...aCada() };
      this.passeio.avancar(QUADRO, () => c);
      this.toques += this.passeio.mundo.encostos.length;
      this.casa.passo(QUADRO, this.morador());
    }
  }

  /**
   * A pé, em linha reta de um ponto a outro do lote, correndo ou não. A porta que estiver na frente é aberta com a tecla.
   * Devolve quanto levou, ou nulo se ficou preso.
   */
  andar(pontos: readonly (readonly [u: number, v: number])[], correr = false): number | null {
    const { casa } = this;
    const a = this.andante!;
    const comeco = this.tempo;
    for (const [u, v] of pontos) {
      const [x, , z] = this.noMapa(u, v);
      let preso = 0;
      while (!a.irAte(QUADRO, x, z, true, [], correr)) {
        const { u: pu, v: pv } = this.pe;
        const olha = Math.atan2(u - pu, v - pv);
        const m = this.morador(olha);
        casa.passo(QUADRO, m);
        if (casa.dica?.startsWith('abrir')) casa.agir(m);
        this.tempo += QUADRO;
        preso = a.rapidez < 0.15 ? preso + QUADRO : 0;
        if (preso > 8) return null;
      }
    }
    return this.tempo - comeco;
  }

  /** Empurra alguém numa direção por uns segundos, sem abrir nada. Devolve onde parou. */
  empurrar(u: number, v: number, y: number, rumo: number, segundos = 3): EnsaioDeCasa['pe'] {
    const a = this.descer(u, v, y);
    for (let t = 0; t < segundos; t += QUADRO) a.mandar(QUADRO, { frente: 1, lado: 0, correr: true }, LUGAR.rumo + rumo, []);
    return this.pe;
  }

  fim(): void {
    if (this.acabou) return;
    this.acabou = true;
    this.andante?.caminhante.destruir();
    this.passeio.destruir();
  }
}
