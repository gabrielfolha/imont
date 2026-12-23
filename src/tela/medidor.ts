/** Mede quadros por segundo e milissegundos de CPU e GPU por quadro. */
export class Medidor {
  fps = 60;
  cpuMs = 0;
  /** Nulo se o navegador não mede a GPU. */
  gpuMs: number | null = null;
  private readonly ext: { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number } | null;
  private readonly abertas: WebGLQuery[] = [];
  private medindo = false;
  private inicio = 0;
  private ultimo = 0;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as typeof this.ext;
  }

  comecar(agora: number): void {
    if (this.ultimo > 0) this.fps += (1000 / Math.max(1, agora - this.ultimo) - this.fps) * 0.05;
    this.ultimo = agora;
    this.inicio = performance.now();
    if (this.ext && this.abertas.length < 4) {
      const q = this.gl.createQuery();
      if (q) {
        this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
        this.abertas.push(q);
        this.medindo = true;
      }
    }
  }

  terminar(): void {
    const { gl, ext } = this;
    this.cpuMs += (performance.now() - this.inicio - this.cpuMs) * 0.05;
    if (!ext) return;
    if (this.medindo) gl.endQuery(ext.TIME_ELAPSED_EXT);
    this.medindo = false;
    const q = this.abertas[0];
    if (!q || !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return;
    if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) {
      const ms = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
      this.gpuMs = this.gpuMs === null ? ms : this.gpuMs + (ms - this.gpuMs) * 0.05;
    }
    gl.deleteQuery(q);
    this.abertas.shift();
  }
}
