/** Placa, rádio, visor azul e teclas (atlas parado) e o quadro de luz azul-esverdeada, redesenhado só quando a leitura muda. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar, misturar } from '../comum/malha';
import type { P2 } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, desenharPlaca } from '../comum/materiais';

/** Janelas do atlas de 1024 x 512, em UV. A placa fica no mesmo lugar em todos os carros. */
export const JANELAS = {
  radio: [0, 0.5, 0.5, 0.75],
  visor: [0.5, 0.75, 1, 1],
  teclas: [0.5, 0.625, 1, 0.75],
  cambio: [0, 0.25, 0.125, 0.5],
  botoes: [[0.5, 0.375, 0.625, 0.625], [0.625, 0.375, 0.75, 0.625], [0.75, 0.375, 0.875, 0.625]],
} as const;

const FONTE = '"Helvetica Neue", Arial, sans-serif';

export const atlasPicolo = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 2010');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const bola = (x: number, y: number, r: number, cor: string) => {
      g.fillStyle = cor;
      g.beginPath();
      g.arc(x, y, r, 0, 7);
      g.fill();
    };
    // rádio (512 x 128): botão giratório, visor e seis teclas
    g.save();
    g.translate(0, 128);
    g.fillStyle = '#121315';
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = '#3a3e41';
    g.lineWidth = 3;
    g.strokeRect(5, 5, 502, 118);
    g.fillStyle = '#020303';
    g.fillRect(110, 14, 300, 9);
    g.fillStyle = '#06131c';
    g.fillRect(118, 36, 230, 40);
    g.fillStyle = '#7fd6f2';
    g.font = '700 27px Menlo, monospace';
    g.fillText('FM 98.1', 232, 57);
    g.font = `600 13px ${FONTE}`;
    for (let i = 0; i < 6; i++) {
      g.fillStyle = '#2a2e31';
      g.fillRect(118 + i * 39, 88, 34, 20);
      g.fillStyle = '#c3cacd';
      g.fillText(String(i + 1), 135 + i * 39, 99);
    }
    bola(60, 62, 33, '#34383b');
    bola(60, 62, 25, '#17191b');
    g.fillStyle = '#c3cacd';
    g.fillRect(58, 40, 4, 12);
    for (let i = 0; i < 4; i++) {
      g.fillStyle = '#2a2e31';
      g.fillRect(366 + (i % 2) * 58, 36 + Math.floor(i / 2) * 38, 48, 30);
      g.fillStyle = '#9ea6a9';
      g.fillText(['MOD', 'BAS', 'SCN', 'MUTE'][i]!, 390 + (i % 2) * 58, 52 + Math.floor(i / 2) * 38);
    }
    g.restore();
    // visor azul-escuro do ar (512 x 128)
    g.save();
    g.translate(512, 0);
    const azul = g.createLinearGradient(0, 0, 0, 128);
    azul.addColorStop(0, '#0a1a3c');
    azul.addColorStop(1, '#132c5c');
    g.fillStyle = azul;
    g.fillRect(0, 0, 512, 128);
    g.strokeStyle = g.fillStyle = '#6fc4ea';
    g.lineWidth = 4;
    g.lineJoin = 'round';
    // carro com seta de recirculação, boneco com ar e escala do ventilador
    g.beginPath();
    [[70, 74], [84, 50], [128, 50], [150, 66], [166, 70], [166, 80], [70, 80], [70, 74]].forEach(([x, y]) => g.lineTo(x!, y!));
    g.stroke();
    bola(238, 40, 8, '#6fc4ea');
    g.beginPath();
    [[238, 52], [238, 76], [262, 76], [262, 92]].forEach(([x, y]) => g.lineTo(x!, y!));
    g.stroke();
    g.beginPath();
    [[292, 46], [262, 46], [270, 40]].forEach(([x, y]) => g.lineTo(x!, y!));
    g.stroke();
    g.fillStyle = '#6fc4ea';
    for (let i = 0; i < 6; i++) {
      g.globalAlpha = i < 3 ? 1 : 0.25;
      g.fillRect(340 + i * 17, 80 - i * 7, 11, 12 + i * 7);
    }
    g.globalAlpha = 1;
    g.restore();
    // fileira de cinco teclas (512 x 64)
    g.save();
    g.translate(512, 128);
    g.fillStyle = '#17191b';
    g.fillRect(0, 0, 512, 64);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = '#4b4f53';
      g.fillRect(6 + i * 101, 5, 96, 54);
    }
    g.fillStyle = '#d8372a';
    g.beginPath();
    [[256, 16], [274, 46], [238, 46]].forEach(([x, y]) => g.lineTo(x!, y!));
    g.fill();
    g.strokeStyle = '#d5dadc';
    g.lineWidth = 3;
    g.strokeRect(146, 30, 18, 14);
    g.beginPath();
    g.arc(155, 30, 7, Math.PI, 0);
    g.stroke();
    g.restore();
    // faces dos três botões do ar (128 x 128 cada)
    for (let k = 0; k < 3; k++) {
      const [x, y] = [576 + k * 128, 256];
      bola(x, y, 64, '#1b1d1f');
      g.lineWidth = 7;
      for (let i = 0; i < 16; i++) {
        const a = Math.PI * (0.78 + (1.44 * i) / 16);
        g.strokeStyle = k === 0 ? (i < 8 ? '#2f6fd0' : '#d23a2c') : '#aeb6ba';
        g.beginPath();
        g.arc(x, y, 50, a, a + Math.PI * 0.055);
        g.stroke();
      }
      bola(x, y, 38, '#303437');
      g.fillStyle = '#eef2f3';
      g.save();
      g.translate(x, y);
      g.rotate([-0.7, 0.2, 0.9][k]!);
      g.fillRect(-3, -36, 6, 22);
      g.restore();
    }
    // desenho das marchas no topo da manopla (128 x 128)
    g.save();
    g.translate(0, 256);
    g.fillStyle = '#b9bec1';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = g.fillStyle = '#26292c';
    g.lineWidth = 4;
    for (const x of [30, 62, 94]) {
      g.beginPath();
      g.moveTo(x, 42);
      g.lineTo(x, x === 94 ? 64 : 86);
      g.stroke();
    }
    g.beginPath();
    g.moveTo(30, 64);
    g.lineTo(94, 64);
    g.stroke();
    g.font = `700 22px ${FONTE}`;
    [['1', 30, 26], ['3', 62, 26], ['5', 94, 26], ['2', 30, 104], ['4', 62, 104], ['R', 94, 104]].forEach(([t, x, y]) => g.fillText(String(t), Number(x), Number(y)));
    g.restore();
  });

// ------------------------------------------------------------ quadro de instrumentos

const L = 960;
const A = 400;
const CIANO = '#4fe0f0';
const BRANCO = '#e9f6f8';

/** Curva da escala da esquerda, de baixo para cima; a do giro é a mesma, espelhada e de cima para baixo. */
const TRILHO: readonly P2[] = [[128, 366], [92, 336], [74, 288], [72, 232], [88, 178], [124, 130], [176, 92], [238, 68], [300, 58], [352, 62]];
const caminho = (() => {
  // spline de Catmull-Rom com pontos igualmente espaçados
  const fino: P2[] = [];
  const P = (i: number) => TRILHO[Math.min(TRILHO.length - 1, Math.max(0, i))]!;
  for (let i = 0; i < TRILHO.length - 1; i++)
    for (let k = 0; k < 16; k++) {
      const t = k / 16;
      const f = (e: 0 | 1) => {
        const [a, b, c, d] = [P(i - 1)[e], P(i)[e], P(i + 1)[e], P(i + 2)[e]];
        return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
      };
      fino.push([f(0), f(1)]);
    }
  fino.push(TRILHO[TRILHO.length - 1]!);
  const soma = [0];
  fino.forEach((p, i) => i && soma.push(soma[i - 1]! + Math.hypot(p[0] - fino[i - 1]![0], p[1] - fino[i - 1]![1])));
  const total = soma[soma.length - 1]!;
  /** Ponto a uma fração do trilho e a direção para o miolo do quadro. */
  return (k: number): { p: P2; d: P2 } => {
    const alvo = limitar(k) * total;
    let i = 1;
    while (i < soma.length - 1 && soma[i]! < alvo) i++;
    const [a, b] = [fino[i - 1]!, fino[i]!];
    const q = (alvo - soma[i - 1]!) / (soma[i]! - soma[i - 1]! || 1);
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return { p: [misturar(a[0], b[0], q), misturar(a[1], b[1], q)], d: [-(b[1] - a[1]) / l, (b[0] - a[0]) / l] };
  };
})();
/** Trecho do trilho usado pelos números, sobrando a ponta de cima como enfeite. */
const DE = 0.03;
const ATE = 0.93;
/** O giro ocupa a parte de cima do lado direito; o combustível fica embaixo. */
const RPM_ATE = 0.42;
const noKmh = (k: number) => caminho(misturar(DE, ATE, k));
const noRpm = (k: number) => {
  const c = caminho(misturar(0.87, RPM_ATE, k));
  return { p: [L - c.p[0], c.p[1]] as P2, d: [-c.d[0], c.d[1]] as P2 };
};
const noTanque = (k: number) => {
  const c = caminho(misturar(0.08, 0.27, k));
  return { p: [L - c.p[0], c.p[1]] as P2, d: [-c.d[0], c.d[1]] as P2 };
};

function risca(g: CanvasRenderingContext2D, { p, d }: { p: P2; d: P2 }, de: number, ate: number, cor: string, l: number) {
  g.strokeStyle = cor;
  g.lineWidth = l;
  g.beginPath();
  g.moveTo(p[0] + d[0] * de, p[1] + d[1] * de);
  g.lineTo(p[0] + d[0] * ate, p[1] + d[1] * ate);
  g.stroke();
}

function fundoQuadro(g: CanvasRenderingContext2D) {
  g.fillStyle = '#06090b';
  g.fillRect(0, 0, L, A);
  g.lineCap = 'round';
  g.lineJoin = 'round';
  // halo: a faixa azul-esverdeada que contorna os dois lados
  for (const lado of [0, 1]) {
    const traco = (l: number, cor: string, desloca = 0) => {
      g.strokeStyle = cor;
      g.lineWidth = l;
      g.beginPath();
      for (let i = 0; i <= 70; i++) {
        const { p, d } = caminho(i / 70);
        const [x, y] = [p[0] + d[0] * desloca, p[1] + d[1] * desloca];
        g.lineTo(lado ? L - x : x, y);
      }
      g.stroke();
    };
    traco(46, 'rgba(24,120,140,0.16)', -2);
    traco(24, 'rgba(38,170,190,0.30)', -4);
    traco(13, 'rgba(60,205,222,0.55)', -6);
    traco(4, CIANO, -13);
  }
  g.lineCap = 'butt';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const escreve = (t: string, { p, d }: { p: P2; d: P2 }, dist: number, cor: string, tam: number) => {
    g.fillStyle = cor;
    g.font = `italic 700 ${tam}px ${FONTE}`;
    g.fillText(t, p[0] + d[0] * dist, p[1] + d[1] * dist);
  };
  for (let v = 0; v <= 200; v += 10) {
    const c = noKmh(v / 200);
    risca(g, c, 4, v % 20 ? 15 : 24, v % 20 ? CIANO : BRANCO, v % 20 ? 3 : 4);
    if (v % 20 === 0) escreve(String(v), c, v >= 100 ? 46 : 42, BRANCO, v >= 100 ? 20 : 23);
  }
  for (let r = 0; r <= 14; r++) {
    const c = noRpm(r / 14);
    const perigo = r >= 12;
    risca(g, c, 4, r % 2 ? 15 : 24, perigo ? '#ff3b2a' : r % 2 ? CIANO : BRANCO, r % 2 ? 3 : 4);
    if (r % 2 === 0) escreve(String(r / 2), c, 43, perigo ? '#ff3b2a' : BRANCO, 26);
  }
  g.font = `600 17px ${FONTE}`;
  g.fillStyle = '#9fdbe4';
  g.fillText('km/h', 208, 338);
  g.fillText('x1000 rpm', 742, 224);
  // tanque
  for (let i = 0; i <= 4; i++) risca(g, noTanque(i / 4), 4, i % 2 ? 14 : 22, i === 0 ? '#ff3b2a' : CIANO, 4);
  g.strokeStyle = g.fillStyle = BRANCO;
  g.lineWidth = 3;
  g.strokeRect(800, 300, 14, 20);
  g.fillRect(803, 304, 8, 6);
  g.beginPath();
  [[816, 304], [823, 309], [823, 319]].forEach(([x, y]) => g.lineTo(x!, y!));
  g.stroke();
  // casulo do visor central
  const casulo = (x: number, y: number, l: number, a: number, r: number, cor: string) => {
    g.fillStyle = cor;
    g.beginPath();
    g.roundRect(x, y, l, a, r);
    g.fill();
  };
  casulo(284, 142, 392, 156, 44, '#1b2023');
  casulo(292, 150, 376, 140, 38, '#0d1113');
  casulo(336, 162, 288, 116, 12, '#063346');
  // luzes de aviso apagadas
  g.globalAlpha = 0.5;
  for (const [x, cor] of [[330, '#1d5a34'], [392, '#66451a'], [568, '#5e1a14'], [630, '#66451a']] as const) casulo(x - 13, 338, 26, 16, 5, cor);
  g.globalAlpha = 1;
}

/** Quadro de `l` x `a` metros no plano XY local da matriz, com a frente em +Z. */
export function criarQuadro(onde: Matrix4, l: number, a: number): PainelVivo {
  const g = new BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
    pos.push(...new Vector3((x * l) / 2, (y * a) / 2, 0).applyMatrix4(onde).toArray());
    uv.push((x + 1) / 2, (y + 1) / 2);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const material = new MeshBasicMaterial({ name: 'painelDigital', color: '#e2e2e2' });
  const malha = new Mesh(g, material);
  if (typeof document === 'undefined') return { malha, definir: () => undefined };
  const nova = () => {
    const t = document.createElement('canvas');
    t.width = L;
    t.height = A;
    return t;
  };
  const parado = nova();
  fundoQuadro(parado.getContext('2d')!);
  const tela = nova();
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
      const giro = Math.round(limitar(rpm, 0, 7200) / 40);
      const tanque = Math.round(limitar(combustivel) * 50) / 50;
      const agora = `${kmh}|${giro}|${marcha}|${tanque}`;
      if (agora === antes) return;
      antes = agora;
      c.drawImage(parado, 0, 0);
      c.lineCap = 'round';
      // ponteiros curtos, vermelhos, que correm rente à escala
      for (const q of [noKmh(kmh / 200), noRpm((giro * 40) / 7000), noTanque(tanque)]) {
        risca(c, q, -9, 34, 'rgba(255,60,30,0.35)', 13);
        risca(c, q, -9, 34, '#ff4a2c', 6);
      }
      c.lineCap = 'butt';
      const luz = '#9ff1ff';
      c.fillStyle = luz;
      c.textBaseline = 'middle';
      c.textAlign = 'right';
      c.font = '700 54px Menlo, monospace';
      c.fillText(String(kmh), 486, 199);
      c.textAlign = 'left';
      c.font = '600 21px Menlo, monospace';
      c.fillText('km/h', 494, 211);
      c.fillText('012010 km', 392, 250);
      c.font = '800 50px Menlo, monospace';
      c.textAlign = 'center';
      c.fillText(marcha.slice(0, 2), 588, 199);
      // temperatura em barrinhas, do lado esquerdo do visor
      for (let i = 0; i < 7; i++) {
        c.globalAlpha = i < 4 ? 1 : 0.25;
        c.fillRect(348, 262 - i * 14, 14 + i * 2, 8);
      }
      c.globalAlpha = 1;
      mapa.needsUpdate = true;
    },
  };
}
