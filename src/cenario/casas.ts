import { BufferAttribute, BufferGeometry, CylinderGeometry, type Material } from 'three';
import { rumoDe } from '../fisica/matematica';
import type { Lote } from '../mapa/configRua';
import type { Mapa } from '../mapa/mapa';
import type { Lugar3D } from '../mapa/pedaco';
import { type PedacoRua, alturasDoLote } from '../mapa/pedacoRua';
import type { Materiais } from './materiais';
import type { Montador } from './montador';
import { sorteio } from './ruido';
import { cachoPrimavera } from './vegetacao';

const MUROS = ['#d8c3a0', '#c98a5e', '#b9c4a6', '#e3d9c6', '#a9b8bf', '#d9a78f', '#c7b299', '#dcc27a'];
const CASAS = ['#e8d6b0', '#d98f5f', '#9fb6a0', '#efe6d6', '#8fb0c0', '#e0b7a5', '#d6c08c', '#c9cfc7'];
const PORTAS = ['#3e4a4f', '#6b4226', '#2f5d50', '#5a5e60', '#7a2f28'];
const VENEZIANAS = ['#4f6f52', '#6b4226', '#39566b', '#e9e4d8'];
const ENFEITE = { solido: false } as const;

/** Caixa medida a partir do eixo da rua: d0 é a face virada para ela. */
type CaixaLado = (mat: Material, d0: number, d1: number, y0: number, y1: number, z0: number, z1: number, ladrilho?: number, op?: { solido?: boolean }) => void;

/** Os terrenos da rua, nas coordenadas dela: muro na frente e casa recuada atrás. */
export function criarCasas(b: Montador, m: Materiais, rua: PedacoRua): void {
  const r = sorteio(rua.config.semente);
  rua.config.lotes.forEach((l, i) => lote(b, m, rua, l, i, r));
}

/** Muros que fecham as ruas que não levam a lugar nenhum. Já vêm em coordenadas do mapa. */
export function criarFechos(b: Montador, m: Materiais, mapa: Mapa): void {
  const r = sorteio(1235);
  for (const { forma, rot, pos: [x, y, z] } of mapa.fechos) {
    if (forma.tipo !== 'caixa') continue;
    const h = forma.meia[1];
    const [a, c] = Math.abs(Math.sin(rumoDe(rot))) > 0.5 ? [forma.meia[2], forma.meia[0]] : [forma.meia[0], forma.meia[2]];
    b.caixa(m.parede('#c9b48f'), x - a, x + a, y - h, y + h, z - c, z + c);
    b.caixa(m.cimento, x - a - 0.05, x + a + 0.05, y + h, y + h + 0.07, z - c - 0.05, z + c + 0.05, 3, ENFEITE);
    const deitado = a > c;
    const meia = Math.max(a, c) - 1.4;
    for (let d = -meia; d <= meia; d += 2.4) {
      const [px, pz] = deitado ? [d + r(), r() * 0.3 - 0.15] : [r() * 0.3 - 0.15, d + r()];
      cachoPrimavera(b, m, x + px, y + h - 0.1 + r() * 0.3, z + pz, r, d > 0 ? m.folhaPrimavera : m.folhaVerde);
    }
  }
}

/** Casas dos vizinhos em volta de um terreno que vai até o miolo da quadra: só se veem de longe, por cima do muro. */
export function criarFundos(b: Montador, m: Materiais, l: { x0: number; x1: number; z0: number; z1: number }): void {
  const r = sorteio(171);
  const fila = (lugar: Lugar3D, ate: number, i0: number) => b.em(lugar, () => {
    const n = Math.round(ate / 8.5);
    for (let k = 0; k < n; k++) {
      const [z0, z1] = [(k * ate) / n, ((k + 1) * ate) / n];
      casa(b, m, { lado: 'esquerdo', z0, z1, tipo: 'casa' }, 1, 0.2, i0 + k, 0, r, (mat, d0, d1, y0, y1, a, c, ladrilho = 3) => b.caixa(mat, d0, d1, y0, y1, a, c, ladrilho, ENFEITE));
    }
  });
  b.caixa(m.patio, l.x0 - 14, l.x1 + 14, -0.4, -0.05, l.z0 + 11.1, l.z1 + 16, 3, ENFEITE);
  // atrás e, dos lados, só para lá das casas que dão para a rua
  fila({ x: l.x1 + 9, y: 0, z: l.z1, rumo: -Math.PI / 2 }, l.x1 - l.x0 + 18, 3);
  fila({ x: l.x1, y: 0, z: l.z0 + 12, rumo: 0 }, l.z1 - l.z0 - 12, 8);
  fila({ x: l.x0, y: 0, z: l.z1, rumo: Math.PI }, l.z1 - l.z0 - 12, 14);
}

function lote(b: Montador, m: Materiais, rua: PedacoRua, l: Lote, i: number, r: () => number): void {
  const lado = l.lado === 'esquerdo' ? 1 : -1;
  const { baixo: chaoBaixo, alto: chaoAlto, ladeira: naLadeira } = alturasDoLote(rua.perfil, l);
  const cx: CaixaLado = (mat, d0, d1, y0, y1, z0, z1, ladrilho = 3, op = {}) =>
    b.caixa(mat, Math.min(lado * d0, lado * d1), Math.max(lado * d0, lado * d1), y0, y1, z0, z1, ladrilho, op);
  const muro = rua.perfil.muro;
  const topo = chaoAlto + (naLadeira ? 2.2 : 2.4) - (i % 3 === 0 && !naLadeira ? 0.35 : 0);

  cx(m.parede(MUROS[(i * 5 + 3) % MUROS.length]!), muro, muro + 0.3, chaoBaixo - 0.4, topo, l.z0, l.z1);
  cx(m.cimento, muro - 0.04, muro + 0.34, topo, topo + 0.06, l.z0, l.z1, 3, ENFEITE);
  // barrado de outra cor no pé do muro
  if (i % 2 === 0 && !naLadeira) cx(m.parede('#8d7f70'), muro - 0.015, muro, chaoBaixo - 0.2, chaoBaixo + 0.62, l.z0, l.z1);

  // portão de garagem nas guias rebaixadas, portãozinho nas outras casas
  const porta = m.liso(PORTAS[i % PORTAS.length]!, 0.55, 0.25);
  if (l.portao !== undefined) portaoDeRipas(cx, porta, muro, chaoBaixo, l.portao, 2.9, 2.0);
  if (!naLadeira) portaoDeRipas(cx, porta, muro, chaoBaixo, l.portao !== undefined ? l.z0 + 0.9 : (l.z0 + l.z1) / 2 + (r() - 0.5) * 2, 0.95, 1.95);

  // lanças de ferro no alto de alguns muros; primavera em outros
  if (i % 3 === 0) {
    for (let z = l.z0 + 0.15; z < l.z1; z += 0.16) cx(m.metalEscuro, muro + 0.14, muro + 0.16, topo, topo + 0.42, z, z + 0.018, 1, ENFEITE);
    cx(m.metalEscuro, muro + 0.13, muro + 0.17, topo + 0.3, topo + 0.33, l.z0, l.z1, 1, ENFEITE);
  } else if (i % 3 === 1) {
    const flor = i % 2 === 0 ? m.folhaPrimavera : m.folhaVerde;
    for (let k = 0; k < 4; k++) cachoPrimavera(b, m, lado * (muro + 0.1), topo + 0.05 + r() * 0.2, l.z0 + 0.8 + r() * (l.z1 - l.z0 - 1.6), r, flor);
  }
  casa(b, m, l, lado, muro, i, chaoAlto, r, cx);
}

function portaoDeRipas(cx: CaixaLado, mat: Material, muro: number, chao: number, z: number, largura: number, altura: number): void {
  const [a, c] = [z - largura / 2, z + largura / 2];
  cx(mat, muro - 0.03, muro, chao, chao + altura, a, c);
  const n = Math.round(altura / 0.13);
  for (let k = 0; k < n; k++) {
    const y = chao + 0.05 + (k * (altura - 0.08)) / n;
    cx(mat, muro - 0.048, muro - 0.03, y, y + 0.095, a + 0.04, c - 0.04, 1);
  }
  for (const [p, q] of [[a - 0.05, a + 0.03], [c - 0.03, c + 0.05]] as const) cx(mat, muro - 0.055, muro, chao, chao + altura + 0.05, p, q, 1);
}

/** Casa recuada atrás do muro: um ou dois andares, janelas, telhado de barro ou laje com caixa d'água. */
function casa(b: Montador, m: Materiais, l: Lote, lado: 1 | -1, muro: number, i: number, chao: number, r: () => number, cx: CaixaLado): void {
  const andares = (i * 7) % 5 < 3 ? 2 : 1;
  const recuo = muro + 2.1 + r() * 1.2;
  const fundo = recuo + 6.4;
  const [z0, z1] = [l.z0 + 0.35, l.z1 - 0.35];
  const zc = (z0 + z1) / 2;
  const alt = chao + 0.3 + andares * 2.9;
  const cor = m.parede(CASAS[(i * 3 + 1) % CASAS.length]!);
  cx(cor, recuo, fundo, chao - 0.5, alt, z0, z1);
  const n = z1 - z0 > 6 ? 3 : 2;
  for (let a = 0; a < andares; a++) {
    for (let k = 0; k < n; k++) janela(m, cx, recuo, chao + 1.3 + a * 2.9, z0 + ((k + 0.5) / n) * (z1 - z0), 1.2, 1.15, VENEZIANAS[i % 4]!);
  }
  const x = lado * ((recuo + fundo) / 2);
  if (i % 4 === 3) {
    cx(m.cimento, recuo - 0.15, fundo, alt, alt + 0.35, z0 - 0.05, z1 + 0.05, 3, ENFEITE);
    const zCaixa = zc + (r() - 0.5) * 2;
    b.por(m.caixaDagua, new CylinderGeometry(0.72, 0.58, 0.95, 20), lado * (recuo + 2), alt + 0.83, zCaixa, ENFEITE);
    b.por(m.caixaDagua, new CylinderGeometry(0.3, 0.76, 0.14, 20), lado * (recuo + 2), alt + 1.37, zCaixa, ENFEITE);
    return;
  }
  const beiral = 0.45;
  const larg = fundo - recuo;
  b.por(m.telha, duasAguas(larg + beiral * 2, z1 - z0 + beiral, 1.35), x, alt, zc, ENFEITE);
  b.por(cor, oitoes(larg, (1.35 * larg) / (larg + beiral * 2), z1 - z0), x, alt, zc, ENFEITE);
}

export function janela(m: Materiais, cx: CaixaLado, d: number, y: number, z: number, l: number, a: number, veneziana?: string): void {
  cx(m.vidro, d - 0.02, d + 0.02, y, y + a, z - l / 2, z + l / 2, 1, ENFEITE);
  for (const [z0, z1] of [[-l / 2 - 0.06, -l / 2], [l / 2, l / 2 + 0.06], [-0.025, 0.025]] as const) cx(m.branco, d - 0.05, d, y - 0.05, y + a + 0.05, z + z0, z + z1, 1, ENFEITE);
  for (const [y0, y1] of [[-0.06, 0], [a, a + 0.06]] as const) cx(m.branco, d - 0.05, d, y + y0, y + y1, z - l / 2, z + l / 2, 1, ENFEITE);
  if (!veneziana) return;
  for (const s of [-1, 1]) {
    const c = z + s * (l / 2 + 0.36);
    cx(m.liso(veneziana, 0.6), d - 0.06, d, y, y + a, c - 0.29, c + 0.29, 1, ENFEITE);
  }
}

/** Telhado de duas águas com a cumeeira paralela à rua. Origem no meio da base. */
function duasAguas(largura: number, comprimento: number, altura: number): BufferGeometry {
  const [w, c, h] = [largura / 2, comprimento / 2, altura];
  const pos: number[] = [];
  const uv: number[] = [];
  const rampa = Math.hypot(w, h);
  for (const s of [-1, 1]) {
    for (const [y, inverso] of [[0, false], [-0.09, true]] as const) {
      const p = [[s * w, y, -c], [s * w, y, c], [0, h + y, c], [0, h + y, -c]] as const;
      const t = [[-c, 0], [c, 0], [c, rampa], [-c, rampa]] as const;
      const ordem = s > 0 !== inverso ? [0, 2, 1, 0, 3, 2] : [0, 1, 2, 0, 2, 3];
      for (const k of ordem) {
        pos.push(...p[k]!);
        uv.push(t[k]![0] / 1.2, t[k]![1] / 1.2);
      }
    }
  }
  return soTriangulos(pos, uv);
}

/** Paredes triangulares entre as águas do telhado. */
function oitoes(largura: number, altura: number, comprimento: number): BufferGeometry {
  const w = largura / 2;
  const pos: number[] = [];
  const uv: number[] = [];
  for (const s of [-1, 1]) {
    const z = (s * comprimento) / 2;
    for (const [x, y] of [[-w * s, 0], [w * s, 0], [0, altura]] as const) {
      pos.push(x, y, z);
      uv.push(x / 3, 0.3 + y / 3);
    }
  }
  return soTriangulos(pos, uv);
}

function soTriangulos(pos: number[], uv: number[]): BufferGeometry {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.computeVertexNormals();
  return g;
}
