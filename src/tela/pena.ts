import type { Ponto } from '../jogo/via';
import { COR, type Quadrinho, tracar } from './fundo';

const [LADO, MARGEM] = [18, 15];

/** Os traços por cima do mapa pequeno, em metros do mapa. A grossura das linhas é em pontos de tela. */
export class Pena {
  /** Pontos de tela por metro. */
  escala = 1;

  /** (cx, cy) é onde fica quem joga, na tela. */
  constructor(private readonly q: Quadrinho, private readonly cx: number, private readonly cy: number) {}

  forma(pontos: readonly Ponto[], cor: string): void {
    const { g } = this.q;
    g.lineWidth = 1 / this.escala;
    g.strokeStyle = COR.contorno;
    g.fillStyle = cor;
    tracar(g, pontos);
    g.fill();
    g.stroke();
  }

  destacar(pontos: readonly Ponto[], cor: string): void {
    const { g } = this.q;
    tracar(g, pontos);
    g.lineJoin = 'round';
    g.lineWidth = 3 / this.escala;
    g.strokeStyle = cor;
    g.stroke();
  }

  alvo(cantos: readonly Ponto[], cor: string, cheio: number): void {
    const { g } = this.q;
    tracar(g, cantos);
    g.globalAlpha = cheio;
    g.fillStyle = g.strokeStyle = cor;
    g.fill();
    g.globalAlpha = Math.min(1, cheio * 3);
    g.lineWidth = 2 / this.escala;
    g.stroke();
    g.globalAlpha = 1;
  }

  /** O "P" em cima da vaga, ou um ponto em cima do que se vai buscar; o que não cabe no quadro encosta na borda do lado certo. `x`, `z` e `rumo` são de quem joga. */
  placa([ax, az]: Ponto, x: number, z: number, rumo: number, letra: string, cor: string = COR.amarelo): void {
    const { g, largura, altura } = this.q;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const [dx, dz] = [ax - x, az - z];
    const px = -(dx * c - dz * s) * this.escala;
    const py = -(dx * s + dz * c) * this.escala;
    const k = Math.min(1, (largura / 2 - MARGEM) / Math.max(1e-6, Math.abs(px)), (py < 0 ? this.cy - MARGEM : altura - this.cy - MARGEM) / Math.max(1e-6, Math.abs(py)));
    this.q.naTela(px * k + this.cx, py * k + this.cy);
    g.fillStyle = cor;
    g.strokeStyle = 'rgba(17, 20, 22, 0.8)';
    g.lineWidth = 2;
    g.beginPath();
    if (letra) g.roundRect(-LADO / 2, -LADO / 2, LADO, LADO, 4);
    else g.arc(0, 0, 6, 0, Math.PI * 2);
    g.stroke();
    g.fill();
    g.fillStyle = '#17140c';
    g.font = '800 13px system-ui, sans-serif';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letra, 0, 0.5);
  }
}
