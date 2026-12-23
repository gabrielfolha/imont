/** Placa, telas e mostradores parados (atlas) e o painel vivo: dois ponteiros e a tela colorida entre eles. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarPonteiros } from '../comum/ponteiros';
import { criarAtlas, desenharPlaca } from '../comum/materiais';
import { desenharHora } from '../comum/relogio-do-painel';

/** Janela em pixels do atlas de 1024 x 512 para UV. */
const janela = (x: number, y: number, l: number, a: number) => [x / 1024, 1 - (y + a) / 512, (x + l) / 1024, 1 - y / 512] as const;
export const JANELAS = {
  tela: janela(512, 0, 512, 296),
  ar: janela(0, 128, 512, 44),
  teclas: janela(0, 172, 512, 60),
  velocidade: janela(0, 240, 256, 256),
  giros: janela(256, 240, 256, 256),
  farois: janela(512, 304, 256, 64),
  volante: janela(768, 304, 128, 96),
};

const VMAX = 260;
const GMAX = 8;
const FONTE = '"Helvetica Neue", Arial, sans-serif';

export const atlasSterna = () =>
  criarAtlas((g) => {
    desenharPlaca(g, 'IMT 2018');
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const caixa = (x: number, y: number, l: number, a: number, cor: string, r = 0) => {
      g.fillStyle = cor;
      g.beginPath();
      g.roundRect(x, y, l, a, r);
      g.fill();
    };
    const texto = (t: string, x: number, y: number, tam: number, cor = '#d9dee0', peso = 500) => {
      g.fillStyle = cor;
      g.font = `${peso} ${tam}px ${FONTE}`;
      g.fillText(t, x, y);
    };

    // tela do centro: mapa com rota, hora e temperatura
    g.save();
    g.beginPath();
    g.rect(512, 0, 512, 296);
    g.clip();
    g.translate(512, 0);
    caixa(0, 0, 512, 296, '#0c1420');
    caixa(0, 34, 512, 262, '#15202b');
    const rua = (cor: string, l: number, ...p: number[]) => {
      g.strokeStyle = cor;
      g.lineWidth = l;
      g.lineJoin = g.lineCap = 'round';
      g.beginPath();
      for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
      g.stroke();
    };
    caixa(300, 60, 150, 90, '#1d3527', 18);
    caixa(20, 190, 110, 90, '#1b2f3f', 30);
    for (const p of [[0, 90, 180, 110, 512, 80], [0, 170, 230, 176, 512, 210], [60, 34, 90, 296], [170, 34, 176, 296], [470, 34, 440, 296], [300, 296, 330, 190, 420, 34]]) rua('#3a4957', 7, ...p);
    rua('#5a6b7a', 13, 0, 250, 200, 226, 512, 262);
    rua('#2f9bff', 9, 250, 296, 250, 232, 262, 176, 330, 178, 372, 104);
    g.fillStyle = '#ffffff';
    g.beginPath();
    g.moveTo(250, 214);
    g.lineTo(264, 246);
    g.lineTo(250, 238);
    g.lineTo(236, 246);
    g.fill();
    caixa(0, 0, 512, 34, '#080d14');
    g.fillStyle = '#f1f4f5';
    g.font = `600 21px ${FONTE}`;
    desenharHora(g, 466, 18);
    texto('27 °C', 392, 18, 18);
    texto('Rua das Acácias', 100, 18, 18);
    caixa(16, 52, 116, 56, '#0a1119', 8);
    texto('350 m', 86, 80, 22, '#ffffff', 600);
    rua('#ffffff', 5, 34, 94, 34, 74, 48, 74);
    g.restore();

    // ar: fileira de teclas finas com os números da temperatura
    caixa(0, 128, 512, 44, '#0d0e10');
    ['AUTO', '22°', '-', 'FAN', '+', 'A/C', '22°', 'OFF'].forEach((t, i) => {
      caixa(6 + i * 63, 133, 59, 34, '#191b1e', 3);
      texto(t, 35.5 + i * 63, 151, 15, t.includes('°') ? '#ff8d55' : '#ced4d6', 600);
      g.fillStyle = '#7d8488';
      g.fillRect(6 + i * 63, 133, 59, 1.5);
    });
    // teclas do som e das assistências, com o pisca-alerta no meio
    caixa(0, 172, 512, 60, '#0b0c0e');
    ['NAV', 'SOM', 'TEL', 'CAR', '', 'ECO', 'P', 'MUDO', 'LIGA'].forEach((t, i) => {
      caixa(8 + i * 56, 180, 48, 44, i === 4 ? '#2a0f0f' : '#17191b', 5);
      if (t) texto(t, 32 + i * 56, 203, 14, '#c3c9cb', 600);
      else {
        g.strokeStyle = '#ff4a3a';
        g.lineWidth = 3.5;
        g.beginPath();
        g.moveTo(32 + i * 56, 190);
        g.lineTo(44 + i * 56, 212);
        g.lineTo(20 + i * 56, 212);
        g.closePath();
        g.stroke();
      }
    });

    // mostradores: fundo quase preto, traços brancos e aro interno azulado
    const mostrador = (x: number, n: number, rotulo: (i: number) => string, cada: number, unidade: string, vermelhoDe: number) => {
      g.save();
      g.translate(x + 128, 240 + 128);
      caixa(-128, -128, 256, 256, '#060708');
      const fundoG = g.createRadialGradient(0, 0, 30, 0, 0, 126);
      fundoG.addColorStop(0, '#1b1e22');
      fundoG.addColorStop(0.62, '#0c0e10');
      fundoG.addColorStop(1, '#060708');
      g.fillStyle = fundoG;
      g.beginPath();
      g.arc(0, 0, 126, 0, 7);
      g.fill();
      g.strokeStyle = '#3f6f9c';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(0, 0, 70, Math.PI * 0.78, Math.PI * 2.22);
      g.stroke();
      for (let i = 0; i <= n; i++) {
        const a = Math.PI * (0.78 + (1.44 * i) / n);
        const grande = i % cada === 0;
        const [c, s] = [Math.cos(a), Math.sin(a)];
        g.strokeStyle = i / n >= vermelhoDe ? '#ff4630' : '#eef2f3';
        g.lineWidth = grande ? 4 : 2;
        g.beginPath();
        g.moveTo(c * 121, s * 121);
        g.lineTo(c * (grande ? 104 : 111), s * (grande ? 104 : 111));
        g.stroke();
        if (grande) texto(rotulo(i), c * 87, s * 87, 19, '#f4f7f8', 600);
      }
      texto(unidade, 0, 92, 15, '#9aa4aa');
      g.fillStyle = '#17191b';
      g.beginPath();
      g.arc(0, 0, 17, 0, 7);
      g.fill();
      g.restore();
    };
    mostrador(0, 26, (i) => String(i * 10), 2, 'km/h', 2);
    mostrador(256, 32, (i) => String(i / 4), 4, 'x1000 rpm', 0.79);

    // comando dos faróis, à esquerda do volante
    caixa(512, 304, 256, 64, '#0d0e10');
    ['0', 'AUTO', 'LUZ', 'NEB'].forEach((t, i) => {
      caixa(520 + i * 62, 310, 56, 52, '#1a1c1f', 5);
      texto(t, 548 + i * 62, 337, 15, i === 1 ? '#6fd08a' : '#c9cfd1', 600);
    });
    // teclas do volante
    caixa(768, 304, 128, 96, '#101113');
    ['<', '+', '>', 'OK', '-', 'TEL'].forEach((t, i) => {
      caixa(772 + (i % 3) * 42, 309 + (i > 2 ? 45 : 0), 38, 40, '#1e2124', 4);
      texto(t, 791 + (i % 3) * 42, 330 + (i > 2 ? 45 : 0), 17, '#dfe4e6', 600);
    });
  });

const L = 192;
const A = 256;
function tela(g: CanvasRenderingContext2D, kmh: number, marcha: string, tanque: number) {
  const f = g.createLinearGradient(0, 0, 0, A);
  f.addColorStop(0, '#071019');
  f.addColorStop(0.55, '#0f3350');
  f.addColorStop(1, '#0a1c2c');
  g.fillStyle = f;
  g.fillRect(0, 0, L, A);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillStyle = '#eef6fb';
  g.font = `700 78px ${FONTE}`;
  g.fillText(String(kmh), L / 2, 104);
  g.font = `500 21px ${FONTE}`;
  g.fillStyle = '#9fc3dc';
  g.fillText('km/h', L / 2, 154);
  g.fillStyle = '#3c7fae';
  g.fillRect(20, 44, L - 40, 2);
  g.fillRect(20, 184, L - 40, 2);
  // marchas, com a atual acesa
  const lista = ['P', 'R', 'N', 'D'];
  const atual = lista.includes(marcha) ? marcha : 'D';
  lista.forEach((t, i) => {
    const aceso = t === atual;
    g.font = `${aceso ? 700 : 500} ${aceso ? 32 : 22}px ${FONTE}`;
    g.fillStyle = aceso ? '#ffffff' : '#5d7f97';
    g.fillText(t === 'D' && aceso && marcha !== 'D' ? `D${marcha}` : t, 36 + i * 40, 218);
  });
  g.font = `500 18px ${FONTE}`;
  g.fillStyle = '#cfe0ea';
  g.fillText('2018 km', L / 2, 24);
  // combustível, na faixa de baixo
  g.font = `600 14px ${FONTE}`;
  g.fillText('C', 22, 243);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i < tanque ? '#cfe0ea' : '#24465e';
    g.fillRect(36 + i * 17, 239, 14, 8);
  }
}

/** Quadro: matriz do plano (X para a direita do motorista, Z para ele), centros dos mostradores e tamanho da tela. */
export function criarPainelVivo(quadro: Matrix4, lado: number, raio: number, l: number, a: number): PainelVivo {
  const g = new BufferGeometry();
  const cantos = [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const;
  g.setAttribute('position', new BufferAttribute(new Float32Array(cantos.flatMap(([x, y]) => new Vector3((x * l) / 2, (y * a) / 2, 0.002).applyMatrix4(quadro).toArray())), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(cantos.flatMap(([x, y]) => [(x + 1) / 2, (y + 1) / 2])), 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  const material = new MeshBasicMaterial({ name: 'telaDoQuadro', color: '#dcdcdc' });
  const malha = new Mesh(g, material);
  const ponteiros = criarPonteiros(quadro.clone().multiply(new Matrix4().makeTranslation(0, 0, 0.004)), [
    { centro: [-lado, 0], raio, ler: (q) => Math.abs(q.velocidade) / VMAX },
    { centro: [lado, 0], raio, ler: (q) => q.rpm / 1000 / GMAX },
  ]);
  ponteiros.malha.name = 'ponteiros';
  malha.add(ponteiros.malha);
  let c: CanvasRenderingContext2D | null = null;
  let mapa: CanvasTexture | null = null;
  if (typeof document !== 'undefined') {
    const t = document.createElement('canvas');
    t.width = L;
    t.height = A;
    c = t.getContext('2d')!;
    mapa = new CanvasTexture(t);
    mapa.colorSpace = SRGBColorSpace;
    mapa.anisotropy = 8;
    material.map = mapa;
  }
  let antes = '';
  return {
    malha,
    definir(q: LeituraPainel) {
      ponteiros.definir(q);
      const kmh = Math.round(limitar(Math.abs(q.velocidade), 0, 299));
      const tanque = Math.ceil(limitar(q.combustivel ?? 0.75) * 8);
      const agora = `${kmh}|${q.marcha}|${tanque}`;
      if (!c || !mapa || agora === antes) return;
      antes = agora;
      tela(c, kmh, q.marcha, tanque);
      mapa.needsUpdate = true;
    },
  };
}
