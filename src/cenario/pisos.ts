import type { Texture } from 'three';
import { type Trio, desenhar, pintarLadrilho } from './pintura';
import { nuvem, ruidoRepetido, sorteio } from './ruido';

const suave = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** Concreto de rampa, com ranhura em espinha para o pneu agarrar. Ladrilho de 1,2 m. */
export function concretoRanhurado(): Trio {
  const mancha = nuvem(3, 4, 121);
  const fino = ruidoRepetido(200, 123);
  return pintarLadrilho(512, 0.01, (u, v) => {
    const linha = ((u + Math.abs(v * 2 - 1) * 0.5) * 10) % 1;
    const sulco = 1 - suave(0.08, 0.2, Math.min(linha, 1 - linha));
    const m = mancha(u, v);
    const tom = 0.5 + (m - 0.5) * 0.2 + (fino(u, v) - 0.5) * 0.06 - sulco * 0.17;
    return { cor: [tom + 0.012, tom, tom - 0.012], altura: 1 - sulco + fino(u, v) * 0.15, aspereza: 0.92 };
  });
}

/** Tampa redonda de ferro, com xadrez e um furo para o gancho. */
export const tampaDeFerro = (): Texture => desenhar(256, 256, (c) => {
  c.fillStyle = '#3a3633';
  c.fillRect(0, 0, 256, 256);
  c.strokeStyle = '#5d5650';
  c.lineWidth = 9;
  for (let i = -8; i < 16; i++) {
    for (const s of [1, -1]) {
      c.beginPath();
      c.moveTo(i * 32, s > 0 ? 0 : 256);
      c.lineTo(i * 32 + 256, s > 0 ? 256 : 0);
      c.stroke();
    }
  }
  c.strokeStyle = '#4a4541';
  c.lineWidth = 26;
  c.beginPath();
  c.arc(128, 128, 114, 0, Math.PI * 2);
  c.stroke();
  c.fillStyle = '#17120f';
  c.fillRect(120, 40, 16, 26);
});

/** Fundo de buraco: brita solta e terra, sumindo na beirada. */
export const terraBatida = (): Texture => desenhar(256, 256, (c) => {
  const r = sorteio(131);
  const g = c.createRadialGradient(128, 128, 40, 128, 128, 126);
  g.addColorStop(0, 'rgba(74, 58, 44, 1)');
  g.addColorStop(0.72, 'rgba(66, 54, 44, 0.95)');
  g.addColorStop(1, 'rgba(60, 52, 46, 0)');
  c.fillStyle = g;
  c.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const [a, d, t] = [r() * 6.283, Math.sqrt(r()) * 104, 70 + r() * 80];
    c.fillStyle = `rgb(${t + 14}, ${t + 4}, ${t - 8})`;
    c.beginPath();
    c.ellipse(128 + Math.cos(a) * d, 128 + Math.sin(a) * d, 1.5 + r() * 4, 1.5 + r() * 3, r() * 3, 0, 6.283);
    c.fill();
  }
});

/** 0 a 9 em estêncil gasto, dez colunas iguais. */
export const digitos = (): Texture => desenhar(1024, 160, (c) => {
  const r = sorteio(141);
  c.fillStyle = '#ece9de';
  c.font = '800 158px system-ui, sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'alphabetic';
  for (let i = 0; i < 10; i++) c.fillText(String(i), (i + 0.5) * 102.4, 138, 92);
  c.globalCompositeOperation = 'destination-out';
  c.fillStyle = 'rgba(0, 0, 0, 0.7)';
  for (let i = 0; i < 900; i++) c.fillRect(r() * 1024, r() * 160, 1 + r() * 4, 1 + r() * 3);
});
