import type { Texture } from 'three';

/*
 * O relógio do painel e do rádio marca a hora do jogo. Nos painéis vivos ele é redesenhado com o resto; nas telas paradas,
 * que são um pedaço do atlas, só o quadradinho da hora é refeito, uma vez por minuto do jogo.
 */

const texto = (minuto: number): string => [Math.floor(minuto / 60) % 24, Math.floor(minuto) % 60].map((n) => String(n).padStart(2, '0')).join(':');

/** Fora da cidade não passa hora: na garagem e na vitrine fica esta. */
let agora = '18:42';
let doMinuto = -1;
/** A hora que os painéis mostram, "HH:MM". */
export const horaDoPainel = (): string => agora;

interface Relogio {
  g: CanvasRenderingContext2D;
  t: Texture | null;
  visto: string;
  escrever(): void;
}
const relogios: Relogio[] = [];

/** Escreve a hora numa tela parada, com a letra, a cor e o alinhamento que `g` tem agora, e guarda o que há embaixo para trocar depois. */
export function desenharHora(g: CanvasRenderingContext2D, x: number, y: number): void {
  const { font, fillStyle, textAlign, textBaseline } = g;
  const lugar = g.getTransform();
  const { actualBoundingBoxLeft: antes, actualBoundingBoxRight: depois, actualBoundingBoxAscent: cima, actualBoundingBoxDescent: baixo } = g.measureText('08:08');
  // em pontos da tela, com folga para um algarismo mais largo
  const a = lugar.transformPoint({ x: x - antes, y: y - cima });
  const b = lugar.transformPoint({ x: x + depois, y: y + baixo });
  const [px, py] = [Math.floor(a.x) - 3, Math.floor(a.y) - 3];
  const fundo = document.createElement('canvas');
  [fundo.width, fundo.height] = [Math.ceil(b.x) + 3 - px, Math.ceil(b.y) + 3 - py];
  fundo.getContext('2d')!.drawImage(g.canvas, -px, -py);
  const escrever = () => {
    g.save();
    g.resetTransform();
    g.drawImage(fundo, px, py);
    g.setTransform(lugar);
    Object.assign(g, { font, fillStyle, textAlign, textBaseline });
    g.fillText(agora, x, y);
    g.restore();
  };
  escrever();
  relogios.push({ g, t: null, visto: agora, escrever });
}

/** A textura em que saem os relógios desenhados em `g`. */
export function porNaTextura(g: CanvasRenderingContext2D, t: Texture): void {
  for (const r of relogios) if (r.g === g) r.t = t;
}

/** Uma vez por quadro, com o minuto do dia. Troca uma tela por vez: mandar duas para a placa de vídeo no mesmo quadro pesaria à toa. */
export function acertarPaineis(minuto: number): void {
  if (Math.floor(minuto) !== doMinuto) agora = texto((doMinuto = Math.floor(minuto)));
  const g = relogios.find((r) => r.visto !== agora)?.g;
  if (!g) return;
  for (const r of relogios) {
    if (r.g !== g) continue;
    r.visto = agora;
    r.escrever();
    if (r.t) r.t.needsUpdate = true;
  }
}
