import { ABRIGOS, CABINE, CANCELAS, EXTINTORES } from '../../lugares/restaurante/moveis';
import { ANDAR, DEPOSITO, ESCADA, FAIXA, LOTE, PILAR, PILARES, RAMPA, SALAO } from '../../lugares/restaurante/medidas';
import { alturaRampa } from '../../lugares/restaurante/pedaco';
import { VAGAS } from '../../lugares/restaurante/vagas';
import { cantos, noMapa } from '../../mapa/vaga';
import { sorteio } from '../ruido';
import { TETO } from './claridade';
import type { Decalques } from './decalques';
import { COM_PAREDE, FACES } from './paredes';
import { JUNTAS_ALTO, JUNTAS_X, JUNTAS_Z } from './piso';

type P2 = readonly [x: number, z: number];

const AMARELA = '#e6b12c';
/** Rumo de quem anda para +Z, -Z, -X e +X. */
const [FUNDO, RUA, SAIDA, VOLTA] = [0, Math.PI, -Math.PI / 2, Math.PI / 2];

/** Vagas de uso reservado: a mais perto da faixa de pedestres e a do lado. */
const RESERVADAS: Readonly<Record<string, 'pcd' | 'idoso'>> = { 4: 'pcd', 3: 'idoso' };

/** Curva macia entre dois rumos retos, passando perto da esquina. */
function curva([ax, az]: P2, [ex, ez]: P2, [bx, bz]: P2, partes = 14): P2[] {
  return Array.from({ length: partes + 1 }, (_, i): P2 => {
    const t = i / partes;
    const [p, q, r] = [(1 - t) ** 2, 2 * t * (1 - t), t * t];
    return [ax * p + ex * q + bx * r, az * p + ez * q + bz * r];
  });
}

/** O caminho de cada roda, com a bitola de um carro comum. */
function deRodas(caminho: readonly P2[], lado: number): P2[] {
  return caminho.map(([x, z], i): P2 => {
    const [a, b] = [caminho[Math.max(0, i - 1)]!, caminho[Math.min(caminho.length - 1, i + 1)]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    return [x - ((b[1] - a[1]) / l) * lado, z + ((b[0] - a[0]) / l) * lado];
  });
}

/** Se passa uma roda ali, sem atravessar parede nem pilar. */
function cabeRoda([x, z]: P2, y: number): boolean {
  const F = 0.3;
  if (x < LOTE.x0 + LOTE.parede + F || x > LOTE.x1 - LOTE.parede - F) return false;
  if (y) return z > ANDAR.z0 + 0.15 + F && z < RAMPA.z0 - 0.2 - F;
  if (z < 0.2 + F || z > (x > RAMPA.x0 ? LOTE.z1 - LOTE.parede : RAMPA.z0 - 0.2) - F) return false;
  if (x > SALAO.x0 - F && x < SALAO.x1 + F && z < SALAO.z1 + F) return false;
  if (x < DEPOSITO.x1 + F && z > DEPOSITO.z - F) return false;
  return PILARES.every(([px, pz]) => Math.hypot(x - px, z - pz) > PILAR / 2 + 0.2);
}

/** Por onde todo mundo vira: é onde o pneu risca o piso. */
const CURVAS: readonly { p: readonly [P2, P2, P2]; y: number; vezes: number }[] = [
  { p: [[9.9, 8.6], [9.9, 13.1], [4, 13.1]], y: 0, vezes: 3 },
  { p: [[9.8, 21.5], [9.8, 27.4], [6.2, 27.4]], y: 0, vezes: 3 },
  { p: [[-7.5, 13], [-12.6, 13], [-12.6, 6]], y: 0, vezes: 3 },
  { p: [[-10, 27.4], [-13.4, 27.4], [-13.4, 21]], y: ANDAR.y, vezes: 2 },
  { p: [[-13.4, 22], [-13.4, 18.1], [-7, 18.1]], y: ANDAR.y, vezes: 2 },
];

/** O que o uso deixa: junta de dilatação, pneu, óleo, ralo e canaleta. Vem antes da tinta, que foi passada por cima. */
export function gastarPiso(d: Decalques): void {
  const r = sorteio(181);
  const junta = (a: P2, b: P2, y = 0) => d.risco('junta', a, b, 0.07, y);
  for (const x of JUNTAS_X) junta([x, x > SALAO.x0 && x < SALAO.x1 ? ANDAR.z0 : 0.2], [x, x > RAMPA.x0 ? LOTE.z1 - 0.15 : x < DEPOSITO.x1 ? DEPOSITO.z : RAMPA.z0 - 0.2]);
  for (const z of JUNTAS_Z) {
    if (z < ANDAR.z0) for (const [a, b] of [[LOTE.x0 + 0.15, SALAO.x0], [SALAO.x1, LOTE.x1 - 0.15]] as const) junta([a, z], [b, z]);
    else junta([z > DEPOSITO.z ? DEPOSITO.x1 : LOTE.x0 + 0.15, z], [LOTE.x1 - 0.15, z]);
  }
  for (const x of JUNTAS_ALTO.x) junta([x, ANDAR.z0 + 0.15], [x, RAMPA.z0 - 0.2], ANDAR.y);
  for (const z of JUNTAS_ALTO.z) junta([LOTE.x0 + 0.15, z], [LOTE.x1 - 0.15, z], ANDAR.y);

  for (const { p, y, vezes } of CURVAS) for (let k = 0; k < vezes; k++) {
    const [fx, fz] = [(r() - 0.5) * 0.9, (r() - 0.5) * 0.9];
    const caminho = curva([p[0][0] + fx, p[0][1]], [p[1][0] + fx, p[1][1] + fz], [p[2][0], p[2][1] + (Math.abs(p[2][0] - p[1][0]) > 1 ? fz : 0)]);
    const alfa = 0.55 + r() * 0.45;
    for (const s of [-0.72, 0.72]) d.fita('pneu', deRodas(caminho, s), 0.2, y, { alfa }, (t) => Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.7);
  }
  // quem entrou de ré na vaga, com pressa
  for (const v of VAGAS) {
    if (v.paralela || r() < 0.55) continue;
    const { vaga } = v;
    const y = vaga.y ?? 0;
    const lado = r() < 0.5 ? 1 : -1;
    const alfa = 0.5 + r() * 0.3;
    const rodas = [lado, -lado].map((l) => {
      const caminho = curva(noMapa(vaga, vaga.comprimento / 2 + 2.4, l * 2.6), noMapa(vaga, vaga.comprimento / 2 + 2, 0), noMapa(vaga, 0.4, 0), 10);
      return [-0.72, 0.72].map((s) => deRodas(caminho, s));
    }).find((par) => par.every((c) => c.every((p) => cabeRoda(p, y))));
    for (const c of rodas ?? []) d.fita('pneu', c, 0.18, y, { alfa }, (t) => Math.sin(Math.PI * t));
  }

  // o motor pinga na frente da vaga, que é para onde fica o bico
  for (const { vaga, paralela } of VAGAS) {
    if (r() < 0.22) continue;
    const [x, z] = noMapa(vaga, vaga.comprimento / 2 - (paralela ? 1.5 : 1.25) - r() * 0.4, (r() - 0.5) * 0.5);
    const t = 0.4 + r() * 0.6;
    d.noChao(r() < 0.5 ? 'oleo1' : 'oleo2', x, z, r() * 6.283, t, t * (0.8 + r() * 0.5), vaga.y ?? 0, { alfa: 0.7 + r() * 0.3 });
    const [px, pz] = noMapa(vaga, vaga.comprimento / 2 - 2 - r() * 1.4, (r() - 0.5) * 0.9);
    d.noChao('respingo', px, pz, r() * 6.283, 0.4, 0.5, vaga.y ?? 0);
  }

  const canaleta = (a: P2, b: P2, y: (x: number) => number = () => 0) => {
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const n = Math.round(l / 0.5);
    const em = (t: number): P2 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const rumo = Math.atan2(b[0] - a[0], b[1] - a[1]) + Math.PI / 2;
    for (let i = 0; i < n; i++) {
      const [x, z] = em((i + 0.5) / n);
      d.noChao('grelha', x, z, rumo, l / n - 0.012, 0.2, y(x));
    }
  };
  canaleta([SALAO.x1 + 0.3, 10.12], [12, 10.12]);
  canaleta([-14.6, 10.12], [ESCADA.x0 - 0.15, 10.12]);
  canaleta([RAMPA.x0 + 0.12, RAMPA.z0 + 0.05], [RAMPA.x0 + 0.12, RAMPA.z1 - 0.05]);
  for (const [x, z, y] of [[8.2, 18.6, 0], [-1.2, 14.9, 0], [-13.4, 24, ANDAR.y], [0, 18.2, ANDAR.y], [9, 18.2, ANDAR.y]] as const) {
    d.noChao('oleo2', x, z, 0.4, 1.1, 1, y, { alfa: 0.35 });
    d.noChao('grelha', x, z, 0, 0.32, 0.32, y);
  }
}

/** Linha de vaga só uma vez, mesmo quando é de duas. */
function linhas(d: Decalques): void {
  const tracada = new Set<string>();
  for (const { vaga, paralela } of VAGAS) {
    const y = vaga.y ?? 0;
    const o = { tinta: y ? '#ffffff' : AMARELA };
    const [fe, fd, td, te] = cantos(vaga) as [[number, number], [number, number], [number, number], [number, number]];
    const pares: (readonly [P2, P2])[] = [[te, fe], [td, fd], ...(paralela ? [[fe, fd] as const] : [])];
    for (const [a, b] of pares) {
      const chave = [y, ...[a, b].map((p) => p.map((v) => v.toFixed(1)).join()).sort()].join();
      if (tracada.has(chave)) continue;
      tracada.add(chave);
      d.risco('faixa', a, b, 0.12, y, o);
    }
  }
}

/** Área onde não se para, em listras. */
function hachura(d: Decalques, x0: number, x1: number, z0: number, z1: number, y = 0): void {
  const LADO = 1.2;
  for (let x = x0; x < x1 - 0.01; x += LADO) for (let z = z0; z < z1 - 0.01; z += LADO) {
    const [l, c] = [Math.min(LADO, x1 - x), Math.min(LADO, z1 - z)];
    // quem anda para +Z tem o -X à direita
    d.noChao('hachura', x + l / 2, z + c / 2, 0, l, c, y, { recorte: [1 - l / LADO, 1, 0, c / LADO] });
  }
  const volta: readonly P2[] = [[x0, z0], [x1, z0], [x1, z1], [x0, z1], [x0, z0]];
  for (let i = 0; i < 4; i++) d.risco('faixa', volta[i]!, volta[i + 1]!, 0.1, y, { tinta: AMARELA });
}

/** Vagas numeradas, setas, faixa de pedestre e o que mais o cliente não lê. */
export function pintarPiso(d: Decalques): void {
  linhas(d);
  for (const { id, nome, vaga, paralela } of VAGAS) {
    const y = vaga.y ?? 0;
    const boca = paralela ? 0 : vaga.comprimento / 2 - 0.55;
    const [x, z] = noMapa(vaga, boca, 0);
    // de pé para quem está no corredor, olhando para o fundo da vaga
    d.escreverNoChao(nome, x, z, vaga.rumo + Math.PI, 0.66, 0.36, y);
    const quem = RESERVADAS[id];
    if (!quem) continue;
    const [px, pz] = noMapa(vaga, 0.35, 0);
    d.noChao(quem, px, pz, vaga.rumo + Math.PI, 1.5, 1.5, y);
  }
  for (const { v, x, z, n } of COM_PAREDE) {
    const quem = RESERVADAS[v.id];
    if (quem) d.naParede(quem, x, 2.12, z, n, 0.42);
  }

  const seta = (x: number, z: number, rumo: number, y = 0) => d.noChao('seta', x, z, rumo, 0.8, 2.4, y);
  const vira = (x: number, z: number, rumo: number, y = 0) => d.noChao('curva', x, z, rumo, 1.5, 2.25, y);
  seta(9.95, 3, FUNDO);
  vira(9.2, 11.7, FUNDO);
  seta(10.6, 17.6, FUNDO);
  vira(9.6, 23.4, FUNDO);
  seta(3, 13, SAIDA);
  vira(-10.4, 13, SAIDA);
  seta(-12.8, 6.8, RUA);
  seta(-6, 18.1, VOLTA, ANDAR.y);
  seta(5.5, 18.1, VOLTA, ANDAR.y);
  vira(-13.6, 24.6, RUA, ANDAR.y);
  d.noChao('saidaChao', -3.2, 13, SAIDA, 2.3, 1.5);
  d.noChao('saidaChao', -12.75, 9, RUA, 2.4, 1.5);
  d.noChao('pare', -12.75, 2.6, RUA, 2.1, 1.35);
  d.risco('faixa', [-14.5, 1.3], [-11, 1.3], 0.34);

  // faixa de entrega: o cliente para aqui e larga a chave
  for (const s of [-1, 1]) {
    const { portao: [xa, za], fim: [xb, zb], largura } = FAIXA;
    d.risco('faixa', [xa + (s * largura) / 2, za + 0.4], [xb + (s * largura) / 2, zb + 1.9], 0.12, 0, { tinta: AMARELA });
  }

  // faixa de pedestre: das vagas até a porta de lado do salão
  for (let x = SALAO.x1 + 0.55; x < 11.9; x += 0.8) d.noChao('barra', x, 9.05, 0, 0.42, 1.3);

  hachura(d, SALAO.x1 + 0.1, 7.9, 0.75, 2.6);
  hachura(d, LOTE.x0 + 2.45, DEPOSITO.x1 - 0.1, 17.3, DEPOSITO.z - 0.05);
  hachura(d, 13.2, LOTE.x1 - 0.2, 26.4, 28.95);
  hachura(d, RAMPA.boca + 0.05, RAMPA.x0, 23.3, 25.6);
  // onde fica extintor não se encosta nada
  for (const { x0, x1, z0, z1 } of [...ABRIGOS, ...EXTINTORES]) {
    const naLateral = x0 === SALAO.x1;
    const l = Math.max(0.6, x1 - x0 + 0.12);
    if (naLateral) d.noChao('quadrado', x1 + 0.22, (z0 + z1) / 2, 0, 0.6, 0.6);
    else d.noChao('quadrado', (x0 + x1) / 2, z0 - 0.24, 0, l, 0.6);
  }
}

/** Escuro de contato: ao pé de toda parede, em volta de cada pilar e do que está pousado no piso. */
export function sombrearPiso(d: Decalques): void {
  for (const { a, b, y0, y1 } of FACES) d.aoPeDe(a, b, y0, y1 === TETO ? 0.8 : 0.45, y1 === TETO ? 0.75 : 0.45);
  for (const [x, z] of PILARES) d.noChao('sombraRedonda', x, z, 0, 1.15, 1.15, 0, { alfa: 0.85 });
  for (const { x0, x1, z0, z1 } of [CABINE, ...CANCELAS]) d.noChao('sombraRedonda', (x0 + x1) / 2, (z0 + z1) / 2, 0, (x1 - x0) * 1.35 + 0.3, (z1 - z0) * 1.35 + 0.3, 0, { alfa: 0.8 });
  // ao pé das paredes da rampa, subindo com ela
  for (const [z, s] of [[RAMPA.z0, 1], [LOTE.z1 - LOTE.parede, -1]] as const) for (let x = RAMPA.x1; x < RAMPA.x0 - 0.01; x += 0.8) {
    const x1 = Math.min(x + 0.8, s > 0 ? RAMPA.boca : RAMPA.x0);
    if (x1 <= x) continue;
    const [p, q] = [[x, alturaRampa(x)], [x1, alturaRampa(x1)]] as const;
    const [u, v] = s > 0 ? [p, q] : [q, p];
    d.colar('sombra', [[u[0], u[1] + 0.012, z], [u[0], u[1] + 0.012, z + s * 0.5], [v[0], v[1] + 0.012, z + s * 0.5], [v[0], v[1] + 0.012, z]], { alfa: 0.55 });
  }
}
