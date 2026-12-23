/** Os dois retrovisores de fora como peça que dobra. A concha vem fundida na lataria: aqui ela sai para um grupo que gira no pé dela. */
import { BufferGeometry, Group, Mesh, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../tipos';

/** Quanto cada um está dobrado, em rad: esquerdo e direito. 0 é aberto, positivo é para trás e negativo para a frente. */
export type Dobras = readonly [esquerdo: number, direito: number];
/** Até onde ele dobra. */
export const DOBRADO = 1.2;

/** Em volta do vidro, a caixa (m) em que a concha cabe: para os lados, para cima e para baixo, para trás e para a frente. */
const CAIXA = { lado: 0.26, alto: 0.32, tras: 0.12, frente: 0.36 };
/** Pontos mais perto que isto (m) são o mesmo canto. */
const CANTO = 1e-4;

/** O que sai de uma malha para a concha de um lado. */
interface Corte {
  resto: BufferGeometry;
  conchas: [Concha | null, Concha | null];
}
interface Concha {
  geometria: BufferGeometry;
  z: [de: number, ate: number];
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

function cortar(g: BufferGeometry, vidros: readonly [Vidro, Vidro], largura: number): Corte | null {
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
      const zs = indices.map((i) => p.getZ(i));
      return { geometria: comIndice(g, indices), z: [Math.min(...zs), Math.max(...zs)] };
    }) as Corte['conchas'];
    const resto: number[] = [];
    for (let t = 0; t < idx.length; t += 3) if (!lados.some((l) => l.has(t))) resto.push(idx[t]!, idx[t + 1]!, idx[t + 2]!);
    c = { resto: comIndice(g, resto), conchas };
  }
  cortes.set(g, c);
  return c;
}

/** Um retrovisor de fora: a concha e o vidro, no espaço do carro, girando em pé na beira de dentro. */
export class EspelhoQueDobra {
  readonly grupo = new Group();
  /** Beira de dentro do vidro e, dobrando para a frente, a mesma beira na ponta da concha: assim ele não entra na porta. */
  private readonly x: number;
  private z: [tras: number, frente: number];

  constructor(private readonly lado: 1 | -1, vidro: Mesh) {
    this.grupo.name = lado > 0 ? 'espelhoEsquerdo' : 'espelhoDireito';
    vidro.geometry.computeBoundingBox();
    const meia = vidro.geometry.boundingBox!.max.x;
    this.x = vidro.position.x - lado * (meia + 0.004);
    this.z = [vidro.position.z, vidro.position.z];
    this.grupo.add(vidro);
  }

  por(de: Mesh, { geometria, z }: Concha): void {
    const o = new Mesh(geometria, de.material);
    Object.assign(o, { name: de.name, castShadow: de.castShadow, receiveShadow: de.receiveShadow, renderOrder: de.renderOrder });
    this.grupo.add(o);
    this.z = [Math.min(this.z[0], z[0]), Math.max(this.z[1], z[1])];
  }

  dobrar(angulo: number): void {
    const r = this.lado * angulo;
    const [x, z] = [this.x, this.z[angulo < 0 ? 1 : 0]];
    const [s, c] = [Math.sin(r), Math.cos(r)];
    this.grupo.rotation.y = r;
    this.grupo.position.set(x - (x * c + z * s), 0, z - (z * c - x * s));
  }
}

const prontos = new WeakMap<ModeloCarro, [EspelhoQueDobra, EspelhoQueDobra]>();

/** Solta os retrovisores de fora da lataria deste modelo. Vale antes de alguém separar as portas. */
export function soltarEspelhos(m: ModeloCarro, ficha: FichaCarro): [EspelhoQueDobra, EspelhoQueDobra] {
  let par = prontos.get(m);
  if (par) return par;
  const { esquerdo, direito } = m.retrovisores;
  const vidros = [esquerdo, direito].map(({ position: { x, y, z } }) => ({ x, y, z })) as [Vidro, Vidro];
  const malhas = m.grupo.children.filter((o): o is Mesh => o instanceof Mesh && o.geometry.index !== null && !Object.values(m.retrovisores).includes(o));
  par = [new EspelhoQueDobra(1, esquerdo), new EspelhoQueDobra(-1, direito)];
  for (const o of malhas) {
    const c = cortar(o.geometry, vidros, ficha.largura);
    if (!c) continue;
    o.geometry = c.resto;
    c.conchas.forEach((k, i) => k && par![i]!.por(o, k));
  }
  for (const e of par) m.grupo.add(e.grupo);
  prontos.set(m, par);
  return par;
}

/** Põe os retrovisores na pose da física. Num modelo com eles fundidos não faz nada. */
export function dobrarEspelhos(m: ModeloCarro, dobras: Dobras): void {
  prontos.get(m)?.forEach((e, i) => e.dobrar(dobras[i]!));
}

/** O que vai junto com a porta deste lado: a concha com o vidro ou, sem concha solta, só o vidro. */
export const espelhoDaPorta = (m: ModeloCarro, lado: 'esquerdo' | 'direito'): Group | Mesh => prontos.get(m)?.[lado === 'esquerdo' ? 0 : 1].grupo ?? m.retrovisores[lado];

/** Meio de cada vidro de fora no espaço do carro, com eles abertos. */
export const centrosDosEspelhos = (m: ModeloCarro): [Vector3, Vector3] => [m.retrovisores.esquerdo.position.clone(), m.retrovisores.direito.position.clone()];
