import { type PerspectiveCamera, Quaternion, type Scene, Vector3 } from 'three';
import type { CarroDoAtor } from './ator';
import type { Livre } from '../tela/camera-ape';
import { CameraAPe } from '../tela/camera-ape';
import type { ComandoAPe } from './andante';
import type { Multidao } from './mente/multidao';
import { type Avisar, Manobrista } from './manobrista';

/** Tempo de voo entre a câmera do carro e a de quem está a pé, em segundos. */
const VOO = 0.7;

/** O jogador fora do carro: o personagem, a câmera dele e a passagem de uma câmera para a outra. */
export class APe {
  readonly quem: Manobrista;
  readonly camera = new CameraAPe();
  private voo: { de: Vector3; giro: Quaternion; fov: number; t: number } | null = null;
  private bordo!: CarroDoAtor;
  /** Chamada quando ele senta ao volante ou pisa na rua. */
  aoTrocar: (fora: boolean) => void = () => undefined;
  private foraAntes = false;

  constructor(cena: Scene, public multidao: Multidao, avisar: Avisar) {
    this.quem = new Manobrista(cena, avisar);
  }

  assumir(b: CarroDoAtor): void {
    this.bordo = b;
    this.quem.assumir(b, (x, z, raio) => this.multidao.parados(x, z, raio, []));
  }

  get fora(): boolean {
    return this.quem.fora;
  }

  /** O que a tecla F faz agora, se faz alguma coisa. */
  get dica(): string | null {
    if (this.quem.modo === 'aPe') return this.quem.pertoDoCarro ? 'entrar no carro' : null;
    return this.quem.modo === 'dentro' && Math.abs(this.bordo.partida.carro.velocidade) <= 0.25 ? 'descer do carro' : null;
  }

  /** Ele pediu para descer andando e o carro acabou de parar. */
  get parouParaDescer(): boolean {
    return this.quem.querDescer && this.quem.podeDescer;
  }

  /** A tecla de entrar e sair. `dosOlhos` é a câmera do motorista: dali a passagem é um corte. */
  porta(camera: PerspectiveCamera, dosOlhos: boolean): void {
    const { quem } = this;
    if (quem.modo === 'dentro') quem.sair();
    else if (quem.modo === 'aPe') return quem.entrar();
    if (!quem.fora || this.foraAntes) return;
    this.camera.comecar(quem.naPorta!.rumo);
    if (!dosOlhos) this.voar(camera);
  }

  private voar(camera: PerspectiveCamera): void {
    this.voo = { de: camera.position.clone(), giro: camera.quaternion.clone(), fov: camera.fov, t: 0 };
  }

  /** Volta ao volante de uma vez: a missão recomeçou. */
  zerar(): void {
    this.quem.sentarJa();
    this.voo = null;
    this.conferir();
  }

  /** Aparece de pé noutro lugar, com a câmera atrás dele. É um corte: faça no escuro. */
  porEm({ x, z, rumo, y }: { x: number; z: number; rumo: number; y: number }): void {
    const { mundo } = this.bordo.partida;
    const olha = CameraAPe.comEspaco(rumo, [x, y, z], (de, direcao, ate) => mundo.livre(de, direcao, ate));
    this.quem.porEm(x, z, olha, y + 1.2);
    this.camera.comecar(olha);
    this.voo = null;
    this.conferir();
  }

  private conferir(): void {
    if (this.fora === this.foraAntes) return;
    this.foraAntes = this.fora;
    this.aoTrocar(this.fora);
  }

  passo(dt: number, c: ComandoAPe): void {
    if (!this.fora) return void (this.multidao.outros = []);
    this.quem.passo(dt, c, this.camera.rumo, this.multidao.pessoas);
    this.multidao.outros = this.quem.modo === 'aPe' || this.quem.modo === 'indo' ? [this.quem.andante] : [];
  }

  /** Câmera deste quadro, se ele está fora do carro. Devolve se cuidou dela. */
  enquadrar(camera: PerspectiveCamera, dt: number, dosOlhos: boolean): boolean {
    const sentou = !this.fora && this.foraAntes;
    if (sentou && !dosOlhos) this.voar(camera);
    this.conferir();
    if (!this.fora) return false;
    const { mundo } = this.bordo.partida;
    const livre: Livre = (de, direcao, ate) => mundo.livre(de, direcao, ate);
    const { vx, vz } = this.quem.andante;
    const { naPorta } = this.quem;
    if (naPorta) this.camera.virarPara(naPorta.rumo, dt);
    this.camera.atualizar(camera, naPorta?.pe ?? this.quem.pe, this.quem.modo === 'aPe' ? { vx, vz } : { vx: 0, vz: 0 }, livre, dt);
    return true;
  }

  /** Leva a câmera de onde estava até a nova, por cima do que quer que tenha cuidado dela. */
  suavizar(camera: PerspectiveCamera, dt: number): void {
    const v = this.voo;
    if (!v) return;
    v.t += dt / VOO;
    if (v.t >= 1) return void (this.voo = null);
    const u = v.t * v.t * (3 - 2 * v.t);
    camera.position.lerpVectors(v.de, camera.position.clone(), u);
    camera.quaternion.slerpQuaternions(v.giro, camera.quaternion.clone(), u);
    camera.fov = v.fov + (camera.fov - v.fov) * u;
  }

  /** Pose do quadro. */
  desenhar(dt: number, dosOlhos: boolean): void {
    const olhos = dosOlhos && !this.fora;
    this.quem.posar(dt, olhos);
    this.quem.corpo.malha.visible = !(this.fora && !this.voo && this.camera.colada);
  }
}
