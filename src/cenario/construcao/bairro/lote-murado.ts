import { type Acabamento, acabamento } from '../../camadas';
import type { Malha } from '../../malha';
import { capim, moita } from '../../plantas/jardim';
import { sorteio } from '../../ruido';
import { type TipoPortao, sortearTipoPortao } from '../aberturas';
import { type TipoFrente, degrausDoMuro, fechar } from '../frentes';
import { CONCRETO, type Paleta, type Sorte, TIJOLO, chance, entre, escolher, sortearIdade, sortearPaleta } from '../paleta';
import type { Ponto } from '../paredes';
import { type Caixote, type Fechamento, type Linha, type Morada, corposDoFecho, linhaDe } from './morada';
import { tapume } from './pecas';

/*
 * O terreno vazio do centro. Ninguém fez aquele muro de uma vez: um pedaço caiu e foi refeito em tijolo, outro virou tapume,
 * o portão entrou depois, e cada um tem a sua altura, a sua cor e o que escreveram nele.
 */

export interface LoteVazio {
  contorno: readonly Ponto[];
  frente: number;
  semente: number;
  chao(x: number, z: number): number;
  /** Onde a guia é rebaixada por perto. */
  entradas: readonly (readonly [number, number])[];
}

interface Trecho {
  linha: Linha;
  f: Exclude<Fechamento, 'aberta'>;
  h: number;
  carro?: readonly [number, number];
  gente?: readonly [number, number];
  portao: TipoPortao;
  padrao: 'esquerda' | 'direita' | null;
  semente: number;
}

const ALTURAS: Record<string, readonly [number, number]> = { muroAlto: [1.9, 2.6], tijolo: [1.8, 2.35], gradeBaixa: [0.45, 0.8], tapume: [2.1, 2.1] };
const CARRO = 3;
const GENTE = 0.95;
/** Do muro de lado, da linha do lote para dentro. */
const DIVISA = 0.14;

export function planejarLoteMurado(l: LoteVazio): Pick<Morada, 'solidos' | 'pisos' | 'carros' | 'porta' | 'desenhar'> | null {
  const volta = [...l.contorno.slice(l.frente), ...l.contorno.slice(0, l.frente)];
  const toda = linhaDe(volta[0]!, volta[1]!);
  if (toda.l < 2) return null;
  const r = sorteio(l.semente * 3571 + 29);
  const n = Math.max(1, Math.round(toda.l / entre(r, 4.6, 6.4)));
  const cortes = Array.from({ length: n + 1 }, (_, i) => (i === 0 || i === n ? (toda.l * i) / n : (toda.l * (i + entre(r, -0.14, 0.14))) / n));
  const larguras = cortes.slice(1).map((x, i) => x - cortes[i]!);

  // o portão fica na guia rebaixada; sem ela, quase sempre alguém abriu um em algum lugar
  const guia = l.entradas.map(([x, z]) => {
    const [dx, dz] = [(toda.fim[0] - toda.comeco[0]) / toda.l, (toda.fim[1] - toda.comeco[1]) / toda.l];
    const [px, pz] = [x - toda.comeco[0], z - toda.comeco[1]];
    return { s: px * dx + pz * dz, d: Math.abs(pz * dx - px * dz) };
  }).find((q) => q.s > 1.8 && q.s < toda.l - 1.8 && q.d < 5)?.s;
  const cabem = larguras.flatMap((w, i) => (w > CARRO + 0.7 ? [i] : []));
  const deCarro = guia !== undefined ? cabem.find((i) => guia >= cortes[i]! && guia <= cortes[i + 1]!) : cabem.length && chance(r, 0.8) ? escolher(r, cabem) : undefined;
  const deGente = chance(r, 0.4) ? larguras.findIndex((w, i) => i !== deCarro && w > 2) : -1;
  const trechos = larguras.map((w, i): Trecho => {
    const comPorta = i === deCarro || i === deGente;
    const f = escolher(r, comPorta ? (['muroAlto', 'muroAlto', 'tijolo', 'gradeBaixa'] as const) : (['muroAlto', 'muroAlto', 'muroAlto', 'tijolo', 'tijolo', 'tapume', 'gradeBaixa'] as const));
    const meio = Math.min(w - CARRO / 2 - 0.3, Math.max(CARRO / 2 + 0.3, guia !== undefined ? guia - cortes[i]! : w * entre(r, 0.3, 0.7)));
    const g = w * entre(r, 0.3, 0.6);
    return {
      linha: linhaDe(toda.em(cortes[i]!, 0), toda.em(cortes[i + 1]!, 0)), f, h: entre(r, ...ALTURAS[f]!), portao: sortearTipoPortao(r), semente: Math.floor(r() * 1e9),
      padrao: i === (deCarro ?? 0) ? (chance(r, 0.5) ? 'esquerda' : 'direita') : null,
      ...(i === deCarro && { carro: [meio - CARRO / 2, meio + CARRO / 2] as const }), ...(i === deGente && { gente: [g - GENTE / 2, g + GENTE / 2] as const }),
    };
  });

  const solidos: Caixote[] = trechos.flatMap((t) => corposDoFecho(t.f, t.h, t.padrao, { linha: t.linha, carro: t.carro, gente: t.gente, chao: l.chao })
    .map((c) => ({ contorno: [t.linha.em(c.x0, c.z0), t.linha.em(c.x1, c.z0), t.linha.em(c.x1, c.z1), t.linha.em(c.x0, c.z1)], base: c.y0, topo: c.y1 })));
  const alto = entre(r, 1.7, 2.2);
  const divisas = volta.slice(1).flatMap((a, i) => {
    const linha = linhaDe(a, volta[(i + 2) % volta.length]!);
    if (linha.l < 0.5) return [];
    const k = Math.max(1, Math.round(linha.l / 3.5));
    return Array.from({ length: k }, (_, j) => {
      const [x0, x1] = [(linha.l * j) / k, (linha.l * (j + 1)) / k];
      const ys = [x0, x1].map((x) => l.chao(...linha.em(x, -0.3)));
      return { linha, x0, x1, base: Math.min(...ys) - 0.5, solo: Math.min(...ys), topo: Math.max(...ys) + alto };
    });
  });
  for (const d of divisas) solidos.push({ contorno: [d.linha.em(d.x0, -DIVISA), d.linha.em(d.x1, -DIVISA), d.linha.em(d.x1, 0), d.linha.em(d.x0, 0)], base: d.base, topo: d.topo });
  const crua = chance(r, 0.45) ? TIJOLO : acabamento('reboco', '#b3ada0', { sujeira: 0.85, baixo: 'mofo', falha: 0.4 });

  return {
    solidos, pisos: [], carros: [], porta: toda.em(toda.l / 2, 1),
    desenhar: (m) => {
      m.marcar('muro');
      for (const d of divisas) m.com({ solo: d.solo }, () => m.entre(d.linha.comeco, d.linha.fim, () => m.caixa(d.x0, d.x1, d.base, d.topo, -DIVISA, 0, crua, 'ftedc', { topo: d.topo })));
      for (const t of trechos) desenharTrecho(m, t, l.chao);
    },
  };
}

function desenharTrecho(m: Malha, t: Trecho, chao: LoteVazio['chao']): void {
  const r = sorteio(t.semente);
  const p = envelhecida(sortearPaleta(r, sortearIdade(r)), r);
  const alt = (x: number): number => chao(...t.linha.em(x, -0.2));
  m.com({ semente: r() }, () => m.entre(t.linha.comeco, t.linha.fim, (w) => {
    if (t.f === 'tapume') return tapume(m, w, alt, undefined, r);
    if (m.simples) {
      const topo = Math.max(alt(0), alt(w)) + (t.f === 'gradeBaixa' ? t.h + 0.7 : t.h);
      return m.caixa(0, w, Math.min(alt(0), alt(w)) - 0.4, topo, -0.16, 0, t.f === 'tijolo' ? TIJOLO : p.parede, 'ftc', { topo });
    }
    fechar(m, { tipo: t.f as TipoFrente, largura: w, chao: alt, quintal: -Infinity, altura: t.h, portao: t.portao, padrao: t.padrao, ...(t.carro && { carro: t.carro }), ...(t.gente && { gente: t.gente }) }, p, r);
    const vaos = [t.carro, t.gente].filter((v) => v !== undefined);
    m.calado(() => {
      if (t.f !== 'gradeBaixa') return vestirMuro(m, w, alt, t.h, t.f === 'tijolo', vaos, p.detalhe, r);
      // pela grade se vê o mato do terreno
      for (let i = 0; i < w * 1.1; i++) {
        const x = entre(r, 0.3, w - 0.3);
        if (vaos.some((v) => x > v[0] - 0.3 && x < v[1] + 0.3)) continue;
        if (chance(r, 0.25)) moita(m, x, alt(x) - 0.05, entre(r, -1.6, -0.7), entre(r, 0.3, 0.5), entre(r, 0.5, 1.1), escolher(r, ['larga', 'miuda', 'samambaia'] as const), r, 6);
        else capim(m, x, alt(x) - 0.05, entre(r, -2, -0.4), entre(r, 0.2, 0.55), r);
      }
    });
  }));
}

/** Muro de terreno vazio nunca é novo: mofo escorrido e tinta que já foi. */
const envelhecida = (p: Paleta, r: Sorte): Paleta => ({ ...p, parede: { ...p.parede, sujeira: Math.max(p.parede.sujeira, entre(r, 0.55, 0.95)), baixo: chance(r, 0.7) ? 'mofo' : 'tijolo', falha: Math.max(p.parede.falha, entre(r, 0.12, 0.4)) } });

/**
 * O que um muro cego de cidade ganha com os anos: pingadeira de concreto, barra de outra cor embaixo, cartaz rasgado e pichação.
 * No quadro da frente, com a face do muro em z = 0. `vaos` são os portões.
 */
export function vestirMuro(m: Malha, w: number, chao: (x: number) => number, h: number, deTijolo: boolean, vaos: readonly (readonly [number, number])[], barra: Acabamento, r: Sorte): void {
  const cheios: [number, number][] = [];
  let x = 0;
  for (const v of [...[...vaos].sort((a, b) => a[0] - b[0]), [w, w] as const]) {
    if (v[0] - x > 0.05) cheios.push([x, v[0]]);
    x = v[1];
  }
  const [comBarra, comPicho, comCartaz] = [!deTijolo && chance(r, 0.35), chance(r, deTijolo ? 0.3 : 0.5), chance(r, 0.25)];
  for (const [a, b] of cheios) {
    // os mesmos degraus do muro (frentes.ts)
    const n = degrausDoMuro(b - a, chao(a) - chao(b));
    for (let i = 0; i < n; i++) {
      const [x0, x1] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
      const topo = Math.max(chao(x0), chao(x1)) + h + 0.05;
      m.caixa(x0 - 0.015, x1 + 0.015, topo, topo + 0.06, -0.225, 0.055, PINGADEIRA, 'ftedcb');
    }
    const [e, d] = [a + 0.3, b - 0.3];
    if (comBarra) m.face([[a, chao(a) - 0.1, 0.004], [b, chao(b) - 0.1, 0.004], [b, chao(b) + 0.75, 0.004], [a, chao(a) + 0.75, 0.004]], { ...barra, sujeira: 0.8, baixo: 'mofo', falha: 0.25 }, { topo: Math.max(chao(a), chao(b)) + h });
    if (d - e < 1.6) continue;
    const [baixo, cima] = [Math.max(chao(e), chao(d)), Math.min(chao(e), chao(d)) + h];
    if (cima - baixo < 1.2) continue;
    if (comPicho) pichar(m, e, d, baixo + 0.35, cima - 0.15, deTijolo, r);
    if (comCartaz) cartazes(m, e, d, baixo + 0.8, r);
  }
}
const PINGADEIRA: Acabamento = { ...CONCRETO, sujeira: 0.9, baixo: 'mofo', falha: 0.45 };

/** Riscos de uma letra que não existe, num quadrado de lado 1: o pichador desenha a própria. */
const RISCOS: readonly (readonly (readonly [number, number])[])[] = [
  [[0, 0], [0.12, 1], [0.9, 0.86], [0.55, 0.5]], [[0.1, 1], [0.05, 0], [0.95, 0.12], [0.8, 0.62], [0.1, 0.5]], [[0, 0.05], [0.45, 1], [0.6, 0.35], [1, 0.95]], [[0, 1], [0.5, 0], [1, 1], [0.5, 0.72]],
  [[0.95, 1], [0.1, 0.86], [0.2, 0.08], [0.95, 0], [0.9, 0.4]], [[0.5, -0.15], [0.45, 1.1]], [[0, 0], [0.05, 1], [0.95, 0.05], [1, 1.1]], [[0.95, 0.9], [0.05, 0.95], [0.85, 0.45], [0, 0]], [[0, 0.7], [1, 0.78], [0.3, -0.05]],
  [[0, 0], [0.12, 0.95], [0.5, 0.35], [0.88, 1], [1, 0]],
];
const TINTAS = ['#1c1c1f', '#1c1c1f', '#1c1c1f', '#26365c', '#74211f'] as const;

function pichar(m: Malha, x0: number, x1: number, y0: number, y1: number, noTijolo: boolean, r: Sorte): void {
  const tinta = acabamento('liso', noTijolo && chance(r, 0.6) ? '#dedbd0' : escolher(r, TINTAS), { aspereza: 0.8 });
  const alto = Math.min(entre(r, 0.55, 1.05), y1 - y0);
  const largo = alto * entre(r, 0.38, 0.55);
  const letras = Math.min(Math.floor((x1 - x0) / (largo * 1.28)), Math.floor(entre(r, 4, 9)));
  if (letras < 3) return;
  const comeco = entre(r, x0, x1 - letras * largo * 1.28);
  const pe = entre(r, y0, y1 - alto);
  const [grossura, tombo] = [entre(r, 0.028, 0.045), entre(r, -0.05, 0.22)];
  const riscar = (linha: readonly (readonly [number, number])[]): void => {
    for (let i = 0; i + 1 < linha.length; i++) {
      const [[ax, ay], [bx, by]] = [linha[i]!, linha[i + 1]!];
      const l = Math.hypot(bx - ax, by - ay) || 1;
      const [nx, ny] = [(-(by - ay) / l) * grossura * 0.5, ((bx - ax) / l) * grossura * 0.5];
      m.face([[ax - nx, ay - ny, 0.009], [bx - nx, by - ny, 0.009], [bx + nx, by + ny, 0.009], [ax + nx, ay + ny, 0.009]], tinta);
    }
  };
  for (let k = 0; k < letras; k++) {
    const [ex, ey] = [comeco + k * largo * 1.28, pe + entre(r, -0.04, 0.04)];
    riscar(escolher(r, RISCOS).map(([u, v]) => [ex + (u + v * tombo) * largo, Math.min(y1, ey + v * alto)] as const));
  }
  if (chance(r, 0.4)) riscar([[comeco - 0.1, pe - 0.1], [comeco + letras * largo * 1.2, pe - 0.02], [comeco + letras * largo * 0.95, pe - 0.16]]);
}

/** Restos de cartaz colado em fila, desbotados e com pedaço faltando. Sem texto: já não se lê nada. */
function cartazes(m: Malha, x0: number, x1: number, y: number, r: Sorte): void {
  const n = Math.min(Math.floor((x1 - x0) / 0.56), Math.floor(entre(r, 3, 7)));
  const comeco = entre(r, x0, x1 - n * 0.56);
  const cor = escolher(r, ['#d8d2c0', '#c9b27a', '#b9c3c4', '#c79a8a'] as const);
  for (let i = 0; i < n; i++) {
    if (chance(r, 0.2)) continue;
    const a = comeco + i * 0.56;
    m.placa(a, a + 0.5, y + entre(r, -0.03, 0.03), y + entre(r, 0.55, 0.72), 0.006, acabamento('liso', cor, { sujeira: 0.7, baixo: 'concreto', falha: entre(r, 0.25, 0.6) }));
  }
}
