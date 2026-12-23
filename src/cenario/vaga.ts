import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial } from 'three';
import type { Vaga } from '../mapa/missoes';
import { deitado } from './chao';

export type LuzVaga = 'vazia' | 'dentro' | 'certo';
const CORES: Record<LuzVaga, { cor: string; fundo: number; borda: number }> = {
  vazia: { cor: '#ffffff', fundo: 0.17, borda: 0.8 },
  dentro: { cor: '#ffb52e', fundo: 0.24, borda: 0.95 },
  certo: { cor: '#3ddc6b', fundo: 0.42, borda: 1 },
};

/** Vaga pintada no chão, que acende conforme a posição do carro. */
export class VagaNoChao {
  readonly grupo = new Group();
  private readonly fundo: MeshBasicMaterial;
  private readonly borda: MeshBasicMaterial;

  constructor(v: Vaga, private readonly corVazia = '#ffffff') {
    const base = { transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 };
    this.fundo = new MeshBasicMaterial(base);
    this.borda = new MeshBasicMaterial(base);
    const m = (x0: number, x1: number, z0: number, z1: number, mat: MeshBasicMaterial) => {
      const o = new Mesh(deitado(x0, x1, z0, z1, 0.014), mat);
      o.renderOrder = 2;
      this.grupo.add(o);
    };
    const e = 0.09;
    m(v.x0 + e, v.x1 - e, v.z0 + e, v.z1 - e, this.fundo);
    m(v.x0, v.x0 + e, v.z0, v.z1, this.borda);
    m(v.x1 - e, v.x1, v.z0, v.z1, this.borda);
    m(v.x0 + e, v.x1 - e, v.z0, v.z0 + e, this.borda);
    m(v.x0 + e, v.x1 - e, v.z1 - e, v.z1, this.borda);
    this.acender('vazia');
  }

  acender(l: LuzVaga): void {
    const c = CORES[l];
    const cor = new Color(l === 'vazia' ? this.corVazia : c.cor);
    this.fundo.color.copy(cor);
    this.borda.color.copy(cor);
    this.fundo.opacity = c.fundo;
    this.borda.opacity = c.borda;
  }
}
