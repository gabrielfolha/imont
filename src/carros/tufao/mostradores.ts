/** Placa e telas paradas (atlas) e o quadro de instrumentos vivo, redesenhado só quando a leitura muda. */
import { CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SRGBColorSpace } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, desenharPlaca } from '../comum/materiais';
import { desenharHora, horaDoPainel } from '../comum/relogio-do-painel';

const FONTE = '"Helvetica Neue", Arial, sans-serif';

/** Janelas do atlas de 1024 x 512, em UV. */
export const JANELAS = {
  tela: [0.5, 0.4375, 1, 1],
  clima: [0, 0.625, 0.5, 0.75],
  marchas: [0, 0.3125, 0.125, 0.625],
  seletor: [0.125, 0.375, 0.25, 0.625],
} as const;

export const atlasTufao = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 2026');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // central multimídia: mapa inventado, relógio e barra de atalhos (512 x 288)
    g.save();
    g.translate(512, 0);
    g.beginPath();
    g.rect(0, 0, 512, 288);
    g.clip();
    g.fillStyle = '#10161c';
    g.fillRect(0, 0, 512, 288);
    g.lineCap = 'round';
    const rua = (cor: string, l: number, pts: [number, number][]) => {
      g.strokeStyle = cor;
      g.lineWidth = l;
      g.beginPath();
      pts.forEach(([x, y]) => g.lineTo(x, y));
      g.stroke();
    };
    g.fillStyle = '#17302a';
    g.fillRect(214, 178, 96, 70);
    for (let i = 0; i < 6; i++) rua('#27323c', 7, [[90 + i * 52, 30], [60 + i * 58, 250]]);
    for (let i = 0; i < 4; i++) rua('#27323c', 7, [[0, 74 + i * 52], [350, 50 + i * 56]]);
    rua('#d08a3a', 9, [[120, 260], [134, 190], [246, 172], [258, 96], [340, 84]]);
    g.fillStyle = '#e8eef2';
    g.beginPath();
    [[134, 176], [146, 206], [134, 199], [122, 206]].forEach(([x, y]) => g.lineTo(x!, y!));
    g.fill();
    g.fillStyle = '#1b242c';
    g.fillRect(350, 26, 162, 222);
    g.fillStyle = '#e8eef2';
    g.font = `600 40px ${FONTE}`;
    desenharHora(g, 431, 66);
    g.font = `500 19px ${FONTE}`;
    g.fillStyle = '#9fb0bc';
    g.fillText('27 °C', 431, 100);
    g.fillText('FM 91.1', 431, 158);
    g.fillStyle = '#d08a3a';
    g.fillRect(376, 184, 74, 5);
    g.fillStyle = '#3a4852';
    g.fillRect(450, 184, 38, 5);
    g.fillStyle = '#0a0d10';
    g.fillRect(0, 0, 512, 26);
    g.fillRect(0, 248, 512, 40);
    g.font = `600 16px ${FONTE}`;
    g.fillStyle = '#c3ccd2';
    ['MAPA', 'RADIO', 'FONE', 'CARRO', 'MENU'].forEach((t, i) => g.fillText(t, 56 + i * 100, 269));
    g.restore();
    // régua do ar: visor e oito teclas (512 x 64)
    g.save();
    g.translate(0, 128);
    g.fillStyle = '#0b0c0d';
    g.fillRect(0, 0, 512, 64);
    g.fillStyle = '#e9b26a';
    g.font = `600 22px ${FONTE}`;
    g.fillText('22', 60, 16);
    g.fillText('22', 452, 16);
    g.font = `600 14px ${FONTE}`;
    g.fillText('AUTO', 256, 16);
    ['AUTO', 'A/C', 'REC', 'FAN-', 'FAN+', 'DES', 'TRA', 'OFF'].forEach((t, i) => {
      g.fillStyle = '#a9afb2';
      g.fillRect(6 + i * 63, 34, 58, 26);
      g.fillStyle = '#17191a';
      g.fillText(t, 35 + i * 63, 48);
    });
    g.restore();
    // régua das marchas (128 x 160)
    g.save();
    g.translate(0, 192);
    g.fillStyle = '#0d0e0f';
    g.fillRect(0, 0, 128, 160);
    g.fillStyle = '#dfe3e4';
    g.font = `700 24px ${FONTE}`;
    ['P', 'R', 'N', 'D'].forEach((t, i) => g.fillText(t, 24, 26 + i * 34));
    g.restore();
    // seletor de tração (128 x 128)
    g.save();
    g.translate(128, 192);
    g.fillStyle = '#15171a';
    g.fillRect(0, 0, 128, 128);
    g.strokeStyle = '#8e9599';
    g.lineWidth = 3;
    g.beginPath();
    g.arc(64, 64, 58, 0, 7);
    g.stroke();
    g.fillStyle = '#e8eef2';
    g.font = `700 17px ${FONTE}`;
    ([['4H', 64, 20], ['2H', 24, 58], ['4L', 104, 58], ['N', 64, 108]] as const).forEach(([t, x, y]) => g.fillText(t, x, y));
    g.restore();
  });

const L = 768;
const A = 288;
const RAIO = 122;
const MOSTRADORES = [
  { x: 146, ate: 6, passo: 1, vermelho: 4.4, rotulo: 'x1000 rpm', ler: (l: LeituraPainel) => l.rpm / 6000 },
  { x: L - 146, ate: 220, passo: 20, vermelho: 999, rotulo: 'km/h', ler: (l: LeituraPainel) => Math.abs(l.velocidade) / 220 },
] as const;
const Y = 148;
const angulo = (k: number) => Math.PI * (0.78 + 1.44 * limitar(k, -0.01, 1.02));

function fundoDoQuadro(g: CanvasRenderingContext2D) {
  g.fillStyle = '#060708';
  g.fillRect(0, 0, L, A);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  for (const { x, ate, passo, vermelho, rotulo } of MOSTRADORES) {
    const gr = g.createRadialGradient(x, Y, 20, x, Y, RAIO);
    gr.addColorStop(0, '#1c2126');
    gr.addColorStop(0.82, '#0d1013');
    gr.addColorStop(1, '#2c3238');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, Y, RAIO, 0, 7);
    g.fill();
    g.strokeStyle = '#a7adb2';
    g.lineWidth = 4;
    g.stroke();
    const marcas = (ate / passo) * 2;
    for (let i = 0; i <= marcas; i++) {
      const a = angulo(i / marcas);
      const grande = i % 2 === 0;
      g.strokeStyle = (i / 2) * passo >= vermelho ? '#ff4a30' : '#eef2f4';
      g.lineWidth = grande ? 5 : 2.5;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      g.beginPath();
      g.moveTo(x + c * RAIO * 0.93, Y + s * RAIO * 0.93);
      g.lineTo(x + c * RAIO * (grande ? 0.8 : 0.86), Y + s * RAIO * (grande ? 0.8 : 0.86));
      g.stroke();
      if (!grande || (ate > 100 && i % 4)) continue;
      g.fillStyle = '#eef2f4';
      g.font = `600 ${ate > 100 ? 20 : 25}px ${FONTE}`;
      g.fillText(String((i / 2) * passo), x + c * RAIO * 0.62, Y + s * RAIO * 0.62);
    }
    g.fillStyle = '#9aa4ab';
    g.font = `500 15px ${FONTE}`;
    g.fillText(rotulo, x, Y + 82);
  }
}

function visorDoMeio(g: CanvasRenderingContext2D, kmh: number, marcha: string, tanque: number) {
  const x = L / 2;
  g.fillStyle = '#0a1118';
  g.fillRect(x - 104, 26, 208, 240);
  g.fillStyle = '#d08a3a';
  g.fillRect(x - 104, 58, 208, 2);
  g.fillRect(x - 104, 222, 208, 2);
  g.fillStyle = '#b8c4cc';
  g.font = `500 17px ${FONTE}`;
  g.fillText(`${horaDoPainel()}      27 °C`, x, 42);
  g.fillText('4H   0 2026 km', x, 237);
  g.fillText('C', x - 84, 255);
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i < tanque ? '#ffb45a' : '#2b2118';
    g.fillRect(x - 70 + i * 16, 250, 13, 9);
  }
  g.fillStyle = '#ffffff';
  g.font = `700 84px ${FONTE}`;
  g.fillText(String(kmh), x, 116);
  g.fillStyle = '#9aa8b2';
  g.font = `500 17px ${FONTE}`;
  g.fillText('km/h', x, 166);
  g.fillStyle = '#ffb45a';
  g.font = `700 34px ${FONTE}`;
  g.fillText(marcha.slice(0, 2), x, 198);
}

/** Quadro de `l` x `a` metros no plano XY local da matriz, com a frente em +Z. */
export function criarQuadro(onde: Matrix4, l: number, a: number): PainelVivo {
  const material = new MeshBasicMaterial({ name: 'quadro', color: '#cfcfcf' });
  const malha = new Mesh(new PlaneGeometry(l, a).applyMatrix4(onde), material);
  if (typeof document === 'undefined') return { malha, definir: () => undefined };
  const novo = () => {
    const t = document.createElement('canvas');
    t.width = L;
    t.height = A;
    return t;
  };
  const fundo = novo();
  fundoDoQuadro(fundo.getContext('2d')!);
  const tela = novo();
  const g = tela.getContext('2d')!;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineCap = 'round';
  const mapa = new CanvasTexture(tela);
  mapa.colorSpace = SRGBColorSpace;
  mapa.anisotropy = 8;
  material.map = mapa;
  let antes = '';
  return {
    malha,
    definir(leitura) {
      const kmh = Math.round(limitar(Math.abs(leitura.velocidade), 0, 299));
      // o ponteiro anda de meio em meio por cento: menos que isso ninguém vê
      const ks = MOSTRADORES.map((m) => Math.round(limitar(m.ler(leitura)) * 200) / 200);
      const tanque = Math.ceil(limitar(leitura.combustivel ?? 0.75) * 10);
      const agora = `${kmh}|${ks.join()}|${leitura.marcha}|${tanque}|${horaDoPainel()}`;
      if (agora === antes) return;
      antes = agora;
      g.drawImage(fundo, 0, 0);
      visorDoMeio(g, kmh, leitura.marcha, tanque);
      MOSTRADORES.forEach(({ x }, i) => {
        const w = angulo(ks[i]!);
        const [c, s] = [Math.cos(w), Math.sin(w)];
        g.strokeStyle = '#ff5a2c';
        g.lineWidth = 6;
        g.beginPath();
        g.moveTo(x - c * 16, Y - s * 16);
        g.lineTo(x + c * RAIO * 0.84, Y + s * RAIO * 0.84);
        g.stroke();
        g.fillStyle = '#2a3036';
        g.beginPath();
        g.arc(x, Y, 17, 0, 7);
        g.fill();
      });
      mapa.needsUpdate = true;
    },
  };
}
