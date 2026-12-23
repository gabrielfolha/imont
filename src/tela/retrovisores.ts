import {
  type BufferAttribute, Color, HalfFloatType, LinearFilter, type Mesh, MeshBasicMaterial, Mesh as Malha, MeshPhysicalMaterial, OrthographicCamera, PerspectiveCamera,
  RepeatWrapping, Scene, Shape, ShapeGeometry, Vector3, WebGLRenderTarget, type WebGLRenderer,
} from 'three';
import type { ModeloCarro } from '../carros';
import type { Aquecimento } from './aquecer';

interface Espelho {
  vidro: Mesh;
  camera: PerspectiveCamera;
  alvo: WebGLRenderTarget;
  /** Para onde o espelho olha, no espaço do carro. */
  direcao: Vector3;
  centro: Vector3;
}

/** Quadro do espelho na tela, em pontos: largura, altura e distância do centro. */
const NA_TELA = [
  { l: 236, a: 146, x: -302 },
  { l: 330, a: 88, x: 0 },
  { l: 236, a: 146, x: 302 },
] as const;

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
  /** Quantos espelhos são redesenhados por quadro (0 desliga). */
  porQuadro = 2;

  constructor(modelo: ModeloCarro) {
    const { esquerdo, interno, direito } = modelo.retrovisores;
    modelo.grupo.updateMatrixWorld(true);
    const criar = (vidro: Mesh, direcao: Vector3, larguraGraus: number, l: number, a: number): Espelho => {
      const alvo = new WebGLRenderTarget(l, a, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples: 4 });
      alvo.texture.wrapS = RepeatWrapping;
      alvo.texture.repeat.x = -1;
      const alturaGraus = (2 * Math.atan(Math.tan((larguraGraus * Math.PI) / 360) * (a / l)) * 180) / Math.PI;
      const camera = new PerspectiveCamera(alturaGraus, l / a, 0.04, 220);
      endireitarUV(vidro);
      vidro.material = new MeshBasicMaterial({ map: alvo.texture, fog: false });
      const centro = vidro.getWorldPosition(new Vector3());
      return { vidro, camera, alvo, direcao: direcao.normalize(), centro };
    };
    // os de fora mostram a lateral do carro e o chão perto da roda, como se regula para baliza
    this.espelhos = [
      criar(esquerdo, new Vector3(0.12, -0.105, -1), 36, 472, 292),
      criar(interno, new Vector3(0, -0.045, -1), 46, 660, 176),
      criar(direito, new Vector3(-0.12, -0.105, -1), 36, 472, 292),
    ];
    this.criarPaineis();
    modelo.grupo.traverse((o) => {
      const m = (o as Mesh).material;
      if (m instanceof MeshPhysicalMaterial && (m.name === 'pintura' || m.name === 'vidro')) this.brilhantes.push({ m, resto: BRILHO_RENTE[m.name] });
    });
  }

  /** O que precisa ser compilado: a rua vista pelo espelho e a moldura na tela. */
  passadas(cena: Scene): Aquecimento['passadas'] {
    const { camera, alvo } = this.espelhos[0]!;
    return [{ cena, camera, alvo }, { cena: this.quadros, camera: this.cameraTela, alvo: null }];
  }

  /** Redesenha o próximo espelho da fila. O carro precisa estar com as matrizes em dia. */
  desenhar(r: WebGLRenderer, cena: Scene, modelo: ModeloCarro): void {
    if (this.porQuadro === 0) return;
    for (const e of this.espelhos) e.vidro.visible = false;
    const vernizes = this.brilhantes.map(({ m }) => m.clearcoat);
    for (const { m, resto } of this.brilhantes) {
      m.clearcoat *= resto;
      m.specularIntensity = resto;
    }
    for (let i = 0; i < this.porQuadro; i++) {
      const e = this.espelhos[this.vez]!;
      this.vez = (this.vez + 1) % this.espelhos.length;
      const olho = modelo.grupo.localToWorld(e.centro.clone());
      const ponto = modelo.grupo.localToWorld(e.centro.clone().add(e.direcao));
      e.camera.position.copy(olho);
      e.camera.up.set(0, 1, 0).applyQuaternion(modelo.grupo.quaternion);
      e.camera.lookAt(ponto);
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
    for (const e of this.espelhos) e.alvo.dispose();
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

  /** Mostra os três espelhos no alto da tela (câmeras de fora). */
  desenharNaTela(r: WebGLRenderer, largura: number, altura: number): void {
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
    this.paineis.forEach((p, i) => {
      const q = NA_TELA[i]!;
      p.scale.setScalar(escala);
      p.position.set(q.x * escala, altura / 2 - 18 - (q.a / 2) * escala, 0);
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
  const pontos = Array.from({ length: p.count }, (_, i) => vidro.localToWorld(new Vector3().fromBufferAttribute(p, i)));
  const n = new Vector3(0, 0, 1).transformDirection(vidro.matrixWorld);
  const direita = new Vector3(-1, 0, 0).addScaledVector(n, n.x).normalize();
  const cima = new Vector3(0, 1, 0).addScaledVector(n, -n.y).normalize();
  const us = pontos.map((q) => q.dot(direita));
  const vs = pontos.map((q) => q.dot(cima));
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  for (let i = 0; i < p.count; i++) uv.setXY(i, (us[i]! - u0) / (u1 - u0), (vs[i]! - v0) / (v1 - v0));
  vidro.geometry = g;
}
