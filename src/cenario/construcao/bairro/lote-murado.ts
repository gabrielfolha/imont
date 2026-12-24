import { acabamento } from '../../camadas';
import type { Malha } from '../../malha';
import { capim, moita } from '../../plantas/jardim';
import { sorteio } from '../../ruido';
import { type TipoPortao, sortearTipoPortao } from '../aberturas';
import { type Cercado, type TipoFrente, desenharFrente, planejarFrente } from '../frentes';
import { envelhecer } from '../muro-velho';
import { type Paleta, type Sorte, TIJOLO, chance, entre, escolher, sortearIdade, sortearPaleta } from '../paleta';
import type { Ponto } from '../paredes';
import { type Caixote, type Fechamento, type Linha, type Morada, corposDoTapume, linhaDe } from './morada';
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
  /** O que se derruba dele. O tapume é uma parede só, e não se solta. */
  cercado?: Cercado;
}

const ALTURAS: Record<string, readonly [number, number]> = { muroAlto: [1.9, 2.6], tijolo: [1.8, 2.35], gradeBaixa: [0.45, 0.8], tapume: [2.1, 2.1] };
const CARRO = 3;
const GENTE = 0.95;
/** Do muro de lado, da linha do lote para dentro. */
const DIVISA = 0.14;

export function planejarLoteMurado(l: LoteVazio): Pick<Morada, 'solidos' | 'cercados' | 'pisos' | 'carros' | 'porta' | 'desenhar'> | null {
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
    const t: Trecho = {
      linha: linhaDe(toda.em(cortes[i]!, 0), toda.em(cortes[i + 1]!, 0)), f, h: entre(r, ...ALTURAS[f]!), portao: sortearTipoPortao(r), semente: Math.floor(r() * 1e9),
      padrao: i === (deCarro ?? 0) ? (chance(r, 0.5) ? 'esquerda' : 'direita') : null,
      ...(i === deCarro && { carro: [meio - CARRO / 2, meio + CARRO / 2] as const }), ...(i === deGente && { gente: [g - GENTE / 2, g + GENTE / 2] as const }),
    };
    return f === 'tapume' ? t : { ...t, cercado: cercar(t, l.chao) };
  });

  const solidos: Caixote[] = trechos.filter((t) => !t.cercado).flatMap((t) => corposDoTapume(t.h, t.linha, l.chao)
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
    solidos, cercados: trechos.flatMap((t) => t.cercado ?? []), pisos: [], carros: [], porta: toda.em(toda.l / 2, 1),
    desenhar: (m) => {
      m.marcar('muro');
      for (const d of divisas) m.com({ solo: d.solo }, () => m.entre(d.linha.comeco, d.linha.fim, () => m.caixa(d.x0, d.x1, d.base, d.topo, -DIVISA, 0, crua, 'ftedc', { topo: d.topo })));
      for (const t of trechos) desenharTrecho(m, t, l.chao);
    },
  };
}

/** O fecho de um trecho, já envelhecido: o mesmo para o desenho e para a física. */
function cercar({ linha, f, h, portao, padrao, carro, gente, semente }: Trecho, chao: LoteVazio['chao']): Cercado {
  const r = sorteio(semente);
  const p = envelhecida(sortearPaleta(r, sortearIdade(r)), r);
  const tom = r();
  const { tipo, cores, trechos } = planejarFrente({
    tipo: f as TipoFrente, largura: linha.l, chao: (x) => chao(...linha.em(x, -0.2)), quintal: -Infinity, altura: h, portao, padrao, ...(carro && { carro }), ...(gente && { gente }),
  }, p, r);
  const c = { tipo, cores, trechos, x: linha.comeco[0], z: linha.comeco[1], dx: (linha.fim[0] - linha.comeco[0]) / linha.l, dz: (linha.fim[1] - linha.comeco[1]) / linha.l, semente: tom };
  if (f !== 'gradeBaixa') envelhecer(c, p.detalhe, r);
  return c;
}

function desenharTrecho(m: Malha, t: Trecho, chao: LoteVazio['chao']): void {
  const r = sorteio(t.semente + 13);
  const alt = (x: number): number => chao(...t.linha.em(x, -0.2));
  m.com({ semente: t.cercado?.semente ?? r() }, () => m.entre(t.linha.comeco, t.linha.fim, (w) => {
    if (!t.cercado) return tapume(m, w, alt, undefined, r);
    if (m.simples) {
      const topo = Math.max(alt(0), alt(w)) + (t.f === 'gradeBaixa' ? t.h + 0.7 : t.h);
      return m.caixa(0, w, Math.min(alt(0), alt(w)) - 0.4, topo, -0.16, 0, t.f === 'tijolo' ? TIJOLO : t.cercado.cores.parede, 'ftc', { topo });
    }
    desenharFrente(m, t.cercado);
    if (t.f !== 'gradeBaixa') return;
    // pela grade se vê o mato do terreno
    m.calado(() => {
      for (let i = 0; i < w * 1.1; i++) {
        const x = entre(r, 0.3, w - 0.3);
        if ([t.carro, t.gente].some((v) => v && x > v[0] - 0.3 && x < v[1] + 0.3)) continue;
        if (chance(r, 0.25)) moita(m, x, alt(x) - 0.05, entre(r, -1.6, -0.7), entre(r, 0.3, 0.5), entre(r, 0.5, 1.1), escolher(r, ['larga', 'miuda', 'samambaia'] as const), r, 6);
        else capim(m, x, alt(x) - 0.05, entre(r, -2, -0.4), entre(r, 0.2, 0.55), r);
      }
    });
  }));
}

/** Muro de terreno vazio nunca é novo: mofo escorrido e tinta que já foi. */
const envelhecida = (p: Paleta, r: Sorte): Paleta => ({ ...p, parede: { ...p.parede, sujeira: Math.max(p.parede.sujeira, entre(r, 0.55, 0.95)), baixo: chance(r, 0.7) ? 'mofo' : 'tijolo', falha: Math.max(p.parede.falha, entre(r, 0.12, 0.4)) } });
