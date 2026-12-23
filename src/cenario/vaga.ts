import { Color, DoubleSide, Group, Mesh, MeshBasicMaterial } from 'three';
import type { Encaixe } from '../jogo/avaliacao';
import type { Vaga } from '../mapa/missoes';
import { deitado } from './chao';

export type LuzVaga = 'vazia' | 'dentro' | 'certo';
const FUNDO: Record<LuzVaga, { cor: string; opacidade: number }> = {
  vazia: { cor: '#ffffff', opacidade: 0.17 },
  dentro: { cor: '#ffb52e', opacidade: 0.26 },
  certo: { cor: '#3ddc6b', opacidade: 0.44 },
};
const VERDE = '#3ddc6b';
const VERMELHO = '#ff4a2e';
const LARGURA_LINHA = 0.11;

/** Vaga pintada no chão. O fundo diz se o carro está no lugar; cada linha fica vermelha quando o carro passa dela. */
export class VagaNoChao {
  readonly grupo = new Group();
  private readonly fundo: MeshBasicMaterial;
  /** Na ordem frente, trás, esquerda, direita de quem está estacionado. */
  private readonly linhas: MeshBasicMaterial[];

  constructor(v: Vaga, rumo = 0, private readonly corVazia = '#ffffff') {
    const material = () => new MeshBasicMaterial({ transparent: true, depthWrite: false, side: DoubleSide, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });
    this.fundo = material();
    const m = (x0: number, x1: number, z0: number, z1: number, mat: MeshBasicMaterial) => {
      const o = new Mesh(deitado(x0, x1, z0, z1, 0.014), mat);
      o.renderOrder = 2;
      this.grupo.add(o);
      return mat;
    };
    const e = LARGURA_LINHA;
    m(v.x0 + e, v.x1 - e, v.z0 + e, v.z1 - e, this.fundo);
    const maisX = m(v.x1 - e, v.x1, v.z0, v.z1, material());
    const menosX = m(v.x0, v.x0 + e, v.z0, v.z1, material());
    const maisZ = m(v.x0 + e, v.x1 - e, v.z1 - e, v.z1, material());
    const menosZ = m(v.x0 + e, v.x1 - e, v.z0, v.z0 + e, material());
    this.linhas = Math.abs(Math.sin(rumo)) > 0.7 ? [maisX, menosX, menosZ, maisZ] : [maisZ, menosZ, maisX, menosX];
    this.acender('vazia');
  }

  /** Só as linhas, como tinta de rua, sem o fundo aceso. */
  soTinta(sim: boolean): void {
    this.fundo.visible = !sim;
  }

  /** Com o encaixe, cada linha mostra se o carro está para dentro dela. */
  acender(l: LuzVaga, e?: Encaixe): void {
    const f = FUNDO[l];
    this.fundo.color.set(l === 'vazia' ? this.corVazia : f.cor);
    this.fundo.opacity = f.opacidade;
    const s = e?.sobra;
    const passou = s && [s.frente, s.tras, s.esquerda, s.direita].map((cm) => cm < -3);
    this.linhas.forEach((m, i) => {
      m.color.copy(new Color(l === 'certo' ? VERDE : !passou ? (l === 'vazia' ? this.corVazia : f.cor) : passou[i] ? VERMELHO : VERDE));
      m.opacity = l === 'vazia' && !passou ? 0.8 : 1;
    });
  }
}

/** Contorno no asfalto de onde parar antes da ré. */
export class PareAqui {
  readonly grupo = new Group();
  private readonly tinta = new MeshBasicMaterial({ color: '#ffc425', transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 });

  constructor(x: number, frente: number, tras: number, largura: number) {
    const m = (x0: number, x1: number, z0: number, z1: number) => {
      const o = new Mesh(deitado(x0, x1, z0, z1, 0.013), this.tinta);
      o.renderOrder = 2;
      this.grupo.add(o);
    };
    const [a, b] = [x - largura / 2 - 0.08, x + largura / 2 + 0.08];
    // só os cantos e a linha de parada: não se confunde com a vaga
    m(a, b, frente, frente + 0.22);
    for (const lado of [a, b - 0.08]) {
      m(lado, lado + 0.08, frente - 0.9, frente);
      m(lado, lado + 0.08, tras, tras + 0.6);
    }
  }

  pulsar(relogio: number): void {
    this.tinta.opacity = 0.62 + 0.3 * Math.sin(relogio * 4);
  }
}
