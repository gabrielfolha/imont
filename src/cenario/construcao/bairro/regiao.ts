import type { Quadro } from '../../malha';
import { type Ponto, arrumar, crescer } from '../paredes';
import type { Rente } from '../telhados';

/** Retângulo no quadro da frente: x ao longo dela, z1 do lado da rua e z0 no fundo. */
export interface Ret {
  x0: number;
  x1: number;
  z0: number;
  z1: number;
}

/** A base de um lote: x ao longo do lado da rua, da esquerda para a direita de quem olha dela, e z negativo para dentro. */
export interface Base {
  q: Quadro;
  /** Comprimento do lado da rua. */
  c: number;
  local(p: Ponto): Ponto;
  mapa(x: number, z: number): [number, number];
}

export function noLote(contorno: readonly Ponto[], frente: number): Base | null {
  const [a, b] = [contorno[frente]!, contorno[(frente + 1) % contorno.length]!];
  const c = Math.hypot(b[0] - a[0], b[1] - a[1]);
  if (c < 0.5) return null;
  const q: Quadro = { x: a[0], z: a[1], dx: (b[0] - a[0]) / c, dz: (b[1] - a[1]) / c };
  return {
    q, c,
    local: ([x, z]) => [(x - q.x) * q.dx + (z - q.z) * q.dz, (z - q.z) * q.dx - (x - q.x) * q.dz],
    mapa: (x, z) => [q.x + x * q.dx - z * q.dz, q.z + x * q.dz + z * q.dx],
  };
}

export const areaRet = (r: Ret): number => (r.x1 - r.x0) * (r.z1 - r.z0);
/** Coordenadas mais juntas que isto são a mesma: o mapa tem quina com um palmo de erro. */
const JUNTO = 0.22;

const cortes = (v: number[]): number[] => v.sort((a, b) => a - b).filter((q, i, l) => i === 0 || q - l[i - 1]! > 1e-4);

function dentro(c: readonly Ponto[], x: number, z: number): boolean {
  let sim = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [[ax, az], [bx, bz]] = [c[i]!, c[j]!];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) sim = !sim;
  }
  return sim;
}

/**
 * Um pedaço de chão de quinas retas, guardado como grade de casas cheias e vazias. É com isto que a planta de uma casa
 * recua do beiral, perde o canto da varanda e se divide em corpos de telhado.
 */
export class Regiao {
  private constructor(readonly xs: readonly number[], readonly zs: readonly number[], private readonly cheia: readonly boolean[]) {}

  /** De um contorno já no quadro da frente. Devolve nulo quando ele não é de quinas retas. */
  static de(contorno: readonly Ponto[]): Regiao | null {
    const juntar = (v: number[]) => {
      const s = [...v].sort((a, b) => a - b);
      const grupos: number[][] = [];
      for (const q of s) (grupos.length && q - grupos.at(-1)![0]! < JUNTO ? grupos.at(-1)! : (grupos.push([]), grupos.at(-1)!)).push(q);
      return grupos.map((g) => g.reduce((a, b) => a + b, 0) / g.length);
    };
    const [xs, zs] = [juntar(contorno.map((p) => p[0])), juntar(contorno.map((p) => p[1]))];
    if (xs.length < 2 || zs.length < 2 || xs.length > 14 || zs.length > 14) return null;
    const perto = (v: number[], q: number) => v.reduce((a, b) => (Math.abs(b - q) < Math.abs(a - q) ? b : a));
    const reto = contorno.map(([x, z]): Ponto => [perto(xs, x), perto(zs, z)]);
    for (let i = 0; i < reto.length; i++) {
      const [a, b] = [reto[i]!, reto[(i + 1) % reto.length]!];
      if (Math.abs(a[0] - b[0]) > 1e-6 && Math.abs(a[1] - b[1]) > 1e-6) return null;
    }
    return Regiao.pintar(xs, zs, (x, z) => dentro(reto, x, z));
  }

  static doRet(r: Ret): Regiao {
    return new Regiao([r.x0, r.x1], [r.z0, r.z1], [true]);
  }

  private static pintar(xs: readonly number[], zs: readonly number[], tem: (x: number, z: number) => boolean): Regiao {
    const cheia: boolean[] = [];
    for (let j = 0; j + 1 < zs.length; j++) for (let i = 0; i + 1 < xs.length; i++) cheia.push(tem((xs[i]! + xs[i + 1]!) / 2, (zs[j]! + zs[j + 1]!) / 2));
    return new Regiao(xs, zs, cheia);
  }

  tem(x: number, z: number): boolean {
    const i = this.xs.findIndex((q, k) => k + 1 < this.xs.length && x > q && x < this.xs[k + 1]!);
    const j = this.zs.findIndex((q, k) => k + 1 < this.zs.length && z > q && z < this.zs[k + 1]!);
    return i >= 0 && j >= 0 && this.cheia[j * (this.xs.length - 1) + i]!;
  }

  private com(rets: readonly Ret[], fica: (estava: boolean, noRet: boolean) => boolean): Regiao {
    const xs = cortes([...this.xs, ...rets.flatMap((r) => [r.x0, r.x1])]);
    const zs = cortes([...this.zs, ...rets.flatMap((r) => [r.z0, r.z1])]);
    return Regiao.pintar(xs, zs, (x, z) => fica(this.tem(x, z), rets.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1)));
  }

  menos(...rets: Ret[]): Regiao {
    return this.com(rets, (a, b) => a && !b);
  }

  so(r: Ret): Regiao {
    return this.com([r], (a, b) => a && b);
  }

  get area(): number {
    let s = 0;
    for (let j = 0; j + 1 < this.zs.length; j++) for (let i = 0; i + 1 < this.xs.length; i++) if (this.cheia[j * (this.xs.length - 1) + i]) s += (this.xs[i + 1]! - this.xs[i]!) * (this.zs[j + 1]! - this.zs[j]!);
    return s;
  }

  /** As voltas de parede, na ordem de quem as vê de fora da esquerda para a direita. */
  contornos(): Ponto[][] {
    const { xs, zs } = this;
    const [n, k] = [xs.length - 1, zs.length - 1];
    const em = (i: number, j: number) => i >= 0 && j >= 0 && i < n && j < k && this.cheia[j * n + i]!;
    const saem = new Map<string, [number, number][]>();
    const lado = (i0: number, j0: number, i1: number, j1: number) => {
      const c = `${i0},${j0}`;
      (saem.get(c) ?? saem.set(c, []).get(c)!).push([i1, j1]);
    };
    for (let j = 0; j < k; j++) for (let i = 0; i < n; i++) {
      if (!em(i, j)) continue;
      if (!em(i, j + 1)) lado(i, j + 1, i + 1, j + 1);
      if (!em(i + 1, j)) lado(i + 1, j + 1, i + 1, j);
      if (!em(i, j - 1)) lado(i + 1, j, i, j);
      if (!em(i - 1, j)) lado(i, j, i, j + 1);
    }
    const voltas: Ponto[][] = [];
    for (;;) {
      const comeco = [...saem.keys()].find((c) => saem.get(c)!.length > 0);
      if (!comeco) break;
      const volta: Ponto[] = [];
      let c = comeco;
      do {
        const [i, j] = c.split(',').map(Number) as [number, number];
        volta.push([xs[i]!, zs[j]!]);
        const prox = saem.get(c)!.pop()!;
        c = `${prox[0]},${prox[1]}`;
      } while (c !== comeco && volta.length < 400);
      const reta = volta.filter((p, i) => {
        const [a, b] = [volta[(i + volta.length - 1) % volta.length]!, volta[(i + 1) % volta.length]!];
        return Math.abs((p[0] - a[0]) * (b[1] - p[1]) - (p[1] - a[1]) * (b[0] - p[0])) > 1e-9;
      });
      if (reta.length >= 4) voltas.push(reta);
    }
    return voltas;
  }

  /** Paredes recuadas `d` metros para dentro, menos as dos lados `rente`. Nulo quando algum pedaço some ou vira do avesso. */
  encolher(d: number, rente: Rente = {}): Regiao | null {
    const voltas = this.contornos();
    if (voltas.length !== 1) return null;
    const c = voltas[0]!;
    if (c.some((p, i) => Math.hypot(p[0] - c[(i + 1) % c.length]![0], p[1] - c[(i + 1) % c.length]![1]) < 2 * d + 0.35)) return null;
    const k = this.caixa;
    const pouco = 1e-6;
    return Regiao.de(arrumar(crescer(c, -d).map(([x, z], i): Ponto => {
      const [cx, cz] = c[i]!;
      return [rente.esquerda && cx < k.x0 + pouco ? k.x0 : rente.direita && cx > k.x1 - pouco ? k.x1 : x, rente.fundo && cz < k.z0 + pouco ? k.z0 : rente.frente && cz > k.z1 - pouco ? k.z1 : z];
    })));
  }

  /** Os corpos do prédio: retângulos inteiros que juntos cobrem tudo, do maior para o menor. Eles se cruzam nas quinas de dentro. */
  corpos(limite = 6): Ret[] {
    const { xs, zs } = this;
    const [n, k] = [xs.length - 1, zs.length - 1];
    const todos: { r: Ret; casas: number[] }[] = [];
    for (let j0 = 0; j0 < k; j0++) for (let j1 = j0; j1 < k; j1++) for (let i0 = 0; i0 < n; i0++) for (let i1 = i0; i1 < n; i1++) {
      const casas: number[] = [];
      let cheio = true;
      for (let j = j0; cheio && j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (!this.cheia[j * n + i]) { cheio = false; break; }
        casas.push(j * n + i);
      }
      if (cheio) todos.push({ r: { x0: xs[i0]!, x1: xs[i1 + 1]!, z0: zs[j0]!, z1: zs[j1 + 1]! }, casas });
    }
    const areaCasa = (c: number) => (xs[(c % n) + 1]! - xs[c % n]!) * (zs[Math.floor(c / n) + 1]! - zs[Math.floor(c / n)]!);
    const falta = new Set(this.cheia.flatMap((c, i) => (c ? [i] : [])));
    const saida: Ret[] = [];
    while (falta.size && saida.length < limite) {
      let melhor = todos[0]!;
      let nota = -1;
      for (const t of todos) {
        const novo = t.casas.reduce((s, c) => s + (falta.has(c) ? areaCasa(c) : 0), 0);
        // entre dois que cobrem o mesmo, o maior: assim as águas dos telhados se encontram na quina
        const v = novo + areaRet(t.r) * 0.01;
        if (novo > 1e-6 && v > nota) [nota, melhor] = [v, t];
      }
      if (nota < 0) break;
      saida.push(melhor.r);
      for (const c of melhor.casas) falta.delete(c);
    }
    return saida;
  }

  /** Caixa que envolve o que está cheio. */
  get caixa(): Ret {
    const { xs, zs } = this;
    const n = xs.length - 1;
    const c = { x0: Infinity, x1: -Infinity, z0: Infinity, z1: -Infinity };
    this.cheia.forEach((sim, k) => {
      if (!sim) return;
      const [i, j] = [k % n, Math.floor(k / n)];
      [c.x0, c.x1] = [Math.min(c.x0, xs[i]!), Math.max(c.x1, xs[i + 1]!)];
      [c.z0, c.z1] = [Math.min(c.z0, zs[j]!), Math.max(c.z1, zs[j + 1]!)];
    });
    return c;
  }
}
