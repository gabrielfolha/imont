const PISO = 0.8;
/** Abaixo disto a mão sente; acima, há folga para mais pontos. */
const RUIM = 50;
const BOM = 57;
const JANELA = 1.5;
/** Um engasgo sozinho (aba escondida, coleta de memória) não é falta de placa de vídeo. */
const ENGASGO = 0.2;

/**
 * Decide a resolução a partir do ritmo dos quadros. Só corta depois de dois trechos ruins seguidos,
 * nunca nos primeiros segundos, e devolve assim que sobra tempo. Se devolver e engasgar de novo, espera mais na próxima.
 */
export class Resolucao {
  valor: number;
  private descanso = 0;
  private tempo = 0;
  private quadros = 0;
  private ruins = 0;
  private bons = 0;
  private paciencia = 3;
  private desdeQueSubiu = Infinity;

  constructor(public teto: number) {
    this.valor = teto;
    this.descansar();
  }

  /** Não mede por um tempo: abertura do jogo, volta da pausa, troca de carro. */
  descansar(segundos = 4): void {
    this.descanso = segundos;
    this.tempo = this.quadros = this.ruins = this.bons = 0;
  }

  /** Um quadro que levou `dt` segundos. `gpuMs` nulo quando o navegador não mede a placa. Verdadeiro se a resolução mudou. */
  quadro(dt: number, gpuMs: number | null): boolean {
    this.desdeQueSubiu += dt;
    if (this.descanso > 0) {
      this.descanso -= dt;
      return false;
    }
    if (dt > ENGASGO) return false;
    this.tempo += dt;
    this.quadros++;
    if (this.tempo < JANELA) return false;
    const fps = this.quadros / this.tempo;
    this.tempo = this.quadros = 0;
    this.ruins = fps < RUIM ? this.ruins + 1 : 0;
    this.bons = fps >= BOM ? this.bons + 1 : 0;
    // com a placa sobrando, quem atrasa é outra coisa: cortar pontos só pioraria a imagem
    if (this.ruins >= 2 && this.valor > PISO && (gpuMs === null || gpuMs > 7)) return this.descer();
    if (this.bons >= this.paciencia && this.valor < this.teto) return this.subir(gpuMs);
    return false;
  }

  private descer(): boolean {
    if (this.desdeQueSubiu < 12) this.paciencia = Math.min(24, this.paciencia * 2);
    this.valor = Math.max(PISO, this.valor * 0.85);
    this.ruins = 0;
    return true;
  }

  private subir(gpuMs: number | null): boolean {
    const novo = Math.min(this.teto, this.valor * 1.15);
    this.bons = 0;
    if (gpuMs !== null && gpuMs * (novo / this.valor) ** 2 > 1000 / RUIM) return false;
    this.valor = novo;
    this.desdeQueSubiu = 0;
    return true;
  }
}
