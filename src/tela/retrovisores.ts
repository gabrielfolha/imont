import {
  type BufferAttribute, Color, HalfFloatType, LinearFilter, type Mesh, MeshBasicMaterial, Mesh as Malha, MeshPhysicalMaterial, OrthographicCamera, PerspectiveCamera,
  RepeatWrapping, Scene, Shape, ShapeGeometry, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { pontas } from '../fisica/forma';
import { limitar } from '../fisica/matematica';
import type { Aquecimento } from './aquecer';

interface Espelho {
  vidro: Mesh;
  camera: PerspectiveCamera;
  alvo: WebGLRenderTarget;
  /** De onde e para onde o espelho olha, no espaço do carro. Dobrado, ou com a porta aberta, o olhar vai junto com ele. */
  centro: Vector3;
  direcao: Vector3;
}

/**
 * Quadro do espelho na tela, em pontos: largura, altura e quanto cresce na ré. O de dentro encolhe para os de fora
 * caberem. Os da câmera do motorista ficam nos cantos e não mudam.
 */
const NA_TELA = [
  { l: 236, a: 146, re: 1.4 },
  { l: 330, a: 88, re: 0.72 },
  { l: 236, a: 146, re: 1.4 },
] as const;
/** Entre um quadro e outro, e do meio da tela até a beira esquerda dos três, em pontos. */
const [VAO, MEIO_DOS_TRES] = [19, 420];

/**
 * Quanto cada espelho mostra de lado a lado, em graus. O do motorista é plano: mostra pouco, e o que está atrás aparece
 * quase do tamanho que tem. O do passageiro é convexo: mostra mais, e tudo fica um pouco menor e parece mais longe.
 */
const LARGURAS = { motorista: 21, dentro: 32, passageiro: 30 };
/** Onde a quina de trás do próprio carro aparece nos de fora: a esta parte da largura, contando da beira de dentro. */
const LATARIA = 0.19;
/** Quanto os de fora olham para baixo, e o de dentro (tangentes). */
const [ABAIXO, ABAIXO_DENTRO] = [0.058, 0.045];
/** Pontos por unidade de tangente da vista principal: o espelho troca as construções pela versão simples na proporção. */
const VISTA = 860;
/** Até onde os espelhos enxergam (m): dali em diante a rua já some na neblina. */
const ALCANCE = 170;

/**
 * Na câmera do motorista: largura do quadro (parte da tela, com teto em pontos), onde ele começa e entre que alturas da tela acaba, para não cobrir o espelho de dentro nem o para-brisa.
 */
const NO_CANTO = { parte: 0.22, teto: 420, alto: 18, margem: 20, fim: [0.19, 0.262] } as const;
/**
 * Carros em que o espelho direito baixa sozinho na ré: só os modernos e caros têm isso. Ele para no meio do caminho
 * (radianos): mostra a guia perto da roda sem perder o para-choque de quem está atrás.
 */
export const BAIXAM: ReadonlySet<string> = new Set(['lumiar-s5', 'major', 'sterna', 'tufao']);
const TOMBO = 0.08;
/** Tempo para os quadros crescerem e o espelho baixar (s). */
const TEMPO_RE = 0.35;

/** A câmera fica na beira de fora do espelho (m): do meio dele, a porta esconderia a roda de trás. */
const BEIRA = 0.15;

export type Quais = 'tres' | 'direito' | 'dois';

/**
 * Quanto do brilho fica na lateral do próprio carro vista pelo espelho. O espelho olha rente à
 * lataria, e ali o verniz reflete quase tudo: numa rua de verdade ele mostraria o chão e o muro, mas o reflexo
 * do jogo é só o céu, e um carro preto apareceria claro.
 */
const BRILHO_RENTE = { pintura: 0.12, vidro: 0.4 };

/**
 * Três retrovisores de verdade: cada um é uma câmera olhando para trás a partir do espelho.
 * A imagem sai de lado certo por causa da textura invertida na horizontal: o que está à
 * esquerda do carro aparece no lado esquerdo do espelho.
 */
export class Retrovisores {
  private readonly espelhos: Espelho[];
  private readonly quadros = new Scene();
  private readonly cameraTela = new OrthographicCamera();
  private readonly paineis: Malha[] = [];
  private readonly brilhantes: { m: MeshPhysicalMaterial; resto: number }[] = [];
  private vez = 0;
  /** Quanto da mudança da ré já aconteceu, de 0 a 1: o tamanho dos quadros e o espelho direito. */
  private cresceu = 0;
  private baixou = 0;
  private readonly baixa: boolean;

  constructor(modelo: ModeloCarro, ficha: FichaCarro) {
    this.baixa = BAIXAM.has(ficha.id);
    const { esquerdo, interno, direito } = modelo.retrovisores;
    const criar = (vidro: Mesh, direcao: Vector3, larguraGraus: number, larguraNaTela: number, l: number, a: number): Espelho => {
      const alvo = new WebGLRenderTarget(l, a, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples: 4 });
      alvo.texture.wrapS = RepeatWrapping;
      alvo.texture.repeat.x = -1;
      const alturaGraus = (2 * Math.atan(Math.tan((larguraGraus * Math.PI) / 360) * (a / l)) * 180) / Math.PI;
      const camera = new PerspectiveCamera(alturaGraus, l / a, 0.04, ALCANCE);
      // depois de pronta a projeção, isto só vale para a distância em que as construções mudam de versão
      camera.zoom = Math.min(1, larguraNaTela / 2 / Math.tan((larguraGraus * Math.PI) / 360) / VISTA);
      vidro.updateMatrix();
      endireitarUV(vidro);
      vidro.material = new MeshBasicMaterial({ map: alvo.texture, fog: false });
      const centro = vidro.position.clone();
      centro.x += Math.sign(direcao.x) * BEIRA;
      return { vidro, camera, alvo, direcao: direcao.normalize(), centro };
    };
    const quina = pontas(ficha).traseira + 0.28;
    /** Regula um espelho de fora como numa oficina: a lataria aparece numa beirada só, que é a referência de distância. */
    const regular = (vidro: Mesh, lado: 1 | -1, graus: number) => {
      const { x, z } = vidro.position;
      const ateQuina = Math.atan2(Math.abs(x) + BEIRA - ficha.largura / 2, z - quina);
      const daBeira = Math.atan((1 - 2 * LATARIA) * Math.tan((graus * Math.PI) / 360));
      return new Vector3(lado * Math.tan(Math.max(0.004, daBeira - ateQuina)), -ABAIXO, -1);
    };
    const { motorista, dentro, passageiro } = LARGURAS;
    this.espelhos = [
      criar(esquerdo, regular(esquerdo, 1, motorista), motorista, NA_TELA[0].l, 590, 365),
      criar(interno, new Vector3(0, -ABAIXO_DENTRO, -1), dentro, NA_TELA[1].l, 660, 176),
      criar(direito, regular(direito, -1, passageiro), passageiro, NA_TELA[2].l, 590, 365),
    ];
    this.criarPaineis();
    modelo.grupo.traverse((o) => {
      const m = (o as Mesh).material;
      if (m instanceof MeshPhysicalMaterial && (m.name === 'pintura' || m.name === 'vidro') && !this.brilhantes.some((b) => b.m === m)) this.brilhantes.push({ m, resto: BRILHO_RENTE[m.name] });
    });
  }

  /** O que precisa ser compilado: a rua vista pelo espelho e a moldura na tela. */
  passadas(cena: Scene): Aquecimento['passadas'] {
    const { camera, alvo } = this.espelhos[0]!;
    return [{ cena, camera, alvo }, { cena: this.quadros, camera: this.cameraTela, alvo: null }];
  }

  /** Com a ré engatada os quadros crescem e, nos carros que têm isso, o espelho direito baixa se o jogador quiser. */
  engatar(re: boolean, quer: boolean, dt: number): void {
    const parte = 1 - Math.exp(-dt / TEMPO_RE);
    this.cresceu += (Number(re) - this.cresceu) * parte;
    this.baixou += (Number(re && quer && this.baixa) - this.baixou) * parte;
  }

  /** Redesenha os próximos `quantos` espelhos da fila. O carro precisa estar com as matrizes em dia. */
  desenhar(r: WebGLRenderer, cena: Scene, modelo: ModeloCarro, quantos: number): void {
    if (quantos === 0) return;
    for (const e of this.espelhos) e.vidro.visible = false;
    const vernizes = this.brilhantes.map(({ m }) => m.clearcoat);
    for (const { m, resto } of this.brilhantes) {
      m.clearcoat *= resto;
      m.specularIntensity = resto;
    }
    for (let i = 0; i < quantos; i++) {
      const e = this.espelhos[this.vez]!;
      this.vez = (this.vez + 1) % this.espelhos.length;
      const base = e.vidro.parent!;
      const olho = base.localToWorld(e.centro.clone());
      const ponto = base.localToWorld(e.centro.clone().add(e.direcao));
      e.camera.position.copy(olho);
      e.camera.up.set(0, 1, 0).applyQuaternion(modelo.grupo.quaternion);
      e.camera.lookAt(ponto);
      if (e === this.espelhos[2]) e.camera.rotateX(-TOMBO * this.baixou);
      r.setRenderTarget(e.alvo);
      r.render(cena, e.camera);
    }
    r.setRenderTarget(null);
    for (const e of this.espelhos) e.vidro.visible = true;
    this.brilhantes.forEach(({ m }, i) => {
      m.clearcoat = vernizes[i]!;
      m.specularIntensity = 1;
    });
  }

  destruir(): void {
    for (const { alvo, vidro } of this.espelhos) {
      alvo.dispose();
      vidro.geometry.dispose();
      (vidro.material as MeshBasicMaterial).dispose();
    }
    for (const p of this.paineis) p.geometry.dispose();
  }

  private criarPaineis(): void {
    this.espelhos.forEach((e, i) => {
      const { l, a } = NA_TELA[i]!;
      const moldura = new Malha(arredondado(l + 8, a + 8, 14), new MeshBasicMaterial({ color: new Color('#0d0f11'), toneMapped: false }));
      const vidro = new Malha(arredondado(l, a, 10), new MeshBasicMaterial({ map: e.alvo.texture }));
      vidro.position.z = 1;
      moldura.add(vidro);
      this.quadros.add(moldura);
      this.paineis.push(moldura);
    });
  }

  /**
   * Mostra os espelhos por cima da imagem: os três no alto (câmeras de fora) ou só os de fora, nos cantos de cima
   * (câmera do motorista). `direita` é o que já está ocupado na borda direita e `esquerda` onde o canto de cima desse
   * lado fica livre, em pontos; `livre`, a parte da altura da tela acima do espelho de dentro.
   */
  desenharNaTela(r: WebGLRenderer, largura: number, altura: number, quais: Quais, direita = 0, livre = 0.25, esquerda = 92): void {
    const c = this.cameraTela;
    c.left = -largura / 2;
    c.right = largura / 2;
    c.top = altura / 2;
    c.bottom = -altura / 2;
    c.near = -10;
    c.far = 10;
    c.updateProjectionMatrix();
    // cabem entre o quadro da missão e a borda, em qualquer largura
    const escala = Math.max(0.45, Math.min(1, (largura / 2 - 294) / 424));
    const { l, a } = NA_TELA[2];
    const tamanhos = NA_TELA.map((q) => escala * (1 + (q.re - 1) * this.cresceu));
    // de ré os três se juntam a partir da beira esquerda, e quem cresce avança para a direita
    let x = -MEIO_DOS_TRES * escala;
    const meios = NA_TELA.map((q, i) => {
      const meio = x + (q.l * tamanhos[i]!) / 2;
      x += q.l * tamanhos[i]! + VAO * escala;
      return meio;
    });
    const canto = Math.min(NO_CANTO.teto / l, (largura * NO_CANTO.parte) / l, (altura * limitar(livre, ...NO_CANTO.fim) - NO_CANTO.alto) / a);
    this.paineis.forEach((p, i) => {
      const q = NA_TELA[i]!;
      p.visible = quais === 'tres' || i === 2 || (quais === 'dois' && i === 0);
      const s = quais === 'tres' ? tamanhos[i]! : canto;
      p.scale.setScalar(s);
      if (quais === 'tres') return void p.position.set(meios[i]!, altura / 2 - 18 - (q.a / 2) * s, 0);
      const beira = largura / 2 - NO_CANTO.margem - (q.l / 2) * s;
      p.position.set(i === 2 ? beira - direita : -beira, altura / 2 - (i === 2 ? NO_CANTO.alto : esquerda) - (q.a / 2) * s, 0);
    });
    const limpar = r.autoClear;
    r.autoClear = false;
    r.clearDepth();
    r.render(this.quadros, c);
    r.autoClear = limpar;
  }
}

/** Retângulo de cantos redondos com UV de 0 a 1. */
function arredondado(l: number, a: number, raio: number): ShapeGeometry {
  const s = new Shape();
  const [x, y] = [l / 2, a / 2];
  s.moveTo(-x + raio, -y);
  s.lineTo(x - raio, -y);
  s.quadraticCurveTo(x, -y, x, -y + raio);
  s.lineTo(x, y - raio);
  s.quadraticCurveTo(x, y, x - raio, y);
  s.lineTo(-x + raio, y);
  s.quadraticCurveTo(-x, y, -x, y - raio);
  s.lineTo(-x, -y + raio);
  s.quadraticCurveTo(-x, -y, -x + raio, -y);
  const g = new ShapeGeometry(s, 6);
  const p = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) uv.setXY(i, p.getX(i) / l + 0.5, p.getY(i) / a + 0.5);
  return g;
}

/**
 * Refaz o UV do vidro para U crescer para a direita do motorista (lado -X do carro) e V para cima,
 * seja qual for a orientação em que o modelo veio.
 */
function endireitarUV(vidro: Mesh): void {
  const g = vidro.geometry.clone();
  const p = g.attributes.position as BufferAttribute;
  const uv = g.attributes.uv as BufferAttribute;
  const pontos = Array.from({ length: p.count }, (_, i) => new Vector3().fromBufferAttribute(p, i).applyMatrix4(vidro.matrix));
  const n = new Vector3(0, 0, 1).transformDirection(vidro.matrix);
  const direita = new Vector3(-1, 0, 0).addScaledVector(n, n.x).normalize();
  const cima = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
  const us = pontos.map((q) => q.dot(direita));
  const vs = pontos.map((q) => q.dot(cima));
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  for (let i = 0; i < p.count; i++) uv.setXY(i, (us[i]! - u0) / (u1 - u0), (vs[i]! - v0) / (v1 - v0));
  vidro.geometry = g;
}
