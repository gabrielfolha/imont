import { sortearTipoPortao } from '../cenario/construcao/aberturas';
import { type TipoFrente, fechar } from '../cenario/construcao/frentes';
import { CONCRETO, TIJOLO, chance, entre, escolher, sortearIdade, sortearPaleta } from '../cenario/construcao/paleta';
import type { Malha } from '../cenario/malha';
import type { Especie } from '../cenario/plantas/arvores';
import { cacho, capim, moita } from '../cenario/plantas/jardim';
import { sorteio } from '../mapa/sorteio';
import type { Bloco, Predio } from './formato';
import type { Chao } from './terreno';
import { type Trecho, semente } from './trechos';

/*
 * O que fecha o vazio entre os prédios: muro, grade ou cerca na linha da calçada onde nenhum prédio chega nela, com o
 * portão na guia rebaixada, e as árvores dos quintais. Onde falta prédio por mais de meia quadra é praça ou campo:
 * fica aberto, só com árvores.
 */

/** Um pedaço de frente fechado, da esquerda para a direita de quem olha da rua. */
export interface Fecho {
  a: readonly [x: number, y: number, z: number];
  b: readonly [x: number, y: number, z: number];
  tipo: TipoFrente;
  /** Meio do portão de carro, em metros desde `a`. */
  portao?: number;
  semente: number;
}

export interface ArvoreDeQuintal {
  x: number;
  y: number;
  z: number;
  especie: Especie;
  porte: number;
  /** Perto da rua: desenhada inteira e sólida. As do miolo da quadra são de ver de longe. */
  cheia: boolean;
}

/** Vazio maior que isto não é terreno murado. */
const PRACA = 45;
/** Um prédio até esta distância da calçada já conta como a frente daquele lote. */
const RECUO = 9;
const PASSO = 0.75;
const LARGURA_PORTAO = 2.9;
/** Altura média de cada frente, para a versão de longe. */
const ALTO: Record<TipoFrente, number> = { gradeBaixa: 1, muroAlto: 2.1, pedra: 1.1, cerca: 0.9, mureta: 0.9, tijolo: 2 };

interface Contorno {
  p: Predio;
  x: number;
  z: number;
  raio: number;
}
const contornar = (p: Predio): Contorno => {
  const n = p.contorno.length;
  const [x, z] = [0, 1].map((k) => p.contorno.reduce((s, q) => s + q[k]!, 0) / n) as [number, number];
  return { p, x, z, raio: Math.max(...p.contorno.map((q) => Math.hypot(q[0] - x, q[1] - z))) };
};

function dentro(c: readonly (readonly [number, number])[], x: number, z: number): boolean {
  let sim = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [[ax, az], [bx, bz]] = [c[i]!, c[j]!];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) sim = !sim;
  }
  return sim;
}

/** O raio que sai de (x, z) na direção (dx, dz) cruza o contorno antes de `ate` metros. */
function encontra(c: readonly (readonly [number, number])[], x: number, z: number, dx: number, dz: number, ate: number): boolean {
  for (let i = 0; i < c.length; i++) {
    const [[ax, az], [bx, bz]] = [c[i]!, c[(i + 1) % c.length]!];
    const [ex, ez] = [bx - ax, bz - az];
    const det = ex * dz - ez * dx;
    if (Math.abs(det) < 1e-9) continue;
    const [t, u] = [(ex * (az - z) - ez * (ax - x)) / det, (dx * (az - z) - dz * (ax - x)) / det];
    if (t > 0 && t < ate && u >= 0 && u <= 1) return true;
  }
  return false;
}

export function planejarVazios(bloco: Bloco, trechos: ReadonlyMap<number, Trecho>, predios: readonly Predio[], chao: Pick<Chao, 'medir'>, lado: number): { fechos: Fecho[]; quintal: ArvoreDeQuintal[] } {
  const contornos = predios.map(contornar);
  const fechos: Fecho[] = [];
  const quintal: ArvoreDeQuintal[] = [];
  for (const t of trechos.values()) {
    // do lado de cá do trecho não há nada deste bloco
    if (!t.pecas.some((p) => p.bloco === bloco)) continue;
    for (const mao of [1, -1] as const) for (const [s0, s1] of vaos(t, mao, contornos)) {
      if (s1 - s0 > PRACA) arborizar(quintal, bloco, t, mao, s0, s1, chao);
      else murar(fechos, bloco, t, mao, s0, s1, chao);
    }
  }
  plantarQuintais(quintal, bloco, contornos, chao, lado);
  return { fechos, quintal };
}

/** Os pedaços da linha da calçada sem prédio atrás. */
function vaos(t: Trecho, lado: 1 | -1, contornos: readonly Contorno[]): [number, number][] {
  const [ini, fim] = [t.pecas[0]!.pista.s0, t.pecas.at(-1)!.pista.s1];
  const saida: [number, number][] = [];
  let desde: number | null = null;
  for (let s = ini + 0.2; ; s += PASSO) {
    const acabou = s > fim - 0.2;
    let vazio = false;
    if (!acabou && t.peca(s) && t.calcada(s, lado) >= 1) {
      const { x, z, dx, dz } = t.pe(s, lado, t.calcada(s, lado) - 1.5);
      vazio = !contornos.some((c) => Math.hypot(c.x - x, c.z - z) < c.raio + RECUO + 2 && (dentro(c.p.contorno, x, z) || encontra(c.p.contorno, x, z, dx, dz, RECUO + 1.5)));
    }
    if (vazio) desde ??= s;
    else if (desde !== null) {
      // toco de muro na esquina não fecha nada
      const esquina = desde < ini + 1 || acabou;
      if (s - desde > (esquina ? 3 : 1.4)) saida.push([Math.max(ini, desde - 0.4), Math.min(fim, s - PASSO + 0.4)]);
      desde = null;
    }
    if (acabou) return saida;
  }
}

function murar(fechos: Fecho[], bloco: Bloco, t: Trecho, lado: 1 | -1, s0: number, s1: number, chao: Pick<Chao, 'medir'>): void {
  const entradas = t.pecas.flatMap(({ pista }) => pista.via.rebaixos.filter((r) => r.lado === lado).map((r) => r.s));
  const n = Math.max(1, Math.round((s1 - s0) / 12));
  const cortes = Array.from({ length: n + 1 }, (_, i) => {
    const s = s0 + ((s1 - s0) * i) / n;
    if (i === 0 || i === n) return s;
    // a divisa não cai no meio de uma entrada de carro
    const e = entradas.find((q) => Math.abs(q - s) < 2.2);
    return e === undefined ? s : e + (s < e ? -2.2 : 2.2);
  });
  for (let i = 0; i < n; i++) {
    const [c0, c1] = [cortes[i]!, cortes[i + 1]!];
    const meio = (c0 + c1) / 2;
    if (c1 - c0 < 1.2 || t.peca(meio)?.bloco !== bloco || !t.peca(c0) || !t.peca(c1)) continue;
    const pe = (s: number) => t.pe(s, lado, t.calcada(s, lado) + 0.25);
    // na esquina, ou onde outra rua passa perto, a linha cairia dentro dela
    if ([c0, meio, c1].some((s) => { const q = pe(s); return chao.medir(q.x, q.z).borda < 0.05; })) continue;
    const r = sorteio(semente(t.id, lado, Math.round(meio)));
    const l = c1 - c0;
    const [p, q] = [pe(c0), pe(c1)].map(({ x, y, z }) => [x, y, z] as const) as [Fecho['a'], Fecho['a']];
    const [a, b] = lado > 0 ? [p, q] : [q, p];
    const comprimento = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const entrada = entradas.find((e) => e > c0 + 1.8 && e < c1 - 1.8);
    const portao = entrada === undefined ? undefined : (lado > 0 ? (entrada - c0) / l : (c1 - entrada) / l) * comprimento;
    const tipo = l < 3 ? 'muroAlto' : escolher(r, ['muroAlto', 'muroAlto', 'gradeBaixa', 'gradeBaixa', 'gradeBaixa', 'pedra', 'mureta', 'tijolo', 'cerca'] as const);
    fechos.push({ a, b, tipo, ...(portao !== undefined && { portao }), semente: semente(t.id, lado, Math.round(meio), 5) });
  }
}

/** Praça e campo na beira da rua: árvores sombreando a calçada, sem muro. */
function arborizar(quintal: ArvoreDeQuintal[], bloco: Bloco, t: Trecho, lado: 1 | -1, s0: number, s1: number, chao: Pick<Chao, 'medir'>): void {
  for (let k = Math.ceil(s0 / 8); k * 8 < s1; k++) {
    const r = sorteio(semente(t.id, lado, k, 9));
    const s = k * 8 + entre(r, -2, 2);
    if (t.peca(s)?.bloco !== bloco || s < s0 + 2 || s > s1 - 2 || chance(r, 0.25)) continue;
    const { x, z } = t.pe(s, lado, t.calcada(s, lado) + entre(r, 1.2, 4.5));
    const { y, borda } = chao.medir(x, z);
    if (borda > 0.8) quintal.push({ x, y, z, especie: escolher(r, ['sibipiruna', 'ligustro', 'ipe', 'sibipiruna', 'araucaria', 'jeriva'] as const), porte: entre(r, 0.9, 1.25), cheia: true });
  }
}

/** Árvores no miolo da quadra, longe das paredes. */
function plantarQuintais(quintal: ArvoreDeQuintal[], bloco: Bloco, contornos: readonly Contorno[], chao: Pick<Chao, 'medir'>, lado: number): void {
  const N = Math.round(lado / 12);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const r = sorteio(semente(bloco.i, bloco.j, i, j));
    if (!chance(r, 0.5)) continue;
    const [x, z] = [(bloco.i + (i + entre(r, 0.1, 0.9)) / N) * lado, (bloco.j + (j + entre(r, 0.1, 0.9)) / N) * lado];
    const { y, borda } = chao.medir(x, z);
    if (borda < 2.5) continue;
    const perto = contornos.filter((c) => Math.hypot(c.x - x, c.z - z) < c.raio + 3);
    if (perto.some(({ p: { contorno: c } }) => dentro(c, x, z) || c.some((a, k) => {
      const b = c[(k + 1) % c.length]!;
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f) < 2.2;
    }))) continue;
    if (quintal.some((q) => Math.hypot(q.x - x, q.z - z) < 4)) continue;
    const especie = escolher<Especie>(r, ['sibipiruna', 'ligustro', 'ligustro', 'jeriva', 'bananeira', 'araucaria', 'extremosa', 'sibipiruna']);
    quintal.push({ x, y, z, especie, porte: especie === 'araucaria' ? entre(r, 0.75, 1.05) : entre(r, 0.85, 1.2), cheia: borda < 11 });
  }
}

/** Muro, grade ou cerca, com o portão, e o mato que nasce atrás dele. */
export function desenharFecho(m: Malha, f: Fecho): void {
  const r = sorteio(f.semente);
  m.entre([f.a[0], f.a[2]], [f.b[0], f.b[2]], (l) => m.com({ semente: r() }, () => {
    const chao = (x: number) => f.a[1] + ((f.b[1] - f.a[1]) * x) / l;
    const p = sortearPaleta(r, sortearIdade(r));
    const carro = f.portao === undefined ? undefined : ([f.portao - LARGURA_PORTAO / 2, f.portao + LARGURA_PORTAO / 2] as const);
    if (m.simples) {
      // de longe é uma faixa da cor certa, em um ou dois degraus
      const cor = f.tipo === 'tijolo' ? TIJOLO : f.tipo === 'pedra' ? CONCRETO : p.parede;
      const n = Math.abs(f.b[1] - f.a[1]) > 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [(l * i) / n, (l * (i + 1)) / n];
        m.caixa(x0, x1, Math.min(chao(x0), chao(x1)) - 0.3, (chao(x0) + chao(x1)) / 2 + ALTO[f.tipo], -0.16, 0, cor, 'ftc');
      }
      return;
    }
    const { topo } = fechar(m, { tipo: f.tipo, largura: l, chao, quintal: -Infinity, ...(carro && { carro }), portao: sortearTipoPortao(r) }, p, r);
    m.calado(() => {
      if (topo !== null && !carro && l > 3 && chance(r, 0.4)) {
        const c = Math.min(l - 0.6, entre(r, 2, 4));
        const x = entre(r, 0.3, l - 0.3 - c);
        cacho(m, x, x + c, topo + 0.05, chance(r, 0.6) ? 'primavera' : 'trepadeira', 0.6, r);
      }
      const baixa = f.tipo !== 'muroAlto' && f.tipo !== 'tijolo';
      for (let i = 0; i < (baixa ? l * 0.9 : 0); i++) {
        const x = entre(r, 0.3, l - 0.3);
        if (carro && x > carro[0] - 0.3 && x < carro[1] + 0.3) continue;
        if (chance(r, 0.3)) moita(m, x, chao(x) - 0.05, entre(r, -1.2, -0.65), entre(r, 0.3, 0.5), entre(r, 0.5, 1.1), escolher(r, ['larga', 'miuda', 'canteiro', 'samambaia'] as const), r, 6);
        else capim(m, x, chao(x) - 0.05, entre(r, -1.6, -0.4), entre(r, 0.15, 0.4), r);
      }
    });
  }));
}
