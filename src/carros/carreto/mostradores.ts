/** Placa, instrumentos, central, ar e teclas: tudo num atlas. Só os ponteiros se mexem. */
import type { Matrix4 } from 'three';
import { limitar } from '../comum/malha';
import type { P2 } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, desenharPlaca } from '../comum/materiais';
import { criarPonteiros } from '../comum/ponteiros';
import { desenharHora } from '../comum/relogio-do-painel';

/** Janelas do atlas de 1024 x 512, em UV. A placa fica no mesmo lugar em todos os carros. */
const px = (x0: number, y0: number, x1: number, y1: number) => [x0 / 1024, 1 - y1 / 512, x1 / 1024, 1 - y0 / 512] as const;
export const JANELAS = {
  instrumentos: px(0, 128, 768, 384),
  central: px(768, 128, 1024, 264),
  ar: px(768, 264, 1024, 348),
  manopla: px(768, 352, 832, 416),
  luzes: px(840, 352, 904, 416),
  teclas: px(0, 392, 512, 428),
} as const;

/** Tamanho do quadro de instrumentos, em metros: 768 x 256 pontos. */
export const QUADRO = { l: 0.342, a: 0.114 };
const M = QUADRO.l / 768;
const RELOGIO = { giros: [186, 132], velocidade: [582, 132], r: 113 } as const;
const VEL_MAX = 220;
const RPM_MAX = 8000;
const FONTE = '"Helvetica Neue", Arial, sans-serif';
const angulo = (k: number) => Math.PI * 0.78 + k * Math.PI * 1.44;
const noPequeno = (k: number) => Math.PI * (1.08 + 0.84 * k);

export const ponteiros = (quadro: Matrix4): PainelVivo => {
  const c = ([x, y]: readonly [number, number]): P2 => [(x - 384) * M, (128 - y) * M];
  return criarPonteiros(quadro, [
    { centro: c(RELOGIO.giros), raio: RELOGIO.r * M, ler: (l) => limitar(l.rpm / RPM_MAX) },
    { centro: c(RELOGIO.velocidade), raio: RELOGIO.r * M, ler: (l) => limitar(Math.abs(l.velocidade) / VEL_MAX) },
    // o tanque é o marcador pequeno, dentro do velocímetro
    { centro: c([RELOGIO.velocidade[0], RELOGIO.velocidade[1] + RELOGIO.r * 0.6]), raio: RELOGIO.r * 0.285 * M, ler: (l) => limitar(l.combustivel ?? 0.75), angulo: (k) => -noPequeno(k) },
  ]);
};

function relogio(g: CanvasRenderingContext2D, [x, y]: readonly [number, number], r: number, rotulos: number[], partes: number, vermelhoDe: number, pequeno: [string, string, number | null], legenda: string) {
  g.save();
  g.translate(x, y);
  const disco = (k: number, cor: string) => {
    g.fillStyle = cor;
    g.beginPath();
    g.arc(0, 0, r * k, 0, 7);
    g.fill();
  };
  disco(1.04, '#b9bec1');
  disco(0.985, '#0c0d0e');
  const arco = (raio: number, de: number, ate: number, larg: number, cor: string) => {
    g.strokeStyle = cor;
    g.lineWidth = larg;
    g.beginPath();
    g.arc(0, 0, raio * r, angulo(de), angulo(ate));
    g.stroke();
  };
  // anel âmbar por dentro dos números e a faixa vermelha
  arco(0.6, 0.0, 1, r * 0.1, '#3a2a17');
  arco(0.6, 0.18, 0.82, r * 0.085, '#a9743a');
  if (vermelhoDe < 1) arco(0.93, vermelhoDe, 1, r * 0.075, '#d6261c');
  const n = rotulos.length - 1;
  for (let i = 0; i <= n * partes; i++) {
    const a = angulo(i / (n * partes));
    const grande = i % partes === 0;
    g.strokeStyle = '#eceeea';
    g.lineWidth = grande ? 3.4 : 1.5;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    g.lineTo(Math.cos(a) * r * (grande ? 0.85 : 0.89), Math.sin(a) * r * (grande ? 0.85 : 0.89));
    g.stroke();
  }
  g.fillStyle = '#f2f4f0';
  g.font = `600 ${Math.round(r * (n > 9 ? 0.135 : 0.175))}px ${FONTE}`;
  rotulos.forEach((t, i) => {
    const a = angulo(i / n);
    g.fillText(String(t), Math.cos(a) * r * 0.735, Math.sin(a) * r * 0.735);
  });
  g.fillStyle = '#9aa09c';
  g.font = `500 11px ${FONTE}`;
  g.fillText(legenda, 0, -r * 0.33);
  // marcador pequeno embaixo
  g.translate(0, r * 0.6);
  g.fillStyle = '#121314';
  g.beginPath();
  g.arc(0, 0, r * 0.29, Math.PI, 0);
  g.fill();
  g.strokeStyle = '#a9743a';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, r * 0.25, Math.PI * 1.08, Math.PI * 1.92);
  g.stroke();
  if (pequeno[2] !== null) {
    const a = noPequeno(pequeno[2]);
    g.strokeStyle = '#f0582a';
    g.beginPath();
    g.moveTo(0, 0);
    g.lineTo(Math.cos(a) * r * 0.24, Math.sin(a) * r * 0.24);
    g.stroke();
  }
  g.fillStyle = '#eceeea';
  g.font = `600 11px ${FONTE}`;
  g.fillText(pequeno[0], -r * 0.25, 9);
  g.fillText(pequeno[1], r * 0.25, 9);
  g.restore();
}

export const atlasCarreto = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 2404');
    g.textAlign = 'center';
    g.textBaseline = 'middle';

    // instrumentos (768 x 256)
    g.save();
    g.translate(0, 128);
    g.fillStyle = '#17191a';
    g.fillRect(0, 0, 768, 256);
    relogio(g, RELOGIO.giros, RELOGIO.r, [0, 1, 2, 3, 4, 5, 6, 7, 8], 5, 0.8, ['50', '130', 0.5], 'x1000/min');
    relogio(g, RELOGIO.velocidade, RELOGIO.r, [0, 20, 40, 60, 80, 100, 120, 140, 160, 180, 200, 220], 4, 2, ['0', '1', null], 'km/h');
    for (const c of [RELOGIO.giros, RELOGIO.velocidade]) {
      g.fillStyle = '#8d9396';
      g.beginPath();
      g.arc(c[0], c[1], 17, 0, 7);
      g.fill();
      g.fillStyle = '#26292b';
      g.beginPath();
      g.arc(c[0], c[1], 13, 0, 7);
      g.fill();
    }
    // visor do meio: hora, temperatura e hodômetro
    g.fillStyle = '#3b3f42';
    g.fillRect(327, 48, 114, 164);
    g.fillStyle = '#05070a';
    g.fillRect(331, 52, 106, 156);
    g.fillStyle = '#e6ecee';
    g.font = `600 24px ${FONTE}`;
    desenharHora(g, 384, 74);
    g.font = `500 15px ${FONTE}`;
    g.fillText('Autonomia', 384, 110);
    g.font = `700 26px ${FONTE}`;
    g.fillText('412 km', 384, 138);
    g.font = `500 15px ${FONTE}`;
    g.fillText('27 °C', 384, 172);
    g.fillText('2 404 km', 384, 196);
    g.fillStyle = '#58606a';
    for (const y of [92, 156, 184]) g.fillRect(337, y, 94, 1.5);
    g.restore();

    // central: tela com ícones e teclas dos dois lados (256 x 136)
    g.save();
    g.translate(768, 128);
    g.fillStyle = '#0d0e0f';
    g.fillRect(0, 0, 256, 136);
    const ceu = g.createLinearGradient(0, 12, 0, 118);
    ceu.addColorStop(0, '#16283c');
    ceu.addColorStop(1, '#0a121c');
    g.fillStyle = ceu;
    g.fillRect(42, 12, 172, 106);
    const cores = ['#3fae5a', '#d9dde0', '#3f84c9', '#e0a02c', '#c74a63', '#7b5cc0', '#e27a35', '#4fa7a0'];
    cores.forEach((c, i) => {
      g.fillStyle = c;
      g.beginPath();
      g.roundRect(72 + (i % 4) * 34, 28 + Math.floor(i / 4) * 40, 24, 24, 6);
      g.fill();
      g.fillStyle = '#8b98a5';
      g.fillRect(74 + (i % 4) * 34, 56 + Math.floor(i / 4) * 40, 20, 3);
    });
    g.fillStyle = '#0f1a26';
    g.fillRect(42, 12, 22, 106);
    g.fillStyle = '#dfe5ea';
    g.font = `600 8px ${FONTE}`;
    desenharHora(g, 53, 104);
    g.font = `600 8px ${FONTE}`;
    ['MÍDIA', 'RÁDIO', 'FONE', 'VOZ'].forEach((t, i) => {
      g.fillStyle = '#1b1d1f';
      g.fillRect(6, 12 + i * 23, 31, 20);
      g.fillRect(219, 12 + i * 23, 31, 20);
      g.fillStyle = '#c7ccce';
      g.fillText(t, 21, 22 + i * 23);
      g.fillText(['CARRO', 'MAPA', 'SOM', 'MENU'][i]!, 234, 22 + i * 23);
    });
    g.restore();

    // ar: fundo dos três botões, que são malha (256 x 84)
    g.save();
    g.translate(768, 264);
    g.fillStyle = '#121415';
    g.fillRect(0, 0, 256, 84);
    [46, 128, 210].forEach((x, k) => {
      for (let i = 0; i < 18; i++) {
        const a = Math.PI * (0.75 + (1.5 * i) / 18);
        const q = i / 17;
        g.strokeStyle = k === 0 ? `rgb(${60 + 170 * q},${90 - 40 * q},${190 - 150 * q})` : i % 3 ? '#5f6568' : '#e2e6e7';
        g.lineWidth = 4;
        g.beginPath();
        g.arc(x, 38, 33, a, a + Math.PI * 0.05);
        g.stroke();
      }
    });
    g.font = `600 10px ${FONTE}`;
    g.fillStyle = '#d5d9da';
    g.fillText('A/C', 158, 76);
    g.fillText('REC', 98, 76);
    g.restore();

    // manopla do câmbio (64 x 64)
    g.save();
    g.translate(768, 352);
    g.fillStyle = '#0a0b0c';
    g.fillRect(0, 0, 64, 64);
    g.strokeStyle = '#e8ecee';
    g.lineWidth = 2;
    g.beginPath();
    for (const x of [18, 28, 38, 48]) {
      g.moveTo(x, x === 18 ? 22 : 22);
      g.lineTo(x, x === 18 || x === 48 ? 32 : 42);
    }
    g.moveTo(18, 32);
    g.lineTo(48, 32);
    g.stroke();
    g.fillStyle = '#e8ecee';
    g.font = `700 10px ${FONTE}`;
    [['R', 18, 14], ['1', 28, 14], ['3', 38, 14], ['5', 48, 14], ['2', 28, 51], ['4', 38, 51]].forEach(([t, x, y]) => g.fillText(String(t), Number(x), Number(y)));
    g.restore();

    // chave dos faróis (64 x 64)
    g.save();
    g.translate(840, 352);
    g.fillStyle = '#141617';
    g.fillRect(0, 0, 64, 64);
    g.fillStyle = '#c9ced0';
    for (const a of [-2.5, -2.0, -1.57, -1.1, -0.6]) {
      g.beginPath();
      g.arc(32 + 26 * Math.cos(a), 32 + 26 * Math.sin(a), 2.4, 0, 7);
      g.fill();
    }
    g.restore();

    // teclas embaixo das saídas de ar (512 x 36)
    g.save();
    g.translate(0, 392);
    g.fillStyle = '#1a1c1d';
    g.fillRect(0, 0, 512, 36);
    g.fillStyle = '#08090a';
    for (let i = 1; i < 6; i++) g.fillRect(i * 85.3 - 1, 0, 2, 36);
    g.strokeStyle = '#cfd4d5';
    g.lineWidth = 2.4;
    for (const i of [0, 1, 2, 4, 5]) {
      const x = 42.6 + i * 85.3;
      g.beginPath();
      g.arc(x - 6, 18, 6, Math.PI * 0.5, Math.PI * 1.5);
      for (const y of [12, 18, 24]) {
        g.moveTo(x + 2, y);
        g.lineTo(x + 12, y);
      }
      g.stroke();
    }
    g.strokeStyle = '#e0392c';
    g.beginPath();
    g.moveTo(298, 8);
    g.lineTo(310, 28);
    g.lineTo(286, 28);
    g.closePath();
    g.stroke();
    g.restore();
  });
