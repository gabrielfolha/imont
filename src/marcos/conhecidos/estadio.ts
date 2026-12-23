import { acabamento, cor } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { Ponto } from '../../cenario/construcao/paredes';
import type { P3 } from '../../cenario/malha';
import { ALUMINIO, BRANCO, CHEIO, LUZ, escrever, vidroRaso } from '../pecas';
import { GRAMA } from './chaos';
import { type Marco, type Obrado, lugarDeGente, solido } from './marco';

/*
 * Estádio Os Pioneiros: arquibancada coberta do lado oeste, erguida sobre um corredor aberto; degraus de concreto com
 * dois panos de cadeira branca no meio, guarda-corpo vermelho, cabine azul da imprensa no alto e uma chapa reta em
 * balanço, segura por arcos de treliça que correm de torre em torre. Campo e contorno do OpenStreetMap; o jeito das
 * coisas e as alturas, de uma foto de licença livre tirada do gramado. As costas, a ponta sul e o segundo banco de
 * reservas são palpite. Base local: x ao longo da arquibancada (sul para norte), z para o campo.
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
  paredes: [[mapa(0, -9), mapa(L, -9), mapa(L, -F + 2.6), mapa(0, -F + 2.6)]],
  relevo(x, z, h) {
    const [a, b] = local(x, z);
    const d = Math.hypot(Math.max(AREA[0] - a, 0, a - AREA[1]), Math.max(AREA[2] - b, 0, b - AREA[3]));
    if (d > 14) return h;
    const t = d / 14;
    return NIVEL + (h - NIVEL) * t * t * (3 - 2 * t);
  },
  erguer,
};

const AZUL = acabamento('liso', '#4a72ab', { aspereza: 0.75, sujeira: 0.4 });
const AZUL_PAREDE = acabamento('reboco', '#5077ad', { sujeira: 0.5, falha: 0.1, baixo: 'mofo' });
const CAL = acabamento('reboco', '#e9e8e2', { sujeira: 0.45 });
const FERRO = acabamento('liso', '#b9bcbb', { aspereza: 0.6, sujeira: 0.4 });
const GRADE = acabamento('liso', '#a83232', { aspereza: 0.6, sujeira: 0.35 });
const MARCA = acabamento('liso', '#d9b02c', { aspereza: 0.8, sujeira: 0.4 });
const FORRO = acabamento('fibrocimento', '#a4a8aa', { aspereza: 0.95, sujeira: 0.3 });
const CHAPA = acabamento('fibrocimento', '#c7cdd0', { aspereza: 0.6, baixo: 'mofo', falha: 0.15 });
const DEGRAU = acabamento('concreto', '#cfcdc6', { sujeira: 0.45 });
const CADEIRA = acabamento('liso', '#eceae4', { aspereza: 0.45, sujeira: 0.25 });
const PEDRISCO = acabamento('concreto', '#b9aca0', { sujeira: 0.8, aspereza: 1 });

function erguer(o: Obrado): void {
  const { m } = o;
  m.com({ solo: NIVEL, semente: 0.44 }, () => m.em({ x: O[0], z: O[1], dx: D.dx, dz: D.dz }, () => {
    frente(o);
    arquibancada(o);
    cabines(o);
    telhado(o);
    campo(o);
    reservas(o);
    torres(o);
  }));
}

/** Laje do corredor da frente, a 3,2 m do chão; os degraus sobem dela para trás. */
const LAJE = NIVEL + 3.2;
const [Z0, CORREDOR] = [-2.6, 1.9];
const DEGRAUS = 11;
const [PASSO, ALTO] = [0.92, 0.4];
const ZD = Z0 - CORREDOR;
const [ZT, TOPO] = [ZD - DEGRAUS * PASSO, LAJE + DEGRAUS * ALTO];
const FUNDO = -19.6;
/** Setores ao longo da arquibancada: onde começa cada escada, e os dois panos de cadeira branca no meio. */
const ESCADAS = [14.6, 28.4, 41.6, 54.8, 68.6] as const;
const CADEIRAS = [[28.4, 41.6], [41.6, 54.8]] as const;

/** Por baixo do corredor é aberto: pilares brancos com listra na base, parede azul no fundo e um trecho fechado. */
function frente(o: Obrado): void {
  const { m } = o;
  m.marcar('frente');
  const y = NIVEL;
  m.caixa(0, L, LAJE - 0.5, LAJE, Z0 - 0.4, Z0, CAL, 'ftbed');
  m.com({ luz: 0.35 }, () => m.piso(0, L, LAJE - 0.5, Z0 - 6.4, Z0 - 0.4, DEGRAU, true));
  m.com({ luz: 0.5 }, () => m.placa(0, L, y - 0.4, LAJE - 0.5, Z0 - 6.4, AZUL_PAREDE, { topo: LAJE }));
  m.com({ classe: 'chao', solo: -99, luz: 0.5 }, () => m.piso(0, L, y + 0.02, Z0 - 6.4, Z0, CONCRETO));
  // trecho fechado e branco, com as portas dos vestiários
  const [e, d] = [60, 77];
  m.placa(e, d, y - 0.3, LAJE - 0.5, Z0 - 0.45, CAL, { topo: LAJE });
  m.caixa(e, d, y - 0.3, LAJE - 0.5, Z0 - 6.4, Z0 - 0.46, CAL, 'ed');
  for (const x of [62.4, 66.8, 71.2, 74.8]) m.caixa(x - 0.5, x + 0.5, y, y + 2.15, Z0 - 0.45, Z0 - 0.4, x > 70 ? AZUL : FERRO, 'fedc');
  for (let i = 0; i <= 16; i++) {
    const x = Math.min(L - 0.18, Math.max(0.18, (L * i) / 16));
    if (x > e && x < d) continue;
    m.caixa(x - 0.18, x + 0.18, y - 0.4, LAJE - 0.5, Z0 - 0.42, Z0 - 0.06, CAL, m.simples ? 'f' : 'ftde');
    if (!m.simples) for (let k = 0; k < 4; k++) m.caixa(x - 0.19, x + 0.19, y + k * 0.28, y + k * 0.28 + 0.14, Z0 - 0.43, Z0 - 0.05, MARCA, 'fed');
    solido(o, x - 0.18, x + 0.18, y - 0.4, LAJE, Z0 - 0.42, Z0 - 0.06);
  }
  if (m.simples) return;
  // latões azuis encostados na sombra
  for (const x of [8.2, 9.3, 33.6, 52.2, 53.4, 80.4]) { m.tubo([x, y, Z0 - 1.6], [x, y + 0.92, Z0 - 1.6], 0.29, AZUL, 9, 0.29, true); solido(o, x - 0.29, x + 0.29, y, y + 0.92, Z0 - 1.9, Z0 - 1.3); }
}

function arquibancada(o: Obrado): void {
  const { m } = o;
  m.marcar('arquibancada');
  m.piso(0, L, LAJE, ZD, Z0, DEGRAU);
  if (m.simples) {
    m.face([[0, LAJE, ZD], [L, LAJE, ZD], [L, TOPO, ZT], [0, TOPO, ZT]], DEGRAU);
    for (const [a, b] of CADEIRAS) m.face([[a + 0.8, LAJE + 0.45, ZD - 0.2], [b - 0.8, LAJE + 0.45, ZD - 0.2], [b - 0.8, TOPO + 0.4, ZT], [a + 0.8, TOPO + 0.4, ZT]], CADEIRA);
  } else for (let k = 0; k < DEGRAUS; k++) {
    const [z, h] = [ZD - k * PASSO, LAJE + k * ALTO];
    m.placa(0, L, h, h + ALTO, z, DEGRAU);
    m.piso(0, L, h + ALTO, z - PASSO, z, DEGRAU);
    // escadas: meio degrau com a beira amarela
    for (const x of ESCADAS) { m.caixa(x - 0.6, x + 0.6, h, h + ALTO / 2, z, z + PASSO * 0.45, DEGRAU, 'fted'); m.caixa(x - 0.6, x + 0.6, h + ALTO / 2 - 0.05, h + ALTO / 2 + 0.005, z + PASSO * 0.45 - 0.07, z + PASSO * 0.45 + 0.01, MARCA, 'ft'); m.caixa(x - 0.6, x + 0.6, h + ALTO - 0.05, h + ALTO + 0.005, z - 0.07, z + 0.01, MARCA, 'ft'); }
    // cadeiras brancas de concha nos dois panos do meio
    m.com({ classe: 'miudo' }, () => { for (const [a, b] of CADEIRAS) {
      const n = Math.floor((b - a - 1.7) / 0.62);
      for (let i = 0; i < n; i++) {
        const x = a + 0.85 + 0.62 * (i + 0.5);
        const q = h + ALTO;
        const [f, t] = [z - 0.18, z - 0.56];
        m.face([[x - 0.22, q + 0.4, f], [x + 0.22, q + 0.4, f], [x + 0.22, q + 0.38, t], [x - 0.22, q + 0.38, t]], CADEIRA);
        m.face([[x - 0.22, q + 0.2, f + 0.02], [x + 0.22, q + 0.2, f + 0.02], [x + 0.22, q + 0.4, f], [x - 0.22, q + 0.4, f]], CADEIRA);
        m.face([[x - 0.22, q + 0.38, t], [x + 0.22, q + 0.38, t], [x + 0.17, q + 0.76, t - 0.08], [x - 0.17, q + 0.76, t - 0.08]], CADEIRA);
      }
    } });
  }
  for (const [x, s] of [[0, -1], [L, 1]] as const) {
    const p: P3[] = [[x, NIVEL - 0.5, Z0 - 6.4], [x, NIVEL - 0.5, FUNDO], [x, TOPO, FUNDO], [x, TOPO, ZT], [x, LAJE, ZD], [x, LAJE, Z0 - 6.4]];
    m.face(s > 0 ? p : p.reverse(), CAL, { topo: TOPO });
  }
  // costas: parede branca com barra azul e o nome
  m.em({ x: L, z: FUNDO, dx: -1, dz: 0 }, () => {
    m.placa(0, L, NIVEL - 0.5, TOPO + 1.1, 0, CAL, { topo: TOPO + 1.1 });
    m.placa(0, L, NIVEL - 0.5, NIVEL + 2.9, 0.015, AZUL_PAREDE);
    for (let i = 0; i < 8; i++) { const x = 5 + i * 10.4; m.caixa(x - 1.1, x + 1.1, NIVEL, NIVEL + 2.5, 0, 0.05, acabamento('enrolar', '#c9ccca', { sujeira: 0.5 }), 'fedc'); }
    escrever(o, 'ESTÁDIO OS PIONEIROS', L / 2 - 15, L / 2 + 15, NIVEL + 4, NIVEL + 5.9, 0.03, '#2a5fae', { relevo: 0.05 });
  });
  m.piso(0, L, TOPO, FUNDO, ZT, DEGRAU);
  m.placa(0, L, TOPO, TOPO + 1.1, FUNDO + 0.02, AZUL_PAREDE);
  solido(o, 0, L, NIVEL - 0.5, NIVEL + 6, FUNDO, Z0 - 6.4);
  if (m.simples) return m.caixa(0, L, LAJE + 0.95, LAJE + 1.05, Z0 - 0.12, Z0 - 0.04, GRADE, 'ft');
  // guarda-corpo vermelho na beira do corredor e ao lado das escadas
  m.com({ classe: 'miudo' }, () => {
    for (const h of [0.12, 0.6, 1.08]) m.caixa(0, L, LAJE + h, LAJE + h + 0.045, Z0 - 0.1, Z0 - 0.055, GRADE, 'ftb');
    const n = Math.round(L / 0.55);
    for (let i = 0; i <= n; i++) { const x = (L * i) / n; const g = i % 5 ? 0.012 : 0.028; m.caixa(x - g, x + g, LAJE, LAJE + 1.1, Z0 - 0.09, Z0 - 0.06, GRADE, 'fed'); }
    for (const x of ESCADAS) for (const s of [-0.68, 0.68]) {
      for (const h of [0.95, 0.5]) m.tubo([x + s, LAJE + h, ZD + 0.1], [x + s, TOPO + h, ZT], 0.022, GRADE, 4);
      for (let k = 0; k <= 4; k++) { const t = k / 4; m.tubo([x + s, LAJE + (TOPO - LAJE) * t, ZD - (ZD - ZT) * t], [x + s, LAJE + (TOPO - LAJE) * t + 0.95, ZD - (ZD - ZT) * t], 0.022, GRADE, 4); }
    }
  });
  // torcida: nas cadeiras e nos degraus das pontas
  for (const [x, k] of [[30.6, 2], [31.3, 2], [33.4, 4], [36, 1], [38.2, 5], [38.8, 5], [44.4, 3], [46.2, 1], [46.9, 1], [49.4, 6], [51.8, 2], [6.4, 1], [9.8, 3], [20.6, 2], [22, 2], [60.2, 1], [64.6, 4], [74.4, 2]] as const) lugarDeGente(o, 'sentar', x, LAJE + (k + 1) * ALTO + (x > 28.4 && x < 54.8 ? 0.4 : 0), ZD - k * PASSO - (x > 28.4 && x < 54.8 ? 0.36 : 0.2));
  for (const x of [17, 40, 57.4, 72]) lugarDeGente(o, 'ficar', x, LAJE, Z0 - 0.5);
}

/** Cabines no alto: a azul da imprensa no meio, com a fita de janelas, e as brancas dos lados. */
function cabines(o: Obrado): void {
  const { m } = o;
  m.marcar('cabines');
  const [z0, z1] = [FUNDO + 0.1, ZT - 1.5];
  for (const [x0, x1, h, a, n] of [[25.5, 41, 2.5, AZUL_PAREDE, 7], [47.5, 53.5, 2.3, CAL, 2], [15.4, 20.4, 2.3, CAL, 2]] as const) {
    m.caixa(x0, x1, TOPO, TOPO + h, z0, z1, a, 'fted', { topo: TOPO + h });
    m.caixa(x0 - 0.12, x1 + 0.12, TOPO + h, TOPO + h + 0.1, z0, z1 + 0.15, FERRO, 'ftedb');
    const p = (x1 - x0) / n;
    for (let i = 0; i < n; i++) { const [e, d] = [x0 + p * i + p * 0.16, x0 + p * (i + 1) - p * 0.16]; m.em({ x: 0, z: z1, dx: 1, dz: 0 }, () => vidroRaso(m, e, d, TOPO + 0.95, TOPO + 1.95, a === CAL ? ALUMINIO : BRANCO)); }
  }
}

/** Altura do forro: a chapa é reta, alta na frente e caindo para trás. */
const forro = (z: number) => NIVEL + 12.5 + (z - 1.2) * 0.125;

function telhado(o: Obrado): void {
  const { m } = o;
  m.marcar('telhado');
  const [zf, zt] = [1.2, -21.4];
  m.face([[-1, forro(zf) + 0.16, zf], [L + 1, forro(zf) + 0.16, zf], [L + 1, forro(zt) + 0.16, zt], [-1, forro(zt) + 0.16, zt]], CHAPA);
  m.com({ luz: 0.85 }, () => m.face([[-1, forro(zt), zt], [L + 1, forro(zt), zt], [L + 1, forro(zf), zf], [-1, forro(zf), zf]], FORRO));
  m.caixa(-1, L + 1, forro(zf) - 0.05, forro(zf) + 0.2, zf - 0.02, zf + 0.06, FERRO, 'ftbed');
  for (const [x, f] of [[-1, 'e'], [L + 1, 'd']] as const) { const p: P3[] = [[x, forro(zf), zf], [x, forro(zt), zt], [x, forro(zt) + 0.16, zt], [x, forro(zf) + 0.16, zf]]; m.face(f === 'd' ? p : p.reverse(), FERRO); }
  if (!m.simples) m.com({ classe: 'miudo' }, () => { for (let k = 0; k < 12; k++) { const z = zf - 1 - k * 1.85; m.caixa(-0.9, L + 0.9, forro(z) - 0.11, forro(z) - 0.01, z - 0.03, z + 0.03, FERRO, 'ftb'); } });
  // torres de treliça no meio dos degraus, deitadas para o campo, com arcos de treliça de uma à outra
  const vaos = 6;
  const passo = L / vaos;
  const [zb, za] = [ZD - 5.2, ZD - 2.6];
  const yb = LAJE + Math.ceil(5.2 / PASSO) * ALTO;
  const ya = forro(za) - 0.08;
  const nz = (h: number) => zb + ((za - zb) * (h - yb)) / (ya - yb);
  const g = m.simples ? 0.07 : 0.045;
  for (let i = 0; i <= vaos; i++) {
    const x = Math.min(L - 0.4, Math.max(0.4, passo * i));
    const meia = (h: number) => 0.16 + (0.3 * (h - yb)) / (ya - yb);
    for (const s of [-1, 1]) m.tubo([x + s * meia(yb), yb - 0.2, zb], [x + s * meia(ya), ya, za], g * 1.3, FERRO, 4);
    solido(o, x - 0.25, x + 0.25, yb - 0.2, yb + 2, zb - 0.2, zb + 0.6);
    if (!m.simples) m.com({ classe: 'miudo' }, () => { for (let k = 0; k < 9; k++) { const [h0, h1] = [yb + ((ya - yb) * k) / 9, yb + ((ya - yb) * (k + 1)) / 9]; const s = k % 2 ? 1 : -1; m.tubo([x + s * meia(h0), h0, nz(h0)], [x - s * meia(h1), h1, nz(h1)], 0.022, FERRO, 3); } });
    // mãos que abrem para a frente e para trás, até a chapa
    if (!m.simples) for (const zz of [za + 4.2, za - 6]) m.tubo([x, ya - 1.9, nz(ya - 1.9)], [x, forro(zz) - 0.06, zz], 0.045, FERRO, 4);
    if (i === vaos) break;
    const mola = yb + (ya - yb) * 0.55;
    const n = m.simples ? 6 : 12;
    const arco = (t: number, dentro: number): P3 => { const a = Math.PI * t; const h = mola + (ya - mola - dentro) * Math.sin(a) ** 0.85; return [x + passo * (0.5 - Math.cos(a) * (0.5 - dentro * 0.02)), h, nz(Math.min(h, ya))]; };
    for (let k = 0; k < n; k++) {
      const [t0, t1] = [k / n, (k + 1) / n];
      m.tubo(arco(t0, 0), arco(t1, 0), g, FERRO, 4);
      m.tubo(arco(t0, 0.5), arco(t1, 0.5), g, FERRO, 4);
      if (!m.simples) m.com({ classe: 'miudo' }, () => { m.tubo(arco(t0, 0), arco((t0 + t1) / 2, 0.5), 0.02, FERRO, 3); m.tubo(arco((t0 + t1) / 2, 0.5), arco(t1, 0), 0.02, FERRO, 3); });
    }
  }
  // refletores redondos pendurados na beira da frente
  if (!m.simples) for (let i = 0; i < 12; i++) {
    const x = 4 + i * 6.85;
    const h = forro(0.2) - 0.12;
    m.tubo([x, h, 0.2], [x, h - 0.28, 0.2], 0.02, FERRO, 4);
    m.tubo([x, h - 0.52, 0.02], [x, h - 0.44, 0.36], 0.13, ALUMINIO, 9, 0.24);
    o.x.letraEm(m, CHEIO, [[x - 0.17, h - 0.62, 0.37], [x + 0.17, h - 0.62, 0.37], [x + 0.17, h - 0.28, 0.37], [x - 0.17, h - 0.28, 0.37]], cor(LUZ), 0.9);
  }
}

function campo(o: Obrado): void {
  const { m } = o;
  m.marcar('campo');
  const [x0, x1, z0, z1] = CAMPO;
  const y = NIVEL + 0.03;
  const faixas = 14;
  m.com({ classe: 'chao', solo: -99 }, () => {
    m.piso(x0 - 3, x1 + 3, y - 0.015, 5.6, z1 + 3, GRAMA);
    // faixa de pedrisco entre o alambrado e a grama, em toda a frente da arquibancada
    m.piso(x0 - 3, x1 + 3, y - 0.012, Z0, 5.6, PEDRISCO);
    for (let i = 0; i < faixas; i++) m.piso(x0 + ((x1 - x0) * i) / faixas, x0 + ((x1 - x0) * (i + 1)) / faixas, y, z0, z1, acabamento('grama', i % 2 ? '#9dbf7c' : '#a9c987', { sujeira: 0 }));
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
  // alambrado: mureta branca, poste de concreto com a ponta deitada para fora e tela de arame
  const cerca = [[x0 - 2, z1 + 2], [x1 + 2, z1 + 2], [x1 + 2, 1.2], [x0 - 2, 1.2]] as const;
  cerca.forEach((p, i) => m.entre(p, cerca[(i + 1) % 4]!, (l) => {
    m.caixa(0, l, y - 0.3, y + 0.75, -0.08, 0.08, CAL, 'ftb');
    solido(o, 0, l, y - 0.3, y + 2.6, -0.1, 0.1);
    const n = Math.round(l / (m.simples ? 15 : 3.7));
    for (let k = 0; k <= n; k++) {
      const x = (l * k) / n;
      m.caixa(x - 0.06, x + 0.06, y - 0.3, y + 2.4, -0.06, 0.06, CAL, 'ftde');
      if (!m.simples) m.tubo([x, y + 2.35, 0], [x, y + 2.78, -0.36], 0.055, CAL, 4, 0.045);
    }
    if (!m.simples) m.com({ classe: 'miudo' }, () => {
      for (const h of [1.2, 1.8, 2.36]) m.caixa(0, l, y + h, y + h + 0.018, -0.009, 0.009, FERRO, 'fted');
      for (const [h, z] of [[2.56, -0.18], [2.77, -0.35]] as const) m.caixa(0, l, y + h, y + h + 0.014, z - 0.007, z + 0.007, FERRO, 'ftd');
    });
  }));
}

/** Banco de reservas: abrigo azul com telha translúcida e cadeiras brancas, entre o alambrado e o campo. */
function reservas(o: Obrado): void {
  const { m } = o;
  m.marcar('reservas');
  const y = NIVEL;
  const telha = acabamento('fibrocimento', '#7f9fc9', { aspereza: 0.6, sujeira: 0.4 });
  for (const x0 of [18, 49]) {
    const [x1, z0, z1] = [x0 + 9, 1.7, 4];
    m.caixa(x0, x1, y, y + 1.5, z0, z0 + 0.08, AZUL_PAREDE, 'ftcb');
    for (const x of [x0, x1]) { m.caixa(x - 0.04, x + 0.04, y, y + 2.1, z0, z1 - 0.3, AZUL, 'ftedc'); solido(o, x - 0.05, x + 0.05, y, y + 2.1, z0, z1 - 0.3); }
    const [ha, hb] = [y + 1.95, y + 2.35];
    m.face([[x0 - 0.2, hb, z1 + 0.2], [x1 + 0.2, hb, z1 + 0.2], [x1 + 0.2, ha, z0 - 0.2], [x0 - 0.2, ha, z0 - 0.2]], telha, { girar: true });
    m.com({ luz: 0.6 }, () => m.face([[x0 - 0.2, ha - 0.03, z0 - 0.2], [x1 + 0.2, ha - 0.03, z0 - 0.2], [x1 + 0.2, hb - 0.03, z1 + 0.2], [x0 - 0.2, hb - 0.03, z1 + 0.2]], telha, { girar: true }));
    m.caixa(x0 - 0.2, x1 + 0.2, hb - 0.12, hb + 0.02, z1 + 0.18, z1 + 0.24, AZUL, 'ftb');
    solido(o, x0, x1, y, y + 1.5, z0, z0 + 0.1);
    if (m.simples) continue;
    for (let i = 0; i <= 3; i++) m.tubo([x0 + (9 * i) / 3, y, z1], [x0 + (9 * i) / 3, hb - 0.05, z1], 0.035, AZUL, 5);
    m.com({ classe: 'miudo' }, () => { for (let i = 0; i < 12; i++) { const x = x0 + 0.6 + i * 0.71; m.caixa(x - 0.21, x + 0.21, y + 0.4, y + 0.45, z0 + 0.3, z0 + 0.72, CADEIRA, 'ftedb'); m.caixa(x - 0.2, x + 0.2, y + 0.45, y + 0.82, z0 + 0.24, z0 + 0.3, CADEIRA, 'ftedc'); m.caixa(x - 0.02, x + 0.02, y, y + 0.4, z0 + 0.48, z0 + 0.52, FERRO, 'fed'); } });
    for (const i of [1, 2, 5, 8]) lugarDeGente(o, 'sentar', x0 + 0.6 + i * 0.71, y + 0.45, z0 + 0.5);
  }
  if (!m.simples) for (const [x, z, g] of [[30, 30, 0.4], [44, 22, -1], [52, 47, 2], [20, 52, 1.2], [66, 36, -2.4], [38, 64, 3], [8, 40, 1.5], [82, 52, -1.6]] as const) lugarDeGente(o, 'brincar', x, y + 0.03, z, g);
}

function torres(o: Obrado): void {
  const { m } = o;
  m.marcar('torres');
  const y = NIVEL;
  for (const [x, z] of [[-10, CAMPO[3] + 5], [86, CAMPO[3] + 5], [-14, -4], [L + 6, -4]] as const) {
    const s = z > 0 ? -1 : 1;
    m.tubo([x, y - 0.5, z], [x, y + 26.5, z], 0.32, acabamento('liso', '#d9dbd8', { aspereza: 0.55, sujeira: 0.35 }), m.simples ? 5 : 9, 0.15);
    solido(o, x - 0.34, x + 0.34, y - 0.5, y + 24, z - 0.34, z + 0.34);
    m.em({ x, z, dx: s, dz: 0 }, () => {
      for (let k = 0; k < 5; k++) {
        const h = y + 24.4 + k * 0.72;
        m.caixa(-2.1, 2.1, h, h + 0.07, 0.16, 0.26, ALUMINIO, 'ftcb');
        if (!m.simples) for (let i = 0; i < 6; i++) m.caixa(-1.95 + i * 0.7, -1.55 + i * 0.7, h + 0.08, h + 0.56, 0.14, 0.42, BRANCO, 'ftedcb');
        else m.caixa(-2, 2, h + 0.08, h + 0.56, 0.14, 0.42, BRANCO, 'ft');
      }
      for (const q of [-1.3, 1.3]) m.caixa(q - 0.05, q + 0.05, y + 24.3, y + 28, 0.06, 0.16, ALUMINIO, 'ftedc');
      m.caixa(-1.3, 1.3, y + 24.2, y + 24.34, -0.05, 0.16, ALUMINIO, 'ftcb');
    });
  }
}
