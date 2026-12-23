/** Atlas do carro: placa, quadro de instrumentos, ar, relógio e o adesivo de frota. */
import type { Texture } from 'three';
import { criarAtlas, desenharPlaca } from '../comum/materiais';

export const QUADRO = [0, 0.25, 0.75, 0.75] as const;
export const CLIMA = [0.5, 0.875, 0.75, 1] as const;
export const BOTOES = [0.5, 0.75, 0.75, 0.875] as const;
export const ADESIVO = [0.75, 0.8, 1, 1] as const;
/** Mostradores no quadro de 768 x 256: [x, y, raio]. */
export const VELOCIMETRO = [384, 116, 104] as const;

const FONTE = '"Helvetica Neue", Arial, sans-serif';

export const atlasQuadradinho = (): Texture =>
  criarAtlas((g) => {
    desenharPlaca(g, 'QDR 1000');
    instrumentos(g);
    clima(g);
    botoes(g);
    adesivo(g);
  });

function instrumentos(g: CanvasRenderingContext2D) {
  g.save();
  g.translate(0, 128);
  g.fillStyle = '#2b2e31';
  g.fillRect(0, 0, 768, 256);
  const disco = (x: number, y: number, r: number) => {
    g.fillStyle = '#17191b';
    g.beginPath();
    g.arc(x, y, r + 7, 0, 7);
    g.fill();
    g.fillStyle = '#e4e5e1';
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  const marcas = (x: number, y: number, r: number, de: number, ate: number, n: number, cada: number, cor = '#25282a') => {
    for (let i = 0; i <= n; i++) {
      const a = de + ((ate - de) * i) / n;
      const grande = i % cada === 0;
      g.strokeStyle = cor;
      g.lineWidth = grande ? 3.4 : 1.6;
      g.beginPath();
      g.moveTo(x + Math.cos(a) * r * 0.95, y + Math.sin(a) * r * 0.95);
      g.lineTo(x + Math.cos(a) * r * (grande ? 0.82 : 0.88), y + Math.sin(a) * r * (grande ? 0.82 : 0.88));
      g.stroke();
    }
  };
  g.textAlign = 'center';
  g.textBaseline = 'middle';

  // velocímetro até 200, com hodômetro
  const [vx, vy, vr] = VELOCIMETRO;
  disco(vx, vy, vr);
  marcas(vx, vy, vr, Math.PI * 0.78, Math.PI * 2.22, 20, 2);
  g.fillStyle = '#1d2022';
  g.font = `600 19px ${FONTE}`;
  for (let i = 0; i <= 10; i++) {
    const a = Math.PI * (0.78 + 0.144 * i);
    g.fillText(String(i * 20), vx + Math.cos(a) * vr * 0.67, vy + Math.sin(a) * vr * 0.67);
  }
  g.font = `600 15px ${FONTE}`;
  g.fillText('km/h', vx, vy + vr * 0.62);
  g.fillStyle = '#101112';
  g.fillRect(vx - 40, vy - 46, 80, 21);
  g.fillStyle = '#eceee9';
  g.font = '600 16px Menlo, monospace';
  g.fillText('387 214', vx, vy - 35);
  g.fillStyle = '#34383b';
  g.beginPath();
  g.arc(vx, vy, vr * 0.12, 0, 7);
  g.fill();

  // combustível, sempre na reserva
  const [cx, cy, cr] = [168, 122, 74];
  disco(cx, cy, cr);
  marcas(cx, cy, cr, -Math.PI * 0.42, Math.PI * 0.42, 8, 4);
  g.fillStyle = '#1d2022';
  g.font = `700 17px ${FONTE}`;
  g.fillText('F', cx + 24, cy - 40);
  g.fillText('E', cx + 24, cy + 42);
  const a = Math.PI * 0.33;
  g.strokeStyle = '#d9402a';
  g.lineWidth = 4;
  g.beginPath();
  g.moveTo(cx - Math.cos(a) * 12, cy - Math.sin(a) * 12);
  g.lineTo(cx + Math.cos(a) * cr * 0.8, cy + Math.sin(a) * cr * 0.8);
  g.stroke();
  g.fillStyle = '#34383b';
  g.beginPath();
  g.arc(cx, cy, 11, 0, 7);
  g.fill();
  g.strokeStyle = '#1d2022';
  g.lineWidth = 3;
  g.strokeRect(cx - 48, cy - 12, 15, 22);
  g.beginPath();
  g.moveTo(cx - 33, cy - 6);
  g.lineTo(cx - 25, cy);
  g.lineTo(cx - 25, cy + 10);
  g.stroke();

  // no lugar do conta-giros, o lembrete do cinto
  const [dx, dy, dr] = [600, 122, 74];
  disco(dx, dy, dr);
  g.fillStyle = '#25282a';
  g.beginPath();
  g.arc(dx, dy - 28, 11, 0, 7);
  g.fill();
  g.beginPath();
  g.moveTo(dx - 20, dy + 26);
  g.lineTo(dx - 15, dy - 10);
  g.quadraticCurveTo(dx, dy - 20, dx + 15, dy - 10);
  g.lineTo(dx + 20, dy + 26);
  g.fill();
  g.strokeStyle = '#e4e5e1';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(dx + 13, dy - 14);
  g.lineTo(dx - 17, dy + 22);
  g.stroke();
  g.fillStyle = '#25282a';
  g.font = `600 11px ${FONTE}`;
  g.fillText('USE O CINTO', dx, dy + 44);

  // luzes de aviso apagadas, embaixo
  const cores = ['#6d2a22', '#6f561f', '#2f5a37', '#6d2a22', '#27406b', '#2f5a37', '#6f561f'];
  cores.forEach((c, i) => {
    g.fillStyle = c;
    g.fillRect(246 + i * 41, 232, 28, 13);
  });
  g.fillStyle = '#b3281e';
  g.fillRect(352, 224, 64, 6);
  g.restore();
}

function clima(g: CanvasRenderingContext2D) {
  g.save();
  g.translate(512, 0);
  g.fillStyle = '#1a1c1e';
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = '#cfd3d2';
  g.lineWidth = 2;
  for (const x of [46, 210]) {
    g.beginPath();
    g.arc(x, 32, 25, Math.PI * 0.8, Math.PI * 2.2);
    g.stroke();
  }
  const gr = g.createLinearGradient(90, 0, 166, 0);
  gr.addColorStop(0, '#2f57a8');
  gr.addColorStop(1, '#b3281e');
  g.fillStyle = gr;
  g.fillRect(90, 17, 76, 4);
  g.fillStyle = '#0c0d0e';
  g.fillRect(90, 34, 76, 12);
  g.fillStyle = '#c9cdcb';
  g.fillRect(116, 32, 9, 16);
  g.restore();
}

function botoes(g: CanvasRenderingContext2D) {
  g.save();
  g.translate(512, 64);
  g.fillStyle = '#1a1c1e';
  g.fillRect(0, 0, 256, 64);
  for (let i = 0; i < 3; i++) {
    g.fillStyle = '#2c2f32';
    g.fillRect(8 + i * 38, 14, 33, 36);
    g.fillStyle = '#9aa09e';
    g.fillRect(19 + i * 38, 27, 11, 5);
  }
  g.fillStyle = '#07100b';
  g.fillRect(140, 10, 106, 44);
  g.fillStyle = '#66c98a';
  g.font = '600 32px Menlo, monospace';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('07:58', 193, 34);
  g.restore();
}

function adesivo(g: CanvasRenderingContext2D) {
  g.save();
  g.translate(768, 0);
  g.fillStyle = '#f3c414';
  g.fillRect(0, 0, 256, 103);
  g.fillStyle = '#15171a';
  g.strokeStyle = '#15171a';
  g.lineWidth = 4;
  g.strokeRect(5, 5, 246, 93);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `800 25px ${FONTE}`;
  g.fillText('COMO ESTOU', 128, 27);
  g.fillText('DIRIGINDO?', 128, 53);
  g.font = `600 17px ${FONTE}`;
  g.fillText('Melhor nem perguntar', 128, 80, 226);
  g.restore();
}
