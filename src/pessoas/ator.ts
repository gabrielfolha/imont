import type { Scene } from 'three';
import type { Bordo } from '../bordo';
import { Caminhante } from '../fisica/caminhante';
import type { V3 } from '../fisica/matematica';
import { Andante } from './andante';
import { Animador } from './anim/animador';
import type { Aparencia } from './aparencia';
import { Corpo3D } from './corpo3d';
import { criarEsqueleto } from './esqueleto';
import type { Vizinho } from './mente/desvio';
import { distancia } from './mente/plano';
import { type Vao, darAVolta, lugarParaEscapar, noCarro } from './mente/vao';
import { type CarroComPortas, type Parados, PelaPorta } from './pela-porta';
import type { LadoCarro } from './portas';

export type Modo = 'dentro' | 'saindo' | 'aPe' | 'indo' | 'entrando';
/** O carro como o ator precisa dele. */
export type CarroDoAtor = Pick<Bordo, 'ficha' | 'modelo' | 'partida' | 'pronto'>;

/** Quem anda com a física do lugar, senta no carro e passa pela porta dele: a base do personagem do jogador. */
export class Ator {
  modo: Modo = 'aPe';
  animador!: Animador;
  corpo!: Corpo3D;
  porta!: PelaPorta;
  andante!: Andante;
  protected bordo!: CarroDoAtor;
  protected caminho: { pontos: [number, number][]; vao: Vao; ha: number; parado: number } | null = null;
  private parados: Parados = () => [];
  /** Vai no banco do passageiro deste carro, que é de outra pessoa. */
  carona: CarroComPortas | null = null;

  constructor(private readonly cena: Scene, aparencia: Aparencia, private readonly semente: number, nivel = 0) {
    this.encarnar(aparencia, nivel);
  }

  private encarnar(aparencia: Aparencia, nivel: number): void {
    const esqueleto = criarEsqueleto(aparencia);
    this.corpo = new Corpo3D(aparencia, esqueleto, nivel);
    this.animador = new Animador(esqueleto, aparencia, this.semente, (x, z) => this.chao(x, z));
    this.porta = new PelaPorta(this.animador, this.corpo, (x, z, de, ate) => this.chaoEm(x, z, de, ate));
    this.cena.add(this.corpo.malha);
  }

  /** Troca de corpo e de roupa sem sair do lugar: faça no escuro ou com o jogo parado. Falso no meio de passar por uma porta. */
  vestir(aparencia: Aparencia): boolean {
    if (this.modo !== 'aPe' && this.modo !== 'dentro') return false;
    const { corpo, porta: { banco } } = this;
    this.encarnar(aparencia, corpo.nivelAtual);
    this.corpo.preparar(corpo.nivelAtual);
    this.corpo.malha.visible = corpo.malha.visible;
    corpo.malha.removeFromParent();
    corpo.destruir();
    if (!this.andante) return true;
    this.porta.assumir(this.carona ?? this.doBordo, false);
    this.porta.banco = banco;
    if (this.modo === 'aPe') this.animador.colocar(this.andante.corpo);
    return true;
  }

  /** O carro da vez, e o mundo da física que veio com ele. Quem estava a pé continua a pé, onde estava. */
  assumir(bordo: CarroDoAtor, parados: Parados): void {
    if (this.carona) {
      this.carona = null;
      this.porta.banco = 'E';
      this.modo = 'aPe';
    }
    const onde = this.andante && this.modo === 'aPe' ? this.andante.corpo : null;
    if (this.modo !== 'aPe') this.modo = 'dentro';
    this.bordo = bordo;
    this.parados = parados;
    this.caminho = null;
    this.porta.assumir(this.doBordo);
    this.andante = new Andante(new Caminhante(bordo.partida.mundo, onde ? [onde.x, onde.y, onde.z] : [0, 0, 0]));
    if (onde) this.andante.parar(onde.rumo);
  }

  private get doBordo(): CarroComPortas {
    const { ficha, modelo, partida } = this.bordo;
    return { ficha, modelo, foto: () => partida.foto() };
  }

  /** Vai para o banco do passageiro do carro de outra pessoa. Falso: nenhuma porta dele abre aqui. */
  pegarCarona(carro: CarroComPortas): boolean {
    this.porta.assumir(carro, false);
    this.porta.banco = 'D';
    this.carona = carro;
    if (this.subir()) return true;
    this.largarCarona();
    return false;
  }

  /** Já está fora do carro do outro: a porta volta a ser a do carro da vez. */
  largarCarona(): void {
    if (!this.carona) return;
    this.carona = null;
    this.porta.banco = 'E';
    this.porta.assumir(this.doBordo);
  }

  /** O corpo sai do mundo da física junto com o carro. */
  largar(): void {
    this.andante.caminhante.destruir();
  }

  /** Senta de uma vez, sem animação. */
  sentarJa(): void {
    this.porta.largar();
    this.animador.cortar();
    this.modo = 'dentro';
    this.caminho = null;
  }

  /** Aparece de pé noutro lugar. */
  porEm(x: number, z: number, rumo: number, de = this.porta.onde.y + 2.5): void {
    this.sentarJa();
    this.modo = 'aPe';
    this.dePe(x, this.chaoEm(x, z, de, 8), z, rumo);
  }

  private dePe(x: number, y: number, z: number, rumo: number): void {
    this.andante.caminhante.colocar([x, y + 0.01, z]);
    this.andante.parar(rumo);
    this.animador.colocar(this.andante.corpo);
  }

  /** Não está ao volante: a pé, passando pela porta ou de carona. */
  get fora(): boolean {
    return this.modo !== 'dentro' || this.carona !== null;
  }

  /** Metros até a lataria. */
  get ateOCarro(): number {
    return distancia(this.porta.forma, this.andante.x, this.andante.z).d;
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
    return this.porta.vaos(this.parados);
  }

  /** Desce do carro pela porta do seu lado ou, sem espaço, pela outra. Devolve por qual, ou nulo se nenhuma abre. */
  protected descer(): LadoCarro | null {
    const vaos = this.vaos();
    const vao = vaos.find((v) => v.lado === this.porta.banco) ?? vaos[0];
    if (!vao) return null;
    this.porta.sair(vao);
    this.modo = 'saindo';
    return vao.lado;
  }

  /** Nenhuma porta abre: aparece de pé no chão livre mais perto, de costas para o carro. Devolve falso se não há onde. */
  protected escapar(): boolean {
    const { x, y, z } = this.porta.onde;
    const { mundo } = this.bordo.partida;
    const noNivel = (px: number, pz: number) => Math.abs(1.1 - mundo.livre([px, y + 1.1, pz], [0, -1, 0], 2)) < 0.6;
    const onde = lugarParaEscapar(this.porta.forma, this.parados(x, z, 14), [x, z], noNivel);
    if (!onde) return false;
    this.porEm(...onde, Math.atan2(onde[0] - x, onde[1] - z), y + 1.1);
    return true;
  }

  /** Vai até a porta melhor de usar daqui e entra. Devolve falso se nenhuma abre. */
  protected subir(): boolean {
    const { x, z } = this.andante;
    const melhor = melhorPorta(this.porta, this.vaos(), x, z);
    if (!melhor) return false;
    this.caminho = { ...melhor, ha: 0, parado: 0 };
    this.modo = 'indo';
    return true;
  }

  /** Anda até a porta. Devolve se ainda está no caminho. */
  protected aproximar(dt: number, correr: boolean, gente: readonly Vizinho[]): void {
    const c = this.caminho!;
    c.ha += dt;
    c.parado = Math.hypot(this.andante.vx, this.andante.vz) < 0.2 ? c.parado + dt : 0;
    const [x, z] = c.pontos[0]!;
    const ultimo = c.pontos.length === 1;
    if (!this.andante.irAte(dt, x, z, !ultimo, gente, correr)) return;
    if (!ultimo) return void c.pontos.shift();
    this.andante.virar(dt, c.vao.rumo, 9);
    if (!this.andante.deFrente(c.vao.rumo, 0.12)) return;
    this.porta.entrar(c.vao, this.andante.rumo);
    this.caminho = null;
    this.modo = 'entrando';
  }

  protected desistir(): void {
    this.caminho = null;
    this.modo = 'aPe';
  }

  /** Passa pela porta, se está passando. */
  protected embarcar(dt: number): void {
    const fim = this.porta.avancar(dt);
    if (!fim) return;
    if (fim.sentido === 'entrar') return void (this.modo = 'dentro');
    this.modo = 'aPe';
    this.dePe(fim.vao.x, fim.y, fim.vao.z, fim.vao.rumo);
  }

  /** Onde os pés de quem anda estão. */
  get pe(): V3 {
    return this.andante.caminhante.pos;
  }

  /** Passando pela porta: o chão ao lado dela e o rumo de quem olha de fora, por trás. */
  get naPorta(): { pe: V3; rumo: number } | null {
    return this.porta.lugar;
  }

  /** Faz a pose do quadro. `semCabeca` é para a câmera que está nos olhos dele; `esperando`, para o jogo parado num menu: ele fica de pé, respirando. */
  posar(dt: number, semCabeca = false, esperando = false): void {
    this.animador.soRespira = esperando;
    if (this.modo !== 'aPe' && this.modo !== 'indo') return this.porta.posar(dt, semCabeca);
    const c = esperando ? { ...this.andante.corpo, vx: 0, vz: 0 } : this.andante.corpo;
    this.animador.atualizar(dt, c);
    this.corpo.mostrar(this.animador.armacao, [c.x, c.y + 0.9, c.z]);
  }

  /** Em que ponto do carro ele está encostado. */
  get noCarro(): [number, number] {
    return noCarro(this.porta.onde, this.andante.x, this.andante.z);
  }

  destruir(): void {
    this.sentarJa();
    this.largar();
    this.corpo.malha.removeFromParent();
    this.corpo.destruir();
  }
}

/** A porta que sai mais em conta para quem está neste ponto, e por onde dar a volta no carro até ela. */
export function melhorPorta(porta: PelaPorta, vaos: readonly Vao[], x: number, z: number): { vao: Vao; pontos: [number, number][] } | null {
  let melhor: { vao: Vao; pontos: [number, number][] } | null = null;
  let menor = Infinity;
  for (const vao of vaos) {
    const pontos = darAVolta(porta.forma, [x, z], [vao.x, vao.z]);
    let [metros, de]: [number, [number, number]] = [vao.lado === porta.banco ? 0 : 1.6, [x, z]];
    for (const p of pontos) {
      metros += Math.hypot(p[0] - de[0], p[1] - de[1]);
      de = p;
    }
    if (metros < menor) [menor, melhor] = [metros, { vao, pontos }];
  }
  return melhor;
}
