/** Placa, tela central, teclas e ar (atlas parado) e o quadro digital vivo, redesenhado só quando a leitura muda. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, desenharPlaca } from '../comum/materiais';

/** Janelas do atlas de 1024 x 512, em UV. A placa fica no mesmo lugar em todos os carros. */
export const JANELAS = {
  tela: [0, 0.25, 0.390625, 0.75],
  teclas: [0.5, 0.90625, 0.8125, 1],
  clima: [0.5, 0.71875, 0.8046875, 0.90625],
  portas: [0.5, 0.625, 0.6875, 0.71875],
  cambio: [0.8125, 0.75, 0.9375, 1],
  partida: [0.9375, 0.75, 1, 0.875],
  ambar: [0.9453, 0.8828, 0.9922, 0.9922],
} as const;

const FONTE = '"Helvetica Neue", Arial, sans-serif';

export const atlasCerrado = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 2027');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const em = (x: number, y: number, l: number, a: number, cor: string, fazer: () => void) => {
      g.save();
      g.translate(x, y);
      g.beginPath();
      g.rect(0, 0, l, a);
      g.clip();
      g.fillStyle = cor;
      g.fillRect(0, 0, l, a);
      fazer();
      g.restore();
    };
    const texto = (t: string, x: number, y: number, px: number, cor = '#dfe6ea', peso = 500) => {
      g.fillStyle = cor;
      g.font = `${peso} ${px}px ${FONTE}`;
      g.fillText(t, x, y);
    };
    const bola = (x: number, y: number, r: number, cor: string) => {
      g.fillStyle = cor;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    // tela central: rádio à esquerda, mapa à direita (400 x 256)
    em(0, 128, 400, 256, '#07090c', () => {
      texto('14:20', 200, 18, 19, '#eef3f6', 600);
      texto('24 °C', 362, 18, 15, '#aeb8bf');
      g.fillStyle = '#10161c';
      g.fillRect(8, 36, 186, 172);
      g.fillRect(202, 36, 190, 172);
      texto('RÁDIO', 101, 56, 13, '#5fb4e6', 600);
      texto('98,5', 96, 104, 46, '#f1f5f7', 600);
      texto('FM', 162, 114, 15, '#aeb8bf');
      g.fillStyle = '#26323b';
      g.fillRect(24, 146, 154, 4);
      g.fillStyle = '#5fb4e6';
      g.fillRect(24, 146, 82, 4);
      for (const [i, t] of ['I<', 'II', '>I'].entries()) texto(t, 52 + i * 49, 180, 18, '#dfe6ea', 700);
      // mapa: quadras, avenida e a seta do carro
      g.save();
      g.beginPath();
      g.rect(202, 36, 190, 172);
      g.clip();
      g.fillStyle = '#17212a';
      g.fillRect(202, 36, 190, 172);
      g.strokeStyle = '#33434f';
      g.lineWidth = 5;
      for (let i = -3; i < 9; i++) {
        g.beginPath();
        g.moveTo(190 + i * 36, 30);
        g.lineTo(230 + i * 36, 215);
        g.moveTo(195, 40 + i * 34);
        g.lineTo(400, 8 + i * 34);
        g.stroke();
      }
      g.strokeStyle = '#4aa3dc';
      g.lineWidth = 8;
      g.beginPath();
      g.moveTo(262, 210);
      g.lineTo(290, 120);
      g.lineTo(360, 34);
      g.stroke();
      g.fillStyle = '#ffffff';
      g.beginPath();
      g.moveTo(288, 104);
      g.lineTo(300, 134);
      g.lineTo(288, 126);
      g.lineTo(276, 134);
      g.fill();
      g.restore();
      for (const [i, t] of ['Início', 'Áudio', 'Mapa', 'Fone', 'Ajustes'].entries()) texto(t, 44 + i * 78, 233, 13, i ? '#93a0a8' : '#5fb4e6', 600);
    });
    // fileira de teclas com o pisca-alerta no meio (320 x 48)
    em(512, 0, 320, 48, '#17191b', () => {
      g.strokeStyle = '#2d3134';
      g.lineWidth = 2;
      for (let i = 0; i < 6; i++) g.strokeRect(4 + i * 52, 4, 48, 40);
      for (const [i, t] of ['A', 'I<', 'II', '>I', '*'].entries()) texto(t, 28 + (i < 3 ? i : i + 1) * 52, 25, 16, '#c9d0d3', 600);
      g.strokeStyle = '#e8321f';
      g.lineWidth = 4;
      g.beginPath();
      g.moveTo(184, 11);
      g.lineTo(201, 38);
      g.lineTo(167, 38);
      g.closePath();
      g.stroke();
    });
    // comandos do ar (312 x 96)
    em(512, 48, 312, 96, '#0d0e10', () => {
      for (const [i, t] of ['DES', 'A/C', 'MAX', 'REC'].entries()) {
        texto(t, 42 + i * 76, 28, 17, '#cfd6d9', 600);
        g.fillStyle = i === 1 ? '#5fb4e6' : '#30363a';
        g.fillRect(30 + i * 76, 44, 24, 4);
      }
      texto('AUTO', 80, 72, 17, '#cfd6d9', 600);
      texto('22 °C', 232, 72, 20, '#eef3f6', 600);
    });
    // tomadas embaixo do ar (192 x 48)
    em(512, 144, 192, 48, '#0b0c0d', () => {
      g.strokeStyle = '#3f8fc4';
      g.lineWidth = 2.5;
      g.strokeRect(34, 10, 20, 8);
      g.strokeRect(32, 28, 24, 11);
      bola(136, 24, 17, '#1c1f21');
      bola(136, 24, 12, '#050505');
      texto('12V', 172, 24, 10, '#aab2b6', 600);
    });
    // seletor redondo das marchas (128 x 128)
    em(832, 0, 128, 128, '#0c0d0e', () => {
      bola(64, 64, 64, '#2f8fd8');
      bola(64, 64, 58, '#0b0c0d');
      bola(64, 64, 40, '#191b1d');
      for (const [i, t] of ['P', 'R', 'N', 'D'].entries()) {
        const a = -Math.PI / 2 + (i - 1.5) * 0.62;
        texto(t, 64 + Math.cos(a) * 49, 64 + Math.sin(a) * 49, 17, i ? '#d9dfe2' : '#ffffff', 700);
      }
      texto('M', 64, 112, 13, '#9ba4a9', 700);
    });
    // botão de partida (64 x 64)
    em(960, 64, 64, 64, '#0c0d0e', () => {
      bola(32, 32, 29, '#8f979b');
      bola(32, 32, 25, '#101214');
      texto('LIGA', 32, 25, 13, '#6cbcf0', 700);
      texto('MOTOR', 32, 39, 11, '#6cbcf0', 700);
    });
    em(960, 0, 64, 64, '#d96b12', () => {
      g.fillStyle = '#ef8a2c';
      for (let i = 0; i < 6; i++) g.fillRect(0, i * 11, 64, 5);
    });
  });

const L = 640;
const A = 256;
const AZUL = '#3aa0ff';

/** Mostrador em arco azul: escala por fora, números por dentro e um traço no lugar do ponteiro. */
function arcoVivo(g: CanvasRenderingContext2D, x: number, y: number, r: number, k: number, numeros: string[], rotulo: string, vermelho = 2) {
  const [a0, a1] = [Math.PI * 0.8, Math.PI * 2.2];
  const ang = (q: number) => a0 + (a1 - a0) * q;
  const arco = (raio: number, de: number, ate: number, cor: string, l: number) => {
    g.strokeStyle = cor;
    g.lineWidth = l;
    g.beginPath();
    g.arc(x, y, raio, ang(de), ang(ate));
    g.stroke();
  };
  arco(r, 0, 1, '#12304e', 12);
  if (k > 0.002) {
    arco(r, 0, k, '#174f8a', 20);
    arco(r, 0, k, AZUL, 11);
  }
  if (vermelho < 1) arco(r + 9, vermelho, 1, '#e23a25', 4);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const n = numeros.length - 1;
  for (let i = 0; i <= n * 2; i++) {
    const a = ang(i / (n * 2));
    g.strokeStyle = '#dbe7f2';
    g.lineWidth = i % 2 ? 1.5 : 3;
    g.beginPath();
    g.moveTo(x + Math.cos(a) * (r - 9), y + Math.sin(a) * (r - 9));
    g.lineTo(x + Math.cos(a) * (r - (i % 2 ? 15 : 19)), y + Math.sin(a) * (r - (i % 2 ? 15 : 19)));
    g.stroke();
  }
  g.fillStyle = '#eef4fa';
  g.font = `600 18px ${FONTE}`;
  numeros.forEach((t, i) => g.fillText(t, x + Math.cos(ang(i / n)) * (r - 34), y + Math.sin(ang(i / n)) * (r - 34)));
  const a = ang(k);
  g.strokeStyle = '#ffffff';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x + Math.cos(a) * (r - 24), y + Math.sin(a) * (r - 24));
  g.lineTo(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8));
  g.stroke();
  g.fillStyle = '#8fa6ba';
  g.font = `500 14px ${FONTE}`;
  g.fillText(rotulo, x, y + r * 0.62);
}

function desenhar(g: CanvasRenderingContext2D, kmh: number, giros: number, marcha: string, tanque: number) {
  g.fillStyle = '#04070b';
  g.fillRect(0, 0, L, A);
  arcoVivo(g, 122, 132, 100, giros, ['0', '1', '2', '3', '4', '5', '6', '7'], 'rpm x1000', 0.89);
  arcoVivo(g, 518, 132, 100, limitar(kmh / 240), ['0', '40', '80', '120', '160', '200', '240'], 'km/h');
  // miolo: velocidade grande, marcha, combustível e temperatura
  g.fillStyle = '#ffffff';
  g.font = `700 74px ${FONTE}`;
  g.fillText(String(kmh), 320, 106);
  g.font = `500 17px ${FONTE}`;
  g.fillStyle = '#8fa6ba';
  g.fillText('km/h', 320, 152);
  g.fillText('000 091 km', 320, 34);
  g.fillStyle = AZUL;
  g.font = `700 30px ${FONTE}`;
  g.fillText(marcha.slice(0, 2), 320, 188);
  for (const [x, n, t] of [[250, tanque, 'COMB'], [340, 4, 'TEMP']] as const) {
    g.fillStyle = '#8fa6ba';
    g.font = `600 11px ${FONTE}`;
    g.fillText(t, x + 25, 217);
    for (let i = 0; i < 8; i++) {
      g.fillStyle = i < n ? '#dbe7f2' : '#22303d';
      g.fillRect(x + i * 6.6, 226, 5, 9);
    }
  }
}

/** Tela de `l` x `a` metros no plano XY local da matriz, com a frente em +Z. */
export function criarQuadroDigital(onde: Matrix4, l: number, a: number): PainelVivo {
  const g = new BufferGeometry();
  const pos = ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).flatMap(([x, y]) => new Vector3((x * l) / 2, (y * a) / 2, 0).applyMatrix4(onde).toArray());
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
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
      const giros = Math.round(limitar(rpm / 7000) * 70) / 70;
      const tanque = Math.ceil(limitar(combustivel) * 8);
      const agora = `${kmh}|${giros}|${marcha}|${tanque}`;
      if (agora === antes) return;
      antes = agora;
      desenhar(c, kmh, giros, marcha, tanque);
      mapa.needsUpdate = true;
    },
  };
}
