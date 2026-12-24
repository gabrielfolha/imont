/** Placa, telas e couro (atlas parado) e o quadro digital do motorista, redesenhado só quando a leitura muda. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, desenharPlaca } from '../comum/materiais';
import { desenharHora, horaDoPainel } from '../comum/relogio-do-painel';

const FONTE = '"Helvetica Neue", Arial, sans-serif';
const janela = (x: number, y: number, l: number, a: number) => [x / 1024, 1 - (y + a) / 512, (x + l) / 1024, 1 - y / 512] as const;
/** Janelas do atlas de 1024 x 512, em UV. A placa fica no mesmo lugar em todos os carros. */
export const JANELAS = {
  tela: janela(0, 128, 512, 320),
  clima: janela(512, 0, 384, 96),
  teclas: janela(512, 224, 384, 32),
  cambio: janela(512, 96, 96, 128),
} as const;
/**
 * Couro marrom: uma coluna do atlas, clara em cima e escura embaixo. Na malha das placas, que não tem
 * paleta, este "índice de tinta" cai no meio da coluna e a oclusão escolhe a altura.
 */
export const COURO = 0.97 - 0.5;

export const atlasNorte = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 4X21');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const caixa = (x: number, y: number, l: number, a: number, cor: string, r = 8) => {
      g.fillStyle = cor;
      g.beginPath();
      g.roundRect(x, y, l, a, r);
      g.fill();
    };
    // tela do centro (512 x 320): mapa inventado, rádio e atalhos
    g.save();
    g.translate(0, 128);
    g.fillStyle = '#0b0e14';
    g.fillRect(0, 0, 512, 320);
    g.save();
    g.beginPath();
    g.roundRect(14, 40, 300, 214, 10);
    g.clip();
    g.fillStyle = '#1b2430';
    g.fillRect(14, 40, 300, 214);
    g.fillStyle = '#1f3a33';
    g.fillRect(196, 50, 80, 60);
    g.strokeStyle = '#3a475a';
    g.lineWidth = 7;
    const via = (p: number[][]) => {
      g.beginPath();
      p.forEach(([x, y]) => g.lineTo(x!, y!));
      g.stroke();
    };
    for (const y of [78, 132, 196]) via([[10, y + 16], [150, y], [330, y - 22]]);
    for (const x of [62, 128, 214, 280]) via([[x - 18, 30], [x + 4, 150], [x - 6, 270]]);
    g.strokeStyle = '#4f9dff';
    g.lineWidth = 9;
    via([[122, 258], [131, 134], [218, 122], [208, 60]]);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(126, 196);
    g.lineTo(138, 224);
    g.lineTo(126, 217);
    g.lineTo(113, 223);
    g.fill();
    g.restore();
    caixa(326, 40, 172, 102, '#1a2130');
    caixa(326, 152, 172, 102, '#1a2130');
    caixa(338, 54, 54, 54, '#b4562a');
    g.fillStyle = '#e9edf3';
    g.font = `600 17px ${FONTE}`;
    g.fillText('Rádio', 440, 68);
    g.font = `500 14px ${FONTE}`;
    g.fillStyle = '#9aa6b8';
    g.fillText('98,7 FM', 440, 92);
    g.fillStyle = '#e9edf3';
    g.font = `600 30px ${FONTE}`;
    g.fillText('27°', 370, 204);
    g.font = `500 14px ${FONTE}`;
    g.fillStyle = '#9aa6b8';
    g.fillText('sol forte', 446, 204);
    g.fillStyle = '#cfd6e2';
    g.font = `600 16px ${FONTE}`;
    desenharHora(g, 256, 20);
    ['#5fa8ff', '#e0803a', '#58c08a', '#c4cbd6', '#d65b5b', '#8b8ff0'].forEach((cor, i) => caixa(38 + i * 78, 268, 40, 38, cor, 10));
    g.restore();
    // ar-condicionado (384 x 96): os dois botões giratórios são malha
    g.save();
    g.translate(512, 0);
    g.fillStyle = '#0b0c0d';
    g.fillRect(0, 0, 384, 96);
    const nomes = [['MAX', 'AUTO', 'A/C', 'REC'], ['TRÁS', 'DES', 'LIGA', 'MODO']];
    g.font = `600 13px ${FONTE}`;
    nomes.forEach((l, j) =>
      l.forEach((t, i) => {
        caixa(78 + i * 58, 9 + j * 40, 54, 36, '#24272a', 4);
        g.fillStyle = '#c9cfd3';
        g.fillText(t, 105 + i * 58, 27 + j * 40);
      }),
    );
    g.fillStyle = '#e07a2a';
    g.fillRect(212, 12, 18, 4);
    g.restore();
    // fileira de teclas embaixo da tela (384 x 32)
    g.save();
    g.translate(512, 224);
    g.fillStyle = '#141618';
    g.fillRect(0, 0, 384, 32);
    for (let i = 0; i < 7; i++) {
      g.fillStyle = '#2b2e31';
      g.fillRect(8 + i * 53, 4, 50, 24);
      g.fillStyle = i === 3 ? '#d03c2c' : i > 4 ? '#e0962f' : '#c6ccd0';
      g.fillRect(26 + i * 53, 12, 14, 8);
    }
    g.restore();
    // régua das marchas (96 x 128)
    g.save();
    g.translate(512, 96);
    g.fillStyle = '#0c0d0e';
    g.fillRect(0, 0, 96, 128);
    g.font = `700 22px ${FONTE}`;
    ['P', 'R', 'N', 'D'].forEach((t, i) => {
      g.fillStyle = i ? '#d5dadd' : '#ff5a48';
      g.fillText(t, 48, 20 + i * 29);
    });
    g.restore();
    const d = g.createLinearGradient(0, 0, 0, 512);
    d.addColorStop(0, '#74503a');
    d.addColorStop(0.5, '#4a3225');
    d.addColorStop(1, '#0c0806');
    g.fillStyle = d;
    g.fillRect(936, 0, 88, 512);
  });

const L = 640;
const A = 232;
const DE = Math.PI * 0.75;
const VOLTA = Math.PI * 1.5;

function relogio(g: CanvasRenderingContext2D, x: number, y: number, r: number, k: number, marcas: string[], vermelho: number) {
  g.lineCap = 'butt';
  g.lineWidth = 12;
  g.strokeStyle = '#1f2540';
  g.beginPath();
  g.arc(x, y, r, DE, DE + VOLTA);
  g.stroke();
  if (vermelho < 1) {
    g.strokeStyle = '#7a1c14';
    g.beginPath();
    g.arc(x, y, r, DE + VOLTA * vermelho, DE + VOLTA);
    g.stroke();
  }
  const cor = g.createLinearGradient(x - r, y, x + r, y);
  cor.addColorStop(0, '#5a6cf0');
  cor.addColorStop(1, '#a9c0ff');
  g.strokeStyle = cor;
  g.beginPath();
  g.arc(x, y, r, DE, DE + VOLTA * Math.max(0.004, k));
  g.stroke();
  g.strokeStyle = '#e8ecff';
  g.lineWidth = 2;
  g.beginPath();
  g.arc(x, y, r + 9, DE, DE + VOLTA);
  g.stroke();
  g.fillStyle = '#c8d0ea';
  g.font = `600 14px ${FONTE}`;
  marcas.forEach((t, i) => {
    const a = DE + (VOLTA * i) / (marcas.length - 1);
    g.fillText(t, x + Math.cos(a) * (r - 20), y + Math.sin(a) * (r - 20));
  });
  // ponteiro
  const a = DE + VOLTA * k;
  g.strokeStyle = '#ffb24a';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x + Math.cos(a) * r * 0.52, y + Math.sin(a) * r * 0.52);
  g.lineTo(x + Math.cos(a) * (r + 8), y + Math.sin(a) * (r + 8));
  g.stroke();
}

function pintar(g: CanvasRenderingContext2D, kmh: number, giros: number, marcha: string, tanque: number) {
  g.fillStyle = '#05060a';
  g.fillRect(0, 0, L, A);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  relogio(g, 112, 116, 80, giros / 7000, ['0', '1', '2', '3', '4', '5', '6', '7'], 0.86);
  relogio(g, L - 112, 116, 80, limitar(kmh / 240), ['0', '40', '80', '120', '160', '200', '240'], 1);
  g.fillStyle = '#dfe5f7';
  g.font = `700 30px ${FONTE}`;
  g.fillText((giros / 1000).toFixed(1).replace('.', ','), 112, 112);
  g.fillText(String(kmh), L - 112, 112);
  g.font = `500 13px ${FONTE}`;
  g.fillStyle = '#8e99b8';
  g.fillText('x1000', 112, 138);
  g.fillText('km/h', L - 112, 138);
  // centro: velocidade grande e marcha
  g.fillStyle = '#ffffff';
  g.font = `700 86px ${FONTE}`;
  g.fillText(String(kmh), L / 2, 108);
  g.font = `500 17px ${FONTE}`;
  g.fillStyle = '#8e99b8';
  g.fillText('km/h', L / 2, 160);
  g.fillStyle = '#ffb24a';
  g.font = `700 32px ${FONTE}`;
  g.fillText(marcha.slice(0, 2), L / 2, 32);
  g.fillStyle = '#cfd6ea';
  g.font = `600 16px ${FONTE}`;
  g.fillText(horaDoPainel(), 228, 24);
  g.fillText('27°C', L - 228, 24);
  // temperatura, combustível e hodômetro
  g.fillStyle = '#8e99b8';
  g.fillText('4021 km', L / 2, 208);
  for (const [x, k, t] of [[212, 0.5, 'T'], [L - 212, tanque, 'C']] as const) {
    g.fillStyle = '#232a44';
    g.fillRect(x - 32, 204, 64, 8);
    g.fillStyle = '#6fa8ff';
    g.fillRect(x - 32, 204, 64 * k, 8);
    g.fillStyle = '#8e99b8';
    g.fillText(t, x - 44, 208);
  }
}

/** Tela de `l` x `a` metros no plano XY local da matriz, com a frente em +Z. */
export function criarQuadro(onde: Matrix4, l: number, a: number): PainelVivo {
  const g = new BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  // cantos chanfrados, como a moldura
  const c = 0.07;
  const pts = [[-1 + c, -1], [1 - c, -1], [1, -0.6], [1, 0.72], [1 - c, 1], [-1 + c, 1], [-1, 0.72], [-1, -0.6]] as const;
  for (const [x, y] of pts) {
    pos.push(...new Vector3((x * l) / 2, (y * a) / 2, 0).applyMatrix4(onde).toArray());
    uv.push((x + 1) / 2, (y + 1) / 2);
  }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 0, 3, 4, 0, 4, 5, 0, 5, 6, 0, 6, 7]);
  const material = new MeshBasicMaterial({ name: 'quadroDigital', color: '#e6e6e6' });
  const malha = new Mesh(g, material);
  if (typeof document === 'undefined') return { malha, definir: () => undefined };
  const tela = document.createElement('canvas');
  tela.width = L;
  tela.height = A;
  const ctx = tela.getContext('2d')!;
  const mapa = new CanvasTexture(tela);
  mapa.colorSpace = SRGBColorSpace;
  mapa.anisotropy = 8;
  material.map = mapa;
  let antes = '';
  return {
    malha,
    definir({ velocidade, rpm, marcha, combustivel = 0.75 }: LeituraPainel) {
      const kmh = Math.round(limitar(Math.abs(velocidade), 0, 299));
      const giros = Math.round(limitar(rpm / 7000) * 140) * 50;
      const tanque = Math.round(limitar(combustivel) * 50) / 50;
      const agora = `${kmh}|${giros}|${marcha}|${tanque}|${horaDoPainel()}`;
      if (agora === antes) return;
      antes = agora;
      pintar(ctx, kmh, giros, marcha, tanque);
      mapa.needsUpdate = true;
    },
  };
}
