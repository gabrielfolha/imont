/** Os dois retrovisores de fora como peça que dobra. A concha vem fundida na lataria: aqui ela sai para um grupo que gira no pé dela. */
import { BufferGeometry, Group, type Matrix4, Mesh } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { FichaCarro, ModeloCarro } from '../tipos';

/** Quanto cada um está dobrado, em rad: esquerdo e direito. 0 é aberto, positivo é para trás e negativo para a frente. */
export type Dobras = readonly [esquerdo: number, direito: number];
/** Até onde ele dobra para trás e para a frente. Para a frente vai mais, senão a concha, que é funda, ficaria mais para fora dobrada do que aberta: assim o perfil é o mesmo dos dois lados. */
export const DOBRADO = { tras: 1.2, frente: 1.94 } as const;
/** O ângulo de um retrovisor dobrado para trás (1), para a frente (-1) ou aberto (0). */
export const anguloDobrado = (para: number): number => (para < 0 ? para * DOBRADO.frente : para * DOBRADO.tras);

/** Em volta do vidro, a caixa (m) em que a concha cabe: para os lados, para cima e para baixo, para trás e para a frente. */
const CAIXA = { lado: 0.26, alto: 0.32, tras: 0.12, frente: 0.36 };
/** Pontos mais perto que isto (m) são o mesmo canto. */
const CANTO = 1e-4;

/** O que sai de uma malha para a concha de um lado. */
interface Corte {
  resto: BufferGeometry;
  conchas: [Concha | null, Concha | null];
}
export interface Concha {
  geometria: BufferGeometry;
  /** Os cantos dela vistos de cima. */
  planta: readonly (readonly [x: number, z: number])[];
}
type Vidro = { x: number; y: number; z: number };
/** Carros iguais usam a mesma geometria: cada uma é cortada uma vez só. */
const cortes = new WeakMap<BufferGeometry, Corte | null>();

const comIndice = (g: BufferGeometry, indices: number[]): BufferGeometry => {
  const n = new BufferGeometry();
  for (const [nome, a] of Object.entries(g.attributes)) n.setAttribute(nome, a);
  n.setIndex(indices);
  return n;
};

/** Acha as peças soltas da malha que ficam em volta do vidro e passam do meio dele para fora: a concha, e não o braço preso na porta. */
function daConcha(g: BufferGeometry, v: Vidro, largura: number): Set<number> {
  const p = g.attributes.position!.array;
  const idx = g.index!.array;
  const s = Math.sign(v.x);
  const fora = Math.abs(v.x);
  // a lataria encosta na caixa pelo lado de dentro e passa dela: peça que passa não é concha
  const [x0, x1] = [Math.min(largura / 2 - 0.1, fora - CAIXA.lado), fora + CAIXA.lado];
  const cabe = (i: number) => {
    const [x, y, z] = [p[i * 3]! * s, p[i * 3 + 1]!, p[i * 3 + 2]!];
    return x > x0 && x < x1 && Math.abs(y - v.y) < CAIXA.alto && z > v.z - CAIXA.tras && z < v.z + CAIXA.frente;
  };
  const pai = new Map<number, number>();
  const acha = (i: number): number => {
    let r = i;
    while (pai.get(r) !== r) r = pai.get(r)!;
    pai.set(i, r);
    return r;
  };
  const cantos = new Map<string, number>();
  const casa = (q: number) => Math.round(q / CANTO);
  const canto = (i: number): number => {
    if (pai.has(i)) return acha(i);
    const k = `${casa(p[i * 3]!)} ${casa(p[i * 3 + 1]!)} ${casa(p[i * 3 + 2]!)}`;
    const outro = cantos.get(k);
    pai.set(i, outro ?? i);
    if (outro === undefined) cantos.set(k, i);
    return acha(i);
  };
  const tris: number[] = [];
  const passa = new Set<number>();
  const extremo = new Map<number, number>();
  for (let t = 0; t < idx.length; t += 3) {
    const [a, b, c] = [idx[t]!, idx[t + 1]!, idx[t + 2]!];
    const dentro = [cabe(a), cabe(b), cabe(c)];
    if (!dentro.some(Boolean)) continue;
    const r = canto(a);
    pai.set(canto(b), r);
    pai.set(canto(c), acha(r));
    tris.push(t);
    if (!dentro.every(Boolean)) passa.add(a);
  }
  const rejeitadas = new Set([...passa].map(acha));
  for (const t of tris) for (let k = 0; k < 3; k++) {
    const i = idx[t + k]!;
    const r = acha(i);
    extremo.set(r, Math.max(extremo.get(r) ?? 0, p[i * 3]! * s));
  }
  return new Set(tris.filter((t) => !rejeitadas.has(acha(idx[t]!)) && extremo.get(acha(idx[t]!))! > fora));
}

/** Separa as duas conchas do resto da malha. Nulo: nesta não há nada delas. */
export function cortar(g: BufferGeometry, vidros: readonly [Vidro, Vidro], largura: number): Corte | null {
  let c = cortes.get(g);
  if (c !== undefined) return c;
  const idx = g.index!.array;
  const lados = vidros.map((v) => daConcha(g, v, largura));
  if (lados.every((l) => l.size === 0)) c = null;
  else {
    const p = g.attributes.position!;
    const conchas = lados.map((tris): Concha | null => {
      if (tris.size === 0) return null;
      const indices = [...tris].flatMap((t) => [idx[t]!, idx[t + 1]!, idx[t + 2]!]);
      return { geometria: comIndice(g, indices), planta: [...new Set(indices)].map((i) => [p.getX(i), p.getZ(i)] as const) };
    }) as Corte['conchas'];
    const resto: number[] = [];
    for (let t = 0; t < idx.length; t += 3) if (!lados.some((l) => l.has(t))) resto.push(idx[t]!, idx[t + 1]!, idx[t + 2]!);
    c = { resto: comIndice(g, resto), conchas };
  }
  cortes.set(g, c);
  return c;
}

/**
 * O pé de um retrovisor: a beira de dentro do vidro. Dobrando para a frente, ele gira pela ponta da concha, para não
 * entrar na porta. Enquanto gira ele anda de lado, até a concha dobrada ficar tão rente à porta quanto aberta.
 */
export class Dobradica {
  private readonly x: number;
  private readonly zVidro: number;
  private readonly planta: (readonly [x: number, z: number])[] = [];
  private pe: { z: readonly [tras: number, frente: number]; chega: readonly [tras: number, frente: number] } | null = null;

  constructor(private readonly lado: 1 | -1, vidro: Mesh) {
    vidro.geometry.computeBoundingBox();
    this.x = vidro.position.x - lado * (vidro.geometry.boundingBox!.max.x + 0.004);
    this.zVidro = vidro.position.z;
  }

  /** Mais uma parte da concha gira aqui. */
  medir({ planta }: Concha): void {
    this.planta.push(...planta);
    this.pe = null;
  }

  private achar(): NonNullable<Dobradica['pe']> {
    const { x, lado, planta } = this;
    if (planta.length === 0) return { z: [this.zVidro, this.zVidro], chega: [0, 0] };
    const zs = planta.map((p) => p[1]);
    const z = [Math.min(...zs), Math.max(...zs)] as const;
    const dentro = Math.min(...planta.map((p) => p[0] * lado));
    const chega = ([[z[0], DOBRADO.tras], [z[1], -DOBRADO.frente]] as const).map(([pz, a]) => {
      const [s, c] = [Math.sin(lado * a), Math.cos(a)];
      return Math.min(...planta.map((p) => (x + (p[0] - x) * c + (p[1] - pz) * s) * lado)) - dentro;
    }) as [number, number];
    return { z, chega };
  }

  /** Onde o espelho fica dobrado neste ângulo, no espaço do carro. */
  girar(angulo: number, m: Matrix4): Matrix4 {
    this.pe ??= this.achar();
    const r = this.lado * angulo;
    const k = angulo < 0 ? 1 : 0;
    const [x, z] = [this.x, this.pe.z[k]];
    const chega = this.lado * this.pe.chega[k] * Math.min(1, Math.abs(angulo) / (k ? DOBRADO.frente : DOBRADO.tras));
    const [s, c] = [Math.sin(r), Math.cos(r)];
    return m.makeRotationY(r).setPosition(x - (x * c + z * s) - chega, 0, z - (z * c - x * s));
  }
}

interface EspelhoSolto {
  grupo: Group;
  pe: Dobradica;
}
const prontos = new WeakMap<ModeloCarro, [EspelhoSolto, EspelhoSolto]>();

/** Solta os retrovisores de fora da lataria deste modelo, cada um num grupo que gira. Vale antes de alguém separar as portas. */
export function soltarEspelhos(m: ModeloCarro, ficha: FichaCarro): void {
  if (prontos.has(m)) return;
  const { esquerdo, direito } = m.retrovisores;
  const malhas = m.grupo.children.filter((o): o is Mesh => o instanceof Mesh && o.geometry.index !== null && !Object.values(m.retrovisores).includes(o));
  const par = ([[1, esquerdo], [-1, direito]] as const).map(([lado, vidro]): EspelhoSolto => {
    const grupo = new Group();
    grupo.name = lado > 0 ? 'espelhoEsquerdo' : 'espelhoDireito';
    grupo.matrixAutoUpdate = false;
    grupo.add(vidro);
    return { grupo, pe: new Dobradica(lado, vidro) };
  }) as [EspelhoSolto, EspelhoSolto];
  for (const o of malhas) {
    const c = cortar(o.geometry, [esquerdo.position, direito.position], ficha.largura);
    if (!c) continue;
    o.geometry = c.resto;
    c.conchas.forEach((k, i) => {
      if (!k) return;
      const concha = new Mesh(k.geometria, o.material);
      Object.assign(concha, { name: o.name, castShadow: o.castShadow, receiveShadow: o.receiveShadow, renderOrder: o.renderOrder });
      par[i]!.grupo.add(concha);
      par[i]!.pe.medir(k);
    });
  }
  m.grupo.add(...par.map((e) => e.grupo));
  prontos.set(m, par);
}

/** Põe os retrovisores na pose da física. Num modelo com eles fundidos não faz nada. */
export function dobrarEspelhos(m: ModeloCarro, dobras: Dobras): void {
  prontos.get(m)?.forEach(({ grupo, pe }, i) => {
    pe.girar(dobras[i]!, grupo.matrix);
    grupo.matrixWorldNeedsUpdate = true;
  });
}

/** O que vai junto com a porta deste lado: a concha com o vidro ou, sem concha solta, só o vidro. */
export const espelhoDaPorta = (m: ModeloCarro, lado: 'esquerdo' | 'direito'): Group | Mesh => prontos.get(m)?.[lado === 'esquerdo' ? 0 : 1].grupo ?? m.retrovisores[lado];

/** Meio de cada vidro de fora no espaço do carro, com eles abertos. */
export const centrosDosEspelhos = ({ retrovisores: { esquerdo, direito } }: ModeloCarro): V3[] => [esquerdo, direito].map((e) => e.position.toArray());
