import type { V3 } from '../../fisica/matematica';

/*
 * Por onde se anda a pé. Os formatos são os mesmos das calçadas e faixas da cidade,
 * então a rua de agora e a cidade inteira servem à mesma gente.
 */

/** Um trecho de calçada. `pontos` é o meio do caminho e `largura` o que dá para andar. */
export interface Passeio {
  id: string;
  pontos: readonly V3[];
  largura: number;
  /** Outros passeios ou travessias que se encontram em cada ponta. */
  ligaInicio: readonly string[];
  ligaFim: readonly string[];
}

/** Faixa de pedestre, de calçada a calçada. */
export interface Travessia {
  id: string;
  pontos: readonly [V3, V3];
  largura: number;
}

export interface RedeAPe {
  passeios: readonly Passeio[];
  travessias: readonly Travessia[];
}

const QUADRA = 24;
const grades = new WeakMap<RedeAPe, Map<string, Passeio[]>>();

/** As calçadas que passam a menos de `raio` metros deste ponto, e às vezes uma ou outra a mais. */
export function passeiosPerto(rede: RedeAPe, x: number, z: number, raio: number): Set<Passeio> {
  let g = grades.get(rede);
  if (!g) {
    grades.set(rede, (g = new Map()));
    for (const p of rede.passeios) {
      p.pontos.forEach((b, i) => {
        const a = p.pontos[Math.max(0, i - 1)]!;
        for (let q = Math.floor(Math.min(a[0], b[0]) / QUADRA); q <= Math.floor(Math.max(a[0], b[0]) / QUADRA); q++) {
          for (let r = Math.floor(Math.min(a[2], b[2]) / QUADRA); r <= Math.floor(Math.max(a[2], b[2]) / QUADRA); r++) {
            const k = `${q} ${r}`;
            const l = g!.get(k);
            if (!l) g!.set(k, [p]);
            else if (l.at(-1) !== p) l.push(p);
          }
        }
      });
    }
  }
  const saida = new Set<Passeio>();
  for (let q = Math.floor((x - raio) / QUADRA); q <= Math.floor((x + raio) / QUADRA); q++) {
    for (let r = Math.floor((z - raio) / QUADRA); r <= Math.floor((z + raio) / QUADRA); r++) for (const p of g.get(`${q} ${r}`) ?? []) saida.add(p);
  }
  return saida;
}

/** Um ponto na calçada: em que passeio, a quantos metros do começo, e quanto para o lado do meio. */
export interface Lugar {
  passeio: string;
  metros: number;
}

/** Um pedaço do trajeto. */
export interface Trecho {
  s0: number;
  s1: number;
  meia: number;
  travessia: Travessia | null;
}

const reta = (a: V3, b: V3) => Math.hypot(b[0] - a[0], b[2] - a[2]);
export const comprimento = (p: readonly V3[]): number => p.reduce((s, q, i) => (i ? s + reta(p[i - 1]!, q) : 0), 0);

/** O caminho inteiro de alguém: uma linha quebrada medida em metros, com o que se atravessa no meio. */
export class Trajeto {
  readonly total: number;
  private readonly acumulado: number[] = [];

  constructor(readonly pontos: readonly V3[], readonly trechos: readonly Trecho[]) {
    let s = 0;
    pontos.forEach((p, i) => this.acumulado.push((s += i ? reta(pontos[i - 1]!, p) : 0)));
    this.total = s;
  }

  private pedaco(s: number): number {
    let i = 1;
    while (i < this.pontos.length - 1 && this.acumulado[i]! < s) i++;
    return i;
  }

  /** Ponto a `s` metros do começo, com a direção de quem anda ali. */
  em(s: number): { x: number; z: number; dx: number; dz: number } {
    const i = this.pedaco(s);
    const [a, b] = [this.pontos[i - 1]!, this.pontos[i]!];
    const l = reta(a, b) || 1;
    const u = Math.min(1, Math.max(0, (s - this.acumulado[i - 1]!) / l));
    return { x: a[0] + (b[0] - a[0]) * u, z: a[2] + (b[2] - a[2]) * u, dx: (b[0] - a[0]) / l, dz: (b[2] - a[2]) / l };
  }

  /** Quanto do caminho já foi, para quem está em (x, z) e vinha em `s`. Só procura por perto, e quase não volta. */
  andado(x: number, z: number, s: number): number {
    let [melhor, menor] = [s, Infinity];
    for (let i = this.pedaco(Math.max(0, s - 0.5)); i < this.pontos.length && this.acumulado[i - 1]! <= s + 2.5; i++) {
      const [a, b] = [this.pontos[i - 1]!, this.pontos[i]!];
      const l = reta(a, b);
      if (l < 1e-6) continue;
      const u = Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / (l * l)));
      const aqui = Math.min(s + 2.5, Math.max(s - 0.5, this.acumulado[i - 1]! + u * l));
      const d = Math.hypot(x - a[0] - (b[0] - a[0]) * u, z - a[2] - (b[2] - a[2]) * u);
      if (d < menor - 1e-6) [melhor, menor] = [aqui, d];
    }
    return melhor;
  }

  trecho(s: number): Trecho {
    return this.trechos.find((t) => s <= t.s1) ?? this.trechos.at(-1)!;
  }

  /** A próxima travessia que ainda não começou. */
  proximaTravessia(s: number): Trecho | null {
    return this.trechos.find((t) => t.travessia && t.s0 >= s - 0.05) ?? null;
  }
}

/** Um caminho fora das calçadas, por pontos: do restaurante até a porta de um carro. */
export function trajetoLivre(pontos: readonly (readonly [x: number, z: number])[], largura = 0.8): Trajeto {
  const t = new Trajeto(pontos.map(([x, z]): V3 => [x, 0, z]), []);
  return new Trajeto(t.pontos, [{ s0: 0, s1: t.total, meia: largura / 2, travessia: null }]);
}

/** Mais que isto, em metros, ninguém vai a pé: a procura para. */
const LONGE_A_PE = 700;

interface Aresta {
  id: string;
  pontos: readonly V3[];
  meia: number;
  comprimento: number;
  travessia: Travessia | null;
}

/** Acha caminhos na rede. As pontas que se ligam viram um nó só. */
export class Caminhos {
  private readonly arestas = new Map<string, Aresta>();
  /** Nó de cada ponta: `<id>:0` começo, `<id>:1` fim. */
  private readonly no = new Map<string, number>();
  private readonly doNo: string[][] = [];

  constructor(readonly rede: RedeAPe) {
    for (const p of rede.passeios) this.arestas.set(p.id, { id: p.id, pontos: p.pontos, meia: p.largura / 2, comprimento: comprimento(p.pontos), travessia: null });
    for (const t of rede.travessias) this.arestas.set(t.id, { id: t.id, pontos: t.pontos, meia: t.largura / 2, comprimento: comprimento(t.pontos), travessia: t });
    for (const p of rede.passeios) {
      this.juntar(p, 0, p.ligaInicio);
      this.juntar(p, 1, p.ligaFim);
    }
  }

  private juntar(p: Passeio, ponta: 0 | 1, ligadas: readonly string[]): void {
    const aqui = ponta ? p.pontos.at(-1)! : p.pontos[0]!;
    const pontas = [`${p.id}:${ponta}`];
    for (const id of ligadas) {
      const o = this.arestas.get(id);
      if (!o) continue;
      pontas.push(`${id}:${reta(o.pontos[0]!, aqui) <= reta(o.pontos.at(-1)!, aqui) ? 0 : 1}`);
    }
    const n = pontas.map((q) => this.no.get(q)).find((v) => v !== undefined) ?? this.doNo.push([]) - 1;
    for (const q of pontas) {
      const antigo = this.no.get(q);
      if (antigo === n) continue;
      for (const r of antigo === undefined ? [q] : this.doNo[antigo]!.splice(0)) {
        this.no.set(r, n);
        this.doNo[n]!.push(r);
      }
    }
  }

  metros(id: string): number {
    return this.arestas.get(id)!.comprimento;
  }

  /** O ponto da calçada mais perto de (x, z), e a quantos metros dele. */
  achar(x: number, z: number): Lugar & { longe: number } {
    const perto = this.acharEntre(passeiosPerto(this.rede, x, z, 12), x, z);
    return perto.longe < 12 ? perto : this.acharEntre(this.rede.passeios, x, z);
  }

  private acharEntre(passeios: Iterable<Passeio>, x: number, z: number): Lugar & { longe: number } {
    let [melhor, menor]: [Lugar, number] = [{ passeio: '', metros: 0 }, Infinity];
    for (const p of passeios) {
      let s = 0;
      for (let i = 1; i < p.pontos.length; i++) {
        const [a, b] = [p.pontos[i - 1]!, p.pontos[i]!];
        const l = reta(a, b) || 1e-6;
        const u = Math.min(1, Math.max(0, ((x - a[0]) * (b[0] - a[0]) + (z - a[2]) * (b[2] - a[2])) / (l * l)));
        const d = Math.hypot(x - a[0] - (b[0] - a[0]) * u, z - a[2] - (b[2] - a[2]) * u);
        if (d < menor) [melhor, menor] = [{ passeio: p.id, metros: s + u * l }, d];
        s += l;
      }
    }
    return { ...melhor, longe: menor };
  }

  /** O caminho mais curto entre dois lugares, se dá para ir a pé. Atravessar custa um pouco mais do que os metros da faixa. */
  ir(de: Lugar, ate: Lugar): Trajeto | null {
    if (!this.arestas.has(de.passeio) || !this.arestas.has(ate.passeio)) return null;
    if (de.passeio === ate.passeio) return this.montar([[de.passeio, de.metros, ate.metros]]);
    const custo = new Map<number, number>();
    const veio = new Map<number, { de: number | null; aresta: string; volta: boolean }>();
    const fila = new Set<number>();
    const a = this.arestas.get(de.passeio)!;
    const chegar = (n: number, c: number, v: { de: number | null; aresta: string; volta: boolean }) => {
      if (c >= (custo.get(n) ?? Infinity)) return;
      custo.set(n, c);
      veio.set(n, v);
      fila.add(n);
    };
    const noDe = (ponta: string) => this.no.get(ponta);
    const [n0, n1] = [noDe(`${a.id}:0`), noDe(`${a.id}:1`)];
    if (n0 !== undefined) chegar(n0, de.metros, { de: null, aresta: a.id, volta: true });
    if (n1 !== undefined) chegar(n1, a.comprimento - de.metros, { de: null, aresta: a.id, volta: false });
    const b = this.arestas.get(ate.passeio)!;
    const [f0, f1] = [noDe(`${b.id}:0`), noDe(`${b.id}:1`)];
    let [fim, melhor] = [undefined as number | undefined, Infinity];
    while (fila.size) {
      let n = -1;
      for (const q of fila) if (n < 0 || custo.get(q)! < custo.get(n)!) n = q;
      fila.delete(n);
      const c = custo.get(n)!;
      if (c >= melhor || c > LONGE_A_PE) break;
      for (const [f, falta] of [[f0, ate.metros], [f1, b.comprimento - ate.metros]] as const) {
        if (f === n && c + falta < melhor) [fim, melhor] = [n, c + falta];
      }
      for (const ponta of this.doNo[n]!) {
        const [id, qual] = [ponta.slice(0, -2), ponta.slice(-1)];
        const e = this.arestas.get(id)!;
        const outro = noDe(`${id}:${qual === '0' ? 1 : 0}`);
        if (outro !== undefined && outro !== n) chegar(outro, c + e.comprimento + (e.travessia ? 6 : 0), { de: n, aresta: id, volta: qual === '1' });
      }
    }
    if (fim === undefined) return null;
    const passos: [string, number, number][] = [[b.id, fim === f0 && ate.metros <= b.comprimento ? 0 : b.comprimento, ate.metros]];
    if (f0 === f1) passos[0]![1] = ate.metros * 2 < b.comprimento ? 0 : b.comprimento;
    for (let n: number | null = fim; n !== null;) {
      const v: { de: number | null; aresta: string; volta: boolean } = veio.get(n)!;
      const l = this.metros(v.aresta);
      passos.unshift([v.aresta, v.de === null ? de.metros : v.volta ? l : 0, v.volta ? 0 : l]);
      n = v.de;
    }
    return this.montar(passos);
  }

  private montar(passos: [id: string, de: number, ate: number][]): Trajeto {
    const pontos: V3[] = [];
    const trechos: Trecho[] = [];
    let s = 0;
    const por = (p: V3) => {
      const u = pontos.at(-1);
      if (u && reta(u, p) < 1e-4) return;
      s += u ? reta(u, p) : 0;
      pontos.push(p);
    };
    for (const [id, de, ate] of passos) {
      const e = this.arestas.get(id)!;
      const partes = cortar(e.pontos, de, ate);
      por(partes[0]!);
      const s0 = s;
      partes.slice(1).forEach(por);
      trechos.push({ s0, s1: s, meia: e.meia, travessia: e.travessia });
    }
    if (pontos.length < 2) pontos.push([pontos[0]![0], pontos[0]![1], pontos[0]![2] + 0.01]);
    return new Trajeto(pontos, trechos);
  }
}

/** Pedaço da linha entre `de` e `ate` metros, no sentido pedido. */
function cortar(p: readonly V3[], de: number, ate: number): V3[] {
  const [a, b] = [Math.min(de, ate), Math.max(de, ate)];
  const saida: V3[] = [];
  let s = 0;
  const no = (i: number, u: number): V3 => {
    const [q, r] = [p[i - 1]!, p[i]!];
    return [q[0] + (r[0] - q[0]) * u, q[1] + (r[1] - q[1]) * u, q[2] + (r[2] - q[2]) * u];
  };
  for (let i = 1; i < p.length; i++) {
    const l = reta(p[i - 1]!, p[i]!);
    if (s + l >= a && s <= b) {
      if (!saida.length) saida.push(no(i, l ? Math.max(0, a - s) / l : 0));
      saida.push(no(i, l ? Math.min(1, (b - s) / l) : 1));
    }
    s += l;
  }
  if (!saida.length) saida.push(p.at(-1)!);
  return de <= ate ? saida : saida.reverse();
}
