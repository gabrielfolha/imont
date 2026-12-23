import { type Ponto } from '../jogo/via';
import { contornoDe } from '../jogo/arredores';
import type { Mapa } from '../mapa/mapa';
import type { Objeto } from '../mapa/objetos';
import type { TipoArea } from '../mapa/planta';
import { el } from './dom';

const CORES: Record<TipoArea, string> = { calcada: '#6d6a64', rua: '#33393d', piso: '#454b4f', guia: '#a5a199', amarela: '#b98f2a', branca: '#b9b9b2' };
export const COR = { fundo: '#22282b', amarelo: '#f4b223', verde: '#4fd37a', vermelho: '#ef6a4c', claro: '#f3f0ea', contorno: 'rgba(10, 12, 13, 0.75)' } as const;

export function tracar(g: CanvasRenderingContext2D, pontos: readonly Ponto[], fechar = true): void {
  g.beginPath();
  pontos.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z)));
  if (fechar) g.closePath();
}

/** Altura do carro acima do piso até onde ele ainda está naquele andar. */
const FOLGA_ANDAR = 0.6;

/** Tudo que não se mexe, visto de cima, desenhado uma vez só numa imagem por andar que depois só gira. */
export class Fundo {
  private readonly andares: { y: number; tela: HTMLCanvasElement }[];
  private readonly caixa: [x: number, z: number, l: number, c: number];

  constructor(private readonly mapa: Mapa) {
    const { planta, fixos } = mapa;
    const xs = planta.flatMap((a) => a.pontos.map((p) => p[0]));
    const zs = planta.flatMap((a) => a.pontos.map((p) => p[1]));
    const [x0, z0] = [Math.min(...xs) - 1, Math.min(...zs) - 1];
    const [l, c] = [Math.max(...xs) + 1 - x0, Math.max(...zs) + 1 - z0];
    this.caixa = [x0, z0, l, c];
    // nítido de perto, sem passar de uns 3 milhões de pontos num mapa grande
    const escala = Math.min(18, Math.sqrt(3e6 / (l * c)));
    const niveis = [...new Set(planta.map((a) => a.y ?? 0))].sort((p, q) => p - q);
    this.andares = niveis.map((y) => {
      const tela = el('canvas');
      tela.width = Math.ceil(l * escala);
      tela.height = Math.ceil(c * escala);
      const g = tela.getContext('2d')!;
      g.setTransform(escala, 0, 0, escala, -x0 * escala, -z0 * escala);
      // o andar de baixo aparece onde o de cima não tapa; as linhas das vagas dele, não
      for (const a of planta) {
        const nivel = a.y ?? 0;
        if (nivel > y || (nivel < y && a.y !== undefined && a.tipo === 'branca')) continue;
        g.fillStyle = CORES[a.tipo];
        tracar(g, a.pontos);
        g.fill();
      }
      for (const o of fixos) if (o.nome !== 'laje' && this.noAndar(o, y)) this.obstaculo(g, o);
      return { y, tela };
    });
  }

  /** O objeto está no andar de quem está na altura `y`? Onde só há um piso, sempre está. */
  noAndar({ forma, pos: [x, yo, z] }: Objeto, y: number): boolean {
    const [baixo, alto] = [this.mapa.altura(x, z), this.mapa.altura(x, z, 1e3)];
    if (alto - baixo < 1.5) return true;
    const [base, topo] = forma.tipo === 'carro' ? [yo, yo + 1.4] : ((m: number) => [yo - m, yo + m])(forma.tipo === 'caixa' ? forma.meia[1] : forma.altura / 2);
    const piso = y > alto - FOLGA_ANDAR ? alto : baixo;
    return topo! > piso + 0.3 && base! < piso + 1.5;
  }

  private obstaculo(g: CanvasRenderingContext2D, o: Objeto): void {
    const disco = (raio: number, cor: string) => {
      g.fillStyle = cor;
      g.beginPath();
      g.arc(o.pos[0], o.pos[2], raio, 0, Math.PI * 2);
      g.fill();
    };
    if (o.forma.tipo === 'cilindro') {
      const arvore = o.nome === 'arvore';
      if (arvore) disco(1.25, 'rgba(96, 148, 82, 0.55)');
      return disco(Math.max(0.2, o.forma.raio), arvore ? '#3f5f38' : '#e2ded4');
    }
    g.fillStyle = o.nome === 'pilar' ? COR.amarelo : '#c9c4b8';
    tracar(g, contornoDe(o));
    g.fill();
  }

  /** Desenha o andar da altura `y` com a transformação do contexto em metros do mapa. */
  pintar(g: CanvasRenderingContext2D, y: number): void {
    const andar = this.andares.filter((a) => a.y <= y + FOLGA_ANDAR).at(-1) ?? this.andares[0]!;
    g.drawImage(andar.tela, ...this.caixa);
  }
}

/** Contexto 2D com densidade de tela alta, limpo a cada quadro. */
export class Quadrinho {
  readonly tela = el('canvas');
  readonly g = this.tela.getContext('2d')!;
  densidade = 0;

  constructor(readonly largura: number, readonly altura: number) {}

  limpar(): void {
    const d = Math.min(2, devicePixelRatio);
    if (d !== this.densidade) {
      this.densidade = d;
      this.tela.width = this.largura * d;
      this.tela.height = this.altura * d;
    }
    this.g.setTransform(1, 0, 0, 1, 0, 0);
    this.g.fillStyle = COR.fundo;
    this.g.fillRect(0, 0, this.tela.width, this.tela.height);
  }

  /**
   * Metros do mapa com o carro em (cx, cy) e a frente dele para cima: na tela, o lado esquerdo (+X) fica à esquerda.
   * Com x, z e rumo zero, são os metros do próprio carro.
   */
  noCarro(cx: number, cy: number, escala: number, x = 0, z = 0, rumo = 0): void {
    const e = escala * this.densidade;
    const [s, c] = [Math.sin(rumo) * e, Math.cos(rumo) * e];
    this.g.setTransform(-c, -s, s, -c, cx * this.densidade + x * c - z * s, cy * this.densidade + x * s + z * c);
  }

  /** Pontos de tela, com a origem em (x, y). */
  naTela(x = 0, y = 0): void {
    const d = this.densidade;
    this.g.setTransform(d, 0, 0, d, x * d, y * d);
  }
}
