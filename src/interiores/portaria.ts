import type { Lugar3D } from '../mapa/pedaco';
import { trazer } from '../mapa/pedaco';
import { type Bloco, type Indice, type Predio, chaveBloco } from '../real/formato';
import { chaoDe } from '../real/gerar';
import { Vizinhanca } from '../real/moradas';
import type { Relevo } from '../real/relevo';
import type { Chao } from '../real/terreno';
import { type Unidade, semParede, unidadesDe } from './casco';
import { type Montagem, montarInterior } from './montar';

/*
 * Quem sabe, dentro do obreiro, que portas há em volta de um ponto e o que há atrás de cada uma. Nada é gravado: tudo sai dos
 * mesmos blocos que desenham a rua, e só do que está perto de quem anda a pé.
 */

export interface Entrada {
  id: string;
  /** O meio da porta, na linha da parede e na altura do piso, de costas para o prédio. */
  lugar: Lugar3D;
  meia: number;
  /** O contorno do térreo em volta, no quadro da porta: x0, z0, x1, z1. */
  area: readonly [number, number, number, number];
  /** Sem porta que dê para abrir: fica trancada. */
  tranca: boolean;
}

/** Folga (m) em volta de um lote reservado: o que há nele é de outra conta. */
const DO_LOTE = 1;
/** De quantos blocos se guardam o chão e a vizinhança. */
const GUARDADOS = 9;

interface Quadra {
  bloco: Bloco | null;
  chao: Chao;
  viz: Vizinhanca;
  /** Nulo para o lote aberto, em que não há porta. */
  portas: Map<Predio, Unidade[] | null>;
}

/** Prédio que não abre continua tendo um lugar para bater na porta: o meio da frente. */
function naFrente(p: Predio, altura: number): Lugar3D {
  const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
  return { x: (a[0] + b[0]) / 2, y: altura, z: (a[1] + b[1]) / 2, rumo: Math.atan2(-(b[1] - a[1]), b[0] - a[0]) };
}

export class Portaria {
  private readonly quadras = new Map<string, Promise<Quadra>>();

  constructor(private readonly indice: Indice, private readonly relevo: Promise<Relevo>, private readonly bloco: (i: number, j: number) => Promise<Bloco | null>) {}

  private quadra(i: number, j: number): Promise<Quadra> {
    const k = chaveBloco(i, j);
    const ja = this.quadras.get(k);
    this.quadras.delete(k);
    const q = ja ?? (async (): Promise<Quadra> => {
      const pedidos = [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => this.bloco(i + a, j + b)));
      const [vizinhos, relevo] = [(await Promise.all(pedidos)).filter((b): b is Bloco => b !== null), await this.relevo];
      return { bloco: vizinhos.find((b) => b.i === i && b.j === j) ?? null, chao: chaoDe(vizinhos, relevo.altura, Object.values(this.indice.lotes ?? {})), viz: new Vizinhanca(vizinhos), portas: new Map() };
    })();
    this.quadras.set(k, q);
    for (const velha of this.quadras.keys()) {
      if (this.quadras.size <= GUARDADOS) break;
      this.quadras.delete(velha);
    }
    return q;
  }

  /** Lote de quem tem construção própria: a casa do personagem, as geminadas com ela, o restaurante. */
  private reservado(x: number, z: number): boolean {
    return Object.values(this.indice.lotes ?? {}).some((l) => {
      const [u, v] = trazer(l, x, z);
      return Math.abs(u) < l.frente / 2 + DO_LOTE && v > -DO_LOTE && v < l.fundo + DO_LOTE;
    });
  }

  private unidades(q: Quadra, p: Predio): Unidade[] | null {
    let us = q.portas.get(p);
    if (us === undefined) {
      try {
        us = unidadesDe(p, q.chao, q.viz);
        if (!us.length && semParede(p, q.chao, q.viz)) us = null;
      } catch {
        us = [];
      }
      q.portas.set(p, us);
    }
    return us;
  }

  /** As portas a menos de `raio` metros. */
  async entradas(x: number, z: number, raio: number): Promise<Entrada[]> {
    const { lado } = this.indice;
    const saida: Entrada[] = [];
    for (let j = Math.floor((z - raio) / lado); j <= Math.floor((z + raio) / lado); j++) for (let i = Math.floor((x - raio) / lado); i <= Math.floor((x + raio) / lado); i++) {
      const q = await this.quadra(i, j);
      q.bloco?.predios.forEach((p, n) => {
        if (p.uso === 'terreno' || !p.contorno.some(([a, b]) => Math.hypot(a - x, b - z) < raio + 12)) return;
        const us = this.unidades(q, p);
        if (!us) return;
        const id = `${chaveBloco(i, j)}#${n}`;
        const lugares = us.length ? us.map((u, k) => ({ id: `${id}|${k}`, lugar: u.lugar, meia: u.porta.meia, tranca: false })) : [{ id, lugar: naFrente(p, q.chao.altura(...frenteDe(p))), meia: 0.45, tranca: true }];
        for (const e of lugares) {
          if (Math.hypot(e.lugar.x - x, e.lugar.z - z) > raio || this.reservado(e.lugar.x, e.lugar.z)) continue;
          const c = p.contorno.map(([a, b]) => trazer(e.lugar, a, b));
          const [xs, zs] = [c.map((v) => v[0]), c.map((v) => v[1])];
          saida.push({ ...e, area: [Math.min(...xs), Math.min(...zs), Math.max(...xs), Math.max(...zs)] });
        }
      });
    }
    return saida;
  }

  /** O interior atrás desta porta, no andar pedido; nulo quando ela não abre. */
  async montar(id: string, nivel: number): Promise<Montagem | null> {
    const [, i, j, n, k] = /^(-?\d+)_(-?\d+)#(\d+)\|(\d+)$/.exec(id)?.map(Number) ?? [];
    if (k === undefined) return null;
    const q = await this.quadra(i!, j!);
    const p = q.bloco?.predios[n!];
    const u = p && this.unidades(q, p)?.[k];
    const m = u && montarInterior(id, u, nivel);
    return m && typeof m !== 'string' ? m : null;
  }
}

function frenteDe(p: Predio): [number, number] {
  const { x, z } = naFrente(p, 0);
  return [x, z];
}
