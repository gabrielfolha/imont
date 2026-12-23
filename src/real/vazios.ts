import { sortearTipoPortao } from '../cenario/construcao/aberturas';
import { type Cercado, type TipoFrente, desenharFrente, planejarFrente } from '../cenario/construcao/frentes';
import { envelhecer } from '../cenario/construcao/muro-velho';
import { CONCRETO, TIJOLO, chance, entre, escolher, sortearIdade, sortearPaleta } from '../cenario/construcao/paleta';
import type { Malha } from '../cenario/malha';
import type { Especie } from '../cenario/plantas/arvores';
import { cacho, capim, moita } from '../cenario/plantas/jardim';
import { sorteio } from '../mapa/sorteio';
import { noCentro } from './centro';
import type { Bloco, Predio, UsoPredio } from './formato';
import { type Chao, urbanoEm } from './terreno';
import { type Trecho, semente } from './trechos';

/*
 * O que fecha o vazio entre os prédios: muro, grade ou cerca na linha da calçada onde nenhum prédio chega nela, com o
 * portão na guia rebaixada, a grade do jardim dos prédios recuados e as árvores dos quintais. Onde falta prédio por mais de meia quadra é praça ou campo:
 * fica aberto, só com árvores.
 */

/** Um pedaço de frente fechado, da esquerda para a direita de quem olha da rua. */
export interface Fecho {
  a: readonly [x: number, y: number, z: number];
  b: readonly [x: number, y: number, z: number];
  tipo: TipoFrente;
  /** Meio do portão de carro, em metros desde `a`. */
  portao?: number;
  /** Meio do portão de gente. */
  porta?: number;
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
/** Um prédio até esta distância da calçada é dono do que há na frente dele; além disso, a beira da rua é terreno vazio ou praça. */
const RECUO = 26;
const PASSO = 0.75;
const LARGURA_PORTAO = 2.9;
/** Recuo a partir do qual a frente do prédio é um jardim com grade. */
const JARDIM = 2.2;
/** Quem recebe carro na porta não fecha a frente. */
const ABERTOS: ReadonlySet<UsoPredio> = new Set(['comercio', 'loja', 'farmacia', 'restaurante', 'banco', 'mercado', 'posto', 'igreja', 'publico']);
const CASAS: ReadonlySet<UsoPredio> = new Set(['casa', 'sobrado', 'edicula']);
/** Fundo de um lote reservado, com folga, a partir da guia. */
const FUNDO = 36;
/** Altura média de cada frente, para a versão de longe. */
const ALTO: Record<TipoFrente, number> = { gradeBaixa: 1, muroAlto: 2.1, pedra: 1.1, cerca: 0.9, mureta: 0.9, tijolo: 2 };

interface Contorno {
  p: Predio;
  x: number;
  z: number;
  raio: number;
  /** Casa recuada já vem com o próprio muro (fachadas.ts). */
  murada: boolean;
}
const contornar = (p: Predio, chao: Medidor): Contorno => {
  const n = p.contorno.length;
  const [x, z] = [0, 1].map((k) => p.contorno.reduce((s, q) => s + q[k]!, 0) / n) as [number, number];
  const murada = CASAS.has(p.uso) && [p.frente, (p.frente + 1) % n].every((k) => { const { borda } = chao.medir(...p.contorno[k]!); return borda > 1.2 && borda < 10; });
  return { p, x, z, raio: Math.max(...p.contorno.map((q) => Math.hypot(q[0] - x, q[1] - z))), murada };
};

function dentro(c: readonly (readonly [number, number])[], x: number, z: number): boolean {
  let sim = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [ax, az] = c[i]!;
    const [bx, bz] = c[j]!;
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) sim = !sim;
  }
  return sim;
}

/** Onde o raio que sai de (x, z) na direção (dx, dz) entra no contorno: a distância e o lado. */
function encontra(c: readonly (readonly [number, number])[], x: number, z: number, dx: number, dz: number): { d: number; aresta: number } | null {
  let perto: { d: number; aresta: number } | null = null;
  for (let i = 0; i < c.length; i++) {
    const [ax, az] = c[i]!;
    const [bx, bz] = c[(i + 1) % c.length]!;
    const ex = bx - ax;
    const ez = bz - az;
    const det = ex * dz - ez * dx;
    if (Math.abs(det) < 1e-9) continue;
    const t = (ex * (az - z) - ez * (ax - x)) / det;
    const u = (dx * (az - z) - dz * (ax - x)) / det;
    if (t > 0 && u >= 0 && u <= 1 && t < (perto?.d ?? Infinity)) perto = { d: t, aresta: i };
  }
  return perto;
}

type Medidor = Pick<Chao, 'medir' | 'ateLote'>;

export function planejarVazios(bloco: Bloco, trechos: ReadonlyMap<number, Trecho>, predios: readonly Predio[], chao: Medidor, lado: number): { fechos: Fecho[]; quintal: ArvoreDeQuintal[] } {
  const contornos = predios.map((p) => contornar(p, chao));
  const fechos: Fecho[] = [];
  const quintal: ArvoreDeQuintal[] = [];
  for (const t of trechos.values()) {
    // do lado de cá do trecho não há nada deste bloco
    if (!t.pecas.some((p) => p.bloco === bloco)) continue;
    for (const mao of [1, -1] as const) for (const v of vaos(t, mao, contornos, chao)) {
      const aberto = v.dono === 'aberto' || (!v.dono && v.s1 - v.s0 > PRACA);
      if (aberto && !barranco(t, mao, v, chao)) {
        if (v.fundo > 6.5) arborizar(quintal, bloco, t, mao, v.s0, v.s1, chao);
      } else murar(fechos, bloco, t, mao, v.s0, v.s1, v.dono === 'aberto' ? null : v.dono, chao);
    }
  }
  plantarQuintais(quintal, bloco, contornos, reservados(trechos), chao, lado);
  return { fechos, quintal };
}

/** De quem é um pedaço da beira da calçada: de um prédio recuado, de ninguém, ou gramado aberto na frente de prédio que não se fecha. */
type Dono = Predio | null | 'aberto';
interface Vao {
  s0: number;
  s1: number;
  dono: Dono;
  /** Quanto há de terreno entre a calçada e o prédio, no ponto mais apertado. */
  fundo: number;
}

/** O terreno sobe ou desce forte logo atrás da calçada: ali vai muro, que é o que segura a terra. */
function barranco(t: Trecho, lado: 1 | -1, { s0, s1, fundo }: Vao, chao: Medidor): boolean {
  return [0.25, 0.5, 0.75].some((f) => {
    const s = s0 + (s1 - s0) * f;
    if (!t.peca(s)) return false;
    const [a, b] = [1, Math.min(9, fundo)].map((d) => t.pe(s, lado, t.calcada(s, lado) + d)).map(({ x, z }) => chao.medir(x, z).y) as [number, number];
    return Math.abs(b - a) > 0.8;
  });
}

function vaos(t: Trecho, lado: 1 | -1, contornos: readonly Contorno[], chao: Medidor): Vao[] {
  const [ini, fim] = [t.pecas[0]!.pista.s0, t.pecas.at(-1)!.pista.s1];
  const reservas = t.reservas(lado);
  // só os prédios que a varredura deste lado alcança
  const [a, b] = [t.pe(ini, lado, 0), t.pe(fim, lado, 0)];
  const [mx, mz] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
  const metade = (fim - ini) / 2 + 12 + RECUO;
  const perto = contornos.filter((c) => (c.x - mx) ** 2 + (c.z - mz) ** 2 < (metade + c.raio) ** 2);
  /** Undefined onde não vai nada: prédio na calçada, muro próprio, frente reservada. */
  const donoEm = (s: number): { dono: Dono; fundo: number } | undefined => {
    if (!t.peca(s) || t.calcada(s, lado) < 1 || reservas.some((q) => s > q.s0 - 0.2 && s < q.s1 + 0.2)) return undefined;
    const { x, z, dx, dz } = t.pe(s, lado, t.calcada(s, lado) - 1.5);
    // lote reservado traz o muro dele
    if (chao.ateLote(x + dx * 3, z + dz * 3) < 0.5) return undefined;
    let achado: { c: Contorno; d: number; aresta: number } | null = null;
    for (const c of perto) {
      if ((c.x - x) ** 2 + (c.z - z) ** 2 > (c.raio + RECUO + 2) ** 2) continue;
      if (dentro(c.p.contorno, x, z)) return undefined;
      const e = encontra(c.p.contorno, x, z, dx, dz);
      if (e && e.d < RECUO + 1.5 && e.d < (achado?.d ?? Infinity)) achado = { c, ...e };
    }
    if (!achado) return { dono: null, fundo: RECUO };
    const { c: { p, murada }, d, aresta } = achado;
    if (d - 1.5 < JARDIM || (aresta === p.frente && murada)) return undefined;
    // no centro ninguém cerca a lateral da loja nem a frente do prédio: a calçada entra até a parede
    const semMuro = noCentro(x, z) ? !CASAS.has(p.uso) && p.uso !== 'terreno' : aresta === p.frente && ABERTOS.has(p.uso);
    return { dono: semMuro ? 'aberto' : p, fundo: d - 1.5 };
  };
  const saida: Vao[] = [];
  let atual: { desde: number; dono: Dono; fundo: number } | null = null;
  for (let s = ini + 0.2; ; s += PASSO) {
    const acabou = s > fim - 0.2;
    const aqui = acabou ? undefined : donoEm(s);
    if (atual && aqui?.dono !== atual.dono) {
      // toco de muro na esquina não fecha nada
      const esquina = atual.desde < ini + 1 || acabou;
      if (s - atual.desde > (esquina ? 3 : 1.4)) saida.push({ s0: Math.max(ini, atual.desde - 0.4), s1: Math.min(fim, s - PASSO + 0.4), dono: atual.dono, fundo: atual.fundo });
      atual = null;
    }
    if (acabou) return saida;
    if (!aqui) continue;
    atual ??= { desde: s, ...aqui };
    atual.fundo = Math.min(atual.fundo, aqui.fundo);
  }
}

const DO_TERRENO = ['muroAlto', 'muroAlto', 'gradeBaixa', 'gradeBaixa', 'gradeBaixa', 'pedra', 'mureta', 'tijolo', 'cerca'] as const;
/** Terreno vazio no centro: muro alto pintado e tapume de tijolo, que a grade baixa de casa ali não fica. */
const DO_CENTRO = ['muroAlto', 'muroAlto', 'muroAlto', 'tijolo'] as const;
const DO_JARDIM = ['gradeBaixa', 'gradeBaixa', 'gradeBaixa', 'gradeBaixa', 'mureta', 'pedra', 'muroAlto'] as const;

const emPlanta = ({ x, z }: { x: number; z: number }): [number, number] => [x, z];

function murar(fechos: Fecho[], bloco: Bloco, t: Trecho, lado: 1 | -1, s0: number, s1: number, dono: Predio | null, chao: Medidor): void {
  const entradas = t.pecas.flatMap(({ pista }) => pista.via.rebaixos.filter((r) => r.lado === lado).map((r) => r.s));
  // terreno vazio troca de muro a cada lote; a frente de um prédio é uma só
  const comercial = !dono && noCentro(...emPlanta(t.pe((s0 + s1) / 2, lado, 0)));
  const n = Math.max(1, Math.round((s1 - s0) / (dono ? 24 : comercial ? 6.5 : 12)));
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
    if (c1 - c0 < (dono ? 4 : 1.2) || t.peca(meio)?.bloco !== bloco || !t.peca(c0) || !t.peca(c1)) continue;
    const pe = (s: number) => t.pe(s, lado, t.calcada(s, lado) + 0.25);
    // na esquina, ou onde outra rua passa perto, a linha cairia dentro dela
    if ([c0, meio, c1].some((s) => { const q = pe(s); return chao.medir(q.x, q.z).borda < 0.05; })) continue;
    const marca = dono ? semente(dono.semente, 3) : semente(t.id, lado, Math.round(meio));
    const r = sorteio(marca);
    const l = c1 - c0;
    const [p, q] = [pe(c0), pe(c1)].map(({ x, y, z }) => [x, y, z] as const) as [Fecho['a'], Fecho['a']];
    const [a, b] = lado > 0 ? [p, q] : [q, p];
    const comprimento = Math.hypot(b[0] - a[0], b[2] - a[2]);
    const entrada = entradas.find((e) => e > c0 + 1.8 && e < c1 - 1.8);
    // no centro alguém sempre abriu um portão no muro
    const portao = entrada !== undefined ? (lado > 0 ? (entrada - c0) / l : (c1 - entrada) / l) * comprimento : comercial && comprimento > 5 && marca % 3 === 0 ? comprimento / 2 : undefined;
    const tipo = l < 3 && !dono ? 'muroAlto' : escolher(r, dono ? DO_JARDIM : noCentro(p[0], p[2]) ? DO_CENTRO : DO_TERRENO);
    // quem mora no prédio entra a pé pelo meio da frente
    const porta = dono && i === n >> 1 && l > 5 ? [0.5, 0.35, 0.65, 0.2, 0.8].map((f) => f * comprimento).find((x) => portao === undefined || Math.abs(x - portao) > LARGURA_PORTAO / 2 + 1.1) : undefined;
    fechos.push({ a, b, tipo, ...(portao !== undefined && { portao }), ...(porta !== undefined && { porta }), semente: dono ? marca : semente(t.id, lado, Math.round(meio), 5) });
  }
}

/** Os lotes reservados, em quadriláteros da frente para o fundo: ali quem planta é a construção que vier. */
function reservados(trechos: ReadonlyMap<number, Trecho>): (readonly [number, number])[][] {
  return [...trechos.values()].flatMap((t) => ([1, -1] as const).flatMap((lado) => t.reservas(lado).filter((q) => t.peca(q.s0) && t.peca(q.s1)).map((q) => {
    const [a, b] = [t.pe(q.s0 - 1, lado, 0), t.pe(q.s1 + 1, lado, 0)];
    return [[a.x, a.z], [b.x, b.z], [b.x + b.dx * FUNDO, b.z + b.dz * FUNDO], [a.x + a.dx * FUNDO, a.z + a.dz * FUNDO]] as const;
  })));
}

/** Praça e campo na beira da rua: árvores sombreando a calçada, sem muro. */
function arborizar(quintal: ArvoreDeQuintal[], bloco: Bloco, t: Trecho, lado: 1 | -1, s0: number, s1: number, chao: Medidor): void {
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
function plantarQuintais(quintal: ArvoreDeQuintal[], bloco: Bloco, contornos: readonly Contorno[], reservas: readonly (readonly (readonly [number, number])[])[], chao: Medidor, lado: number): void {
  const N = Math.round(lado / 12);
  // onde as casas acabam quem planta é campo.ts
  const urbano = urbanoEm(contornos.map((c) => c.p), bloco.i * lado, bloco.j * lado, lado);
  for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
    const r = sorteio(semente(bloco.i, bloco.j, i, j));
    if (!chance(r, 0.5)) continue;
    const [x, z] = [(bloco.i + (i + entre(r, 0.1, 0.9)) / N) * lado, (bloco.j + (j + entre(r, 0.1, 0.9)) / N) * lado];
    if (urbano(x, z) < 0.5) continue;
    const { y, borda } = chao.medir(x, z);
    if (borda < 2.5 || reservas.some((q) => dentro(q, x, z))) continue;
    const perto = contornos.filter((c) => Math.hypot(c.x - x, c.z - z) < c.raio + 3);
    if (perto.some(({ p: { contorno: c } }) => dentro(c, x, z) || c.some((a, k) => {
      const b = c[(k + 1) % c.length]!;
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f) < 2.2;
    }))) continue;
    if (quintal.some((q) => Math.hypot(q.x - x, q.z - z) < 4)) continue;
    const especie = escolher<Especie>(r, ['sibipiruna', 'ligustro', 'ligustro', 'jeriva', 'bananeira', 'araucaria', 'araucaria', 'extremosa', 'ipe', 'sibipiruna']);
    quintal.push({ x, y, z, especie, porte: especie === 'araucaria' ? entre(r, 0.75, 1.05) : entre(r, 0.85, 1.2), cheia: borda < 11 });
  }
}

/** O fecho inteiro, já decidido: o mesmo para o desenho e para a física. */
export function cercarVazio(f: Fecho): Cercado & { topo: number | null; carro?: readonly [number, number]; gente?: readonly [number, number] } {
  const r = sorteio(f.semente);
  const [dx, dz] = [f.b[0] - f.a[0], f.b[2] - f.a[2]];
  const l = Math.hypot(dx, dz);
  const semente = r();
  const p = sortearPaleta(r, sortearIdade(r));
  const carro = f.portao === undefined ? undefined : ([f.portao - LARGURA_PORTAO / 2, f.portao + LARGURA_PORTAO / 2] as const);
  const gente = f.porta === undefined ? undefined : ([f.porta - 0.5, f.porta + 0.5] as const);
  const plano = planejarFrente({
    tipo: f.tipo, largura: l, chao: (x) => f.a[1] + ((f.b[1] - f.a[1]) * x) / l, quintal: -Infinity, ...(carro && { carro }), ...(gente && { gente }), portao: sortearTipoPortao(r),
  }, p, r);
  if ((f.tipo === 'muroAlto' || f.tipo === 'tijolo') && noCentro(f.a[0], f.a[2])) envelhecer(plano, p.detalhe, sorteio(f.semente + 17));
  const { tipo, cores, trechos, topo } = plano;
  return { tipo, cores, trechos, topo, x: f.a[0], z: f.a[2], dx: dx / l, dz: dz / l, semente, ...(carro && { carro }), ...(gente && { gente }) };
}

/** Muro, grade ou cerca, com o portão, e o mato que nasce atrás dele. */
export function desenharFecho(m: Malha, f: Fecho): void {
  const r = sorteio(f.semente + 13);
  const cercado = cercarVazio(f);
  const { carro, gente, topo } = cercado;
  m.entre([f.a[0], f.a[2]], [f.b[0], f.b[2]], (l) => m.com({ semente: cercado.semente }, () => {
    const chao = (x: number) => f.a[1] + ((f.b[1] - f.a[1]) * x) / l;
    if (m.simples) {
      // de longe é uma faixa da cor certa, em um ou dois degraus
      const cor = f.tipo === 'tijolo' ? TIJOLO : f.tipo === 'pedra' ? CONCRETO : cercado.cores.parede;
      const n = Math.abs(f.b[1] - f.a[1]) > 0.5 ? 2 : 1;
      for (let i = 0; i < n; i++) {
        const [x0, x1] = [(l * i) / n, (l * (i + 1)) / n];
        m.caixa(x0, x1, Math.min(chao(x0), chao(x1)) - 0.3, (chao(x0) + chao(x1)) / 2 + ALTO[f.tipo], -0.16, 0, cor, 'ftc');
      }
      return;
    }
    desenharFrente(m, cercado);
    m.calado(() => {
      if (topo !== null && !carro && !gente && l > 3 && chance(r, 0.4)) {
        const c = Math.min(l - 0.6, entre(r, 2, 4));
        const x = entre(r, 0.3, l - 0.3 - c);
        cacho(m, x, x + c, topo + 0.05, chance(r, 0.6) ? 'primavera' : 'trepadeira', 0.6, r);
      }
      const baixa = f.tipo !== 'muroAlto' && f.tipo !== 'tijolo';
      for (let i = 0; i < (baixa ? l * 0.9 : 0); i++) {
        const x = entre(r, 0.3, l - 0.3);
        if ([carro, gente].some((v) => v && x > v[0] - 0.3 && x < v[1] + 0.3)) continue;
        if (chance(r, 0.3)) moita(m, x, chao(x) - 0.05, entre(r, -1.2, -0.65), entre(r, 0.3, 0.5), entre(r, 0.5, 1.1), escolher(r, ['larga', 'miuda', 'canteiro', 'samambaia'] as const), r, 6);
        else capim(m, x, chao(x) - 0.05, entre(r, -1.6, -0.4), entre(r, 0.15, 0.4), r);
      }
    });
  }));
}
