import { Matrix4, type Scene } from 'three';
import type { Bordo } from '../bordo';
import { Caminhante } from '../fisica/caminhante';
import { type V3, girar, rumoDe } from '../fisica/matematica';
import { Andante } from './andante';
import { Animador, type Encaixe } from './anim/animador';
import { inverso } from './anim/ik';
import type { Aparencia } from './aparencia';
import { Corpo3D } from './corpo3d';
import { type CenaDoCarro, Embarque, type MedidasDaCabine, medirCabine, quemEmbarca, sentar } from './embarque';
import { type Esqueleto, O, criarEsqueleto } from './esqueleto';
import type { Vizinho } from './mente/desvio';
import { type Forma2, distancia, formaDoCarro } from './mente/plano';
import { type NoMapa, type Vao, darAVolta, noCarro, vaoDaPorta } from './mente/vao';
import { type LadoCarro, type Portas, abrir, portasDe } from './portas';
import { maosNoVolante } from './volante';

export type Modo = 'dentro' | 'saindo' | 'aPe' | 'indo' | 'entrando';
/** O carro como o ator precisa dele. */
export type CarroDoAtor = Pick<Bordo, 'ficha' | 'modelo' | 'partida'>;
export type Parados = (x: number, z: number, raio: number) => readonly Forma2[];
export type NoCarro = NoMapa & { y: number; pos: V3; rot: readonly [number, number, number, number] };

/** Quem anda, senta no carro e passa pela porta dele: a base do jogador e de quem tem papel na história. */
export class Ator {
  modo: Modo = 'aPe';
  /** Em que banco senta: 'E' é o do motorista. */
  banco: LadoCarro = 'E';
  readonly animador: Animador;
  readonly corpo: Corpo3D;
  readonly esqueleto: Esqueleto;
  andante!: Andante;
  protected bordo!: CarroDoAtor;
  private portas: Portas | null = null;
  private cabine!: MedidasDaCabine;
  private embarque: { e: Embarque; vao: Vao; sobra: Encaixe | null; t: number } | null = null;
  protected caminho: { pontos: [number, number][]; vao: Vao; ha: number } | null = null;
  private readonly matriz = new Matrix4();
  private parados: Parados = () => [];

  constructor(cena: Scene, aparencia: Aparencia, semente: number, nivel = 0) {
    this.esqueleto = criarEsqueleto(aparencia);
    this.corpo = new Corpo3D(aparencia, this.esqueleto, nivel);
    this.animador = new Animador(this.esqueleto, aparencia, semente, (x, z) => this.chao(x, z));
    cena.add(this.corpo.malha);
  }

  /** O carro da vez, e o mundo da física que veio com ele. Quem estava a pé continua a pé, onde estava. */
  assumir(bordo: CarroDoAtor, parados: Parados): void {
    const onde = this.andante && this.modo === 'aPe' ? this.andante.corpo : null;
    if (this.modo !== 'aPe') this.modo = 'dentro';
    this.bordo = bordo;
    this.parados = parados;
    this.embarque = this.caminho = null;
    this.portas = portasDe(bordo.modelo, bordo.ficha);
    this.fecharPortas();
    this.cabine = medirCabine(bordo.modelo, bordo.ficha, this.portas?.E ?? null);
    this.andante = new Andante(new Caminhante(bordo.partida.mundo, onde ? [onde.x, onde.y, onde.z] : [0, 0, 0]));
    if (onde) this.andante.parar(onde.rumo);
  }

  /** O corpo sai do mundo da física junto com o carro. */
  largar(): void {
    this.andante.caminhante.destruir();
  }

  private fecharPortas(): void {
    if (this.portas) for (const p of [this.portas.E, this.portas.D]) abrir(p, 0);
  }

  /** Senta de uma vez, sem animação. */
  sentarJa(): void {
    // outra pessoa pode estar usando a porta: só fecha a que era dele
    if (this.embarque && this.portas) abrir(this.portas[this.embarque.vao.lado], 0);
    this.modo = 'dentro';
    this.embarque = this.caminho = null;
  }

  /** Aparece de pé noutro lugar. */
  porEm(x: number, z: number, rumo: number, de = this.carro.y + 2.5): void {
    this.sentarJa();
    this.modo = 'aPe';
    const y = this.chaoEm(x, z, de, 8);
    this.andante.caminhante.colocar([x, y + 0.01, z]);
    this.andante.parar(rumo);
    this.animador.colocar(this.andante.corpo);
  }

  /** Está fora do carro ou passando pela porta. */
  get fora(): boolean {
    return this.modo !== 'dentro';
  }

  get x(): number {
    return this.fora && !this.embarque ? this.andante.x : (this.naPorta?.pe[0] ?? this.carro.x);
  }

  get z(): number {
    return this.fora && !this.embarque ? this.andante.z : (this.naPorta?.pe[2] ?? this.carro.z);
  }

  protected get carro(): NoCarro {
    const { pos, rot } = this.bordo.partida.foto();
    return { x: pos[0], y: pos[1], z: pos[2], rumo: rumoDe(rot), pos, rot };
  }

  protected get forma(): Forma2 & { tipo: 'caixa' } {
    const c = this.carro;
    return formaDoCarro(this.bordo.ficha, c.x, c.z, c.rumo);
  }

  /** Metros até a lataria. */
  get ateOCarro(): number {
    return distancia(this.forma, this.andante.x, this.andante.z).d;
  }

  /** Altura do chão procurando a partir de `de` para baixo. */
  private chaoEm(x: number, z: number, de: number, ate: number): number {
    const livre = this.bordo.partida.mundo.livre([x, de, z], [0, -1, 0], ate);
    return livre >= ate - 1e-6 ? this.andante.caminhante.pos[1] : de - livre;
  }

  /** Chão debaixo do pé: o andar em que se está, com degrau e rampa. */
  private chao(x: number, z: number): number {
    const y = this.andante.caminhante.pos[1];
    return this.chaoEm(x, z, y + 0.55, 1.5);
  }

  /** O espaço das duas portas neste lugar. */
  vaos(): Vao[] {
    const c = this.carro;
    const parados = this.parados(c.x, c.z, 6);
    return (['E', 'D'] as const).flatMap((l) => vaoDaPorta(this.cabine, l, c, parados) ?? []);
  }

  private cenaDo(vao: Vao): CenaDoCarro {
    const c = this.carro;
    const y = this.chaoEm(vao.x, vao.z, c.y + 1.1, 2.4);
    const local = girar(inverso(c.rot), [vao.x - c.pos[0], y - c.pos[1], vao.z - c.pos[2]]);
    return { c: this.cabine, ...quemEmbarca(this.esqueleto), fora: local[1], folga: vao.folga, abre: vao.abre };
  }

  /** Desce do carro pela porta do seu lado ou, sem espaço, pela outra. Devolve por qual, ou nulo se nenhuma abre. */
  protected descer(): LadoCarro | null {
    const vaos = this.vaos();
    const vao = vaos.find((v) => v.lado === this.banco) ?? vaos[0];
    if (!vao) return null;
    this.embarque = { e: new Embarque('sair', vao.lado, this.cenaDo(vao), this.banco), vao, sobra: null, t: 0 };
    this.modo = 'saindo';
    return vao.lado;
  }

  /** Vai até a porta melhor de usar daqui e entra. Devolve falso se nenhuma abre. */
  protected subir(): boolean {
    const { x, z } = this.andante;
    const opcoes = this.vaos().map((vao) => {
      const pontos = darAVolta(this.forma, [x, z], [vao.x, vao.z]);
      let [metros, de]: [number, [number, number]] = [vao.lado === this.banco ? 0 : 1.6, [x, z]];
      for (const p of pontos) {
        metros += Math.hypot(p[0] - de[0], p[1] - de[1]);
        de = p;
      }
      return { vao, pontos, metros };
    });
    const melhor = opcoes.sort((a, b) => a.metros - b.metros)[0];
    if (!melhor) return false;
    this.caminho = { pontos: melhor.pontos, vao: melhor.vao, ha: 0 };
    this.modo = 'indo';
    return true;
  }

  /** Anda até a porta. Devolve se ainda está no caminho. */
  protected aproximar(dt: number, correr: boolean, gente: readonly Vizinho[]): void {
    const c = this.caminho!;
    c.ha += dt;
    const [x, z] = c.pontos[0]!;
    const ultimo = c.pontos.length === 1;
    if (!this.andante.irAte(dt, x, z, !ultimo, gente, correr)) return;
    if (!ultimo) return void c.pontos.shift();
    this.andante.virar(dt, c.vao.rumo, 9);
    if (!this.andante.deFrente(c.vao.rumo, 0.12)) return;
    this.embarque = { e: new Embarque('entrar', c.vao.lado, this.cenaDo(c.vao), this.banco), vao: c.vao, sobra: this.deOndeEstou(), t: 0 };
    this.caminho = null;
    this.modo = 'entrando';
  }

  protected desistir(): void {
    this.caminho = null;
    this.modo = 'aPe';
  }

  /** O corpo de agora no espaço do carro, para o movimento começar de onde ele está. */
  private deOndeEstou(): Encaixe {
    const c = this.carro;
    const [inv, a] = [inverso(c.rot), this.animador];
    const local = (p: V3): V3 => girar(inv, [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]]);
    const pe = (i: 0 | 1) => {
      const { tornozelo, rumo } = a.passos.alvos[i];
      return { p: local(tornozelo), rumo: rumo - c.rumo, inclina: 0 };
    };
    const nada = { p: [0, 0, 0] as V3, forca: 0 };
    return { quadril: local(a.armacao.onde('quadril')), rumo: this.andante.rumo - c.rumo, inclina: 0, tomba: 0, curva: 0, sentado: 0, pes: { E: pe(0), D: pe(1) }, maos: { E: nada, D: nada } };
  }

  /** Passa pela porta, se está passando. */
  protected embarcar(dt: number): void {
    const b = this.embarque;
    if (!b) return;
    b.e.avancar(dt);
    b.t += dt;
    if (this.portas) abrir(this.portas[b.vao.lado], b.e.agora.porta);
    if (!b.e.acabou) return;
    this.embarque = null;
    if (b.e.sentido === 'entrar') return void (this.modo = 'dentro');
    const { vao } = b;
    this.modo = 'aPe';
    this.andante.caminhante.colocar([vao.x, this.chaoEm(vao.x, vao.z, this.carro.y + 1.1, 2.4) + 0.01, vao.z]);
    this.andante.parar(vao.rumo);
    this.animador.colocar(this.andante.corpo);
  }

  /** Onde os pés de quem anda estão. */
  get pe(): V3 {
    return this.andante.caminhante.pos;
  }

  /** Passando pela porta: o chão ao lado dela e o rumo de quem olha de fora, por trás. */
  get naPorta(): { pe: V3; rumo: number } | null {
    if (!this.embarque) return null;
    const { vao } = this.embarque;
    const c = this.carro;
    return { pe: [vao.x, this.chaoEm(vao.x, vao.z, c.y + 1.1, 2.4), vao.z], rumo: c.rumo - (vao.lado === 'E' ? 0.62 : -0.62) };
  }

  /** Faz a pose do quadro. `semCabeca` é para a câmera que está nos olhos dele. */
  posar(dt: number, semCabeca = false): void {
    const { animador: a, corpo } = this;
    if (this.modo === 'aPe' || this.modo === 'indo') {
      const c = this.andante.corpo;
      a.atualizar(dt, c);
      corpo.mostrar(a.armacao, [c.x, c.y + 0.9, c.z]);
      return;
    }
    const e = this.embarque ? this.embarcando() : this.sentado();
    a.encaixar(dt, e);
    if (semCabeca) for (const o of ['cabeca', 'boca', 'sobrancelha', 'palpebra', 'olhos', 'pescoco'] as const) a.armacao.s.fill(0, O[o] * 3, O[o] * 3 + 3);
    const { grupo } = this.bordo.modelo;
    grupo.updateMatrixWorld();
    corpo.mostrarEm(a.armacao, e.quadril, this.matriz.copy(grupo.matrixWorld));
  }

  private embarcando(): Encaixe {
    const { e, sobra, t, vao } = this.embarque!;
    const { corpo } = e.agora;
    if (!sobra || t > 0.45) return corpo;
    // os primeiros instantes juntam o lugar em que ele parou com o começo do movimento
    const u = Math.max(0, 1 - t / 0.45) ** 2;
    const inicio = new Embarque('entrar', e.lado, this.cenaDo(vao), this.banco).agora.corpo;
    const mais = (p: V3, de: V3, ate: V3): V3 => [p[0] + (de[0] - ate[0]) * u, p[1] + (de[1] - ate[1]) * u, p[2] + (de[2] - ate[2]) * u];
    const pe = (l: 'E' | 'D') => ({ ...corpo.pes[l], p: mais(corpo.pes[l].p, sobra.pes[l].p, inicio.pes[l].p) });
    return { ...corpo, quadril: mais(corpo.quadril, sobra.quadril, inicio.quadril), pes: { E: pe('E'), D: pe('D') } };
  }

  private sentado(): Encaixe {
    const e = sentar({ c: this.cabine, ...quemEmbarca(this.esqueleto), fora: 0, folga: 1, abre: 1 }, this.banco);
    return this.banco === 'E' ? { ...e, maos: maosNoVolante(this.bordo.modelo) } : e;
  }

  /** Em que ponto do carro ele está encostado. */
  get noCarro(): [number, number] {
    return noCarro(this.carro, this.andante.x, this.andante.z);
  }

  destruir(): void {
    this.sentarJa();
    this.largar();
    this.corpo.malha.removeFromParent();
    this.corpo.destruir();
  }
}
