import {
  BoxGeometry, CircleGeometry, Color, DirectionalLight, Fog, HemisphereLight, Mesh, MeshBasicMaterial, MeshStandardMaterial, type Object3D, PerspectiveCamera,
  PMREMGenerator, RingGeometry, Scene, type Texture, type WebGLRenderer,
} from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { limitar } from '../fisica/matematica';
import { contatoDe } from './contato';

const FUNDO = '#202427';
/** Sem ninguém mexendo o carro gira devagar, rad/s. */
const SOZINHO = 0.16;
/** Para que altura a câmera olha, de longe e de perto, quanto se pode chegar perto, quanto do raio é largura e o giro do prato sozinho. */
const DO_CARRO = { mira: [0.62, 0.62], perto: 0.55, largo: 1, sozinho: SOZINHO };

/** O que a lataria reflete: sala escura com três calhas de luz no teto e um painel de cada lado. */
function luzes(r: WebGLRenderer): Texture {
  const sala = new Scene();
  const caixa = (l: number, a: number, c: number, x: number, y: number, z: number, forca: number, tom = '#ffffff') => {
    const m = new Mesh(new BoxGeometry(l, a, c), new MeshBasicMaterial({ color: new Color(tom).multiplyScalar(forca) }));
    m.position.set(x, y, z);
    sala.add(m);
  };
  sala.background = new Color(0.035, 0.038, 0.042);
  caixa(40, 0.1, 40, 0, -1.2, 0, 0.09);
  for (const x of [-3.4, 0, 3.4]) caixa(0.75, 0.05, 15, x, 5.2, 0, 11, '#fff3e2');
  caixa(0.05, 2.2, 11, -9, 2.6, 0, 1.5, '#cfe0f2');
  caixa(0.05, 2.2, 11, 9, 2.6, 0, 1.1, '#ffd9b0');
  caixa(7, 1.6, 0.05, 0, 3, 11, 1.2);
  caixa(7, 1.6, 0.05, 0, 3, -11, 0.8);
  const gerador = new PMREMGenerator(r);
  const alvo = gerador.fromScene(sala, 0.008, 0.1, 60);
  gerador.dispose();
  return alvo.texture;
}

/** Estúdio da garagem: o carro num prato giratório, com luz de cima para mostrar a pintura. */
export class Estudio {
  readonly cena = new Scene();
  readonly camera = new PerspectiveCamera(30, 1, 0.1, 60);
  private readonly aro: Mesh;
  private noPrato: Object3D | null = null;
  private vista = DO_CARRO;
  private raio = 2.4;
  private giro = 0.7;
  private rapidez = SOZINHO;
  private altura = 0.2;
  private zoom = 1;
  private querZoom = 1;
  private solto = 0;

  constructor(r: WebGLRenderer) {
    const { cena } = this;
    cena.background = new Color(FUNDO);
    cena.fog = new Fog(FUNDO, 9, 26);
    cena.environment = luzes(r);
    const piso = new Mesh(new CircleGeometry(40, 48), new MeshStandardMaterial({ color: '#4a4e51', roughness: 0.42, metalness: 0 }));
    piso.rotation.x = -Math.PI / 2;
    piso.receiveShadow = true;
    this.aro = new Mesh(new RingGeometry(0.985, 1, 96), new MeshBasicMaterial({ color: '#d8d5cc', transparent: true, opacity: 0.35 }));
    this.aro.rotation.x = -Math.PI / 2;
    this.aro.position.y = 0.004;
    const chave = new DirectionalLight('#fff1dd', 1.5);
    chave.position.set(3.5, 9, 4.5);
    chave.castShadow = true;
    chave.shadow.mapSize.set(2048, 2048);
    Object.assign(chave.shadow.camera, { left: -8, right: 8, top: 8, bottom: -8, near: 1, far: 24 });
    chave.shadow.bias = -0.0004;
    chave.shadow.normalBias = 0.03;
    chave.shadow.radius = 5;
    cena.add(piso, this.aro, chave, chave.target, new HemisphereLight('#dfe8f2', '#3a3632', 0.25));
  }

  /** Põe este carro no prato. Quem o tirou da rua é que devolve. */
  receber(modelo: ModeloCarro, ficha: FichaCarro): void {
    this.liberar();
    const { grupo, rodas } = modelo;
    this.noPrato = grupo;
    this.vista = DO_CARRO;
    grupo.position.set(0, 0, 0);
    grupo.quaternion.identity();
    const [zd, bd, bt] = [ficha.entreEixos / 2, ficha.bitolaDianteira / 2, ficha.bitolaTraseira / 2];
    ([[rodas.de, bd, zd, 0.32], [rodas.dd, -bd, zd, 0.32], [rodas.te, bt, -zd, 0], [rodas.td, -bt, -zd, 0]] as const).forEach(([g, x, z, vira]) => {
      g.position.set(x, ficha.raioRoda, z);
      g.rotation.set(0, vira, 0, 'YXZ');
    });
    modelo.volante.rotation.z = -1.9;
    const r = ficha.raioRoda;
    contatoDe(grupo)?.assentar([r, r, r, r]);
    this.cena.add(grupo);
    this.raio = Math.hypot(ficha.comprimento, ficha.largura) / 2;
    this.aro.scale.setScalar(this.raio + 0.5);
  }

  /** Alguém de pé no prato, com esta altura. De perto, o que se vê é o rosto. */
  receberGente(grupo: Object3D, alto: number): void {
    if (this.noPrato !== grupo) {
      this.liberar();
      this.cena.add((this.noPrato = grupo));
      [this.giro, this.altura] = [0.35, 0.06];
    }
    // gente não gira sozinha: quem escolhe o rosto quer ver o rosto
    this.vista = { mira: [alto * 0.5, alto * 0.93], perto: 0.27, largo: 0.5, sozinho: 0 };
    this.raio = alto * 0.88;
    this.aro.scale.setScalar(0.62);
  }

  liberar(): void {
    if (this.noPrato) this.cena.remove(this.noPrato);
    this.noPrato = null;
  }

  /** Vai para perto (1) ou para longe (0) aos poucos. */
  chegar(quanto: number): void {
    this.querZoom = 1 + (this.vista.perto * 1.15 - 1) * quanto;
  }

  arrastar(dx: number, dy: number): void {
    this.giro += dx * 0.006;
    this.rapidez = limitar(dx * 0.36, -4, 4);
    this.solto = 0;
    this.altura = limitar(this.altura + dy * 0.004, 0.03, 1.1);
  }

  aproximar(passos: number): void {
    this.zoom = this.querZoom = limitar(this.zoom * Math.exp(passos * 0.0012), this.vista.perto, 1.25);
  }

  /** `ocupado` são os pontos que o painel toma na esquerda: o carro fica no meio do resto. */
  quadro(r: WebGLRenderer, largura: number, altura: number, ocupado: number, dt: number): void {
    const { camera, noPrato, vista } = this;
    // o empurrão do dedo morre e o prato volta ao passo de sempre
    this.solto += dt;
    this.rapidez += (vista.sozinho - this.rapidez) * (1 - Math.exp(-dt / 0.5));
    if (this.solto > 0.05) this.giro += this.rapidez * dt;
    if (noPrato) noPrato.rotation.y = this.giro;
    this.zoom += (this.querZoom - this.zoom) * (1 - Math.exp(-dt / 0.18));
    const livre = Math.max(200, largura - ocupado);
    const meio = Math.tan((camera.fov * Math.PI) / 360);
    // cabe em pé e deitado, no espaço que sobra ao lado do painel
    const longe = (Math.max((this.raio * vista.largo) / ((meio * livre) / altura), (this.raio * 0.62) / meio) * 1.02 + 0.6) * this.zoom;
    const mira = vista.mira[0]! + (vista.mira[1]! - vista.mira[0]!) * limitar((1 - this.zoom) / (1 - vista.perto), 0, 1);
    camera.position.set(0, mira + Math.sin(this.altura) * longe, Math.cos(this.altura) * longe);
    camera.lookAt(0, mira, 0);
    camera.aspect = largura / altura;
    camera.setViewOffset(largura, altura, -ocupado / 2, 0, largura, altura);
    camera.updateProjectionMatrix();
    r.info.reset();
    r.shadowMap.needsUpdate = true;
    r.render(this.cena, camera);
  }
}
