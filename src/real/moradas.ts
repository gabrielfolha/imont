import { type Edificio, planejarEdificio } from '../cenario/construcao/bairro/edificio';
import { planejarLoteMurado } from '../cenario/construcao/bairro/lote-murado';
import { type Morada, planejar } from '../cenario/construcao/bairro/morada';
import { areaDe } from '../cenario/construcao/paredes';
import type { P3 as Ponto3 } from '../cenario/malha';
import { cruz, deEixos, unitario } from '../fisica/matematica';
import { tipoDoPredio } from '../marcos/bloco';
import { noCentro } from './centro';
import { levar } from '../mapa/pedaco';
import type { Bloco, LoteReservado, Predio } from './formato';
import type { P3, Tecelao } from './malha';
import { CORES, HORAS_DE_DORMIR, type Parado, TODAS_AS_HORAS, modeloPor } from './parados';
import { sorteio } from './predios';
import type { Chao } from './terreno';
import { pinturaDe } from './vistos';
import { Pista } from './vias';

/*
 * A ponte entre o contorno do mapa e a casa de bairro (src/cenario/construcao/bairro): junta o que a casa precisa saber
 * do lugar (terreno, calçada, guia rebaixada, vizinhos) e leva à física e à fila de carros parados o que ela tem de sólido.
 */

const CASAS: ReadonlySet<Predio['uso']> = new Set(['casa', 'sobrado', 'edicula']);
export const eMorada = (p: Predio): boolean => CASAS.has(p.uso);

const CELULA = 24;
/** O que há em volta de um bloco: os contornos de todos os prédios e onde a guia é rebaixada. */
export class Vizinhanca {
  private readonly predios = new Map<string, Predio[]>();
  private readonly terrenos = new Map<string, Predio[]>();
  private readonly guias = new Map<string, [number, number][]>();

  constructor(blocos: readonly Bloco[]) {
    const por = <T>(m: Map<string, T[]>, i: number, j: number, v: T) => void (m.get(`${i},${j}`) ?? m.set(`${i},${j}`, []).get(`${i},${j}`)!).push(v);
    for (const b of blocos) {
      for (const p of b.predios) {
        const [xs, zs] = [p.contorno.map((q) => q[0]), p.contorno.map((q) => q[1])];
        for (let j = Math.floor(Math.min(...zs) / CELULA); j <= Math.floor(Math.max(...zs) / CELULA); j++) for (let i = Math.floor(Math.min(...xs) / CELULA); i <= Math.floor(Math.max(...xs) / CELULA); i++) por(p.uso === 'terreno' ? this.terrenos : this.predios, i, j, p);
      }
      for (const v of b.vias) {
        if (!v.rebaixos.length) continue;
        const pista = new Pista(v);
        for (const r of v.rebaixos) {
          const q = pista.quadro(r.s);
          const u = r.lado * (v.g + v.calcada[r.lado > 0 ? 0 : 1]);
          const [x, z] = [q.x + q.nx * u, q.z + q.nz * u];
          por(this.guias, Math.floor(x / CELULA), Math.floor(z / CELULA), [x, z]);
        }
      }
    }
  }

  private dono(lotes: ReadonlyMap<string, readonly Predio[]>, x: number, z: number, menos: Predio): Predio | undefined {
    return lotes.get(`${Math.floor(x / CELULA)},${Math.floor(z / CELULA)}`)?.find((p) => {
      if (p === menos) return false;
      const c = p.contorno;
      let sim = false;
      for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
        const [[ax, az], [bx, bz]] = [c[i]!, c[j]!];
        if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) sim = !sim;
      }
      return sim;
    });
  }

  /** Há um prédio, que não seja `menos`, em cima deste ponto. */
  ocupado(x: number, z: number, menos: Predio): boolean {
    return this.dono(this.predios, x, z, menos) !== undefined;
  }

  /** Quantos andares tem o lote que cobre este ponto, que não seja `menos`: 0 é terreno vazio e -1 é não haver nenhum. */
  andares = (x: number, z: number, menos: Predio): number => this.dono(this.predios, x, z, menos)?.andares ?? (this.dono(this.terrenos, x, z, menos) ? 0 : -1);

  entradasPerto(x: number, z: number): [number, number][] {
    const [i, j] = [Math.floor(x / CELULA), Math.floor(z / CELULA)];
    const saida: [number, number][] = [];
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) saida.push(...(this.guias.get(`${a},${b}`) ?? []));
    return saida;
  }
}

/** Passo da grade com que o terreno é desenhado (gerar.ts). */
const PASSO = 2;
/** Altura do terreno como ele é desenhado, em triângulos de 2 m: é por cima deles que a garagem e o caminho são assentados. */
class Assente {
  private readonly nos = new Map<number, number>();
  constructor(private readonly chao: Chao) {}
  private no(i: number, j: number): number {
    const k = i * 100003 + j;
    let y = this.nos.get(k);
    if (y === undefined) this.nos.set(k, (y = this.chao.altura(i * PASSO, j * PASSO)));
    return y;
  }
  altura = (x: number, z: number): number => {
    const [i, j] = [Math.floor(x / PASSO), Math.floor(z / PASSO)];
    const [u, v] = [x / PASSO - i, z / PASSO - j];
    const [a, b, c, d] = [this.no(i, j), this.no(i + 1, j), this.no(i, j + 1), this.no(i + 1, j + 1)];
    const malha = u + v < 1 ? a + (b - a) * u + (c - a) * v : d + (c - d) * (1 - u) + (b - d) * (1 - v);
    return Math.max(malha, this.chao.altura(x, z)) + 0.05;
  };
}
const assentes = new WeakMap<Chao, Assente>();

const assenteDe = (chao: Chao): Assente => {
  const a = assentes.get(chao) ?? new Assente(chao);
  assentes.set(chao, a);
  return a;
};

/** Mais perto que isto do vizinho, a parede é de divisa: ali não cabe beiral nem abre janela. */
const COLADA = 0.15;
/** Os lados que o preparo da cidade já marcou e os que dá para ver encostados em outra construção. */
export function divisasDe(p: Predio, viz: Vizinhanca): number[] {
  const marcados = (p as { divisas?: readonly number[] }).divisas ?? [];
  return p.contorno.flatMap(([ax, az], k) => {
    if (marcados.includes(k)) return [k];
    const [bx, bz] = p.contorno[(k + 1) % p.contorno.length]!;
    const l = Math.hypot(bx - ax, bz - az);
    if (k === p.frente || l < 2) return [];
    const encosta = [0.25, 0.5, 0.75].filter((t) => viz.ocupado(ax + (bx - ax) * t - ((bz - az) / l) * COLADA, az + (bz - az) * t + ((bx - ax) / l) * COLADA, p));
    return encosta.length > 1 ? [k] : [];
  });
}

/** A casa deste contorno, ou nulo quando ele não é casa ou não tem quinas retas (aí fica com o desenho genérico). */
export function moradaDe(p: Predio, chao: Chao, viz: Vizinhanca): Morada | null {
  if (!eMorada(p)) return null;
  const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
  // as coladas iguais saem do mesmo projeto
  const fileira = p.geminada !== true && p.geminada;
  return planejar({
    contorno: p.contorno, frente: p.frente, andares: Math.max(1, p.andares), semente: fileira ? Math.abs(Math.round(fileira[0] * 7 + fileira[1] * 131)) % 65536 : p.semente, edicula: p.uso === 'edicula', divisas: divisasDe(p, viz),
    chao: chao.altura, assente: assenteDe(chao).altura, borda: (x, z) => chao.medir(x, z).borda, ocupado: (x, z) => viz.ocupado(x, z, p), entradas: viz.entradasPerto((a[0] + b[0]) / 2, (a[1] + b[1]) / 2), telhado: p.telhado,
    ...(fileira && { modelo: fileira }), ...(!p.porRegra && { geminada: p.geminada === true }),
  });
}

/** Até quanto a frente se afasta da calçada e ainda recebe loja no térreo. */
const COLADO = 2.2;
/** Prédio que é das lojas do térreo para cima: quem o ergue é src/marcos/comercios/predio.ts. */
function temLoja(p: Predio, comercio: string | null, chao: Chao): boolean {
  if (p.terreo) return p.terreo.length > 0;
  const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
  const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  // sem saber o que há embaixo, seis em cada dez no centro têm loja; o resto é garagem e portaria
  return comercio === 'apartamentos' && noCentro(x, z) && chao.medir(x, z).borda < COLADO && (Math.imul(p.semente ^ (p.semente >>> 11), 2246822519) >>> 0) / 4294967296 < 0.6;
}

const feitos = new WeakMap<Predio, { chao: Chao; e: Edificio | null }>();
/** Moradia de três andares ou mais e galpão grande: o que não é comércio (src/marcos/comercios) nem casa. */
export function edificioDe(p: Predio, chao: Chao, viz?: Vizinhanca): Edificio | null {
  if (p.uso !== 'predio' && p.uso !== 'galpao') return null;
  const pronto = feitos.get(p);
  if (pronto?.chao === chao) return pronto.e;
  const comercio = tipoDoPredio(p);
  const meu = p.uso === 'galpao' ? comercio === null : p.andares >= 3 && (comercio === null || comercio === 'apartamentos' || (p.andares >= 6 && areaDe(p.contorno) > 700));
  const e = meu && !(p.uso === 'predio' && temLoja(p, comercio, chao)) ? planejarEdificio({
    contorno: p.contorno, frente: p.frente, andares: p.andares, semente: p.semente, uso: p.uso === 'galpao' ? 'galpao' : 'moradia', altura: p.altura, telhado: p.telhado, pintura: pinturaDe(p),
    chao: chao.altura, assente: assenteDe(chao).altura, borda: (x, z) => chao.medir(x, z).borda,
    ...(viz && { vizinho: (x: number, z: number) => viz.andares(x, z, p) }),
  }) : null;
  feitos.set(p, { chao, e });
  return e;
}

/** O muro em volta de um terreno vazio. */
function loteMuradoDe(p: Predio, chao: Chao, viz: Vizinhanca): Obra | null {
  if (p.uso !== 'terreno') return null;
  const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
  return planejarLoteMurado({ contorno: p.contorno, frente: p.frente, semente: p.semente, chao: chao.altura, entradas: viz.entradasPerto((a[0] + b[0]) / 2, (a[1] + b[1]) / 2) });
}

/** O que se ergue neste contorno com o desenho e a física do mesmo plano. Nulo quando fica com o desenho genérico. */
export const obraDe = (p: Predio, chao: Chao, viz: Vizinhanca): Obra | null => moradaDe(p, chao, viz) ?? edificioDe(p, chao, viz) ?? loteMuradoDe(p, chao, viz);
export type Obra = Pick<Morada, 'solidos' | 'pisos' | 'carros' | 'porta' | 'desenhar'> & Partial<Pick<Morada, 'cercados'>>;

/** Paredes, muros de divisa, pilares e piso de garagem como a física os sente: exatamente onde são desenhados. O fecho da frente, que se derruba, fica de fora. */
export function tecerObra(t: Tecelao, m: Obra): void {
  for (const s of m.solidos) {
    const c = s.contorno;
    const giro = Math.sign(c.reduce((q, p, i) => q + p[0] * c[(i + 1) % c.length]![1] - c[(i + 1) % c.length]![0] * p[1], 0)) || 1;
    for (let i = 0; i < c.length; i++) {
      const [a, b] = [c[i]!, c[(i + 1) % c.length]!];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.02) continue;
      const fora: P3 = [(giro * (b[1] - a[1])) / l, 0, (-giro * (b[0] - a[0])) / l];
      const q = [t.ponto('colisao', [a[0], s.base, a[1]]), t.ponto('colisao', [b[0], s.base, b[1]]), t.ponto('colisao', [a[0], s.topo, a[1]]), t.ponto('colisao', [b[0], s.topo, b[1]])] as const;
      t.tri('colisao', q[0], q[1], q[2], fora);
      t.tri('colisao', q[1], q[3], q[2], fora);
    }
  }
  for (const k of m.pisos) {
    const n = k.map((p) => t.ponto('sobMarco', [p[0], p[1], p[2]])) as [number, number, number, number];
    t.tri('sobMarco', n[0], n[1], n[2]);
    t.tri('sobMarco', n[0], n[2], n[3]);
  }
}

/** Os carros guardados na garagem e no quintal, no mesmo formato dos parados na rua. Os ids ficam acima dos deles. */
export function carrosGuardados(m: Obra, p: Predio): Parado[] {
  // casas iguais, carros não
  const outro = p.geminada ? p.semente : 0;
  return m.carros.map((c, i) => guardado(c.tras, c.frente, c.semente + outro, Math.imul(p.semente, 7) + i, TODAS_AS_HORAS));
}

/** O carro de quem mora num lote reservado, com a frente para a rua. */
export function carroDoLote({ x, y, z, rumo, carro }: LoteReservado): Parado[] {
  if (!carro) return [];
  const [u, v, semente, sai] = carro;
  const em = (d: number) => levar({ x, y, z, rumo }, [u, 0, v + d]);
  return [guardado(em(1.3), em(-1.3), semente, semente, sai ? HORAS_DE_DORMIR : TODAS_AS_HORAS)];
}

/** Um carro na garagem de alguém, entre o eixo de trás e o da frente. */
function guardado(tras: Ponto3, frente: Ponto3, semente: number, numero: number, horas: number): Parado {
  const r = sorteio(semente);
  const adiante = unitario([frente[0] - tras[0], frente[1] - tras[1], frente[2] - tras[2]]);
  // esquerda de quem dirige: na garagem o piso não tem caimento de lado
  const esquerda = unitario([adiante[2], 0, -adiante[0]]);
  const cima = unitario(cruz(adiante, esquerda));
  const acaso = r();
  return {
    id: (0x80000000 + (numero & 0x7fffffff)) >>> 0, x: (tras[0] + frente[0]) / 2, y: (tras[1] + frente[1]) / 2, z: (tras[2] + frente[2]) / 2,
    rot: deEixos(cruz(cima, adiante), cima, adiante), modelo: acaso, ficha: modeloPor(acaso).id, cor: CORES[Math.floor(r() * CORES.length)]!,
    vez: 0, jeito: 'garagem', volante: 0, horas,
  };
}
