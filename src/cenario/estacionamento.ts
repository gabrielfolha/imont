import { BufferAttribute, BufferGeometry, CylinderGeometry, Euler, PlaneGeometry } from 'three';
import { ANDAR, DEPOSITO, ESCADA, LOTE, PILAR, PILARES, PORTOES, POSTES_ALTOS, RAMPA, SALAO } from '../lugares/restaurante/medidas';
import { alturaRampa, degrau } from '../lugares/restaurante/pedaco';
import { VAGAS, type VagaMarcada } from '../lugares/restaurante/vagas';
import { cantos } from '../mapa/vaga';
import { NO_CHAO, setaNoChao } from './chao';
import { type NomeLetreiro, letreiro, proporcaoDe } from './letreiros';
import { type Materiais, sombrio } from './materiais';
import type { Montador } from './montador';

const ENFEITE = { solido: false } as const;
const e = LOTE.parede;
const TETO = ANDAR.y - ANDAR.laje;
const TOPO = ANDAR.y + ANDAR.mureta;

/** Placa plana numa parede. `rumo` é para onde ela olha. */
export function placa(b: Montador, nome: NomeLetreiro, x: number, y: number, z: number, largura: number, rumo: number): void {
  b.por(letreiro(nome), new PlaneGeometry(largura, largura / proporcaoDe(nome)), x, y, z, { solido: false, sombra: false }, new Euler(0, rumo, 0));
}

/** Muros, laje, pilares, rampa e escada do estacionamento de dois andares. */
export function criarEstacionamento(b: Montador, m: Materiais): void {
  muros(b, m);
  pilares(b, m);
  lajes(b, m);
  rampa(b, m);
  escada(b, m);
  luzes(b, m);
  for (const v of VAGAS) pintarVaga(b, m, v);
  const tinta = m.tinta('#dcdcd6');
  const seta = (x: number, z: number, s: 1 | -1, deLado: boolean, y = 0) => b.por(tinta, setaNoChao(x, z, s, () => y, deLado), 0, 0, 0, NO_CHAO);
  seta(9.95, 4, 1, false);
  seta(9.95, 14.8, 1, false);
  seta(3, 13, -1, true);
  seta(-7, 13, -1, true);
  seta(-12.8, 6.5, -1, false);
  seta(-6, 18.1, 1, true, ANDAR.y);
}

function muros(b: Montador, m: Materiais): void {
  const dentro = sombrio(m.parede('#d9d2c0'));
  const fora = m.parede('#c9b48f');
  const capa = m.cimento;
  const muro = (x0: number, x1: number, z0: number, z1: number, y0: number, y1: number, mat = fora) => {
    b.caixa(mat, x0, x1, y0, y1, z0, z1);
    b.caixa(capa, x0 - 0.02, x1 + 0.02, y1, y1 + 0.05, z0 - 0.02, z1 + 0.02, 3, ENFEITE);
  };
  for (const [x0, x1] of [[LOTE.x0, LOTE.x0 + e], [LOTE.x1 - e, LOTE.x1]] as const) {
    muro(x0, x1, 0, ANDAR.z0, -0.3, 2.6);
    b.caixa(dentro, x0, x1, -0.3, TETO, ANDAR.z0, LOTE.z1);
    muro(x0, x1, ANDAR.z0, LOTE.z1, TETO, TOPO);
  }
  b.caixa(dentro, LOTE.x0, LOTE.x1, -0.3, TETO, LOTE.z1 - e, LOTE.z1);
  muro(LOTE.x0, LOTE.x1, LOTE.z1 - e, LOTE.z1, TETO, TOPO);
  const { entrada, saida } = PORTOES;
  const frente = m.parede('#c26a43');
  for (const [x0, x1] of [[LOTE.x0, saida.x0], [saida.x1, SALAO.x0], [SALAO.x1, entrada.x0], [entrada.x1, LOTE.x1]] as const) muro(x0, x1, 0, 0.2, -0.5, 2.6, frente);
  // portões de correr abertos, encostados por dentro do muro
  for (const [x0, x1] of [[entrada.x1 + 0.1, LOTE.x1 - e], [saida.x1 + 0.1, SALAO.x0]] as const) {
    for (let x = x0; x < x1 - 0.05; x += 0.14) b.caixa(m.metalEscuro, x, x + 0.03, 0.05, 2.1, 0.2, 0.23, 1);
    for (const y of [0.1, 1.1, 2.05]) b.caixa(m.metalEscuro, x0, x1, y, y + 0.05, 0.2, 0.235, 1);
  }
  placa(b, 'entrada', (entrada.x1 + LOTE.x1) / 2, 1.75, -0.012, 2.2, Math.PI);
  placa(b, 'livres', (entrada.x1 + LOTE.x1) / 2, 0.94, -0.012, 2.2, Math.PI);
  placa(b, 'saida', (LOTE.x0 + saida.x0) / 2 + 0.05, 1.75, -0.012, 1.9, Math.PI);
  // mureta da frente do andar de cima, com o vão da escada
  for (const [x0, x1] of [[LOTE.x0 + e, ESCADA.x0 - 0.1], [ESCADA.x1, LOTE.x1 - e]] as const) muro(x0, x1, ANDAR.z0, ANDAR.z0 + 0.15, TETO, TOPO, m.parede('#dccfb0'));
  // depósito, com a porta que ninguém abre
  const x1 = DEPOSITO.x1;
  b.caixa(dentro, LOTE.x0 + e, x1, -0.1, TETO, DEPOSITO.z, DEPOSITO.z + 0.15);
  b.caixa(dentro, x1 - 0.15, x1, -0.1, TETO, DEPOSITO.z + 0.15, RAMPA.z0 - 0.2);
  b.caixa(m.liso('#4a5a52', 0.6), -12.9, -12, 0, 2.05, DEPOSITO.z - 0.025, DEPOSITO.z, 1, ENFEITE);
  placa(b, 'aviso', -14.6, 1.6, DEPOSITO.z - 0.012, 1.5, Math.PI);
}

/** Faixa zebrada de aviso em volta de uma quina, na altura do para-choque. */
function zebra(b: Montador, m: Materiais, x0: number, x1: number, z0: number, z1: number, y = 0): void {
  for (let i = 0; i < 5; i++) b.caixa(i % 2 ? m.liso('#1d1d1d', 0.8) : m.liso('#d8a31c', 0.7), x0 - 0.004, x1 + 0.004, y + 0.25 + i * 0.16, y + 0.41 + i * 0.16, z0 - 0.004, z1 + 0.004, 1);
}

function pilares(b: Montador, m: Materiais): void {
  const reboco = sombrio(m.parede('#e4ddcb'));
  const q = PILAR / 2;
  for (const [x, z] of PILARES) {
    b.caixa(reboco, x - q, x + q, -0.1, TETO, z - q, z + q);
    zebra(b, m, x - q, x + q, z - q, z + q);
  }
}

function lajes(b: Montador, m: Materiais): void {
  const forro = sombrio(m.liso('#bdb6a6', 0.95));
  for (const [x0, x1, z0, z1] of [[LOTE.x0 + e, LOTE.x1 - e, ANDAR.z0, RAMPA.z0 - 0.2], [RAMPA.boca, LOTE.x1 - e, RAMPA.z0 - 0.2, LOTE.z1 - e], [LOTE.x0 + e, RAMPA.x1, RAMPA.z0 - 0.2, LOTE.z1 - e]] as const) {
    b.caixa(forro, x0, x1, TETO, ANDAR.y - 0.03, z0, z1);
  }
  // vigas no sentido da largura: dão a altura de garagem baixa
  for (const z of [13.2, 18.4, 23]) b.caixa(forro, LOTE.x0 + e, LOTE.x1 - e, TETO - 0.12, TETO, z - 0.1, z + 0.1, 3, ENFEITE);
}

function rampa(b: Montador, m: Materiais): void {
  const parede = m.parede('#d9d2c0');
  b.caixa(parede, RAMPA.x1, RAMPA.boca, -0.1, TOPO, RAMPA.z0 - 0.2, RAMPA.z0);
  b.caixa(m.cimento, RAMPA.x1 - 0.02, RAMPA.boca + 0.02, TOPO, TOPO + 0.05, RAMPA.z0 - 0.22, RAMPA.z0 + 0.02, 3, ENFEITE);
  b.caixa(m.parede('#dccfb0'), RAMPA.boca, RAMPA.boca + 0.15, TETO, TOPO, RAMPA.z0, LOTE.z1 - e);
  zebra(b, m, RAMPA.boca - 0.3, RAMPA.boca, RAMPA.z0 - 0.2, RAMPA.z0);
  // guarda-rodas pintado dos dois lados, acompanhando a subida
  for (let x = RAMPA.x0 - 0.6, i = 0; x > RAMPA.x1; x -= 0.6, i++) {
    const cor = i % 2 ? m.liso('#d8a31c', 0.7) : m.liso('#1d1d1d', 0.8);
    const [p, q] = [alturaRampa(x), alturaRampa(x + 0.6)];
    for (const [z, s] of [[RAMPA.z0 + 0.006, 1], [LOTE.z1 - e - 0.006, -1]] as const) if (s < 0 || x + 0.6 < RAMPA.boca) b.por(cor, faixaInclinada(x, x + 0.6, p + 0.3, q + 0.3, 0.16, z, s), 0, 0, 0, NO_CHAO);
  }
  // barra que avisa antes de o teto avisar
  const [zb0, zb1] = [RAMPA.z0, LOTE.z1 - e];
  b.caixa(m.metalEscuro, RAMPA.boca + 0.16, RAMPA.boca + 0.2, 2.32, TETO, zb0, zb1, 1, ENFEITE);
  placa(b, 'altura', RAMPA.boca + 0.215, 2.39, (zb0 + zb1) / 2, 1.5, Math.PI / 2);
}

/** Faixa pintada na parede entre dois pontos de alturas diferentes. */
function faixaInclinada(x0: number, x1: number, y0: number, y1: number, altura: number, z: number, vira: 1 | -1): BufferGeometry {
  const g = new BufferGeometry();
  const p = [x0, y0, z, x1, y1, z, x0, y0 + altura, z, x1, y1 + altura, z];
  g.setAttribute('position', new BufferAttribute(new Float32Array(p), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), 2));
  g.setIndex(vira > 0 ? [0, 1, 2, 2, 1, 3] : [0, 2, 1, 2, 3, 1]);
  g.computeVertexNormals();
  return g;
}

function escada(b: Montador, m: Materiais): void {
  const { x0, x1, degraus } = ESCADA;
  for (let i = 0; i < degraus; i++) {
    const d = degrau(i);
    b.caixa(m.cimento, x0, x1, -0.1, d.y, d.z0, d.z1);
    b.caixa(m.liso('#d8a31c', 0.7), x0, x1, d.y, d.y + 0.004, d.z0, d.z0 + 0.04, 1, ENFEITE);
    if (i % 2 === 0) b.caixa(m.metalEscuro, x0 - 0.05, x0 - 0.02, 0, d.y + 0.92, d.z0 + 0.08, d.z0 + 0.11, 1);
  }
  const [a, c] = [degrau(0), degrau(degraus - 1)];
  const [dy, dz] = [c.y - a.y, c.z0 - a.z0];
  const g = new CylinderGeometry(0.025, 0.025, Math.hypot(dy, dz), 8);
  b.por(m.metalEscuro, g, x0 - 0.035, (a.y + c.y) / 2 + 0.92, (a.z0 + c.z0) / 2 + 0.09, ENFEITE, new Euler(Math.atan2(dz, dy), 0, 0));
}

function luzes(b: Montador, m: Materiais): void {
  for (const [x, z, deitada] of [[9.6, 13, false], [9.6, 22, false], [-2.4, 13.2, true], [-12.6, 13.2, true], [-2.4, 20.6, true], [-7.2, 20.6, true], [2.4, 20.6, true]] as const) {
    const [l, c] = deitada ? [0.62, 0.06] : [0.06, 0.62];
    b.caixa(m.branco, x - l - 0.03, x + l + 0.03, TETO - 0.05, TETO, z - c - 0.03, z + c + 0.03, 1, ENFEITE);
    b.caixa(m.lampada, x - l, x + l, TETO - 0.09, TETO - 0.05, z - c, z + c, 1, { solido: false, sombra: false });
  }
  for (const [x, z, vira] of POSTES_ALTOS) {
    const y = ANDAR.y;
    b.por(m.metalEscuro, new CylinderGeometry(0.05, 0.07, 4.6, 10), x, y + 2.3, z);
    b.caixa(m.metalEscuro, x - 0.03, x + 0.03, y + 4.5, y + 4.56, Math.min(z, z + vira * 1.1), Math.max(z, z + vira * 1.1), 1, ENFEITE);
    b.caixa(m.metalClaro, x - 0.14, x + 0.14, y + 4.4, y + 4.5, z + vira * 0.9 - 0.25, z + vira * 0.9 + 0.25, 1, ENFEITE);
  }
}

/** Linhas dos lados e do fundo e o número na boca da vaga, de pé para quem está no corredor. */
function pintarVaga(b: Montador, m: Materiais, { id, vaga, paralela }: VagaMarcada): void {
  const y = (vaga.y ?? 0) + 0.006;
  const tinta = m.tinta(vaga.y ? '#e8e5da' : '#e2b53a');
  const quad = cantos(vaga);
  const linha = ([ax, az]: readonly [number, number], [bx, bz]: readonly [number, number]) => {
    const c = Math.hypot(bx - ax, bz - az);
    const g = new PlaneGeometry(0.1, c);
    const uv = g.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.06 + ax * 0.13, (uv.getY(i) * c) / 1.7);
    g.rotateX(-Math.PI / 2);
    b.por(tinta, g, (ax + bx) / 2, y, (az + bz) / 2, NO_CHAO, new Euler(0, Math.atan2(bx - ax, bz - az), 0));
  };
  const [fe, fd, td, te] = quad as [[number, number], [number, number], [number, number], [number, number]];
  linha(fe, te);
  linha(fd, td);
  if (paralela) linha(fe, fd);
  const [s, c] = [Math.sin(vaga.rumo), Math.cos(vaga.rumo)];
  const largura = 0.36;
  const boca = paralela ? 0 : vaga.comprimento / 2 - 0.55;
  [...id].forEach((n, i) => {
    const g = new PlaneGeometry(largura, 0.62);
    const uv = g.attributes.uv!;
    for (let k = 0; k < uv.count; k++) uv.setX(k, (Number(n) + 0.1 + uv.getX(k) * 0.8) / 10);
    g.rotateX(-Math.PI / 2);
    // quem lê está na boca, olhando para o fundo: a direita dele é a esquerda de quem estaciona de ré
    const lado = (i - (id.length - 1) / 2) * largura;
    b.por(m.numeros, g, vaga.x + s * boca + c * lado, y + 0.002, vaga.z + c * boca - s * lado, NO_CHAO, new Euler(0, vaga.rumo, 0));
  });
}
