import { type PerspectiveCamera, Vector3 } from 'three';
import { el, svg } from './dom';

/** O que há no lugar apontado: a vaga, o carro de quem ele tem a chave ou o quadro de chaves. */
export type Apontado = 'vaga' | 'carro' | 'chave';

const DESENHOS = {
  carro: 'M5 11 L7 6.5 Q7.5 5.5 8.6 5.5 H15.4 Q16.5 5.5 17 6.5 L19 11 Q20.5 11.4 20.5 13 V18.5 H17.5 V16.8 H6.5 V18.5 H3.5 V13 Q3.5 11.4 5 11 Z M7 11 H17 L15.6 7.4 H8.4 Z',
  chave: 'M8 7 A5 5 0 1 0 12.6 14 H15 V16.5 H17.5 V14 H21 V10.6 H12.8 A5 5 0 0 0 8 7 Z M8 10.4 A1.9 1.9 0 1 1 8 14.2 A1.9 1.9 0 1 1 8 10.4 Z',
} as const;

const MARGEM = { lados: 74, cima: 96, baixo: 150, painel: 0.42 };

/** Placa "P" que flutua em cima da vaga e, quando ela sai da tela, encosta na borda e aponta para lá. */
export class Marcador {
  private readonly distancia = el('span');
  private readonly seta = svg('0 0 24 24', ['path', { d: 'M12 2 L20 13 H4 Z', fill: 'currentColor' }]);
  private readonly letra = el('b', {}, 'P');
  private que: Apontado = 'vaga';
  readonly raiz = el('div', { class: 'marcador', hidden: '', 'aria-hidden': 'true' }, el('div', { class: 'placa' }, this.letra, this.distancia), this.seta);
  private readonly p = new Vector3();
  private escrito = '';
  /** Área do quadro de instrução, em pixels a partir do alto e do meio da tela: a placa desce para não ficar atrás dele. */
  readonly quadro = { meiaLargura: 0, pe: 0 };

  mostrar(que: Apontado): void {
    if (que === this.que) return;
    this.que = que;
    this.letra.replaceChildren(que === 'vaga' ? 'P' : svg('0 0 24 24', ['path', { d: DESENHOS[que], fill: 'currentColor', 'fill-rule': 'evenodd' }]));
  }

  atualizar(alvo: Vector3, carro: Vector3, camera: PerspectiveCamera, largura: number, altura: number, mostrar: boolean, dentro: boolean): void {
    this.raiz.hidden = !mostrar;
    if (!mostrar) return;
    this.p.copy(alvo).project(camera);
    // atrás da câmera a projeção sai invertida
    const atras = this.p.z > 1;
    let x = atras ? -this.p.x : this.p.x;
    let y = atras ? -this.p.y : this.p.y;
    if (atras && Math.abs(x) < 0.05 && Math.abs(y) < 0.05) y = -1;
    const [mx, my] = [largura / 2 - MARGEM.lados, altura / 2];
    let [px, py] = [(x * largura) / 2, (-y * altura) / 2];
    const teto = -(my - MARGEM.cima);
    // dentro do carro a placa não desce até o painel de instrumentos
    const pe = my - (dentro ? altura * MARGEM.painel : MARGEM.baixo);
    const fora = atras || Math.abs(px) > mx || py < teto || py > pe;
    let giro = 180;
    if (fora) {
      giro = (Math.atan2(px, -py) * 180) / Math.PI;
      const k = Math.min(mx / Math.max(1e-6, Math.abs(px)), (py < 0 ? -teto : pe) / Math.max(1e-6, Math.abs(py)));
      px *= k;
      py *= k;
    }
    const livre = this.quadro.pe + 26 - altura / 2;
    if (Math.abs(px) < this.quadro.meiaLargura + 46 && py < livre) py = livre;
    this.raiz.classList.toggle('fora', fora);
    this.raiz.style.transform = `translate(${(largura / 2 + px).toFixed(1)}px, ${(altura / 2 + py).toFixed(1)}px)`;
    this.seta.style.transform = fora ? `rotate(${giro.toFixed(1)}deg) translateY(${(-28 - 26 * Math.abs(Math.sin((giro * Math.PI) / 180))).toFixed(0)}px)` : 'translateY(23px) rotate(180deg)';
    const d = Math.hypot(alvo.x - carro.x, alvo.z - carro.z);
    const texto = `${Math.round(d)} m`;
    if (texto !== this.escrito) this.distancia.textContent = this.escrito = texto;
  }
}
