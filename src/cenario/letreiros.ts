import { MeshStandardMaterial, type Texture } from 'three';
import { desenhar } from './pintura';

type Tela = CanvasRenderingContext2D;
const CREME = '#f3ead6';

function linhas(c: Tela, textos: readonly (readonly [texto: string, y: number, tamanho: number, cor?: string])[], familia = 'system-ui, sans-serif', peso = 700): void {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const [t, y, tamanho, cor = CREME] of textos) {
    c.fillStyle = cor;
    c.font = `${peso} ${tamanho}px ${familia}`;
    c.fillText(t, c.canvas.width / 2, y, c.canvas.width * 0.9);
  }
}

const fundo = (c: Tela, cor: string, borda?: string) => {
  const { width: l, height: a } = c.canvas;
  c.fillStyle = cor;
  c.fillRect(0, 0, l, a);
  if (!borda) return;
  c.strokeStyle = borda;
  c.lineWidth = 8;
  c.strokeRect(12, 12, l - 24, a - 24);
};

/** O fundo do quadro, sem chave nenhuma. */
export const madeiraDoQuadro = (c: Tela): void => fundo(c, '#6b4226', '#3f2614');

/** Panela de barro torta, com a tampa escapando e a fumaça. */
function panela(c: Tela, x: number, y: number, r: number): void {
  c.save();
  c.translate(x, y);
  c.rotate(-0.2);
  c.fillStyle = '#e39a3b';
  c.beginPath();
  c.moveTo(-r, -r * 0.35);
  c.bezierCurveTo(-r, r * 0.95, r, r * 0.95, r, -r * 0.35);
  c.closePath();
  c.fill();
  c.fillRect(-r * 1.32, -r * 0.2, r * 2.64, r * 0.2);
  c.rotate(0.3);
  c.fillRect(-r * 1.02, -r * 0.62, r * 2.04, r * 0.17);
  c.fillRect(-r * 0.14, -r * 0.85, r * 0.28, r * 0.24);
  c.restore();
  c.strokeStyle = CREME;
  c.lineWidth = r * 0.09;
  c.lineCap = 'round';
  for (const d of [-0.4, 0, 0.4]) {
    c.beginPath();
    c.moveTo(x + d * r, y - r * 1.15);
    c.bezierCurveTo(x + d * r + r * 0.25, y - r * 1.4, x + d * r - r * 0.25, y - r * 1.6, x + d * r, y - r * 1.85);
    c.stroke();
  }
}

/** Quantas vagas há em cada andar, em luz verde; nulo é o letreiro apagado. */
export function vagas(c: Tela, n: { embaixo: number; emCima: number } | null): void {
  fundo(c, '#15191b');
  c.textBaseline = 'middle';
  ([['TÉRREO', n?.embaixo, 26], ['EM CIMA', n?.emCima, 270]] as const).forEach(([nome, quantas, x]) => {
    c.textAlign = 'left';
    c.fillStyle = '#d9d4c6';
    c.font = '700 30px system-ui, sans-serif';
    c.fillText(nome, x, 66);
    c.textAlign = 'right';
    c.fillStyle = quantas === undefined ? '#2b3234' : quantas ? '#5dea86' : '#ff6a4d';
    c.font = '800 78px ui-monospace, Menlo, monospace';
    c.fillText(quantas === undefined ? '--' : String(quantas), x + 222, 68);
  });
}

export type NomeLetreiro = 'fachada' | 'cardapio' | 'manobrista' | 'entrada' | 'saida' | 'altura' | 'chaves' | 'livres' | 'aviso';

const DESENHOS: Record<NomeLetreiro, { l: number; a: number; pintar(c: Tela): void }> = {
  fachada: { l: 1024, a: 200, pintar(c) {
    fundo(c, '#5b1f1a', '#e39a3b');
    panela(c, 130, 128, 48);
    c.textAlign = 'left';
    c.textBaseline = 'middle';
    c.fillStyle = CREME;
    c.font = '700 104px Georgia, "Times New Roman", serif';
    c.fillText('Panela Torta', 236, 84, 740);
    c.fillStyle = '#e8b56a';
    c.font = '600 36px system-ui, sans-serif';
    c.fillText('COMIDA CASEIRA  ·  A TAMPA É QUE É TORTA', 240, 156, 740);
  } },
  cardapio: { l: 320, a: 448, pintar(c) {
    fundo(c, '#22302a', '#8a6138');
    linhas(c, [
      ['HOJE', 62, 50, '#f4d06f'], ['feijoada', 118, 44], ['AMANHÃ', 190, 40, '#f4d06f'], ['o que sobrar', 238, 38], ['da feijoada', 282, 38],
      ['fiado só para', 356, 32, '#c9d8cd'], ['maior de 90 com os pais', 394, 27, '#c9d8cd'],
    ], '"Comic Sans MS", "Chalkboard SE", cursive', 600);
  } },
  manobrista: { l: 384, a: 160, pintar(c) {
    fundo(c, '#1f4f46', CREME);
    linhas(c, [['MANOBRISTA', 62, 54], ['a chave fica, o susto não', 114, 27, '#e8d9a8']]);
  } },
  entrada: { l: 384, a: 160, pintar(c) {
    fundo(c, '#1f4f46', CREME);
    linhas(c, [['ENTRADA', 62, 62], ['estacionamento de clientes', 116, 27, '#e8d9a8']]);
  } },
  saida: { l: 384, a: 160, pintar(c) {
    fundo(c, '#8c2f22', CREME);
    linhas(c, [['SAÍDA', 62, 66], ['buzina não acorda porteiro', 116, 27, '#f0d3b0']]);
  } },
  altura: { l: 1024, a: 88, pintar(c) {
    c.fillStyle = '#e2ab25';
    c.fillRect(0, 0, 1024, 88);
    c.fillStyle = '#1b1a18';
    for (let x = -80; x < 1100; x += 96) {
      if (x > 200 && x < 760) continue;
      c.beginPath();
      for (const [a, b] of [[x, 88], [x + 48, 88], [x + 96, 0], [x + 48, 0]] as const) c.lineTo(a, b);
      c.fill();
    }
    c.fillStyle = '#e2ab25';
    c.fillRect(252, 0, 520, 88);
    linhas(c, [['ALTURA 2,30 m', 46, 62, '#1b1a18']], 'system-ui, sans-serif', 800);
  } },
  chaves: { l: 512, a: 410, pintar: madeiraDoQuadro },
  livres: { l: 512, a: 128, pintar: (c) => vagas(c, null) },
  aviso: { l: 512, a: 224, pintar(c) {
    fundo(c, '#e9e2cf', '#8c2f22');
    linhas(c, [['PARE DE RÉ', 62, 60, '#8c2f22'], ['quem sai de frente', 122, 36, '#33302b'], ['vai para casa mais cedo', 166, 36, '#33302b']]);
  } },
};

const prontos = new Map<NomeLetreiro, MeshStandardMaterial>();

/** Cada letreiro é pintado uma vez só, mesmo trocando de mapa. */
export function letreiro(nome: NomeLetreiro): MeshStandardMaterial {
  let mat = prontos.get(nome);
  if (!mat) {
    const { l, a, pintar } = DESENHOS[nome];
    const map: Texture = desenhar(l, a, pintar);
    prontos.set(nome, (mat = new MeshStandardMaterial({ map, roughness: 0.6 })));
  }
  return mat;
}

/** Pinta de novo um letreiro que muda com o jogo. */
export function repintar(nome: NomeLetreiro, pintar: (c: Tela) => void): void {
  const map = letreiro(nome).map!;
  pintar((map.image as HTMLCanvasElement).getContext('2d')!);
  map.needsUpdate = true;
}

/** Largura dividida pela altura, para o plano não esticar o desenho. */
export const proporcaoDe = (nome: NomeLetreiro): number => DESENHOS[nome].l / DESENHOS[nome].a;

/** Listras do toldo. */
let toldo: MeshStandardMaterial | null = null;
export const lonaListrada = (): MeshStandardMaterial => (toldo ??= new MeshStandardMaterial({
  roughness: 0.85,
  map: desenhar(256, 64, (c) => {
    c.fillStyle = '#efe5cf';
    c.fillRect(0, 0, 256, 64);
    c.fillStyle = '#2f6a4a';
    for (let x = 0; x < 256; x += 64) c.fillRect(x, 0, 32, 64);
  }, true),
}));
