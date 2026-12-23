/** Um ponto no mapa. */
export type P2 = readonly [x: number, z: number];

export interface NaLinha {
  x: number;
  z: number;
  rumo: number;
}

export const anguloEntre = (a: number, b: number): number => Math.atan2(Math.sin(b - a), Math.cos(b - a));

/** Por onde um carro anda: uma linha quebrada medida em metros, com o rumo e a curva de cada ponto. */
export class Linha {
  readonly total: number;
  private readonly ate: number[] = [0];
  private readonly rumos: number[] = [];
  /** Curvatura em cada ponto, 1/m; positiva vira para a esquerda. */
  private readonly curvas: number[] = [];

  constructor(readonly pontos: readonly P2[]) {
    const n = pontos.length;
    const trechos: number[] = [];
    for (let i = 1; i < n; i++) {
      const [a, b] = [pontos[i - 1]!, pontos[i]!];
      this.ate.push(this.ate[i - 1]! + Math.hypot(b[0] - a[0], b[1] - a[1]));
      trechos.push(Math.atan2(b[0] - a[0], b[1] - a[1]));
    }
    this.total = this.ate[n - 1]!;
    for (let i = 0; i < n; i++) {
      const [antes, depois] = [trechos[Math.max(0, i - 1)]!, trechos[Math.min(n - 2, i)]!];
      const dobra = anguloEntre(antes, depois);
      this.rumos.push(antes + dobra / 2);
      const metros = (this.ate[Math.min(n - 1, i + 1)]! - this.ate[Math.max(0, i - 1)]!) / 2;
      this.curvas.push(metros > 0 ? dobra / metros : 0);
    }
  }

  /** Índice do ponto no fim do pedaço em que `s` cai. */
  private pedaco(s: number): number {
    let [a, b] = [1, this.pontos.length - 1];
    while (a < b) {
      const m = (a + b) >> 1;
      if (this.ate[m]! < s) a = m + 1;
      else b = m;
    }
    return a;
  }

  /** Onde se está a `s` metros do começo; fora dela, segue reto. `lado` afasta para a esquerda. */
  em(s: number, lado = 0): NaLinha {
    const i = this.pedaco(s);
    const [a, b] = [this.pontos[i - 1]!, this.pontos[i]!];
    const l = this.ate[i]! - this.ate[i - 1]! || 1;
    const u = (s - this.ate[i - 1]!) / l;
    const v = Math.min(1, Math.max(0, u));
    const rumo = this.rumos[i - 1]! + anguloEntre(this.rumos[i - 1]!, this.rumos[i]!) * v;
    return { x: a[0] + (b[0] - a[0]) * u + Math.cos(rumo) * lado, z: a[1] + (b[1] - a[1]) * u - Math.sin(rumo) * lado, rumo };
  }

  /** O ponto da linha mais perto deste, só entre `de` e `ate`. `lado` positivo é a esquerda; `longe`, a distância até ela. */
  achar(x: number, z: number, de = 0, ate = this.total): { s: number; lado: number; longe: number } {
    let melhor = { s: de, lado: 0, longe: Infinity };
    for (let i = this.pedaco(de); i < this.pontos.length && this.ate[i - 1]! <= ate; i++) {
      const [a, b] = [this.pontos[i - 1]!, this.pontos[i]!];
      const l = this.ate[i]! - this.ate[i - 1]!;
      if (l < 1e-9) continue;
      const [dx, dz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
      const u = Math.min(l, Math.max(0, (x - a[0]) * dx + (z - a[1]) * dz));
      const [fx, fz] = [x - a[0] - dx * u, z - a[1] - dz * u];
      const longe = Math.hypot(fx, fz);
      if (longe < melhor.longe) melhor = { s: Math.min(ate, Math.max(de, this.ate[i - 1]! + u)), lado: fx * dz - fz * dx, longe };
    }
    return melhor;
  }

  /** Cada curva entre `de` e `ate`: a que metros está e quanto dobra. */
  curvasEntre(de: number, ate: number, f: (s: number, curvatura: number) => void): void {
    for (let i = this.pedaco(de); i < this.pontos.length && this.ate[i]! <= ate; i++) if (Math.abs(this.curvas[i]!) > 1e-3) f(this.ate[i]!, Math.abs(this.curvas[i]!));
  }
}

/** Curva macia de um ponto com rumo até outro. */
export function curva(a: NaLinha, b: NaLinha, passos = 14): P2[] {
  const reta = Math.hypot(b.x - a.x, b.z - a.z);
  // quanto mais fechada, menos os braços se esticam: assim a volta sai redonda
  const giro = Math.abs(anguloEntre(a.rumo, b.rumo));
  const braco = reta * (giro < 0.02 ? 1 / 3 : ((4 / 3) * Math.tan(giro / 4)) / (2 * Math.sin(giro / 2)));
  const p1 = [a.x + Math.sin(a.rumo) * braco, a.z + Math.cos(a.rumo) * braco] as const;
  const p2 = [b.x - Math.sin(b.rumo) * braco, b.z - Math.cos(b.rumo) * braco] as const;
  return Array.from({ length: passos + 1 }, (_, i): P2 => {
    const u = i / passos;
    const [k0, k1, k2, k3] = [(1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u * u * (1 - u), u ** 3];
    return [a.x * k0 + p1[0] * k1 + p2[0] * k2 + b.x * k3, a.z * k0 + p1[1] * k1 + p2[1] * k2 + b.z * k3];
  });
}
