import { type Camera, DynamicDrawUsage, InstancedBufferAttribute, type Scene, type WebGLRenderer } from 'three';
import type { Quebra } from '../quebra/quebra';
import type { Solta } from '../real/soltas';
import { brilhoDosPostes, paraOsBrilhos } from './brilhos';
import { MapaDeLuz, ensinarNoite, quadrado } from './mapa-de-luz';
import { ESQUENTA, acendeEm } from './poste-aceso';

/** Quantos postes cabem na conta. Os blocos carregados têm de 400, no bairro, a uns 900, no centro. */
const CABEM = 1400;
/** A lente da luminária: quanto ela avança do poste para a rua e a que altura fica, como em `desenharPoste`. */
export const LENTE = { avanca: 1.74, alto: 6.54 };

/** O que a noite precisa saber da cidade. */
export interface CidadeDeNoite {
  /** Muda quando um bloco entra ou sai. */
  readonly versao: number;
  emPe(): Iterable<Solta>;
}

const chave = (x: number, z: number) => `${x.toFixed(2)}|${z.toFixed(2)}`;

/** A cidade acesa: os postes, com a luz que jogam na rua e o clarão deles. Tudo nasce na abertura, apagado, e só números mudam. */
export class Noite {
  private readonly postes = quadrado();
  private readonly onde = new InstancedBufferAttribute(new Float32Array(CABEM * 3), 3).setUsage(DynamicDrawUsage);
  private readonly casas = new InstancedBufferAttribute(new Float32Array(CABEM * 2), 2).setUsage(DynamicDrawUsage);
  private readonly aceso = new InstancedBufferAttribute(new Float32Array(CABEM * 4), 4).setUsage(DynamicDrawUsage);
  readonly mapa: MapaDeLuz;
  private readonly clarao;
  private visto = { cidade: -1, quebra: -1, minuto: -1 };
  private quanto = 0;
  private ensaio = false;

  /** Chame antes de criar o primeiro material da rua. */
  static ensinar(): void {
    ensinarNoite();
  }

  constructor(cena: Scene, private readonly cidade: CidadeDeNoite, private readonly quebra: Pick<Quebra, 'versao' | 'mexidos'>) {
    this.postes.setAttribute('onde', this.onde);
    this.postes.setAttribute('casas', this.casas);
    this.postes.setAttribute('aceso', this.aceso);
    this.mapa = new MapaDeLuz(this.postes);
    this.clarao = brilhoDosPostes(this.postes);
    cena.add(this.clarao);
    // a garagem e as outras cenas usam os mesmos materiais, e lá não há rua
    const [antes, depois] = [cena.onBeforeRender, cena.onAfterRender];
    cena.onBeforeRender = (...q) => {
      antes.apply(cena, q);
      MapaDeLuz.ligar(this.ensaio ? 1e-3 : this.quanto, 0.16);
    };
    cena.onAfterRender = (...q) => {
      depois.apply(cena, q);
      MapaDeLuz.ligar(0);
    };
  }

  /** De 0 (dia claro) a 1 (noite). */
  escurecer(quanto: number): void {
    this.quanto = quanto;
  }

  /** Atrás da tela de abertura, acende tudo de leve: a placa de vídeo monta agora o que só desenharia ao anoitecer. */
  ensaiar(sim: boolean): void {
    this.ensaio = sim;
  }

  /** Quantos postes estão na conta. */
  get quantos(): number {
    return this.postes.instanceCount;
  }

  /** Refaz a lista quando um bloco entra ou sai, ou quando alguém derruba um poste. */
  private contar(): void {
    const { cidade, quebra, visto } = this;
    if (visto.cidade === cidade.versao && visto.quebra === quebra.versao) return;
    [visto.cidade, visto.quebra] = [cidade.versao, quebra.versao];
    const caidos = new Set<string>();
    for (const o of quebra.mexidos.keys()) if (o.nome === 'poste') caidos.add(chave(o.pos[0], o.pos[2]));
    let n = 0;
    for (const s of cidade.emPe()) {
      if (s.nome !== 'poste' || n >= CABEM) continue;
      const { x, y, z, dx, dz, luz = 'led', avenida } = s;
      const { as, forca } = acendeEm(x, z, luz, avenida);
      this.onde.setXYZ(n, x - dx * LENTE.avanca, y + LENTE.alto, z - dz * LENTE.avanca);
      this.casas.setXY(n, dx, dz);
      this.aceso.setXYZW(n, as, luz === 'sodio' ? 1 : 0, caidos.has(chave(x, z)) ? 0 : forca, ESQUENTA[luz]);
      n++;
    }
    this.postes.instanceCount = n;
    for (const a of [this.onde, this.casas, this.aceso]) {
      a.clearUpdateRanges();
      a.addUpdateRange(0, n * a.itemSize);
      a.needsUpdate = true;
    }
    this.mapa.sujo = true;
  }

  /** Uma vez por quadro, com a câmera já no lugar e antes de desenhar qualquer vista da rua. */
  quadro(r: WebGLRenderer, camera: Camera, minuto: number): void {
    const { ensaio } = this;
    this.clarao.visible = ensaio || this.quanto > 0;
    if (!this.clarao.visible) return;
    if (ensaio) minuto = 1300;
    this.contar();
    // enquanto os postes acendem, um a um, o quadro deles muda; depois só quando a câmera anda
    if (Math.abs(minuto - this.visto.minuto) > 0.04) {
      this.mapa.sujo = true;
      this.visto.minuto = minuto;
    }
    paraOsBrilhos.minuto.value = minuto;
    const { x, y, z } = camera.position;
    this.mapa.fotografar(r, x, y, z, minuto);
  }
}
