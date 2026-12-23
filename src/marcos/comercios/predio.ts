import { type Acabamento, acabamento } from '../../cenario/camadas';
import { grade, vidro } from '../../cenario/construcao/aberturas';
import { cinta } from '../../cenario/construcao/corpo';
import { antena, arCondicionado, caixaDagua } from '../../cenario/construcao/miudezas';
import { CONCRETO, FIBROCIMENTO, GRANITO, chance, entre, escolher } from '../../cenario/construcao/paleta';
import { type Vao, parede, retangulo, volume } from '../../cenario/construcao/paredes';
import { cobertura, platibanda } from '../../cenario/construcao/telhados';
import type { Interior } from '../interiores';
import { type Aviso, type Icone, NOMES } from '../nomes';
import { marcarPorta, reboco } from '../obra';
import {
  ACM, ALUMINIO, BRANCO, type Obra, PRETO, bandeira, escrever, fachadaDeVidro, janelaAlta, luminaria, legivel, marquise, painel, portaDeAco, subida, vagasNaFrente, vidroRaso,
} from '../pecas';

/** Feitios de fachada acima do térreo. */
export type Fachada = 'faixas' | 'grelha' | 'sacadas' | 'vidro' | 'janelas';

const PASTILHAS = ['#7d8f96', '#b9a37e', '#8c5a48', '#c9c6ba', '#5f7a74', '#a9b2b0', '#b08a5e'] as const;
const PAREDES = ['#d5cfbf', '#c6c7c2', '#cdbfa2', '#dbd9d0', '#b8bdbb', '#c2ae95', '#9fb0b8', '#a9b8a4', '#c08a68', '#8f9a9c', '#e6e1d3', '#a8765e'] as const;

interface Torre {
  /** Laje em cima do térreo. */
  y0: number;
  pe: number;
  andares: number;
  fachada: Fachada;
  parede: Acabamento;
  detalhe: Acabamento;
  ar?: boolean;
}

/** Andares repetidos sobre o térreo: frente caprichada, lados com janela simples, platibanda e casa de máquinas. */
export function torre(o: Obra, t: Torre): number {
  const { m, r, contorno, L } = o;
  const topo = t.y0 + t.andares * t.pe;
  const esquadria = escolher(r, [ALUMINIO, PRETO, BRANCO, acabamento('liso', '#5a4634', { aspereza: 0.5, metal: true })]);
  // prédio grande tem vão maior, para o número de janelas não passar do que se vê
  const n = Math.max(1, Math.min(Math.round(L / (t.fachada === 'sacadas' ? 4 : 3.3)), Math.ceil(50 / t.andares)));
  const passo = L / n;
  const vaos: Vao[] = [];
  const h = entre(r, 0.8, 1.2);
  for (let a = 0; a < t.andares; a++) {
    const y = t.y0 + a * t.pe;
    if (t.fachada === 'faixas') vaos.push({ x0: 0.35, x1: L - 0.35, y0: y + 1.0, y1: y + 2.45, recuo: 0.14, desenhar: fita(o, esquadria, n * 2) });
    else if (t.fachada === 'vidro') vaos.push({ x0: 0.6, x1: L - 0.6, y0: y + 0.02, y1: y + t.pe - 0.02, recuo: 0.12, desenhar: fita(o, esquadria, n * 2, true) });
    else for (let i = 0; i < n; i++) {
      const x = passo * (i + 0.5);
      if (t.fachada === 'grelha') vaos.push({ x0: x - passo / 2 + 0.22, x1: x + passo / 2 - 0.22, y0: y + 0.95, y1: y + t.pe - 0.3, recuo: 0.12, desenhar: janelaAlta(o, esquadria, 3, null) });
      else if (t.fachada === 'sacadas' && i % 2 === 0) vaos.push({ x0: x - 1.1, x1: x + 1.1, y0: y + 0.06, y1: y + 2.3, recuo: 0.14, desenhar: janelaAlta(o, esquadria, 2, null) });
      else {
        const w = Math.min(t.fachada === 'sacadas' ? 1.5 : 1.8, passo - 0.9);
        const banheiro = t.fachada !== 'janelas' ? false : (i * 7 + 3) % n === 1 && n > 2;
        vaos.push(banheiro
          ? { x0: x - 0.35, x1: x + 0.35, y0: y + 1.55, y1: y + 2.25, recuo: 0.12, desenhar: janelaAlta(o, esquadria, 1, GRANITO) }
          : { x0: x - w / 2, x1: x + w / 2, y0: y + 1, y1: y + 2.25, recuo: 0.13, desenhar: janelaAlta(o, esquadria, 2, GRANITO) });
      }
    }
  }
  const base = Math.min(...contorno.map(([a, b]) => o.chao(a, b))) - 0.5;
  const cabem = contorno.map((a, i) => { const b = contorno[(i + 1) % contorno.length]!; const l = Math.hypot(b[0] - a[0], b[1] - a[1]); return i === 0 || l < 3 ? 0 : Math.min(6, Math.max(1, Math.floor(l / 3.6))); });
  const aperto = Math.min(1, 96 / (t.andares * cabem.reduce((s, k) => s + k, 0) || 1));
  const frente = t.fachada === 'faixas' || t.fachada === 'grelha' ? t.detalhe : t.parede;
  contorno.forEach((a, i) => {
    m.entre(a, contorno[(i + 1) % contorno.length]!, (l) => {
      if (i === 0) return parede(m, 0, l, t.y0, topo + h, vaos, frente, topo + h);
      m.placa(0, l, base, topo + h, 0, t.parede, { topo: topo + h });
      const k = Math.round(cabem[i]! * aperto);
      if (!k || m.simples) return;
      for (let q = 0; q < t.andares; q++) {
        const y = t.y0 + q * t.pe;
        for (let j = 0; j < k; j++) {
          const x = (l * (j + 0.5)) / k;
          const pequena = j % 3 === 1;
          vidroRaso(m, x - (pequena ? 0.35 : 0.75), x + (pequena ? 0.35 : 0.75), y + (pequena ? 1.6 : 1.05), y + 2.25, esquadria);
        }
      }
    });
  });

  if (t.fachada === 'grelha') {
    // costelas de concreto saltadas: colunas de alto a baixo e lajes entre elas
    for (let i = 0; i <= n; i++) { const x = Math.min(Math.max(passo * i, 0.14), L - 0.14); m.caixa(x - 0.14, x + 0.14, t.y0, topo + h, 0, 0.42, CONCRETO, 'fedb', { topo: topo + h }); }
    for (let a = 0; a <= t.andares; a++) m.caixa(0, L, t.y0 + a * t.pe - 0.16, t.y0 + a * t.pe + 0.06, 0, 0.36, CONCRETO, 'fcb');
  } else if (t.fachada === 'faixas') {
    for (let a = 0; a <= t.andares; a++) m.caixa(0, L, t.y0 + a * t.pe - 0.06, t.y0 + a * t.pe + 0.04, 0, 0.05, t.parede, 'fcb');
  } else if (t.fachada === 'vidro') {
    for (const [a, b] of [[0, 0.6], [L - 0.6, L]] as const) m.caixa(a, b, t.y0, topo + h, 0, 0.35, t.detalhe, 'fedb', { topo: topo + h });
    m.caixa(0.6, L - 0.6, topo - 0.05, topo + h, 0, 0.35, t.detalhe, 'fb', { topo: topo + h });
  } else if (t.fachada === 'sacadas') {
    const deVidro = chance(r, 0.4);
    for (let i = 0; i < n; i += 2) for (let a = 0; a < t.andares; a++) {
      const [x, y] = [passo * (i + 0.5), t.y0 + a * t.pe];
      const [p, q] = [x - passo / 2 + 0.25, x + passo / 2 - 0.25];
      m.caixa(p, q, y - 0.12, y + 0.02, 0, 1.15, CONCRETO, 'fedcb', { topo: y });
      if (deVidro) {
        m.com({ classe: 'miudo' }, () => { m.caixa(p, q, y + 1.02, y + 1.07, 1.08, 1.13, ALUMINIO, 'fcb'); });
        vidro(m, p, q, y + 0.05, y + 1.02, 1.11, r, 0);
      } else {
        m.caixa(p, q, y, y + 0.98, 1.05, 1.15, t.detalhe, 'ftedc', { topo: y + 0.98 });
        for (const s of [p, q - 0.1]) m.caixa(s, s + 0.1, y, y + 0.98, 0, 1.05, t.detalhe, 'edc', { topo: y + 0.98 });
      }
    }
  }
  if (t.fachada === 'janelas' && n > 2) {
    // colunas salientes de outra cor entre as janelas, de alto a baixo
    const quais = escolher(r, [[1, n - 1], Array.from({ length: n - 1 }, (_, i) => i + 1), [1], []]);
    for (const i of new Set(quais)) m.caixa(passo * i - 0.22, passo * i + 0.22, t.y0, topo + h, 0, 0.14, t.detalhe, 'fedb', { topo: topo + h });
  }
  if (t.ar !== false && !m.simples && (t.fachada === 'janelas' || t.fachada === 'faixas')) {
    // aparelho de ar um aqui outro ali, como em todo prédio velho
    for (let a = 0; a < t.andares; a++) if (chance(r, 0.45)) arCondicionado(m, passo * Math.floor(r() * n) + 0.08, t.y0 + a * t.pe + 0.28, t.fachada === 'faixas' ? 0.02 : 0);
  }

  platibanda(m, contorno, topo, h, t.parede, CONCRETO);
  cobertura(m, contorno, topo + 0.08, t.andares > 4 ? CONCRETO : FIBROCIMENTO, 0.02);
  const cx = contorno.reduce((s, q) => s + q[0], 0) / contorno.length;
  const cz = contorno.reduce((s, q) => s + q[1], 0) / contorno.length;
  if (t.andares >= 4) {
    const casa = retangulo(cx - 1.9, cx + 1.9, cz - 2.2, cz + 2.2);
    volume(m, casa, topo, topo + 3.4, t.parede, () => [], topo + 3.4);
    platibanda(m, casa, topo + 3.4, 0.25, t.parede, CONCRETO);
    cobertura(m, casa, topo + 3.42, CONCRETO, 0);
    if (!m.simples) antena(m, cx + 1.2, topo + 3.6, cz, r);
  } else if (!m.simples) caixaDagua(m, cx, topo + 0.2, cz, r);
  return topo + h;
}

/** Vidro de fora a fora com montantes; `inteira` cobre a laje também. */
function fita(o: Obra, a: Acabamento, folhas: number, inteira = false): NonNullable<Vao['desenhar']> {
  return (m, { x0, x1, y0, y1, recuo }) => {
    const l = (x1 - x0) / folhas;
    for (let i = 0; i < folhas; i++) vidro(m, x0 + l * i, x0 + l * (i + 1), y0, y1, -recuo, o.r, inteira ? 0.3 : o.r());
    m.com({ classe: 'miudo' }, () => {
      for (let i = 1; i < folhas; i++) m.caixa(x0 + l * i - 0.025, x0 + l * i + 0.025, y0, y1, -recuo, -recuo + 0.05, a, 'fed');
      if (inteira) m.placa(x0, x1, y0, y0 + 0.5, -recuo + 0.01, acabamento('liso', '#2a3a44', { aspereza: 0.3 }));
      for (const y of [y0, y1 - 0.05]) m.placa(x0, x1, y, y + 0.05, -recuo + 0.04, a);
    });
  };
}

const RAMOS: readonly (readonly [Interior, Icone, readonly Aviso[] | readonly string[], readonly (readonly [string, string])[]])[] = [
  ['roupa', 'cabide', NOMES.roupa, [['#262426', '#f1e6d6'], ['#8a2f4a', '#fbeef0'], ['#efe9df', '#7a2f2a']]],
  ['papelaria', 'livro', ['PAPELARIA'], [['#24477a', '#ffe27a'], ['#d8402a', '#ffffff']]],
  ['salao', 'coracao', ['CABELEIREIRO'], [['#5b4a63', '#f6e6ee'], ['#e7d8d4', '#7a3a4a']]],
  ['lanchonete', 'lanche', NOMES.lanchonete, [['#d8341f', '#ffe08a'], ['#f0b52c', '#8a1f14']]],
  ['farmacia', 'cruz', NOMES.farmacia, [['#1d7a4f', '#ffffff'], ['#c42d2a', '#ffffff']]],
  ['conveniencia', 'seta', ['CELULARES', 'ÓTICA'], [['#1f2f3f', '#8fd0e8'], ['#e9ebec', '#1f5fa0']]],
  ['padaria', 'xicara', NOMES.padaria, [['#4b2b1a', '#f2d9a4'], ['#e3a62f', '#4a2412']]],
  ['moveis', 'sofa', NOMES.moveis, [['#b3261f', '#ffffff'], ['#5a3a24', '#f3e4c8']]],
];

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
}

/** Prédio na calçada: térreo de lojas, hall ou garagem embaixo e andares iguais em cima. */
export function edificio(o: Obra, k: PlanoPredio): void {
  const { m, r, L } = o;
  const fachada = escolher(r, k.fachadas);
  const andares = Math.max(k.minimo, o.andares);
  const amostras = [0, 0.25, 0.5, 0.75, 1].map((t) => o.chao(L * t));
  const [baixo, alto] = [Math.min(...amostras), Math.max(...amostras)];
  const y1 = alto + entre(r, 3.6, 4);
  const cor = reboco(escolher(r, PAREDES), 0.3 + o.c.idade * 0.4);
  const detalhe: Acabamento = fachada === 'faixas' || fachada === 'grelha' ? acabamento('pastilha', escolher(r, PASTILHAS), { sujeira: 0.35 }) : fachada === 'vidro' ? ACM(escolher(r, ['#5d666c', '#c9ccca', '#8c5a3a', '#2f4a5c'])) : reboco(escolher(r, ['#a86f4f', '#8d9488', '#7f8b93', '#b98a5e', '#6f7f8a']), 0.45);
  const base = Math.min(...o.contorno.map(([a, b]) => o.chao(a, b))) - 0.5;
  const pedra = escolher(r, [acabamento('liso', '#4a4845', { aspereza: 0.45, sujeira: 0.3 }), acabamento('liso', '#8a8178', { aspereza: 0.5, sujeira: 0.3 }), acabamento('tijolinho', '#ffffff', { sujeira: 0.3 }), acabamento('pastilha', escolher(r, PASTILHAS), { sujeira: 0.3 }), acabamento('pedra', '#b7b0a4', { sujeira: 0.35 })]);

  // porta do prédio na ponta alta da ladeira
  const sobe = o.chao(L) - o.chao(0);
  const hallL = Math.min(L * 0.45, k.terreo === 'hall' ? Math.min(L - 1, 7) : 2.9);
  const noFim = Math.abs(sobe) > 0.03 * L ? sobe > 0 : chance(r, 0.5);
  const h0 = k.terreo === 'hall' ? (Math.abs(sobe) > 0.03 * L ? (noFim ? L - hallL - 0.4 : 0.4) : (L - hallL) / 2) : noFim ? L - hallL : 0;
  const hall = [h0, h0 + hallL] as const;
  const pisoHall = Math.max(o.chao(hall[0]), o.chao(hall[1])) + 0.05;
  const vaos: Vao[] = [];
  const porta = [(hall[0] + hall[1]) / 2 - 0.85, (hall[0] + hall[1]) / 2 + 0.85] as const;
  vaos.push({ x0: hall[0] + 0.35, x1: hall[1] - 0.35, y0: pisoHall, y1: pisoHall + 2.7, recuo: 0.5, desenhar: fachadaDeVidro(o, { interior: k.interiorHall ?? 'recepcao', sala: [hall[0] + 0.1, hall[1] - 0.1], piso: pisoHall, porta, esquadria: escolher(r, [PRETO, ALUMINIO]) }) });
  type Unidade = { x0: number; x1: number; piso: number; y1: number; ramo: (typeof RAMOS)[number]; marca: readonly [string, string]; texto: string };
  const lojas: Unidade[] = [];
  const garagens: (readonly [number, number])[] = [];
  const livres = ([[0, hall[0]], [hall[1], L]] as const).filter(([a, b]) => b - a > 2.4);
  const temGaragem = k.terreo === 'garagem' || (k.terreo === 'hall' && chance(r, 0.6));
  // cada loja de um ramo: anda de três em três na lista para não repetir no mesmo prédio
  let ramo0 = Math.floor(r() * RAMOS.length);
  for (const [a, b] of livres) {
    let [p, q] = [a, b];
    if (temGaragem && !garagens.length && b - a > 3.4) {
      const g = p + 0.35;
      garagens.push([g, g + 2.9]);
      const y = Math.max(o.chao(g), o.chao(g + 2.9));
      vaos.push({ x0: g, x1: g + 2.9, y0: y + 0.02, y1: y + 2.6, recuo: 0.3, desenhar: portaoDeGaragem(o) });
      p = g + 3.1;
    }
    if (k.terreo !== 'lojas') {
      // jardineira e janelas altas onde não há loja
      const n = Math.min(8, Math.floor((q - p) / 2.6));
      for (let i = 0; i < n; i++) {
        const x = p + ((q - p) * (i + 0.5)) / n;
        vaos.push({ x0: x - 0.8, x1: x + 0.8, y0: alto + 1.3, y1: alto + 2.5, recuo: 0.14, desenhar: (mm, v) => { janelaAlta(o, ALUMINIO, 2, GRANITO)(mm, v); grade(mm, v.x0, v.x1, v.y0, v.y1, -0.03, PRETO, 0.13); } });
      }
      continue;
    }
    const n = Math.max(1, Math.min(10, Math.round((q - p) / 4.6)));
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [p + ((q - p) * i) / n, p + ((q - p) * (i + 1)) / n];
      const [e, d] = [o.chao(x0 + 0.3), o.chao(x1 - 0.3)];
      const ramo = RAMOS[(ramo0 = (ramo0 + 3) % RAMOS.length)]!;
      const u: Unidade = { x0, x1, piso: Math.max(e, d) + 0.05, y1: y1 - 1.02, ramo, marca: escolher(r, ramo[3]), texto: escolher(r, ramo[2] as readonly string[]) };
      u.y1 = Math.min(u.y1, u.piso + 3);
      const lp = Math.min(1.6, x1 - x0 - 1.2);
      const px = d - e > 0.08 ? x1 - 0.45 - lp : e - d > 0.08 ? x0 + 0.45 : x0 + (x1 - x0 - lp) * escolher(r, [0.2, 0.5, 0.8]);
      const fechada = i > 0 && chance(r, 0.18);
      vaos.push({ x0: x0 + 0.22, x1: x1 - 0.22, y0: u.piso, y1: u.y1, recuo: 0.2, desenhar: fechada ? portaDeAco(o) : fachadaDeVidro(o, { interior: ramo[0], sala: [x0 + 0.1, x1 - 0.1], piso: u.piso, porta: [px, px + lp], mureta: chance(r, 0.4) ? 0.45 : 0, acabamentoMureta: pedra, esquadria: escolher(r, [ALUMINIO, PRETO, BRANCO]) }) });
      subida(o, px, px + lp, u.piso);
      lojas.push(u);
    }
  }
  m.marcar('terreo');
  m.com({ solo: baixo }, () => parede(m, 0, L, base, y1, vaos, k.terreo === 'lojas' ? cor : pedra, y1));
  torre(o, { y0: y1, pe: 2.95, andares: andares - 1, fachada, parede: cor, detalhe });

  // marquise corrida ou só na entrada
  const corrida = k.terreo === 'lojas';
  if (corrida) marquise(o, 0, L, y1 - 0.12, Math.min(1.6, 1.1 + o.recuo), 0.2, CONCRETO);
  else marquise(o, hall[0] - 0.2, hall[1] + 0.2, pisoHall + 2.95, 1.5, 0.22, detalhe);
  if (!corrida) cinta(m, o.contorno, y1 - 0.1, y1 + 0.05, 0.05, CONCRETO, [0]);

  // nome do prédio em cima da porta, com o número
  escrever(o, o.nome, hall[0] + 0.15, hall[1] - 0.15, pisoHall + 2.75, pisoHall + (corrida ? 3.15 : 2.95), 0.02, corrida ? legivel(cor, '#3a3c3e') : legivel(pedra, '#e9e4d8'), { relevo: 0.03 });
  subida(o, porta[0], porta[1], pisoHall);
  marcarPorta(o, (porta[0] + porta[1]) / 2);
  luminaria(o, (hall[0] + hall[1]) / 2, pisoHall + 2.69, -0.25, 0.25);

  for (const u of lojas) {
    const f = y1 - 0.98;
    painel(o, u.x0 + 0.1, u.x1 - 0.1, f, f + 0.78, 0, 0.12, ACM(u.marca[0]), 'fedcb', 2);
    escrever(o, u.texto, u.x0 + 0.3, u.x1 - 0.3, f + 0.12, f + 0.66, 0.125, u.marca[1], { icone: u.ramo[1], brilho: chance(r, 0.6) ? 0.8 : 0.1 });
    if (chance(r, 0.22) && !m.simples) escrever(o, escolher(r, ['PROMOÇÃO', 'LIQUIDA TUDO', 'ABERTO'] as const), u.x0 + 0.5, u.x1 - 0.5, u.piso + 1.7, u.piso + 1.95, -0.19, '#f4f1e8', { lado: 'esquerda' });
  }
  for (const [a, b] of garagens) {
    const y = Math.max(o.chao(a), o.chao(b));
    escrever(o, 'GARAGEM', a + 0.3, b - 0.3, y + 2.72, y + 3.0, 0.015, '#e8e2cf');
    // tartaruga amarela que apita e pisca quando sai carro
    m.com({ classe: 'miudo' }, () => m.caixa(b + 0.08, b + 0.24, y + 2.3, y + 2.55, 0, 0.12, ACM('#d8a91f'), 'fedcb'));
  }
  if (k.letreiro) {
    const [fundo, letra] = escolher(r, k.letreiro);
    const topo = y1 + (andares - 1) * 2.95;
    const atras = fachada === 'vidro' ? detalhe : fachada === 'grelha' ? CONCRETO : cor;
    if (fachada === 'vidro' || fachada === 'grelha' || k.icone === 'cama') escrever(o, o.nome, 0.5, L - 0.5, topo + 0.1, topo + 0.85, fachada === 'grelha' ? 0.44 : fachada === 'vidro' ? 0.37 : 0.16, legivel(atras, letra, fundo), { relevo: 0.08, brilho: 1 });
    if (k.icone) bandeira(o, hall[0] > L / 2 ? 0.4 : L - 0.4, y1 + 0.5, 0, ACM(fundo), k.icone, letra, 1.2);
    if (k.aviso) escrever(o, k.aviso, hall[0], hall[1], pisoHall + 3.0, pisoHall + 3.14, 1.505, '#f0ede2');
  }
  if (o.recuo > 1) vagasNaFrente(o, 0, L, porta, acabamento('bloquete', '#ffffff', { sujeira: 0.3 }));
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
  apartamentos: { fachadas: ['sacadas', 'sacadas', 'janelas', 'sacadas'], terreo: 'garagem', minimo: 3 },
  hotel: { fachadas: ['janelas', 'grelha', 'sacadas'], terreo: 'hall', minimo: 3, icone: 'cama', aviso: 'RECEPÇÃO', letreiro: [['#5b2a3a', '#f6dca0'], ['#1f3f5c', '#ffffff'], ['#2e4a38', '#f0e2be']] },
} satisfies Record<string, PlanoPredio>;
