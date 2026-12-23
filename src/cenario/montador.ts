import { BoxGeometry, type BufferGeometry, Euler, Group, type Material, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Um trecho de uma malha compartilhada, contado em vértices desenhados. */
export interface Fatia {
  malha: Mesh;
  inicio: number;
  total: number;
}

/** O que foi desenhado de um objeto do mapa: por aqui dá para tirar só ele do meio dos outros. */
export interface Peca {
  nome: string;
  x: number;
  z: number;
  fatias: Fatia[];
}

interface Opcoes {
  sombra?: boolean;
  recebe?: boolean;
  /** Falso só para folha, fio e enfeite sem corpo. O resto precisa ter colisão (há um teste para isso). */
  solido?: boolean;
}

/** Junta tudo que é parado em poucas malhas (uma por material e trecho da rua) para desenhar rápido. */
export class Montador {
  /** Tudo que foi desenhado, guardado só quando um teste vai conferir contra a física. */
  readonly pecas: { solido: boolean; geometria: BufferGeometry }[] = [];
  /** Os objetos que podem sair do lugar. Só ficam prontos depois de `montar`. */
  readonly derrubaveis: Peca[] = [];
  constructor(private readonly registrar = false) {}

  private lotes = new Map<string, { material: Material; op: Opcoes; partes: BufferGeometry[]; donos: (Peca | null)[] }>();
  private dono: Peca | null = null;

  /** Tudo que `desenhar` puser é do objeto do mapa com esse nome nesse lugar. */
  peca(nome: string, x: number, z: number, desenhar: () => void): void {
    this.derrubaveis.push((this.dono = { nome, x, z, fatias: [] }));
    desenhar();
    this.dono = null;
  }

  por(material: Material, geometria: BufferGeometry, x = 0, y = 0, z = 0, op: Opcoes = {}, giro?: Euler): void {
    const g = geometria.index ? geometria.toNonIndexed() : geometria.clone();
    for (const nome of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(nome)) g.deleteAttribute(nome);
    g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(giro ?? new Euler()), new Vector3(1, 1, 1)));
    g.computeBoundingBox();
    const caixa = g.boundingBox!;
    if (this.registrar) this.pecas.push({ solido: op.solido ?? true, geometria: g });
    const trecho = Math.floor((caixa.min.z + caixa.max.z) / 2 / 26);
    const chave = `${material.uuid}|${op.sombra ?? true}|${op.recebe ?? true}|${trecho}`;
    let l = this.lotes.get(chave);
    if (!l) this.lotes.set(chave, (l = { material, op, partes: [], donos: [] }));
    l.partes.push(g);
    l.donos.push(this.dono);
  }

  /** Caixa entre dois cantos, com a textura em metros divididos por `ladrilho`. */
  caixa(material: Material, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, ladrilho = 3, op: Opcoes = {}): void {
    this.por(material, caixaEmMetros(x1 - x0, y1 - y0, z1 - z0, ladrilho), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, op);
  }

  montar(): Group {
    const grupo = new Group();
    for (const l of this.lotes.values()) {
      const m = new Mesh(mergeGeometries(l.partes), l.material);
      m.castShadow = l.op.sombra ?? true;
      m.receiveShadow = l.op.recebe ?? true;
      m.matrixAutoUpdate = false;
      grupo.add(m);
      this.repartir(m, l.partes, l.donos);
    }
    this.lotes.clear();
    return grupo;
  }

  /** Conta a cada dono que trecho da malha é dele, juntando os vizinhos. */
  private repartir(malha: Mesh, partes: readonly BufferGeometry[], donos: readonly (Peca | null)[]): void {
    let inicio = 0;
    partes.forEach((p, i) => {
      const total = p.attributes.position!.count;
      const fatias = donos[i]?.fatias;
      const ultima = fatias?.at(-1);
      if (ultima?.malha === malha && ultima.inicio + ultima.total === inicio) ultima.total += total;
      else fatias?.push({ malha, inicio, total });
      inicio += total;
    });
  }
}

/** Caixa com UV em metros: a textura não estica com o tamanho. A base fica em v = 0. */
export function caixaEmMetros(l: number, a: number, c: number, ladrilho: number): BufferGeometry {
  const g = new BoxGeometry(l, a, c);
  const p = g.attributes.position!;
  const n = g.attributes.normal!;
  const uv = g.attributes.uv!;
  for (let i = 0; i < p.count; i++) {
    const [x, y, z] = [p.getX(i), p.getY(i) + a / 2, p.getZ(i)];
    if (Math.abs(n.getY(i)) > 0.5) uv.setXY(i, x / ladrilho, z / ladrilho);
    else if (Math.abs(n.getX(i)) > 0.5) uv.setXY(i, z / ladrilho, y / ladrilho);
    else uv.setXY(i, x / ladrilho, y / ladrilho);
  }
  return g;
}
