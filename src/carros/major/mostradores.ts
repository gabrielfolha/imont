/** Atlas próprio: placa, telas das grades, telas da cabine e as cores de couro. */
import { criarAtlas, desenharPlaca } from '../comum/materiais';
import type { P2 } from '../comum/malha';

/** Retângulo da tela 2D, em pixels, para UV [u0, v0, u1, v1]. */
const janela = (x: number, y: number, l: number, a: number) => [x / 1024, 1 - (y + a) / 512, (x + l) / 1024, 1 - y / 512] as const;
const PX = {
  placa: [0, 0, 512, 128],
  colmeia: [0, 128, 512, 192],
  tijolo: [0, 320, 512, 192],
  tela: [512, 0, 320, 200],
  clima: [512, 200, 320, 100],
  botoes: [512, 300, 320, 48],
} as const;
export const JANELAS = Object.fromEntries(Object.entries(PX).map(([k, [x, y, l, a]]) => [k, janela(x, y, l, a)])) as Record<keyof typeof PX, readonly [number, number, number, number]>;

/** Cores que a paleta comum não tem: colunas de 32 pixels no canto direito, escurecendo para baixo. */
const CORES = ['#5a3726', '#4a2c1e', '#7a4f38', '#b0764f', '#d8c7b0', '#191a1c'] as const;
export const COLUNAS = 32;
const PRIMEIRA = COLUNAS - CORES.length;
export const C = { couro: PRIMEIRA, couroLado: PRIMEIRA + 1, camurca: PRIMEIRA + 2, cobre: PRIMEIRA + 3, costura: PRIMEIRA + 4, preto: PRIMEIRA + 5 };

const FONTE = '"Helvetica Neue", Arial, sans-serif';

function colmeia(g: CanvasRenderingContext2D) {
  const [x0, y0, l, a] = PX.colmeia;
  g.save();
  g.beginPath();
  g.rect(x0, y0, l, a);
  g.clip();
  g.fillStyle = '#040405';
  g.fillRect(x0, y0, l, a);
  const r = 8.2;
  const [dx, dy] = [r * 3 ** 0.5, r * 1.5];
  for (let j = 0; j * dy < a + r; j++)
    for (let i = 0; i * dx < l + dx; i++) {
      const [cx, cy] = [x0 + i * dx + (j % 2 ? dx / 2 : 0), y0 + j * dy];
      const hex = (q: number, oy: number) => {
        g.beginPath();
        for (let k = 0; k < 6; k++) g.lineTo(cx + q * Math.sin((k * Math.PI) / 3), cy + oy + q * Math.cos((k * Math.PI) / 3));
        g.closePath();
      };
      g.strokeStyle = '#2b2d30';
      g.lineWidth = 3.4;
      hex(r * 0.94, 0);
      g.stroke();
      g.strokeStyle = '#46494d';
      g.lineWidth = 1;
      hex(r * 0.84, 0.6);
      g.stroke();
    }
  g.restore();
}

function tijolo(g: CanvasRenderingContext2D) {
  const [x0, y0, l, a] = PX.tijolo;
  g.save();
  g.beginPath();
  g.rect(x0, y0, l, a);
  g.clip();
  g.fillStyle = '#050506';
  g.fillRect(x0, y0, l, a);
  const [pw, ph] = [46, 24];
  for (let j = 0; j < a / ph + 1; j++)
    for (let i = -1; i < l / pw + 1; i++) {
      const x = x0 + i * pw + (j % 2 ? pw / 2 : 0);
      const y = y0 + j * ph;
      g.strokeStyle = '#303337';
      g.lineWidth = 3;
      g.beginPath();
      g.roundRect(x + 4, y + 4, pw - 8, ph - 8, 5);
      g.stroke();
      g.strokeStyle = '#4b4f54';
      g.lineWidth = 1;
      g.beginPath();
      g.moveTo(x + 9, y + 3.5);
      g.lineTo(x + pw - 9, y + 3.5);
      g.stroke();
    }
  g.restore();
}

export const atlasMajor = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 7S07');
    colmeia(g);
    tijolo(g);
    CORES.forEach((c, i) => {
      const x = (PRIMEIRA + i) * 32;
      const d = g.createLinearGradient(0, 0, 0, 512);
      d.addColorStop(0, c);
      d.addColorStop(1, '#000000');
      g.fillStyle = d;
      g.fillRect(x, 0, 32, 512);
    });
    g.font = `500 14px ${FONTE}`;
  });

export type UV = P2;
