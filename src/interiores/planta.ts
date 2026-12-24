import type { Andar, Comodo, Escada, Guarda, Movel, Parede, Planta, Ret, Rumo, Vao } from '../casa/formato';
import { sorteio } from '../mapa/sorteio';
import { INTERIORES } from '../marcos/interiores';
import type { Unidade } from './casco';
import { type Estilo, estiloDe } from './estilo';
import { Grade } from './grade';
import { mobiliar } from './mobilia';
import { type JanelaNoLado, type Lado, type Pedaco, type R, type Regiao, areaDe, doLado, fundura, largura, regiaoDeCima, regiaoDoTerreo } from './regiao';
import { type Caixa, type Papel, type Quarto, type Tema, Tracado, andarDeCima, bracos, conectar, fronteira, interior, lugarDaEscada, menos, nomear } from './tracado';

/*
 * A planta de um interior da cidade, pronta para as mesmas peças que erguem a casa do personagem. O quadro é o da porta: x para
 * a direita de quem olha da rua, z para a rua, y a partir do piso. Quem entra anda para z negativo.
 */

/** O que há de ser um interior: o ramo da loja, a casa, o hall. */
export type Feitio = 'moradia' | 'hall' | 'apartamento' | 'loja' | 'galpao' | 'nave' | 'obra';

export interface Interno {
  planta: Planta;
  estilo: Estilo;
  feitio: Feitio;
  /** O que a loja vende. */
  ramo: string;
  entrada: { tipo: 'porta' | 'correr' | 'aco' | 'vazio'; meia: number; topo: number; /** A linha do meio da parede dela. */ z: number; grossura: number };
  /** De vidro inteiro, sem folha: a vitrine. */
  vitrines: ReadonlySet<Vao>;
  /** Papel de cada cômodo, na ordem de `numerar`. */
  papeis: readonly Papel[];
  /** O pé do elevador ou da escada do prédio, para quem aperta F. */
  elevador: { x: number; y: number; z: number; rumo: number; andares: number } | null;
  /** Onde fica quem mora ou trabalha ali, e para onde olha. */
  gente: { x: number; y: number; z: number; rumo: number; papel: Papel } | null;
  /** O miolo de cada andar, por dentro das paredes de fora: x0, y0, z0, x1, y1, z1. É o que se tira do prédio cheio que se vê da rua. */
  miolos: readonly Miolo[];
  /** Escada que o prédio de fora tem e que não coube por dentro. */
  semEscada: boolean;
  /** Para o teste: os pontos de cada andar por onde se tem de passar, e se dá. */
  passagens: { andar: number; alcancadas: number; de: number }[];
}

export type Miolo = readonly [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

const DIVISORIA = 0.12;
export interface Trecho { eixo: 'u' | 'v'; em: number; de: number; ate: number; g: number; vaos: (Omit<Vao, 'de' | 'ate'> & { de: number; ate: number; vitrine?: boolean })[] }

/** As paredes de um andar: onde dois cômodos se encostam sem ser do mesmo grupo, e onde um acaba. */
function levantarParedes(quartos: readonly Quarto[], pedacos: readonly Pedaco[]): Trecho[] {
  const saida: Trecho[] = [];
  for (const eixo of ['u', 'v'] as const) {
    const [a0, a1, b0, b1] = eixo === 'u' ? [0, 2, 1, 3] : [1, 3, 0, 2];
    const linhas: number[] = [];
    for (const { r } of quartos) for (const x of [r[a0]!, r[a1]!]) if (!linhas.some((y) => Math.abs(y - x) < 1e-3)) linhas.push(x);
    for (const em of linhas) {
      const antes = quartos.filter((q) => Math.abs(q.r[a1]! - em) < 1e-3);
      const depois = quartos.filter((q) => Math.abs(q.r[a0]! - em) < 1e-3);
      const cortes = [...new Set([...antes, ...depois].flatMap((q) => [q.r[b0]!, q.r[b1]!]))].sort((p, q) => p - q);
      let aberto: Trecho | null = null;
      for (let k = 0; k + 1 < cortes.length; k++) {
        const [s0, s1] = [cortes[k]!, cortes[k + 1]!];
        if (s1 - s0 < 1e-3) continue;
        const m = (s0 + s1) / 2;
        const [p, q] = [antes, depois].map((l) => l.find((x) => x.r[b0]! < m && x.r[b1]! > m));
        if ((!p && !q) || (p && q && p.grupo === q.grupo)) { aberto = null; continue; }
        const borda = pedacos.flatMap((o) => Object.values(o.bordas)).find((b) => b.eixo === eixo && Math.abs(b.meio - em) < 1e-3 && b.de - 0.7 < m && b.ate + 0.7 > m);
        const g = !p || !q || borda ? (borda?.g ?? DIVISORIA) : DIVISORIA;
        if (aberto && Math.abs(aberto.g - g) < 1e-3 && Math.abs(aberto.ate - s0) < 1e-3) aberto.ate = s1;
        else saida.push((aberto = { eixo, em, de: s0, ate: s1, g, vaos: [] }));
      }
    }
  }
  return saida;
}

/** O trecho de parede que cobre este pedaço de linha. */
const naParede = (paredes: readonly Trecho[], eixo: 'u' | 'v', em: number, s: number): Trecho | undefined => paredes.find((w) => w.eixo === eixo && Math.abs(w.em - em) < 1e-3 && w.de - 1e-3 < s && w.ate + 1e-3 > s);

const ALTO_DA_PORTA = 2.1;
function abrirPortas(quartos: readonly Quarto[], portas: readonly [number, number][], paredes: readonly Trecho[], pe: number, sorte: () => number, tinta: (a: Quarto, b: Quarto) => Partial<Vao>): void {
  for (const [a, b] of portas) {
    const f = fronteira(quartos[a]!.r, quartos[b]!.r)!;
    const w = naParede(paredes, f.eixo, f.em, (f.de + f.ate) / 2);
    if (!w) continue;
    const molhada = [quartos[a]!, quartos[b]!].some(({ papel }) => papel === 'banheiro' || papel === 'despensa' || papel === 'lavanderia');
    // o vão não encosta na quina nem em outra porta da mesma parede
    let livres: [number, number][] = [[f.de + 0.15, f.ate - 0.15]];
    for (const v of w.vaos) livres = livres.flatMap(([p, q]): [number, number][] => [[p, Math.min(q, v.de - 0.12)], [Math.max(p, v.ate + 0.12), q]]).filter(([p, q]) => q - p > 0.66);
    const [p, q] = livres.sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]))[0] ?? [f.de + 0.1, f.ate - 0.1];
    const l = Math.min(molhada ? 0.72 : 0.82, q - p);
    // perto de uma das pontas, como se faz para sobrar parede
    const sobra = q - p - l;
    const s = p + (sobra < 0.5 ? sobra / 2 : sorte() < 0.5 ? Math.min(0.12, sobra) : sobra - Math.min(0.12, sobra));
    w.vaos.push({ tipo: 'porta', de: s, ate: s + l, topo: Math.min(ALTO_DA_PORTA, pe - 0.06), ...tinta(quartos[a]!, quartos[b]!) });
  }
}

/** Põe as janelas de fora na parede de dentro, sem deixar uma divisória no meio do vidro. */
function abrirJanelas(quartos: readonly Quarto[], { pedacos, janelas }: Regiao, paredes: readonly Trecho[], pe: number): void {
  const usadas = new Set<JanelaNoLado>();
  for (const { bordas } of pedacos) for (const b of Object.values(bordas)) for (const j of janelas) {
    if (usadas.has(j) || !doLado(j, b)) continue;
    let pos = false;
    for (const { r } of quartos) {
      const [linha, p, q] = b.eixo === 'u' ? [[r[0], r[2]], r[1], r[3]] : [[r[1], r[3]], r[0], r[2]];
      if (!linha.some((x) => Math.abs(x - b.meio) < 1e-3)) continue;
      const [de, ate] = [Math.max(j.de, p + 0.1), Math.min(j.ate, q - 0.1)];
      const [base, topo] = [Math.max(0.06, j.y0), Math.min(j.y1, pe - 0.08)];
      if (ate - de < 0.3 || topo - base < 0.25) continue;
      const w = naParede(paredes, b.eixo, b.meio, (de + ate) / 2);
      if (!w || w.vaos.some((v) => v.ate > de - 0.05 && v.de < ate + 0.05)) continue;
      const pequena = !j.vitrine && (base > 1.45 || (ate - de) * (topo - base) < 0.5);
      w.vaos.push({ tipo: pequena ? 'basculante' : 'janela', de, ate, base, topo, vitrine: j.vitrine });
      pos = true;
    }
    if (pos) usadas.add(j);
  }
}

const paraRet = ([u0, v0, u1, v1]: R): Ret => [u0, -v1, u1, -v0];
const RUMO: Record<'u+' | 'u-' | 'v+' | 'v-', Rumo> = { 'u+': 'x+', 'u-': 'x-', 'v+': 'z-', 'v-': 'z+' };

/** O vão de dentro do cômodo: até a face da parede onde há parede, até a linha onde não há. */
function areaLivre(r: R, paredes: readonly Trecho[]): R {
  const face = (eixo: 'u' | 'v', em: number, de: number, ate: number): number => {
    const dela = paredes.filter((w) => w.eixo === eixo && Math.abs(w.em - em) < 1e-3 && w.ate > de + 1e-3 && w.de < ate - 1e-3);
    const coberto = dela.reduce((s, w) => s + Math.min(w.ate, ate) - Math.max(w.de, de), 0);
    return coberto > ate - de - 0.02 ? Math.max(...dela.map((w) => w.g)) / 2 : 0;
  };
  return [r[0] + face('u', r[0], r[1], r[3]), r[1] + face('v', r[1], r[0], r[2]), r[2] - face('u', r[2], r[1], r[3]), r[3] - face('v', r[3], r[0], r[2])];
}

/** Um andar enquanto se decide o que vai nele. */
export interface Pavimento {
  n: number;
  y: number;
  pe: number;
  quartos: Quarto[];
  livres: R[];
  paredes: Trecho[];
  grade: Grade;
  /** Os pontos por onde se tem de conseguir passar; o primeiro é por onde se chega ao andar. */
  pontos: (readonly [u: number, v: number])[];
  moveis: Movel[];
  /** Quantos pontos já não se alcançavam antes dos móveis. */
  mudos: number;
  /** O que já está no chão ou na parede: retângulo e de que altura a que altura. */
  ocupado: { r: R; y0: number; y1: number }[];
}

function pavimento(n: number, y: number, pe: number, quartos: Quarto[], paredes: Trecho[], tampado: readonly R[], chegada: readonly (readonly [number, number])[]): Pavimento {
  const livres = quartos.map(({ r }) => areaLivre(r, paredes));
  const [us, vs] = [quartos.flatMap(({ r }) => [r[0], r[2]]), quartos.flatMap(({ r }) => [r[1], r[3]])];
  const grade = new Grade([Math.min(...us) - 0.4, Math.min(...vs) - 1.2, Math.max(...us) + 0.4, Math.max(...vs) + 0.4]);
  const pontos = [...chegada];
  for (const w of paredes) {
    const deitar = (a: number, b: number): R => (w.eixo === 'v' ? [a, w.em - w.g / 2, b, w.em + w.g / 2] : [w.em - w.g / 2, a, w.em + w.g / 2, b]);
    let s = w.de - w.g / 2;
    for (const v of [...w.vaos].sort((p, q) => p.de - q.de)) {
      if ((v.base ?? 0) > 0) continue;
      grade.tapar(deitar(s, v.de));
      // da porta de correr metade é vidro parado
      if (v.tipo === 'correr') grade.tapar(deitar(v.de, (v.de + v.ate) / 2));
      s = v.ate;
      const m = v.tipo === 'correr' ? (v.de + v.ate) / 2 + (v.ate - v.de) / 4 : (v.de + v.ate) / 2;
      for (const k of [-1, 1]) {
        const t = w.em + k * (w.g / 2 + 0.36);
        const p = w.eixo === 'v' ? [m, t] as const : [t, m] as const;
        if (livres.some((r) => p[0] > r[0] && p[0] < r[2] && p[1] > r[1] && p[1] < r[3])) pontos.push(p);
      }
    }
    grade.tapar(deitar(s, w.ate + w.g / 2));
  }
  for (const r of tampado) grade.tapar(r);
  const alcancados = grade.alcanca(pontos);
  return { n, y, pe, quartos, livres, paredes, grade, pontos: pontos.filter((_, i) => alcancados[i] || i === 0), mudos: alcancados.filter((x) => !x).length, moveis: [], ocupado: tampado.map((r) => ({ r, y0: 0, y1: pe })) };
}

const TINTA_DO_PISO: Partial<Record<Papel, string>> = { cozinha: 'molhado', banheiro: 'molhado', lavanderia: 'molhado', despensa: 'molhado' };

function comodosDe(p: Pavimento, estilo: Estilo, feitio: Feitio, ultimo: boolean, ar: string): { comodos: Comodo[]; papeis: Papel[] } {
  let k = 0;
  const [comodos, papeis]: [Comodo[], Papel[]] = [[], []];
  const cores = new Map<number, string>();
  p.quartos.forEach((q, i) => {
    const papel = q.papel!;
    const molhado = papel === 'banheiro' || papel === 'lavanderia' || papel === 'cozinha';
    if (!cores.has(q.grupo)) cores.set(q.grupo, papel === 'quarto' || papel === 'escritorio' ? estilo.paredes[k++ % estilo.paredes.length]! : 'sala');
    const juntos = p.quartos.some((o) => o !== q && o.grupo === q.grupo);
    const [u0, v0, u1, v1] = p.livres[i]!;
    const base: Omit<Comodo, 'area'> = {
      nome: papel, parede: cores.get(q.grupo)!,
      ...(papel !== 'vazio' && { piso: TINTA_DO_PISO[papel] ?? 'seco' }),
      ...((papel === 'vazio' ? ultimo : papel !== 'sob') && { forro: 'forro' }),
      ...(molhado && feitio !== 'obra' && { barrado: { ate: papel === 'banheiro' ? 2.2 : 1.5, tinta: 'azulejo' } }),
      ...(!molhado && papel !== 'vazio' && feitio !== 'obra' && feitio !== 'galpao' && { rodape: 'rodape' }),
      junto: juntos || areaDe(q.r) > 42 ? `${ar}${p.n}.${q.grupo}` : undefined,
    };
    // um salão grande tem mais de uma lâmpada
    const lado = Math.max(6, Math.sqrt(areaDe(q.r) / 9));
    const [a, b] = [Math.max(1, Math.round((u1 - u0) / lado)), Math.max(1, Math.round((v1 - v0) / lado))];
    for (let x = 0; x < a; x++) for (let z = 0; z < b; z++) {
      const r: R = [u0 + ((u1 - u0) * x) / a, v0 + ((v1 - v0) * z) / b, u0 + ((u1 - u0) * (x + 1)) / a, v0 + ((v1 - v0) * (z + 1)) / b];
      const luz = papel !== 'sob' && Math.min(largura(r), fundura(r)) > 0.8 && areaDe(r) > 1.3 && (papel !== 'vazio' || ultimo);
      comodos.push({ ...base, area: paraRet(r), ...(luz && { lampada: [(r[0] + r[2]) / 2, -(r[1] + r[3]) / 2] as const }) });
      papeis.push(papel);
    }
  });
  return { comodos, papeis };
}

function paraAndar(p: Pavimento, comodos: Comodo[], lajes: Ret[], laje: number, vitrines: Set<Vao>): Andar {
  const paredes = p.paredes.map((w): Parede => {
    const vaos = w.vaos.map(({ vitrine, de, ate, ...v }): Vao => {
      const novo: Vao = w.eixo === 'v' ? { ...v, de, ate } : { ...v, de: -ate, ate: -de };
      if (vitrine) vitrines.add(novo);
      return novo;
    });
    return { linha: w.eixo === 'v' ? [w.de, -w.em, w.ate, -w.em] : [w.em, -w.ate, w.em, -w.de], grossura: w.g, vaos };
  });
  return { y: p.y, pe: p.pe, laje, lajes, comodos, paredes, moveis: p.moveis };
}

const mioloDe = ({ bordas: { u0, v0, u1, v1 } }: Pedaco, y0: number, y1: number): Miolo => [u0.meio + u0.g / 2, y0, v1.g / 2 - v1.meio, u1.meio - u1.g / 2, y1, -v0.meio - v0.g / 2];

/** O que vai embaixo do nome da fachada. */
function feitioDe(k: Unidade): { feitio: Feitio; ramo: string } {
  const { uso } = k.predio;
  const vende = k.vitrine === undefined ? undefined : INTERIORES[k.vitrine];
  if (k.ramo === 'obra' || uso === 'obra') return { feitio: 'obra', ramo: 'obra' };
  if (k.ramo === 'igreja' || (uso === 'igreja' && !k.ramo)) return { feitio: 'nave', ramo: 'igreja' };
  if (k.ramo === 'edificio') return k.porta.tipo === 'aco' ? { feitio: 'galpao', ramo: 'garagem' } : { feitio: 'hall', ramo: 'edificio' };
  if (vende === 'recepcao' && k.andares.length > 1 && (k.ramo === 'apartamentos' || k.ramo === 'escritorios' || k.ramo === 'hotel' || k.ramo === null || k.faixa)) return { feitio: 'hall', ramo: k.ramo ?? 'edificio' };
  if (k.ramo === null) return uso === 'galpao' ? { feitio: 'galpao', ramo: 'galpao' } : uso === 'casa' || uso === 'sobrado' || uso === 'edicula' ? { feitio: 'moradia', ramo: 'casa' } : k.porta.tipo === 'porta' ? { feitio: 'moradia', ramo: 'casa' } : { feitio: 'loja', ramo: vende ?? 'escritorio' };
  if (k.ramo === 'galeria' || k.ramo === 'loja') return { feitio: 'loja', ramo: vende ?? 'conveniencia' };
  if (k.ramo === 'apartamentos' || k.ramo === 'escritorios') return { feitio: k.andares.length > 1 && !vende ? 'hall' : 'loja', ramo: vende ?? 'recepcao' };
  return { feitio: 'loja', ramo: k.ramo };
}
const TEMA: Record<Feitio, Tema> = { moradia: 'moradia', apartamento: 'moradia', hall: 'loja', loja: 'loja', galpao: 'galpao', nave: 'nave', obra: 'obra' };
const FUNDURA: Record<Feitio, number> = { moradia: 15, apartamento: 12, hall: 8, loja: 16, galpao: 24, nave: 26, obra: 15 };
const LARGURA: Record<Feitio, number> = { moradia: 12.5, apartamento: 13, hall: 12, loja: 15, galpao: 22, nave: 20, obra: 13 };
const RAMO_DE_GALPAO = new Set(['oficina', 'borracharia', 'estacionamento', 'lavacar', 'galpao', 'ginasio', 'vago']);

/** A planta de uma unidade. Num prédio, `nivel` é o andar em que se está; nos outros, a planta tem todos. Uma frase quando não dá. */
export function planejar(k: Unidade, nivel = 0): Interno | string {
  let { feitio, ramo } = feitioDe(k);
  if (feitio === 'loja' && RAMO_DE_GALPAO.has(ramo)) feitio = 'galpao';
  const sorte = sorteio((k.semente ^ Math.imul(nivel, 0x9e3779b1)) >>> 0);
  if (feitio === 'hall' && nivel > 0) return apartamento(k, nivel, sorte);
  const tema = TEMA[feitio];
  const { porta } = k;
  const altura = porta.y1 - Math.max(0, porta.y0);
  if (altura < 1.8) return 'porta baixa';
  const regiao = regiaoDoTerreo(k, FUNDURA[feitio], tema === 'moradia' || tema === 'nave' ? 2 : tema === 'loja' && feitio !== 'hall' ? 1 : 0, LARGURA[feitio]);
  if (!regiao) return 'sem sala atrás da porta';
  const base = regiao.pedacos[0]!;
  const estilo = estiloDe(sorte, tema, regiao.pedacos.reduce((s, p) => s + areaDe(p.r), 0) * Math.min(3, k.andares.length), k.andares.length, '#eceeee');

  // ---- a escada e os andares de cima, quando são da mesma gente
  const sobem = feitio === 'hall' || feitio === 'galpao' || feitio === 'nave' ? [] : k.faixa ? [] : k.andares.slice(1, 3).filter((a) => a.contorno.length > 2);
  if (k.andares.length > 3 && feitio !== 'obra') sobem.length = 0;
  let caixa: Caixa | null = null;
  let regioes: Regiao[] = [];
  while (sobem.length && !caixa) {
    regioes = [];
    for (const a of sobem) {
      const r = regiaoDeCima(a, null, FUNDURA[feitio], 2, LARGURA[feitio]);
      if (r) regioes.push(r);
      else break;
    }
    if (regioes.length === sobem.length) {
      const comum = regioes.reduce<R>((c, { pedacos: [p] }) => [Math.max(c[0], p!.r[0]), Math.max(c[1], p!.r[1]), Math.min(c[2], p!.r[2]), Math.min(c[3], p!.r[3])], base.r);
      // a chegada tem de caber inteira entre a linha de dentro das paredes
      const ys = [0, ...sobem.map((a) => a.y)];
      const maior = Math.max(...sobem.map((_, i) => ys[i + 1]! - ys[i]!));
      if (largura(comum) > 2 && fundura(comum) > 2 && maior < 4.6) caixa = lugarDaEscada(comum, maior, Math.min(porta.meia, 0.6), sorte);
    }
    if (!caixa) sobem.pop();
  }
  const semEscada = !caixa && !k.faixa && k.andares.length > 1 && (feitio === 'moradia' || feitio === 'loja' || feitio === 'obra');
  const ys = [0, ...sobem.map((a) => a.y)];
  const lances = (n: number): Caixa['lances'] => {
    const sobe = ys[n + 1]! - ys[n]!;
    const todo = caixa!.lances.at(-1)!.ate;
    return caixa!.lances.map((l) => ({ ...l, de: ys[n]! + (l.de * sobe) / todo, ate: ys[n]! + (l.ate * sobe) / todo }));
  };
  const pes = [k.andares[0]!, ...sobem].map((a, n) => (n < sobem.length ? Math.min(a.pe, ys[n + 1]! - ys[n]! - 0.12) : a.pe));

  // ---- os cômodos de cada andar
  const pavimentos: Pavimento[] = [];
  const vitrines = new Set<Vao>();
  const LARGA = porta.tipo === 'vidro' && porta.meia >= 0.62;
  const entrada: Interno['entrada'] = {
    tipo: porta.tipo === 'aco' ? 'aco' : porta.tipo === 'vao' ? 'vazio' : LARGA ? 'correr' : 'porta',
    meia: porta.meia, topo: Math.min(porta.y1, pes[0]! - 0.04), z: -base.bordas.v0.meio, grossura: base.bordas.v0.g,
  };
  {
    const t = new Tracado(sorte, regiao.janelas);
    const naPorta = [-porta.meia - base.r[0], porta.meia - base.r[0]] as const;
    let hub: number;
    if (feitio === 'hall') hub = t.por('hall', base.r);
    else hub = interior(t, base.r, 'v0', naPorta, tema, caixa);
    // a nave é um salão só, por mais que a torre avance
    if (feitio === 'nave') for (const p of regiao.pedacos.slice(1)) t.por('nave', p.r, t.quartos[hub]!.grupo);
    else bracos(t, regiao.pedacos);
    nomear(t, tema, 0);
    const { quartos, portas } = conectar(t, hub);
    const paredes = levantarParedes(quartos, regiao.pedacos);
    const frente = naParede(paredes, 'v', base.bordas.v0.meio, 0);
    if (!frente || frente.de > -Math.min(porta.meia, 0.4) || frente.ate < Math.min(porta.meia, 0.4)) return 'porta sem parede';
    const [de, ate] = [Math.max(-porta.meia, frente.de + 0.02), Math.min(porta.meia, frente.ate - 0.02)];
    frente.vaos.push({ tipo: entrada.tipo === 'aco' ? 'vazio' : entrada.tipo, de, ate, topo: entrada.topo, tinta: porta.tipo === 'vidro' ? 'esquadria' : 'cedro' });
    abrirPortas(quartos, portas, paredes, pes[0]!, sorte, () => ({}));
    abrirJanelas(quartos, regiao, paredes, pes[0]!);
    const lancesDaqui = caixa ? lances(0) : [];
    const meio = entrada.tipo === 'correr' ? (de + ate) / 2 + (ate - de) / 4 : (de + ate) / 2;
    pavimentos.push(pavimento(0, 0, pes[0]!, quartos, paredes, lancesDaqui.map((l) => l.r), [[meio, base.r[1] + base.bordas.v0.g / 2 + 0.4], ...(caixa ? [peDoLance(lancesDaqui[0]!)] : [])]));
  }
  sobem.forEach((_, i) => {
    const n = i + 1;
    const regiaoDaqui = regioes[i]!;
    const t = new Tracado(sorte, regiaoDaqui.janelas);
    const hub = andarDeCima(t, regiaoDaqui.pedacos[0]!.r, caixa!);
    bracos(t, regiaoDaqui.pedacos);
    nomear(t, tema === 'loja' ? 'loja' : tema === 'obra' ? 'obra' : 'moradia', n);
    const { quartos, portas } = conectar(t, hub);
    const paredes = levantarParedes(quartos, regiaoDaqui.pedacos);
    abrirPortas(quartos, portas, paredes, pes[n]!, sorte, () => ({}));
    abrirJanelas(quartos, regiaoDaqui, paredes, pes[n]!);
    const seguinte = n < sobem.length ? lances(n) : [];
    pavimentos.push(pavimento(n, ys[n]!, pes[n]!, quartos, paredes, [caixa!.vazio], [topoDoLance(caixa!.lances.at(-1)!), ...(seguinte.length ? [peDoLance(seguinte[0]!)] : [])]));
  });

  const quem = mobiliar(pavimentos, { sorte, estilo, feitio, ramo, porta: [-porta.meia, porta.meia] });
  const elevador = feitio === 'hall' ? porElevador(pavimentos[0]!, estilo, k.andares.length) : null;

  // ---- tudo na forma em que a casa do personagem é escrita
  const papeis: Papel[] = [];
  const andares = pavimentos.map((p, n) => {
    const c = comodosDe(p, estilo, feitio, n === pavimentos.length - 1, 'a');
    papeis.push(...c.papeis);
    const { pedacos } = n ? regioes[n - 1]! : regiao;
    const buraco = n ? p.livres[p.quartos.findIndex((q) => q.papel === 'vazio')] : undefined;
    const lajes = pedacos.flatMap(({ fora }) => (buraco ? menos(fora, buraco) : [fora]));
    // no térreo o piso passa por baixo da porta
    if (!n) lajes.push([-porta.meia, -0.02, porta.meia, base.fora[1] + 0.02]);
    return paraAndar(p, c.comodos, lajes.map(paraRet), n ? Math.max(0.1, ys[n]! - ys[n - 1]! - pes[n - 1]!) : 0.3, vitrines);
  });
  const escadas: Escada[] = caixa ? sobem.flatMap((_, n) => lances(n).map((l): Escada => ({ area: paraRet(l.r), para: RUMO[l.para], y0: l.degraus ? l.de : l.ate, y1: l.ate, degraus: l.degraus, piso: 'degrau', corpo: 'forro', ...(l.guarda && { guarda: RUMO[l.guarda] }) }))) : [];
  const guardas: Guarda[] = caixa ? sobem.flatMap((_, i) => caixa.guardas.filter((g) => g.so === 'sempre' || i === sobem.length - 1).map((g): Guarda => ({ linha: paraRet(g.linha), y: ys[i + 1]!, alto: 0.95, tipo: 'ferro', tinta: 'ferro' }))) : [];
  return {
    planta: montarPlanta(estilo, andares, escadas, guardas), estilo, feitio, ramo, entrada, vitrines, papeis, elevador, gente: quem, semEscada,
    miolos: pavimentos.flatMap((p, n) => (n ? regioes[n - 1]! : regiao).pedacos.map((q) => mioloDe(q, n ? p.y - 0.3 : -0.7, p.y + p.pe))),
    passagens: pavimentos.map((p) => { const a = p.grade.alcanca(p.pontos); return { andar: p.n, alcancadas: a.filter(Boolean).length, de: p.pontos.length + p.mudos }; }),
  };
}

const montarPlanta = (estilo: Estilo, andares: Andar[], escadas: Escada[], guardas: Guarda[]): Planta => ({
  enfeites: [],
  lote: { frente: 0.02, fundo: 0.02 }, casa: { x: 0, z: 0 }, fora: 'fora', tintas: estilo.tintas, andares, escadas, blocos: [], guardas,
  portao: { de: 0, ate: 1, alto: 1, abre: 'esquerda', desenho: 'barras', tinta: 'ferro' }, muros: [], lanternas: [], quintal: [],
} as Planta);

const ANTES = 0.42;
type Lance = Caixa['lances'][number];
function peDoLance({ r, para }: Lance): readonly [number, number] {
  const [u, v] = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
  return para === 'u+' ? [r[0] - ANTES, v] : para === 'u-' ? [r[2] + ANTES, v] : para === 'v+' ? [u, r[1] - ANTES] : [u, r[3] + ANTES];
}
function topoDoLance({ r, para }: Lance): readonly [number, number] {
  const [u, v] = [(r[0] + r[2]) / 2, (r[1] + r[3]) / 2];
  return para === 'u+' ? [r[2] + ANTES, v] : para === 'u-' ? [r[0] - ANTES, v] : para === 'v+' ? [u, r[3] + ANTES] : [u, r[1] - ANTES];
}

/** O elevador (ou a escada do prédio baixo) na parede do fundo. */
function porElevador(p: Pavimento, estilo: Estilo, andares: number, em?: number): Interno['elevador'] {
  const i = p.quartos.findIndex((q) => q.papel === 'hall' || q.papel === 'corredor');
  const [u0, , u1, v1] = p.livres[i]!;
  const meia = 0.65;
  const u = Math.min(u1 - meia - 0.1, Math.max(u0 + meia + 0.1, em ?? 0));
  if (u1 - u0 < 1.4) return null;
  p.moveis.push({ tipo: andares > 4 ? 'portaDoElevador' : 'portaFechada', x: u, z: -(v1 - 0.03), giro: 2, ...(andares <= 4 && { tinta: 'cedro' }) });
  void estilo;
  return { x: u, y: p.y, z: -(v1 - 0.6), rumo: 0, andares };
}

/** Um andar do prédio: o apartamento da frente, que abre, e o corredor com as portas dos vizinhos. */
function apartamento(k: Unidade, nivel: number, sorte: () => number): Interno | string {
  const a = k.andares[nivel];
  if (!a) return 'sem andar';
  const regiao = regiaoDeCima(a, null, 18, 0, LARGURA.apartamento);
  if (!regiao) return 'andar pequeno demais';
  const { r } = regiao.pedacos[0]!;
  const [W, D] = [largura(r), fundura(r)];
  if (W < 3 || D < 4.6) return 'andar pequeno demais';
  const LARGO = 1.7;
  const fundo = Math.min(D - LARGO, Math.max(3.1, Math.min(9.5, D * 0.56)));
  const l = Math.min(W, 9.5 + sorte() * 1.5);
  const sobra = W - l;
  const u0 = sobra < 2.6 ? r[0] : sorte() < 0.5 ? r[0] : r[2] - l;
  const l1 = sobra < 2.6 ? W : l;
  const apto: R = [u0, r[1], u0 + l1, r[1] + fundo];
  const escritorio = k.ramo === 'escritorios';
  const estilo = estiloDe(sorte, escritorio ? 'loja' : 'moradia', l1 * fundo * 1.5, 1, '#eceeee');
  const t = new Tracado(sorte, regiao.janelas);
  const corredor = t.por('corredor', [r[0], r[1] + fundo, r[2], r[1] + fundo + LARGO]);
  const p0 = Math.min(l1 - 1.4, Math.max(0.5, l1 * (0.3 + sorte() * 0.3)));
  const sala = interior(t, apto, 'v1', [p0, p0 + 0.85], escritorio ? 'loja' : 'moradia', null);
  t.ligar(corredor, sala);
  if (escritorio) for (const q of t.quartos) if (q.papel === 'loja') q.papel = 'escritorio';
  nomear(t, escritorio ? 'loja' : 'moradia', 0);
  const { quartos, portas } = conectar(t, corredor);
  const paredes = levantarParedes(quartos, regiao.pedacos);
  abrirPortas(quartos, portas, paredes, a.pe, sorte, () => ({}));
  abrirJanelas(quartos, regiao, paredes, a.pe);
  const u = Math.min(r[2] - 0.9, Math.max(r[0] + 0.9, 0));
  const p = pavimento(nivel, a.y, a.pe, quartos, paredes, [], [[u, r[1] + fundo + LARGO * 0.55]]);
  const quem = mobiliar([p], { sorte, estilo, feitio: 'apartamento', ramo: escritorio ? 'escritorio' : 'casa', porta: null });
  const elevador = porElevador(p, estilo, k.andares.length, u);
  if (!elevador) return 'andar pequeno demais';
  vizinhos(p, apto, u);
  const { comodos, papeis } = comodosDe(p, estilo, 'apartamento', true, 'b');
  const vitrines = new Set<Vao>();
  const andar = paraAndar(p, comodos, regiao.pedacos.map(({ fora }) => paraRet(fora)), 0.2, vitrines);
  const alcance = p.grade.alcanca(p.pontos);
  return {
    planta: montarPlanta(estilo, [andar], [], []), estilo, feitio: 'apartamento', ramo: escritorio ? 'escritorio' : 'casa', entrada: { tipo: 'vazio', meia: 0, topo: 0, z: 0, grossura: 0 }, vitrines, papeis, elevador, gente: quem, semEscada: false,
    miolos: regiao.pedacos.map((q) => mioloDe(q, a.y - 0.15, a.y + a.pe)),
    passagens: [{ andar: nivel, alcancadas: alcance.filter(Boolean).length, de: p.pontos.length + p.mudos }],
  };
}

/** As portas dos outros apartamentos, que não abrem, com o capacho na frente. */
function vizinhos(p: Pavimento, apto: R, elevador: number): void {
  const i = p.quartos.findIndex((q) => q.papel === 'corredor');
  const [u0, v0, u1, v1] = p.livres[i]!;
  for (let u = u0 + 1; u < u1 - 0.7; u += 3.1) if (Math.abs(u - elevador) > 1.5) p.moveis.push({ tipo: 'portaFechada', x: u, z: -(v1 - 0.03), giro: 2, tinta: 'cedro' });
  for (const [a, b] of [[u0, apto[0]], [apto[2], u1]] as const) if (b - a > 1.6) p.moveis.push({ tipo: 'portaFechada', x: (a + b) / 2, z: -(v0 + 0.03), giro: 0, tinta: 'cedro' });
}

export type { Lado };
