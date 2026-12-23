/** Materiais do chão e das coisas da cidade. O nome escolhe a textura na tela e o atrito na física. */
export type NomeMalha =
  | 'asfalto' | 'paralelepipedo' | 'bloquete' | 'terra' | 'sarjeta' | 'guia' | 'calcada' | 'canteiro' | 'colisao' | 'saia' | 'grama' | 'sobMarco'
  | 'tintaBranca' | 'tintaAmarela' | 'remendo' | 'tampa' | 'parede' | 'telhado' | 'laje' | 'tronco' | 'copa' | 'poste' | 'placa';

/** Em que a malha entra na física: no chão (pneu roda), como obstáculo (o carro bate) ou em nada (só desenho). */
export type Fisica = 'chao' | 'obstaculo' | 'nada';

export const FISICA: Record<NomeMalha, Fisica> = {
  asfalto: 'chao', paralelepipedo: 'chao', bloquete: 'chao', terra: 'chao', sarjeta: 'chao', guia: 'chao', calcada: 'chao', canteiro: 'chao', grama: 'chao', sobMarco: 'chao', colisao: 'obstaculo',
  saia: 'nada', tintaBranca: 'nada', tintaAmarela: 'nada', remendo: 'nada', tampa: 'nada',
  parede: 'obstaculo', tronco: 'obstaculo', poste: 'obstaculo', telhado: 'nada', laje: 'nada', copa: 'nada',
  // cada placa é um corpo só dela (soltas.ts): o carro a derruba
  placa: 'nada',
};

/** Triângulos de um material, prontos para a placa de vídeo e para o Jolt. */
export interface Malha {
  nome: NomeMalha;
  posicoes: Float32Array;
  normais: Float32Array;
  /** Em metros. */
  uvs: Float32Array;
  /** Cor por vértice (RGB), só nos materiais que usam. Na calçada é o piso, a semente do lote e a distância até o muro; na grama e na terra, o viço, a terra e o cimento; no asfalto, a marca do quarteirão, a distância até o eixo e o metro da rua; na tinta, só o primeiro: quanto resta dela. */
  cores: Float32Array | null;
  indices: Uint32Array;
}

export type P3 = readonly [x: number, y: number, z: number];

/** O que vale onde ninguém disse a cor, nos materiais que sempre a têm: asfalto nem novo nem velho e sem rua a seguir (marca-asfalto.ts), terra nua e tinta nova. */
const DE_FABRICA: Partial<Record<NomeMalha, P3>> = { asfalto: [1, 0, 0], terra: [0.35, 1, 0], tintaBranca: [1, 1, 1], tintaAmarela: [1, 1, 1] };

class Lote {
  readonly pos: number[] = [];
  readonly uv: number[] = [];
  readonly cor: number[] = [];
  readonly idx: number[] = [];
}

/** Junta triângulos por material. Quem chama não precisa acertar o sentido: o lado de cima é escolhido aqui. */
export class Tecelao {
  private readonly lotes = new Map<NomeMalha, Lote>();
  /** Deslocamento somado a tudo que entra: os blocos são gerados perto da origem para a conta não perder precisão. */
  constructor(private readonly ox = 0, private readonly oz = 0) {}

  private lote(nome: NomeMalha): Lote {
    let l = this.lotes.get(nome);
    if (!l) this.lotes.set(nome, (l = new Lote()));
    return l;
  }

  /** Um ponto; devolve o número dele. A textura vai em metros do mapa, a não ser que venha `uv`. */
  ponto(nome: NomeMalha, p: P3, uv?: readonly [number, number], cor: P3 | undefined = DE_FABRICA[nome]): number {
    const l = this.lote(nome);
    l.pos.push(p[0] - this.ox, p[1], p[2] - this.oz);
    if (uv) l.uv.push(uv[0], uv[1]);
    else l.uv.push(p[0], p[2]);
    if (cor) l.cor.push(cor[0], cor[1], cor[2]);
    return l.pos.length / 3 - 1;
  }

  /** Quantos números já há no índice de um material: serve para saber que trecho dele é de quem. */
  indices(nome: NomeMalha): number {
    return this.lotes.get(nome)?.idx.length ?? 0;
  }

  /** Triângulo com a face para cima (ou, com `fora`, para o lado desse vetor). */
  tri(nome: NomeMalha, a: number, b: number, c: number, fora?: P3): void {
    const l = this.lote(nome);
    const p = l.pos;
    const [ax, ay, az] = [p[a * 3]!, p[a * 3 + 1]!, p[a * 3 + 2]!];
    const [ux, uy, uz] = [p[b * 3]! - ax, p[b * 3 + 1]! - ay, p[b * 3 + 2]! - az];
    const [vx, vy, vz] = [p[c * 3]! - ax, p[c * 3 + 1]! - ay, p[c * 3 + 2]! - az];
    const [nx, ny, nz] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    // sem área: não desenha nem vira aresta solta na física
    if (nx * nx + ny * ny + nz * nz < 1e-12) return;
    const para = fora ? nx * fora[0] + ny * fora[1] + nz * fora[2] : ny;
    if (para >= 0) l.idx.push(a, b, c);
    else l.idx.push(a, c, b);
  }

  /** Costura duas fileiras de pontos (já postos) que andam no mesmo sentido, mesmo com quantidades diferentes. `ta` e `tb` dizem onde cada ponto fica ao longo da fileira. */
  costurar(nome: NomeMalha, a: readonly number[], ta: readonly number[], b: readonly number[], tb: readonly number[], fora?: P3): void {
    let [i, j] = [0, 0];
    while (i < a.length - 1 || j < b.length - 1) {
      const andaA = j >= b.length - 1 || (i < a.length - 1 && ta[i + 1]! <= tb[j + 1]!);
      if (andaA) {
        this.tri(nome, a[i]!, b[j]!, a[i + 1]!, fora);
        i++;
      } else {
        this.tri(nome, a[i]!, b[j]!, b[j + 1]!, fora);
        j++;
      }
    }
  }

  /** Faixa entre duas fileiras de pontos 3D do mesmo tamanho. A cor pode ser uma para cada fileira; `uv` diz a textura do ponto `k` da primeira (0) ou da segunda (1). */
  fita(nome: NomeMalha, a: readonly P3[], b: readonly P3[], fora?: P3, cor?: P3 | readonly [P3, P3], uv?: (lado: 0 | 1, k: number) => readonly [number, number]): void {
    const t = a.map((_, i) => i);
    const [ca, cb] = cor && typeof cor[0] !== 'number' ? (cor as readonly [P3, P3]) : [cor as P3 | undefined, cor as P3 | undefined];
    this.costurar(nome, a.map((p, k) => this.ponto(nome, p, uv?.(0, k), ca)), t, b.map((p, k) => this.ponto(nome, p, uv?.(1, k), cb)), t, fora);
  }

  /** Fecha os lotes em vetores prontos, com as normais calculadas. */
  malhas(): Malha[] {
    const saida: Malha[] = [];
    for (const [nome, l] of this.lotes) {
      if (l.idx.length === 0) continue;
      const posicoes = new Float32Array(l.pos);
      const indices = new Uint32Array(l.idx);
      // a grama dos canteiros é a do terreno (material-terreno.ts), sem terra nem cimento, um pouco puxada para o seco
      saida.push({ nome, posicoes, normais: normais(posicoes, indices), uvs: new Float32Array(l.uv), cores: nome === 'canteiro' ? Float32Array.from(l.pos, (_, k) => (k % 3 ? 0 : 0.18)) : l.cor.length === l.pos.length ? new Float32Array(l.cor) : null, indices });
    }
    return saida;
  }
}

/** Normal de cada vértice: a soma das faces em volta, pesada pela área. */
export function normais(p: Float32Array, idx: Uint32Array): Float32Array {
  const n = new Float32Array(p.length);
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t]! * 3, idx[t + 1]! * 3, idx[t + 2]! * 3];
    const [ux, uy, uz] = [p[b]! - p[a]!, p[b + 1]! - p[a + 1]!, p[b + 2]! - p[a + 2]!];
    const [vx, vy, vz] = [p[c]! - p[a]!, p[c + 1]! - p[a + 1]!, p[c + 2]! - p[a + 2]!];
    const [x, y, z] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    for (const k of [a, b, c]) {
      n[k] = n[k]! + x;
      n[k + 1] = n[k + 1]! + y;
      n[k + 2] = n[k + 2]! + z;
    }
  }
  for (let k = 0; k < n.length; k += 3) {
    const t = Math.hypot(n[k]!, n[k + 1]!, n[k + 2]!) || 1;
    n[k] = n[k]! / t;
    n[k + 1] = n[k + 1]! / t;
    n[k + 2] = n[k + 2]! / t;
  }
  return n;
}
