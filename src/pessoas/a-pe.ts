import { type PerspectiveCamera, Quaternion, type Scene, Vector3 } from 'three';
import type { CarroDoAtor } from './ator';
import type { Livre } from '../tela/camera-ape';
import { CameraAPe } from '../tela/camera-ape';
import type { CarroDaRua } from '../fisica/frota';
import type { Pose } from '../mapa/vaga';
import type { ComandoAPe } from './andante';
import type { Multidao } from './mente/multidao';
import { ALCANCE, type Avisar, Manobrista } from './manobrista';
import { menorAngulo } from './anim/passos';
import { degrau } from './corpo/tecelao';
import { sumico } from './sumir';
import { limitar } from '../fisica/matematica';

/** Tempo de voo entre a câmera do carro e a de quem está a pé, em segundos. */
const VOO = 0.7;
/** Ninguém entra num carro mais rápido que isto, em m/s. */
const ANDANDO = 0.25;
/** Entre carros lado a lado vale o que ele olha: metros a mais para um carro de lado, e o dobro para um às costas. */
const DE_LADO = 1.1;
/** E ganha o que a missão espera que ele pegue, se estiver tão perto quanto os outros, em metros. */
const ESPERADO = 0.8;
/** Para onde ele olha com a câmera, em radianos do corpo dele: menos que isto não conta, o máximo do pescoço, e onde desiste de olhar para trás. */
const OLHA = { menos: 0.2, max: 1.1, some: [1.7, 2.5] } as const;

/** O jogador fora do carro: o personagem, a câmera dele e a passagem de uma câmera para a outra. */
export class APe {
  readonly quem: Manobrista;
  readonly camera = new CameraAPe();
  private voo: { de: Vector3; giro: Quaternion; fov: number; perto: number; t: number } | null = null;
  private bordo!: CarroDoAtor;
  /** Chamada quando ele senta ao volante ou pisa na rua. */
  aoTrocar: (fora: boolean) => void = () => undefined;
  /** Vai entrar num carro que não é o último em que esteve. */
  aoEscolher: (c: CarroDaRua) => void = () => undefined;
  /** O que não deixa entrar neste carro, quando a missão tem regra para isso. */
  barrar: (c: CarroDaRua) => string | null = () => null;
  /** De quem é este carro, para dizer em qual ele vai entrar, quando a missão sabe. */
  dono: (c: CarroDaRua) => string | null = () => null;
  /** O carro que a missão espera que ele pegue agora. */
  esperado: () => CarroDaRua | null = () => null;
  /** O carro ao alcance da mão: qualquer um da rua. */
  alvo: CarroDaRua | null = null;
  private foraAntes = false;
  /** De onde se vê este quadro. */
  private olho: Vector3 | null = null;

  constructor(cena: Scene, public multidao: Multidao, private readonly avisar: Avisar) {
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
    if (this.quem.modo === 'aPe') {
      const dono = this.podeEntrar ? this.dono(this.alvo!) : null;
      return dono ? `entrar no carro: ${dono}` : this.podeEntrar ? 'entrar no carro' : null;
    }
    return this.quem.modo === 'dentro' && Math.abs(this.bordo.partida.carro.velocidade) <= 0.25 ? 'descer do carro' : null;
  }

  /** Há um carro ao alcance da mão, e ele pode levar. */
  get podeEntrar(): boolean {
    return !!this.alvo && !this.barrar(this.alvo);
  }

  /** Ele pediu para descer andando e o carro acabou de parar. */
  get parouParaDescer(): boolean {
    return this.quem.querDescer && this.quem.podeDescer;
  }

  /** A tecla de entrar e sair. `dosOlhos` é a câmera do motorista: dali a passagem é um corte. */
  porta(camera: PerspectiveCamera, dosOlhos: boolean): void {
    const { quem } = this;
    if (quem.modo === 'dentro') quem.sair();
    else if (quem.modo === 'aPe') return this.entrar();
    if (!quem.fora || this.foraAntes) return;
    this.camera.comecar(quem.naPorta?.rumo ?? quem.rumo);
    if (!dosOlhos) this.voar(camera);
  }

  private entrar(): void {
    const { alvo } = this;
    const nao = alvo && this.barrar(alvo);
    if (nao) return this.avisar(nao, 'ruim');
    if (alvo && Math.abs(alvo.carro.velocidade) > ANDANDO) return this.avisar('Esse carro está andando', 'ruim');
    if (alvo && alvo !== this.bordo.partida.dele) this.aoEscolher(alvo);
    this.quem.entrar();
  }

  /** A próxima câmera, qualquer que seja, começa de onde esta está e vai até o lugar dela. */
  voar(camera: PerspectiveCamera): void {
    this.voo = { de: camera.position.clone(), giro: camera.quaternion.clone(), fov: camera.fov, perto: camera.near, t: 0 };
  }

  /** Volta ao volante de uma vez: a missão recomeçou. */
  zerar(): void {
    this.quem.sentarJa();
    this.voo = null;
    this.conferir();
  }

  /** Aparece de pé, sem ter descido de carro nenhum, com a câmera atrás dele. `chao` é a altura do piso ali. É um corte: faça no escuro. */
  comecar({ x, z, rumo }: Pose, chao: number): void {
    const { mundo } = this.bordo.partida;
    // as paredes que ele atravessava onde estava voltam a valer: o chão daqui pode ser uma delas
    mundo.vazados = this.quem.andante.caminhante.atravessar([]);
    const olha = CameraAPe.comEspaco(rumo, [x, chao, z], (de, direcao, ate) => mundo.livre(de, direcao, ate));
    this.quem.porEm(x, z, olha, chao + 1);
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
    const { modo } = this.quem;
    const perto = modo === 'aPe' ? this.escolher() : null;
    this.alvo = perto && this.bordo.pronto(perto) ? perto : null;
    if (!this.fora) return void (this.multidao.outros = []);
    this.quem.passo(dt, c, this.camera.rumo, this.multidao.pessoas);
    this.multidao.outros = this.quem.modo === 'aPe' || this.quem.modo === 'indo' ? [this.quem.andante] : [];
  }

  /** Dos carros ao alcance, o que ele parece querer: perto, na frente dos olhos ou o que a missão espera. */
  private escolher(): CarroDaRua | null {
    const { x, z, corpo } = this.quem.andante;
    const [s, c] = [Math.sin(this.camera.rumo), Math.cos(this.camera.rumo)];
    const esperado = this.esperado();
    return this.bordo.partida.frota.perto(x, z, ALCANCE - 0.1, corpo.y, (carro) => {
      const [px, , pz] = carro.objeto.pos;
      const longe = Math.hypot(px - x, pz - z) || 1;
      return DE_LADO * (1 - ((px - x) * s + (pz - z) * c) / longe) - (carro === esperado ? ESPERADO : 0);
    });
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
    this.olho = camera.position;
    const v = this.voo;
    if (!v) return;
    v.t += dt / VOO;
    if (v.t >= 1) return void (this.voo = null);
    const u = v.t * v.t * (3 - 2 * v.t);
    camera.position.lerpVectors(v.de, camera.position.clone(), u);
    camera.quaternion.slerpQuaternions(v.giro, camera.quaternion.clone(), u);
    camera.fov = v.fov + (camera.fov - v.fov) * u;
    // a vista de cima corta o que está perto da lente: ainda rente ao carro, ela o abriria ao meio
    camera.near = v.perto + (camera.near - v.perto) * u * u;
  }

  /** Pose do quadro. Espremido entre a câmera e um muro, ele some aos poucos para não tapar a rua. `esperando`: o jogo está parado num menu. */
  desenhar(dt: number, dosOlhos: boolean, esperando = false): void {
    const { quem } = this;
    const sentado = quem.modo === 'dentro';
    quem.corpo.sumida = !sentado && this.olho ? sumico(this.olho, quem.naPorta?.pe ?? quem.pe, true) : 0;
    quem.animador.encara = quem.modo === 'aPe' && !esperando && !quem.ocupado ? this.paraOnde() : null;
    quem.posar(dt, dosOlhos && sentado, esperando);
  }

  /** Quem joga olha em volta com a câmera, e a cabeça dele vai junto até onde o pescoço deixa. Com ela às costas ou de frente para ele, ele olha à toa. */
  private paraOnde(): { h: number; v: number } | null {
    const { camera, quem } = this;
    const h = menorAngulo(camera.rumo - quem.rumo);
    if (Math.abs(h) < OLHA.menos && quem.rapidez < 0.1) return null;
    const some = degrau(OLHA.some[1], OLHA.some[0], Math.abs(h));
    return some > 0 ? { h: limitar(h * 0.85, -OLHA.max, OLHA.max) * some, v: limitar(-camera.altura * 0.7, -0.35, 0.4) * some } : null;
  }
}
