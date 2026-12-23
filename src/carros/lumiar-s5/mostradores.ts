/** Placa, tela, relógio e couro (atlas parado) e o quadro de três janelas com a lâmina de projeção, redesenhado só quando a leitura muda. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, desenharPlaca } from '../comum/materiais';

/** Recorte do atlas de 1024 x 512, de pixels para UV, com meio pixel de folga. */
const px = (x: number, y: number, l: number, a: number) => [(x + 0.5) / 1024, 1 - (y + a - 0.5) / 512, (x + l - 0.5) / 1024, 1 - (y + 0.5) / 512] as const;
export const JANELAS = {
  tela: px(0, 128, 320, 176),
  teclas: px(320, 128, 320, 80),
  relogio: px(640, 128, 128, 128),
  tempE: px(320, 208, 96, 96),
  tempD: px(416, 208, 96, 96),
  cambio: px(512, 208, 64, 96),
  seletor: px(512, 304, 128, 128),
  couro: px(2, 306, 252, 204),
  escama: px(258, 306, 252, 204),
  som: px(642, 306, 124, 124),
} as const;

const FONTE = '"Helvetica Neue", Arial, sans-serif';

export const atlasS5 = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 2013');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const em = (x: number, y: number, fazer: () => void) => {
      g.save();
      g.translate(x, y);
      fazer();
      g.restore();
    };
    const quadro = (x: number, y: number, l: number, a: number, r: number, cor: string | CanvasGradient) => {
      g.fillStyle = cor;
      g.beginPath();
      g.roundRect(x, y, l, a, r);
      g.fill();
    };
    // tela do meio: um mapa inventado, com a rota em azul
    em(0, 128, () => {
      g.beginPath();
      g.rect(0, 0, 320, 176);
      g.clip();
      g.fillStyle = '#1d2a2b';
      g.fillRect(0, 0, 320, 176);
      g.fillStyle = '#24423a';
      g.fillRect(196, 40, 90, 62);
      g.fillStyle = '#1f3a52';
      g.beginPath();
      [[0, 120], [70, 132], [130, 160], [150, 176], [0, 176]].forEach(([x, y]) => g.lineTo(x!, y!));
      g.fill();
      const rua = (l: number[][], cor: string, e: number) => {
        g.strokeStyle = cor;
        g.lineWidth = e;
        g.lineJoin = 'round';
        g.beginPath();
        l.forEach(([x, y]) => g.lineTo(x!, y!));
        g.stroke();
      };
      for (const x of [40, 96, 180, 296]) rua([[x, 0], [x + 14, 176]], '#5b6462', 4);
      for (const y of [58, 108, 150]) rua([[0, y], [320, y - 16]], '#5b6462', 4);
      rua([[0, 34], [120, 44], [240, 20], [320, 30]], '#b08a3e', 8);
      rua([[150, 176], [146, 100], [232, 88], [246, 22]], '#49a7e8', 8);
      g.fillStyle = '#f4f6f6';
      g.beginPath();
      [[147, 118], [158, 144], [147, 137], [136, 144]].forEach(([x, y]) => g.lineTo(x!, y!));
      g.fill();
      g.fillStyle = 'rgba(8,10,12,0.82)';
      g.fillRect(0, 0, 320, 24);
      g.fillRect(0, 152, 320, 24);
      g.fillStyle = '#e6eaea';
      g.font = `600 15px ${FONTE}`;
      g.fillText('18:42', 286, 13);
      g.fillText('27 °C', 30, 13);
      g.fillText('Rua das Vagas', 160, 13);
      g.fillText('60 m', 160, 165);
    });
    // fileiras de teclas estreitas
    em(320, 128, () => {
      g.fillStyle = '#17181a';
      g.fillRect(0, 0, 320, 80);
      g.font = `600 11px ${FONTE}`;
      const tecla = (x: number, y: number, l: number, t: string) => {
        const d = g.createLinearGradient(0, y, 0, y + 14);
        d.addColorStop(0, '#6d7275');
        d.addColorStop(1, '#34373a');
        quadro(x, y, l, 14, 3, d);
        g.fillStyle = '#b9bfc1';
        g.fillText(t, x + l / 2, y + 23);
      };
      ['RÁDIO', 'MÍDIA', 'ROTA', 'TEL', 'MENU'].forEach((t, i) => tecla(12 + i * 60, 5, 52, t));
      ['LISTA', 'BANDA', 'TOM', 'DISCO', 'SAIR'].forEach((t, i) => tecla(12 + i * 60, 42, 52, t));
    });
    // relógio de ponteiros em mostrador branco quadrado
    em(640, 128, () => {
      g.fillStyle = '#0c0d0e';
      g.fillRect(0, 0, 128, 128);
      quadro(8, 8, 112, 112, 14, '#e9e7e0');
      g.translate(64, 64);
      g.strokeStyle = '#17191b';
      for (let i = 0; i < 12; i++) {
        const a = (i * Math.PI) / 6;
        const r = 47 / Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a)), 0.86);
        g.lineWidth = i % 3 ? 3 : 7;
        g.beginPath();
        g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
        g.lineTo(Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8);
        g.stroke();
      }
      for (const [a, r, e] of [[Math.PI * 1.06, 28, 7], [Math.PI * 0.4, 42, 5]] as const) {
        g.lineWidth = e;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(Math.sin(a) * r, -Math.cos(a) * r);
        g.stroke();
      }
    });
    // temperaturas nos botões do ar
    ['21,5', '22,0'].forEach((t, i) =>
      em(320 + i * 96, 208, () => {
        g.fillStyle = '#060708';
        g.fillRect(0, 0, 96, 96);
        g.fillStyle = '#eef2f3';
        g.font = `600 34px ${FONTE}`;
        g.fillText(t, 48, 50);
      }),
    );
    // régua das marchas
    em(512, 208, () => {
      g.fillStyle = '#17191b';
      g.fillRect(0, 0, 64, 96);
      g.fillStyle = '#dfe3e4';
      g.font = `700 19px ${FONTE}`;
      ['P', 'R', 'N', 'D'].forEach((t, i) => g.fillText(t, 20, 15 + i * 22));
    });
    // seletor giratório do console
    em(512, 304, () => {
      g.fillStyle = '#141618';
      g.fillRect(0, 0, 128, 128);
      quadro(5, 5, 118, 118, 26, '#0b0c0d');
      g.strokeStyle = '#45494c';
      g.lineWidth = 2;
      for (const [x0, y0, x1, y1] of [[5, 64, 30, 64], [98, 64, 123, 64], [64, 5, 64, 30], [64, 98, 64, 123]] as const) {
        g.beginPath();
        g.moveTo(x0, y0);
        g.lineTo(x1, y1);
        g.stroke();
      }
      g.fillStyle = '#c3c9cb';
      g.font = `600 13px ${FONTE}`;
      for (const [t, x, y] of [['ROTA', 34, 22], ['SOM', 95, 22], ['TEL', 34, 107], ['MENU', 95, 107]] as const) g.fillText(t, x, y);
    });
    // couro em pulseira de relógio: elo largo no meio, elos curtos dos lados, fileiras desencontradas
    em(0, 304, () => {
      g.fillStyle = '#22150d';
      g.fillRect(0, 0, 256, 208);
      const gomo = (x: number, y: number, l: number, a: number) => {
        const d = g.createLinearGradient(0, y, 0, y + a);
        [[0, '#4b3222'], [0.16, '#7b553b'], [0.45, '#6d4a33'], [0.82, '#5a3c29'], [1, '#38241a']].forEach(([k, c]) => d.addColorStop(k as number, c as string));
        quadro(x + 1.5, y + 1.5, l - 3, a - 3, 6, d);
        const h = g.createLinearGradient(x, 0, x + l, 0);
        [[0, 0.42], [0.14, 0], [0.86, 0], [1, 0.42]].forEach(([k, o]) => h.addColorStop(k!, `rgba(24,14,8,${o})`));
        quadro(x + 1.5, y + 1.5, l - 3, a - 3, 6, h);
      };
      const F = 26;
      for (let i = -1; i < 8; i++) {
        gomo(82, i * F, 92, F);
        for (const x of [2, 214]) gomo(x, i * F, 40, F);
        for (const x of [42, 174]) gomo(x, i * F + F / 2, 40, F);
      }
    });
    // chapa metálica estampada em escamas
    em(256, 304, () => {
      g.beginPath();
      g.rect(0, 0, 256, 208);
      g.clip();
      g.fillStyle = '#3c4043';
      g.fillRect(0, 0, 256, 208);
      for (let j = -1; j < 14; j++)
        for (let i = -1; i < 17; i++) {
          const [x, y] = [i * 16 + (j % 2 ? 8 : 0) + 8, j * 16 + 8];
          const d = g.createRadialGradient(x - 3, y - 4, 1, x, y, 11);
          [[0, '#eef1f2'], [0.45, '#a4a9ac'], [1, '#474b4e']].forEach(([k, c]) => d.addColorStop(k as number, c as string));
          g.fillStyle = d;
          g.beginPath();
          [[x - 7.5, y], [x, y - 9], [x + 7.5, y], [x, y + 9]].forEach(([a, b]) => g.lineTo(a!, b!));
          g.fill();
        }
    });
    // tela furada do alto-falante
    em(640, 304, () => {
      g.fillStyle = '#202224';
      g.fillRect(0, 0, 128, 128);
      g.fillStyle = '#060607';
      for (let j = 0; j < 16; j++)
        for (let i = 0; i < 16; i++) {
          g.beginPath();
          g.arc(i * 8 + (j % 2 ? 6 : 2), j * 8 + 4, 2.1, 0, 7);
          g.fill();
        }
    });
  });

// ------------------------------------------------------------ quadro vivo

const L = 768;
/** Altura do quadro; abaixo dele, no mesmo desenho, fica a projeção na lâmina. */
const Q = 256;
const PROJ = { y: 264, l: 320, a: 104 };
const A = PROJ.y + PROJ.a;
/** As três janelas em pixels: contorno de cada uma, no sentido do relógio a partir de cima. */
export const VISORES = {
  esquerdo: [[30, 34], [238, 14], [238, 238], [12, 222]],
  meio: [[250, 12], [518, 12], [518, 244], [250, 244]],
  direito: [[530, 14], [738, 34], [756, 222], [530, 238]],
} as const;

const arco = (g: CanvasRenderingContext2D, x: number, y: number, r: number, de: number, ate: number, cor: string, e: number) => {
  g.strokeStyle = cor;
  g.lineWidth = e;
  g.beginPath();
  g.arc(x, y, r, de, ate);
  g.stroke();
};
const escala = (de: number, ate: number) => (k: number) => (Math.PI / 180) * (de + (ate - de) * k);

function giros(g: CanvasRenderingContext2D, rpm: number) {
  const a = escala(150, 372);
  const [x, y, r] = [130, 138, 88];
  arco(g, x, y, r, a(0), a(1), '#2b2f33', 14);
  arco(g, x, y, r, a(0.88), a(1), '#6d1510', 14);
  if (rpm > 0) arco(g, x, y, r, a(0), a(rpm / 7000), rpm > 6100 ? '#ff3a24' : '#e8edef', 14);
  g.fillStyle = '#e8edef';
  g.font = `600 19px ${FONTE}`;
  for (let i = 0; i <= 7; i++) {
    const q = a(i / 7);
    g.fillText(String(i), x + Math.cos(q) * (r - 25), y + Math.sin(q) * (r - 25));
  }
  g.fillStyle = '#8d9497';
  g.font = `500 15px ${FONTE}`;
  g.fillText('rpm x1000', x, 212);
}

function velocimetro(g: CanvasRenderingContext2D, kmh: number) {
  const a = escala(158, 382);
  const [x, y, r] = [384, 142, 118];
  g.fillStyle = '#e8edef';
  g.font = `600 20px ${FONTE}`;
  for (let i = 0; i <= 24; i++) {
    const q = a(i / 24);
    const grande = i % 4 === 0;
    g.strokeStyle = '#e8edef';
    g.lineWidth = grande ? 3.5 : 1.8;
    g.beginPath();
    g.moveTo(x + Math.cos(q) * r, y + Math.sin(q) * r);
    g.lineTo(x + Math.cos(q) * (r - (grande ? 13 : 8)), y + Math.sin(q) * (r - (grande ? 13 : 8)));
    g.stroke();
    if (grande) g.fillText(String(i * 10), x + Math.cos(q) * (r - 31), y + Math.sin(q) * (r - 28));
  }
  arco(g, x, y, r - 52, a(0), a(1), '#c4161c', 3);
  const q = a(limitar(kmh / 240));
  g.strokeStyle = '#ffffff';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(x - Math.cos(q) * 14, y - Math.sin(q) * 14);
  g.lineTo(x + Math.cos(q) * (r - 16), y + Math.sin(q) * (r - 16));
  g.stroke();
  g.fillStyle = '#1c1f22';
  g.beginPath();
  g.arc(x, y, 13, 0, 7);
  g.fill();
  g.fillStyle = '#ffffff';
  g.font = `700 52px ${FONTE}`;
  g.fillText(String(kmh), x, 208);
  g.fillStyle = '#8d9497';
  g.font = `500 15px ${FONTE}`;
  g.fillText('km/h', x + 78, 222);
}

function computador(g: CanvasRenderingContext2D, marcha: string, tanque: number) {
  g.fillStyle = '#ffffff';
  g.font = `700 74px ${FONTE}`;
  g.fillText(marcha.slice(0, 2), 602, 88);
  g.font = `600 17px ${FONTE}`;
  g.fillStyle = '#b9c0c3';
  g.fillText('AUTO', 602, 138);
  g.textAlign = 'left';
  g.fillText('27 °C', 664, 60);
  g.fillText('9,1 km/l', 664, 92);
  g.fillText('2013 km', 664, 124);
  g.textAlign = 'center';
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i < tanque ? '#e8edef' : '#2b2f33';
    g.fillRect(560 + i * 17, 172, 13, 18);
  }
  g.fillStyle = '#8d9497';
  g.fillText('0', 562, 208);
  g.fillText('1', 720, 208);
}

function projecao(g: CanvasRenderingContext2D, kmh: number, marcha: string) {
  g.clearRect(0, PROJ.y - 4, L, A - PROJ.y + 4);
  g.fillStyle = '#7fe3ff';
  g.font = `700 78px ${FONTE}`;
  g.fillText(String(kmh), 118, PROJ.y + 56);
  g.font = `600 24px ${FONTE}`;
  g.fillText('km/h', 214, PROJ.y + 76);
  g.fillStyle = '#ffffff';
  g.font = `700 44px ${FONTE}`;
  g.fillText(marcha.slice(0, 2), 284, PROJ.y + 40);
}

/** Tela de `l` x `a` metros no plano XY local da matriz, com a frente em +Z. */
export interface Tela {
  onde: Matrix4;
  l: number;
  a: number;
}

export function criarQuadro(quadro: Tela, lamina: Tela): PainelVivo {
  const g = new BufferGeometry();
  const pos: number[] = [];
  const uv: number[] = [];
  for (const [t, u1, v0, v1] of [[quadro, 1, 1 - Q / A, 1], [lamina, PROJ.l / L, 0, PROJ.a / A]] as const)
    for (const [x, y] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
      pos.push(...new Vector3((x * t.l) / 2, (y * t.a) / 2, 0).applyMatrix4(t.onde).toArray());
      uv.push(x < 0 ? 0 : u1, y < 0 ? v0 : v1);
    }
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 6, 4, 6, 7]);
  // o recorte por alfa deixa só os números da projeção no ar
  const material = new MeshBasicMaterial({ name: 'quadroVivo', color: '#dedede', transparent: true, alphaTest: 0.06 });
  const malha = new Mesh(g, material);
  if (typeof document === 'undefined') return { malha, definir: () => undefined };
  const tela = document.createElement('canvas');
  tela.width = L;
  tela.height = A;
  const c = tela.getContext('2d')!;
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const mapa = new CanvasTexture(tela);
  mapa.colorSpace = SRGBColorSpace;
  mapa.anisotropy = 8;
  material.map = mapa;
  let antes = '';
  return {
    malha,
    definir({ velocidade, rpm, marcha, combustivel = 0.75 }: LeituraPainel) {
      const kmh = Math.round(limitar(Math.abs(velocidade), 0, 299));
      const r = Math.round(limitar(rpm, 0, 7000) / 100) * 100;
      const tanque = Math.ceil(limitar(combustivel) * 10);
      const agora = `${kmh}|${r}|${marcha}|${tanque}`;
      if (agora === antes) return;
      antes = agora;
      c.fillStyle = '#08090b';
      c.fillRect(0, 0, L, Q);
      giros(c, r);
      velocimetro(c, kmh);
      computador(c, marcha, tanque);
      projecao(c, kmh, marcha);
      mapa.needsUpdate = true;
    },
  };
}
