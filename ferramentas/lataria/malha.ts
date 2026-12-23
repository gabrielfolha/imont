/** A lataria de um carro como ela aparece: os triângulos do modelo e o que se vê deles de cada lado. */
import { Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import type { FichaCarro, ItemGaragem } from '../../src/carros';
import { soltarEspelhos } from '../../src/carros/comum/espelhos';
import { T, TOTAL_TINTAS } from '../../src/carros/comum/materiais';
import type { P2, P3 } from './geometria';

/** Lado da casa das vistas, em metros. */
export const CASA = 0.02;
/** Direções de onde se olha, em volta do carro. */
export const DIRECOES = 24;
const MEIA = 7.2;
const L = Math.round((2 * MEIA) / CASA);
const A = 176;

/** Triângulos no espaço do carro, nove números cada: sem retrovisores, cano de escape nem carga do teto. Os pontos das placas vão também para `placas`. */
export function lerMalha({ ficha, criar }: ItemGaragem, placas: P3[] = []): Float32Array {
  const m = criar(ficha);
  soltarEspelhos(m, ficha);
  m.grupo.updateMatrixWorld(true);
  const fora = new Set<Object3D>([m.volante, m.retrovisores.interno]);
  const saida: number[] = [];
  const v = new Vector3();
  const andar = (o: Object3D) => {
    if (fora.has(o) || /^(espelho|escada$)/.test(o.name)) return;
    if (o instanceof Mesh) {
      const { index, attributes } = o.geometry;
      const n = index ? index.count : attributes.position!.count;
      for (let t = 0; t < n; t += 3) {
        const vertices = [t, t + 1, t + 2].map((k) => (index ? index.getX(k) : k));
        if (o.name === 'paleta' && Math.floor(attributes.uv!.getX(vertices[0]!) * TOTAL_TINTAS) === T.metalEscapamento) continue;
        for (const i of vertices) {
          v.fromBufferAttribute(attributes.position!, i).applyMatrix4(o.matrixWorld);
          if (o.name === 'placa') placas.push(v.toArray());
          saida.push(v.x, v.y, v.z);
        }
      }
    }
    o.children.forEach(andar);
  };
  andar(m.grupo);
  return new Float32Array(saida);
}

/** O mais avançado da malha em cada casa (de lado, em altura), olhando de fora em cada direção. Fora da lataria, menos infinito. */
export class Vistas {
  readonly larga = L;
  readonly alta = A;
  readonly vistas: Float32Array[];

  constructor(tris: Float32Array, private readonly ficha: FichaCarro) {
    this.vistas = Array.from({ length: DIRECOES }, (_, k) => this.olhar(tris, k));
  }

  static rumo = (k: number): number => (k / DIRECOES) * 2 * Math.PI;

  /** Um ponto visto da direção `k`: em que casa ele cai e quanto avança. */
  static casa(k: number, [x, z]: P2): [i: number, avanco: number] {
    const [s, c] = [Math.sin(Vistas.rumo(k)), Math.cos(Vistas.rumo(k))];
    return [Math.round((x * c - z * s + MEIA) / CASA - 0.5), x * s + z * c];
  }

  /** O ponto da casa `i`, com este avanço, na direção `k`. */
  static ponto(k: number, i: number, avanco: number): P2 {
    const [s, c] = [Math.sin(Vistas.rumo(k)), Math.cos(Vistas.rumo(k))];
    const u = (i + 0.5) * CASA - MEIA;
    return [u * c + avanco * s, avanco * c - u * s];
  }

  private olhar(tris: Float32Array, k: number): Float32Array {
    const d = new Float32Array(L * A).fill(-Infinity);
    const m = new Matrix4().makeRotationY(-Vistas.rumo(k));
    const v = [new Vector3(), new Vector3(), new Vector3()] as const;
    for (let t = 0; t < tris.length; t += 9) {
      v.forEach((p, e) => {
        p.fromArray(tris, t + e * 3).applyMatrix4(m);
        p.set((p.x + MEIA) / CASA - 0.5, p.y / CASA - 0.5, p.z);
      });
      const [a, b, c] = v;
      const area = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
      if (Math.abs(area) < 1e-9) continue;
      const [i0, i1] = [Math.max(0, Math.ceil(Math.min(a.x, b.x, c.x))), Math.min(L - 1, Math.floor(Math.max(a.x, b.x, c.x)))];
      const [j0, j1] = [Math.max(0, Math.ceil(Math.min(a.y, b.y, c.y))), Math.min(A - 1, Math.floor(Math.max(a.y, b.y, c.y)))];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        const p = ((i - a.x) * (c.y - a.y) - (c.x - a.x) * (j - a.y)) / area;
        const q = ((b.x - a.x) * (j - a.y) - (i - a.x) * (b.y - a.y)) / area;
        if (p < -1e-6 || q < -1e-6 || p + q > 1 + 1e-6) continue;
        const z = a.z + p * (b.z - a.z) + q * (c.z - a.z);
        if (z > d[j * L + i]!) d[j * L + i] = z;
      }
    }
    for (let j = 0; j < A; j++) for (let i = 0; i < L; i++) if (d[j * L + i]! > -Infinity && !this.conta(k, i, j, d[j * L + i]!)) d[j * L + i] = -Infinity;
    return d;
  }

  /** O fundo, a antena e o pé do retrovisor não são lataria. */
  private conta(k: number, i: number, j: number, avanco: number): boolean {
    const y = (j + 0.5) * CASA;
    const { altura, largura, espelho: e } = this.ficha;
    const [x, z] = Vistas.ponto(k, i, avanco);
    if (y < 0.16 || y > altura + 0.01 || Math.abs(x) > largura / 2 + 0.03) return false;
    // no ônibus o braço desce do teto, na frente
    if (altura > 2.5) return y < 1.5 || Math.abs(x) < largura / 2 + 0.005;
    return !e || Math.abs(z - e[2] - 0.05) > 0.2 || Math.abs(y - e[1]) > 0.13 || Math.abs(x) < e[0] - 0.12;
  }

  /** Todos os pontos vistos. */
  pontos(): P3[] {
    return this.vistas.flatMap((d, k) => {
      const l: P3[] = [];
      for (let j = 0; j < A; j++) for (let i = 0; i < L; i++) {
        const q = d[j * L + i]!;
        if (q === -Infinity) continue;
        const [x, z] = Vistas.ponto(k, i, q);
        l.push([x, (j + 0.5) * CASA, z]);
      }
      return l;
    });
  }

  /** O mais avançado em cada coluna entre duas alturas. */
  coluna(k: number, y0: number, y1: number): Float32Array {
    const saida = new Float32Array(L).fill(-Infinity);
    const d = this.vistas[k]!;
    for (let j = Math.round(y0 / CASA); j < Math.min(A, Math.round(y1 / CASA)); j++) for (let i = 0; i < L; i++) if (d[j * L + i]! > saida[i]!) saida[i] = d[j * L + i]!;
    return saida;
  }

  /** O contorno visto entre duas alturas. Fresta mais estreita que 12 cm fica tampada: nada entra nela. O que está escondido debaixo do carro não vem. */
  silhueta(y0: number, y1: number): P2[] {
    return this.vistas.flatMap((_, k) => {
      const [c, tudo] = [this.coluna(k, y0, y1), this.coluna(k, 0.2, 1)];
      const vizinhas = (de: Float32Array, i: number, f: (...n: number[]) => number) => f(de[i - 3]!, de[i - 2]!, de[i - 1]!, de[i]!, de[i + 1]!, de[i + 2]!, de[i + 3]!);
      const cheia = new Float32Array(L).fill(-Infinity);
      for (let i = 3; i < L - 3; i++) cheia[i] = vizinhas(c, i, Math.max);
      const l: P2[] = [];
      for (let i = 6; i < L - 6; i += 2) if (c[i]! > -Infinity && (y0 >= 0.6 || c[i]! > tudo[i]! - 0.25)) l.push(Vistas.ponto(k, i, vizinhas(cheia, i, Math.min)));
      return l;
    });
  }
}
