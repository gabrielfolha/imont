import { acabamento } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { Ponto } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { capim, moita } from '../../cenario/plantas/jardim';
import { sorteio } from '../../cenario/ruido';
import { GRAMA, canteiro, forrar } from './chaos';
import { type Chao, type Marco, type Obrado, lugarDeGente, solido } from './marco';
import { banco, lampiao, lixeira } from './mobilia';
import { PISO, nivelAdro, nivelIgreja } from './niveis';
import { OLIVEIRA, arvore } from './verde';

/*
 * Jardim ao lado da matriz, aberto em 2023: quatro patamares quase planos segurados por mureta de pedra de 70 cm, vinte
 * e quatro gramados com oliveiras, postes com placa, muro de tijolo no fundo e a Casa Temática, de aço, vidro leitoso e
 * telha de concreto com beiral de madeira. Muretas, degraus, caminhos e contornos do OpenStreetMap; os materiais da
 * casa saíram de descrição publicada. Não há foto livre do jardim pronto: planta, banco e fachada da casa são palpite.
 */
const JARDIM: readonly Ponto[] = [[158.06, 156.6], [160.81, 127.2], [209.27, 131.73], [241.97, 134.79], [240.79, 149.74], [239.81, 164.1], [191.61, 159.74]];
/** Faixa entre o jardim e a igreja, na altura do adro. */
const FAIXA: readonly Ponto[] = [[161, 126.5], [164, 124.6], [167.8, 121], [169, 119.4], [175.35, 120.7], [198.92, 122.95], [215.9, 124.2], [215.7, 128.2], [242.6, 130.8], [241.97, 134.79], [213.7, 132.14], [209.5, 131.1]];
const TRILHA: readonly Ponto[] = [[242.4, 132], [242.6, 130.6], [215.9, 128], [216.3, 123.9], [199.1, 122.3], [199, 123.5], [214.7, 125.1], [214.3, 129.2]];
const MURETAS: readonly (readonly Ponto[])[] = [
  [[174.5, 127.7], [173.9, 134.9], [173.2, 142.2], [171.9, 157]],
  [[187.6, 129], [187, 136.1], [186.3, 143.5], [185.7, 151.1], [185.1, 158.2]],
  [[201.3, 130.2], [200.7, 137.4], [200, 144.8], [198.8, 159.5]],
];
/** Passagens com degrau em cada mureta: a altura do mapa em que cortam. */
const PASSAGENS = [[134.9, 149.8], [136.1, 151.1], [137.4, 152.4]] as const;
const ARRIMO: readonly Ponto[] = [[169, 119.4], [167.8, 121], [164, 124.6], [161, 126.5], [167.7, 127.1], [174.5, 127.7], [181, 128.3], [187.6, 129], [194.4, 129.6], [201.3, 130.2], [209.5, 131], [211.6, 131.57], [213.7, 132.14]];
const TIJOLO: readonly Ponto[] = [[158.2, 155.7], [165, 156.4], [171.9, 157], [178.5, 157.6], [185.1, 158.2], [191.8, 158.9], [198.8, 159.5], [240.1, 163.2]];
const CASA: readonly Ponto[] = [[211.4, 137.7], [220.4, 138.6], [218.8, 154.1], [209.8, 153.2]];
const GRAMADOS_L: readonly (readonly Ponto[])[] = [
  [[201.9, 144.75], [206.64, 145.14], [207.59, 135.69], [223.82, 137.13], [222.93, 146.96], [238.2, 148.4], [239.39, 135.6], [207.31, 132.44], [202.9, 132]],
  [[237.03, 162.13], [238.04, 150.45], [222.78, 148.92], [221.85, 157.92], [205.9, 156.42], [206.67, 147.32], [201.7, 146.85], [200.7, 158.9]],
];
const DESNIVEL = 0.7;
/** Piso do primeiro patamar, em metros do relevo do mapa: um palmo acima da calçada do lado da praça. */
const PRIMEIRO = 74.99;
/** Onde o último patamar deixa de ser plano e começa a subir para a Tocantins. */
const SOBE = 221;
const entre01 = (t: number) => Math.min(1, Math.max(0, t));

/** A linha da mureta `k` na altura `z` do mapa. */
const naMureta = (k: number, z: number): number => {
  const p = MURETAS[k]!;
  const [a, b] = [p[0]!, p.at(-1)!];
  return a[0] + ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]);
};

/** Fim da subida, um metro para dentro da calçada da Tocantins: dali em diante o piso segue o terreno. */
const calcadaLeste = (z: number): number => 240.9 - (z - 134.8) * 0.074;

/** O chão dos patamares: junto da praça e da Tocantins acompanha a rua, no meio são planos. */
export function patamares(chao: Chao): (k: number) => Chao {
  return (k) => (x, z) => {
    const alvo = PRIMEIRO + DESNIVEL * k;
    if (k === 0) return chao(x, z) + PISO + (alvo - chao(x, z) - PISO) * entre01((x - 159.6) / 5);
    if (k < 3 || x <= SOBE) return alvo;
    // a altura de chegada sai da calçada e não daqui: no caminho o terreno já foi rebaixado
    const leste = calcadaLeste(z);
    return alvo + (chao(Math.max(x, leste), z) + PISO - alvo) * entre01((x - SOBE) / (leste - SOBE));
  };
}

const naLinha = (p: readonly Ponto[], x: number): number => {
  const i = Math.max(1, Math.min(p.length - 1, p.findIndex((q) => q[0] >= x) < 0 ? p.length - 1 : p.findIndex((q) => q[0] >= x)));
  const [a, b] = [p[i - 1]!, p[i]!];
  return a[1] + ((b[1] - a[1]) * Math.min(1, Math.max(0, (x - a[0]) / (b[0] - a[0] || 1))));
};
/** Beira de baixo e de cima da faixa de grama encostada na igreja. */
const DE_BAIXO: readonly Ponto[] = [[161, 126.5], [174.5, 127.7], [187.6, 129], [209.5, 131], [242.4, 134.8]];
const DE_CIMA: readonly Ponto[] = [[161, 126.4], [164, 124.6], [167.8, 121], [169, 119.4], [175.35, 120.7], [198.9, 122.95], [215.7, 124.2], [216.2, 128.2], [242.6, 130.8]];

/** Beira de fora do muro de tijolo. */
const beiraSul = (x: number): number => 156.6 + ((x - 158.06) * 7.5) / 81.75;
/** Folga do terreno para o piso desenhado, e quanto ele se adianta às muretas: a malha dele é de 2 m e corta o degrau na diagonal. */
const [FOLGA, MALHA] = [0.1, 2.2];
const suave = (t: number) => entre01(t) ** 2 * (3 - 2 * entre01(t));

/**
 * O morro do mapa passa por cima do piso do jardim em até 1,3 m. Aqui ele desce até ficar por baixo do que se vê, e atrás do
 * muro de tijolo volta à altura dele em poucos metros.
 */
function rebaixar(x: number, z: number, h: number): number {
  const leste = calcadaLeste(z);
  const [sul, pe] = [beiraSul(x), naLinha(DE_BAIXO, x)];
  if (x < 157 || x > leste || z > sul + MALHA + 5) return h;
  const k = MURETAS.filter((_, i) => naMureta(i, z) < x - MALHA).length;
  const subida = entre01((x - SOBE) / (leste - SOBE));
  const alvo = PRIMEIRO + DESNIVEL * k;
  // alturas da calçada da Tocantins ao longo do jardim, e da beira de cima do barranco para o leste
  const plano = alvo + (79.2 + 0.024 * (z - 135) - alvo) * subida - FOLGA * (1 - subida);
  if (z < pe - (x < 209.5 ? MALHA : 0)) {
    const alto = naLinha(DE_CIMA, x);
    if (x < 209.5 || z < alto) return h;
    const morro = Math.min(79.15, Math.max(77.33, 77.33 + (x - 217) * 0.052, 77.95 + (x - 229) * 0.135));
    return Math.min(h, plano + (morro - plano) * entre01((pe - z) / (pe - alto)));
  }
  return h > plano ? plano + (h - plano) * suave((z - sul - MALHA) / 5) : h;
}

/** O gramado entre a igreja e o jardim: um barranco, da mureta branca até a parede. */
function barranco(chao: Chao): Chao {
  const [nivel, adro, igreja] = [patamares(chao), nivelAdro(chao), nivelIgreja(chao)];
  return (x, z) => {
    const [zb, zc] = [naLinha(DE_BAIXO, x), naLinha(DE_CIMA, x)];
    const k = MURETAS.filter((q) => q[0]![0] < x).length;
    // a mureta caiada acaba em 209,5: dali para o leste o pé do barranco desce até o piso
    // e antes de cada patamar ele já vem subindo, como a mureta caiada, para a grama não passar por cima dela
    const proxima = MURETAS[k]?.[0]![0] ?? Infinity;
    const baixo = nivel(k)(x, zb) + DESNIVEL * entre01((x - proxima) / 6.8 + 1) + 0.42 * Math.min(1, Math.max(0, 1 - (x - 209.5) / 4));
    // junto da rampa a beira de cima acompanha a subida dela
    const junto = Math.min(1, Math.max(0, (x - 161) / 8));
    const cima = Math.max(x < 169 ? baixo + (adro - 0.45 - baixo) * junto : x < 176 ? adro - 0.45 + ((x - 169) / 7) * (igreja - 0.35 - adro + 0.45) : igreja - 0.35, chao(x, zc) + PISO);
    const t = Math.min(1, Math.max(0, (zb - z) / Math.max(0.3, zb - zc)));
    return baixo + (cima - baixo) * t;
  };
}

export const jardim: Marco = {
  id: 'jardim',
  nome: 'Jardim da matriz e Casa Temática',
  centro: [199, 142],
  raio: 54,
  ocupa: [JARDIM],
  pisos: [JARDIM, FAIXA],
  paredes: [CASA],
  relevo: rebaixar,
  erguer(o) {
    o.m.com({ semente: 0.47, solo: -99 }, () => {
      chaoEVerde(o);
      muros(o);
      casa(o);
      moveis(o);
    });
  },
};

const PISO_CLARO = acabamento('lajota', '#f4ece0', { sujeira: 0.2 });
const PEDRA = acabamento('pedra', '#e4dfd6', { sujeira: 0.35 });
const CAPA = acabamento('concreto', '#cfcac0', { sujeira: 0.4 });

function chaoEVerde(o: Obrado): void {
  const { m } = o;
  m.marcar('patamares');
  const nivel = patamares(o.chao);
  const no = (k: number): Obrado => ({ ...o, chao: nivel(k) });
  const oeste = (z0: number, z1: number, k: number): Ponto[] => (k < 0 ? [[160.9, 126.5], [158.06, 156.6]] : [[naMureta(k, z0), z0], [naMureta(k, z1), z1]]);
  // até o pé da mureta caiada, e não até a linha do contorno, que passa a dois palmos dela
  const beiraN = (x: number) => 126.5 + ((x - 161) * 4.5) / 48.5;
  const beiraS = (x: number) => 156.6 + ((x - 158.06) * 3.14) / 33.55;
  for (let k = 0; k < 4; k++) {
    const [x0, x1] = [k ? naMureta(k - 1, 128) : 160.8, k < 3 ? naMureta(k, 129) : 0];
    const a = oeste(beiraN(x0), beiraS(k ? naMureta(k - 1, 157) : 158), k - 1);
    const b: Ponto[] = k < 3 ? oeste(beiraN(x1), beiraS(naMureta(k, 158)), k) : [[241.97, 134.79], [240.79, 149.74], [239.81, 164.1]];
    const pol: Ponto[] = k < 3 ? [a[0]!, b[0]!, b[1]!, a[1]!] : [a[0]!, [209.5, 131], [213.7, 132.1], ...b, [198.7, 160.4], a[1]!];
    forrar(no(k), pol, PISO_CLARO, 0);
  }
  const alto = { ...o, chao: barranco(o.chao) };
  forrar(alto, FAIXA, GRAMA, 0.03, 4);
  forrar(alto, TRILHA, acabamento('concreto', '#e6e1d8', { sujeira: 0.3 }), 0.06);
  // seis por quatro gramados de cinco metros, como no mapa: dois de largura em cada patamar
  m.marcar('gramados');
  const [ux, uz, vx, vz] = [6.69, 0.65, -0.65, 7.42];
  const r = sorteio(1212);
  for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) {
    const [x, z] = [161.72 + ux * i + vx * j, 128.05 + uz * i + vz * j];
    const p = no(Math.floor(i / 2));
    // a beira que encosta na mureta recua um palmo
    canteiro(p, [[x + 0.15, z], [x + 4.7, z + 0.45], [x + 4.21, z + 5.72], [x - 0.34, z + 5.27]], 0.08);
    const [cx, cz] = [x + 2.2, z + 2.85];
    if ((i + j) % 2 === 0) arvore(p, cx, cz, OLIVEIRA, 1300 + i * 7 + j, 0.86 + r() * 0.35);
    if (m.simples) continue;
    if ((i + j) % 2) for (let q = 0; q < 3; q++) moita(m, cx + (r() - 0.5) * 2.6, p.chao(cx, cz) + 0.05, cz + (r() - 0.5) * 2.6, 0.42, 0.55, q % 2 ? 'canteiro' : 'samambaia', r, 6);
    for (let q = 0; q < 3; q++) capim(m, x + 0.4 + r() * 3.6, p.chao(cx, cz) + 0.05, z + (r() < 0.5 ? 0.45 : 5.2), 0.14 + r() * 0.1, r);
  }
  const quarto = no(3);
  for (const g of GRAMADOS_L) canteiro(quarto, g, 0.08);
  for (const [i, [x, z, e]] of ([[204.2, 134.6, 1.1], [230.5, 141.4, 1.35], [235.8, 144.6, 1], [229.4, 155.2, 1.3], [203.4, 153.4, 1.05], [213.6, 158.0, 0.9]] as const).entries()) arvore(quarto, x, z, OLIVEIRA, 1400 + i, e);
  for (const [i, [x, z, e]] of ([[186, 125.8, 1.2], [207, 128.6, 1.25], [226, 131.4, 0.9]] as const).entries()) arvore(alto, x, z, OLIVEIRA, 1420 + i, e);
  if (!m.simples) for (let i = 0; i < 9; i++) { const x = 171 + i * 3.6; moita(m, x, alto.chao(x, 124.4) + 0.03, 122.9 + (x - 171) * 0.093 + r() * 0.5, 0.5, 0.6, i % 3 ? 'trepadeira' : 'canteiro', r, 8); }
}

function muros(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('muretas');
  const nivel = patamares(chao);
  MURETAS.forEach((linha, k) => {
    const [z0, z1] = [linha[0]![1], linha.at(-1)![1]];
    const [baixo, cima] = [nivel(k), nivel(k + 1)];
    const cortes = PASSAGENS[k]!.map((z) => [z - 0.85, z + 0.85] as const);
    const trechos: [number, number][] = [[z0, cortes[0]![0]], [cortes[0]![1], cortes[1]![0]], [cortes[1]![1], z1]];
    for (const [a, b] of trechos) m.entre([naMureta(k, a), a], [naMureta(k, b), b], (l) => {
      const [y0, y1] = [baixo(naMureta(k, a) - 0.5, a), cima(naMureta(k, a) + 0.5, a)];
      // +z daqui aponta para o oeste, o lado de baixo
      m.placa(0, l, y0 - 0.3, y1 + 0.14, 0.14, PEDRA, { topo: y1 + 0.14 });
      m.placa(0, l, y1 + 0.14, y1 + 0.22, 0.18, CAPA);
      m.piso(-0.04, l + 0.04, y1 + 0.22, -0.2, 0.18, CAPA);
      m.face([[l, y1 - 0.1, -0.2], [0, y1 - 0.1, -0.2], [0, y1 + 0.22, -0.2], [l, y1 + 0.22, -0.2]], PEDRA);
      for (const x of [0, l]) m.face(x ? [[x, y0 - 0.3, 0.14], [x, y0 - 0.3, -0.2], [x, y1 + 0.2, -0.2], [x, y1 + 0.2, 0.14]] : [[x, y0 - 0.3, -0.2], [x, y0 - 0.3, 0.14], [x, y1 + 0.2, 0.14], [x, y1 + 0.2, -0.2]], PEDRA);
      solido(o, 0, l, y0 - 0.3, y1 + 0.22, -0.2, 0.18);
      if (l > 9) for (const x of [l * 0.3, l * 0.62]) lugarDeGente(o, 'sentar', x, y1 + 0.22, 0.05);
    });
    // quatro degraus em cada passagem, com a rampa escondida por baixo
    for (const [a, b] of cortes) m.entre([naMureta(k, a), a], [naMureta(k, b), b], (l) => {
      const [y0, y1] = [baixo(naMureta(k, a) - 1.4, a), cima(naMureta(k, a) + 0.5, a)];
      const n = 4;
      const h = (y1 - y0) / n;
      for (let i = 0; i < n; i++) m.caixa(0, l, y0 - 0.3, y1 - h * i, i ? 0.32 * (i - 1) : -0.25, 0.32 * i, CAPA, 'fedc');
      if (!m.simples) m.com({ classe: 'chao' }, () => m.face([[0, y0 - 0.04, 0.32 * n], [l, y0 - 0.04, 0.32 * n], [l, y1 - 0.02, -0.1], [0, y1 - 0.02, -0.1]], CAPA));
    });
  });
  m.marcar('arrimo');
  // mureta de blocos de pedra caiados, que segura o pé do barranco
  const alto = barranco(chao);
  const caiado = acabamento('pedra', '#ffffff', { sujeira: 0.35 });
  ARRIMO.slice(1).forEach((b, i) => {
    const a = ARRIMO[i]!;
    const giro = i < 3;
    m.entre(a, b, (l) => {
      const [ya, yb] = [alto(a[0], a[1]) + 0.12, alto(b[0], b[1]) + 0.12];
      const k = Math.max(0, Math.min(3, MURETAS.filter((q) => q[0]![0] < (a[0] + b[0]) / 2).length));
      const pe = (giro ? Math.min(chao(...a), chao(...b)) : nivel(k)((a[0] + b[0]) / 2, 132)) - 0.4;
      // blocos desencontrados na altura, como a fileira de verdade
      const n = m.simples ? 1 : Math.max(1, Math.round(l / 0.55));
      for (let q = 0; q < n; q++) {
        const [x0, x1] = [(l * q) / n, (l * (q + 1)) / n];
        const topo = ya + ((yb - ya) * (q + 0.5)) / n + (m.simples ? 0 : ((q * 7 + i * 3) % 5) * 0.028);
        m.caixa(x0, x1 - (m.simples ? 0 : 0.03), pe, topo, -0.16, 0.14 + (q % 3) * 0.02, caiado, 'ftedc', { topo });
      }
      solido(o, 0, l, pe, Math.max(ya, yb), -0.16, 0.16);
    });
  });
  // dali para o leste o pé do barranco é só uma guia baixa, que fecha o encontro da grama com o calçamento
  const guia = (x: number): P3 => { const z = 131.75 + (x - 209.45) * 0.0936; return [x, Math.max(alto(x, z - 0.1), nivel(3)(x, z + 0.1)) + 0.09, z]; };
  for (let i = 0; i < 9; i++) {
    const [p, q] = [guia(213.6 + i * 3.1), guia(213.6 + (i + 1) * 3.1)];
    m.com({ classe: 'chao' }, () => m.entre([p[0], p[2]], [q[0], q[2]], (l) => {
      for (const [z0, dir] of [[0.09, 1], [-0.09, -1]] as const) { const f: P3[] = [[0, p[1] - 0.5, z0], [l, q[1] - 0.5, z0], [l, q[1], z0], [0, p[1], z0]]; m.face(dir > 0 ? f : f.reverse(), CAPA); }
      m.face([[0, p[1], 0.09], [l, q[1], 0.09], [l, q[1], -0.09], [0, p[1], -0.09]], CAPA);
    }));
  }
  // mastro e plaquinha em cima do muro
  const [mx, mz] = [170.4, 125.6];
  const ym = alto(mx, mz);
  m.tubo([mx, ym - 0.2, mz], [mx, ym + 7, mz], 0.05, acabamento('liso', '#e6e6e2', { aspereza: 0.4 }), m.simples ? 3 : 7, 0.03);
  solido(o, mx - 0.06, mx + 0.06, ym, ym + 6, mz - 0.06, mz + 0.06);
  m.marcar('muro de tijolo');
  const tijolo = acabamento('tijolinho', '#ffffff', { sujeira: 0.35 });
  TIJOLO.slice(1).forEach((b, i) => {
    const a = TIJOLO[i]!;
    const partes = i === TIJOLO.length - 2 ? 5 : 1;
    for (let q = 0; q < partes; q++) {
      const em = (t: number): Ponto => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
      const [p, s] = [em(q / partes), em((q + 1) / partes)];
      const k = Math.max(0, Math.min(3, MURETAS.filter((w) => w.at(-1)![0] < (p[0] + s[0]) / 2).length));
      const [h0, h1] = [nivel(k)(...p), nivel(k)(...s)];
      const [piso, topo] = [Math.min(h0, h1), Math.max(h0, h1) + 2.5];
      const pe = Math.min(piso, chao(...p), chao(...s)) - 0.4;
      m.entre(s, p, (l) => {
        m.caixa(0, l, pe, topo, -0.12, 0.12, tijolo, 'ft', { topo });
        m.caixa(-0.04, l + 0.04, topo, topo + 0.07, -0.17, 0.17, CONCRETO, 'ftedcb');
        m.caixa(-0.2, 0.2, pe, topo + 0.16, -0.2, 0.2, tijolo, 'ftedc', { topo: topo + 0.16 });
        solido(o, 0, l, pe, topo, -0.12, 0.12);
      });
    }
  });
}

/** Casa Temática: duas águas compridas, pórticos de aço à vista, vidro leitoso e beiral de madeira. */
function casa(o: Obrado): void {
  const { m } = o;
  m.marcar('casa temática');
  const nivel = patamares(o.chao)(3);
  const y = Math.max(...CASA.map(([x, z]) => nivel(x, z))) + 0.18;
  const base = Math.min(...CASA.map(([x, z]) => nivel(x, z))) - 0.4;
  const aco = acabamento('liso', '#3b3f41', { aspereza: 0.5, sujeira: 0.2 });
  const leitoso = acabamento('liso', '#dbe6e4', { aspereza: 0.28, sujeira: 0.15 });
  const madeira = acabamento('madeira', '#a9733f', { sujeira: 0.25 });
  const telha = acabamento('telha', '#8d8a86', { baixo: 'mofo', falha: 0.12 });
  const [a, , , d] = CASA as [Ponto, Ponto, Ponto, Ponto];
  // x corre no comprimento, da ponta norte à sul; +z aponta para o oeste, de onde vem o caminho
  m.entre(a, d, (L) => {
    const W = Math.hypot(CASA[1]![0] - a[0], CASA[1]![1] - a[1]);
    const [beira, cume] = [y + 3.9, y + 6.9];
    m.caixa(-0.5, L + 0.5, base, y, -W - 0.5, 0.5, CONCRETO, 'ftedc');
    // paredes de vidro em quadros
    const quadros = m.simples ? 1 : 6;
    for (const [z, f] of [[0, 1], [-W, -1]] as const) for (let i = 0; i < quadros; i++) {
      const [x0, x1] = [(L * i) / quadros, (L * (i + 1)) / quadros];
      const porta = f > 0 && i === 2;
      const face = (p: number, q: number, h0: number, h1: number, c: typeof leitoso) => m.face(f > 0 ? [[p, h0, z], [q, h0, z], [q, h1, z], [p, h1, z]] : [[q, h0, z], [p, h0, z], [p, h1, z], [q, h1, z]], c, { topo: beira });
      face(x0, x1, y, beira, leitoso);
      if (porta) m.placa(x0 + 0.3, x1 - 0.3, y, y + 2.5, z + 0.03, acabamento('liso', '#52646a', { aspereza: 0.12 }));
    }
    for (const [x, f] of [[0, -1], [L, 1]] as const) {
      const p: P3[] = [[x, y, 0], [x, y, -W], [x, beira, -W], [x, cume - 0.1, -W / 2], [x, beira, 0]];
      m.face(f > 0 ? p : p.reverse(), leitoso);
    }
    // aço
    const perfil = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => m.caixa(x0, x1, y0, y1, z0, z1, aco, 'ftedcb');
    const n = m.simples ? 2 : 6;
    for (let i = 0; i <= n; i++) {
      const x = (L * i) / n;
      for (const z of [0.07, -W - 0.07]) perfil(x - 0.07, x + 0.07, y, beira, z - 0.07, z + 0.07);
      if (i === 0 || i === n) for (const s of [0, 1]) m.tubo([x, beira, s ? -W : 0], [x, cume - 0.12, -W / 2], 0.09, aco, 4);
    }
    if (!m.simples) for (const z of [0.05, -W - 0.05]) for (const h of [y + 2.6, beira - 0.1]) perfil(0, L, h, h + 0.1, z - 0.04, z + 0.04);
    if (!m.simples) for (const x of [-0.04, L + 0.04]) { for (const z of [-W / 3, (-2 * W) / 3]) perfil(x - 0.04, x + 0.04, y, beira + 1.9, z - 0.04, z + 0.04); perfil(x - 0.04, x + 0.04, beira - 0.1, beira, -W, 0); }
    // telhado com beiral largo de madeira
    const [e, k] = [1.15, (cume - beira) / (W / 2)];
    const yb = beira - e * k;
    for (const s of [1, -1] as const) {
      const zb = s > 0 ? e : -W - e;
      const agua: P3[] = s > 0 ? [[-e, yb + 0.12, zb], [L + e, yb + 0.12, zb], [L + e, cume + 0.12, -W / 2], [-e, cume + 0.12, -W / 2]] : [[L + e, yb + 0.12, zb], [-e, yb + 0.12, zb], [-e, cume + 0.12, -W / 2], [L + e, cume + 0.12, -W / 2]];
      m.face(agua, telha);
      m.com({ luz: 0.7 }, () => m.face([...agua].reverse().map((p): P3 => [p[0], p[1] - 0.12, p[2]]), madeira));
      m.caixa(-e, L + e, yb - 0.08, yb + 0.12, zb - 0.03, zb + 0.03, madeira, 'ftcb');
      if (!m.simples) for (let i = 0; i <= 12; i++) { const x = -e + 0.2 + ((L + 2 * e - 0.4) * i) / 12; const z1 = s > 0 ? 0 : -W; m.face(s > 0 ? [[x, yb - 0.1, zb], [x, beira - 0.1, z1], [x, beira, z1], [x, yb, zb]] : [[x, yb, zb], [x, beira, z1], [x, beira - 0.1, z1], [x, yb - 0.1, zb]], madeira); }
      for (const [x, f] of [[-e, -1], [L + e, 1]] as const) { const p: P3[] = [[x, yb - 0.08, zb], [x, cume - 0.08, -W / 2], [x, cume + 0.12, -W / 2], [x, yb + 0.12, zb]]; m.face((s > 0) === (f > 0) ? p : p.reverse(), madeira); }
    }
    m.caixa(-e, L + e, cume + 0.08, cume + 0.2, -W / 2 - 0.12, -W / 2 + 0.12, telha, 'ftedc');
    for (const [x, z] of [[4.6, 1.3], [9.6, 1.6]] as const) lugarDeGente(o, 'ficar', x, y - 0.13, z, x > 5 ? 2.8 : 0.3);
  });
}

function moveis(o: Obrado): void {
  const { m } = o;
  m.marcar('moveis');
  const nivel = patamares(o.chao);
  const placa = acabamento('liso', '#c9a24a', { metal: true, aspereza: 0.4 });
  for (const [x, z, k] of [[167.4, 134.4, 0], [166.6, 149.3, 0], [180.6, 135.6, 1], [179.6, 150.4, 1], [194.2, 136.8, 2], [193.1, 151.6, 2], [204.6, 145.9, 3], [224.6, 147.9, 3], [208.4, 156.2, 3], [225.2, 135.9, 3]] as const) {
    const y = nivel(k)(x, z);
    lampiao(o, x, z, 0, false, 4.2, y);
    // cada poste tem a sua plaquinha
    if (!m.simples) m.com({ classe: 'miudo' }, () => m.caixa(x - 0.13, x + 0.13, y + 1.35, y + 1.7, z - 0.1, z - 0.07, placa, 'ftedcb'));
  }
  for (const [x, z, a, k] of [[164, 141.9, 0.09, 0], [170.4, 142.4, 0.09, 0], [177, 143.1, 0.09, 1], [183.6, 143.6, 0.09, 1], [190.4, 144.3, 0.09, 2], [197, 144.8, 0.09, 2], [207.9, 141.2, 1.66, 3], [207.2, 150.4, 1.66, 3]] as const) banco(o, x, z, a, false, nivel(k)(x, z));
  for (const [x, z, k] of [[173.0 - 1.4, 146, 0], [198.2, 148.2, 2], [208.6, 136.4, 3]] as const) lixeira(o, x, z, 1.65, nivel(k)(x, z));
}
