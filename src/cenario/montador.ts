import { BoxGeometry, type BufferGeometry, Euler, Group, Material, Matrix4, Mesh, Quaternion, Vector3 } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { Lugar3D } from '../mapa/pedaco';
import type { Acabamento } from './camadas';
import { Malha, type MateriaisMalha, Partilha } from './malha';

interface Opcoes {
  sombra?: boolean;
  recebe?: boolean;
  /** Falso só para folha, fio e enfeite sem corpo. O resto precisa ter colisão (há um teste para isso). */
  solido?: boolean;
  /** Vez de desenhar entre os transparentes: antes dos vidros é negativo. */
  ordem?: number;
}

/** O que se guarda de cada ponto. Cor e luz só têm os decalques. */
const ATRIBUTOS: readonly string[] = ['position', 'normal', 'uv', 'color', 'luz'];

/** Lado do quadrado de chão que vira uma malha só: o que está fora da vista não é desenhado. */
const TRECHO = 26;

/**
 * Junta tudo que é parado em poucas malhas (uma por material e trecho da rua) para desenhar rápido.
 * O que vem com um acabamento em vez de um material vai para a `malha`, que usa o material único.
 */
export class Montador {
  /** Tudo que foi desenhado, guardado só quando um teste vai conferir contra a física. */
  readonly pecas: { solido: boolean; geometria: BufferGeometry }[] = [];
  readonly malha: Malha;
  constructor(private readonly registrar = false) {
    this.malha = new Malha(registrar);
  }

  private lotes = new Map<string, { material: Material; op: Opcoes; partes: BufferGeometry[]; vertices: number; partilha: Partilha }>();
  private lugar: Matrix4 | null = null;

  /** Monta nas coordenadas de uma peça do mapa: o que se põe aqui dentro já cai no lugar dela. Uma dentro da outra, somam. */
  em(l: Lugar3D, montar: () => void): void {
    const antes = this.lugar;
    const aqui = new Matrix4().makeRotationY(l.rumo).setPosition(l.x, l.y, l.z);
    this.lugar = antes ? antes.clone().multiply(aqui) : aqui;
    this.malha.em({ x: l.x, y: l.y, z: l.z, dx: Math.cos(l.rumo), dz: -Math.sin(l.rumo) }, montar);
    this.lugar = antes;
  }

  /** Tudo que `desenhar` puser é do objeto do mapa com esse nome, que fica em (x, z) nas coordenadas da peça. */
  peca(nome: string, x: number, z: number, desenhar: () => void): void {
    this.malha.peca(nome, x, z, desenhar);
  }

  por(material: Material | Acabamento, geometria: BufferGeometry, x = 0, y = 0, z = 0, op: Opcoes = {}, giro?: Euler): void {
    const g = geometria.index ? geometria.toNonIndexed() : geometria.clone();
    for (const nome of Object.keys(g.attributes)) if (!ATRIBUTOS.includes(nome)) g.deleteAttribute(nome);
    g.applyMatrix4(new Matrix4().compose(new Vector3(x, y, z), new Quaternion().setFromEuler(giro ?? new Euler()), new Vector3(1, 1, 1)));
    if (!(material instanceof Material)) this.malha.calado(() => this.malha.com({ classe: op.sombra === false ? 'tinta' : 'grosso' }, () => this.malha.geometria(g, material)));
    if (this.lugar) g.applyMatrix4(this.lugar);
    if (this.registrar) this.pecas.push({ solido: op.solido ?? true, geometria: g });
    if (!(material instanceof Material)) return;
    g.computeBoundingBox();
    const caixa = g.boundingBox!;
    const trecho = [(caixa.min.x + caixa.max.x) / 2, (caixa.min.z + caixa.max.z) / 2].map((v) => Math.floor(v / TRECHO)).join();
    const chave = `${material.uuid}|${op.sombra ?? true}|${op.recebe ?? true}|${trecho}`;
    let l = this.lotes.get(chave);
    if (!l) this.lotes.set(chave, (l = { material, op, partes: [], vertices: 0, partilha: new Partilha() }));
    const n = g.attributes.position!.count;
    l.partilha.dar(this.malha.dono, l.vertices, n);
    l.vertices += n;
    l.partes.push(g);
  }

  /** Caixa entre dois cantos, com a textura em metros divididos por `ladrilho`. */
  caixa(material: Material | Acabamento, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, ladrilho = 3, op: Opcoes = {}): void {
    this.por(material, caixaEmMetros(x1 - x0, y1 - y0, z1 - z0, ladrilho), (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, op);
  }

  montar(unicos: MateriaisMalha): Group {
    const grupo = this.malha.montar(unicos);
    for (const l of this.lotes.values()) {
      const m = new Mesh(mergeGeometries(l.partes), l.material);
      m.castShadow = l.op.sombra ?? true;
      m.receiveShadow = l.op.recebe ?? true;
      m.renderOrder = l.op.ordem ?? 0;
      m.matrixAutoUpdate = false;
      l.partilha.entregar(m);
      grupo.add(m);
    }
    this.lotes.clear();
    return grupo;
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
