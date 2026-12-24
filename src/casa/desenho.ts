import { type Acabamento, acabamento, misturarCor } from '../cenario/camadas';
import { vidro as quartoFalso } from '../cenario/construcao/aberturas';
import { Malha, type OpcoesFace, type P3 } from '../cenario/malha';
import { sorteio } from '../mapa/sorteio';
import { salaEm } from './claridade';
import type { Andar, Chao, Comodo, Escada, Guarda, Movel, Planta, Ret, Tinta, Vao } from './formato';
import { MOVEIS } from './moveis';
import { ALICERCE, DIRECAO, type Folha, MURO, OLHA, type ParedePronta, TRILHO, aprontar, dimensoes, guardaDoLance, lance, motorDoPortao, numerar } from './obra';

/** Onde cada coisa é desenhada: a casca aparece sempre, e o resto só com quem joga por perto. */
export interface Telas {
  /** Fachada, telhado, muro e pátio: o que toma sol e chuva. */
  fora: Malha;
  /** O que aparece da rua mas tem teto em cima: garagem, varanda e sacada. */
  abrigo: Malha;
  /** O vidro da sacada, que se vê da rua. */
  foraVidro: Malha;
  /** As janelas vistas de longe, com um cômodo de mentira atrás. */
  longe: Malha;
  /** Os blocos do pátio, finos demais para se verem de longe. */
  perto: Malha;
  /** Os cômodos, o que há neles e as juntas do piso da garagem. */
  dentro: Malha;
  dentroVidro: Malha;
}

const JUNTA = 0.003;
/** Metade do vão entre dois blocos do pátio. */
const FRESTA = 0.0025;
/** Onde caem as manchas de chuva da parede de fora. */
const SEMENTE = 0.37;

const pronta = new WeakMap<Tinta, Acabamento>();
/** O acabamento de uma tinta da planta. */
export function acabar(planta: Planta, nome: string): Acabamento {
  const t = planta.tintas[nome];
  if (!t) throw new Error(`tinta que não existe: ${nome}`);
  let a = pronta.get(t);
  if (!a) {
    const { camada, cor: c, relevo: _, ...resto } = t;
    pronta.set(t, (a = acabamento(camada, c, resto)));
  }
  return a;
}

/** Os trechos da linha de um lado da parede em que se vê cada cômodo; nulo é o lado de fora. */
function comodosAoLongo(p: ParedePronta, sinal: 1 | -1, andar: Andar): { s0: number; s1: number; c: Comodo | null }[] {
  const t = p.meio + sinal * (p.parede.grossura / 2 + 0.03);
  const vistos = andar.comodos.flatMap((c) => {
    const [x0, z0, x1, z1] = c.area;
    const [a, b, q0, q1] = p.emX ? [x0, x1, z0, z1] : [z0, z1, x0, x1];
    return t > q0 && t < q1 && b > p.s0 && a < p.s1 ? [{ s0: a, s1: b, c: c as Comodo | null }] : [];
  }).sort((a, b) => a.s0 - b.s0);
  const saida: { s0: number; s1: number; c: Comodo | null }[] = [];
  let s = p.s0;
  for (const v of vistos) {
    const falta = v.s0 - s;
    // o que falta é a grossura de uma parede que chega ali: ninguém vê, e fica com o vizinho
    if (falta > 0.3) saida.push({ s0: s, s1: v.s0, c: null });
    saida.push({ s0: falta > 0.3 ? v.s0 : s, s1: Math.min(v.s1, p.s1), c: v.c });
    s = v.s1;
  }
  if (p.s1 - s > 0.3 || !saida.length) saida.push({ s0: s, s1: p.s1, c: null });
  else saida.at(-1)!.s1 = p.s1;
  return saida;
}

const noQuadro = (p: ParedePronta, sinal: 1 | -1) => (p.emX ? { x: 0, z: p.meio, dx: sinal, dz: 0 } : { x: p.meio, z: 0, dx: 0, dz: -sinal });
/** `s` cresce com o x local numa face virada para +z ou para -x. */
const sentido = (p: ParedePronta, sinal: 1 | -1): 1 | -1 => (p.emX === sinal > 0 ? 1 : -1);

/** Uma face em pé com o relevo da tinta por cima: juntas de azulejo ou ripas. `y` é o piso do cômodo. */
function revestir(m: Malha, fino: Malha, planta: Planta, nome: string, x0: number, x1: number, y0: number, y1: number, z: number, y: number, o: OpcoesFace): void {
  const a = acabar(planta, nome);
  m.placa(x0, x1, y0, y1, z, a, o);
  const { relevo } = planta.tintas[nome]!;
  if (relevo?.tipo === 'placas') {
    const j = acabamento('liso', relevo.junta, { classe: 'tinta' });
    const l = relevo.lado;
    for (let k = Math.ceil((x0 + 0.02) / l); k * l < x1 - 0.02; k++) fino.placa(k * l - JUNTA / 2, k * l + JUNTA / 2, y0, y1, z + 0.001, j);
    // peça deitada: a altura é metade da largura
    for (let k = Math.ceil((y0 - y + 0.02) / (l / 2)); y + (k * l) / 2 < y1 - 0.02; k++) fino.placa(x0, x1, y + (k * l) / 2 - JUNTA / 2, y + (k * l) / 2 + JUNTA / 2, z + 0.001, j);
  } else if (relevo?.tipo === 'ripado') {
    // o fundo entre as ripas quase não recebe luz
    m.placa(x0, x1, y0, y1, z + 0.001, { ...a, tinta: misturarCor(a.tinta, [0, 0, 0], 0.62) }, o);
    const n = Math.max(1, Math.round((x1 - x0) / relevo.passo));
    const passo = (x1 - x0) / n;
    for (let k = 0; k < n; k++) fino.caixa(x0 + passo * (k + 0.17), x0 + passo * (k + 0.83), y0, y1, z, z + 0.016, a, 'fed');
  }
}

/** Piso com as juntas do porcelanato, ou com os blocos soltos do pátio. */
function assoalhar(m: Malha, fino: Malha, planta: Planta, nome: string, [x0, z0, x1, z1]: Ret, y: number): void {
  m.com({ classe: 'chao' }, () => m.piso(x0, x1, y, z0, z1, acabar(planta, nome)));
  const { relevo } = planta.tintas[nome]!;
  if (relevo?.tipo !== 'placas') return;
  const j = acabamento('liso', relevo.junta, { classe: 'tinta' });
  const l = relevo.lado;
  for (let k = Math.ceil((x0 + 0.02) / l); k * l < x1 - 0.02; k++) fino.piso(k * l - JUNTA / 2, k * l + JUNTA / 2, y + 0.002, z0, z1, j);
  for (let k = Math.ceil((z0 + 0.02) / l); k * l < z1 - 0.02; k++) fino.piso(x0, x1, y + 0.002, k * l - JUNTA / 2, k * l + JUNTA / 2, j);
}

/** Quatro perfis em volta de um vão, com os dois lados. */
function esquadria(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, e: number, a: Acabamento, f = 0.035): void {
  m.caixa(x0, x0 + e, y0, y1, z - f, z + f, a, 'ftd');
  m.caixa(x1 - e, x1, y0, y1, z - f, z + f, a, 'fte');
  m.caixa(x0 + e, x1 - e, y1 - e, y1, z - f, z + f, a, 'ftb');
  m.caixa(x0 + e, x1 - e, y0, y0 + e, z - f, z + f, a, 'ftc');
}

/** Barras em pé entre duas travessas. Serve ao portão, ao portãozinho e ao gradil do muro. */
export function barras(m: Malha, x0: number, x1: number, y0: number, y1: number, z: number, a: Acabamento, passo = 0.115, r = 0.012): void {
  for (const y of [y0, y1 - 0.05]) m.caixa(x0, x1, y, y + 0.05, z - 0.02, z + 0.02, a, 'ftcb');
  for (const x of [x0, x1 - 0.05]) m.caixa(x, x + 0.05, y0, y1, z - 0.02, z + 0.02, a, 'fted');
  const n = Math.max(1, Math.round((x1 - x0 - 0.1) / passo));
  for (let k = 1; k < n; k++) {
    const x = x0 + 0.05 + ((x1 - x0 - 0.1) * k) / n;
    m.caixa(x - r, x + r, y0 + 0.05, y1 - 0.05, z - r, z + r, a, 'fted');
  }
}

/** Altura do vidro da lanterna do muro. */
export const LANTERNA = 0.18;

/** O desenho da casa, em passos curtos: a casca sai de uma vez, e o que é de perto entra aos poucos. */
export class Desenho {
  private readonly r = sorteio(4177);
  private readonly numeros: Map<Comodo, number>;
  /** Até onde sobe a parede de fora. */
  private readonly alto: number;
  private t: Telas;
  private readonly paredes: { andar: Andar; prontas: readonly ParedePronta[] }[];

  constructor(private readonly planta: Planta, telas: Pick<Telas, 'fora' | 'abrigo' | 'foraVidro' | 'longe'>) {
    this.numeros = numerar(planta);
    this.alto = Math.max(...planta.blocos.map(({ caixa }) => caixa[4]));
    this.t = { ...telas, perto: new Malha(), dentro: new Malha(), dentroVidro: new Malha() };
    this.paredes = planta.andares.map((andar) => ({ andar, prontas: andar.paredes.map((w) => aprontar(w, andar)) }));
  }

  /** Em que malha se desenha o que é deste cômodo, e onde vai o detalhe que só se vê de perto. Sem cômodo, é a rua. */
  private pincel(c: Comodo | null, andar: Andar, desenhar: (m: Malha, fino: Malha) => void): void {
    const { t } = this;
    const [m, fino] = !c ? [t.fora, t.perto] : [c.aberto ? t.abrigo : t.dentro, t.dentro];
    const o = c ? { solo: andar.y, semente: this.numeros.get(c)! } : { solo: 0, semente: SEMENTE };
    m.com(o, () => (fino === m ? desenhar(m, m) : fino.com(o, () => desenhar(m, fino))));
  }

  /** Todas as malhas na mesma base. */
  private emTodas(q: Parameters<Malha['em']>[0], desenhar: () => void): void {
    const { t } = this;
    [t.fora, t.abrigo, t.dentro, t.perto].reduceRight<() => void>((dentro, m) => () => m.em(q, dentro), desenhar)();
  }

  /** A casca, que aparece de longe. As juntas do piso dela são de perto, e ficam para depois. */
  casca(): void {
    const { planta, t: { fora } } = this;
    fora.com({ solo: 0, semente: SEMENTE }, () => {
      this.levantar(true);
      for (const { caixa: [x0, y0, z0, x1, y1, z1], tinta, nome } of planta.blocos) fora.caixa(x0, x1, y0, y1, z0, z1, acabar(planta, tinta), nome === 'laje' ? 'c' : 'ftedcb', { topo: y1 });
      this.muros();
      for (const g of planta.guardas) if (g.tipo === 'vidro') this.guarda(g, fora);
      for (const q of planta.quintal) this.quintal(q);
    });
    for (const e of planta.enfeites) this.enfeite(e);
  }

  /** Pregado do lado de fora: com teto em cima, recebe a luz da garagem. */
  private enfeite(e: Movel): void {
    const { planta, t } = this;
    const { l, f, a, y } = dimensoes(e);
    const sala = this.salaDe(e.x, y + 0.1, e.z);
    const m = sala === this.numeros.size ? t.fora : t.abrigo;
    const [fx, fz] = DIRECAO[OLHA[e.giro ?? 0]!];
    m.em({ x: e.x, z: e.z, y, dx: fz, dz: -fx }, () => m.com({ classe: 'miudo', solo: -y, semente: m === t.fora ? SEMENTE : sala }, () => {
      MOVEIS[e.tipo]!.desenhar({ m, v: t.foraVidro, tinta: (n) => acabar(planta, n) }, l, f, a, e.tinta ? acabar(planta, e.tinta) : null);
    }));
  }

  /** O que falta para quem chega perto, um passo de cada vez, nestas malhas. */
  *passos(nestas: Pick<Telas, 'perto' | 'dentro' | 'dentroVidro'>): Generator<void> {
    Object.assign(this.t, nestas);
    const { planta, t: { dentro } } = this;
    const tudo = this.t;
    for (const { andar, prontas } of this.paredes) {
      yield* this.levantarAosPoucos(andar);
      // da garagem e da sacada só faltam as juntas: a casca, desenhada de novo, vai para o lixo
      this.t = { ...tudo, fora: new Malha(), abrigo: new Malha(), foraVidro: new Malha(), longe: new Malha() };
      for (const p of prontas) this.parede(p, andar, true);
      for (const c of andar.comodos) if (c.aberto) this.comodo(c, andar);
      this.t = tudo;
      yield;
      for (const m of andar.moveis) {
        this.movel(m, andar);
        yield;
      }
    }
    for (const e of planta.escadas) this.escada(e);
    for (const g of planta.guardas) if (g.tipo === 'ferro') dentro.com({ semente: this.salaDe(g.linha[0], g.y + 0.5, g.linha[1] + 0.3) }, () => this.guarda(g, dentro));
    yield;
    for (const q of planta.quintal) yield* this.blocos(q);
  }

  /** Paredes, pisos e forros de fora (com garagem e sacada) ou de dentro. */
  private levantar(aberto: boolean): void {
    for (const { andar, prontas } of this.paredes) {
      for (const p of prontas) this.parede(p, andar, aberto);
      for (const c of andar.comodos) if (!!c.aberto === aberto) this.comodo(c, andar);
      this.bordas(andar, aberto);
    }
  }

  private *levantarAosPoucos(andar: Andar): Generator<void> {
    const { prontas } = this.paredes.find((v) => v.andar === andar)!;
    for (const p of prontas) {
      this.parede(p, andar, false);
      yield;
    }
    for (const c of andar.comodos) if (!c.aberto) this.comodo(c, andar);
    this.bordas(andar, false);
    yield;
  }

  private parede(p: ParedePronta, andar: Andar, aberto: boolean): void {
    const { planta } = this;
    const g = p.parede.grossura / 2;
    const deFora = (c: Comodo | null) => !c || !!c.aberto;
    for (const sinal of [-1, 1] as const) {
      const dono = (sinal < 0 ? p.parede.menos : p.parede.mais) ?? null;
      const k = sentido(p, sinal);
      const vista = comodosAoLongo(p, sinal, andar);
      this.emTodas(noQuadro(p, sinal), () => {
        for (const { s0, s1, c } of vista) {
          if (deFora(c) !== aberto) continue;
          this.pincel(c, andar, (m, fino) => {
            const o = { topo: c ? andar.y + andar.pe : this.alto };
            for (const q of p.trechos) {
              const [a, b] = [Math.max(q.s0, s0), Math.min(q.s1, s1)];
              if (b - a < 1e-4) continue;
              const [x0, x1] = k > 0 ? [a, b] : [-b, -a];
              const barrado = c?.barrado && !dono ? c.barrado : null;
              const corte = barrado ? Math.min(q.y1, Math.max(q.y0, andar.y + barrado.ate)) : q.y0;
              if (corte > q.y0) revestir(m, fino, planta, barrado!.tinta, x0, x1, q.y0, corte, g, andar.y, o);
              if (corte < q.y1) revestir(m, fino, planta, dono ?? c?.parede ?? planta.fora, x0, x1, corte, q.y1, g, andar.y, o);
              if (c?.rodape && q.y0 === andar.y) m.caixa(x0, x1, andar.y, andar.y + 0.08, g, g + 0.012, acabar(planta, c.rodape), 'fc');
            }
          });
        }
        for (const v of p.parede.vaos ?? []) {
          const meio = (v.de + v.ate) / 2;
          const c = vista.find((q) => meio >= q.s0 && meio <= q.s1)?.c ?? null;
          if (deFora(c) !== aberto) continue;
          const [x0, x1] = k > 0 ? [v.de, v.ate] : [-v.ate, -v.de];
          this.pincel(c, andar, (m) => this.vao(v, m, aberto, p, sinal, x0, x1, andar.y, g, acabar(planta, dono ?? c?.parede ?? planta.fora)));
        }
      });
    }
    for (const [i, solta] of p.solta.entries()) if (solta && aberto === this.pontaDeFora(p, i, andar)) this.ponta(p, i, andar);
    for (const v of p.parede.vaos ?? []) this.soleira(p, v, andar, aberto);
  }

  private pontaDeFora(p: ParedePronta, i: number, andar: Andar): boolean {
    const s = i ? p.s1 + 0.05 : p.s0 - 0.05;
    const c = this.em(andar, p.emX ? s : p.meio, p.emX ? p.meio : s);
    return !c || !!c.aberto;
  }

  private em(andar: Andar, x: number, z: number): Comodo | null {
    return andar.comodos.find(({ area: [x0, z0, x1, z1] }) => x > x0 && x < x1 && z > z0 && z < z1) ?? null;
  }

  /** A cabeça de uma parede que acaba no meio do cômodo. */
  private ponta(p: ParedePronta, i: number, andar: Andar): void {
    const g = p.parede.grossura / 2;
    const s = i ? p.s1 : p.s0;
    const c = this.em(andar, p.emX ? s + (i ? 0.05 : -0.05) : p.meio, p.emX ? p.meio : s + (i ? 0.05 : -0.05));
    const [x0, x1, z0, z1] = p.emX ? [s, s, p.meio - g, p.meio + g] : [p.meio - g, p.meio + g, s, s];
    this.pincel(c, andar, (m) => m.caixa(x0, x1, p.y0, p.y1, z0, z1, acabar(this.planta, c?.parede ?? this.planta.fora), p.emX ? (i ? 'd' : 'e') : i ? 'f' : 't'));
  }

  /** Metade da grossura do vão, do meio da parede até este lado, com o que se vê nele. */
  private vao(v: Vao, m: Malha, rua: boolean, p: ParedePronta, sinal: 1 | -1, x0: number, x1: number, y: number, g: number, a: Acabamento): void {
    const { planta } = this;
    const [y0, y1] = [y + (v.base ?? 0), y + v.topo];
    m.piso(x0, x1, y1, 0, g, a, true);
    m.face([[x0, y0, g], [x0, y0, 0], [x0, y1, 0], [x0, y1, g]], a);
    m.face([[x1, y0, 0], [x1, y0, g], [x1, y1, g], [x1, y1, 0]], a);
    // na rua o peitoril é uma pedra que sai da parede; ela desce um pouco no vão para não sobrar fresta debaixo
    if (v.base && rua) m.caixa(x0 - 0.04, x1 + 0.04, y0 - 0.014, y0 + 0.012, 0, g + 0.03, acabar(planta, 'rodape'), 'fcbed');
    else if (v.base) m.piso(x0, x1, y0, 0, g, a);
    if (v.tipo === 'vazio') return;
    if (v.tipo === 'porta') {
      // batente e guarnição da cor da folha
      const e = acabar(planta, v.tinta ?? 'cedro');
      for (const [a0, a1, faces] of [[x0 - 0.05, x0 + 0.02, 'fed'], [x1 - 0.02, x1 + 0.05, 'fed']] as const) m.caixa(a0, a1, y0, y1 + 0.05, 0, g + 0.012, e, faces);
      m.caixa(x0 + 0.02, x1 - 0.02, y1 - 0.02, y1 + 0.05, 0, g + 0.012, e, 'fcb');
      return;
    }
    // a esquadria é uma só, no meio da parede: quem a desenha é o lado da rua
    if (!rua) return;
    const { longe } = this.t;
    const e = acabar(planta, 'esquadria');
    const meio = (x0 + x1) / 2;
    m.com({ classe: 'miudo' }, () => {
      esquadria(m, x0, x1, y0, y1, 0, 0.045, e, 0.04);
      if (v.tipo === 'basculante') for (const k of [1, 2]) m.caixa(x0 + 0.045, x1 - 0.045, y0 + ((y1 - y0) * k) / 3 - 0.012, y0 + ((y1 - y0) * k) / 3 + 0.012, -0.02, 0.02, e, 'ftcb');
      else if (v.tipo === 'janela') m.caixa(meio - 0.03, meio + 0.03, y0 + 0.045, y1 - 0.045, -0.02, 0.02, e, 'fted');
      // na porta de correr, a folha que não anda
      else esquadria(m, sentido(p, sinal) > 0 ? x0 : meio, sentido(p, sinal) > 0 ? meio : x1, y0 + 0.045, y1 - 0.045, 0.012, 0.045, e, 0.012);
    });
    longe.em(noQuadro(p, sinal), () => quartoFalso(longe, x0 + 0.045, x1 - 0.045, y0 + 0.045, y1 - 0.045, 0, this.r, v.tipo === 'basculante' ? 0 : 0.4, null));
  }

  /** O chão debaixo da parede, onde se passa por ela, e o vidro das janelas para quem está perto. */
  private soleira(p: ParedePronta, v: Vao, andar: Andar, aberto: boolean): void {
    const g = p.parede.grossura / 2;
    const s = (v.de + v.ate) / 2;
    const lado = (d: number) => this.em(andar, p.emX ? s : p.meio + d, p.emX ? p.meio + d : s);
    const [a, b] = [lado(-g - 0.05), lado(g + 0.05)];
    const { planta, t } = this;
    if (!v.base) {
      const piso = [a, b].find((c) => c?.piso && !c.aberto)?.piso ?? a?.piso ?? b?.piso;
      const daCasca = !a || !b || !!a.aberto || !!b.aberto;
      if (piso && daCasca === aberto) {
        const m = aberto ? t.abrigo : t.dentro;
        const dono = [a, b].find((c) => c?.piso && !c.aberto) ?? a ?? b;
        const r: Ret = p.emX ? [v.de, p.meio - g, v.ate, p.meio + g] : [p.meio - g, v.de, p.meio + g, v.ate];
        m.com({ classe: 'chao', solo: andar.y, semente: this.numeros.get(dono!)! }, () => m.piso(r[0], r[2], andar.y, r[1], r[3], acabar(planta, piso)));
      }
    }
    if (aberto || (v.tipo !== 'janela' && v.tipo !== 'basculante' && v.tipo !== 'correr')) return;
    const { dentroVidro } = t;
    const s1 = v.tipo === 'correr' ? s : v.ate;
    dentroVidro.em(noQuadro(p, 1), () => {
      const [x0, x1] = sentido(p, 1) > 0 ? [v.de, s1] : [-s1, -v.de];
      dentroVidro.placa(x0 + 0.04, x1 - 0.04, andar.y + (v.base ?? 0) + 0.04, andar.y + v.topo - 0.04, 0, acabar(planta, 'esquadria'));
    });
  }

  private comodo(c: Comodo, andar: Andar): void {
    const { planta } = this;
    const [x0, z0, x1, z1] = c.area;
    const y = andar.y + andar.pe;
    this.pincel(c, andar, (m, fino) => {
      if (c.piso) assoalhar(m, fino, planta, c.piso, c.area, andar.y);
      if (c.forro) m.piso(x0, x1, y, z0, z1, acabar(planta, c.forro), true);
      if (c.lampada) {
        const [x, z] = c.lampada;
        // embutida: só o aro aparece
        m.caixa(x - 0.15, x + 0.15, y - 0.012, y, z - 0.15, z + 0.15, acabamento('liso', '#f7f5ee', { aspereza: 0.6 }), 'ftedb');
      }
    });
  }

  /** A grossura da laje à mostra: na fachada e em volta do vazio da escada. */
  private bordas(andar: Andar, aberto: boolean): void {
    const { planta } = this;
    const lajes = andar.lajes ?? [];
    const y0 = andar.y - (andar.laje ?? 0);
    for (const r of lajes) {
      for (const [emX, meio, a, b, fora] of [[true, r[1], r[0], r[2], -1], [true, r[3], r[0], r[2], 1], [false, r[0], r[1], r[3], -1], [false, r[2], r[1], r[3], 1]] as const) {
        // o que outra laje encosta não aparece
        let livres: [number, number][] = [[a, b]];
        for (const o of lajes) {
          if (o === r) continue;
          const [p0, p1, q0, q1] = emX ? [o[1], o[3], o[0], o[2]] : [o[0], o[2], o[1], o[3]];
          if (meio + fora * 0.01 < p0 || meio + fora * 0.01 > p1) continue;
          livres = livres.flatMap(([s0, s1]): [number, number][] => [[s0, Math.min(s1, q0)], [Math.max(s0, q1), s1]]).filter(([s0, s1]) => s1 - s0 > 0.01);
        }
        for (const [s0, s1] of livres) {
          const s = (s0 + s1) / 2;
          const c = this.em(andar, emX ? s : meio + fora * 0.1, emX ? meio + fora * 0.1 : s);
          if ((!c || !!c.aberto) !== aberto) continue;
          const [x0, x1, z0, z1] = emX ? [s0, s1, meio, meio] : [meio, meio, s0, s1];
          this.pincel(c, andar, (m) => m.caixa(x0, x1, y0, andar.y, z0, z1, acabar(planta, c?.parede ?? planta.fora), emX ? (fora > 0 ? 'f' : 't') : fora > 0 ? 'd' : 'e'));
        }
      }
    }
  }

  private salaDe(x: number, y: number, z: number): number {
    return salaEm(this.planta, x, y, z);
  }

  private escada(e: Escada): void {
    const { planta, t: { dentro: m } } = this;
    const [ex0, ez0, ex1, ez1] = e.area;
    // o lance de baixo é do térreo; o patamar e o de cima já recebem a luz do corredor
    const semente = this.salaDe((ex0 + ex1) / 2, e.y0 > 0 ? e.y1 + 1.5 : 1, (ez0 + ez1) / 2);
    const [piso, corpo] = [acabar(planta, e.piso), acabar(planta, e.corpo)];
    m.com({ solo: e.y0 - 0.4, semente }, () => {
      if (!e.degraus) {
        const [x0, z0, x1, z1] = e.area;
        m.com({ classe: 'chao' }, () => m.piso(x0, x1, e.y1, z0, z1, piso));
        m.caixa(x0, x1, e.y1 - 0.12, e.y1, z0, z1, corpo, 'ftedb');
        return;
      }
      const { dx, dz, largura, pisada, espelho, pe, corre } = lance(e);
      // para a frente de quem desce: cada espelho é uma face virada para quem sobe
      m.em({ x: pe[0], z: pe[1], dx: -dz, dz: dx }, () => {
        const l = largura / 2;
        const cheia = e.y0 === 0;
        const baixo = (d: number) => (cheia ? e.y0 : Math.max(e.y0 - 0.12, e.y0 + (d / corre) * (e.y1 - e.y0 - espelho) - 0.1));
        for (let k = 0; k < e.degraus; k++) {
          const [y0, y1, z0, z1] = [e.y0 + k * espelho, e.y0 + (k + 1) * espelho, k * pisada, (k + 1) * pisada];
          // x local corre com a largura e z local desce a escada
          m.placa(-l, l, y0, y1 - 0.02, -z0, corpo);
          if (k === e.degraus - 1) break;
          m.caixa(-l, l, y1 - 0.025, y1, -z1, -z0 + 0.02, piso, 'ftedcb');
          for (const s of [-1, 1]) {
            const canto: P3[] = [[s * l, baixo(z0), -z0], [s * l, baixo(z1), -z1], [s * l, y1 - 0.02, -z1], [s * l, y1 - 0.02, -z0]];
            m.face(s > 0 ? canto : canto.reverse(), corpo);
          }
          if (!cheia) m.face([[-l, baixo(z1), -z1], [l, baixo(z1), -z1], [l, baixo(z0), -z0], [-l, baixo(z0), -z0]], corpo);
        }
      });
    });
    const g = guardaDoLance(e);
    if (g) m.com({ semente }, () => this.corrimao(e, m));
  }

  /** Guarda-corpo inclinado, de barras em pé. */
  private corrimao(e: Escada, m: Malha): void {
    const { dx, dz, corre, largura, espelho, pisada, pe } = lance(e);
    const [gx, gz] = DIRECAO[e.guarda!];
    const a = acabar(this.planta, 'ferro');
    const em = (d: number, y: number): P3 => [pe[0] + dx * d + gx * (largura / 2 + 0.02), y, pe[1] + dz * d + gz * (largura / 2 + 0.02)];
    const nariz = (d: number) => e.y0 + espelho + (d / corre) * (e.y1 - e.y0 - espelho);
    m.tubo(em(0, nariz(0) + 0.9), em(corre, nariz(corre) + 0.9), 0.022, a, 6);
    m.tubo(em(0, nariz(0) + 0.08), em(corre, nariz(corre) + 0.08), 0.014, a, 5);
    m.com({ classe: 'miudo' }, () => {
      for (let d = 0.02; d < corre; d += pisada / 2) m.tubo(em(d, nariz(d) + 0.08), em(d, nariz(d) + 0.9), 0.009, a, 4);
    });
  }

  private guarda(g: Guarda, m: Malha): void {
    const a = acabar(this.planta, g.tinta);
    const [x0, z0, x1, z1] = g.linha;
    const emX = Math.abs(z0 - z1) < 1e-3;
    const l = emX ? x1 - x0 : z1 - z0;
    const q = emX ? { x: x0, z: z0, dx: 1, dz: 0 } : { x: x0, z: z0, dx: 0, dz: 1 };
    m.em(q, () => {
      m.caixa(0, l, g.y + g.alto - 0.04, g.y + g.alto, -0.03, 0.03, a, 'ftedcb');
      if (g.tipo === 'ferro') return barras(m, 0, l, g.y + 0.06, g.y + g.alto - 0.03, 0, a);
      const n = Math.max(1, Math.round(l / 1.15));
      for (let k = 0; k <= n; k++) {
        const x = Math.min(l - 0.04, Math.max(0, (l * k) / n - 0.02));
        m.caixa(x, x + 0.04, g.y - 0.12, g.y + g.alto - 0.04, -0.03, 0.03, a, 'fted');
      }
      m.caixa(0, l, g.y + 0.06, g.y + 0.09, -0.015, 0.015, a, 'ftcb');
    });
    if (g.tipo === 'vidro') this.t.foraVidro.em(q, () => this.t.foraVidro.placa(0.02, l - 0.02, g.y + 0.09, g.y + g.alto - 0.04, 0, a));
  }

  private muros(): void {
    const { planta, t: { fora } } = this;
    for (const w of planta.muros) {
      const [x0, z0, x1, z1] = w.linha;
      const emX = Math.abs(z0 - z1) < 1e-3;
      const [s0, s1] = emX ? [x0, x1] : [z0, z1];
      const a = acabar(planta, w.tinta);
      // ao longo do muro, com a base no meio dele
      fora.em(emX ? { x: 0, z: z0, dx: 1, dz: 0 } : { x: x0, z: 0, dx: 0, dz: 1 }, () => {
        const h = MURO / 2;
        for (const [p, q] of (w.portinha ? [[s0, w.portinha.de], [w.portinha.ate, s1]] : [[s0, s1]]) as [number, number][]) {
          fora.caixa(p, q, -ALICERCE, w.alto, -h, h, a, 'fted', { topo: w.alto });
          fora.caixa(p, q, w.alto, w.alto + 0.04, -h - 0.02, h + 0.02, acabamento('concreto', '#b9b5ab', { sujeira: 0.5 }), 'ftedcb');
          if (w.gradil) fora.com({ classe: 'miudo' }, () => barras(fora, p, q, w.alto + 0.04, w.gradil!.ate, 0, acabar(planta, w.gradil!.tinta)));
        }
        if (w.portinha) fora.caixa(w.portinha.de, w.portinha.ate, -ALICERCE, 0.005, -h, h, a, 'ftc');
      });
    }
    for (const [x, y, z] of planta.lanternas) fora.com({ classe: 'miudo' }, () => {
      const [ferro, vidro] = [acabamento('liso', '#2b2d30', { aspereza: 0.6 }), acabamento('liso', '#e8e2d2', { aspereza: 0.4 })];
      fora.caixa(x - 0.06, x + 0.06, y, y + 0.02, z - 0.06, z + 0.06, ferro, 'ftedc');
      fora.caixa(x - 0.05, x + 0.05, y + 0.02, y + LANTERNA, z - 0.05, z + 0.05, vidro, 'fted');
      fora.caixa(x - 0.07, x + 0.07, y + LANTERNA, y + LANTERNA + 0.02, z - 0.07, z + 0.07, ferro);
    });
    this.motor();
  }

  /** O que é do portão e não anda: o trilho no chão, a soleira do vão, o motor com o pinhão e o guia no alto do muro. */
  private motor(): void {
    const { planta: { portao: p }, t: { fora } } = this;
    const { x0, x1, z0, z1, alto } = motorDoPortao(p);
    const aco = acabamento('liso', '#8b8f91', { aspereza: 0.45, metal: true });
    const [vao, s] = [p.ate - p.de, p.abre === 'esquerda' ? -1 : 1];
    const [t0, t1] = [Math.min(p.de, p.de + s * (vao + 0.2)), Math.max(p.ate, p.ate + s * (vao + 0.2))];
    fora.caixa(p.de, p.ate, -ALICERCE, 0.002, 0, TRILHO + 0.05, acabamento('cimentado', '#b8b4aa', { sujeira: 0.4 }), 'ftc');
    fora.com({ classe: 'miudo' }, () => {
      fora.caixa(t0, t1, 0, 0.012, TRILHO - 0.012, TRILHO + 0.012, aco, 'ftcde');
      const caixa = acabamento('liso', '#3c4043', { aspereza: 0.7 });
      fora.caixa(x0 - 0.03, x1 + 0.03, 0, 0.05, z0 - 0.02, z1 + 0.03, acabamento('concreto', '#b4b0a7'), 'ftedc');
      fora.caixa(x0, x1, 0.05, alto, z0 + 0.03, z1, caixa, 'ftedc');
      fora.caixa(x0 + 0.02, x1 - 0.02, alto, alto + 0.02, z0 + 0.05, z1 - 0.02, caixa, 'ftedc');
      fora.placa((x0 + x1) / 2 - 0.04, (x0 + x1) / 2 + 0.04, alto - 0.09, alto - 0.05, z1 + 0.002, acabamento('liso', '#d7a531'));
      // o pinhão, que empurra a cremalheira da folha
      fora.tubo([(x0 + x1) / 2, 0.2, z0 + 0.03], [(x0 + x1) / 2, 0.2, z0 - 0.01], 0.045, aco, 8, 0.045, true);
      // duas roldanas em pé seguram a folha em cima
      const x = s < 0 ? p.de - 0.12 : p.ate + 0.12;
      fora.caixa(x - 0.09, x + 0.09, p.alto - 0.16, p.alto - 0.12, MURO, TRILHO + 0.08, aco, 'ftedcb');
      for (const z of [TRILHO - 0.045, TRILHO + 0.045]) fora.tubo([x, p.alto - 0.12, z], [x, p.alto - 0.02, z], 0.018, caixa, 6, 0.018, true);
    });
  }

  /** O chão do lote para um dedo antes da divisa: rente à face do muro, a beirada dele aparecia como um risco claro. */
  private recuado([x0, z0, x1, z1]: Ret): Ret {
    const [meia, fundo] = [this.planta.lote.frente / 2 - 0.02, this.planta.lote.fundo - 0.02];
    return [Math.max(x0, -meia), Math.max(z0, 0.02), Math.min(x1, meia), Math.min(z1, fundo)];
  }

  private quintal({ area, tinta }: Chao): void {
    const { planta, t: { fora } } = this;
    const [x0, z0, x1, z1] = this.recuado(area);
    fora.com({ classe: 'chao' }, () => fora.piso(x0, x1, 0, z0, z1, acabar(planta, tinta)));
  }

  /** Blocos soltos em espinha de peixe, cada um de um tom, por cima do piso liso. */
  private *blocos({ area, tinta }: Chao): Generator<void> {
    const { camada, relevo } = this.planta.tintas[tinta]!;
    if (relevo?.tipo !== 'espinha') return;
    const [x0, z0, x1, z1] = this.recuado(area);
    const { bloco: w, junta, tons } = relevo;
    const { perto } = this.t;
    // `chao`, e não `tinta`: a tinta do chão é puxada para a frente na conta da profundidade, e aparecia através da mureta
    perto.piso(x0, x1, 0.003, z0, z1, acabamento(camada, junta, { classe: 'chao' }));
    const r = sorteio(918);
    const cores = tons.map((c) => acabamento(camada, c, { classe: 'chao' }));
    const por = (a: number, b: number, l: number, f: number) => {
      const [p0, p1, q0, q1] = [Math.max(x0, a * w + FRESTA), Math.min(x1, (a + l) * w - FRESTA), Math.max(z0, b * w + FRESTA), Math.min(z1, (b + f) * w - FRESTA)];
      const a0 = cores[Math.floor(r() * cores.length)]!;
      if (p1 - p0 > 0.01 && q1 - q0 > 0.01) perto.piso(p0, p1, 0.006, q0, q1, a0);
    };
    // a cada volta, um deitado e um em pé; a fileira seguinte começa um bloco para o lado
    for (let k = Math.floor(z0 / w) - 3; k <= Math.ceil(z1 / w); k++) {
      const resto = (((k - Math.floor(x0 / w)) % 4) + 4) % 4;
      for (let a = Math.floor(x0 / w) - 4 + resto; a * w < x1; a += 4) {
        por(a, k, 2, 1);
        por(a, k + 1, 1, 2);
      }
      if (k % 6 === 0) yield;
    }
    yield;
  }

  private movel(mo: Andar['moveis'][number], andar: Andar): void {
    const { planta, t } = this;
    const { l, f, a, y } = dimensoes(mo);
    const [fx, fz] = DIRECAO[OLHA[mo.giro ?? 0]!];
    const c = this.em(andar, mo.x, mo.z);
    const q = { x: mo.x, z: mo.z, y: andar.y + y, dx: fz, dz: -fx };
    // `solo` é na base local: o pé do móvel, menos o que ele já está acima do piso
    t.dentro.em(q, () => t.dentroVidro.em(q, () => t.dentro.com({ solo: -y, semente: c ? this.numeros.get(c)! : this.numeros.size }, () => {
      MOVEIS[mo.tipo]!.desenhar({ m: t.dentro, v: t.dentroVidro, tinta: (n) => acabar(planta, n) }, l, f, a, mo.tinta ? acabar(planta, mo.tinta) : null);
    })));
  }
}

/** A folha sozinha, fechada, com a origem no canto da dobradiça: x corre com ela e z a atravessa. `mais` e `menos` são os cômodos de cada lado. */
export function desenharFolha(m: Malha, v: Malha, planta: Planta, f: Folha, [mais, menos]: readonly [number, number]): void {
  const [l, a] = [f.s1 - f.s0, acabar(planta, f.tinta)];
  const puxador = acabamento('liso', '#a9adaf', { aspereza: 0.4, metal: true });
  if (f.tipo === 'portinha') return barras(m, 0.02, l - 0.02, 0.05, f.alto, 0, a);
  if (f.tipo === 'correr') {
    m.com({ semente: mais }, () => {
      esquadria(m, 0, l, 0.045, f.alto - 0.045, -0.018, 0.045, a, 0.012);
      v.placa(0.04, l - 0.04, 0.09, f.alto - 0.09, -0.018, a);
      m.caixa(0.012, 0.035, 0.95, 1.15, -0.03, 0.0, puxador, 'fted');
    });
    return;
  }
  const [x0, x1, y1] = [0.022, l - 0.022, f.alto - 0.022];
  for (const z of [1, -1]) {
    m.com({ solo: -0.3, semente: z > 0 ? mais : menos }, () => {
      m.caixa(x0, x1, 0.008, y1, -0.018, 0.018, a, z > 0 ? 'fedcb' : 't', { girar: true });
      m.caixa(x1 - 0.09, x1 - 0.05, 0.94, 1.1, z > 0 ? 0.018 : -0.022, z > 0 ? 0.022 : -0.018, puxador, 'ftedcb');
      m.tubo([x1 - 0.07, 1.04, z * 0.02], [x1 - 0.07, 1.04, z * 0.06], 0.009, puxador, 5);
      m.tubo([x1 - 0.07, 1.04, z * 0.06], [x1 - 0.19, 1.035, z * 0.06], 0.009, puxador, 5, 0.008, true);
    });
  }
}

/** O portão, com a ponta que fecha em x = 0 e o corpo para trás dela, em x negativo. `dentro` diz de que lado, em z, fica a garagem. */
export function desenharPortao(m: Malha, planta: Planta, l: number, vao: number, dentro: 1 | -1): void {
  const { alto, desenho, tinta } = planta.portao;
  const a = acabar(planta, tinta);
  const [y0, y1] = [0.07, alto];
  if (desenho === 'barras') {
    barras(m, -l, 0, y0, y1, 0, a, 0.12, 0.013);
    m.caixa(-l, 0, 1.05, 1.1, -0.018, 0.018, a, 'ftcb');
    // o contraventamento que não deixa a folha abrir em losango
    for (const x of [-l * 0.34, -l * 0.67]) m.caixa(x - 0.025, x + 0.025, y0, y1, -0.02, 0.02, a, 'fted');
  } else if (desenho === 'chapa') {
    m.caixa(-l, 0, y0, y1, -0.02, 0.02, a, 'ftedcb');
    for (let x = -l + 0.3; x < -0.1; x += 0.3) m.caixa(x - 0.012, x + 0.012, y0, y1, -0.03, 0.03, a, 'fted');
  } else {
    barras(m, -l, 0, y0, y1, 0, a, 9);
    for (let y = y0 + 0.08; y < y1 - 0.1; y += 0.13) m.caixa(-l + 0.05, -0.05, y, y + 0.09, -0.015, 0.015, a, 'ftcb');
  }
  const aco = acabamento('liso', '#6d7173', { aspereza: 0.5, metal: true });
  for (const x of [-0.45, -vao + 0.35]) m.caixa(x - 0.05, x + 0.05, 0.012, 0.09, -0.018, 0.018, aco, 'ftedcb');
  // a cremalheira, que o pinhão do motor puxa: uma barra com os dentes para baixo
  const [z0, z1] = dentro > 0 ? [0.02, 0.045] : [-0.045, -0.02];
  m.caixa(-l, 0, 0.255, 0.275, z0, z1, aco, 'ftedcb');
  for (let x = -l + 0.02; x < -0.02; x += 0.045) m.caixa(x, x + 0.022, 0.24, 0.255, z0, z1, aco, 'fted');
}
