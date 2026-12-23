import { BoxGeometry, CircleGeometry, ConeGeometry, CylinderGeometry, Euler, PlaneGeometry } from 'three';
import type { Frente } from '../lugares/restaurante/frente';
import { PORTA, QUADRO, SALAO } from '../lugares/restaurante/medidas';
import { NO_CHAO } from './chao';
import { criarEstacionamento, placa } from './estacionamento';
import { lonaListrada } from './letreiros';
import type { Materiais } from './materiais';
import type { Montador } from './montador';
import { sorteio } from './ruido';
import { cacho, moita } from './plantas/jardim';

const ENFEITE = { solido: false } as const;
const { x0, x1, z1, altura: H } = SALAO;

/** O restaurante Panela Torta e o estacionamento dele. */
export function criarRestaurante(b: Montador, m: Materiais, frente: Frente): void {
  salao(b, m);
  fachada(b, m, frente);
  posto(b, m, frente);
  criarEstacionamento(b, m);
}

function salao(b: Montador, m: Materiais): void {
  const parede = m.parede('#c26a43');
  b.caixa(parede, x0, x1, -0.5, H, 0, z1);
  // platibanda, telhado escondido e a caixa d'água de sempre
  b.caixa(m.parede('#e8d6b0'), x0 - 0.02, x1 + 0.02, H, H + 0.55, -0.02, 0.16, 3, ENFEITE);
  for (const [a, c, d, f] of [[x0, x0 + 0.16, 0.16, z1], [x1 - 0.16, x1, 0.16, z1], [x0, x1, z1 - 0.16, z1]] as const) b.caixa(m.parede('#e8d6b0'), a, c, H, H + 0.4, d, f, 3, ENFEITE);
  b.caixa(m.cimento, x0 - 0.05, x1 + 0.05, H + 0.55, H + 0.62, -0.06, 0.2, 3, ENFEITE);
  b.caixa(m.cimento, x0, x1, H, H + 0.03, 0.16, z1 - 0.16, 3, ENFEITE);
  b.por(m.caixaDagua, new CylinderGeometry(0.72, 0.58, 0.95, 20), 3.6, H + 0.5, 7, ENFEITE);
  b.por(m.caixaDagua, new CylinderGeometry(0.3, 0.76, 0.14, 20), 3.6, H + 1.04, 7, ENFEITE);
  // coifa da cozinha
  b.caixa(m.metalClaro, -7.4, -6.9, H, H + 1.5, 6.6, 7.1, 1, ENFEITE);
  b.por(m.metalClaro, new ConeGeometry(0.5, 0.35, 4), -7.15, H + 1.75, 6.85, ENFEITE, new Euler(0, Math.PI / 4, 0));
  // vidros para o pátio, com a luz do salão acesa
  for (const z of [3.2, 7.2]) {
    for (const [x, s] of [[x0, -1], [x1, 1]] as const) {
      if (s < 0 && z > 5) continue;
      janelao(b, m, s > 0 ? x : x - 0.03, s > 0 ? x + 0.03 : x, z - 0.8, z + 0.8);
    }
  }
}

/** Janela larga de madeira com vidro, encostada numa parede que olha para os lados. */
function janelao(b: Montador, m: Materiais, a: number, c: number, za: number, zb: number): void {
  b.caixa(m.madeira, a, c, 1.05, 2.45, za - 0.08, zb + 0.08, 1, ENFEITE);
  b.caixa(m.vidro, a - 0.006, c + 0.006, 1.13, 2.37, za, zb, 1, ENFEITE);
  b.caixa(m.madeira, a - 0.012, c + 0.012, 1.05, 2.45, (za + zb) / 2 - 0.04, (za + zb) / 2 + 0.04, 1, ENFEITE);
}

function fachada(b: Montador, m: Materiais, frente: Frente): void {
  const barrado = m.parede('#7a2f22');
  const { calcada: piso, guia } = frente;
  // barrado que acompanha a calçada em lances
  for (let x = x0; x < x1 - 0.1; x += 1.55) b.caixa(barrado, x, Math.min(x1, x + 1.55), piso(x) - 0.3, Math.max(piso(x), piso(x + 1.55)) + 0.75, -0.02, 0, 3, ENFEITE);
  // porta dupla de madeira com bandeira de vidro
  const [pa, pb, py] = [PORTA.x - PORTA.largura / 2, PORTA.x + PORTA.largura / 2, piso(PORTA.x)];
  b.caixa(m.liso('#3b2416', 0.6), pa - 0.12, pb + 0.12, py - 0.1, py + 2.75, -0.035, 0, 1, ENFEITE);
  for (const s of [-1, 1]) {
    const [a, c] = s < 0 ? [pa, PORTA.x - 0.015] : [PORTA.x + 0.015, pb];
    b.caixa(m.madeira, a, c, py + 0.02, py + 2.12, -0.046, -0.03, 1, ENFEITE);
    b.caixa(m.vidro, a + 0.14, c - 0.14, py + 0.95, py + 1.95, -0.05, -0.04, 1, ENFEITE);
    b.caixa(m.metalClaro, PORTA.x + s * 0.09 - 0.012, PORTA.x + s * 0.09 + 0.012, py + 0.85, py + 1.25, -0.058, -0.045, 1, ENFEITE);
  }
  b.caixa(m.vidro, pa, pb, py + 2.2, py + 2.66, -0.05, -0.03, 1, ENFEITE);
  // janelas da rua, com floreira
  const r = sorteio(161);
  for (const x of [-7.9, -5.5, 4.2]) {
    const y = Math.max(piso(x), 0) + 0.95;
    b.caixa(m.madeira, x - 0.95, x + 0.95, y, y + 1.5, -0.035, 0, 1, ENFEITE);
    for (const s of [-0.47, 0.47]) b.caixa(m.vidro, x + s - 0.4, x + s + 0.4, y + 0.08, y + 1.42, -0.045, -0.03, 1, ENFEITE);
    // a primavera cai da platibanda, de frente para a rua
    b.malha.em({ x: x + 1.1, z: 0, y: H + 0.3, dx: -1, dz: 0 }, () => cacho(b.malha, 0, 2.2, 0, 'primavera', 0.8, r));
  }
  // toldo listrado em cima da porta e do posto
  const [ta, tb, ty] = [PORTA.x - 1.9, QUADRO.x + 1.1, py + 3.05];
  toldo(b, ta, tb, ty);
  for (const x of [ta + 0.05, tb - 0.05]) b.caixa(m.metalEscuro, x - 0.015, x + 0.015, ty - 0.42, ty - 0.39, -1.3, 0, 1, ENFEITE);
  // letreiro com luminárias de braço
  const meio = (x0 + x1) / 2;
  b.caixa(m.madeira, meio - 3.05, meio + 3.05, 3.42, 4.66, -0.05, 0, 1, ENFEITE);
  placa(b, 'fachada', meio, 4.04, -0.056, 6, Math.PI);
  for (const d of [-2, 0, 2]) {
    b.caixa(m.metalEscuro, meio + d - 0.012, meio + d + 0.012, 4.72, 4.75, -0.5, 0, 1, ENFEITE);
    b.por(m.metalEscuro, new ConeGeometry(0.13, 0.16, 12, 1, true), meio + d, 4.68, -0.5, ENFEITE);
    b.por(m.lampada, new CircleGeometry(0.08, 10), meio + d, 4.62, -0.5, { solido: false, sombra: false }, new Euler(Math.PI / 2, 0, 0));
  }
  placa(b, 'cardapio', -4.15, piso(-4.15) + 1.45, -0.03, 0.72, Math.PI);
  // tapete da porta até a guia: é aqui que o carro para
  for (const [cor, l, z, y] of [['#c9b88e', 1.95, guia - 0.22, 0.012], ['#7a2320', 1.7, guia - 0.4, 0.02]] as const) b.por(m.liso(cor, 0.95), tapete(frente, PORTA.x, l, z), 0, y, 0, NO_CHAO);
  // vasos dos lados da porta
  for (const s of [-1, 1]) b.peca('vaso', PORTA.x + s * 1.65, -0.37, () => {
    const x = PORTA.x + s * 1.65;
    const y = piso(x);
    b.caixa(m.parede('#a9603d'), x - 0.27, x + 0.27, y - 0.1, y + 0.6, -0.64, -0.1, 1);
    moita(b.malha, x, y + 0.6, -0.37, 0.34, 0.85, 'larga', r, 14);
  });
}

/** Um pano retangular na frente de `x`, deitado na calçada em ladeira. */
function tapete({ guia, calcada }: Frente, x: number, largura: number, comprimento: number): PlaneGeometry {
  const g = new PlaneGeometry(largura, comprimento, 6, 1).rotateX(-Math.PI / 2).translate(x, 0, -0.08 - (guia - 0.22) / 2);
  const p = g.attributes.position!;
  for (let i = 0; i < p.count; i++) p.setY(i, calcada(p.getX(i)));
  return g;
}

/** Toldo de lona em água única, com a saia na frente. */
function toldo(b: Montador, a: number, c: number, y: number): void {
  const mat = lonaListrada();
  const l = c - a;
  const op = { solido: false } as const;
  b.por(mat, caixaListrada(l, 0.025, 1.4), (a + c) / 2, y - 0.2, -0.66, op, new Euler(-0.32, 0, 0));
  b.por(mat, caixaListrada(l, 0.24, 0.02), (a + c) / 2, y - 0.52, -1.32, op);
}

function caixaListrada(l: number, altura: number, c: number): BoxGeometry {
  const g = new BoxGeometry(l, altura, c);
  const p = g.attributes.position!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) / 1.1, 0.5);
  return g;
}

/** Balcão do manobrista e quadro de chaves. */
function posto(b: Montador, m: Materiais, { calcada }: Frente): void {
  const { x } = QUADRO;
  const y = calcada(x);
  b.peca('balcao', x, -0.8, () => {
    b.caixa(m.madeira, x - 0.35, x + 0.35, y - 0.1, y + 1.06, -1, -0.6, 1);
    b.caixa(m.liso('#3b2416', 0.5), x - 0.4, x + 0.4, y + 1.06, y + 1.12, -1.04, -0.56, 1);
    placa(b, 'manobrista', x, y + 0.72, -1.006, 0.66, Math.PI);
  });
  b.caixa(m.liso('#3b2416', 0.6), x - 0.6, x + 0.6, y + 1.08, y + 2.12, -0.05, 0, 1, ENFEITE);
  placa(b, 'chaves', x, y + 1.6, -0.056, 1.12, Math.PI);
}
