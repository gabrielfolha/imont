/** Placa, tela, relógio e couro (atlas parado) e o quadro de três janelas com a lâmina de projeção, redesenhado só quando a leitura muda. */
import { BufferAttribute, BufferGeometry, CanvasTexture, Matrix4, Mesh, MeshBasicMaterial, SRGBColorSpace, Vector3 } from 'three';
import type { LeituraPainel } from '../tipos';
import { limitar } from '../comum/malha';
import type { PainelVivo } from '../comum/montagem';
import { criarAtlas, criarAtlasCompleto, desenharPlaca } from '../comum/materiais';

/** Recorte do atlas de 1024 x 1024, de pixels para UV, com meio pixel de folga. */
const px = (x: number, y: number, l: number, a: number) => [(x + 0.5) / 1024, 1 - (y + a - 0.5) / 1024, (x + l - 0.5) / 1024, 1 - (y + 0.5) / 1024] as const;
export type Janela = ReturnType<typeof px>;
const CELULA = {
  tela: [512, 0, 384, 224],
  relogio: [900, 0, 124, 224],
  partida: [512, 228, 128, 104],
  visor: [644, 228, 248, 44],
  barraLuz: [644, 276, 160, 56],
  tempE: [512, 336, 96, 96],
  tempD: [610, 336, 96, 96],
  volume: [708, 336, 128, 128],
  ar: [838, 336, 128, 128],
  seletor: [0, 258, 252, 252],
  cambio: [256, 258, 72, 200],
  lente: [332, 258, 96, 96],
  som: [332, 358, 128, 128],
  fendas: [432, 258, 72, 96],
  brasa: [900, 228, 60, 40],
  escama: [0, 514, 252, 252],
  couro: [256, 514, 252, 340],
  escovado: [0, 770, 252, 180],
  costura: [0, 960, 1024, 14],
  costuraClara: [0, 980, 1024, 14],
  radio: [512, 664, 512, 184],
} as const;
type Celula = keyof typeof CELULA;
export const JANELAS = Object.fromEntries(Object.entries(CELULA).map(([k, [x, y, l, a]]) => [k, px(x, y, l, a)])) as Record<Celula, Janela>;

/** Símbolos das teclas, em quadradinhos de 62 pixels. */
const SIMBOLOS = [
  'cortinaE', 'cortinaD', 'cortinaT', 'projSobe', 'projLuz', 'luzTeto', 'sos', 'ajuda',
  'baixo', 'lampada', 'vidroDE', 'vidroDD', 'vidroTE', 'vidroTD', 'crianca', 'trava',
  'freioP', 'triangulo', 'auto', 'frio', 'vidroQuente', 'recircula', 'duplo', 'ventilador',
] as const;
export type Simbolo = (typeof SIMBOLOS)[number];
const lugar = (i: number): [number, number] => [512 + (i % 8) * 64, 468 + Math.floor(i / 8) * 64];
export const ICONES = Object.fromEntries(SIMBOLOS.map((s, i) => [s, px(...lugar(i), 62, 62)])) as Record<Simbolo, Janela>;

const FONTE = '"Helvetica Neue", Arial, sans-serif';
type G = CanvasRenderingContext2D;
const BRASA = '#f0705a';
const GELO = '#efe7de';

/** Versão parada: do atlas ela só usa a placa. */
export const atlasParado = () => criarAtlas((g) => desenharPlaca(g, 'IMT 2013'));
export const atlasS5 = () => criarAtlasCompleto(1024, { cor: (g) => pintar(g, false), acabamento: pintarAcabamento, luz: (g) => pintar(g, true) });

const traco = (g: G, pts: readonly (readonly number[])[], fecha = false) => {
  g.beginPath();
  pts.forEach(([x, y]) => g.lineTo(x!, y!));
  if (fecha) g.closePath();
};
const bloco = (g: G, x: number, y: number, l: number, a: number, r: number, cor: string | CanvasGradient) => {
  g.fillStyle = cor;
  g.beginPath();
  g.roundRect(x, y, l, a, r);
  g.fill();
};
const degrade = (g: G, x0: number, y0: number, x1: number, y1: number, cores: readonly (readonly [number, string])[]) => {
  const d = g.createLinearGradient(x0, y0, x1, y1);
  for (const [k, c] of cores) d.addColorStop(k, c);
  return d;
};

/** Tudo o que tem estampa. Com `luz`, só o que acende, sobre preto. */
function pintar(g: G, luz: boolean) {
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const em = (k: Celula, fazer: (l: number, a: number) => void) => {
    const [x, y, l, a] = CELULA[k];
    g.save();
    g.beginPath();
    g.rect(x, y, l, a);
    g.clip();
    g.translate(x, y);
    fazer(l, a);
    g.restore();
  };
  const fundo = (cor: string) => (l: number, a: number) => {
    if (luz) return;
    g.fillStyle = cor;
    g.fillRect(0, 0, l, a);
  };
  if (!luz) {
    g.save();
    g.scale(1, 2);
    desenharPlaca(g, 'IMT 2013');
    g.restore();
  }
  em('tela', (l, a) => mapa(g, l, a));
  em('relogio', (l, a) => relogio(g, l, a, luz));
  em('partida', (l, a) => {
    fundo('#383330')(l, a);
    g.fillStyle = GELO;
    g.font = `600 27px ${FONTE}`;
    g.fillText('LIGA', l / 2, 44);
    g.font = `500 17px ${FONTE}`;
    g.fillText('DESLIGA', l / 2, 70);
  });
  em('brasa', (l, a) => {
    g.fillStyle = luz ? '#b01238' : '#c4163f';
    g.fillRect(0, 0, l, a);
  });
  em('visor', (l, a) => {
    fundo('#0b0707')(l, a);
    // cinco bonequinhos de cinto, dois acesos
    for (let i = 0; i < 5; i++) {
      const x = 34 + i * 45;
      g.strokeStyle = i < 2 ? '#ff4a35' : luz ? '#000000' : '#33201d';
      g.fillStyle = g.strokeStyle;
      g.lineWidth = 3.4;
      g.beginPath();
      g.arc(x, 11, 5, 0, 7);
      g.fill();
      traco(g, [[x - 9, 38], [x - 8, 21], [x + 8, 21], [x + 9, 38]]);
      g.stroke();
      traco(g, [[x + 7, 22], [x - 7, 37]]);
      g.stroke();
    }
  });
  em('barraLuz', (l, a) => {
    fundo('#4a3b31')(l, a);
    for (const [i, x] of [l * 0.17, l * 0.5, l * 0.83].entries()) lampada(g, x, a / 2, i === 1 ? 13 : 9, GELO);
  });
  for (const [k, t] of [['tempE', '21,5'], ['tempD', '22,0']] as const)
    em(k, (l, a) => {
      fundo('#050506')(l, a);
      const [int, dec] = t.split(',') as [string, string];
      g.fillStyle = '#f4f8fa';
      g.font = `500 40px ${FONTE}`;
      g.fillText(int, l / 2 - 8, a / 2 + 1);
      g.font = `500 24px ${FONTE}`;
      g.fillText(dec, l / 2 + 24, a / 2 + 7);
    });
  // tampo dos dois botões maiores, partido em três teclas
  for (const k of ['volume', 'ar'] as const)
    em(k, (l, a) => {
      fundo('#211f1f')(l, a);
      const c = l / 2;
      if (!luz) {
        g.strokeStyle = '#080808';
        g.lineWidth = 4;
        for (const q of [-Math.PI / 2, Math.PI / 6, (Math.PI * 5) / 6]) {
          traco(g, [[c, c], [c + Math.cos(q) * c, c + Math.sin(q) * c]]);
          g.stroke();
        }
      }
      g.strokeStyle = g.fillStyle = GELO;
      g.lineWidth = 3;
      if (k === 'volume') {
        g.beginPath();
        g.arc(c + 26, c - 18, 9, -1.1, 4.2);
        g.stroke();
        traco(g, [[c + 26, c - 31], [c + 26, c - 19]]);
        g.stroke();
        traco(g, [[c - 34, c - 22], [c - 28, c - 22], [c - 20, c - 30], [c - 20, c - 6], [c - 28, c - 14], [c - 34, c - 14]], true);
        g.fill();
        g.font = `600 16px ${FONTE}`;
        g.fillText('FONTE', c, c + 34);
      } else {
        ventilador(g, c - 27, c - 18, 13);
        g.font = `600 17px ${FONTE}`;
        g.fillText('A/C', c + 28, c - 17);
        g.fillText('AUTO', c, c + 34);
      }
    });
  em('radio', (l, a) => radio(g, l, a, luz));
  em('seletor', (l, a) => seletor(g, l, a, luz));
  em('cambio', (l, a) => {
    fundo('#292725')(l, a);
    g.font = `600 27px ${FONTE}`;
    ['P', 'R', 'N', 'D', 'M'].forEach((t, i) => {
      g.fillStyle = t === 'D' ? '#ff5a45' : GELO;
      g.fillText(t, l / 2, 22 + i * 39);
    });
  });
  em('lente', (l, a) => {
    if (luz) return;
    g.fillStyle = degrade(g, 0, 0, l, a, [[0, '#e9e4dc'], [0.5, '#a9a39c'], [1, '#d8d2ca']]);
    g.fillRect(0, 0, l, a);
    g.strokeStyle = 'rgba(90,84,78,0.35)';
    g.lineWidth = 2;
    for (let i = 4; i < l; i += 8) {
      traco(g, [[i, 0], [i, a]]);
      g.stroke();
    }
  });
  SIMBOLOS.forEach((s, i) => {
    g.save();
    g.translate(...lugar(i));
    g.beginPath();
    g.rect(0, 0, 62, 62);
    g.clip();
    if (!luz) {
      g.fillStyle = s === 'sos' ? '#b8180f' : s === 'triangulo' ? '#b3160f' : '#292725';
      g.fillRect(0, 0, 62, 62);
    } else if (s === 'sos' || s === 'triangulo') {
      g.fillStyle = '#4a0a06';
      g.fillRect(0, 0, 62, 62);
    }
    g.translate(31, 31);
    simbolo(g, s);
    g.restore();
  });
  if (luz) return;
  em('som', (l, a) => tela(g, l, a));
  em('fendas', (l, a) => {
    fundo('#625b54')(l, a);
    for (let i = 0; i < 6; i++) bloco(g, 10, 8 + i * 14.5, l - 20, 6, 2, '#0a0a0a');
  });
  em('escama', (l, a) => escamas(g, l, a));
  em('couro', (l, a) => couro(g, l, a));
  em('escovado', (l, a) => {
    g.fillStyle = '#c6c3be';
    g.fillRect(0, 0, l, a);
    // riscos finos e irregulares no sentido do comprimento
    for (let y = 0; y < a; y++) {
      const k = Math.sin(y * 12.9898) * 43758.5453;
      const r = k - Math.floor(k);
      g.fillStyle = r > 0.5 ? `rgba(255,250,244,${(r - 0.5) * 0.36})` : `rgba(40,34,28,${(0.5 - r) * 0.34})`;
      g.fillRect(0, y, l, 1);
    }
  });
  for (const [k, base, ponto, sombra] of [['costura', '#3b3939', '#8d8781', '#1f1e1e'], ['costuraClara', '#7a4d2d', '#d9b48c', '#3d2514']] as const)
    em(k, (l, a) => {
      g.fillStyle = base;
      g.fillRect(0, 0, l, a);
      g.fillStyle = sombra;
      g.fillRect(0, a / 2 - 1.5, l, 3);
      for (let x = 0; x < l; x += 16) for (const y of [2.6, a - 5.4]) bloco(g, x + 2, y, 11, 2.8, 1.4, ponto);
    });
}

/** Tela do meio: um mapa inventado, com a rota em azul. */
function mapa(g: G, l: number, a: number) {
  g.fillStyle = '#9fb8a0';
  g.fillRect(0, 0, l, a);
  g.fillStyle = '#83a886';
  g.fillRect(232, 46, 112, 84);
  g.fillStyle = '#4b7cae';
  traco(g, [[0, 140], [80, 154], [150, 196], [176, a], [0, a]], true);
  g.fill();
  const rua = (p: number[][], cor: string, e: number) => {
    g.strokeStyle = cor;
    g.lineWidth = e;
    traco(g, p);
    g.stroke();
  };
  for (const x of [48, 116, 216, 356]) rua([[x, 0], [x + 17, a]], '#e9e6da', 5);
  for (const y of [74, 138, 192]) rua([[0, y], [l, y - 20]], '#e9e6da', 5);
  rua([[0, 44], [144, 56], [288, 26], [l, 38]], '#e0a23c', 9);
  rua([[180, a], [175, 128], [278, 112], [295, 28]], '#1f6fd0', 9);
  g.fillStyle = '#c4161c';
  traco(g, [[177, 150], [190, 182], [177, 173], [164, 182]], true);
  g.fill();
  g.fillStyle = 'rgba(10,12,16,0.86)';
  g.fillRect(0, 0, l, 30);
  g.fillRect(0, a - 32, l, 32);
  g.fillStyle = '#eef2f2';
  g.font = `600 19px ${FONTE}`;
  g.fillText('10:10', l - 38, 16);
  g.fillText('27 °C', 38, 16);
  g.fillText('Rua das Vagas', l / 2, 16);
  g.fillText('vire em 60 m', l / 2, a - 15);
}

/** Relógio de ponteiros em pé: tecido escuro dos lados, faixa funda no meio, 12 e 6 em janelas pretas e só quatro números grandes. */
function relogio(g: G, l: number, a: number, luz: boolean) {
  const [cx, cy] = [l / 2, a / 2];
  if (!luz) {
    g.fillStyle = '#33261d';
    g.fillRect(0, 0, l, a);
    g.fillStyle = '#1d1510';
    for (let y = 0; y < a; y += 6) for (let x = (y / 6) % 2 ? 0 : 3; x < l; x += 6) g.fillRect(x, y, 3, 3);
    g.fillStyle = degrade(g, cx - 24, 0, cx + 24, 0, [[0, '#080605'], [0.35, '#1c1512'], [0.65, '#1c1512'], [1, '#080605']]);
    g.fillRect(cx - 24, 0, 48, a);
    bloco(g, cx - 27, 6, 54, 46, 5, '#030303');
    bloco(g, cx - 27, a - 52, 54, 46, 5, '#030303');
    // tracinhos no lugar das outras horas
    g.fillStyle = '#c9bfb4';
    for (const y of [48, 80, 144, 176]) for (const x of [5, l - 21]) g.fillRect(x, y - 1.5, 16, 3);
  }
  g.globalAlpha = luz ? 0.6 : 1;
  g.fillStyle = '#ffffff';
  g.font = `700 42px ${FONTE}`;
  g.fillText('12', cx, 31);
  g.fillText('6', cx, a - 28);
  g.font = `700 36px ${FONTE}`;
  g.fillText('3', l - 16, cy + 2);
  g.fillText('9', 16, cy + 2);
  g.globalAlpha = luz ? 0.35 : 1;
  g.fillStyle = '#f1eeea';
  for (const [q, r, e] of [[-1.0, 36, 8.5], [0.72, 56, 7]] as const) {
    const [s, c] = [Math.sin(q), -Math.cos(q)];
    traco(g, [[cx - c * e, cy + s * e], [cx + s * r - c * 2.4, cy + c * r + s * 2.4], [cx + s * r + c * 2.4, cy + c * r - s * 2.4], [cx + c * e, cy - s * e]], true);
    g.fill();
  }
  g.globalAlpha = 1;
  if (luz) return;
  g.fillStyle = '#9d9790';
  traco(g, [[cx - 12, cy + 2], [cx, cy - 7], [cx + 12, cy + 2], [cx, cy + 14]], true);
  g.fill();
}

/** Frente do rádio: letreiros, o rasgo do disco e a linha que separa o ar. As teclas são malha por cima. */
function radio(g: G, l: number, a: number, luz: boolean) {
  if (!luz) {
    g.fillStyle = '#4a4540';
    g.fillRect(0, 0, l, a);
    bloco(g, 118, 44, 300, 9, 3, '#060606');
    g.strokeStyle = 'rgba(20,18,17,0.8)';
    g.lineWidth = 2;
    traco(g, [[0, 38], [l, 36]]);
    g.stroke();
  }
  g.fillStyle = luz ? '#a8503f' : '#cfc7be';
  g.font = `600 11px ${FONTE}`;
  for (let i = 0; i < 6; i++) g.fillText(String(i + 1), 150 + i * 44, 8);
  for (const [i, t] of ['TRÂNSITO', 'SAI', 'BANDA', 'LISTA', 'FONTE'].entries()) g.fillText(t, 455, 8 + i * 35);
  for (const [t, x, y] of [['CIMA', 270, 78], ['VOLTA', 214, 112], ['MUDO', 270, 112], ['AVANÇA', 326, 112], ['BAIXO', 270, 146], ['SAIR', 134, 112]] as const) g.fillText(t, x, y);
}

/** Teclado em volta do seletor giratório: moldura cromada em oito lados e oito teclas. */
function seletor(g: G, l: number, a: number, luz: boolean) {
  const c = l / 2;
  if (!luz) {
    g.fillStyle = '#4b4743';
    g.fillRect(0, 0, l, a);
    bloco(g, 6, 6, l - 12, a - 12, 34, '#191817');
    bloco(g, 10, 10, l - 20, a - 20, 30, '#383533');
    g.strokeStyle = '#121110';
    g.lineWidth = 5;
    traco(g, [[c, a * 0.76], [c, a - 12]]);
    g.stroke();
    traco(g, [[12, c + 6], [66, c + 6]]);
    g.stroke();
    traco(g, [[l - 12, c + 6], [l - 66, c + 6]]);
    g.stroke();
    // o contorno claro que separa a coroa de teclas das de cima e das de baixo
    for (const [cor, e] of [['#0f0e0d', 9], ['#dcd7d1', 4.5]] as const) {
      g.strokeStyle = cor;
      g.lineWidth = e;
      traco(g, [[16, 66], [70, 58], [92, 18], [l - 92, 18], [l - 70, 58], [l - 16, 66], [l - 14, a * 0.7], [l - 76, a * 0.74], [c, a * 0.78], [76, a * 0.74], [14, a * 0.7]], true);
      g.stroke();
    }
  }
  g.font = `600 15px ${FONTE}`;
  g.fillStyle = GELO;
  for (const [t, x, y] of [['SAIR', c, 44], ['ROTA', 40, 98], ['RÁDIO', 42, 152], ['MÍDIA', l - 42, 98], ['AGENDA', l - 44, 152], ['AJUSTE', 70, a - 32], ['MENU', l - 70, a - 32]] as const) g.fillText(t, x, y);
  // atender e desligar
  g.lineWidth = 6;
  g.lineCap = 'round';
  for (const [x, cor, d] of [[46, '#38c06a', 1], [l - 46, '#e2483a', -1]] as const) {
    g.strokeStyle = cor;
    traco(g, [[x - 11 * d, 44], [x - 6 * d, 34], [x + 8 * d, 28]]);
    g.stroke();
  }
  g.lineCap = 'butt';
}

function lampada(g: G, x: number, y: number, r: number, cor: string) {
  g.strokeStyle = cor;
  g.lineWidth = 2.6;
  g.beginPath();
  g.arc(x, y, r * 0.5, 0, 7);
  g.stroke();
  for (let i = 0; i < 8; i++) {
    const q = (i * Math.PI) / 4;
    traco(g, [[x + Math.cos(q) * r * 0.75, y + Math.sin(q) * r * 0.75], [x + Math.cos(q) * r * 1.1, y + Math.sin(q) * r * 1.1]]);
    g.stroke();
  }
}
function ventilador(g: G, x: number, y: number, r: number) {
  for (let i = 0; i < 3; i++) {
    const q = (i * 2 * Math.PI) / 3 - 0.5;
    g.beginPath();
    g.ellipse(x + Math.cos(q) * r * 0.55, y + Math.sin(q) * r * 0.55, r * 0.55, r * 0.3, q + 0.5, 0, 7);
    g.fill();
  }
}

/** Acabamento de cada estampa, no padrão do material: verde é a aspereza, azul é o metal. */
function pintarAcabamento(g: G) {
  const area = (k: Celula, aspereza: number, metal: number) => {
    g.fillStyle = `rgb(255,${Math.round(aspereza * 255)},${Math.round(metal * 255)})`;
    const [x, y, l, a] = CELULA[k];
    g.fillRect(x, y, l, a);
  };
  area('tela', 0.16, 0);
  area('relogio', 0.2, 0);
  area('partida', 0.45, 0.1);
  area('visor', 0.14, 0);
  area('barraLuz', 0.25, 0);
  area('tempE', 0.14, 0);
  area('tempD', 0.14, 0);
  area('cambio', 0.86, 0);
  area('lente', 0.22, 0);
  area('som', 0.8, 0);
  area('fendas', 0.96, 0);
  area('escama', 0.34, 0.85);
  area('escovado', 0.32, 0.82);
  area('couro', 0.54, 0);
  area('costura', 0.75, 0);
  area('costuraClara', 0.56, 0);
  area('radio', 0.38, 0.55);
  area('seletor', 0.5, 0.15);
}

/** Um símbolo de tecla em volta de (0, 0). */
function simbolo(g: G, s: Simbolo) {
  const noConsole = s.startsWith('vidro') || s === 'crianca' || s === 'trava' || s === 'freioP';
  const cor = s === 'sos' || s === 'triangulo' ? '#ffffff' : noConsole ? BRASA : GELO;
  g.strokeStyle = g.fillStyle = cor;
  g.lineWidth = 3.6;
  const seta = (y: number, d: number) => {
    traco(g, [[-7, y], [7, y], [0, y + 8 * d]], true);
    g.fill();
  };
  const linha = (pts: number[][], fecha = false) => {
    traco(g, pts, fecha);
    g.stroke();
  };
  switch (s) {
    case 'cortinaE':
    case 'cortinaD':
    case 'cortinaT': {
      // carro visto de cima com o vão do teto cheio
      g.beginPath();
      g.roundRect(-15, -23, 30, 46, 9);
      g.stroke();
      const v = { cortinaE: [-10, -13, 8, 14], cortinaD: [2, -13, 8, 14], cortinaT: [-10, 5, 20, 11] }[s];
      g.fillRect(v[0]!, v[1]!, v[2]!, v[3]!);
      break;
    }
    case 'projSobe':
      linha([[-20, 18], [20, 18], [15, -4], [-15, -4]], true);
      seta(-10, -1);
      break;
    case 'projLuz':
      linha([[-22, 14], [6, 14], [2, -8], [-18, -8]], true);
      lampada(g, 17, -10, 9, cor);
      break;
    case 'luzTeto':
      lampada(g, 0, 0, 17, cor);
      break;
    case 'sos':
      g.font = `700 25px ${FONTE}`;
      g.fillText('SOS', 0, 1);
      break;
    case 'ajuda':
      g.lineWidth = 7;
      linha([[-14, 14], [4, -4]]);
      g.lineWidth = 5;
      g.beginPath();
      g.arc(9, -9, 9, -0.2, 4.9);
      g.stroke();
      break;
    case 'baixo':
      seta(-5, 1);
      break;
    case 'lampada':
      lampada(g, 0, 0, 13, cor);
      break;
    case 'vidroDE':
    case 'vidroDD':
    case 'vidroTE':
    case 'vidroTD': {
      const d = s.endsWith('E') ? 1 : -1;
      const tras = s[5] === 'T';
      linha(tras ? [[-17, 15], [-17, -13], [8 * d + 4, -13], [17, 15]] : [[-17 * d, 15], [-17 * d, -13], [2 * d, -13], [17 * d, 2], [17 * d, 15]], true);
      linha([[-17, 3], [17, 3]]);
      break;
    }
    case 'crianca':
      g.beginPath();
      g.arc(-6, -12, 6, 0, 7);
      g.fill();
      linha([[-6, -4], [-6, 14], [8, 14], [12, 22]]);
      linha([[-20, 20], [20, -20]]);
      break;
    case 'trava':
      g.fillRect(-12, -2, 24, 18);
      g.beginPath();
      g.arc(0, -3, 8, Math.PI, 0);
      g.stroke();
      break;
    case 'freioP':
      g.beginPath();
      g.arc(0, 0, 15, 0, 7);
      g.stroke();
      g.font = `700 22px ${FONTE}`;
      g.fillText('P', 1, 1);
      for (const q of [0, Math.PI]) {
        g.beginPath();
        g.arc(0, 0, 23, q - 0.7, q + 0.7);
        g.stroke();
      }
      break;
    case 'triangulo':
      linha([[0, -17], [19, 15], [-19, 15]], true);
      break;
    case 'auto':
    case 'frio':
    case 'duplo':
      g.font = `600 19px ${FONTE}`;
      g.fillText({ auto: 'AUTO', frio: 'A/C', duplo: 'DUPLO' }[s], 0, 0);
      break;
    case 'vidroQuente':
      linha([[-20, 14], [-15, -14], [15, -14], [20, 14]], true);
      for (const x of [-7, 1, 9]) linha([[x - 2, 10], [x + 2, 3], [x - 2, -3], [x + 2, -9]]);
      break;
    case 'recircula':
      linha([[-20, 12], [-16, -2], [-8, -12], [10, -12], [20, 0], [20, 12]], true);
      linha([[-6, 6], [6, 6], [6, -3]]);
      break;
    case 'ventilador':
      ventilador(g, 0, 0, 18);
      break;
  }
}

/** Tela furada do alto-falante. */
function tela(g: G, l: number, a: number) {
  g.fillStyle = '#2c2a2a';
  g.fillRect(0, 0, l, a);
  g.fillStyle = '#070707';
  for (let y = 0; y < a; y += 7)
    for (let x = (y / 7) % 2 ? 4 : 0; x < l; x += 8) {
      g.beginPath();
      g.arc(x + 2, y + 3, 2, 0, 7);
      g.fill();
    }
}

/** Chapa metálica estampada em losangos. */
function escamas(g: G, l: number, a: number) {
  g.fillStyle = '#4b4743';
  g.fillRect(0, 0, l, a);
  for (let j = -1; j < a / 14 + 1; j++)
    for (let i = -1; i < l / 14 + 1; i++) {
      const [x, y] = [i * 14 + (j % 2 ? 7 : 0) + 7, j * 14 + 7];
      const d = g.createRadialGradient(x - 2.5, y - 3.5, 0.8, x, y, 9.5);
      for (const [k, c] of [[0, '#fbf6f0'], [0.45, '#b5aea7'], [1, '#5a5550']] as const) d.addColorStop(k, c);
      g.fillStyle = d;
      traco(g, [[x - 6.4, y], [x, y - 8], [x + 6.4, y], [x, y + 8]], true);
      g.fill();
    }
}

/** Couro em pulseira de relógio: gomos largos dos lados, elos estreitos no meio, desencontrados. */
function couro(g: G, l: number, a: number) {
  g.fillStyle = '#190e07';
  g.fillRect(0, 0, l, a);
  const gomo = (x: number, y: number, c: number, h: number) => {
    bloco(g, x + 1.5, y + 1.5, c - 3, h - 3, 9, degrade(g, 0, y, 0, y + h, [[0, '#4b3120'], [0.14, '#785136'], [0.5, '#704a30'], [0.85, '#603f29'], [1, '#372316']]));
    bloco(g, x + 1.5, y + 1.5, c - 3, h - 3, 9, degrade(g, x, 0, x + c, 0, [[0, 'rgba(24,12,5,0.45)'], [0.12, 'rgba(24,12,5,0)'], [0.88, 'rgba(24,12,5,0)'], [1, 'rgba(24,12,5,0.45)']]));
    g.fillStyle = '#c29b74';
    for (let q = x + 8; q < x + c - 10; q += 7) g.fillRect(q, y + h - 7.5, 4.2, 1.8);
  };
  const F = a / 4;
  for (let i = -1; i < 4; i++) {
    gomo(0, i * F, 97, F);
    gomo(l - 97, i * F, 97, F);
    gomo(97, i * F + F / 2, l - 194, F);
  }
}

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

function giros(g: CanvasRenderingContext2D, rpm: number, marcha: string) {
  const a = escala(150, 372);
  const [x, y, r] = [130, 136, 82];
  arco(g, x, y, r, a(0), a(0.86), '#e8edef', 3);
  arco(g, x, y, r, a(0.86), a(1), '#e0262c', 6);
  g.font = `600 18px ${FONTE}`;
  for (let i = 0; i <= 14; i++) {
    const q = a(i / 14);
    const [c, s] = [Math.cos(q), Math.sin(q)];
    const grande = i % 2 === 0;
    g.strokeStyle = i > 12 ? '#e0262c' : '#e8edef';
    g.lineWidth = grande ? 3 : 1.6;
    g.beginPath();
    g.moveTo(x + c * r, y + s * r);
    g.lineTo(x + c * (r - (grande ? 10 : 6)), y + s * (r - (grande ? 10 : 6)));
    g.stroke();
    g.fillStyle = i > 12 ? '#ff6a5e' : '#e8edef';
    if (grande) g.fillText(String(i / 2), x + c * (r + 15), y + s * (r + 14));
  }
  // faixa que enche com o giro, por dentro da escala
  arco(g, x, y, r - 21, a(0), a(1), '#26292c', 8);
  if (rpm > 0) arco(g, x, y, r - 21, a(0), a(rpm / 7000), rpm > 6100 ? '#ff3a24' : '#d3202a', 8);
  g.fillStyle = '#ffffff';
  g.font = `700 54px ${FONTE}`;
  g.fillText(marcha.slice(0, 2), x, y + 4);
  g.fillStyle = '#8d9497';
  g.font = `500 14px ${FONTE}`;
  g.fillText('x1000/min', x, 214);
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
  // arco fino de dentro, com a temperatura numa ponta e o tanque na outra
  arco(g, x, y, r - 52, a(0.1), a(0.9), '#c4161c', 3);
  arco(g, x, y, r - 57, a(0), a(0.1), '#ff3a30', 12);
  arco(g, x, y, r - 57, a(0.9), a(1), '#ff3a30', 12);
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

/** Computador de bordo: o carro visto de cima, consumo e o tanque em blocos. */
function computador(g: CanvasRenderingContext2D, tanque: number) {
  g.fillStyle = '#0d1722';
  g.fillRect(556, 42, 176, 118);
  g.fillStyle = '#c9d2d8';
  g.beginPath();
  g.roundRect(574, 54, 42, 92, 15);
  g.fill();
  g.fillStyle = '#0d1722';
  g.fillRect(580, 74, 30, 15);
  g.fillRect(580, 120, 30, 11);
  g.font = `600 18px ${FONTE}`;
  g.fillStyle = '#e8edef';
  g.textAlign = 'left';
  g.fillText('27 °C', 636, 64);
  g.fillText('9,1 km/l', 636, 98);
  g.fillText('2013 km', 636, 132);
  g.textAlign = 'center';
  for (let i = 0; i < 10; i++) {
    g.fillStyle = i < tanque ? '#e8edef' : '#2b2f33';
    g.fillRect(560 + i * 17, 176, 13, 14);
  }
  g.fillStyle = '#8d9497';
  g.fillText('0', 566, 208);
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
      giros(c, r, marcha);
      velocimetro(c, kmh);
      computador(c, tanque);
      projecao(c, kmh, marcha);
      mapa.needsUpdate = true;
    },
  };
}
