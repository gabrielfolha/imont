import { limitar } from '../../fisica/matematica';

export interface PontoDoMapa {
  x: number;
  z: number;
}

/** Pontos de tela por metro: a cidade inteira na janela, e de perto o bastante para escolher a calçada. */
export const ESCALAS = { longe: 0.03, perto: 6 } as const;
/** Quanto do que falta para chegar à aproximação pedida se anda em 1/e, em segundos. */
const MACIO = 0.07;

/** O pedaço da cidade que o mapa grande mostra: norte em cima, leste à direita. Conta pura, sem desenho. */
export class Vista {
  /** O ponto da cidade no meio da parte livre da janela. */
  x = 0;
  z = 0;
  escala = 0.6;
  private pedida = 0.6;
  /** O ponto da tela que não sai do lugar enquanto se aproxima. */
  private foco: [px: number, py: number] | null = null;
  private largura = 1;
  private altura = 1;
  /** Pontos que o painel tapa à esquerda. */
  private tapado = 0;
  private limites = { x0: -Infinity, x1: Infinity, z0: -Infinity, z1: Infinity };

  usarTela(largura: number, altura: number, tapado: number): void {
    Object.assign(this, { largura, altura, tapado });
  }

  /** Até onde se pode arrastar: o meio da janela não sai da cidade. */
  usarLimites(x0: number, x1: number, z0: number, z1: number): void {
    this.limites = { x0, x1, z0, z1 };
  }

  private get meio(): [number, number] {
    return [this.tapado + (this.largura - this.tapado) / 2, this.altura / 2];
  }

  naTela({ x, z }: PontoDoMapa): [px: number, py: number] {
    const [mx, my] = this.meio;
    return [mx + (x - this.x) * this.escala, my + (z - this.z) * this.escala];
  }

  noMapa(px: number, py: number): PontoDoMapa {
    const [mx, my] = this.meio;
    return { x: this.x + (px - mx) / this.escala, z: this.z + (py - my) / this.escala };
  }

  /** O que aparece na janela, em metros, com `folga` pontos de sobra. */
  janela(folga = 0): { x0: number; x1: number; z0: number; z1: number } {
    const [a, b] = [this.noMapa(-folga, -folga), this.noMapa(this.largura + folga, this.altura + folga)];
    return { x0: a.x, x1: b.x, z0: a.z, z1: b.z };
  }

  private levar(x: number, z: number): void {
    const { x0, x1, z0, z1 } = this.limites;
    this.x = limitar(x, x0, x1);
    this.z = limitar(z, z0, z1);
  }

  /** O dedo ou o mouse levou o mapa estes pontos. */
  arrastar(dx: number, dy: number): void {
    this.levar(this.x - dx / this.escala, this.z - dy / this.escala);
  }

  /** Aproxima (`vezes` maior que 1) ou afasta, em volta de um ponto da tela ou do meio. */
  aproximar(vezes: number, px?: number, py?: number): void {
    this.pedida = limitar(this.pedida * vezes, ESCALAS.longe, ESCALAS.perto);
    this.foco = px === undefined || py === undefined ? null : [px, py];
  }

  centrar(p: PontoDoMapa, escala = this.pedida): void {
    this.escala = this.pedida = limitar(escala, ESCALAS.longe, ESCALAS.perto);
    this.foco = null;
    this.levar(p.x, p.z);
  }

  /** Faz caber todos estes pontos, sem chegar mais perto que `teto`. */
  enquadrar(pontos: readonly PontoDoMapa[], teto = 1.1, margem = 90): void {
    const [xs, zs] = [pontos.map((p) => p.x), pontos.map((p) => p.z)];
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const cabe = Math.min((this.largura - this.tapado - margem * 2) / Math.max(1, x1 - x0), (this.altura - margem * 2) / Math.max(1, z1 - z0));
    this.centrar({ x: (x0 + x1) / 2, z: (z0 + z1) / 2 }, Math.min(teto, Math.max(ESCALAS.longe, cabe)));
  }

  /** Um quadro. Verdadeiro enquanto a aproximação ainda anda. */
  passo(dt: number): boolean {
    if (this.escala === this.pedida) return false;
    const antes = this.foco && this.noMapa(...this.foco);
    const nova = this.escala * (this.pedida / this.escala) ** (1 - Math.exp(-dt / MACIO));
    this.escala = Math.abs(nova / this.pedida - 1) < 0.002 ? this.pedida : nova;
    if (antes) {
      const depois = this.noMapa(...this.foco!);
      this.levar(this.x + antes.x - depois.x, this.z + antes.z - depois.z);
    }
    return true;
  }
}
