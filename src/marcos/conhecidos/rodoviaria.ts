import { type Acabamento, acabamento } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { Ponto } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { INTERIORES, type Interior } from '../interiores';
import { ACM, ALUMINIO, PRETO, escrever, luminaria } from '../pecas';
import { moita } from '../plantas';
import { GRAMA, forrar } from './chaos';
import { type Marco, type Obrado, lugarDeGente, solido } from './marco';
import { banco, lixeira } from './mobilia';
import { AROEIRA, arvore, tapeteDeFolhas } from './verde';

/*
 * Terminal rodoviário: caixa baixa e comprida debaixo de uma laje com testeira azul nervurada, mais funda nas pontas,
 * quatro empenas atravessadas (azuis, ou com treliça amarela e vidro no meio), a pirâmide de chapa, mãos-francesas
 * amarelas do lado de fora da parede, painéis laranja e o muro de pedra avermelhada na ponta da Rua Paraná.
 * Contorno do OpenStreetMap; medidas contadas nas nervuras da testeira em fotos de licença livre. As duas empenas do
 * fim, os bancos e os números das plataformas são palpite.
 * Base local: x ao longo da calçada dos táxis, a partir da Rua Paraná; z para ela; do outro lado encostam os ônibus.
 */
const F: Ponto = [-798.41, -505.14];
const D = { dx: 0.75398, dz: -0.6569 };
const [L, W] = [93.68, 33.77];
const mapa = (x: number, z: number): Ponto => [F[0] + x * D.dx - z * D.dz, F[1] + x * D.dz + z * D.dx];

const AZUL = acabamento('liso', '#4f7eb0', { aspereza: 0.65, sujeira: 0.45 });
const RUFO = acabamento('liso', '#7f9ab4', { aspereza: 0.6, sujeira: 0.3 });
const AMARELO = acabamento('liso', '#c9962c', { aspereza: 0.65, sujeira: 0.4 });
const CHUMBO = acabamento('liso', '#5f6d7b', { aspereza: 0.65, sujeira: 0.35 });
const CHAPA = acabamento('fibrocimento', '#cfd4d4', { aspereza: 0.65, baixo: 'mofo', falha: 0.22, sujeira: 0.5 });
const LARANJA = acabamento('liso', '#cc5a2a', { aspereza: 0.75, sujeira: 0.4 });
const PALHA = acabamento('liso', '#c9c2b2', { aspereza: 0.75, sujeira: 0.45 });
const CAL = acabamento('reboco', '#dedacf', { sujeira: 0.6 });
const FORRO = acabamento('liso', '#b9b6ae', { aspereza: 0.9, sujeira: 0.4 });
const LAJOTA = acabamento('bloquete', '#a98a78', { sujeira: 0.5 });
const PEDRA = acabamento('pedra', '#a8705c', { sujeira: 0.5 });
const PATIO = acabamento('asfaltoVelho', '#a39a92', { sujeira: 0.35 });
const TINTA = acabamento('liso', '#d2b23a', { aspereza: 1.1, sujeira: 0.5 });
const CAL_CHAO = acabamento('liso', '#cfccc4', { aspereza: 1.2, sujeira: 0.5 });
const CORPO = { x0: 1.4, x1: L - 1.4, z0: -26.6, z1: -5.6 };
/** Beira da laje, em x e z. */
const [A0, A1, B0, B1] = [-0.8, L + 0.8, -W - 0.4, 0.5];
/** Empenas pela conta das nervuras (43 cm): x de um lado, do outro, e se tem a treliça. */
const EMPENAS = [[25.1, 30.2, true], [30.3, 35.4, false], [47.1, 59, true], [67.5, 72.6, false], [83.4, 88.5, false]] as const;
/** Onde ficam as mãos-francesas. */
const APOIOS = Array.from({ length: 10 }, (_, i) => 7.25 + i * 9.25);
/** Aroeiras do barranco entre a rua dos táxis e o estacionamento: x, z e tamanho. */
const AROEIRAS = [[12, 8.6, 0.95], [26.5, 8.2, 1.1], [55.5, 8.4, 1.15], [70, 9, 0.85]] as const;
const [PE, FAIXA, FUNDA] = [3.5, 1.3, 0.72];

export const rodoviaria: Marco = {
  id: 'rodoviaria',
  nome: 'Terminal rodoviário',
  centro: mapa(L / 2, -W / 2),
  raio: 62,
  ocupa: [[mapa(-1, 1), mapa(L + 1, 1), mapa(L + 1, -W - 1), mapa(-1, -W - 1)]],
  pisos: [[mapa(-0.6, 0.4), mapa(L + 0.6, 0.4), mapa(L + 0.6, -W - 9.4), mapa(-0.6, -W - 9.4)]],
  paredes: [[mapa(CORPO.x0, CORPO.z1), mapa(CORPO.x1, CORPO.z1), mapa(CORPO.x1, CORPO.z0), mapa(CORPO.x0, CORPO.z0)]],
  erguer,
};

function erguer(o: Obrado): void {
  const { m, chao } = o;
  const alturas = (...zs: number[]) => zs.flatMap((z) => [0, 0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1].map((t) => chao(...mapa(L * t, z))));
  const media = (v: number[]) => v.reduce((s, a) => s + a, 0) / v.length;
  // a calçada segue a rua dos táxis; por dentro o piso é reto
  const frente = media(alturas(0.3)) + 0.2;
  const fundo = Math.max(...alturas(-W)) + 0.2;
  m.com({ solo: Math.min(frente, fundo) - 0.2, semente: 0.61 }, () => m.em({ x: F[0], z: F[1], dx: D.dx, dz: D.dz }, () => {
    pisos(o, frente, fundo);
    corpo(o, frente, fundo);
    laje(o, frente + PE);
    apoios(o, frente, fundo, frente + PE);
    moveis(o, frente, fundo);
    canteiros(o, fundo);
  }));
  // pátio dos ônibus: asfalto manchado, da plataforma até a grama
  const patio: Ponto[] = [mapa(-0.6, -W), mapa(L + 0.6, -W), mapa(L + 0.6, -W - 9.4), mapa(-0.6, -W - 9.4)];
  m.com({ semente: 0.61 }, () => {
    forrar(o, patio, PATIO, 0.05, 6);
    for (const [i, [x, z]] of AROEIRAS.entries()) tapeteDeFolhas(o, ...mapa(x, z), 3.4, 14, false, chao, 1320 + i, (p, q) => (p - F[0]) * -D.dz + (q - F[1]) * D.dx > 6.6);
  });
}

function pisos(o: Obrado, y: number, yf: number): void {
  const { m, chao } = o;
  m.marcar('piso');
  const base = Math.min(...[0, 0.5, 1].flatMap((t) => [chao(...mapa(L * t, 0)), chao(...mapa(L * t, -W))])) - 1;
  const n = m.simples ? 6 : 16;
  const rua = (x: number, z: number, alto: number): P3 => [x, chao(...mapa(x, z)) + alto, z];
  m.com({ classe: 'chao', solo: -99 }, () => {
    for (let i = 0; i < n; i++) {
      const [a, b] = [(L * i) / n, (L * (i + 1)) / n];
      // calçada de bloco avermelhado, da guia até a parede
      m.face([rua(a, 0.2, 0.14), rua(b, 0.2, 0.14), [b, y, -3.4], [a, y, -3.4]], LAJOTA);
      m.piso(a, b, y, CORPO.z1, -3.4, LAJOTA);
      m.face([rua(a, 0.36, -0.1), rua(b, 0.36, -0.1), rua(b, 0.36, 0.14), rua(a, 0.36, 0.14)], CONCRETO);
      m.face([rua(a, 0.36, 0.14), rua(b, 0.36, 0.14), rua(b, 0.2, 0.14), rua(a, 0.2, 0.14)], CONCRETO);
      m.piso(a, b, yf, -W, CORPO.z0, CONCRETO);
      m.piso(a, b, yf + 0.008, -W + 0.02, -W + 0.2, TINTA);
      m.placa(a, b, base, yf, -W, CONCRETO);
    }
  });
  // a frente da plataforma, vista do pátio
  m.em({ x: L, z: -W, dx: -1, dz: 0 }, () => m.placa(0, L, base, yf, 0, TINTA, { topo: yf }));
  for (const [x, s] of [[0, -1], [L, 1]] as const) {
    m.com({ classe: 'chao', solo: -99 }, () => m.face([[Math.min(x, x - s * 1.4), y, CORPO.z1], [Math.max(x, x - s * 1.4), y, CORPO.z1], [Math.max(x, x - s * 1.4), yf, CORPO.z0], [Math.min(x, x - s * 1.4), yf, CORPO.z0]], CONCRETO));
    const f: P3[] = [[x, base, CORPO.z1], [x, base, -W], [x, yf, -W], [x, yf, CORPO.z0], [x, y, CORPO.z1]];
    m.face(s < 0 ? [...f].reverse() : f, PEDRA);
  }
  if (m.simples) return;
  m.com({ classe: 'tinta', solo: -99 }, () => {
    // baias oblíquas em amarelo, e a faixa de pedestre em frente ao acesso
    const risca = (x0: number, z0: number, x1: number, z1: number, l: number, a: Acabamento) => {
      const c = Math.hypot(x1 - x0, z1 - z0);
      const [nx, nz] = [(-(z1 - z0) / c) * (l / 2), ((x1 - x0) / c) * (l / 2)];
      const q: P3[] = [rua(x0 + nx, z0 + nz, 0.075), rua(x1 + nx, z1 + nz, 0.075), rua(x1 - nx, z1 - nz, 0.075), rua(x0 - nx, z0 - nz, 0.075)];
      m.face(q, a);
    };
    for (let i = 0; i <= 12; i++) { const x = 6 + i * 6.6; risca(x, -W - 0.3, x + 2.2, -W - 3.4, 0.12, TINTA); }
    for (let i = 0; i < 6; i++) risca(37.4 + i * 0.95, 5.2, 37.4 + i * 0.95, 0.7, 0.45, CAL_CHAO);
  });
}

const LOJAS: readonly Interior[] = ['recepcao', 'lanchonete', 'conveniencia', 'recepcao', 'papelaria', 'recepcao', 'lanchonete', 'recepcao', 'farmacia', 'recepcao'];
/** O que cada vão de metro e meio tem: vidro inteiro, vidro com painel laranja embaixo e em cima, ou painel cor de palha. */
const PANOS = 'LVLPLVVLVLPV';

function corpo(o: Obrado, y: number, yf: number): void {
  const { m, x } = o;
  m.marcar('corpo');
  const { x0, x1, z0, z1 } = CORPO;
  const teto = y + PE;
  const base = Math.min(y, yf) - 0.5;
  m.caixa(x0, x1, base, teto, z0, z1, CAL, 'ed', { topo: teto });
  for (const s of [1, -1] as const) {
    const piso = s > 0 ? y : yf;
    // x corre da esquerda para a direita de quem olha
    m.em({ x: s > 0 ? 0 : L, z: s > 0 ? z1 : z0, dx: s, dz: 0 }, () => {
      const v = 1.5;
      // ponta de parede caiada, depois os vãos de vidro e painel até a outra ponta
      const [e, n] = [s > 0 ? 7 : 4.6, s > 0 ? 54 : 56];
      const d = e + n * v;
      const vao = piso + 2.62;
      m.placa(x0, e, base, teto, 0, CAL, { topo: teto });
      m.placa(d, x1, base, teto, 0, CAL, { topo: teto });
      m.placa(e, d, base, piso, 0, CONCRETO);
      m.placa(e, d, vao, teto, 0, PRETO);
      for (let i = 0; i < n; i += 6) {
        const [a, b] = [e + i * v, e + Math.min(n, i + 6) * v];
        x.vitrine(m, a, b, piso, vao, 0.01, INTERIORES.indexOf(LOJAS[(i / 6 + (s > 0 ? 0 : 4)) % LOJAS.length]!), piso, [a, b], 0.8);
      }
      if (m.simples) return m.placa(e, d, piso, piso + 0.8, 0.03, LARANJA);
      for (let i = 0; i < n; i++) {
        const [a, b] = [e + i * v, e + (i + 1) * v];
        const porta = i % 18 === 10 || i % 18 === 11;
        const q = porta ? 'V' : PANOS[(i * (s > 0 ? 1 : 5)) % PANOS.length];
        if (q === 'L') { m.placa(a, b, piso, piso + 0.78, 0.03, LARANJA); if (i % 3) m.placa(a, b, piso + 2.1, vao, 0.03, LARANJA); }
        if (q === 'P') m.placa(a, b, piso, vao, 0.03, PALHA);
        m.com({ classe: 'miudo' }, () => {
          m.caixa(a - 0.035, a + 0.035, piso, vao, 0, 0.09, PRETO, 'fed');
          if (!porta) m.caixa(a, b, piso + 0.76, piso + 0.82, 0, 0.08, PRETO, 'fcb');
          m.caixa(a, b, piso + 2.07, piso + 2.13, 0, 0.08, PRETO, 'fcb');
        });
        if (porta && i % 18 === 10) escrever(o, s > 0 ? 'EMBARQUE' : 'DESEMBARQUE', a + 0.4, b + v - 0.4, piso + 2.2, piso + 2.52, 0.05, '#ffffff', { brilho: 0.6 });
      }
      // veneziana escura entre o vidro e a laje, em toda a volta
      m.com({ classe: 'miudo' }, () => { for (let h = vao + 0.12; h < teto - 0.08; h += 0.2) m.caixa(e, d, h, h + 0.07, 0, 0.07, acabamento('liso', '#4b4744', { aspereza: 0.8 }), 'fcb'); });
    });
  }
  // na ponta da Rua Paraná: muro de pedra avermelhada com a viga cinza
  const z = z1 - 0.4;
  m.caixa(-0.35, 0, y - 1.6, y + 1.9, z - 8, z, PEDRA, 'fted', { topo: y + 1.9 });
  m.caixa(-0.42, 0.06, y + 1.9, y + 2.35, z - 8, z + 0.6, CHUMBO, 'ftedcb');
  solido(o, -0.4, 0, y - 1.6, y + 2.3, z - 8, z);
}

/** Laje com a testeira nervurada; `y` é a altura do forro. */
function laje(o: Obrado, y: number): void {
  const { m } = o;
  m.marcar('laje');
  const [yb, yt] = [y - FUNDA, y + FAIXA];
  const nervura = 0.43;
  // nas frentes a faixa é funda só nas pontas e sobe em chanfro; nas cabeceiras é funda inteira
  const canto: readonly Ponto[] = [[A0, B1], [A1, B1], [A1, B0], [A0, B0]];
  canto.forEach((p, i) => m.entre(p, canto[(i + 1) % 4]!, (l) => {
    const cab = i % 2 === 1;
    const [t0, t1] = [2.1, 3.4];
    const barra = (x: number) => { if (cab) return yb; const d = Math.min(x, l - x); return d < t0 ? yb : d < t1 ? yb + ((d - t0) / (t1 - t0)) * FUNDA : y; };
    const cortes = cab ? [0, l] : [0, t0, t1, l - t1, l - t0, l];
    for (let k = 0; k + 1 < cortes.length; k++) {
      const [a, b] = [cortes[k]!, cortes[k + 1]!];
      m.face([[a, barra(a), 0], [b, barra(b), 0], [b, yt, 0], [a, yt, 0]], AZUL, { topo: yt });
    }
    m.caixa(-0.04, l + 0.04, yt - 0.02, yt + 0.09, -0.2, 0.05, RUFO, 'fctb');
    if (!m.simples) m.com({ classe: 'miudo' }, () => { for (let x = nervura; x < l - 0.1; x += nervura) m.caixa(x - 0.022, x + 0.022, barra(x), yt, 0, 0.035, AZUL, 'fed'); });
    // costas da parte funda, para quem está embaixo da laje
    m.em({ x: l, z: -0.1, dx: -1, dz: 0 }, () => {
      if (cab) return m.placa(0, l, yb, y, 0, FORRO);
      m.placa(0, t0, yb, y, 0, FORRO);
      m.placa(l - t0, l, yb, y, 0, FORRO);
      m.face([[t0, yb, 0], [t1, y, 0], [t0, y, 0]], FORRO);
      m.face([[l - t1, y, 0], [l - t0, yb, 0], [l - t0, y, 0]], FORRO);
    });
  }));
  m.com({ luz: 0.6 }, () => m.piso(A0, A1, y, B0, B1, FORRO, true));
  m.piso(A0, A1, yt - 0.05, B0, B1, CHAPA);
  const topo = yt - 0.05;
  for (const [e, d, trelica] of EMPENAS) {
    const w = (d - e) / 2;
    const x = (e + d) / 2;
    const cume = topo + w * 0.95;
    m.face([[e, topo, B1 - 0.1], [x, cume, B1 - 0.1], [x, cume, B0 + 0.1], [e, topo, B0 + 0.1]], CHAPA, { girar: true });
    m.face([[x, cume, B1 - 0.1], [d, topo, B1 - 0.1], [d, topo, B0 + 0.1], [x, cume, B0 + 0.1]], CHAPA, { girar: true });
    for (const s of [1, -1]) m.em({ x, z: s > 0 ? B1 : B0, dx: s, dz: 0 }, () => empena(o, w, topo, cume - topo, trelica));
  }
  // pirâmide de chapa, afastada da beira, entre a empena azul e a grande
  const [px, pz, k] = [41.3, -W * 0.42, 5];
  const c: P3[] = [[px - k, topo, pz + k], [px + k, topo, pz + k], [px + k, topo, pz - k], [px - k, topo, pz - k]];
  c.forEach((q, i) => m.face([q, c[(i + 1) % 4]!, [px, topo + 3.9, pz]], CHAPA));
  for (const q of c) m.tubo(q, [px, topo + 3.9, pz], 0.08, CHUMBO, 4);
}

/** Uma empena de frente, com x = 0 no meio: chapa azul, e no miolo da treliça vidro fosco com o gradeado amarelo. */
function empena(o: Obrado, w: number, y: number, h: number, trelica: boolean): void {
  const { m } = o;
  for (const s of [-1, 1]) m.tubo([s * (w + 0.05), y + 0.02, 0.02], [0, y + h + 0.03, 0.02], 0.09, RUFO, m.simples ? 3 : 4);
  const nervura = (q: number, y0: number) => { const y1 = y + h * (1 - Math.abs(q) / w); if (y1 - y0 > 0.1) m.caixa(q - 0.022, q + 0.022, y0, y1, 0, 0.035, AZUL, 'fed'); };
  if (!trelica) {
    m.face([[-w, y, 0], [w, y, 0], [0, y + h, 0]], AZUL, { topo: y + h });
    if (!m.simples) m.com({ classe: 'miudo' }, () => { for (let q = -w + 0.43; q < w; q += 0.43) nervura(q, y); });
    return;
  }
  const f = Math.min(1.75, w * 0.36);
  const [wi, hi] = [w - f, h * ((w - f) / w)];
  const yi = y + 0.14;
  m.face([[-w, y, 0], [-wi, yi, 0], [0, yi + hi, 0], [0, y + h, 0]], AZUL, { topo: y + h });
  m.face([[wi, yi, 0], [w, y, 0], [0, y + h, 0], [0, yi + hi, 0]], AZUL, { topo: y + h });
  m.face([[-w, y, 0], [w, y, 0], [wi, yi, 0], [-wi, yi, 0]], AZUL);
  m.com({ classe: 'vidro' }, () => m.face([[-wi, yi, -0.12], [wi, yi, -0.12], [0, yi + hi, -0.12]], acabamento('liso', '#a7a698'), { uvs: [[0, 0], [1, 0], [0.5, 1]], dados: [0, 1, 2].map(() => [wi * 2, hi, 0.3, 0.1]) }));
  const g = w > 4 ? 0.055 : 0.04;
  const cano = (x0: number, y0: number, x1: number, y1: number) => m.tubo([x0, y0, 0.01], [x1, y1, 0.01], g, AMARELO, m.simples ? 3 : 4);
  cano(-wi, yi, wi, yi); cano(-wi, yi, 0, yi + hi); cano(wi, yi, 0, yi + hi);
  if (m.simples) return;
  // seis vãos embaixo; montantes, e o xadrez de duas diagonais por vão até encontrar as águas
  const p = wi / 3;
  const alto = (q: number) => yi + hi * (1 - Math.abs(q) / wi);
  const passo = p * 1.15;
  for (let k = -2; k <= 2; k++) cano(k * p, yi, k * p, alto(k * p));
  for (let fila = 0; fila * passo < hi - 0.2; fila++) {
    const b = yi + fila * passo;
    if (fila) { const q = wi * (1 - (b - yi) / hi); cano(-q, b, q, b); }
    for (let k = -3; k < 3; k++) for (const [u, v] of [[k * p, (k + 1) * p], [(k + 1) * p, k * p]] as const) {
      if (alto(u) < b - 0.01) continue;
      // para onde a diagonal sai da empena
      let t = 1;
      for (let j = 1; j <= 10; j++) { const q = u + ((v - u) * j) / 10; if (b + (passo * j) / 10 > alto(q) + 0.01) { t = (j - 1) / 10; break; } }
      if (t > 0.15) cano(u, b, u + (v - u) * t, b + passo * t);
    }
  }
}

/** Mãos-francesas: pé junto da parede, braço deitado para fora, travessa em cima. A da esquina é cinza. */
function apoios(o: Obrado, y: number, yf: number, teto: number): void {
  const { m } = o;
  m.marcar('apoios');
  const n = 4;
  for (const [i, x] of [0.35, ...APOIOS, L - 0.35].entries()) for (const s of [1, -1] as const) {
    const [z, piso] = s > 0 ? [CORPO.z1 + 0.28, y] : [CORPO.z0 - 0.28, yf];
    const cor = i === 0 || i === APOIOS.length + 1 ? CHUMBO : AMARELO;
    const sai = z + s * 2.9;
    m.tubo([x, piso, z], [x, teto - 0.02, sai], 0.2, cor, n, 0.24);
    m.caixa(x - 0.14, x + 0.14, teto - 0.26, teto - 0.01, Math.min(z - s * 0.2, sai), Math.max(z - s * 0.2, sai), cor, m.simples ? 'ed' : 'ftedb');
    if (m.simples) continue;
    m.com({ classe: 'miudo' }, () => m.tubo([x, piso, z - s * 0.12], [x, teto - 0.2, z - s * 0.12], 0.05, cor, 4));
    solido(o, x - 0.2, x + 0.2, piso, piso + 2, Math.min(z - 0.2, z + s * 1.4), Math.max(z + 0.2, z + s * 1.4));
    if (i && i <= APOIOS.length) luminaria(o, x + 4.6, teto - 0.05, z + s * 2.2, 0.6);
  }
}

function moveis(o: Obrado, y: number, yf: number): void {
  const { m, chao } = o;
  if (m.simples) return;
  m.marcar('moveis');
  // números das plataformas, para quem chega de ônibus e para quem espera
  (['1', '2', '3', '4', '5', '6', '7', '8'] as const).forEach((t, i) => {
    const x = (L * (i + 0.5)) / 8;
    m.caixa(x - 0.4, x + 0.4, yf + 2.75, yf + 3.45, -W + 0.9, -W + 1.05, ACM('#4f7eb0'), 'ftedcb');
    m.tubo([x, yf + 3.45, -W + 0.98], [x, y + PE, -W + 0.98], 0.03, ALUMINIO, 5);
    escrever(o, t, x - 0.35, x + 0.35, yf + 2.83, yf + 3.37, -W + 1.055, '#ffffff', { brilho: 0.6 });
    m.em({ x, z: -W + 0.9, dx: -1, dz: 0 }, () => escrever(o, t, -0.35, 0.35, yf + 2.83, yf + 3.37, 0.005, '#ffffff', { brilho: 0.6 }));
  });
  // fileiras de assento azul na espera, olhando os ônibus
  const assento = acabamento('liso', '#2d5f9e', { aspereza: 0.5, sujeira: 0.2 });
  for (let i = 0; i < 10; i++) m.em({ x: 11.8 + i * 8.2, z: CORPO.z0 - 1.2, dx: -1, dz: 0 }, () => {
    m.com({ classe: 'miudo' }, () => {
      m.caixa(-1.35, 1.35, yf + 0.36, yf + 0.41, -0.05, 0.05, ALUMINIO, 'ftedb');
      for (let k = 0; k < 4; k++) {
        const q = -1.05 + k * 0.7;
        m.caixa(q - 0.28, q + 0.28, yf + 0.42, yf + 0.47, -0.24, 0.26, assento, 'ftedcb');
        m.caixa(q - 0.28, q + 0.28, yf + 0.5, yf + 0.88, -0.28, -0.24, assento, 'ftedc');
      }
      for (const q of [-1.1, 1.1]) m.tubo([q, yf, 0], [q, yf + 0.38, 0], 0.03, ALUMINIO, 5);
    });
    solido(o, -1.35, 1.35, yf, yf + 0.5, -0.28, 0.26);
    for (const k of i % 3 ? [0, 2, 3] : [1]) lugarDeGente(o, 'sentar', -1.05 + k * 0.7, yf + 0.47, 0);
  });
  // bancos e lixeiras na calçada dos táxis; quem chega e quem espera
  for (const [i, x] of [5, 13, 23, 33, 50.5, 60, 69, 78.5].entries()) {
    banco(o, x, CORPO.z1 + 0.35, 0, false, y);
    if (i % 2) lixeira(o, x + 1.9, CORPO.z1 + 0.4, 0, y);
  }
  for (const [x, z, g] of [[9, -2, 0.3], [19, -1.4, -0.5], [28.5, -2.4, 1.2], [38.5, -1.2, 0], [45, -2.6, 2.4], [53.6, -1, 0.2], [55, -1.2, -0.4], [66, -2.2, 0.8], [83, -1.8, -0.2]] as const) lugarDeGente(o, 'ficar', x, y - 0.04, z, g);
  for (const [x, z] of [[15.6, -29.4], [31.2, -31], [47.4, -29.8], [64.4, -30.6], [80, -29.6]] as const) lugarDeGente(o, 'ficar', x, yf, z, Math.PI);
  // postes altos de quatro lâmpadas no gramado do outro lado do pátio
  for (const x of [16, 46, 76]) {
    const z = -W - 13;
    const b = chao(...mapa(x, z));
    m.tubo([x, b - 0.2, z], [x, b + 11, z], 0.12, ALUMINIO, 7, 0.07);
    solido(o, x - 0.12, x + 0.12, b, b + 11, z - 0.12, z + 0.12);
    for (const [dx, dz] of [[0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]] as const) {
      m.tubo([x, b + 10.7, z], [x + dx * 0.9, b + 11.1, z + dz * 0.9], 0.04, ALUMINIO, 4);
      m.caixa(x + dx * 1.2 - 0.3, x + dx * 1.2 + 0.3, b + 11.05, b + 11.17, z + dz * 1.2 - 0.3, z + dz * 1.2 + 0.3, ALUMINIO);
    }
  }
  // placa do ponto de táxi, que o mapa marca ali
  const [tx, tz] = [54.4, -0.3];
  const b = chao(...mapa(tx, 0)) + 0.14;
  m.tubo([tx, b, tz], [tx, b + 2.6, tz], 0.03, ALUMINIO, 6);
  m.caixa(tx - 0.45, tx + 0.45, b + 2.1, b + 2.6, tz - 0.02, tz + 0.02, ACM('#e0aa22'));
  escrever(o, 'TÁXI', tx - 0.4, tx + 0.4, b + 2.17, b + 2.53, tz + 0.025, '#1f2224');
  m.em({ x: tx, z: tz, dx: -1, dz: 0 }, () => escrever(o, 'TÁXI', -0.4, 0.4, b + 2.17, b + 2.53, 0.025, '#1f2224'));
  // acesso de quem vem do estacionamento: degraus, corrimão amarelo e o totem azul
  const [ex, e0, e1] = [40, 6.7, 9.3];
  const [h0, h1] = [chao(...mapa(ex, e0)) + 0.02, chao(...mapa(ex, e1)) + 0.12];
  for (let i = 0; i < 4; i++) m.caixa(ex - 1.1, ex + 1.1, h0 - 0.4, h0 + ((h1 - h0) * (i + 1)) / 4, e0 + ((e1 - e0) * i) / 4, e0 + ((e1 - e0) * (i + 1)) / 4 + 0.1, CONCRETO, 'ftedc');
  m.com({ classe: 'miudo' }, () => {
    for (const q of [-1.1, 1.1]) {
      for (const k of [0.92, 0.5]) m.tubo([ex + q, h0 + k, e0 - 0.3], [ex + q, h1 + k, e1 + 0.3], 0.028, AMARELO, 5);
      for (const [z, h] of [[e0 - 0.3, h0], [(e0 + e1) / 2, (h0 + h1) / 2], [e1 + 0.3, h1]] as const) m.tubo([ex + q, h - 0.1, z], [ex + q, h + 0.92, z], 0.032, AMARELO, 5);
    }
  });
  const tt = [ex + 2, e1 + 0.2] as const;
  const ht = chao(...mapa(...tt));
  m.caixa(tt[0] - 0.42, tt[0] + 0.42, ht + 0.35, ht + 3.1, tt[1] - 0.09, tt[1] + 0.09, AZUL, 'ftedcb');
  for (const q of [-0.5, 0.5]) m.tubo([tt[0] + q, ht - 0.2, tt[1]], [tt[0] + q, ht + 3.2, tt[1]], 0.055, AMARELO, 5);
  solido(o, tt[0] - 0.5, tt[0] + 0.5, ht, ht + 3.1, tt[1] - 0.1, tt[1] + 0.1);
}

/** Aroeiras no barranco do estacionamento e o canteiro alto de pedra na ponta do pátio. */
function canteiros(o: Obrado, yf: number): void {
  const { m, chao } = o;
  m.marcar('verde');
  for (const [i, [x, z, e]] of AROEIRAS.entries()) arvore(o, x, z, AROEIRA, 1300 + i, e, chao(...mapa(x, z)));
  const [x0, x1, z0, z1, h] = [-6.4, -0.45, -W + 0.6, -W + 9.4, yf + 0.75];
  const base = Math.min(chao(...mapa(x0, z0)), chao(...mapa(x1, z0)), chao(...mapa(x0, z1))) - 0.5;
  m.caixa(x0, x1, base, h, z0, z1, PEDRA, 'fted', { topo: h });
  m.com({ classe: 'chao', solo: -99 }, () => m.piso(x0 + 0.3, x1 - 0.3, h + 0.01, z0 + 0.3, z1 - 0.3, GRAMA));
  for (const [a, b, c, d] of [[x0, x1, z0, z0 + 0.3], [x0, x1, z1 - 0.3, z1], [x0, x0 + 0.3, z0, z1], [x1 - 0.3, x1, z0, z1]] as const) m.piso(a, b, h, c, d, PEDRA);
  solido(o, x0, x1, base, h, z0, z1);
  if (!m.simples) for (const [i, [x, z]] of ([[-1.9, z0 + 1.5], [-4.8, z0 + 1.7], [-3.3, z0 + 4.4], [-1.8, z0 + 7], [-5, z0 + 6.8]] as const).entries()) moita(o, x, h, z, 0.85 + (i % 2) * 0.25, 1340 + i, true);
}
