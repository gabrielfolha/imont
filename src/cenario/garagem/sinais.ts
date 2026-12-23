import { MeshStandardMaterial } from 'three';
import type { Setor } from '../../lugares/restaurante/vagas';
import { desenhar } from '../pintura';
import { sorteio } from '../ruido';
import { trocar } from '../superficie';

/**
 * Tudo que é escrito, pintado ou manchado no estacionamento mora numa imagem só e sai num desenho só.
 * O que é tinta no piso ou na parede tem falha: onde ela falta, aparece a superfície de baixo.
 */
const [LADO, ALTO] = [2048, 1024];
type Tela = CanvasRenderingContext2D;
type Celula = readonly [x: number, y: number, l: number, a: number, pintar: (c: Tela, l: number, a: number) => void];

export const COR_DO_SETOR: Record<Setor, string> = { A: '#2c5f93', B: '#3b7d4f', C: '#6b4a86' };

const CAL = '#f4f2ea';
const PRETO = '#1b1c1d';
const AMARELO = '#e0a91f';
const VERMELHO = '#a8231b';
const VERDE = '#1d5a3c';
const PLACA = 'system-ui, sans-serif';
const CANETA = '"Comic Sans MS", "Chalkboard SE", cursive';

/** Letras do estêncil, lado a lado. */
const GLIFOS = '0123456789ABC';
const PASSO_GLIFO = 88;
/** Largura de uma letra para a altura dela. */
export const PROPORCAO_GLIFO = 0.56;

function texto(c: Tela, t: string, x: number, y: number, tamanho: number, cor: string, largura: number, fonte = PLACA, peso = 800): void {
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.fillStyle = cor;
  c.font = `${peso} ${tamanho}px ${fonte}`;
  c.fillText(t, x, y, largura);
}

function bola(c: Tela, x: number, y: number, rx: number, cor: string, ry = rx, giro = 0): void {
  c.fillStyle = cor;
  c.beginPath();
  c.ellipse(x, y, rx, ry, giro, 0, 6.2832);
  c.fill();
}

function poligono(c: Tela, pontos: readonly (readonly [number, number])[], cor: string): void {
  c.fillStyle = cor;
  c.beginPath();
  for (const [x, y] of pontos) c.lineTo(x, y);
  c.closePath();
  c.fill();
}

/** Fundo de placa com moldura fina. */
function chapa(c: Tela, l: number, a: number, cor: string, borda: string): void {
  c.fillStyle = borda;
  c.fillRect(0, 0, l, a);
  c.fillStyle = cor;
  c.fillRect(5, 5, l - 10, a - 10);
}

/** Pneu e tempo comem a tinta. No fim, um branco invisível no fundo: sem ele a beira da letra sairia escura. */
function gastar(c: Tela, l: number, a: number, semente: number, forca = 1): void {
  const r = sorteio(semente);
  c.globalCompositeOperation = 'destination-out';
  const area = (l * a) / 10000;
  for (let i = 0; i < area * 16 * forca; i++) {
    c.fillStyle = `rgba(0, 0, 0, ${(0.35 + r() * 0.6).toFixed(2)})`;
    c.fillRect(r() * l, r() * a, 1 + r() * 4, 1 + r() * 3);
  }
  for (let i = 0; i < area * 1.1 * forca; i++) bola(c, r() * l, r() * a, 3 + r() * 16, `rgba(0, 0, 0, ${(0.12 + r() * 0.3).toFixed(2)})`, 2 + r() * 9, r() * 3);
  c.globalCompositeOperation = 'destination-over';
  c.fillStyle = 'rgba(255, 255, 255, 0.004)';
  c.fillRect(0, 0, l, a);
  c.globalCompositeOperation = 'source-over';
}

/** Listras inclinadas que se emendam de uma repetição para outra. */
function listras(c: Tela, l: number, a: number, passo: number, cor: string): void {
  for (let x = -Math.ceil(a / passo) * passo; x < l; x += passo) poligono(c, [[x, a], [x + passo / 2, a], [x + passo / 2 + a, 0], [x + a, 0]], cor);
}

function manchaDeOleo(semente: number): Celula[4] {
  return (c, l, a) => {
    const r = sorteio(semente);
    for (let i = 0; i < 26; i++) {
      const [t, d] = [r() * 6.283, Math.sqrt(r()) * 0.27];
      bola(c, l / 2 + Math.cos(t) * d * l, a / 2 + Math.sin(t) * d * a, l * (0.05 + r() * 0.13), 'rgba(16, 14, 12, 0.16)', a * (0.05 + r() * 0.13), r() * 3);
    }
    for (let i = 0; i < 16; i++) bola(c, r() * l * 0.86 + l * 0.07, r() * a * 0.86 + a * 0.07, 1.5 + r() * 5, `rgba(18, 16, 13, ${(0.35 + r() * 0.4).toFixed(2)})`);
  };
}

/** Quem tem direito à vaga: cadeira de rodas, ou gente de mais de sessenta. */
function reservada(c: Tela, l: number, a: number, quem: 'pcd' | 'idoso'): void {
  c.fillStyle = '#1f55a0';
  c.fillRect(0, 0, l, a);
  c.strokeStyle = CAL;
  c.lineWidth = 9;
  c.strokeRect(12, 12, l - 24, a - 24);
  if (quem === 'idoso') {
    texto(c, '60+', l / 2, a * 0.42, a * 0.44, CAL, l * 0.8);
    texto(c, 'IDOSO', l / 2, a * 0.76, a * 0.17, CAL, l * 0.7);
    return;
  }
  bola(c, l * 0.43, a * 0.2, l * 0.062, CAL);
  c.lineWidth = l * 0.075;
  c.lineCap = 'round';
  c.beginPath();
  c.moveTo(l * 0.44, a * 0.34);
  c.lineTo(l * 0.46, a * 0.56);
  c.lineTo(l * 0.64, a * 0.56);
  c.lineTo(l * 0.73, a * 0.78);
  c.stroke();
  c.beginPath();
  c.moveTo(l * 0.45, a * 0.42);
  c.lineTo(l * 0.6, a * 0.42);
  c.stroke();
  c.lineWidth = l * 0.05;
  c.beginPath();
  c.arc(l * 0.46, a * 0.64, l * 0.19, 0.55, 4.1);
  c.stroke();
}

/** Papel pautado preso com fita. */
function bilhete(linhas: readonly string[], tinta: string): Celula[4] {
  return (c, l, a) => {
    c.fillStyle = '#f1ecdc';
    c.fillRect(6, 10, l - 12, a - 16);
    c.fillStyle = 'rgba(80, 120, 170, 0.35)';
    for (let y = 40; y < a - 14; y += 24) c.fillRect(6, y, l - 12, 2);
    c.fillStyle = 'rgba(214, 200, 140, 0.8)';
    c.fillRect(l * 0.36, 0, l * 0.28, 22);
    const passo = (a - 44) / linhas.length;
    linhas.forEach((t, i) => texto(c, t, l / 2, 32 + passo * (i + 0.5), Math.min(34, passo * 0.86), tinta, l - 30, CANETA, 600));
  };
}

/** Faixa indicativa: seta de um lado e palavra do outro. `rumo` em quartos de volta: 0 para cima, 1 para a direita. */
function indicativa(palavra: string, cor: string, rumo: number, extra = ''): Celula[4] {
  return (c, l, a) => {
    chapa(c, l, a, cor, CAL);
    const naDireita = rumo === 1;
    const sx = naDireita ? l - a * 0.55 : a * 0.55;
    c.save();
    c.translate(sx, a / 2);
    c.rotate((rumo * Math.PI) / 2);
    const k = a * 0.33;
    poligono(c, [[0, -k], [k * 0.85, 0], [k * 0.32, 0], [k * 0.32, k], [-k * 0.32, k], [-k * 0.32, 0], [-k * 0.85, 0]], CAL);
    c.restore();
    const meio = naDireita ? (l - a) / 2 + 6 : a + (l - a) / 2 - 6;
    texto(c, palavra, meio, extra ? a * 0.42 : a * 0.53, a * (extra ? 0.52 : 0.64), CAL, l - a * 1.25);
    if (extra) texto(c, extra, meio, a * 0.79, a * 0.2, CAL, l - a * 1.25, PLACA, 600);
  };
}

const CELULAS = {
  glifos: [0, 0, PASSO_GLIFO * GLIFOS.length, 150, (c, l, a) => {
    [...GLIFOS].forEach((g, i) => {
      const x = (i + 0.5) * PASSO_GLIFO;
      c.textAlign = 'center';
      c.textBaseline = 'alphabetic';
      c.fillStyle = CAL;
      c.font = `800 176px ${PLACA}`;
      c.fillText(g, x, 138, 80);
      // a ponte do molde, onde a letra tem miolo
      if ('04689AB'.includes(g)) c.clearRect(x - 3, 0, 6, a);
    });
    gastar(c, l, a, 141, 0.8);
  }],
  saidaChao: [1152, 0, 460, 150, (c, l, a) => {
    texto(c, 'SAÍDA', l / 2, a * 0.56, 150, CAL, l - 12);
    gastar(c, l, a, 142);
  }],
  pare: [1620, 0, 330, 150, (c, l, a) => {
    texto(c, 'PARE', l / 2, a * 0.54, 150, CAL, l - 12);
    gastar(c, l, a, 143);
  }],
  junta: [1958, 0, 32, 128, (c, _, a) => {
    c.fillStyle = 'rgba(20, 20, 20, 0.22)';
    c.fillRect(8, 0, 16, a);
    c.fillStyle = 'rgba(12, 12, 12, 0.8)';
    c.fillRect(13, 0, 6, a);
  }],
  /** Escuro de um lado, some do outro. */
  sombra: [1996, 0, 48, 128, (c, l, a) => {
    for (let x = 0; x < l; x++) {
      const t = 1 - (x + 0.5) / l;
      c.fillStyle = `rgba(6, 6, 8, ${(t * t).toFixed(3)})`;
      c.fillRect(x, 0, 1, a);
    }
  }],
  zebra: [0, 158, 128, 512, (c, l, a) => {
    c.fillStyle = AMARELO;
    c.fillRect(0, 0, l, a);
    listras(c, l, a, 128, PRETO);
    gastar(c, l, a, 144, 0.55);
  }],
  faixa: [136, 158, 64, 512, (c, l, a) => {
    c.fillStyle = CAL;
    c.fillRect(6, 0, l - 12, a);
    gastar(c, l, a, 145, 1.3);
  }],
  pneu: [208, 158, 64, 512, (c, l, a) => {
    const r = sorteio(146);
    for (const [x, k, o] of [[6, 52, 0.2], [10, 18, 0.34], [36, 18, 0.34]] as const) {
      c.fillStyle = `rgba(14, 14, 15, ${o})`;
      c.fillRect(x, 0, k, a);
    }
    c.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 260; i++) {
      c.fillStyle = `rgba(0, 0, 0, ${(0.2 + r() * 0.6).toFixed(2)})`;
      c.fillRect(r() * l, r() * a, 2 + r() * 14, 2 + r() * 20);
    }
    c.globalCompositeOperation = 'source-over';
  }],
  barra: [280, 158, 128, 256, (c, l, a) => {
    c.fillStyle = CAL;
    c.fillRect(4, 4, l - 8, a - 8);
    gastar(c, l, a, 147, 1.2);
  }],
  escorrido: [280, 422, 128, 248, (c, l, a) => {
    const r = sorteio(148);
    for (let i = 0; i < 26; i++) {
      const [x, h, k] = [r() * l, a * (0.3 + r() * 0.7), 2 + r() * 12];
      for (let q = 0; q < 6; q++) {
        c.fillStyle = `rgba(52, 46, 36, ${(0.05 * (1 - q / 6)).toFixed(3)})`;
        c.fillRect(x, 0, k, (h * (q + 1)) / 6);
      }
    }
  }],
  seta: [416, 158, 110, 330, (c, l, a) => {
    poligono(c, [[l / 2, 6], [l - 6, 128], [l / 2 + 17, 128], [l / 2 + 17, a - 4], [l / 2 - 17, a - 4], [l / 2 - 17, 128], [6, 128]], CAL);
    gastar(c, l, a, 149, 1.1);
  }],
  /** Sobe e vira para a direita. */
  curva: [534, 158, 220, 330, (c, l, a) => {
    c.strokeStyle = CAL;
    c.lineWidth = 34;
    c.beginPath();
    c.moveTo(40, a - 4);
    c.lineTo(40, 150);
    c.quadraticCurveTo(40, 84, 112, 84);
    c.lineTo(128, 84);
    c.stroke();
    poligono(c, [[124, 12], [l - 8, 84], [124, 156]], CAL);
    gastar(c, l, a, 150, 1.1);
  }],
  oleo1: [416, 496, 160, 160, manchaDeOleo(151)],
  oleo2: [584, 496, 160, 160, manchaDeOleo(152)],
  pcd: [762, 158, 256, 256, (c, l, a) => {
    reservada(c, l, a, 'pcd');
    gastar(c, l, a, 153, 0.5);
  }],
  idoso: [762, 422, 256, 256, (c, l, a) => {
    reservada(c, l, a, 'idoso');
    gastar(c, l, a, 154, 0.5);
  }],
  hachura: [1026, 158, 256, 256, (c, l, a) => {
    listras(c, l, a, 128, AMARELO);
    gastar(c, l, a, 155, 1.2);
  }],
  /** O que um espelho convexo mostraria: o corredor inteiro, encolhido e torto. */
  espelho: [1026, 422, 256, 256, (c, l) => {
    const m = l / 2;
    bola(c, m, m, m - 1, '#d8591c');
    c.save();
    c.beginPath();
    c.arc(m, m, m - 15, 0, 6.2832);
    c.clip();
    c.fillStyle = '#4a4c4d';
    c.fillRect(0, 0, l, l);
    c.fillStyle = '#8a8c8a';
    c.fillRect(0, m, l, m);
    bola(c, m, m * 1.06, m * 0.62, '#5b6a78', m * 0.16);
    for (const [x, k] of [[0.2, 0.1], [0.36, 0.06], [0.68, 0.06], [0.84, 0.1]] as const) {
      c.fillStyle = '#c9c5b6';
      c.fillRect(l * x, l * (0.5 - k * 2), l * k * 0.6, l * k * 4.6);
      c.fillStyle = AMARELO;
      c.fillRect(l * x, l * (0.5 + k * 0.6), l * k * 0.6, l * k * 2);
    }
    for (const [y, k] of [[0.14, 0.2], [0.26, 0.13], [0.35, 0.07]] as const) bola(c, m, l * y, l * k, '#fbf7e6', l * 0.013);
    bola(c, l * 0.32, l * 0.26, l * 0.13, 'rgba(255, 255, 255, 0.35)', l * 0.07, -0.7);
    c.restore();
  }],
  entrada: [1290, 158, 448, 112, indicativa('ENTRADA', VERDE, 2)],
  saida: [1290, 278, 448, 112, indicativa('SAÍDA', '#8c2f22', 1)],
  piso1: [1290, 398, 384, 112, indicativa('PISO 1', '#22282c', 0, 'SETORES A E B')],
  piso2: [1290, 518, 384, 112, indicativa('PISO 2', '#22282c', 1, 'SETOR C · CÉU ABERTO')],
  dez: [1746, 158, 160, 160, (c, l) => {
    const m = l / 2;
    bola(c, m, m, m - 1, '#b5231b');
    bola(c, m, m, m - 20, '#f6f4ee');
    texto(c, '10', m, m - 8, 82, PRETO, 96);
    texto(c, 'km/h', m, m + 38, 26, PRETO, 80);
  }],
  hidrante: [1746, 326, 160, 160, (c, l, a) => {
    chapa(c, l, a, VERMELHO, CAL);
    c.strokeStyle = CAL;
    c.lineWidth = 9;
    for (const q of [38, 22]) {
      c.beginPath();
      c.arc(l * 0.45, 62, q, 0, 6.2832);
      c.stroke();
    }
    c.fillStyle = CAL;
    c.fillRect(l * 0.68, 58, 10, 50);
    texto(c, 'HIDRANTE', l / 2, 134, 28, CAL, l - 24);
  }],
  extintor: [1746, 494, 128, 128, (c, l, a) => {
    chapa(c, l, a, VERMELHO, CAL);
    c.fillStyle = CAL;
    c.fillRect(48, 34, 32, 60);
    c.fillRect(56, 22, 16, 14);
    c.fillRect(66, 22, 26, 7);
    texto(c, 'EXTINTOR', l / 2, 109, 19, CAL, l - 18);
  }],
  quadrado: [1914, 158, 128, 128, (c, l, a) => {
    c.fillStyle = AMARELO;
    c.fillRect(2, 2, l - 4, a - 4);
    c.fillStyle = '#b3261d';
    c.fillRect(17, 17, l - 34, a - 34);
    gastar(c, l, a, 156, 0.8);
  }],
  respingo: [1914, 294, 128, 160, (c, l, a) => {
    const r = sorteio(157);
    for (let i = 0; i < 40; i++) bola(c, l * (0.1 + r() * 0.8), a * (0.08 + r() * 0.84), 1.5 + r() * 5.5, `rgba(18, 15, 12, ${(0.3 + r() * 0.45).toFixed(2)})`);
  }],
  sombraRedonda: [1914, 462, 128, 128, (c, l) => {
    const m = l / 2;
    const g = c.createRadialGradient(m, m, m * 0.24, m, m, m);
    for (const [t, o] of [[0, 0.95], [0.3, 0.6], [0.6, 0.24], [1, 0]] as const) g.addColorStop(t, `rgba(6, 6, 8, ${o})`);
    c.fillStyle = g;
    c.fillRect(0, 0, l, l);
  }],
  grelha: [1914, 598, 128, 64, (c, l, a) => {
    c.fillStyle = '#5a5d5e';
    c.fillRect(0, 0, l, a);
    c.fillStyle = '#0d0e0f';
    for (let x = 4; x < l - 4; x += 12) c.fillRect(x, 8, 7, a - 16);
  }],
  altura: [0, 686, 1024, 80, (c, l, a) => {
    c.fillStyle = AMARELO;
    c.fillRect(0, 0, l, a);
    listras(c, l, a, 128, PRETO);
    c.fillStyle = AMARELO;
    c.fillRect(232, 0, 560, a);
    texto(c, 'ALTURA MÁX. 2,20 m', l / 2, a * 0.54, 60, PRETO, 530);
  }],
  raspao: [1032, 686, 512, 64, (c, l, a) => {
    const r = sorteio(158);
    for (let i = 0; i < 46; i++) {
      const [x, y, k] = [r() * l * 0.7, a * (0.2 + r() * 0.6), 30 + r() * l * 0.3];
      c.fillStyle = r() < 0.55 ? `rgba(28, 28, 30, ${(0.2 + r() * 0.45).toFixed(2)})` : `rgba(206, 202, 192, ${(0.3 + r() * 0.5).toFixed(2)})`;
      c.fillRect(x, y, Math.min(k, l - x), 1 + r() * 3);
    }
  }],
  setor: [1552, 686, 200, 64, (c, l, a) => {
    texto(c, 'SETOR', l / 2, a * 0.55, 60, CAL, l - 8);
    gastar(c, l, a, 159, 0.4);
  }],
  objetos: [0, 774, 340, 224, (c, l, a) => {
    chapa(c, l, a, '#f2efe4', VERMELHO);
    texto(c, 'ATENÇÃO', l / 2, 40, 44, VERMELHO, l - 40);
    ['NÃO NOS', 'RESPONSABILIZAMOS', 'POR OBJETOS DEIXADOS', 'NO INTERIOR DO VEÍCULO'].forEach((t, i) => texto(c, t, l / 2, 86 + i * 34, i === 1 ? 31 : 26, PRETO, l - 32, PLACA, 700));
  }],
  bilhete1: [348, 774, 260, 190, bilhete(['Quem riscou o', 'pilar da B 14:', 'ele mandou', 'lembranças'], '#23407a')],
  bilhete2: [616, 774, 260, 190, bilhete(['Não buzine.', 'O eco já reclama', 'sozinho.', 'ass: a gerência'], '#8a1f1f')],
  volto: [884, 774, 220, 140, bilhete(['VOLTO JÁ', '(desde terça)'], '#23407a')],
  cliente: [1112, 774, 360, 110, (c, l, a) => {
    chapa(c, l, a, '#5b1f1a', '#e39a3b');
    texto(c, 'RESTAURANTE', l / 2, 42, 44, CAL, l - 36);
    texto(c, 'por aqui, a pé e com fome', l / 2, 83, 24, '#e8b56a', l - 36, PLACA, 600);
  }],
  saidaReto: [1112, 930, 360, 90, indicativa('SAÍDA', '#8c2f22', 0)],
  farol: [1480, 774, 300, 150, (c, l, a) => {
    chapa(c, l, a, AMARELO, PRETO);
    texto(c, 'ACENDA O FAROL', l / 2, 54, 42, PRETO, l - 32);
    texto(c, 'e apague a pressa', l / 2, 104, 30, PRETO, l - 40, PLACA, 600);
  }],
  /** Cor lisa, para o que só precisa de tinta. */
  cheia: [1788, 774, 32, 32, (c, l, a) => {
    c.fillStyle = '#ffffff';
    c.fillRect(0, 0, l, a);
  }],
} as const satisfies Record<string, Celula>;

export type Sinal = keyof typeof CELULAS;

/** Largura dividida pela altura, para o desenho não esticar. */
export const proporcao = (s: Sinal): number => CELULAS[s][2] / CELULAS[s][3];

/** Um pedaço da célula, de 0 a 1 nos dois sentidos, com o zero embaixo à esquerda. */
export type Recorte = readonly [u0: number, u1: number, v0: number, v1: number];

export function naImagem(s: Sinal, [u0, u1, v0, v1]: Recorte = [0, 1, 0, 1]): Recorte {
  const [x, y, l, a] = CELULAS[s];
  // meio ponto para dentro: a vizinha não vaza
  const [px, py, pl, pa] = [x + 0.5, y + 0.5, l - 1, a - 1];
  return [(px + pl * u0) / LADO, (px + pl * u1) / LADO, 1 - (py + pa * (1 - v0)) / ALTO, 1 - (py + pa * (1 - v1)) / ALTO];
}

export function recorteDaLetra(letra: string): Recorte {
  const i = GLIFOS.indexOf(letra);
  if (i < 0) throw new Error(`não há molde para "${letra}"`);
  return [i / GLIFOS.length, (i + 1) / GLIFOS.length, 0, 1];
}

function pintar(c: Tela): void {
  for (const [x, y, l, a, desenho] of Object.values(CELULAS) as Celula[]) {
    c.save();
    c.beginPath();
    c.rect(x, y, l, a);
    c.clip();
    c.translate(x, y);
    desenho(c, l, a);
    c.restore();
  }
}

let pronto: MeshStandardMaterial | null = null;

/** O material dos decalques: a cor do ponto tinge, o alfa dele apaga e `luz` diz quanto da luz do céu chega, como no resto do cenário. */
export function materialDosSinais(): MeshStandardMaterial {
  if (pronto) return pronto;
  const m = new MeshStandardMaterial({ map: desenhar(LADO, ALTO, pintar), roughness: 0.62, transparent: true, depthWrite: false, vertexColors: true, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = trocar(s.vertexShader, { '#include <common>': '#include <common>\nattribute float luz;\nvarying float vLuz;', '#include <begin_vertex>': '#include <begin_vertex>\nvLuz = luz;' });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': '#include <common>\nvarying float vLuz;',
      '#include <aomap_fragment>': 'reflectedLight.indirectDiffuse *= vLuz;\nreflectedLight.indirectSpecular *= vLuz * vLuz;',
    });
  };
  m.customProgramCacheKey = () => 'sinais';
  return (pronto = m);
}
