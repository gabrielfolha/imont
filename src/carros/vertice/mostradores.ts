/** Placa, telas paradas do painel (atlas) e a parte viva: dois ponteiros azuis e o visor entre os mostradores. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar } from '../comum/malha';
import type { P2 } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, desenharPlaca } from '../comum/materiais';
import { desenharHora } from '../comum/relogio-do-painel';

/** Janelas do atlas de 1024 x 512, em UV. A placa fica no mesmo lugar em todos os carros. */
export const JANELAS = {
  quadro: [0, 0.25, 0.625, 0.75],
  tela: [0.625, 0.375, 1, 0.75],
  radio: [0, 0, 0.25, 0.25],
  clima: [0.25, 0.0625, 0.625, 0.25],
  marchas: [0.625, 0.125, 0.75, 0.375],
} as const;

/** Quadro de instrumentos em metros: placa de fundo, centros dos mostradores e o visor do meio. */
export const QUADRO = { l: 0.3, a: 0.12, x: 0.089, raio: 0.053, visor: { y: 0.008, l: 0.054, a: 0.058 } } as const;
const PX = 640 / QUADRO.l;

const FONTE = '"Helvetica Neue", Arial, sans-serif';
/** Escala dos mostradores: começa embaixo à esquerda e varre 1,44 pi no sentido do relógio. */
const angulo = (k: number) => Math.PI * (0.78 + 1.44 * k);

function mostrador(g: CanvasRenderingContext2D, x: number, y: number, rotulos: string[], meias: number, vermelhoDe: number, legenda: string, corpo: number) {
  const r = QUADRO.raio * PX;
  g.save();
  g.translate(x, y);
  const fundo = g.createRadialGradient(0, 0, r * 0.2, 0, 0, r);
  fundo.addColorStop(0, '#101418');
  fundo.addColorStop(0.7, '#0a0c0e');
  fundo.addColorStop(1, '#1b2127');
  g.fillStyle = fundo;
  g.beginPath();
  g.arc(0, 0, r, 0, 7);
  g.fill();
  const n = (rotulos.length - 1) * meias;
  for (let i = 0; i <= n; i++) {
    const a = angulo(i / n);
    const grande = i % meias === 0;
    g.strokeStyle = i / n >= vermelhoDe ? '#ff4433' : '#eef4f7';
    g.lineWidth = grande ? 4 : 1.8;
    g.beginPath();
    g.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
    g.lineTo(Math.cos(a) * r * (grande ? 0.82 : 0.88), Math.sin(a) * r * (grande ? 0.82 : 0.88));
    g.stroke();
  }
  g.fillStyle = '#f4f8fa';
  g.font = `600 ${corpo}px ${FONTE}`;
  rotulos.forEach((t, i) => {
    const a = angulo(i / (rotulos.length - 1));
    g.fillText(t, Math.cos(a) * r * 0.65, Math.sin(a) * r * 0.65);
  });
  g.fillStyle = '#9fc4d8';
  g.font = `600 13px ${FONTE}`;
  g.fillText(legenda, 0, r * 0.56);
  g.restore();
}

export const atlasVertice = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 2015');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    // quadro (640 x 256)
    g.save();
    g.translate(0, 128);
    g.fillStyle = '#08090a';
    g.fillRect(0, 0, 640, 256);
    const dx = QUADRO.x * PX;
    mostrador(g, 320 - dx, 128, ['0', '1', '2', '3', '4', '5', '6', '7', '8'], 4, 0.81, 'rpm x1000', 26);
    mostrador(g, 320 + dx, 128, Array.from({ length: 13 }, (_, i) => String(i * 20)), 2, 2, 'km/h', 17);
    // temperatura embaixo do visor; o combustível é vivo e fica dentro dele
    g.font = `600 12px ${FONTE}`;
    g.fillStyle = '#cfe4ee';
    g.fillText('T', 320, 214);
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i < 4 ? '#6cc7f2' : '#22323b';
      g.fillRect(298 + i * 9, 224, 7, 9);
    }
    g.restore();
    // tela do alto do console (384 x 192)
    g.save();
    g.translate(640, 128);
    const ceu = g.createLinearGradient(0, 0, 0, 192);
    ceu.addColorStop(0, '#1c4a70');
    ceu.addColorStop(1, '#0a1d30');
    g.fillStyle = ceu;
    g.fillRect(0, 0, 384, 192);
    g.fillStyle = '#0d2b45';
    g.fillRect(0, 0, 384, 34);
    g.fillStyle = '#e6f3fb';
    g.font = `600 20px ${FONTE}`;
    g.textAlign = 'left';
    g.fillText('Rádio', 16, 18);
    g.textAlign = 'right';
    desenharHora(g, 368, 18);
    g.textAlign = 'center';
    g.font = `300 58px ${FONTE}`;
    g.fillText('98.5', 176, 92);
    g.font = `500 20px ${FONTE}`;
    g.fillText('MHz', 276, 104);
    ['1', '2', '3', '4', '5'].forEach((t, i) => {
      g.fillStyle = i === 1 ? '#5db8ea' : '#17405f';
      g.fillRect(22 + i * 69, 142, 62, 34);
      g.fillStyle = '#eaf6fd';
      g.fillText(t, 53 + i * 69, 160);
    });
    g.restore();
    // rádio preto brilhante (256 x 128)
    g.save();
    g.translate(0, 384);
    g.fillStyle = '#0b0c0d';
    g.fillRect(0, 0, 256, 128);
    g.fillStyle = '#000';
    g.fillRect(38, 9, 180, 9);
    g.fillStyle = '#c9d2d6';
    g.font = `600 11px ${FONTE}`;
    [['CD', 34, 36], ['RÁDIO', 34, 62], ['FONE', 34, 88], ['MENU', 222, 36], ['SOM', 222, 62], ['AUX', 222, 88], ['1 2 3', 34, 112], ['4 5 6', 222, 112]].forEach(([t, x, y]) => g.fillText(t as string, x as number, y as number));
    g.strokeStyle = '#2c3134';
    for (const x of [6, 194]) for (const y of [24, 50, 76, 101]) g.strokeRect(x, y, 56, 22);
    g.restore();
    // ar-condicionado digital de duas zonas (384 x 96)
    g.save();
    g.translate(256, 384);
    g.fillStyle = '#0b0c0d';
    g.fillRect(0, 0, 384, 96);
    g.fillStyle = '#0e2c40';
    g.fillRect(112, 12, 160, 44);
    g.fillStyle = '#8fdcff';
    g.font = `600 26px ${FONTE}`;
    g.fillText('22°', 142, 35);
    g.fillText('22°', 242, 35);
    g.font = `600 13px ${FONTE}`;
    g.fillText('AUTO', 192, 35);
    g.fillStyle = '#b9c3c8';
    ['A/C', 'MAX', 'REC', 'DES'].forEach((t, i) => g.fillText(t, 122 + i * 47, 76));
    g.restore();
    // letras do câmbio automático (128 x 128)
    g.save();
    g.translate(640, 320);
    g.fillStyle = '#121416';
    g.fillRect(0, 0, 128, 128);
    g.font = `700 24px ${FONTE}`;
    ['P', 'R', 'N', 'D', 'S'].forEach((t, i) => {
      g.fillStyle = i === 3 ? '#8fdcff' : '#d9dfe1';
      g.fillText(t, 30, 16 + i * 24);
    });
    g.restore();
  });

/** Tela viva: o visor ocupa o alto; a faixa de baixo é a cor dos ponteiros. */
const L = 192;
const A = 256;
const V_VISOR = 206;

function visor(g: CanvasRenderingContext2D, velocidade: number, marcha: string, tanque: number) {
  const luz = g.createLinearGradient(0, 0, 0, V_VISOR);
  luz.addColorStop(0, '#2f86bd');
  luz.addColorStop(1, '#174a73');
  g.fillStyle = luz;
  g.fillRect(0, 0, L, V_VISOR);
  g.fillStyle = '#f2fbff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `600 84px ${FONTE}`;
  g.fillText(String(velocidade), L / 2, 62, L - 12);
  g.font = `500 22px ${FONTE}`;
  g.fillText('km/h', L / 2, 114);
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.fillRect(18, 134, L - 36, 2);
  g.fillStyle = '#f2fbff';
  g.font = `700 56px ${FONTE}`;
  g.fillText(marcha.slice(0, 2), L / 2, 172);
  // combustível: oito barrinhas em pé, à direita da marcha
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i < tanque ? '#f2fbff' : 'rgba(255,255,255,0.18)';
    g.fillRect(152, 192 - i * 6.6, 22, 4.6);
  }
  g.fillStyle = '#f2fbff';
  g.font = `700 20px ${FONTE}`;
  g.fillText('C', 34, 172);
  g.fillRect(14, 182, 40, 2);
}

/** `quadro`: plano do quadro, X para a direita do motorista e Z para ele. */
export function criarPainel(quadro: Matrix4): PainelVivo {
  const g = new BufferGeometry();
  const pos = new BufferAttribute(new Float32Array(12 * 3), 3);
  const v0 = 1 - V_VISOR / A;
  const uv = [...[[0, v0], [1, v0], [1, 1], [0, 1]].flat(), ...Array.from({ length: 8 }, () => [0.5, 0.05]).flat()];
  g.setAttribute('position', pos);
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex([0, 4, 8].flatMap((i) => [0, 1, 2, 0, 2, 3].map((k) => i + k)));
  const { y, l, a } = QUADRO.visor;
  ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).forEach(([i, j], k) => pos.setXYZ(k, (i * l) / 2, y + (j * a) / 2, 0.0014));
  const material = new MeshBasicMaterial({ name: 'painelAzul', color: '#e4e4e4' });
  const malha = new Mesh(g, material);
  malha.applyMatrix4(quadro);
  // os vértices mudam sempre e a peça é minúscula: não vale recalcular a caixa
  malha.frustumCulled = false;
  const ponteiro = (n: number, cx: number, k: number) => {
    const g = -angulo(limitar(k, -0.01, 1.03));
    const [c, s] = [Math.cos(g), Math.sin(g)];
    const r = QUADRO.raio;
    const w = r * 0.032;
    ([[-0.14, -w], [0.86, -w * 0.3], [0.86, w * 0.3], [-0.14, w]] as P2[]).forEach(([u, v], i) => pos.setXYZ(4 + n * 4 + i, cx + u * r * c - v * s, u * r * s + v * c, 0.0095));
  };
  const agulhas = (velocidade: number, rpm: number) => {
    ponteiro(0, -QUADRO.x, rpm / 8000);
    ponteiro(1, QUADRO.x, velocidade / 240);
    pos.needsUpdate = true;
  };
  agulhas(0, 0);
  let tinta: CanvasRenderingContext2D | null = null;
  if (typeof document !== 'undefined') {
    const tela = document.createElement('canvas');
    tela.width = L;
    tela.height = A;
    tinta = tela.getContext('2d')!;
    tinta.fillStyle = '#9fe4ff';
    tinta.fillRect(0, V_VISOR, L, A - V_VISOR);
    const mapa = new CanvasTexture(tela);
    mapa.colorSpace = SRGBColorSpace;
    mapa.anisotropy = 8;
    material.map = mapa;
  }
  let antes = '';
  return {
    malha,
    definir({ velocidade, rpm, marcha, combustivel = 0.75 }: LeituraPainel) {
      const v = Math.abs(velocidade);
      agulhas(v, rpm);
      const tanque = Math.ceil(limitar(combustivel) * 8);
      const agora = `${Math.round(Math.min(v, 299))}|${marcha}|${tanque}`;
      if (!tinta || agora === antes) return;
      antes = agora;
      visor(tinta, Math.round(Math.min(v, 299)), marcha, tanque);
      material.map!.needsUpdate = true;
    },
  };
}
