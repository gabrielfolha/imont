import type { V3 } from '../fisica/matematica';

/** De que é feito cada pedaço do chão. Decide a textura; o atrito vem de pisos.ts. */
export type NomeFaixa = 'asfalto' | 'sarjeta' | 'guia' | 'calcada' | 'piso' | 'liso' | 'coberto' | 'rampa';

/** Triângulos do chão de um material. A mesma malha serve à física e ao desenho. */
export interface MalhaFaixa {
  nome: NomeFaixa;
  posicoes: number[];
  /** Em metros; cada textura divide pelo tamanho do ladrilho dela. */
  uvs: number[];
  indices: number[];
}

type UV = (p: V3, lado: 0 | 1, i: number) => [number, number];

/** Junta retalhos de chão, um lote por material. */
export class Tecido {
  private readonly lotes = new Map<NomeFaixa, MalhaFaixa>();

  private lote(nome: NomeFaixa): MalhaFaixa {
    let l = this.lotes.get(nome);
    if (!l) this.lotes.set(nome, (l = { nome, posicoes: [], uvs: [], indices: [] }));
    return l;
  }

  /** Faixa entre duas linhas do mesmo tamanho. `a` fica à esquerda de quem anda ao longo delas. */
  fita(nome: NomeFaixa, a: readonly V3[], b: readonly V3[], uv?: UV): void {
    const l = this.lote(nome);
    const base = l.posicoes.length / 3;
    a.forEach((p, i) => {
      const q = b[i]!;
      l.posicoes.push(...p, ...q);
      l.uvs.push(...(uv ? [...uv(p, 0, i), ...uv(q, 1, i)] : [p[0], p[2], q[0], q[2]]));
      if (i === 0) return;
      const k = base + i * 2;
      l.indices.push(k - 2, k - 1, k, k, k - 1, k + 1);
    });
  }

  /** Retângulo em grade que acompanha `altura`. */
  grade(nome: NomeFaixa, xs: readonly number[], zs: readonly number[], altura: (x: number, z: number) => number): void {
    this.lencol(nome, zs.map((z) => xs.map((x): V3 => [x, altura(x, z), z])));
  }

  /** Lençol de fileiras do mesmo tamanho: `linhas[j][i]`, com i crescendo para +X e j para +Z. */
  lencol(nome: NomeFaixa, linhas: readonly (readonly V3[])[]): void {
    const l = this.lote(nome);
    const base = l.posicoes.length / 3;
    for (const p of linhas.flat()) {
      l.posicoes.push(...p);
      l.uvs.push(p[0], p[2]);
    }
    const n = linhas[0]!.length;
    for (let j = 0; j + 1 < linhas.length; j++) {
      for (let i = 0; i + 1 < n; i++) {
        const p = base + j * n + i;
        l.indices.push(p, p + n, p + 1, p + 1, p + n, p + n + 1);
      }
    }
  }

  get malhas(): MalhaFaixa[] {
    return [...this.lotes.values()];
  }
}

/** Divide [a, b] em partes de no máximo `passo`. */
export function cortar(a: number, b: number, passo: number): number[] {
  const n = Math.max(1, Math.ceil((b - a) / passo - 1e-9));
  return Array.from({ length: n + 1 }, (_, i) => a + ((b - a) * i) / n);
}
