import { type Acabamento, acabamento } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { Ponto } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { ALUMINIO, BRANCO, escrever } from '../pecas';
import { type Marco, type Obrado, solido } from './marco';

/*
 * Estádio Os Pioneiros: arquibancada azul e branca do lado oeste, coberta por uma chapa curva em balanço presa em
 * arcos de treliça, campo com alambrado e torres de luz. Campo e arquibancada do OpenStreetMap; o jeito das coisas
 * foi olhado em foto de licença livre. Base local: x ao longo da arquibancada (sul para norte), z para o campo.
 */
const O: Ponto = [-695.92, -1736.78];
const D = { dx: 0.0578, dz: -0.99833 };
const mapa = (x: number, z: number): Ponto => [O[0] + x * D.dx - z * D.dz, O[1] + x * D.dz + z * D.dx];
const local = (x: number, z: number): Ponto => [(x - O[0]) * D.dx + (z - O[1]) * D.dz, (z - O[1]) * D.dx - (x - O[0]) * D.dz];
const L = 83.2;
const F = 22.2;
/** Nível do gramado e o retângulo aplainado em volta (x0, x1, z0, z1 locais). */
const NIVEL = 81.5;
const AREA = [-28, 105, -F - 1, 92] as const;
const CAMPO = [-19.6, 95.2, 7.2, 84.9] as const;

export const estadio: Marco = {
  id: 'estadio',
  nome: 'Estádio Os Pioneiros',
  centro: mapa(38, 34),
  raio: 105,
  ocupa: [[mapa(-1, 1), mapa(L + 1, 1), mapa(L + 1, -F - 1), mapa(-1, -F - 1)]],
  pisos: [[mapa(CAMPO[0] - 3, CAMPO[3] + 3), mapa(CAMPO[1] + 3, CAMPO[3] + 3), mapa(CAMPO[1] + 3, 0), mapa(CAMPO[0] - 3, 0)]],
  paredes: [[mapa(0, 0), mapa(L, 0), mapa(L, -F + 2), mapa(0, -F + 2)]],
  relevo(x, z, h) {
    const [a, b] = local(x, z);
    const d = Math.hypot(Math.max(AREA[0] - a, 0, a - AREA[1]), Math.max(AREA[2] - b, 0, b - AREA[3]));
    if (d > 14) return h;
    const t = d / 14;
    return NIVEL + (h - NIVEL) * t * t * (3 - 2 * t);
  },
  erguer,
};

const AZUL = acabamento('liso', '#2a5fae', { aspereza: 0.8, sujeira: 0.4 });
const AZUL_PAREDE = acabamento('reboco', '#2c62ae', { sujeira: 0.45, falha: 0.12, baixo: 'mofo' });
const BRANCA = acabamento('reboco', '#e6e5df', { sujeira: 0.45 });
const FERRO = acabamento('liso', '#dfe2e2', { aspereza: 0.55, sujeira: 0.3 });
const FORRO = acabamento('fibrocimento', '#ffffff', { aspereza: 0.9 });
const CHAPA = acabamento('fibrocimento', '#c7cdd0', { aspereza: 0.6, baixo: 'mofo', falha: 0.15 });

function erguer(o: Obrado): void {
  const { m } = o;
  m.com({ solo: NIVEL, semente: 0.44 }, () => m.em({ x: O[0], z: O[1], dx: D.dx, dz: D.dz }, () => {
    arquibancada(o);
    telhado(o);
    campo(o);
    torres(o);
  }));
}

const DEGRAUS = 14;
const [PASSO, ALTO, PRIMEIRO] = [0.95, 0.44, 1.3];

function arquibancada(o: Obrado): void {
  const { m } = o;
  m.marcar('arquibancada');
  const y = NIVEL;
  // setores: azul, branco, azul..., com escadas entre eles
  const setores = 8;
  const w = L / setores;
  m.placa(0, L, y - 0.5, y + PRIMEIRO, 0, AZUL_PAREDE);
  for (let k = 0; k < (m.simples ? 1 : DEGRAUS); k++) {
    const [z, h] = [-k * PASSO, y + PRIMEIRO + k * ALTO];
    if (m.simples) {
      const fim = DEGRAUS * PASSO;
      for (let s = 0; s < setores; s++) m.face([[w * s, h, 0], [w * (s + 1), h, 0], [w * (s + 1), h + DEGRAUS * ALTO, -fim], [w * s, h + DEGRAUS * ALTO, -fim]], s % 2 ? BRANCA : AZUL);
      break;
    }
    m.piso(0, L, h, z - PASSO, z, CONCRETO);
    m.placa(0, L, h, h + ALTO, z - PASSO, CONCRETO);
    for (let s = 0; s < setores; s++) {
      const cor: Acabamento = s % 2 ? BRANCO : AZUL;
      m.caixa(w * s + 0.7, w * (s + 1) - 0.7, h + ALTO - 0.06, h + ALTO + 0.02, z - PASSO, z - PASSO + 0.42, cor, 'fted');
    }
    if (k % 2 === 0) m.com({ classe: 'miudo' }, () => { for (let s = 1; s < setores; s++) m.caixa(w * s - 0.55, w * s + 0.55, h, h + ALTO / 2, z - PASSO, z - PASSO * 0.5, BRANCA, 'ft'); });
  }
  const [zf, hf] = [-DEGRAUS * PASSO, y + PRIMEIRO + DEGRAUS * ALTO];
  // costas e pontas: parede azul com faixa branca e portas embaixo
  m.caixa(0, L, y - 0.5, hf + 1.2, -F + 2, zf - 1.6, BRANCA, 't', { topo: hf + 1.2 });
  m.piso(0, L, hf, zf - 1.6, zf, CONCRETO);
  m.placa(0, L, hf, hf + 1.2, zf - 1.6, BRANCA);
  m.piso(0, L, hf + 1.2, -F + 2, zf - 1.6, CONCRETO);
  m.em({ x: L, z: -F + 2, dx: -1, dz: 0 }, () => {
    m.placa(0, L, y - 0.5, y + 3.2, 0.015, AZUL_PAREDE);
    for (let i = 0; i < 8; i++) {
      const x = 5 + i * 10.4;
      m.caixa(x - 1.1, x + 1.1, y, y + 2.5, 0, 0.05, acabamento('enrolar', '#c9ccca', { sujeira: 0.5 }), 'fedc');
    }
    escrever(o, 'ESTÁDIO OS PIONEIROS', L / 2 - 15, L / 2 + 15, y + 4, y + 5.9, 0.03, '#2a5fae', { relevo: 0.05 });
  });
  for (const s of [0, 1]) {
    const x = s ? L : 0;
    const p: P3[] = [[x, y - 0.5, 0], [x, y - 0.5, -F + 2], [x, hf + 1.2, -F + 2], [x, hf + 1.2, zf - 1.6], [x, hf, zf], [x, y + PRIMEIRO, 0]];
    m.face(s ? p : p.reverse(), AZUL_PAREDE, { topo: hf + 1.2 });
  }
  solido(o, 0, L, y - 0.5, y + 4, zf - 3, 0);
  // guarda-corpo na frente
  m.caixa(0, L, y + PRIMEIRO + 1, y + PRIMEIRO + 1.06, -0.08, -0.02, FERRO, 'fctb');
  if (!m.simples) m.com({ classe: 'miudo' }, () => {
    for (let i = 0; i <= 28; i++) m.caixa((L * i) / 28 - 0.025, (L * i) / 28 + 0.025, y + PRIMEIRO, y + PRIMEIRO + 1, -0.08, -0.03, FERRO, 'fed');
    m.caixa(0, L, y + PRIMEIRO + 0.5, y + PRIMEIRO + 0.54, -0.07, -0.03, FERRO, 'fct');
  });
}

/** Arco da cobertura no plano (z, y): nasce atrás, sobe e avança em balanço por cima dos degraus. */
const curva = (t: number, dentro = 0): readonly [number, number] => {
  const a = 2.55 - t * 1.72;
  const [rz, ry] = [19.5 - dentro, 11.5 - dentro * 0.95];
  return [-3 + Math.cos(a) * rz, NIVEL + 2.2 + Math.sin(a) * ry];
};

function telhado(o: Obrado): void {
  const { m } = o;
  m.marcar('telhado');
  const n = m.simples ? 5 : 9;
  const vaos = 10;
  for (let k = 0; k < n; k++) {
    const [a, b] = [curva(k / n), curva((k + 1) / n)];
    m.face([[-1, b[1], b[0]], [L + 1, b[1], b[0]], [L + 1, a[1], a[0]], [-1, a[1], a[0]]], CHAPA, { girar: true });
    m.face([[L + 1, b[1] - 0.08, b[0]], [-1, b[1] - 0.08, b[0]], [-1, a[1] - 0.08, a[0]], [L + 1, a[1] - 0.08, a[0]]], FORRO, { girar: true });
  }
  const ponta = curva(1);
  m.caixa(-1, L + 1, ponta[1] - 0.35, ponta[1] + 0.12, ponta[0] - 0.05, ponta[0] + 0.05, AZUL, 'ftbed');
  for (let i = 0; i <= vaos; i += m.simples ? 2 : 1) {
    const x = (L * i) / vaos;
    // banzo de cima, banzo de baixo que encosta na ponta, e o zigue-zague
    const g = (t: number) => 1.5 * (1 - t) + 0.12;
    for (let k = 0; k < n; k++) {
      const p = (t: number, d: number): P3 => { const [z, h] = curva(t, d); return [x, h - 0.14, z]; };
      const [t0, t1] = [k / n, (k + 1) / n];
      m.tubo(p(t0, 0), p(t1, 0), 0.08, FERRO, 4);
      m.tubo(p(t0, g(t0)), p(t1, g(t1)), 0.08, FERRO, 4);
      if (!m.simples) m.com({ classe: 'miudo' }, () => { m.tubo(p(t0, 0), p(t1, g(t1)), 0.045, FERRO, 3); m.tubo(p(t0, 0), p(t0, g(t0)), 0.045, FERRO, 3); });
    }
    const pe = curva(0, 0.8);
    m.caixa(x - 0.35, x + 0.35, NIVEL - 0.5, pe[1] + 0.2, pe[0] - 0.9, pe[0] + 0.9, CONCRETO, 'ftde');
    solido(o, x - 0.35, x + 0.35, NIVEL - 0.5, pe[1], pe[0] - 0.9, pe[0] + 0.9);
  }
}

function campo(o: Obrado): void {
  const { m } = o;
  m.marcar('campo');
  const [x0, x1, z0, z1] = CAMPO;
  const y = NIVEL + 0.03;
  const faixas = 14;
  m.com({ classe: 'chao', solo: -99 }, () => {
    m.piso(x0 - 3, x1 + 3, y - 0.015, 0, z1 + 3, acabamento('grama', '#ffffff'));
    for (let i = 0; i < faixas; i++) m.piso(x0 + ((x1 - x0) * i) / faixas, x0 + ((x1 - x0) * (i + 1)) / faixas, y, z0, z1, acabamento('grama', i % 2 ? '#8fbf6a' : '#a9d480', { sujeira: 0 }));
  });
  const cal = acabamento('liso', '#e6e8e2', { aspereza: 1.1 });
  const [a, b, c, d] = [x0 + 5, x1 - 5, z0 + 4.5, z1 - 4.5];
  const meio = (a + b) / 2;
  const cz = (c + d) / 2;
  m.com({ classe: 'tinta', solo: -99 }, () => {
    const h = y + 0.012;
    const ret = (p0: number, p1: number, q0: number, q1: number) => m.piso(p0, p1, h, q0, q1, cal);
    const quadro = (p0: number, p1: number, q0: number, q1: number) => { ret(p0, p1, q0, q0 + 0.12); ret(p0, p1, q1 - 0.12, q1); ret(p0, p0 + 0.12, q0, q1); ret(p1 - 0.12, p1, q0, q1); };
    quadro(a, b, c, d);
    ret(meio - 0.06, meio + 0.06, c, d);
    for (const [p, s] of [[a, 1], [b, -1]] as const) for (const [f, l] of [[16.5, 20.15], [5.5, 9.16]] as const) quadro(Math.min(p, p + s * f), Math.max(p, p + s * f), cz - l, cz + l);
    const n = m.simples ? 12 : 28;
    for (let i = 0; i < n; i++) {
      const [t0, t1] = [(i / n) * 6.2832, ((i + 1) / n) * 6.2832];
      const no = (t: number, r: number): P3 => [meio + Math.cos(t) * r, h, cz - Math.sin(t) * r];
      m.face([no(t0, 9.03), no(t0, 9.15), no(t1, 9.15), no(t1, 9.03)], cal);
    }
  });
  for (const [p, s] of [[a, -1], [b, 1]] as const) {
    for (const q of [-3.66, 3.66]) { m.tubo([p, y, cz + q], [p, y + 2.44, cz + q], 0.06, BRANCO, 6); solido(o, p - 0.06, p + 0.06, y, y + 2.44, cz + q - 0.06, cz + q + 0.06); }
    m.tubo([p, y + 2.44, cz - 3.66], [p, y + 2.44, cz + 3.66], 0.06, BRANCO, 6);
    if (m.simples) continue;
    m.com({ classe: 'miudo' }, () => {
      for (const q of [-3.66, 3.66]) { m.tubo([p, y + 2.44, cz + q], [p + s * 1.1, y + 2.3, cz + q], 0.03, BRANCO, 4); m.tubo([p + s * 1.1, y + 2.3, cz + q], [p + s * 1.8, y, cz + q], 0.03, BRANCO, 4); }
      for (let i = 0; i <= 12; i++) m.caixa(p + s * 1.4 - 0.008, p + s * 1.4 + 0.008, y, y + 2.36, cz - 3.66 + i * 0.61 - 0.008, cz - 3.66 + i * 0.61 + 0.008, BRANCO, 'ed');
      for (let i = 1; i < 5; i++) m.caixa(p + s * 1.4 - 0.008, p + s * 1.4 + 0.008, y + i * 0.48, y + i * 0.48 + 0.016, cz - 3.66, cz + 3.66, BRANCO, 'ed');
    });
  }
  // alambrado: mureta azul e tubos
  const cerca = [[x0 - 2, z1 + 2], [x1 + 2, z1 + 2], [x1 + 2, 1.2], [x0 - 2, 1.2]] as const;
  cerca.forEach((p, i) => m.entre(p, cerca[(i + 1) % 4]!, (l) => {
    m.caixa(0, l, y - 0.3, y + 0.55, -0.1, 0.1, AZUL_PAREDE, 'ftb');
    solido(o, 0, l, y - 0.3, y + 1.9, -0.1, 0.1);
    const n = Math.round(l / (m.simples ? 16 : 4));
    for (let k = 0; k <= n; k++) m.caixa((l * k) / n - 0.035, (l * k) / n + 0.035, y + 0.55, y + 1.95, -0.035, 0.035, FERRO, 'ftde');
    m.caixa(0, l, y + 1.92, y + 1.98, -0.03, 0.03, FERRO, 'fbt');
    if (!m.simples) m.com({ classe: 'miudo' }, () => { for (const h of [0.9, 1.25, 1.6]) m.caixa(0, l, y + h, y + h + 0.02, -0.01, 0.01, FERRO, 'fbt'); });
  }));
}

function torres(o: Obrado): void {
  const { m } = o;
  m.marcar('torres');
  const y = NIVEL;
  for (const [x, z] of [[-10, CAMPO[3] + 5], [86, CAMPO[3] + 5], [-14, -4], [L + 6, -4]] as const) {
    const s = z > 0 ? -1 : 1;
    m.tubo([x, y - 0.5, z], [x, y + 24, z], 0.34, CONCRETO, m.simples ? 5 : 9, 0.18);
    solido(o, x - 0.34, x + 0.34, y - 0.5, y + 24, z - 0.34, z + 0.34);
    m.em({ x, z, dx: s, dz: 0 }, () => {
      for (let k = 0; k < 3; k++) {
        m.caixa(-2.1, 2.1, y + 21.4 + k * 1.1, y + 21.5 + k * 1.1, 0.2, 0.32, ALUMINIO, 'ftcb');
        if (!m.simples) for (let i = 0; i < 5; i++) m.caixa(-1.9 + i * 0.85, -1.4 + i * 0.85, y + 21.5 + k * 1.1, y + 22 + k * 1.1, 0.2, 0.55, BRANCO, 'ftedcb');
        else m.caixa(-2, 2, y + 21.5 + k * 1.1, y + 22 + k * 1.1, 0.2, 0.55, BRANCO, 'ft');
      }
    });
  }
}
