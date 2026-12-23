import './camera-re.css';
import { HalfFloatType, LinearFilter, Mesh, MeshBasicMaterial, OrthographicCamera, PerspectiveCamera, PlaneGeometry, Quaternion, Scene, Vector3, WebGLRenderTarget, type WebGLRenderer } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import type { Opcoes } from '../jogo/ajustes';
import { FAIXAS, GuiasRe, type NoChao } from '../jogo/guias-re';
import { el, svg } from './dom';
import { ABERTURA, LENTE, naImagem, noDesenho } from './lente-re';
import { type OlhoDaRe, olhoDaRe } from './olho-da-re';

/** Tamanho do desenho, em pontos da placa. */
const [LARGURA, ALTURA] = [600, 400];
/** A telinha mostra tudo miúdo: as construções longe entram na versão simples cinco vezes mais cedo que na vista principal. */
const MIUDEZA = 0.2;
/** Quanto a imagem entra por baixo da moldura, em pontos, para os cantos redondos taparem os dela. O desenho das guias entra igual, em camera-re.css. */
const SOB_A_MOLDURA = 3;
/** De quantos em quantos quadros se confere onde a telinha está na página. */
const CONFERIR = 4;
/** Metade da caixa do desenho das guias. */
const [CX, CY] = [150, 100];
const X = new Vector3(1, 0, 0);

/** Com a ajuda em "nenhuma" só valem os olhos e os espelhos. */
export const queremCameraRe = (o: Opcoes): boolean => o.cameraRe && o.ajuda !== 'nenhuma';

/** A câmera na tampa de trás e a telinha dela, acima do sensor. Uma só para o jogo inteiro: muda de carro com o jogador. */
export class CameraRe {
  readonly raiz: HTMLElement;
  private readonly alvo = new WebGLRenderTarget(LARGURA, ALTURA, { type: HalfFloatType, minFilter: LinearFilter, magFilter: LinearFilter, samples: 4 });
  private readonly camera = new PerspectiveCamera((Math.atan(ABERTURA.y) * 360) / Math.PI, LENTE.proporcao, 0.015, 160);
  private readonly tela = new Scene();
  private readonly cameraTela = new OrthographicCamera();
  private readonly imagem: Mesh;
  private readonly caminhos: Record<'fixa' | 'fundo' | keyof typeof FAIXAS, SVGElement>;
  private olho!: OlhoDaRe;
  private guias!: GuiasRe;
  private meia = 0;
  private ligada = false;
  /** Ainda não filmou nada desde que ligou. */
  private vazia = true;
  private quadros = 0;
  private lugar: DOMRect | null = null;

  constructor() {
    this.camera.zoom = MIUDEZA;
    const formas = svg(`${-CX} ${-CY} ${2 * CX} ${2 * CY}`, ...['fixa', 'fundo', 'verde', 'amarela', 'vermelha'].map((c) => ['path', { class: c }] as [string, Record<string, string>]));
    const [fixa, fundo, verde, amarela, vermelha] = [...formas.children] as [SVGElement, SVGElement, SVGElement, SVGElement, SVGElement];
    this.caminhos = { fixa, fundo, verde, amarela, vermelha };
    formas.setAttribute('preserveAspectRatio', 'none');
    this.raiz = el('div', { class: 'cameraRe', 'aria-hidden': 'true' }, formas);
    // cada ponto da malha busca a cor onde a lente de verdade a poria
    const g = new PlaneGeometry(2, 2, 30, 20);
    const { position: p, uv } = g.attributes;
    for (let i = 0; i < p!.count; i++) uv!.setXY(i, ...noDesenho(p!.getX(i), p!.getY(i)));
    this.imagem = new Mesh(g, new MeshBasicMaterial({ map: this.alvo.texture }));
    this.tela.add(this.imagem);
  }

  usarCarro(modelo: ModeloCarro, ficha: FichaCarro): void {
    this.olho = olhoDaRe(modelo, ficha);
    this.guias = new GuiasRe(ficha);
    this.meia = ficha.largura / 2;
    const { traseira } = this.guias;
    this.caminhos.fixa.setAttribute('d', [1, -1].map((l) => this.risco([[l * this.meia, traseira - this.olho.comeca], [l * this.meia, traseira - FAIXAS.verde]])).join(''));
    this.riscar();
    this.vazia = true;
  }

  /** Acende com a ré engatada e apaga fora dela. Devolve se está acesa. */
  ligar(sim: boolean): boolean {
    if (sim !== this.ligada) {
      this.ligada = this.vazia = sim;
      this.quadros = 0;
      this.raiz.classList.toggle('ligada', sim);
    }
    return sim;
  }

  /** Filma a rua, se for a vez dela. O carro precisa estar com as matrizes em dia. */
  filmar(r: WebGLRenderer, cena: Scene, { grupo }: ModeloCarro, vez: boolean): void {
    if (!this.ligada || !(vez || this.vazia)) return;
    this.vazia = false;
    const { camera, olho } = this;
    grupo.localToWorld(camera.position.copy(olho.onde));
    camera.quaternion.copy(grupo.quaternion).multiply(new Quaternion().setFromAxisAngle(X, -olho.inclinacao));
    r.setRenderTarget(this.alvo);
    r.render(cena, camera);
    r.setRenderTarget(null);
  }

  /** Põe a imagem por cima da rua, debaixo da moldura, e entorta as guias com as rodas da frente. */
  mostrar(r: WebGLRenderer, largura: number, altura: number, { rodas: [de, dd] }: FotoCarro): void {
    if (!this.ligada) return;
    if (this.guias.virar(de.esterco, dd.esterco)) this.riscar();
    if (this.quadros++ % CONFERIR === 0) this.lugar = this.raiz.getBoundingClientRect();
    const { left, top, width, height } = this.lugar!;
    if (!width) return;
    const c = this.cameraTela;
    [c.left, c.right, c.top, c.bottom, c.near, c.far] = [0, largura, 0, -altura, -1, 1];
    c.updateProjectionMatrix();
    this.imagem.position.set(left + width / 2, -top - height / 2, 0);
    this.imagem.scale.set(width / 2 - SOB_A_MOLDURA, height / 2 - SOB_A_MOLDURA, 1);
    const limpar = r.autoClear;
    r.autoClear = false;
    r.clearDepth();
    r.render(this.tela, c);
    r.autoClear = limpar;
  }

  /** Onde um ponto do chão cai na caixa do desenho. */
  private cai([x, z]: NoChao): string {
    const { onde, inclinacao } = this.olho;
    const [s, c] = [Math.sin(inclinacao), Math.cos(inclinacao)];
    const longe = onde.z - z;
    const [a, b] = naImagem([x, longe * s - onde.y * c, longe * c + onde.y * s]);
    return `${(a * CX).toFixed(1)} ${(-b * CY).toFixed(1)}`;
  }

  private risco(pontos: NoChao[]): string {
    return `M${pontos.map((p) => this.cai(p)).join('L')}`;
  }

  /** As duas guias, com um tracinho para dentro no fim de cada cor. */
  private riscar(): void {
    const { guias } = this;
    const tudo: string[] = [];
    let de = this.olho.comeca;
    for (const [cor, ate] of Object.entries(FAIXAS) as [keyof typeof FAIXAS, number][]) {
      const passos = Math.max(2, Math.ceil((ate - de) / 0.15));
      const d = ([1, -1] as const).map((lado) => {
        const pontos = Array.from({ length: passos + 1 }, (_, i) => guias.ponto(lado, de + ((ate - de) * i) / passos));
        const [fim, outro] = [guias.ponto(lado, ate), guias.ponto(lado === 1 ? -1 : 1, ate)];
        const k = 0.24 / (2 * this.meia);
        return this.risco([...pontos, [fim[0] + (outro[0] - fim[0]) * k, fim[1] + (outro[1] - fim[1]) * k]]);
      }).join('');
      this.caminhos[cor].setAttribute('d', d);
      tudo.push(d);
      de = ate;
    }
    this.caminhos.fundo.setAttribute('d', tudo.join(''));
  }
}
