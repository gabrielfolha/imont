import { COR } from '../fundo';
import { type Disco, espalhar } from './discos';
import type { Ocupados } from './nomes';
import type { PontoDoMapa, Vista } from './vista';

/** O que há num lugar do mapa: decide o desenho e de que escala em diante ele e o nome aparecem. */
export type Especie = 'casa' | 'trabalho' | 'posto' | 'comercio' | 'conhecido' | 'chamou' | 'carro' | 'amigo';

/** Um lugar em que se pode clicar. */
export interface LugarNoMapa extends PontoDoMapa {
  id: string;
  especie: Especie;
  nome: string;
  /** O que ele é, em uma ou duas palavras: "Trabalho", "Padaria". */
  rotulo: string;
  /** A cor do disco, se não é a da espécie: cada amigo tem a sua. */
  cor?: string;
}

/** `raio` do disco em pontos; `desde` e `nome`, as escalas em que o disco e o nome aparecem. */
const ESPECIES: Record<Especie, { raio: number; cor: string; tinta: string; desde: number; nome: number; tracos: string }> = {
  amigo: { raio: 12, cor: COR.claro, tinta: '#ffffff', desde: 0, nome: 0, tracos: 'M0 -5 A2.3 2.3 0 1 1 0 -0.4 A2.3 2.3 0 1 1 0 -5 M-4.2 5 Q-4.2 1.4 0 1.4 Q4.2 1.4 4.2 5' },
  chamou: { raio: 13, cor: COR.verde, tinta: '#c9f2d6', desde: 0, nome: 0, tracos: 'M-4.4 -3.6 H4.4 V2 H0.4 L-2.4 4.6 V2 H-4.4 Z' },
  casa: { raio: 13, cor: '#9fc6e8', tinta: '#cfe3f4', desde: 0, nome: 0, tracos: 'M-5.4 0.2 L0 -5.2 L5.4 0.2 M-3.7 -1 V4.8 H3.7 V-1' },
  trabalho: { raio: 13, cor: '#f0a07a', tinta: '#f8cfba', desde: 0, nome: 0, tracos: 'M-5.4 -0.7 H2.6 M-4.6 -0.7 V2.8 Q-4.6 4.5 -2.9 4.5 H0.2 Q1.9 4.5 1.9 2.8 V-0.7 M2.1 0.5 L5.9 -3' },
  carro: { raio: 11, cor: COR.claro, tinta: '#f3f0ea', desde: 0, nome: 0.12, tracos: 'M-5.4 2.6 V0.2 L-3.6 -0.3 L-1.9 -3 H2 L3.9 -0.3 L5.4 0.2 V2.6 Z M-3.2 2.6 V3.6 M3.2 2.6 V3.6' },
  posto: { raio: 11, cor: COR.amarelo, tinta: '#fadf9d', desde: 0.09, nome: 0.3, tracos: 'M-3.6 4.4 V-4.2 H1 V4.4 Z M-2 -2.4 H-0.6 M1 0 H2.8 V3 H4.4 V-1.8 L3 -3.4' },
  conhecido: { raio: 9, cor: '#a8cf94', tinta: '#d3ebc8', desde: 0.12, nome: 0.22, tracos: 'M0 4 V0.6 M-3.2 0.8 Q-3.6 -3.8 0 -4 Q3.6 -3.8 3.2 0.8 Z' },
  comercio: { raio: 4.5, cor: '#8fd0c4', tinta: '#bfe6dd', desde: 0.22, nome: 0.5, tracos: '' },
};
/** Quem é desenhado primeiro escreve o nome primeiro. */
const ORDEM: readonly Especie[] = ['amigo', 'chamou', 'trabalho', 'casa', 'carro', 'posto', 'conhecido', 'comercio'];
/** O clique vale até isto da beira do disco, em pontos. */
const DEDO = 6;

/** O jogador, em pontos: nenhum disco fica debaixo dele. */
const DELE = 13;
/** Longe do seu lugar mais que isto, em pontos, o disco ganha um traço até ele. */
const SAIU = 4;

/** Os que aparecem agora, do mais importante para o menos, com o disco de cada um. Os grandes não se cobrem; o pontinho de um comércio não sai do lugar. */
function naTela(lugares: readonly LugarNoMapa[], vista: Vista, jogador: PontoDoMapa): { l: LugarNoMapa; d: Disco }[] {
  const { x0, x1, z0, z1 } = vista.janela(20);
  const vistos = lugares.filter((l) => vista.escala >= ESPECIES[l.especie].desde && l.x > x0 && l.x < x1 && l.z > z0 && l.z < z1).sort((a, b) => ORDEM.indexOf(a.especie) - ORDEM.indexOf(b.especie));
  const disco = (p: PontoDoMapa, raio: number): Disco => {
    const [x, y] = vista.naTela(p);
    return { x, y, raio };
  };
  const grandes = vistos.filter((l) => l.especie !== 'comercio');
  const [, ...postos] = espalhar([disco(jogador, DELE), ...grandes.map((l) => disco(l, ESPECIES[l.especie].raio))]);
  return vistos.map((l, i) => ({ l, d: postos[i] ?? disco(l, ESPECIES[l.especie].raio) }));
}

/** O lugar debaixo do ponteiro. */
export function lugarEm(lugares: readonly LugarNoMapa[], vista: Vista, jogador: PontoDoMapa, px: number, py: number): LugarNoMapa | null {
  let melhor: LugarNoMapa | null = null;
  let menor = 0;
  for (const { l, d: { x, y, raio } } of naTela(lugares, vista, jogador)) {
    const sobra = Math.hypot(x - px, y - py) - raio - DEDO;
    if (sobra < menor) [melhor, menor] = [l, sobra];
  }
  return melhor;
}

export function escrever(g: CanvasRenderingContext2D, texto: string, x: number, y: number, cor: string): void {
  g.lineWidth = 3.4;
  g.lineJoin = 'round';
  g.strokeStyle = 'rgba(18, 22, 23, 0.9)';
  g.strokeText(texto, x, y);
  g.fillStyle = cor;
  g.fillText(texto, x, y);
}

/** Desenha os discos e os nomes que cabem. `sobre` é o que está debaixo do ponteiro: o nome dele sempre aparece. */
export function pintarLugares(g: CanvasRenderingContext2D, lugares: readonly LugarNoMapa[], vista: Vista, eu: PontoDoMapa, sobre: LugarNoMapa | null, ocupados: Ocupados): void {
  const vistos = naTela(lugares, vista, eu);
  // o mais importante por cima
  for (const { l, d } of [...vistos].reverse()) {
    pintarDisco(g, l, d, vista.naTela(l), l === sobre);
    ocupados.cabe(d.x, d.y, 0, d.raio * 2);
  }
  g.font = '620 13px system-ui, sans-serif';
  g.textAlign = 'left';
  g.textBaseline = 'middle';
  for (const { l, d: { x, y, raio } } of vistos) {
    const { tinta, nome } = ESPECIES[l.especie];
    if (vista.escala < nome && l !== sobre) continue;
    const largo = g.measureText(l.nome).width;
    const direita = ocupados.cabe(x + raio + 20 + largo / 2, y, 0, Math.max(1, largo - 24));
    if (!direita && l !== sobre && !ocupados.cabe(x - raio - 20 - largo / 2, y, 0, Math.max(1, largo - 24))) continue;
    escrever(g, l.nome, direita || l === sobre ? x + raio + 6 : x - raio - 6 - largo, y, tinta);
  }
}

function pintarDisco(g: CanvasRenderingContext2D, { especie, cor: dele }: LugarNoMapa, { x, y, raio }: Disco, [lx, ly]: [number, number], maior: boolean): void {
  const { cor: daEspecie, tracos } = ESPECIES[especie];
  const cor = dele ?? daEspecie;
  g.save();
  g.lineCap = g.lineJoin = 'round';
  if (Math.hypot(lx - x, ly - y) > SAIU) {
    g.beginPath();
    g.moveTo(lx, ly);
    g.lineTo(x, y);
    for (const [tinta, largura] of [[COR.contorno, 5], [cor, 2]] as const) {
      g.strokeStyle = tinta;
      g.lineWidth = largura;
      g.stroke();
    }
  }
  g.translate(x, y);
  g.beginPath();
  g.arc(0, 0, raio + (maior ? 1.5 : 0), 0, Math.PI * 2);
  g.fillStyle = cor;
  g.fill();
  g.lineWidth = 1.5;
  g.strokeStyle = COR.contorno;
  g.stroke();
  if (tracos) {
    g.lineWidth = 1.7;
    g.strokeStyle = '#15181a';
    g.stroke(new Path2D(tracos));
  }
  g.restore();
}

/** O alfinete do destino, com a ponta no lugar. */
export function alfinete(g: CanvasRenderingContext2D, x: number, y: number): void {
  g.save();
  g.translate(x, y);
  g.scale(1.55, 1.55);
  g.beginPath();
  g.moveTo(0, 0);
  g.bezierCurveTo(-4, -7, -7.5, -9.5, -7.5, -14);
  g.arc(0, -14, 7.5, Math.PI, 0);
  g.bezierCurveTo(7.5, -9.5, 4, -7, 0, 0);
  g.fillStyle = COR.amarelo;
  g.fill();
  g.lineWidth = 1.2;
  g.strokeStyle = COR.contorno;
  g.stroke();
  g.beginPath();
  g.arc(0, -14, 2.8, 0, Math.PI * 2);
  g.fillStyle = '#17140c';
  g.fill();
  g.restore();
}

/** O jogador: a seta do carro, virada para onde ele aponta, ou o boneco a pé. */
export function jogador(g: CanvasRenderingContext2D, x: number, y: number, rumo: number, aPe: boolean): void {
  g.save();
  g.translate(x, y);
  g.fillStyle = COR.claro;
  g.strokeStyle = '#15181a';
  g.lineWidth = 2;
  g.beginPath();
  if (aPe) g.arc(0, 0, 7, 0, Math.PI * 2);
  else {
    g.rotate(-rumo);
    g.moveTo(0, 13);
    g.lineTo(9.5, -10);
    g.lineTo(0, -5);
    g.lineTo(-9.5, -10);
    g.closePath();
  }
  g.stroke();
  g.fill();
  g.restore();
}
