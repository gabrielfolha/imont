import { Matrix4 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { type Quat, type V3, girar, rumoDe, soma } from '../fisica/matematica';
import type { Animador, Encaixe } from './anim/animador';
import { inverso } from './anim/ik';
import type { Corpo3D } from './corpo3d';
import { type CenaDoCarro, Embarque, type MedidasDaCabine, medirCabine, quemEmbarca, sentar } from './embarque';
import { O } from './esqueleto';
import { type Forma2, formaDoCarro, mesmoCarro, naAltura } from './mente/plano';
import { type NoMapa, type Vao, vaoDaPorta } from './mente/vao';
import { type LadoCarro, type Portas, abrir, portasDe } from './portas';
import { maosNoVolante } from './volante';

/** O carro como quem passa pela porta dele precisa. */
export interface CarroComPortas {
  ficha: FichaCarro;
  modelo: ModeloCarro;
  foto(): { pos: V3; rot: Quat };
}

export type NoCarro = NoMapa & { y: number; pos: V3; rot: Quat };
export type Parados = (x: number, z: number, raio: number) => readonly Forma2[];
/** Altura do chão neste ponto, procurando de `de` para baixo, até `ate` metros. */
export type ChaoEm = (x: number, z: number, de: number, ate: number) => number;

/** Entrar, sair e ficar sentado num carro: o corpo, a porta e o encontro dos dois. Quem anda até lá é outro. */
export class PelaPorta {
  /** Em que banco senta: 'E' é o do motorista. */
  banco: LadoCarro = 'E';
  carro!: CarroComPortas;
  private portas: Portas | null = null;
  private cabine!: MedidasDaCabine;
  private agora: { e: Embarque; vao: Vao; sobra: Encaixe | null; t: number } | null = null;
  private readonly matriz = new Matrix4();

  constructor(private readonly animador: Animador, private readonly corpo: Corpo3D, private readonly chaoEm: ChaoEm) {}

  /** O carro da vez. `fechar` deixa as portas dele fechadas. */
  assumir(carro: CarroComPortas, fechar = true): void {
    this.agora = null;
    this.carro = carro;
    this.portas = portasDe(carro.modelo, carro.ficha);
    if (fechar && this.portas) for (const p of [this.portas.E, this.portas.D]) abrir(p, 0);
    this.cabine = medirCabine(carro.modelo, carro.ficha, this.portas?.E ?? null);
  }

  /** Larga a porta no meio do caminho. Outra pessoa pode estar usando a do outro lado. */
  largar(): void {
    if (this.agora && this.portas) abrir(this.portas[this.agora.vao.lado], 0);
    this.agora = null;
  }

  get passando(): boolean {
    return this.agora !== null;
  }

  /** Por qual porta passa agora. */
  get passandoPor(): LadoCarro | null {
    return this.agora?.vao.lado ?? null;
  }

  get onde(): NoCarro {
    const { pos, rot } = this.carro.foto();
    return { x: pos[0], y: pos[1], z: pos[2], rumo: rumoDe(rot), pos, rot };
  }

  get forma(): Forma2 & { tipo: 'caixa' } {
    const c = this.onde;
    return formaDoCarro(this.carro.ficha, c.x, c.z, c.rumo);
  }

  /** O espaço das duas portas neste lugar. Quem acabou de escolher este carro ainda o tem entre os parados da rua. */
  vaos(parados: Parados): Vao[] {
    const [c, eu] = [this.onde, this.forma];
    const perto = parados(c.x, c.z, 6).filter((f) => naAltura(f, c.y) && !mesmoCarro(f, eu));
    return (['E', 'D'] as const).flatMap((l) => vaoDaPorta(this.cabine, l, c, perto) ?? []);
  }

  private pe(vao: Vao): number {
    return this.chaoEm(vao.x, vao.z, this.onde.y + 1.1, 2.4);
  }

  private cenaDo(vao: Vao): CenaDoCarro {
    const c = this.onde;
    const local = girar(inverso(c.rot), [vao.x - c.pos[0], this.pe(vao) - c.pos[1], vao.z - c.pos[2]]);
    return { c: this.cabine, ...quemEmbarca(this.animador.esqueleto), fora: local[1], folga: vao.folga, abre: vao.abre };
  }

  sair(vao: Vao): void {
    this.agora = { e: new Embarque('sair', vao.lado, this.cenaDo(vao), this.banco), vao, sobra: null, t: 0 };
  }

  /** Já está de pé ao lado da porta, virado para `rumo`. */
  entrar(vao: Vao, rumo: number): void {
    this.agora = { e: new Embarque('entrar', vao.lado, this.cenaDo(vao), this.banco), vao, sobra: this.deOndeEstou(rumo), t: 0 };
  }

  /** O corpo de agora no espaço do carro, para o movimento começar de onde ele está. */
  private deOndeEstou(rumo: number): Encaixe {
    const c = this.onde;
    const [inv, a] = [inverso(c.rot), this.animador];
    const local = (p: V3): V3 => girar(inv, [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]]);
    const pe = (i: 0 | 1) => {
      const { tornozelo, rumo: r } = a.passos.alvos[i];
      return { p: local(tornozelo), rumo: r - c.rumo, inclina: 0 };
    };
    const nada = { p: [0, 0, 0] as V3, forca: 0 };
    return { quadril: local(a.armacao.onde('quadril')), rumo: rumo - c.rumo, inclina: 0, tomba: 0, curva: 0, sentado: 0, pes: { E: pe(0), D: pe(1) }, maos: { E: nada, D: nada } };
  }

  /** Move o corpo e a porta. Quando acaba, devolve em que sentido foi e o vão usado. */
  avancar(dt: number): { sentido: 'entrar' | 'sair'; vao: Vao; y: number } | null {
    const b = this.agora;
    if (!b) return null;
    b.e.avancar(dt);
    b.t += dt;
    if (this.portas) abrir(this.portas[b.vao.lado], b.e.agora.porta);
    if (!b.e.acabou) return null;
    this.agora = null;
    return { sentido: b.e.sentido, vao: b.vao, y: this.pe(b.vao) };
  }

  /** O chão ao lado da porta e o rumo de quem olha de fora, por trás. */
  get lugar(): { pe: V3; rumo: number } | null {
    if (!this.agora) return null;
    const { vao } = this.agora;
    return { pe: [vao.x, this.pe(vao), vao.z], rumo: this.onde.rumo - (vao.lado === 'E' ? 0.62 : -0.62) };
  }

  /** Onde a cabeça de quem está no carro ficou, no mundo. */
  get cabeca(): V3 {
    const { pos, rot } = this.carro.foto();
    return soma(pos, girar(rot, this.animador.armacao.onde('cabeca')));
  }

  /** A pose do quadro, passando pela porta ou sentado. `semCabeca` é para a câmera que está nos olhos dele. */
  posar(dt: number, semCabeca = false): void {
    const { animador: a } = this;
    const e = this.agora ? this.embarcando() : this.sentado();
    a.encaixar(dt, e);
    if (semCabeca) for (const o of ['cabeca', 'boca', 'sobrancelha', 'palpebra', 'olhos', 'pescoco'] as const) a.armacao.s.fill(0, O[o] * 3, O[o] * 3 + 3);
    const { grupo } = this.carro.modelo;
    grupo.updateMatrixWorld();
    this.corpo.mostrarEm(a.armacao, e.quadril, this.matriz.copy(grupo.matrixWorld));
  }

  private embarcando(): Encaixe {
    const { e, sobra, t, vao } = this.agora!;
    const { corpo } = e.agora;
    if (!sobra || t > 0.45) return corpo;
    // os primeiros instantes juntam o lugar em que ele parou com o começo do movimento
    const u = Math.max(0, 1 - t / 0.45) ** 2;
    const inicio = new Embarque('entrar', e.lado, this.cenaDo(vao), this.banco).agora.corpo;
    const mais = (p: V3, de: V3, ate: V3): V3 => [p[0] + (de[0] - ate[0]) * u, p[1] + (de[1] - ate[1]) * u, p[2] + (de[2] - ate[2]) * u];
    const pe = (l: LadoCarro) => ({ ...corpo.pes[l], p: mais(corpo.pes[l].p, sobra.pes[l].p, inicio.pes[l].p) });
    return { ...corpo, quadril: mais(corpo.quadril, sobra.quadril, inicio.quadril), pes: { E: pe('E'), D: pe('D') } };
  }

  private sentado(): Encaixe {
    const e = sentar({ c: this.cabine, ...quemEmbarca(this.animador.esqueleto), fora: 0, folga: 1, abre: 1 }, this.banco);
    return this.banco === 'E' ? { ...e, maos: maosNoVolante(this.carro.modelo) } : e;
  }
}
