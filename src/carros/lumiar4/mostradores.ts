/** Placa, rádio e ar (atlas parado) e o painel digital do centro, redesenhado só quando a leitura muda. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, desenharPlaca } from '../comum/materiais';
import { desenharHora } from '../comum/relogio-do-painel';

/** Janelas do atlas de 1024 x 512, em UV. A placa fica no mesmo lugar em todos os carros. */
export const JANELAS = {
  radio: [0, 0.5, 0.5, 0.75],
  clima: [0, 0.3125, 0.5, 0.5],
  relogio: [0.5, 0.625, 0.75, 0.75],
  cambio: [0.5, 0.25, 0.625, 0.5],
} as const;

export const atlasLumiar = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 4C19');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const bola = (x: number, y: number, r: number, cor: string) => {
      g.fillStyle = cor;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    // rádio com fenda de disco e seis teclas (512 x 128)
    g.save();
    g.translate(0, 128);
    g.fillStyle = '#141517';
    g.fillRect(0, 0, 512, 128);
    g.fillStyle = '#020202';
    g.fillRect(96, 16, 320, 10);
    g.strokeStyle = '#35383b';
    g.lineWidth = 2;
    g.strokeRect(6, 6, 500, 116);
    g.font = '600 15px "Helvetica Neue", Arial, sans-serif';
    ['FM', 'AM', 'CD', 'AUX', 'MENU', 'ESC'].forEach((t, i) => {
      g.fillStyle = '#9fa5a8';
      g.fillText(t, 146 + i * 44, 52);
      bola(146 + i * 44, 80, 12, '#c3c8ca');
      g.fillStyle = '#26282a';
      g.fillText(String(i + 1), 146 + i * 44, 81);
    });
    for (const x of [58, 454]) {
      bola(x, 66, 32, '#303336');
      bola(x, 66, 24, '#1b1d1f');
    }
    g.restore();
    // ar: fundo dos três botões giratórios, que são malha (512 x 96)
    g.save();
    g.translate(0, 256);
    g.fillStyle = '#141517';
    g.fillRect(0, 0, 512, 96);
    const giro = (x: number, cor: (k: number) => string) => {
      g.lineWidth = 5;
      for (let i = 0; i < 24; i++) {
        const a = Math.PI * (0.75 + (1.5 * i) / 24);
        g.strokeStyle = cor(i / 23);
        g.beginPath();
        g.arc(x, 48, 41, a, a + Math.PI * 0.05);
        g.stroke();
      }
    };
    giro(86, (k) => `rgb(${90 + 120 * k},${95 + 120 * k},${100 + 115 * k})`);
    giro(426, (k) => `rgb(${40 + 170 * k},${60 - 20 * k},${180 - 150 * k})`);
    g.font = '600 15px "Helvetica Neue", Arial, sans-serif';
    ['A/C', 'REC', 'DES'].forEach((t, i) => {
      g.fillStyle = '#2a2d2f';
      g.fillRect(176 + i * 56, 30, 48, 36);
      g.fillStyle = '#b9bfc1';
      g.fillText(t, 200 + i * 56, 49);
    });
    g.restore();
    // tela âmbar de hora e temperatura (256 x 64)
    g.save();
    g.translate(512, 128);
    g.fillStyle = '#a56a10';
    g.fillRect(0, 0, 256, 64);
    g.fillStyle = '#d8931f';
    g.fillRect(5, 5, 246, 54);
    g.fillStyle = '#2a1802';
    g.font = '700 34px Menlo, monospace';
    desenharHora(g, 76, 34);
    g.font = '600 24px Menlo, monospace';
    g.fillText('27 C', 196, 34);
    g.restore();
    // desenho das marchas no topo da manopla (128 x 128)
    g.save();
    g.translate(512, 256);
    g.fillStyle = '#17191b';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = g.fillStyle = '#dfe3e4';
    g.lineWidth = 4;
    g.beginPath();
    for (const x of [30, 62, 94]) {
      g.moveTo(x, 42);
      g.lineTo(x, x === 94 ? 64 : 86);
    }
    g.moveTo(30, 64);
    g.lineTo(94, 64);
    g.stroke();
    g.font = '700 22px "Helvetica Neue", Arial, sans-serif';
    g.textAlign = 'center';
    ([['1', 30, 26], ['3', 62, 26], ['5', 94, 26], ['2', 30, 104], ['4', 62, 104], ['R', 94, 104]] as const).forEach(([t, x, y]) => g.fillText(t, x, y));
    g.restore();
  });

const L = 512;
const A = 208;
/** Linha que separa a tela do centro da do conta-giros. */
const CORTE = 112;

/** Algarismo de sete segmentos dentro de uma caixa. */
const SEGMENTOS = ['abcdef', 'bc', 'abged', 'abgcd', 'fgbc', 'afgcd', 'afgedc', 'abc', 'abcdefg', 'abcdfg'];
function algarismo(g: CanvasRenderingContext2D, d: number, x: number, y: number, l: number, a: number, e: number) {
  const barra = (x0: number, y0: number, x1: number, y1: number) => {
    const deita = y0 === y1;
    const h = e / 2;
    const f = 1.2;
    g.beginPath();
    if (deita) [[x0 + f, y0], [x0 + h + f, y0 - h], [x1 - h - f, y0 - h], [x1 - f, y0], [x1 - h - f, y0 + h], [x0 + h + f, y0 + h]].forEach(([p, q]) => g.lineTo(p!, q!));
    else [[x0, y0 + f], [x0 + h, y0 + h + f], [x0 + h, y1 - h - f], [x0, y1 - f], [x0 - h, y1 - h - f], [x0 - h, y0 + h + f]].forEach(([p, q]) => g.lineTo(p!, q!));
    g.fill();
  };
  const [x0, x1, y0, ym, y1] = [x + e / 2, x + l - e / 2, y + e / 2, y + a / 2, y + a - e / 2];
  const s = SEGMENTOS[d]!;
  if (s.includes('a')) barra(x0, y0, x1, y0);
  if (s.includes('g')) barra(x0, ym, x1, ym);
  if (s.includes('d')) barra(x0, y1, x1, y1);
  if (s.includes('f')) barra(x0, y0, x0, ym);
  if (s.includes('b')) barra(x1, y0, x1, ym);
  if (s.includes('e')) barra(x0, ym, x0, y1);
  if (s.includes('c')) barra(x1, ym, x1, y1);
}

function telaCentral(g: CanvasRenderingContext2D, velocidade: number, marcha: string, tanque: number) {
  g.fillStyle = '#b4c2b4';
  g.fillRect(0, 0, L, CORTE);
  const tinta = '#0d1a17';
  g.fillStyle = tinta;
  const t = String(velocidade);
  g.save();
  g.transform(1, 0, -0.08, 1, 6, 0);
  [...t].forEach((c, i) => algarismo(g, Number(c), 312 - (t.length - i) * 56, 14, 48, 84, 12));
  g.restore();
  g.textBaseline = 'middle';
  g.textAlign = 'left';
  g.font = '700 21px "Helvetica Neue", Arial, sans-serif';
  g.fillText('km/h', 322, 88);
  // marcha à esquerda
  g.textAlign = 'center';
  g.font = '800 58px "Helvetica Neue", Arial, sans-serif';
  g.fillText(marcha.slice(0, 2), 62, 50);
  g.font = '600 15px "Helvetica Neue", Arial, sans-serif';
  g.fillText('0 2011 km', 64, 94);
  g.fillRect(118, 14, 2, 84);
  g.fillRect(392, 14, 2, 84);
  // combustível e temperatura em barrinhas
  g.textAlign = 'left';
  g.fillText('COMB', 404, 24);
  g.fillText('TEMP', 404, 72);
  for (let i = 0; i < 8; i++) {
    g.globalAlpha = i < tanque ? 1 : 0.16;
    g.fillRect(404 + i * 12, 34, 9, 14);
    g.globalAlpha = i < 4 ? 1 : 0.16;
    g.fillRect(404 + i * 12, 82, 9, 14);
  }
  g.globalAlpha = 1;
}

const BARRAS = 35;
function telaGiros(g: CanvasRenderingContext2D, cheias: number) {
  g.fillStyle = '#c98420';
  g.fillRect(0, CORTE, L, A - CORTE);
  for (let i = 0; i < BARRAS; i++) {
    const k = i / (BARRAS - 1);
    g.fillStyle = k > 0.88 ? '#7c1206' : '#231402';
    g.globalAlpha = i < cheias ? 1 : 0.16;
    const h = 24 + 22 * k;
    g.fillRect(22 + i * 13.5, CORTE + 58 - h, 10, h);
  }
  g.globalAlpha = 1;
  g.fillStyle = '#231402';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '700 24px "Helvetica Neue", Arial, sans-serif';
  for (let i = 0; i <= 7; i++) g.fillText(String(i), 27 + i * 65.5, CORTE + 78);
}

/** Tela de `l` x `a` metros no plano XY local da matriz, com a frente em +Z. */
export interface Tela {
  onde: Matrix4;
  l: number;
  a: number;
}

export function criarPainelDigital(central: Tela, giros: Tela): PainelVivo {
  const g = new BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  const v = 1 - CORTE / A;
  for (const [t, v0, v1] of [[central, v, 1], [giros, 0, v]] as const)
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(...new Vector3((x * t.l) / 2, (y * t.a) / 2, 0).applyMatrix4(t.onde).toArray());
      uv.push((x + 1) / 2, y < 0 ? v0 : v1);
    }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  const material = new MeshBasicMaterial({ name: 'painelDigital', color: '#d8d8d8' });
  const malha = new Mesh(g, material);
  if (typeof document === 'undefined') return { malha, definir: () => undefined };
  const tela = document.createElement('canvas');
  tela.width = L;
  tela.height = A;
  const c = tela.getContext('2d')!;
  const mapa = new CanvasTexture(tela);
  mapa.colorSpace = SRGBColorSpace;
  mapa.anisotropy = 8;
  material.map = mapa;
  let antes = '';
  return {
    malha,
    definir({ velocidade, rpm, marcha, combustivel = 0.75 }: LeituraPainel) {
      const kmh = Math.round(limitar(Math.abs(velocidade), 0, 299));
      const cheias = Math.round(limitar(rpm / 7000) * BARRAS);
      const tanque = Math.ceil(limitar(combustivel) * 8);
      const agora = `${kmh}|${cheias}|${marcha}|${tanque}`;
      if (agora === antes) return;
      antes = agora;
      telaCentral(c, kmh, marcha, tanque);
      telaGiros(c, cheias);
      mapa.needsUpdate = true;
    },
  };
}
