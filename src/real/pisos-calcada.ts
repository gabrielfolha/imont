import { CENTRO, noCentro } from './centro';
import type { PecaVia, Predio, TipoVia } from './formato';

/*
 * De que é feita a calçada. Cada dono faz a sua: o piso muda na divisa do lote, com o tom e a idade dele, e a rua só
 * puxa um pouco para o mesmo. No centro algumas quadras são de petit-pavé, com um lote ou outro que já trocou; no resto
 * da cidade manda o cimento.
 */

/** A ordem é o número que vai no vértice: material-calcada.ts desenha cada um por ele. */
export const PISOS = ['cimento', 'cimentoVelho', 'ladrilho', 'lajota', 'paver', 'petitPave'] as const;
export type Piso = (typeof PISOS)[number];

/** Um trecho da calçada de um dono só, em metros ao longo da rua. */
export interface Dono {
  s0: number;
  s1: number;
  piso: number;
  /** De 0 a 1: escolhe o tom, a idade e onde a foto começa. */
  semente: number;
  /** Faixa de ladrilho com relevo para quem não enxerga: 0 não tem, 1 amarela, 2 vermelha. */
  tatil: number;
}

const PESOS: Record<'avenida' | 'centro' | 'bairro', readonly number[]> = {
  // na ordem de PISOS; no centro, das quadras que não são de petit-pavé
  avenida: [22, 8, 30, 8, 30, 2],
  centro: [28, 13, 30, 9, 18, 2],
  bairro: [36, 15, 18, 14, 13, 4],
};
/** Quanto das quadras do centro é de petit-pavé, e quanto dos lotes delas ainda é. */
const DE_PEDRA = { avenida: 0.34, centro: 0.24, bairro: 0 };
const AINDA_PEDRA = 0.72;
/** Quanto das quadras do centro tem a faixa tátil, e quanto dos lotes delas a perdeu numa reforma. */
const TATIL = 0.42;
const SEM_TATIL = 0.24;
/** Quanto dos lotes repete o piso que a rua já tem. */
const DA_RUA = 0.3;
/** Frente de um lote vazio, que não tem construção para dizer onde acaba. */
const FRENTE_VAZIA = 12;

/** Sorteio de 0 a 1 que só depende dos números que entram. */
export function sortear(a: number, b = 0): number {
  let h = Math.imul(a | 0, 0x9e3779b1) ^ Math.imul((b | 0) + 0x7f4a7c15, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
}

const doNome = (nome: string): number => {
  let h = 7;
  for (let i = 0; i < nome.length; i++) h = (Math.imul(h, 31) + nome.charCodeAt(i)) >>> 0;
  return h;
};

function pesar(pesos: readonly number[], r: number): number {
  let q = r * pesos.reduce((a, b) => a + b, 0);
  for (let k = 0; k < pesos.length; k++) if ((q -= pesos[k]!) < 0) return k;
  return 0;
}

/** O piso do lote de semente `n` nesta rua. `quadra` é o número da face de quadra: no centro ela puxa os lotes para o mesmo piso. */
export function pisoDo(tipo: TipoVia, nome: string, x: number, z: number, n: number, quadra: number): Pick<Dono, 'piso' | 'semente' | 'tatil'> {
  const onde = !noCentro(x, z) ? 'bairro' : tipo === 'avenida' || tipo === 'coletora' ? 'avenida' : 'centro';
  const pedra = sortear(quadra, 11) < DE_PEDRA[onde] && sortear(n, 9) < AINDA_PEDRA;
  const comum = sortear(n, 1) < DA_RUA;
  const temTatil = onde !== 'bairro' && sortear(quadra, 13) < TATIL && sortear(n, 15) > SEM_TATIL;
  return {
    piso: pedra ? PISOS.indexOf('petitPave') : pesar(PESOS[onde], comum ? sortear(doNome(nome), 3) : sortear(n, 2)),
    semente: sortear(n, 5),
    tatil: temTatil ? (sortear(quadra, 17) < 0.55 ? 1 : 2) : 0,
  };
}

/** O piso, a faixa tátil e onde acaba a faixa de grama (em metros desde a guia; 0 se não há) num número só, que vai na cor do vértice e material-calcada.ts separa. */
export const marcaDoPiso = (d: Pick<Dono, 'piso' | 'tatil'>, grama = 0): number => d.piso + 8 * d.tatil + 32 * Math.round(grama * 20);

/** Rua de bairro com uma faixa de grama junto à guia. */
export const temCanteiro = (tipo: TipoVia, nome: string, x: number, z: number): boolean => tipo === 'rua' && Math.hypot(x, z) > CENTRO * 0.7 && doNome(nome) % 3 === 2;

/** Onde (x, z) cai na peça: metros ao longo dela, que passam das pontas em linha reta, e distância do eixo (positiva à esquerda). */
function projetar(via: PecaVia, x: number, z: number): { s: number; u: number; dx: number; dz: number } {
  const es = via.estacoes;
  let melhor = { s: 0, u: Infinity, dx: 0, dz: 1 };
  for (let k = 1; k < es.length; k++) {
    const [a, b] = [es[k - 1]!, es[k]!];
    const [vx, vz] = [b.x - a.x, b.z - a.z];
    const l = Math.hypot(vx, vz) || 1;
    let f = ((x - a.x) * vx + (z - a.z) * vz) / (l * l);
    if (k > 1) f = Math.max(0, f);
    if (k < es.length - 1) f = Math.min(1, f);
    const [ex, ez] = [x - a.x - vx * f, z - a.z - vz * f];
    // a esquerda de quem anda para (vx, vz) é (vz, -vx)
    const u = Math.hypot(ex, ez) * (ex * vz - ez * vx >= 0 ? 1 : -1);
    if (Math.abs(u) < Math.abs(melhor.u)) melhor = { s: a.s + (b.s - a.s) * f, u, dx: vx / l, dz: vz / l };
  }
  return melhor;
}

/** Quem é dono de cada trecho da calçada deste lado da peça, do começo ao fim dela, sem falha nem sobra. */
export function donosDaCalcada(via: PecaVia, lado: 1 | -1, predios: readonly Predio[]): Dono[] {
  const [s0, s1] = [via.estacoes[0]!.s, via.estacoes.at(-1)!.s];
  const meio = via.estacoes[via.estacoes.length >> 1]!;
  const alcance = (s1 - s0) / 2 + 40;
  const fora = via.g + via.calcada[lado > 0 ? 0 : 1];
  const frentes: { a: number; b: number; u: number; n: number }[] = [];
  for (const p of predios) {
    const [q, r] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
    if (Math.abs(q[0] - meio.x) > alcance || Math.abs(q[1] - meio.z) > alcance) continue;
    const c = projetar(via, (q[0] + r[0]) / 2, (q[1] + r[1]) / 2);
    if (c.u * lado < via.g || c.u * lado > fora + 14) continue;
    const largo = Math.hypot(r[0] - q[0], r[1] - q[1]) || 1;
    if (Math.abs(((r[0] - q[0]) * c.dx + (r[1] - q[1]) * c.dz) / largo) < 0.8) continue;
    frentes.push({ a: c.s - largo / 2, b: c.s + largo / 2, u: Math.abs(c.u), n: p.semente });
  }
  // quem está atrás de outro não dá para a rua
  frentes.sort((p, q) => p.u - q.u);
  const naFrente = frentes.filter((f, k) => !frentes.slice(0, k).some((o) => (f.a + f.b) / 2 > o.a && (f.a + f.b) / 2 < o.b));
  naFrente.sort((p, q) => p.a + p.b - q.a - q.b);

  const quadra = via.trecho * 2 + (lado > 0 ? 1 : 0);
  const chaoDe = (n: number): Pick<Dono, 'piso' | 'semente' | 'tatil'> => {
    const d = pisoDo(via.tipo, via.nome, meio.x, meio.z, n, quadra);
    // na calçada estreita a faixa ficaria no pé do poste
    return fora - via.g < 1.8 ? { ...d, tatil: 0 } : d;
  };
  const saida: Dono[] = [];
  const por = (a: number, b: number, n: number) => {
    const [x, y] = [Math.max(a, s0), Math.min(b, s1)];
    if (y - x > 0.05) saida.push({ s0: x, s1: y, ...chaoDe(n) });
  };
  // o vazio se divide na mesma régua em toda peça do trecho: o lote que passa da ponta de uma continua na outra
  const vazio = (a: number, b: number) => {
    for (let k = Math.floor(a / FRENTE_VAZIA); k * FRENTE_VAZIA < b; k++) por(Math.max(a, k * FRENTE_VAZIA), Math.min(b, (k + 1) * FRENTE_VAZIA), Math.imul(via.trecho + 1, 8191) + k * 2 + (lado > 0 ? 1 : 0));
  };
  let ate = s0 - FRENTE_VAZIA;
  naFrente.forEach((f, k) => {
    const [antes, depois] = [naFrente[k - 1], naFrente[k + 1]];
    const de = antes && f.a - antes.b < 8 ? (antes.b + f.a) / 2 : f.a - 1.5;
    const fim = depois && depois.a - f.b < 8 ? (f.b + depois.a) / 2 : f.b + 1.5;
    if (de > ate) vazio(ate, de);
    por(Math.max(ate, de), fim, f.n);
    ate = Math.max(ate, fim);
  });
  if (ate < s1) vazio(ate, s1);

  // um risco de lote na ponta não vira lote: o vizinho fica com ele, e as divisas casam sem fresta
  const juntos: Dono[] = [];
  for (const d of saida) {
    const u = juntos.at(-1);
    if (u && d.s1 - d.s0 < 0.6) u.s1 = d.s1;
    else juntos.push({ ...d, s0: u ? u.s1 : s0 });
  }
  if (!juntos.length) juntos.push({ s0, s1, ...chaoDe(via.trecho) });
  juntos.at(-1)!.s1 = s1;
  if (juntos.length > 1 && juntos[0]!.s1 - s0 < 0.6) juntos[1]!.s0 = juntos.shift()!.s0;
  return juntos;
}
