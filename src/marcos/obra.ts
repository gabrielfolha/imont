import { type Acabamento, acabamento } from '../cenario/camadas';
import { antena, arCondicionado, caixaDagua } from '../cenario/construcao/miudezas';
import { type Olhar, empena, faixaNova, olharDe, repintada } from '../cenario/construcao/empena';
import { CONCRETO, FIBROCIMENTO, TIJOLO, ZINCO, chance, entre, escolher, sortearPaleta } from '../cenario/construcao/paleta';
import { type Ponto, type Vao, areaDe, arrumar, ladosEm, parede } from '../cenario/construcao/paredes';
import { chapaVista, cobertura, platibanda } from '../cenario/construcao/telhados';
import type { Malha } from '../cenario/malha';
import { sorteio } from '../cenario/ruido';
import type { Colados } from './colados';
import { type Vitrina, terreoNaEsquina } from './esquina';
import { NOMES } from './nomes';
import { type Obra, anotarCorpo } from './pecas';
import type { Erguido, Lugar } from './tipos';

/** Vira a base para o lado do contorno que dá para a rua e chama `erguer` com a obra pronta para começar. */
export function abrirObra(m: Malha, x: Colados, t: Lugar, erguer: (o: Obra) => void): Erguido {
  const r = sorteio(t.semente * 7919 + 101);
  const inventado = escolher(r, NOMES[t.tipo]);
  const nome = t.nome ?? inventado;
  const feito: Erguido = { nome, tipo: t.tipo, fechado: true, corpo: [], paradas: [], vagas: [], solidos: [], leves: [], porta: { x: 0, y: 0, z: 0 } };
  const [p, q] = t.frente;
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const [ux, uz] = [(q[0] - p[0]) / l, (q[1] - p[1]) / l];
  const cru = t.contorno.map(([a, b]): Ponto => [(a - p[0]) * ux + (b - p[1]) * uz, (b - p[1]) * ux - (a - p[0]) * uz]);
  const solto = arrumar(cru);
  // o lado mais virado para a rua, comprido e perto dela, é a frente de verdade
  let [melhor, f] = [-Infinity, 0];
  solto.forEach((a, i) => {
    const b = solto[(i + 1) % solto.length]!;
    const c = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const nota = ((b[0] - a[0]) / c) * 6 + (a[1] + b[1]) / 2 + Math.min(c, 14) * 0.3;
    if (nota > melhor) [melhor, f] = [nota, i];
  });
  const [a, b] = [solto[f]!, solto[(f + 1) % solto.length]!];
  const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [vx, vz] = [(b[0] - a[0]) / L, (b[1] - a[1]) / L];
  const contorno = solto.map((_, i): Ponto => {
    const s = solto[(f + i) % solto.length]!;
    return [(s[0] - a[0]) * vx + (s[1] - a[1]) * vz, (s[1] - a[1]) * vx - (s[0] - a[0]) * vz];
  });
  const divisas = new Set([...ladosEm(cru, t.divisas ?? [], solto)].map((i) => (i - f + solto.length) % solto.length).filter((i) => i > 0));
  const chao = (u: number, d = 0) => t.chao(a[0] + u * vx - d * vz, a[1] + u * vz + d * vx);
  const idade = r() ** 1.6;
  const m0 = r();
  m.com({ semente: m0 }, () => m.entre(p, q, () => m.entre(a, b, () => {
    const amostras = [0.02, 0.25, 0.5, 0.75, 0.98].map((k) => chao(L * k));
    const c = { m, r, p: sortearPaleta(r, idade), idade, largura: L, quintal: Math.max(...amostras), chao: (u: number) => chao(u) };
    const borda = t.borda && ((u: number, d: number) => t.borda!(a[0] + u * vx - d * vz, a[1] + u * vz + d * vx));
    const vizinho = t.vizinho && ((u: number, d: number) => t.vizinho!(a[0] + u * vx - d * vz, a[1] + u * vz + d * vx));
    const olhares = contorno.map((s, i): Olhar => (i === 0 ? 'rua' : divisas.has(i) ? 'lado' : olharDe(s, contorno[(i + 1) % contorno.length]!, borda, vizinho)));
    const vizinhos = contorno.map(([x0, z0], i) => {
      const [x1, z1] = contorno[(i + 1) % contorno.length]!;
      const c = Math.hypot(x1 - x0, z1 - z0);
      return vizinho ? Math.max(...[0.25, 0.5, 0.75].map((k) => vizinho(x0 + (x1 - x0) * k - ((z1 - z0) / c) * 0.6, z0 + (z1 - z0) * k + ((x1 - x0) / c) * 0.6))) : -1;
    });
    const o: Obra = {
      m, x, r, sorteRua: sorteio(t.semente * 7919 + 211), c, L, contorno, chao, andares: Math.max(1, Math.round(t.andares)), recuo: t.recuo ?? 0, livre: (t.recuo ?? 0) + (t.calcada ?? 0), nome, sabido: t.nome, feito,
      olhares, divisas, vizinhos, sorteLado: (i) => sorteio(t.semente * 7919 + 307 + i * 13), terreo: t.terreo ?? [], centro: t.centro ?? false, telhado: t.telhado, pintura: t.pintura,
    };
    // quem não tem porta, como o posto sem loja, recebe pelo meio da frente
    marcarPorta(o, L / 2);
    erguer(o);
  })));
  return feito;
}

/** Onde pôr a porta e em que altura fica o piso: na ladeira, sempre na ponta alta. `querer` vai de 0 a 1. */
export function nivelar(o: Obra, x0: number, x1: number, larguraPorta: number, querer: number, folga = 0.5): { piso: number; porta: readonly [number, number]; baixo: number } {
  const [e, d] = [o.chao(x0), o.chao(x1)];
  const queda = (d - e) / (x1 - x0);
  const sobra = Math.max(0, x1 - x0 - larguraPorta - folga * 2);
  const p0 = x0 + Math.min(folga, (x1 - x0 - larguraPorta) / 2) + sobra * (Math.abs(queda) < 0.03 ? querer : queda > 0 ? 1 : 0);
  const porta = [p0, p0 + larguraPorta] as const;
  return { piso: Math.max(o.chao(porta[0]), o.chao(porta[1])) + 0.05, porta, baixo: Math.min(e, d, o.chao((x0 + x1) / 2)) };
}

export interface Casco {
  /** Piso do térreo e altura dele até a laje. */
  piso: number;
  pe: number;
  peCima?: number;
  terreo: Acabamento;
  parede: Acabamento;
  lateral?: Acabamento;
  vaosTerreo: readonly Vao[];
  vaosCima?(andar: number, y: number, l: number): readonly Vao[];
  platibanda?: number;
  telhado?: 'fibrocimento' | 'zinco' | 'laje';
  /** Janelas simples nos lados e no fundo. */
  janelasDoLado?: boolean;
  /** Ainda em obra: nada em cima da laje nem anúncio nos lados. */
  cru?: boolean;
  /** O que aparece no térreo do lado que dá para a outra rua, quando a loja é de esquina. Sem isto são as janelas de `vaosCima`. */
  esquina?: Vitrina;
}

/** O ponto mais alto do chão ao longo do lado `i`: a rua da esquina pode subir até o segundo andar. */
export function altoDoLado(o: Obra, i: number): number {
  const [a, b] = [o.contorno[i]!, o.contorno[(i + 1) % o.contorno.length]!];
  return Math.max(...[0, 0.25, 0.5, 0.75, 1].map((t) => o.chao(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)));
}

/** Até onde o lado `i` da obra ganhou tinta mais nova que a do prédio. */
export function repintadaNoLado(o: Obra, i: number, topo: number): number | undefined {
  const [a, b] = [o.contorno[i]!, o.contorno[(i + 1) % o.contorno.length]!];
  return repintada(o.sorteLado(i + 80), o.vizinhos[i]!, Math.max(o.chao(a[0], a[1]), o.chao(b[0], b[1])), topo);
}

/** Construção solta no meio do lote, que não encosta em vizinho nenhum: os quatro lados são pintados. */
const SOLTOS: ReadonlySet<Lugar['tipo']> = new Set(['escola', 'hospital', 'igreja', 'ginasio', 'mercado', 'concessionaria', 'posto']);

/** Paredes, janelas de fundo, platibanda e telhado de um comércio. Devolve a altura da laje de cobertura. */
export function levantarCasco(o: Obra, k: Casco): number {
  const { m, r, contorno, L } = o;
  const peCima = k.peCima ?? 2.95;
  const laje = k.piso + k.pe;
  const topo = laje + (o.andares - 1) * peCima;
  const h = k.platibanda ?? entre(r, 0.5, 1);
  const lateral = k.lateral ?? (o.c.idade > 0.7 && o.andares < 3 && chance(r, 0.5) ? TIJOLO : k.parede);
  const base = Math.min(...contorno.map(([a, b]) => o.chao(a, b)), k.piso) - 0.5;
  m.andar(k.piso, k.pe, contorno);
  for (let n = 0; n < o.andares - 1; n++) m.andar(laje + n * peCima, peCima, contorno);
  contorno.forEach((a, i) => {
    const b = contorno[(i + 1) % contorno.length]!;
    m.entre(a, b, (l) => {
      if (i === 0) {
        parede(m, 0, l, base, laje, k.vaosTerreo, k.terreo, laje);
        const vaos = Array.from({ length: o.andares - 1 }, (_, n) => k.vaosCima?.(n + 1, laje + n * peCima, l) ?? []).flat();
        parede(m, 0, l, laje, topo + h, vaos, k.parede, topo + h);
        return;
      }
      const sorte = o.sorteLado(i);
      const pisos = Array.from({ length: o.andares - 1 }, (_, n) => laje + n * peCima);
      if (o.olhares[i] === 'rua' && l > 3.4 && (k.esquina || k.vaosCima)) {
        // a loja vira a esquina: embaixo vitrine e porta de aço, em cima as mesmas janelas da frente
        const alto = (x: number): number => o.chao(a[0] + ((b[0] - a[0]) * x) / l, a[1] + ((b[1] - a[1]) * x) / l);
        const livres = (vaos: readonly Vao[] = []): Vao[] => vaos.filter((v) => v.y0 > Math.max(alto(v.x0), alto(v.x1)) + 0.6);
        parede(m, 0, l, base, laje, k.esquina ? [] : livres(k.vaosCima!(0, k.piso, l)), k.terreo, laje);
        parede(m, 0, l, laje, topo + h, pisos.flatMap((y, n) => livres(k.vaosCima?.(n + 1, y, l))), k.parede, topo + h);
        if (!k.vaosCima && pisos.length) o.x.janelas(m, 0, l, laje, topo, 0.01, Math.max(1, Math.round(l / 3.4)), pisos.length, 1, o.c.p.esquadria.tinta, o.c.idade + i * 0.31);
        if (k.esquina) terreoNaEsquina(o, i, l, k.piso, k.esquina, sorte);
        return;
      }
      const cega = (sorte() < (o.andares === 1 ? 0.85 : 0.75) || o.divisas.has(i)) && !SOLTOS.has(o.feito.tipo);
      if (o.olhares[i] !== 'fundo' && l > 2 && cega && !k.cru) {
        empena(m, { l, base, topo: topo + h, chao: Math.max(k.piso, o.chao(a[0], a[1]), o.chao(b[0], b[1])), pisos, parede: lateral, detalhe: reboco('#8d8578', 0.5), esquadria: o.c.p.esquadria, idade: o.c.idade, semente: sorte(), limpa: o.divisas.has(i), repintada: repintadaNoLado(o, i, topo + h) });
        return;
      }
      m.placa(0, l, base, topo + h, 0, lateral, { topo: topo + h });
      const nova = SOLTOS.has(o.feito.tipo) || k.cru || o.olhares[i] === 'rua' ? undefined : repintadaNoLado(o, i, topo + h);
      if (nova !== undefined) faixaNova(m, l, base, nova, sorte());
      if (k.janelasDoLado === false || l < 3.2 || o.divisas.has(i)) return;
      // lado encostado no vizinho quase não tem janela embaixo
      const n = Math.max(1, Math.floor(l / 3.4));
      const cor = o.c.p.esquadria.tinta;
      if (o.andares === 1) o.x.janelas(m, 0, l, k.piso, k.piso + Math.min(k.pe, 3), 0.01, n, 1, 2, cor, o.c.idade + i * 0.31);
      else o.x.janelas(m, 0, l, laje, topo, 0.01, n, o.andares - 1, 1, cor, o.c.idade + i * 0.31, o.c.idade > 0.4);
    });
  });
  anotarCorpo(o, contorno, base, topo + h, k.vaosTerreo);
  if (h > 0.05) platibanda(m, contorno, topo, h, k.parede, CONCRETO, o.divisas);
  const t = k.telhado ?? 'fibrocimento';
  cobertura(m, contorno, topo + 0.06, t === 'laje' ? CONCRETO : chapaVista(o.telhado, t === 'zinco' ? { ...ZINCO, camada: 'fibrocimento' } : FIBROCIMENTO), t === 'laje' ? 0 : 0.035);
  if (!m.simples && !k.cru) {
    const cx = contorno.reduce((s, q) => s + q[0], 0) / contorno.length;
    const cz = contorno.reduce((s, q) => s + q[1], 0) / contorno.length;
    if (areaDe(contorno) > 40 && o.andares < 4 && chance(r, 0.65)) caixaDagua(m, cx, topo + 0.15, cz, r);
    if (chance(r, 0.6)) antena(m, Math.min(L - 1, cx + entre(r, 1.5, 3)), topo + 0.3, cz - 1, r);
    if (chance(r, 0.6)) m.com({ classe: 'miudo' }, () => arCondicionado(m, entre(r, 0.6, Math.max(0.7, L - 1.6)), topo + 0.25, Math.min(-2.5, cz)));
  }
  return topo;
}

/** Texto de parede pintada, na cor da casa. */
export const reboco = (c: string, sujeira = 0.35, falha = 0): Acabamento => acabamento('reboco', c, { sujeira, falha, baixo: 'mofo' });

export function marcarPorta(o: Obra, x: number, z = 0.8): void {
  const [mx, mz] = o.m.noMapa(x, z);
  o.feito.porta = { x: mx, y: o.chao(x, z), z: mz };
}
