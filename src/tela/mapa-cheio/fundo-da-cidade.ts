import { RuasNoMapa, type Traco } from '../../historia/celular/ruas-no-mapa';
import type { CidadeDaHistoria } from '../../historia/lugares';
import type { TipoVia } from '../../real/formato';
import { el } from '../dom';
import { type SetaDeMao, setasDaRua, tracarSeta } from '../seta-de-mao';
import { type Pedaco, type RuaInteira, emendar } from './nomes';
import type { PontoDoMapa, Vista } from './vista';

/** Ordem de desenho, da menos à mais importante. `cor` é a do asfalto no mapa, `fina` a largura mínima em pontos, e `some`, a escala abaixo da qual não se desenha. */
const TIPOS: Record<TipoVia, { ordem: number; cor: string; fina: number; some: number }> = {
  servico: { ordem: 0, cor: '#454f54', fina: 1.5, some: 0.35 },
  rua: { ordem: 1, cor: '#56636a', fina: 0.9, some: 0 },
  coletora: { ordem: 2, cor: '#6d7c83', fina: 1.8, some: 0 },
  avenida: { ordem: 3, cor: '#8c999e', fina: 2.4, some: 0 },
  rodovia: { ordem: 4, cor: '#a89a78', fina: 2.8, some: 0 },
};
const BEIRA = '#171b1d';
/** De perto aparece a seta da mão nas ruas de mão única. */
const SETAS = 0.6;
/** Entre um ponto e outro da sombra dos morros, em metros, e quanto do mapa sobra em volta das ruas. */
const [MALHA, SOBRA] = [40, 700];
const CHAO = [35, 41, 42] as const;

/** Os prédios só existem em volta de quem joga: aparecem de perto, até isto dele, em metros. */
const PREDIOS = { desde: 0.7, raio: 420, cor: '#3a4346' } as const;

/** As ruas e os morros da cidade inteira, que não mudam: só a janela anda por cima deles. */
export class FundoDaCidade {
  readonly limites: { x0: number; x1: number; z0: number; z1: number };
  readonly inteiras: RuaInteira[];
  private readonly ruas: RuasNoMapa;
  private readonly mao: { seta: SetaDeMao; tamanho: number; tipo: TipoVia }[] = [];
  private morros: HTMLCanvasElement | null = null;

  constructor(cidade: CidadeDaHistoria) {
    this.ruas = new RuasNoMapa(cidade);
    const pedacos: Pedaco[] = [];
    const caixa = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    cidade.ruas.pecas.forEach(({ via, tamanho }) => {
      for (const { x, z } of via.estacoes) {
        caixa.x0 = Math.min(caixa.x0, x);
        caixa.x1 = Math.max(caixa.x1, x);
        caixa.z0 = Math.min(caixa.z0, z);
        caixa.z1 = Math.max(caixa.z1, z);
      }
      if (via.tipo !== 'servico') pedacos.push({ nome: via.nome, peso: TIPOS.rodovia.ordem - TIPOS[via.tipo].ordem, pontos: via.estacoes });
      if (via.maoUnica) for (const seta of setasDaRua(via.estacoes.flatMap(({ x, z }) => [x, z]))) this.mao.push({ seta, tamanho, tipo: via.tipo });
    });
    this.limites = caixa;
    this.inteiras = emendar(pedacos);
  }

  /** Sombreia os morros com o sol no noroeste, como nos mapas de papel. */
  usarRelevo(altura: (x: number, z: number) => number): void {
    const { x0, z0 } = this.canto;
    const [n, m] = [Math.ceil((this.limites.x1 + SOBRA - x0) / MALHA), Math.ceil((this.limites.z1 + SOBRA - z0) / MALHA)];
    const h = new Float32Array((n + 1) * (m + 1));
    for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) h[j * (n + 1) + i] = altura(x0 + i * MALHA, z0 + j * MALHA);
    const tela = el('canvas');
    [tela.width, tela.height] = [n, m];
    const g = tela.getContext('2d')!;
    const d = g.createImageData(n, m);
    for (let j = 0; j < m; j++) {
      for (let i = 0; i < n; i++) {
        const k = j * (n + 1) + i;
        const [dx, dz] = [(h[k + 1]! - h[k]!) / MALHA, (h[k + n + 1]! - h[k]!) / MALHA];
        // a encosta que olha para o noroeste clareia
        const luz = Math.max(-1, Math.min(1, (dx + dz) * 3.2));
        CHAO.forEach((c, q) => (d.data[(j * n + i) * 4 + q] = c + luz * 17));
        d.data[(j * n + i) * 4 + 3] = 255;
      }
    }
    g.putImageData(d, 0, 0);
    this.morros = tela;
  }

  private get canto(): { x0: number; z0: number } {
    return { x0: this.limites.x0 - SOBRA, z0: this.limites.z0 - SOBRA };
  }

  /** `densidade`: pontos da placa por ponto de tela. `perto`: quem joga, que é em volta de quem há prédios. */
  pintar(g: CanvasRenderingContext2D, vista: Vista, densidade: number, perto: PontoDoMapa): void {
    const e = vista.escala * densidade;
    const [ox, oy] = vista.naTela({ x: 0, z: 0 });
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.fillStyle = `rgb(${CHAO.join()})`;
    g.fillRect(0, 0, g.canvas.width, g.canvas.height);
    g.setTransform(e, 0, 0, e, ox * densidade, oy * densidade);
    if (this.morros) {
      const { x0, z0 } = this.canto;
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.drawImage(this.morros, x0, z0, this.morros.width * MALHA, this.morros.height * MALHA);
    }
    if (vista.escala >= PREDIOS.desde) {
      g.fillStyle = PREDIOS.cor;
      g.fill(this.ruas.prediosEm(perto.x, perto.z, PREDIOS.raio));
    }
    g.lineCap = g.lineJoin = 'round';
    const a_vista = this.ruas.tracos(vista.janela()).filter((t) => vista.escala >= TIPOS[t.tipo].some).sort((a, b) => TIPOS[a.tipo].ordem - TIPOS[b.tipo].ordem);
    const largura = (t: Traco) => Math.max(t.meia * 2, TIPOS[t.tipo].fina / vista.escala);
    if (vista.escala > 0.16) {
      g.strokeStyle = BEIRA;
      for (const t of a_vista) {
        g.lineWidth = largura(t) + 2.4 / vista.escala;
        g.stroke(t.caminho);
      }
    }
    for (const t of a_vista) {
      g.strokeStyle = TIPOS[t.tipo].cor;
      g.lineWidth = largura(t);
      g.stroke(t.caminho);
    }
    if (vista.escala >= SETAS) this.setas(g, vista);
  }

  /** A mão de cada rua de mão única, clara no asfalto escuro e escura no claro. */
  private setas(g: CanvasRenderingContext2D, vista: Vista): void {
    const { x0, x1, z0, z1 } = vista.janela(20);
    const t = Math.max(1.6, 6 / vista.escala);
    g.lineWidth = t * 0.34;
    for (const clara of [true, false]) {
      g.strokeStyle = clara ? 'rgba(240, 243, 244, 0.86)' : 'rgba(15, 18, 19, 0.82)';
      g.beginPath();
      for (const { seta, tamanho, tipo } of this.mao) {
        if (clara !== TIPOS[tipo].ordem < TIPOS.avenida.ordem || vista.escala < TIPOS[tipo].some) continue;
        if (seta.x < x0 || seta.x > x1 || seta.z < z0 || seta.z > z1 || tamanho * vista.escala < 24) continue;
        tracarSeta(g, seta, t);
      }
      g.stroke();
    }
  }
}
