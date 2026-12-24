import { type Acabamento, acabamento } from '../../cenario/camadas';
import { grade, vidro } from '../../cenario/construcao/aberturas';
import type { JeitoDeFachada } from '../../cenario/construcao/bairro/cor-de-predio';
import { type Feitio, type Guarda, apartamentos, coroa, feitioDoAndar, noJeito, paredePlana, trechosDe } from '../../cenario/construcao/bairro/edificio';
import { cinta } from '../../cenario/construcao/corpo';
import { type Olhar, PASSA_CARRO, empena, faixaNova } from '../../cenario/construcao/empena';
import { antena, arCondicionado, caixaDagua } from '../../cenario/construcao/miudezas';
import { CONCRETO, GRANITO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import { type Vao, parede, paredeDoAlto, retangulo, volume } from '../../cenario/construcao/paredes';
import { chapaVista, cobertura, platibanda } from '../../cenario/construcao/telhados';
import { sorteio } from '../../cenario/ruido';
import { apagaEm } from '../../noite/horarios';
import { sorteDoLugar } from '../../noite/poste-aceso';
import { type Vitrina, terreoNaEsquina } from '../esquina';
import type { Interior } from '../interiores';
import { marcaDe, semDesenho } from '../marca';
import { type Aviso, type Icone, NOMES, type TipoComercio } from '../nomes';
import { altoDoLado, marcarPorta, reboco, repintadaNoLado } from '../obra';
import {
  ACM, ALUMINIO, BRANCO, type Obra, PRETO, anotarCorpo, bandeira, escrever, fachadaDeVidro, janelaAlta, luminaria, largar, legivel, marquise, mesaDeBar, painel, portaDeAco, subida, vagasNaFrente,
} from '../pecas';
import { DO_CADASTRO } from './cadastro';
import { ESTILOS, type EstiloLoja } from './lojas';

/** Feitios de fachada acima do térreo. */
export type Fachada = 'faixas' | 'grelha' | 'sacadas' | 'vidro' | 'janelas';

const PASTILHAS = ['#7d8f96', '#b9a37e', '#8c6a58', '#c9c6ba', '#5f7a74', '#a9b2b0', '#c4bba8'] as const;
/** De cima o centro é claro: branco, gelo, creme e bege, com uma ou outra parede de cor. */
const PAREDES = ['#eceae2', '#eceae2', '#e6dcc4', '#dfe1dd', '#e2cfa6', '#d2b795', '#c9d3c4', '#c3ced2', '#e3d5a6', '#bd9a80', '#b4c2ca', '#d9c3b8', '#dbd9d0', '#cfc6b6'] as const;
const DETALHES = ['#a8603c', '#5f7f8f', '#7f8b93', '#b08a5e', '#4f6f7f', '#6b5f58', '#8f3f34', '#4d5054'] as const;
/** O que cada jeito de fachada é nos andares de escritório, galeria e hotel. */
const NO_JEITO = { sacadas: 'sacadas', corrida: 'sacadas', vidro: 'vidro', lisa: 'janelas', listras: 'faixas' } as const satisfies Record<JeitoDeFachada, Fachada>;

interface Torre {
  /** Laje em cima do térreo. */
  y0: number;
  pe: number;
  andares: number;
  fachada: Fachada;
  parede: Acabamento;
  detalhe: Acabamento;
  /** O revestimento do térreo, que na esquina dá a volta. */
  terreo: Acabamento;
  ar?: boolean;
}

/**
 * A mesma obra com um sorteio só dela. O que só se desenha de perto (vidro, cortina) gasta sorte: sem isto a altura do prédio
 * e o letreiro mudavam entre a versão de longe e a de perto.
 */
const aParte = (o: Obra): Obra => ({ ...o, r: sorteio(Math.floor(o.r() * 2147483647)) });

/** Andares repetidos sobre o térreo: frente caprichada, também na esquina, lados cegos ou com janela simples, platibanda e casa de máquinas. */
export function torre(o: Obra, t: Torre): number {
  const { m, r, contorno } = o;
  const topo = t.y0 + t.andares * t.pe;
  const vidros = aParte(o);
  const esquadria = escolher(r, [ALUMINIO, PRETO, BRANCO, acabamento('liso', '#5a4634', { aspereza: 0.5, metal: true })]);
  const h = entre(r, 0.8, 1.2);
  // prédio grande tem vão maior, para o número de janelas não passar do que se vê
  const colunas = (l: number): number => Math.max(1, Math.min(Math.round(l / (t.fachada === 'sacadas' ? 4 : 3.3)), Math.ceil(50 / t.andares)));
  const base = Math.min(...contorno.map(([a, b]) => o.chao(a, b))) - 0.5;
  for (let k = 0; k < t.andares; k++) m.andar(t.y0 + k * t.pe, t.pe, contorno);
  // empena sem janela, com anúncio pintado, num dos lados: em cidade do interior sempre tem
  const lados = contorno.map((a, i) => { const b = contorno[(i + 1) % contorno.length]!; return i === 0 ? 0 : Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const cega = t.andares >= 3 && chance(r, 0.4) ? escolher(r, [1, contorno.length - 1]) : -1;
  const [semente, friso] = [r(), chance(r, 0.5)];
  // faixas de outra cor de alto a baixo nos lados e no fundo: no meio, nas quinas ou nenhuma
  const sorteada = t.andares >= 2 ? escolher(r, ['meio', 'quinas', 'quinas', '']) : '';
  const jeito = o.pintura?.jeito;
  const banda = jeito ? (jeito === 'lisa' ? 'meio' : '') : sorteada;
  const corBanda = { ...t.detalhe, camada: t.parede.camada };
  const frente = t.fachada === 'faixas' || t.fachada === 'grelha' ? t.detalhe : t.parede;
  const [deVidro, pilastras] = [chance(r, 0.4), Math.floor(r() * 4)];
  const naRua = (i: number, l: number): boolean => i === 0 || (o.olhares[i] === 'rua' && l > 4 && altoDoLado(o, i) < t.y0 - PASSA_CARRO);
  const larguras = contorno.map((a, i) => { const b = contorno[(i + 1) % contorno.length]!; return Math.hypot(b[0] - a[0], b[1] - a[1]); });
  const feitio = feitioDoAndar(t.andares, t.andares * larguras.reduce((s, l, i) => s + (naRua(i, l) ? colunas(l) : 0), 0));
  contorno.forEach((a, i) => {
    const b = contorno[(i + 1) % contorno.length]!;
    m.entre(a, b, (l) => {
      if (naRua(i, l)) {
        if (i) m.placa(0, l, base, t.y0, 0, t.terreo, { topo: t.y0 });
        const n = colunas(l);
        if (m.simples) parede(m, 0, l, t.y0, topo + h, vaosDaFachada(vidros, t, l, n, esquadria, 0, t.andares, true), frente, topo + h);
        else for (const q of trechosDe(t, feitio, topo + h)) {
          const vaos = vaosDaFachada(vidros, t, l, n, esquadria, q.de, q.ate, q.feitio > 0);
          // pano de vidro de fora a fora já é uma face por folha
          if (q.feitio === 2 && t.fachada !== 'faixas' && t.fachada !== 'vidro') paredePlana(m, l, q.y0, q.y1, t.pe, vaos, frente, esquadria, q.topo, vidros.r);
          else (q.feitio ? paredeDoAlto : parede)(m, 0, l, q.y0, q.y1, vaos, frente, q.topo);
        }
        relevoDaFachada(o, t, l, n, topo, h, deVidro, pilastras, (k) => feitio(k) > 0);
        return;
      }
      const sorte = o.sorteLado(i);
      const semJanela = i === cega && l > 7 && lados[i]! > 7;
      const deLado = o.olhares[i] === 'lado' && l > 2.6;
      if (deLado && (semJanela || sorte() < 0.45 + o.c.idade * 0.35 || o.divisas.has(i))) {
        empena(m, { l, base, topo: topo + h, chao: Math.max(base, t.y0 - 3.6), pisos: Array.from({ length: t.andares }, (_, k) => t.y0 + k * t.pe), parede: t.parede, detalhe: t.detalhe, esquadria, idade: o.c.idade, semente: sorte(), limpa: semJanela || o.divisas.has(i), repintada: repintadaNoLado(o, i, semJanela ? t.y0 + 1 : topo) });
        if (semJanela) anuncio(o, l, t.y0, topo + h);
        return;
      }
      m.placa(0, l, base, topo + h, 0, t.parede, { topo: topo + h });
      if (semJanela) return anuncio(o, l, t.y0, topo + h);
      const nova = repintadaNoLado(o, i, t.y0 + 1.2);
      if (nova !== undefined) faixaNova(m, l, base, nova, sorte());
      if (banda && l > 7) for (const [p, q] of banda === 'meio' ? [[l * 0.36, l * 0.64]] : [[0, 1.3], [l - 1.3, l]]) m.placa(p!, q!, t.y0, topo + h, 0.006, corBanda, { topo: topo + h });
      if (l > 2.6) o.x.janelas(m, 0, l, t.y0, topo, 0.01, Math.max(1, Math.round(l / 3.2)), t.andares, 1, esquadria.tinta, semente + i * 0.31, friso);
    });
  });

  platibanda(m, contorno, topo, h, t.parede, CONCRETO, o.divisas);
  cobertura(m, contorno, topo + 0.08, t.andares > 4 ? CONCRETO : chapaVista(o.telhado), 0.02);
  const cx = contorno.reduce((s, q) => s + q[0], 0) / contorno.length;
  const cz = contorno.reduce((s, q) => s + q[1], 0) / contorno.length;
  if (t.andares >= 4) {
    const casa = retangulo(cx - 1.9, cx + 1.9, cz - 2.2, cz + 2.2);
    const deCima = o.pintura?.topo ? reboco(o.pintura.topo, 0.4) : t.parede;
    volume(m, casa, topo, topo + 3.4, deCima, () => [], topo + 3.4);
    platibanda(m, casa, topo + 3.4, 0.25, deCima, CONCRETO);
    cobertura(m, casa, topo + 3.42, CONCRETO, 0);
    if (!m.simples) {
      antena(m, cx + 1.2, topo + 3.6, cz, r);
      caixaDagua(m, cx - 0.8, topo + 3.5, cz - 0.9, r);
    }
  } else if (!m.simples) caixaDagua(m, cx, topo + 0.2, cz, r);
  return topo + h;
}

/** As janelas de um lado de rua com `l` metros e `n` colunas, dos andares `de` até antes de `ate`. */
function vaosDaFachada(vidros: Obra, t: Torre, l: number, n: number, esquadria: Acabamento, de: number, ate: number, noAlto: boolean): Vao[] {
  const passo = l / n;
  const vaos: Vao[] = [];
  const janela = (folhas: number, peitoril: Acabamento | null) => (noAlto ? janelaDoAlto(vidros, esquadria, folhas, peitoril) : janelaAlta(vidros, esquadria, folhas, peitoril));
  for (let a = de; a < ate; a++) {
    const y = t.y0 + a * t.pe;
    if (t.fachada === 'faixas') vaos.push({ x0: 0.35, x1: l - 0.35, y0: y + 1.0, y1: y + 2.45, recuo: 0.14, desenhar: fita(vidros, esquadria, n * 2, false, noAlto) });
    else if (t.fachada === 'vidro') vaos.push({ x0: 0.6, x1: l - 0.6, y0: y + 0.02, y1: y + t.pe - 0.02, recuo: 0.12, desenhar: fita(vidros, esquadria, n * 2, true, noAlto) });
    else for (let i = 0; i < n; i++) {
      const x = passo * (i + 0.5);
      if (t.fachada === 'grelha') vaos.push({ x0: x - passo / 2 + 0.22, x1: x + passo / 2 - 0.22, y0: y + 0.95, y1: y + t.pe - 0.3, recuo: 0.12, desenhar: janela(3, null) });
      else if (t.fachada === 'sacadas' && i % 2 === 0) vaos.push({ x0: x - 1.1, x1: x + 1.1, y0: y + 0.06, y1: y + 2.3, recuo: 0.14, desenhar: janela(2, null) });
      else {
        const w = Math.min(t.fachada === 'sacadas' ? 1.5 : 1.8, passo - 0.9);
        const banheiro = t.fachada !== 'janelas' ? false : (i * 7 + 3) % n === 1 && n > 2;
        vaos.push(banheiro
          ? { x0: x - 0.35, x1: x + 0.35, y0: y + 1.55, y1: y + 2.25, recuo: 0.12, desenhar: janela(1, GRANITO) }
          : { x0: x - w / 2, x1: x + w / 2, y0: y + 1, y1: y + 2.25, recuo: 0.13, desenhar: janela(2, GRANITO) });
      }
    }
  }
  return vaos;
}

/** O que sai da parede num lado de rua: costela, laje, sacada, pilastra e ar-condicionado. */
function relevoDaFachada(o: Obra, t: Torre, l: number, n: number, topo: number, h: number, deVidro: boolean, pilastras: number, noAlto: (andar: number) => boolean): void {
  const { m, r } = o;
  const passo = l / n;
  if (t.fachada === 'grelha') {
    // costelas de concreto saltadas: colunas de alto a baixo e lajes entre elas
    for (let i = 0; i <= n; i++) { const x = Math.min(Math.max(passo * i, 0.14), l - 0.14); m.caixa(x - 0.14, x + 0.14, t.y0, topo + h, 0, 0.42, CONCRETO, 'fedb', { topo: topo + h }); }
    for (let a = 0; a <= t.andares; a++) m.caixa(0, l, t.y0 + a * t.pe - 0.16, t.y0 + a * t.pe + 0.06, 0, 0.36, CONCRETO, 'fcb');
  } else if (t.fachada === 'faixas') {
    for (let a = 0; a <= t.andares; a++) m.caixa(0, l, t.y0 + a * t.pe - 0.06, t.y0 + a * t.pe + 0.04, 0, 0.05, t.parede, 'fcb');
  } else if (t.fachada === 'vidro') {
    for (const [a, b] of [[0, 0.6], [l - 0.6, l]] as const) m.caixa(a, b, t.y0, topo + h, 0, 0.35, t.detalhe, 'fedb', { topo: topo + h });
    m.caixa(0.6, l - 0.6, topo - 0.05, topo + h, 0, 0.35, t.detalhe, 'fb', { topo: topo + h });
  } else if (t.fachada === 'sacadas') {
    for (let i = 0; i < n; i += 2) for (let a = 0; a < t.andares; a++) {
      const [x, y] = [passo * (i + 0.5), t.y0 + a * t.pe];
      const [p, q] = [x - passo / 2 + 0.25, x + passo / 2 - 0.25];
      m.caixa(p, q, y - 0.12, y + 0.02, 0, 1.15, CONCRETO, 'fedcb', { topo: y });
      if (deVidro) {
        m.com({ classe: 'miudo' }, () => { m.caixa(p, q, y + 1.02, y + 1.07, 1.08, 1.13, ALUMINIO, 'fcb'); });
        vidro(m, p, q, y + 0.05, y + 1.02, 1.11, r, 0);
      } else if (noAlto(a) || m.simples) m.caixa(p, q, y, y + 0.98, 0, 1.15, t.detalhe, 'fed', { topo: y + 0.98 });
      else {
        m.caixa(p, q, y, y + 0.98, 1.05, 1.15, t.detalhe, 'ftedc', { topo: y + 0.98 });
        for (const s of [p, q - 0.1]) m.caixa(s, s + 0.1, y, y + 0.98, 0, 1.05, t.detalhe, 'edc', { topo: y + 0.98 });
      }
    }
  }
  if (t.fachada === 'janelas' && n > 2) {
    // colunas salientes de outra cor entre as janelas, de alto a baixo
    const quais = [[1, n - 1], Array.from({ length: n - 1 }, (_, i) => i + 1), [1], []][pilastras]!;
    for (const i of new Set(quais)) m.caixa(passo * i - 0.22, passo * i + 0.22, t.y0, topo + h, 0, 0.14, t.detalhe, 'fedb', { topo: topo + h });
  }
  if (t.ar !== false && !m.simples && (t.fachada === 'janelas' || t.fachada === 'faixas')) {
    // aparelho de ar um aqui outro ali, como em todo prédio velho
    for (let a = 0; a < t.andares; a++) if (chance(r, 0.45)) arCondicionado(m, passo * Math.floor(r() * n) + 0.08, t.y0 + a * t.pe + 0.28, t.fachada === 'faixas' ? 0.02 : 0, a > 0);
  }
}

const ANUNCIOS: readonly (readonly [readonly string[], Icone, string, string])[] = [
  [NOMES.mercado, 'carrinho', '#b8342a', '#f6e9c4'], [NOMES.moveis, 'sofa', '#27528c', '#f4efe0'], [NOMES.farmacia, 'cruz', '#e8e4d8', '#1d7a4f'], [NOMES.padaria, 'pao', '#e0a63a', '#5a2a18'], [NOMES.roupa, 'cabide', '#3c3a42', '#eadfcf'],
];

/** Propaganda pintada na empena, já gasta de sol, no alto da parede que passa do vizinho. */
function anuncio(o: Obra, l: number, y0: number, y1: number): void {
  const [nomes, icone, fundo, letra] = escolher(o.r, ANUNCIOS);
  const w = Math.min(l - 1.2, 13);
  const h = Math.min((y1 - y0) * 0.55, w * 0.27);
  const [x0, y] = [(l - w) / 2, y1 - 1 - h];
  o.m.placa(x0, x0 + w, y, y + h, 0.015, reboco(fundo, 0.5, 0.2), { topo: y1 });
  escrever(o, escolher(o.r, nomes), x0 + w * 0.05, x0 + w * 0.95, y + h * 0.12, y + h * 0.88, 0.03, letra, { icone });
}

/** A `janelaAlta` de quem se vê de baixo e de longe: vidro, montante riscado nele e a frente do peitoril. */
function janelaDoAlto(o: Obra, a: Acabamento, folhas: number, peitoril: Acabamento | null): NonNullable<Vao['desenhar']> {
  const cortina = chance(o.r, 0.3) ? 1 : entre(o.r, 0, 0.7);
  return (m, { x0, x1, y0, y1, recuo }) => {
    vidro(m, x0, x1, y0, y1, -recuo, o.r, cortina);
    m.com({ classe: 'miudo' }, () => { for (let i = 1; i < folhas; i++) m.placa(x0 + ((x1 - x0) * i) / folhas - 0.03, x0 + ((x1 - x0) * i) / folhas + 0.03, y0, y1, -recuo + 0.02, a); });
    if (peitoril) m.caixa(x0 - 0.04, x1 + 0.04, y0 - 0.05, y0, 0, 0.05, peitoril, 'fb');
  };
}

/** Vidro de fora a fora com montantes; `inteira` cobre a laje também. */
function fita(o: Obra, a: Acabamento, folhas: number, inteira = false, noAlto = false): NonNullable<Vao['desenhar']> {
  return (m, { x0, x1, y0, y1, recuo }) => {
    const l = (x1 - x0) / folhas;
    for (let i = 0; i < folhas; i++) vidro(m, x0 + l * i, x0 + l * (i + 1), y0, y1, -recuo, o.r, inteira ? 0.3 : o.r());
    m.com({ classe: 'miudo' }, () => {
      for (let i = 1; i < folhas; i++) m.caixa(x0 + l * i - 0.025, x0 + l * i + 0.025, y0, y1, -recuo, -recuo + 0.05, a, noAlto ? 'f' : 'fed');
      if (inteira) m.placa(x0, x1, y0, y0 + 0.5, -recuo + 0.01, acabamento('liso', '#2a3a44', { aspereza: 0.3 }));
      for (const y of [y0, y1 - 0.05]) m.placa(x0, x1, y, y + 0.05, -recuo + 0.04, a);
    });
  };
}

/** Lojas de térreo de prédio, nas cores das lojas de rua e com os nomes que se leem numa testeira estreita. */
const PALAVRA: Partial<Record<TipoComercio, Aviso>> = { papelaria: 'PAPELARIA', salao: 'CABELEIREIRO', celulares: 'CELULARES', otica: 'ÓTICA' };
const TODOS: Partial<Record<TipoComercio, EstiloLoja>> = { ...ESTILOS, ...DO_CADASTRO };
type Ramo = EstiloLoja & { nomes: readonly string[] };
const ramoDe = (k: TipoComercio): Ramo => ({
  ...TODOS[k]!,
  nomes: [...[...NOMES[k]].sort((a, b) => a.length - b.length).slice(0, 3), ...(PALAVRA[k] ? [PALAVRA[k]] : [])],
});
const RAMOS = (['roupa', 'papelaria', 'salao', 'lanchonete', 'farmacia', 'celulares', 'padaria', 'moveis', 'otica', 'loterica', 'petshop', 'bar', 'restaurante', 'clinica'] as const).map(ramoDe);

/** Cada loja de térreo tem a hora dela de apagar, conforme o que vende. */
const apagaDaLoja = (u: { ramo: Ramo; x0: number; piso: number }): number => apagaEm(u.ramo.interior as TipoComercio, sorteDoLugar(u.x0, u.piso, 9));
const COM_MESA = new Set<Interior>(['bar', 'lanchonete', 'restaurante', 'padaria']);

export interface PlanoPredio {
  fachadas: readonly Fachada[];
  /** Térreo com lojas, com hall de vidro inteiro ou com garagem. */
  terreo: 'lojas' | 'hall' | 'garagem';
  interiorHall?: Interior;
  icone?: Icone;
  /** Letreiro grande na fachada, além do nome na porta. */
  letreiro?: readonly (readonly [string, string])[];
  minimo: number;
  aviso?: Aviso;
  /** Em cima é moradia: andares de apartamento, e no centro o térreo é de lojas. */
  moradia?: boolean;
}

/** Prédio na calçada: térreo de lojas, hall ou garagem embaixo e andares iguais em cima. */
export function edificio(o: Obra, k: PlanoPredio): void {
  const { m, r, L } = o;
  // moradia no centro tem loja embaixo, e a garagem fica com uma porta só quando a frente dá
  const misto = k.moradia === true && (o.centro || o.terreo.length > 0);
  const terreo = misto || o.terreo.length ? 'lojas' : k.terreo;
  const sorteada = escolher(r, k.fachadas);
  const pintura = o.pintura;
  const fachada = pintura?.jeito ? NO_JEITO[pintura.jeito] : sorteada;
  const andares = Math.max(k.minimo, o.andares);
  const amostras = [0, 0.25, 0.5, 0.75, 1].map((t) => o.chao(L * t));
  const [baixo, alto] = [Math.min(...amostras), Math.max(...amostras)];
  const y1 = alto + entre(r, 3.6, 4);
  const [daParede, sujeira] = [escolher(r, PAREDES), 0.3 + o.c.idade * 0.4];
  const cor = reboco(pintura?.parede ?? daParede, sujeira);
  // sorteia sempre o mesmo tanto, para o resto do prédio não depender de ele ter cor conhecida
  const doJeito = { faixas: PASTILHAS, grelha: PASTILHAS, vidro: ['#5d666c', '#c9ccca', '#8c5a3a', '#2f4a5c'], sacadas: DETALHES, janelas: DETALHES } as const satisfies Record<Fachada, readonly string[]>;
  const daSorte = escolher<string>(r, doJeito[sorteada]);
  const tinta = pintura && (pintura.jeito || sorteada === 'sacadas' || sorteada === 'janelas') ? pintura.detalhe : daSorte;
  const detalhe: Acabamento = fachada === 'vidro' ? ACM(tinta) : !pintura?.jeito && (fachada === 'faixas' || fachada === 'grelha') ? acabamento('pastilha', tinta, { sujeira: 0.35 }) : reboco(tinta, 0.4);
  const base = Math.min(...o.contorno.map(([a, b]) => o.chao(a, b))) - 0.5;
  const pedra = escolher(r, [acabamento('liso', '#4a4845', { aspereza: 0.45, sujeira: 0.3 }), acabamento('liso', '#8a8178', { aspereza: 0.5, sujeira: 0.3 }), acabamento('tijolinho', '#ffffff', { sujeira: 0.3 }), acabamento('pastilha', escolher(r, PASTILHAS), { sujeira: 0.3 }), acabamento('pedra', '#b7b0a4', { sujeira: 0.35 })]);

  // porta do prédio na ponta alta da ladeira
  const sobe = o.chao(L) - o.chao(0);
  const hallL = Math.min(L * 0.45, terreo === 'hall' ? Math.min(L - 1, 7) : 2.9);
  const noFim = Math.abs(sobe) > 0.03 * L ? sobe > 0 : chance(r, 0.5);
  const h0 = terreo === 'hall' ? (Math.abs(sobe) > 0.03 * L ? (noFim ? L - hallL - 0.4 : 0.4) : (L - hallL) / 2) : noFim ? L - hallL : 0;
  const hall = [h0, h0 + hallL] as const;
  const pisoHall = Math.max(o.chao(hall[0]), o.chao(hall[1])) + 0.05;
  const vaos: Vao[] = [];
  const vidros = aParte(o);
  const porta = [(hall[0] + hall[1]) / 2 - 0.85, (hall[0] + hall[1]) / 2 + 0.85] as const;
  vaos.push({ x0: hall[0] + 0.35, x1: hall[1] - 0.35, y0: pisoHall, y1: pisoHall + 2.7, recuo: 0.5, desenhar: fachadaDeVidro(o, { interior: k.interiorHall ?? 'recepcao', sala: [hall[0] + 0.1, hall[1] - 0.1], piso: pisoHall, porta, esquadria: escolher(r, [PRETO, ALUMINIO]) }) });
  type Unidade = { fechada: boolean; porta: readonly [number, number]; x0: number; x1: number; piso: number; y1: number; ramo: Ramo; icone: Icone | undefined; vaga: boolean; marca: readonly [string, string, string]; texto: string };
  const lojas: Unidade[] = [];
  const garagens: (readonly [number, number])[] = [];
  const livres = ([[0, hall[0]], [hall[1], L]] as const).filter(([a, b]) => b - a > 2.4);
  const temGaragem = terreo === 'garagem' || (terreo === 'hall' && chance(r, 0.6)) || (misto && L > 9.5);
  // o cadastro diz que lojas há; onde ele se cala a loja é de um ramo qualquer ou está para alugar
  const sabidos = [...o.terreo];
  // cada loja de um ramo: anda de três em três na lista para não repetir no mesmo prédio
  let ramo0 = Math.floor(r() * RAMOS.length);
  for (const [a, b] of livres) {
    let [p, q] = [a, b];
    if (temGaragem && !garagens.length && b - a > (misto ? 6 : 3.4)) {
      const g = p + 0.35;
      garagens.push([g, g + 2.9]);
      const y = Math.max(o.chao(g), o.chao(g + 2.9));
      vaos.push({ x0: g, x1: g + 2.9, y0: y + 0.02, y1: y + 2.6, recuo: 0.3, desenhar: portaoDeGaragem(o) });
      p = g + 3.1;
    }
    if (terreo !== 'lojas') {
      // jardineira e janelas altas onde não há loja
      const n = Math.min(8, Math.floor((q - p) / 2.6));
      for (let i = 0; i < n; i++) {
        const x = p + ((q - p) * (i + 0.5)) / n;
        vaos.push({ x0: x - 0.8, x1: x + 0.8, y0: alto + 1.3, y1: alto + 2.5, recuo: 0.14, desenhar: (mm, v) => { janelaAlta(vidros, ALUMINIO, 2, GRANITO)(mm, v); grade(mm, v.x0, v.x1, v.y0, v.y1, -0.03, PRETO, 0.13); } });
      }
      continue;
    }
    const n = Math.max(1, Math.min(10, Math.round((q - p) / 4.6)));
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [p + ((q - p) * i) / n, p + ((q - p) * (i + 1)) / n];
      const [e, d] = [o.chao(x0 + 0.3), o.chao(x1 - 0.3)];
      const loja = sabidos.shift();
      const sabido = loja?.tipo;
      const ramo = sabido && TODOS[sabido] ? ramoDe(sabido) : RAMOS[(ramo0 = (ramo0 + 3) % RAMOS.length)]!;
      // prédio de verdade: loja que o cadastro não tem é porta fechada, sem nome nenhum
      const semNome = !loja && o.terreo.length > 0;
      const vaga = sabido === 'vago' || (sabido === undefined && chance(r, semNome ? 0.2 : 0.09));
      const u: Unidade = { vaga, fechada: vaga || semNome || (sabido === undefined && i > 0 && chance(r, 0.18)), porta: [x0, x1], x0, x1, piso: Math.max(e, d) + 0.05, y1: y1 - 1.02, ramo, icone: ramo.icone, marca: escolher(r, ramo.marcas), texto: escolher(r, ramo.nomes) };
      if (loja || semNome) u.texto = loja?.nome ?? '';
      if (loja) u.marca = marcaDe(loja.tipo, loja.nome, u.marca, o.sorteLado(60 + i)());
      if (loja && semDesenho(loja.tipo, loja.nome)) u.icone = undefined;
      u.y1 = Math.min(u.y1, u.piso + 3);
      const lp = Math.min(1.6, x1 - x0 - 1.2);
      const px = d - e > 0.08 ? x1 - 0.45 - lp : e - d > 0.08 ? x0 + 0.45 : x0 + (x1 - x0 - lp) * escolher(r, [0.2, 0.5, 0.8]);
      u.porta = [px, px + lp];
      vaos.push({ x0: x0 + 0.22, x1: x1 - 0.22, y0: u.piso, y1: u.y1, recuo: 0.2, desenhar: u.fechada ? portaDeAco(o) : fachadaDeVidro(o, { interior: ramo.interior, sala: [x0 + 0.1, x1 - 0.1], piso: u.piso, porta: [px, px + lp], mureta: chance(r, 0.4) ? 0.45 : 0, acabamentoMureta: pedra, esquadria: escolher(r, [ALUMINIO, PRETO, BRANCO]), apaga: apagaDaLoja(u) }) });
      subida(o, px, px + lp, u.piso);
      lojas.push(u);
    }
  }
  m.marcar('terreo');
  m.andar(pisoHall, y1 - pisoHall, o.contorno);
  m.com({ solo: baixo }, () => parede(m, 0, L, base, y1, vaos, terreo === 'lojas' ? cor : pedra, y1));
  const emCima = aParte(o);
  anotarCorpo(o, o.contorno, base, misto ? morada(emCima, y1, andares - 1, base, cor) : torre(emCima, { y0: y1, pe: 2.95, andares: andares - 1, fachada, parede: cor, detalhe, terreo: terreo === 'lojas' ? cor : pedra }), vaos);
  // na esquina as lojas viram para a outra rua; sem loja é o vidro da portaria que vira, ou os respiros da garagem
  const ponta = lojas.at(-1);
  o.contorno.forEach((a, i, c) => {
    if (i === 0 || o.olhares[i] !== 'rua') return;
    const u = i === 1 ? ponta : lojas[0];
    const semLoja: Vitrina = { interior: k.interiorHall ?? 'recepcao', marca: ['#2f3b44', '#f0ede2', '#f0ede2'], vidro: Math.min(2.7, y1 - 0.9 - pisoHall), letreiro: 0, texto: '', fechada: terreo === 'garagem' };
    const v: Vitrina = !u ? semLoja : { interior: u.ramo.interior, marca: u.marca, vidro: Math.min(2.7, y1 - 1.15 - u.piso), letreiro: 0.75, texto: u.vaga ? 'ALUGA-SE' : u.texto, marquise: true };
    m.entre(a, c[(i + 1) % c.length]!, (l) => { if (l > 3.4) o.x.aberto(u ? apagaDaLoja(u) : o.x.apaga, () => terreoNaEsquina(o, i, l, u?.piso ?? pisoHall, v, o.sorteLado(i + 40))); });
  });

  // marquise corrida ou só na entrada
  const corrida = terreo === 'lojas';
  if (corrida) marquise(o, 0, L, y1 - 0.12, Math.min(1.6, 1.1 + o.recuo), 0.2, CONCRETO);
  else marquise(o, hall[0] - 0.2, hall[1] + 0.2, pisoHall + 2.95, 1.5, 0.22, detalhe);
  if (!corrida) cinta(m, o.contorno, y1 - 0.1, y1 + 0.05, 0.05, CONCRETO, [0]);

  // nome do prédio em cima da porta, com o número
  if (corrida) escrever(o, o.nome, hall[0] + 0.15, hall[1] - 0.15, pisoHall + 2.75, pisoHall + 3.15, 0.02, legivel(cor, '#3a3c3e'), { relevo: 0.03 });
  else escrever(o, o.nome, Math.max(0.2, hall[0] - 1.2), Math.min(L - 0.2, hall[1] + 1.2), pisoHall + 3.2, Math.min(y1 - 0.14, pisoHall + 3.62), 0.02, legivel(pedra, '#efe9da', '#2f3336'), { relevo: 0.05 });
  subida(o, porta[0], porta[1], pisoHall);
  marcarPorta(o, (porta[0] + porta[1]) / 2);
  luminaria(o, (hall[0] + hall[1]) / 2, pisoHall + 2.69, -0.25, 0.25);

  for (const u of lojas) {
    const f = y1 - 0.98;
    if (u.vaga || u.texto) painel(o, u.x0 + 0.1, u.x1 - 0.1, f, f + 0.78, 0, 0.12, u.vaga ? ACM('#b9b6ac', 0.7) : ACM(u.marca[0]), 'fedcb', 2);
    const brilho = chance(r, 0.6) ? 0.8 : 0.1;
    if (u.vaga) escrever(o, 'ALUGA-SE', u.x0 + 0.5, u.x1 - 0.5, u.piso + 1.5, u.piso + 2, -0.13, '#b5342f');
    else o.x.aberto(apagaDaLoja(u), () => escrever(o, u.texto, u.x0 + 0.3, u.x1 - 0.3, f + 0.12, f + 0.66, 0.125, u.marca[1], { icone: u.icone, brilho }));
    const naRua = !u.fechada && o.livre >= 1.7 && o.recuo < 4.7;
    if (naRua && COM_MESA.has(u.ramo.interior) && chance(o.sorteRua, 0.75)) {
      // mesas encostadas na parede, uma de cada lado da porta se couber
      const tom = escolher(o.sorteRua, ['#d9b52c', '#c23a2c', '#e6e2d8', '#7a4a2a']);
      for (const mx of [u.x0 + 1, u.x1 - 1]) if (Math.abs(mx - (u.porta[0] + u.porta[1]) / 2) > 1.6) mesaDeBar(o, mx, 0.45, tom);
    } else if (naRua && u.ramo.icone && u.ramo.vento && chance(o.sorteRua, u.ramo.vento * 0.6)) largar(o, 'bandeirola', u.porta[0] - 0.5 > u.x0 + 0.3 ? u.porta[0] - 0.5 : u.porta[1] + 0.6, 0.55, { tom: u.marca[0] });
    if (!u.fechada && chance(r, 0.22) && !m.simples) escrever(o, escolher(r, ['PROMOÇÃO', 'LIQUIDA TUDO', 'ABERTO'] as const), u.x0 + 0.5, u.x1 - 0.5, u.piso + 1.7, u.piso + 1.95, -0.19, '#f4f1e8', { lado: 'esquerda' });
  }
  for (const [a, b] of garagens) {
    const y = Math.max(o.chao(a), o.chao(b));
    escrever(o, 'GARAGEM', a + 0.3, b - 0.3, y + 2.72, y + 3.0, 0.015, '#e8e2cf');
    // tartaruga amarela que apita e pisca quando sai carro
    m.com({ classe: 'miudo' }, () => m.caixa(b + 0.08, b + 0.24, y + 2.3, y + 2.55, 0, 0.12, ACM('#d8a91f'), 'fedcb'));
  }
  if (k.letreiro) {
    const [fundo, letra] = marcaDe(o.feito.tipo, o.sabido, [...escolher(r, k.letreiro), ''], o.sorteLado(97)());
    const topo = y1 + (andares - 1) * 2.95;
    const atras = fachada === 'vidro' ? detalhe : fachada === 'grelha' ? CONCRETO : cor;
    if (fachada === 'vidro' || fachada === 'grelha' || k.icone === 'cama') escrever(o, o.nome, 0.5, L - 0.5, topo + 0.1, topo + 0.85, fachada === 'grelha' ? 0.44 : fachada === 'vidro' ? 0.37 : 0.16, legivel(atras, letra, fundo), { relevo: 0.08, brilho: 1 });
    if (k.icone) bandeira(o, hall[0] > L / 2 ? 0.4 : L - 0.4, y1 + 0.5, 0, ACM(fundo), k.icone, letra, 1.2);
    if (k.aviso) escrever(o, k.aviso, hall[0], hall[1], pisoHall + 3.0, pisoHall + 3.14, 1.505, '#f0ede2');
  }
  if (o.recuo > 1) vagasNaFrente(o, 0, L, porta, acabamento('bloquete', '#ffffff', { sujeira: 0.3 }));
}

/** Com esta semente a primeira coluna do feitio 1 de `janelas` é a de banheiro. */
const DE_BANHO = 300.5 / 977;

/** Os andares de apartamento em cima das lojas, com os mesmos feitios das torres de bairro. */
function morada(o: Obra, y0: number, andares: number, base: number, parede0: Acabamento): number {
  const { m, r, contorno } = o;
  const daSorte = escolher(r, DETALHES);
  const detalhe = reboco(o.pintura?.detalhe ?? daSorte, 0.4);
  // de quadra quase inteira, o gradil de todas as sacadas seria ferro demais para desenhar
  const guardas: readonly Guarda[] = andares > 4 ? ['alvenaria', 'vidro', 'meia', 'alvenaria'] : [o.L > 24 ? 'meia' : 'ferro', 'alvenaria', 'vidro', 'meia'];
  const esquadria = escolher(r, [ALUMINIO, BRANCO, PRETO]);
  const olhares = o.olhares.map((q, i): Olhar => (i && q === 'rua' && altoDoLado(o, i) > y0 - PASSA_CARRO ? 'fundo' : q));
  const alto = apartamentos(m, {
    contorno, y0, base, andares, pe: 2.9, parede: parede0, detalhe, esquadria,
    feitio: escolher<Feitio>(r, ['sacadas', 'sacadas', 'corrida', 'lisa', 'lisa', 'faixas']), guarda: escolher(r, guardas),
    sai: entre(r, 0.9, 1.2), fechadas: entre(r, 0.05, 0.7), portico: chance(r, 0.4), faixa: escolher(r, ['meio', 'quinas', ''] as const), semente: Math.floor(r() * 1e9), olhares, cegas: 0.6, idade: o.c.idade, repintada: (i) => repintadaNoLado(o, i, y0 + 1),
    pintar: (a, b, de, ate, n, banho) => o.x.janelas(m, a, b, de, ate, 0.012, 1, n, banho ? 1 : 0, esquadria.tinta, banho ? DE_BANHO : 0.4 + a * 0.013),
    ...(o.pintura && noJeito(o.pintura)),
  });
  const [xs, zs] = [contorno.map((q) => q[0]), contorno.map((q) => q[1])];
  const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
  if (x1 - x0 > 5 && z1 - z0 > 6) coroa(m, (x0 + x1) / 2, (z0 + z1) / 2, alto - 0.9, andares > 5 && Math.min(x1 - x0, z1 - z0) > 9, parede0, o.pintura?.topo ? reboco(o.pintura.topo, 0.4) : parede0, aParte(o).r);
  return alto;
}

function portaoDeGaragem(o: Obra): NonNullable<Vao['desenhar']> {
  const tom = escolher(o.r, ['#d9d7cf', '#3a3f43', '#8d9294', '#6b4a34']);
  return (m, { x0, x1, y0, y1, recuo }) => {
    const z = -recuo + 0.04;
    const a = acabamento('liso', tom, { aspereza: 0.6, sujeira: 0.35 });
    m.placa(x0, x1, y0, y1, z, { ...a, camada: 'enrolar' }, { aperto: 0.8, topo: y1 });
    m.com({ classe: 'miudo' }, () => {
      for (const x of [x0, (x0 + x1) / 2 - 0.03, x1 - 0.06]) m.caixa(x, x + 0.06, y0, y1, z, z + 0.04, a, 'fed');
      for (const y of [y0, y1 - 0.08]) m.caixa(x0, x1, y, y + 0.08, z, z + 0.04, a, 'fcb');
    });
  };
}

export const PREDIOS = {
  galeria: { fachadas: ['janelas', 'faixas', 'grelha', 'sacadas'], terreo: 'lojas', minimo: 2 },
  escritorios: { fachadas: ['vidro', 'grelha', 'faixas', 'vidro'], terreo: 'hall', minimo: 3, letreiro: [['#2f3b44', '#f0ede2']] },
  apartamentos: { fachadas: ['sacadas', 'sacadas', 'janelas', 'sacadas'], terreo: 'garagem', minimo: 3, moradia: true },
  hotel: { fachadas: ['janelas', 'grelha', 'sacadas'], terreo: 'hall', minimo: 3, icone: 'cama', aviso: 'RECEPÇÃO', letreiro: [['#5b2a3a', '#f6dca0'], ['#1f3f5c', '#ffffff'], ['#2e4a38', '#f0e2be']] },
} satisfies Record<string, PlanoPredio>;
