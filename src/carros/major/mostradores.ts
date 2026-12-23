/** Atlas próprio: placa, telas das grades, telas da cabine e as cores de couro. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { Matrix4 } from 'three';
import { limitar } from '../comum/malha';
import { criarAtlas, desenharPlaca } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import type { LeituraPainel } from '../tipos';

/** Retângulo da tela 2D, em pixels, para UV [u0, v0, u1, v1]. */
const janela = (x: number, y: number, l: number, a: number) => [x / 1024, 1 - (y + a) / 512, (x + l) / 1024, 1 - y / 512] as const;
const PX = {
  placa: [0, 0, 512, 128],
  colmeia: [0, 128, 512, 192],
  tijolo: [0, 320, 512, 192],
  tela: [512, 0, 320, 200],
  clima: [512, 200, 320, 100],
  botoes: [512, 300, 320, 48],
  matelasse: [512, 352, 160, 160],
  cambio: [672, 352, 160, 160],
} as const;
export const JANELAS = Object.fromEntries(Object.entries(PX).map(([k, [x, y, l, a]]) => [k, janela(x, y, l, a)])) as Record<keyof typeof PX, readonly [number, number, number, number]>;

/** Cores que a paleta comum não tem: colunas de 32 pixels no canto direito, escurecendo para baixo. */
const CORES = ['#604736', '#4b3526', '#735644', '#b87f55', '#d8c7b0', '#191a1c'] as const;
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

const texto = (g: CanvasRenderingContext2D, t: string, x: number, y: number, px: number, cor: string, peso = 600) => {
  g.fillStyle = cor;
  g.font = `${peso} ${px}px ${FONTE}`;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t, x, y);
};
const caixa = (g: CanvasRenderingContext2D, x: number, y: number, l: number, a: number, r: number, cor: string) => {
  g.fillStyle = cor;
  g.beginPath();
  g.roundRect(x, y, l, a, r);
  g.fill();
};

/** Tela do centro: mapa de ruas inventado, música e barra de atalhos. */
function tela(g: CanvasRenderingContext2D) {
  const [x0, y0, l, a] = PX.tela;
  g.save();
  g.beginPath();
  g.rect(x0, y0, l, a);
  g.clip();
  g.translate(x0, y0);
  g.fillStyle = '#070a0e';
  g.fillRect(0, 0, l, a);
  texto(g, '12:32', 160, 11, 12, '#dfe6ea');
  texto(g, '20°', 22, 11, 11, '#8fa0aa');
  texto(g, '20°', 298, 11, 11, '#8fa0aa');
  // mapa
  g.save();
  g.beginPath();
  g.roundRect(8, 24, 190, 140, 8);
  g.clip();
  g.fillStyle = '#12202a';
  g.fillRect(8, 24, 190, 140);
  g.fillStyle = '#16352d';
  g.fillRect(118, 30, 62, 44);
  g.strokeStyle = '#2f4654';
  g.lineWidth = 7;
  for (const [ax, ay, bx, by] of [[0, 60, 210, 92], [0, 128, 210, 150], [48, 20, 30, 170], [150, 20, 128, 170]] as const) {
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  }
  g.strokeStyle = '#2fb4d8';
  g.lineWidth = 5;
  g.lineJoin = 'round';
  g.beginPath();
  for (const [x, y] of [[36, 164], [40, 131], [134, 141], [143, 82], [200, 91]] as const) g.lineTo(x, y);
  g.stroke();
  g.fillStyle = '#f2f6f8';
  g.beginPath();
  for (const [x, y] of [[88, 126], [98, 146], [88, 141], [78, 146]] as const) g.lineTo(x, y);
  g.fill();
  g.restore();
  // música e telefone
  caixa(g, 206, 24, 106, 66, 8, '#17212a');
  const d = g.createLinearGradient(214, 32, 246, 64);
  d.addColorStop(0, '#d5743c');
  d.addColorStop(1, '#5c2c6b');
  g.fillStyle = d;
  g.fillRect(214, 32, 30, 30);
  caixa(g, 252, 36, 50, 5, 2, '#dfe6ea');
  caixa(g, 252, 48, 34, 4, 2, '#7f8d96');
  caixa(g, 214, 74, 90, 4, 2, '#33424c');
  caixa(g, 214, 74, 40, 4, 2, '#2fb4d8');
  caixa(g, 206, 98, 106, 66, 8, '#17212a');
  texto(g, '102.9', 259, 122, 20, '#dfe6ea', 500);
  texto(g, 'FM', 259, 145, 11, '#7f8d96');
  // atalhos
  for (let i = 0; i < 6; i++) {
    caixa(g, 34 + i * 45, 174, 18, 14, 4, i === 1 ? '#2fb4d8' : '#5b6972');
    caixa(g, 32 + i * 45, 192, 22, 2, 1, '#3a464e');
  }
  g.restore();
}

/** Comandos do ar, teclas sob a tela e a base da alavanca. */
function comandos(g: CanvasRenderingContext2D) {
  const [cx, cy, cl, ca] = PX.clima;
  g.fillStyle = '#0b0c0d';
  g.fillRect(cx, cy, cl, ca);
  const nomes = ['▲', 'MAX', 'AUTO', 'A/C', 'REC', '▲', '▼', 'DESEMB', 'VENT', 'OFF', 'MODO', '▼'];
  nomes.forEach((t, i) => {
    const [x, y] = [cx + 60 + (i % 6) * 34, cy + 12 + Math.floor(i / 6) * 40];
    caixa(g, x, y, 31, 34, 3, '#1d1f22');
    texto(g, t, x + 15.5, y + 18, t.length > 4 ? 7 : 10, t === '▲' ? '#e0472c' : t === '▼' ? '#3f9fe0' : '#d5d9db');
    if (t === 'AUTO' || t === 'A/C') caixa(g, x + 9, y + 5, 13, 2.5, 1, '#f0582a');
  });
  const [bx, by, bl, ba] = PX.botoes;
  g.fillStyle = '#0a0b0c';
  g.fillRect(bx, by, bl, ba);
  for (let i = 0; i < 7; i++) {
    const x = bx + 8 + i * 44;
    caixa(g, x, by + 8, 40, 32, 3, '#1b1d1f');
    if (i === 3) {
      g.strokeStyle = '#e8402a';
      g.lineWidth = 3;
      g.beginPath();
      for (const [px, py] of [[x + 20, by + 13], [x + 31, by + 33], [x + 9, by + 33]] as const) g.lineTo(px, py);
      g.closePath();
      g.stroke();
    } else {
      caixa(g, x + 11, by + 18, 18, 3, 1, '#c9ced1');
      caixa(g, x + 14, by + 26, 12, 3, 1, i % 2 ? '#d98a2b' : '#7f868a');
    }
  }
  const [mx, my, ml, ma] = PX.cambio;
  g.fillStyle = '#0b0c0d';
  g.fillRect(mx, my, ml, ma);
  ['P', 'R', 'N', 'D'].forEach((t, i) => texto(g, t, mx + 18, my + 22 + i * 19, 15, i ? '#c9ced1' : '#f0402a', 700));
  caixa(g, mx + 112, my + 14, 42, 26, 3, '#1f2124');
  texto(g, '(P)', mx + 133, my + 28, 14, '#e6e9ea');
  caixa(g, mx + 112, my + 48, 42, 26, 3, '#1f2124');
  caixa(g, mx + 122, my + 59, 22, 4, 2, '#c9ced1');
  ['HOLD', '4x4', 'ECO', 'NEVE'].forEach((t, i) => {
    caixa(g, mx + 6 + i * 38, my + 122, 35, 28, 3, '#1f2124');
    texto(g, t, mx + 23.5 + i * 38, my + 137, 10, '#d5d9db');
  });
}

/** Couro acolchoado em losangos com pesponto claro. */
function matelasse(g: CanvasRenderingContext2D) {
  const [x0, y0, l, a] = PX.matelasse;
  g.save();
  g.beginPath();
  g.rect(x0, y0, l, a);
  g.clip();
  g.fillStyle = '#6a4f3d';
  g.fillRect(x0, y0, l, a);
  const [px, py] = [20, 26];
  for (let j = -1; j <= a / py + 1; j++)
    for (let i = -1; i <= (l / px) * 2 + 1; i++) {
      const [cx, cy] = [x0 + (i * px) / 2, y0 + (j + (i % 2 ? 0.5 : 0)) * py];
      const d = g.createRadialGradient(cx - 2, cy - 4, 1, cx, cy, 13);
      d.addColorStop(0, '#83644e');
      d.addColorStop(0.55, '#6a4f3d');
      d.addColorStop(1, '#3b2a1f');
      g.fillStyle = d;
      g.beginPath();
      for (const [dx, dy] of [[0, -py / 2], [px / 2, 0], [0, py / 2], [-px / 2, 0]] as const) g.lineTo(cx + dx, cy + dy);
      g.fill();
    }
  g.strokeStyle = '#b08a66';
  g.lineWidth = 1.1;
  g.setLineDash([3, 1.6]);
  for (let i = -12; i < 22; i++)
    for (const s of [1, -1]) {
      g.beginPath();
      const de = s > 0 ? 0 : 7 * py;
      g.moveTo(x0 + (i + 0.5) * px, y0 + de);
      g.lineTo(x0 + (i + 10.5) * px, y0 + de + s * 10 * py);
      g.stroke();
    }
  g.restore();
}

export const atlasMajor = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 7S07');
    colmeia(g);
    tijolo(g);
    tela(g);
    comandos(g);
    matelasse(g);
    CORES.forEach((c, i) => {
      const x = (PRIMEIRA + i) * 32;
      const d = g.createLinearGradient(0, 0, 0, 512);
      d.addColorStop(0, c);
      d.addColorStop(1, '#000000');
      g.fillStyle = d;
      g.fillRect(x, 0, 32, 512);
    });
  });

// ------------------------------------------------------------ quadro digital

const [LQ, AQ] = [768, 288];
const GIRO_MAX = 6000;
const VEL_MAX = 220;

/** Mostrador em arco: trilho escuro, trecho cheio em azul-petróleo e ponteiro curto alaranjado. */
function arcoVivo(g: CanvasRenderingContext2D, x: number, k: number, marcas: string[], vermelho: number) {
  const [y, r] = [142, 86];
  const ang = (q: number) => Math.PI * (0.8 + 1.4 * q);
  g.lineCap = 'butt';
  const trecho = (de: number, ate: number, raio: number, esp: number, cor: string) => {
    g.strokeStyle = cor;
    g.lineWidth = esp;
    g.beginPath();
    g.arc(x, y, raio, ang(de), ang(ate));
    g.stroke();
  };
  trecho(0, 1, r - 13, 24, '#0e1a22');
  if (k > 0.002) trecho(0, k, r - 13, 24, '#1c6f8a');
  trecho(0, 1, r, 3, '#c6d2d8');
  if (vermelho < 1) trecho(vermelho, 1, r, 5, '#e23a28');
  marcas.forEach((t, i) => {
    const q = i / (marcas.length - 1);
    const a = ang(q);
    texto(g, t, x + Math.cos(a) * (r - 14), y + Math.sin(a) * (r - 14), 15, q >= vermelho ? '#ff6a55' : '#dfe8ec', 600);
  });
  const a = ang(k);
  g.strokeStyle = '#ffb03a';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x + Math.cos(a) * (r - 34), y + Math.sin(a) * (r - 34));
  g.lineTo(x + Math.cos(a) * (r + 3), y + Math.sin(a) * (r + 3));
  g.stroke();
}

function desenharQuadro(g: CanvasRenderingContext2D, kmh: number, giros: number, marcha: string, tanque: number) {
  g.fillStyle = '#04060a';
  g.fillRect(0, 0, LQ, AQ);
  arcoVivo(g, 132, giros / GIRO_MAX, ['0', '1', '2', '3', '4', '5', '6'], 0.78);
  texto(g, 'rpm x1000', 132, 176, 13, '#8c9aa2');
  arcoVivo(g, 636, limitar(kmh / VEL_MAX), ['0', '', '40', '', '80', '', '120', '', '160', '', '200', ''], 2);
  texto(g, String(kmh), 636, 140, 46, '#ffffff', 600);
  texto(g, 'km/h', 636, 178, 15, '#8c9aa2');
  // carro visto de trás na faixa, com a marcha em cima
  texto(g, '12:32', 300, 28, 20, '#dfe8ec');
  texto(g, '22°C', 468, 28, 20, '#dfe8ec');
  texto(g, marcha.slice(0, 2), 384, 72, 58, '#ffffff', 700);
  g.fillStyle = '#17323d';
  g.beginPath();
  for (const [x, y] of [[352, 118], [416, 118], [494, 232], [274, 232]] as const) g.lineTo(x, y);
  g.fill();
  g.strokeStyle = '#9fb4be';
  g.lineWidth = 3;
  for (const [ax, ay, bx, by] of [[346, 118, 262, 232], [422, 118, 506, 232]] as const) {
    g.beginPath();
    g.moveTo(ax, ay);
    g.lineTo(bx, by);
    g.stroke();
  }
  caixa(g, 352, 150, 64, 26, 8, '#5f7f8c');
  caixa(g, 342, 168, 84, 36, 8, '#7fa3b1');
  caixa(g, 346, 176, 16, 7, 2, '#e23a28');
  caixa(g, 406, 176, 16, 7, 2, '#e23a28');
  caixa(g, 350, 200, 14, 12, 3, '#0a0d10');
  caixa(g, 404, 200, 14, 12, 3, '#0a0d10');
  // temperatura e combustível
  const barra = (x: number, k: number, a: string, b: string) => {
    texto(g, a, x - 16, 260, 16, '#dfe8ec');
    texto(g, b, x + 116, 260, 16, '#dfe8ec');
    caixa(g, x, 254, 100, 12, 2, '#1a2a33');
    caixa(g, x, 254, 100 * k, 12, 2, '#2fa9bd');
  };
  barra(84, 0.45, 'C', 'H');
  barra(586, tanque, 'E', 'F');
  texto(g, '3884 km', 384, 260, 17, '#a9b6bd');
}

/** Quadro de instrumentos de `l` x `a` metros no plano XY local da matriz, com a frente em +Z. */
export function criarQuadro(onde: Matrix4, l: number, a: number): PainelVivo {
  const geo = new BufferGeometry();
  // cantos de fora chanfrados, como a tela real
  const forma = [[-0.5, -0.3], [-0.46, -0.5], [0.46, -0.5], [0.5, -0.3], [0.5, 0.22], [0.44, 0.44], [0.3, 0.5], [-0.3, 0.5], [-0.44, 0.44], [-0.5, 0.22]] as const;
  geo.setAttribute('position', new BufferAttribute(new Float32Array(forma.flatMap(([x, y]) => new Vector3(x * l, y * a, 0).applyMatrix4(onde).toArray())), 3));
  geo.setAttribute('uv', new BufferAttribute(new Float32Array(forma.flatMap(([x, y]) => [x + 0.5, y + 0.5])), 2));
  geo.setIndex(forma.slice(2).flatMap((_, i) => [0, i + 1, i + 2]));
  const material = new MeshBasicMaterial({ name: 'painelDigital', color: '#e2e2e2' });
  const malha = new Mesh(geo, material);
  if (typeof document === 'undefined') return { malha, definir: () => undefined };
  const quadro = document.createElement('canvas');
  quadro.width = LQ;
  quadro.height = AQ;
  const g = quadro.getContext('2d')!;
  const mapa = new CanvasTexture(quadro);
  mapa.colorSpace = SRGBColorSpace;
  mapa.anisotropy = 8;
  material.map = mapa;
  let antes = '';
  return {
    malha,
    definir({ velocidade, rpm, marcha, combustivel = 0.75 }: LeituraPainel) {
      const kmh = Math.round(limitar(Math.abs(velocidade), 0, 299));
      const giros = Math.round(limitar(rpm, 0, GIRO_MAX) / 60) * 60;
      const tanque = Math.round(limitar(combustivel) * 50) / 50;
      const agora = `${kmh}|${giros}|${marcha}|${tanque}`;
      if (agora === antes) return;
      antes = agora;
      desenharQuadro(g, kmh, giros, marcha, tanque);
      mapa.needsUpdate = true;
    },
  };
}
