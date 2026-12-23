import { Matrix4, type Scene } from 'three';
import type { Bordo } from '../bordo';
import { Caminhante } from '../fisica/caminhante';
import { type V3, girar, rumoDe } from '../fisica/matematica';
import { Andante, type ComandoAPe } from './andante';
import { Animador, type Encaixe } from './anim/animador';
import { inverso } from './anim/ik';
import { UNIFORMES } from './aparencia';
import { Corpo3D } from './corpo3d';
import { type CenaDoCarro, Embarque, type MedidasDaCabine, medirCabine, quemEmbarca, sentar } from './embarque';
import { type Esqueleto, O, criarEsqueleto } from './esqueleto';
import type { Vizinho } from './mente/desvio';
import { type Forma2, distancia, formaDoCarro } from './mente/plano';
import { type NoMapa, type Vao, darAVolta, noCarro, noMapa, vaoDaPorta } from './mente/vao';
import { type Portas, abrir, portasDe } from './portas';
import { maosNoVolante } from './volante';

export type Modo = 'dentro' | 'saindo' | 'aPe' | 'indo' | 'entrando';
export type Avisar = (texto: string, tipo?: 'ruim' | 'bom' | '') => void;

/** De quão longe do carro a tecla de entrar funciona, em metros. */
const ALCANCE = 2.4;

/** O personagem do jogador: dirige sentado ao volante, desce, anda, corre e volta para o carro. */
export class Manobrista {
  modo: Modo = 'dentro';
  readonly animador: Animador;
  readonly corpo: Corpo3D;
  private readonly esqueleto: Esqueleto = criarEsqueleto(UNIFORMES.manobrista);
  andante!: Andante;
  private bordo!: Bordo;
  private portas: Portas | null = null;
  private cabine!: MedidasDaCabine;
  private embarque: { e: Embarque; vao: Vao; sobra: Encaixe | null; t: number } | null = null;
  private caminho: { pontos: [number, number][]; vao: Vao; ha: number } | null = null;
  private readonly matriz = new Matrix4();
  /** Aberturas de porta que não são deste carro (clientes usam as mesmas portas). */
  private parados: (x: number, z: number, raio: number) => readonly Forma2[] = () => [];

  constructor(cena: Scene, private readonly avisar: Avisar) {
    this.corpo = new Corpo3D(UNIFORMES.manobrista, this.esqueleto, 0);
    this.animador = new Animador(this.esqueleto, UNIFORMES.manobrista, 41, (x, z) => this.chao(x, z));
    cena.add(this.corpo.malha);
  }

  /** O carro da vez. Quem estava a pé continua a pé, onde estava. */
  assumir(bordo: Bordo, parados: (x: number, z: number, raio: number) => readonly Forma2[]): void {
    const onde = this.modo === 'aPe' ? this.andante.corpo : null;
    if (this.modo !== 'aPe') this.modo = 'dentro';
    this.bordo = bordo;
    this.parados = parados;
    this.embarque = this.caminho = null;
    this.portas = portasDe(bordo.modelo, bordo.ficha);
    if (this.portas) for (const p of [this.portas.E, this.portas.D]) abrir(p, 0);
    this.cabine = medirCabine(bordo.modelo, bordo.ficha, this.portas?.E ?? null);
    this.andante = new Andante(new Caminhante(bordo.partida.mundo, onde ? [onde.x, onde.y, onde.z] : [0, 0, 0]));
    if (onde) this.andante.parar(onde.rumo);
  }

  /** O corpo sai do mundo da física junto com o carro. */
  largar(): void {
    this.andante.caminhante.destruir();
  }

  /** Volta para o volante de uma vez, sem animação. */
  sentarJa(): void {
    this.modo = 'dentro';
    this.embarque = this.caminho = null;
    if (this.portas) for (const p of [this.portas.E, this.portas.D]) abrir(p, 0);
  }

  /** Aparece de pé noutro lugar. */
  porEm(x: number, z: number, rumo: number): void {
    this.sentarJa();
    this.modo = 'aPe';
    const y = this.chaoEm(x, z, this.carro.y + 2.5, 8);
    this.andante.caminhante.colocar([x, y + 0.01, z]);
    this.andante.parar(rumo);
    this.animador.colocar(this.andante.corpo);
  }

  /** Está fora do comando do carro. */
  get fora(): boolean {
    return this.modo !== 'dentro';
  }

  private get carro(): NoMapa & { y: number; pos: V3; rot: readonly [number, number, number, number] } {
    const { pos, rot } = this.bordo.partida.foto();
    return { x: pos[0], y: pos[1], z: pos[2], rumo: rumoDe(rot), pos, rot };
  }

  private get forma(): Forma2 & { tipo: 'caixa' } {
    const c = this.carro;
    return formaDoCarro(this.bordo.ficha, c.x, c.z, c.rumo);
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
  private vaos(): Vao[] {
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

  /** O carro está parado e preso pelo freio de mão. */
  get podeDescer(): boolean {
    const { carro } = this.bordo.partida;
    return Math.abs(carro.velocidade) <= 0.25 && carro.pedais.freioMao >= 0.5;
  }

  sair(): void {
    const { carro } = this.bordo.partida;
    if (Math.abs(carro.velocidade) > 0.25) return this.avisar('Pare o carro antes de descer', 'ruim');
    if (carro.pedais.freioMao < 0.5) return this.avisar('Puxe o freio de mão antes de descer: Espaço', 'ruim');
    const vaos = this.vaos();
    const vao = vaos.find((v) => v.lado === 'E') ?? vaos[0];
    if (!vao) return this.avisar('Sem espaço para abrir a porta: ajeite o carro', 'ruim');
    if (vao.lado === 'D') this.avisar('Porta do motorista sem espaço: saindo pelo outro lado');
    this.embarque = { e: new Embarque('sair', vao.lado, this.cenaDo(vao)), vao, sobra: null, t: 0 };
    this.modo = 'saindo';
  }

  entrar(): void {
    const { x, z } = this.andante;
    if (distancia(this.forma, x, z).d > ALCANCE) return this.avisar('Chegue perto do carro para entrar');
    const opcoes = this.vaos().map((vao) => {
      const pontos = darAVolta(this.forma, [x, z], [vao.x, vao.z]);
      let [metros, de]: [number, [number, number]] = [vao.lado === 'D' ? 1.6 : 0, [x, z]];
      for (const p of pontos) {
        metros += Math.hypot(p[0] - de[0], p[1] - de[1]);
        de = p;
      }
      return { vao, pontos, metros };
    });
    const melhor = opcoes.sort((a, b) => a.metros - b.metros)[0];
    if (!melhor) return this.avisar('Sem espaço para abrir a porta deste carro', 'ruim');
    this.caminho = { pontos: melhor.pontos, vao: melhor.vao, ha: 0 };
    this.modo = 'indo';
  }

  /** Move tudo. `comando` só vale a pé. */
  passo(dt: number, comando: ComandoAPe, camera: number, gente: readonly Vizinho[]): void {
    if (this.modo === 'aPe') this.andante.mandar(dt, comando, camera, gente);
    else if (this.modo === 'indo') this.aproximar(dt, comando, gente);
    else if (this.embarque) this.embarcar(dt);
  }

  private aproximar(dt: number, comando: ComandoAPe, gente: readonly Vizinho[]): void {
    const c = this.caminho!;
    c.ha += dt;
    // mexeu nas teclas: desistiu de entrar
    if (c.ha > 0.35 && Math.hypot(comando.frente, comando.lado) > 0.5) return this.desistir();
    if (c.ha > 7) {
      this.avisar('Não deu para chegar na porta', 'ruim');
      return this.desistir();
    }
    const [x, z] = c.pontos[0]!;
    const ultimo = c.pontos.length === 1;
    if (!this.andante.irAte(dt, x, z, !ultimo, gente, comando.correr)) return;
    if (!ultimo) return void c.pontos.shift();
    this.andante.virar(dt, c.vao.rumo, 9);
    if (Math.abs(Math.atan2(Math.sin(c.vao.rumo - this.andante.rumo), Math.cos(c.vao.rumo - this.andante.rumo))) > 0.12) return;
    this.embarque = { e: new Embarque('entrar', c.vao.lado, this.cenaDo(c.vao)), vao: c.vao, sobra: this.deOndeEstou(), t: 0 };
    this.caminho = null;
    this.modo = 'entrando';
  }

  private desistir(): void {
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

  private embarcar(dt: number): void {
    const b = this.embarque!;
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

  /** Onde a câmera deve mirar: os pés de quem anda, ou o chão debaixo de quem está passando pela porta. */
  get pe(): V3 {
    if (!this.embarque) return this.andante.caminhante.pos;
    const c = this.carro;
    const q = this.embarque.e.agora.corpo.quadril;
    const p = girar(c.rot, q);
    return [c.pos[0] + p[0], c.pos[1] + p[1] - quemEmbarca(this.esqueleto).alto * (q[1] < 0.75 ? 0.8 : 1), c.pos[2] + p[2]];
  }

  /** Faz a pose do quadro. `semCabeca` é para a câmera que está nos olhos dele. */
  posar(dt: number, semCabeca: boolean): void {
    const { animador: a, corpo } = this;
    if (this.modo === 'aPe' || this.modo === 'indo') {
      const c = this.andante.corpo;
      a.atualizar(dt, c);
      corpo.mostrar(a.armacao, [c.x, c.y + 0.9, c.z]);
      return;
    }
    const e = this.embarque ? this.embarcando() : this.dirigindo();
    a.encaixar(dt, e);
    if (semCabeca) for (const o of ['cabeca', 'boca', 'sobrancelha', 'palpebra', 'olhos', 'pescoco'] as const) a.armacao.s.fill(0, O[o] * 3, O[o] * 3 + 3);
    const { grupo } = this.bordo.modelo;
    grupo.updateMatrixWorld();
    corpo.mostrarEm(a.armacao, e.quadril, this.matriz.copy(grupo.matrixWorld));
  }

  private embarcando(): Encaixe {
    const { e, sobra, t } = this.embarque!;
    const { corpo } = e.agora;
    if (!sobra || t > 0.45) return corpo;
    // os primeiros instantes juntam o lugar em que ele parou com o começo do movimento
    const u = Math.max(0, 1 - t / 0.45) ** 2;
    const inicio = new Embarque('entrar', e.lado, this.cenaDo(this.embarque!.vao)).agora.corpo;
    const mais = (p: V3, de: V3, ate: V3): V3 => [p[0] + (de[0] - ate[0]) * u, p[1] + (de[1] - ate[1]) * u, p[2] + (de[2] - ate[2]) * u];
    const pe = (l: 'E' | 'D') => ({ ...corpo.pes[l], p: mais(corpo.pes[l].p, sobra.pes[l].p, inicio.pes[l].p) });
    return { ...corpo, quadril: mais(corpo.quadril, sobra.quadril, inicio.quadril), pes: { E: pe('E'), D: pe('D') } };
  }

  private dirigindo(): Encaixe {
    const e = sentar({ c: this.cabine, ...quemEmbarca(this.esqueleto), fora: 0, folga: 1, abre: 1 });
    return { ...e, maos: maosNoVolante(this.bordo.modelo) };
  }

  /** O carro está ao alcance da tecla de entrar. */
  get pertoDoCarro(): boolean {
    return this.modo === 'aPe' && distancia(this.forma, this.andante.x, this.andante.z).d < ALCANCE;
  }

  /** Distância do jogador até um ponto do mapa. */
  longeDe(x: number, z: number): number {
    return Math.hypot(this.andante.x - x, this.andante.z - z);
  }

  /** Em que ponto do carro ele está encostado, para testes. */
  get noCarro(): [number, number] {
    return noCarro(this.carro, this.andante.x, this.andante.z);
  }
}

export { noMapa };
