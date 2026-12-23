import { ACESFilmicToneMapping, PCFShadowMap, SRGBColorSpace, WebGLRenderer } from 'three';

const PROPORCAO_MAXIMA = 2;
const PROPORCAO_MINIMA = 0.8;

/** Renderizador, tamanho da tela e resolução automática. */
export class Video {
  readonly r: WebGLRenderer;
  readonly gpu: string;
  /** Desliga a resolução automática (medição). */
  automatica = true;
  private proporcao = Math.min(devicePixelRatio, PROPORCAO_MAXIMA);
  private espera = 3;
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
    addEventListener('resize', () => this.medir());
    this.medir();
  }

  get escala(): number {
    return this.proporcao;
  }

  fixarEscala(p: number): void {
    this.proporcao = p;
    this.medir();
  }

  private medir(): void {
    this.largura = innerWidth;
    this.altura = innerHeight;
    this.r.setPixelRatio(this.proporcao);
    this.r.setSize(this.largura, this.altura, false);
  }

  /** Abaixo de 50 quadros por segundo corta resolução; com folga de sobra, devolve aos poucos. */
  regular(fps: number, dt: number): void {
    if (!this.automatica) return;
    this.espera -= dt;
    if (this.espera > 0) return;
    this.espera = 2;
    const teto = Math.min(devicePixelRatio, PROPORCAO_MAXIMA);
    if (fps < 50 && this.proporcao > PROPORCAO_MINIMA) this.fixarEscala(Math.max(PROPORCAO_MINIMA, this.proporcao * 0.85));
    else if (fps > 58 && this.proporcao < teto) {
      this.espera = 8;
      this.fixarEscala(Math.min(teto, this.proporcao * 1.08));
    }
  }
}
