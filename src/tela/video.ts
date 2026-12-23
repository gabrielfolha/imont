import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three';
import { Resolucao } from './resolucao';

const PROPORCAO_MAXIMA = 2;
const teto = () => Math.min(devicePixelRatio, PROPORCAO_MAXIMA);

/** Renderizador, tamanho da tela e resolução automática. */
export class Video {
  readonly r: WebGLRenderer;
  readonly gpu: string;
  /** Desliga a resolução automática (medição). */
  automatica = true;
  readonly resolucao = new Resolucao(teto());
  largura = 1;
  altura = 1;

  constructor(app: HTMLElement) {
    this.r = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    const { r } = this;
    r.outputColorSpace = SRGBColorSpace;
    r.toneMapping = ACESFilmicToneMapping;
    r.toneMappingExposure = 0.8;
    r.shadowMap.enabled = true;
    r.shadowMap.type = PCFShadowMap;
    // uma sombra por quadro: os retrovisores usam a mesma
    r.shadowMap.autoUpdate = false;
    r.info.autoReset = false;
    app.append(r.domElement);
    const gl = r.getContext();
    const info = gl.getExtension('WEBGL_debug_renderer_info');
    this.gpu = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    addEventListener('resize', () => {
      // levar a janela para outro monitor muda a densidade
      const cheia = this.resolucao.valor === this.resolucao.teto;
      this.resolucao.teto = teto();
      if (cheia || this.resolucao.valor > this.resolucao.teto) this.resolucao.valor = this.resolucao.teto;
      this.medir();
    });
    this.medir();
  }

  get escala(): number {
    return this.resolucao.valor;
  }

  fixarEscala(p: number): void {
    this.resolucao.valor = p;
    this.medir();
  }

  private medir(): void {
    this.largura = innerWidth;
    this.altura = innerHeight;
    this.r.setPixelRatio(this.escala);
    this.r.setSize(this.largura, this.altura, false);
  }

  /** Um quadro desenhado: acerta a resolução se for preciso. */
  regular(dt: number, gpuMs: number | null): void {
    if (this.automatica && this.resolucao.quadro(dt, gpuMs)) this.medir();
  }
}
