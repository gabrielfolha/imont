import { type PerspectiveCamera, Vector3 } from 'three';
import type { V3 } from '../fisica/matematica';
import { clique } from '../som/rua';
import type { Som } from '../som/som';
import { type Saida, type Voz, ai, baque, grito, resmungo, ui } from '../som/vozes';
import type { Gente } from './gente3d';
import type { Pessoa } from './mente/pessoa';
import { ROLA } from './queda/tombo';

/** A voz sai da aparência: a mesma pessoa fala sempre no mesmo tom. */
function vozDe({ aparencia: a, id }: Pessoa): Voz {
  const varia = 1 + (((id * 37) % 11) / 10 - 0.5) * 0.24;
  return { tom: (a.silhueta === 'f' ? 205 : 118) * varia * (a.idade === 'idoso' ? 1.08 : 1), boca: (a.silhueta === 'f' ? 1.14 : 1) * (1.7 / a.altura) ** 0.6 };
}

/** Dá som à gente da rua: baque, grito e fala, mais baixo de longe e do lado certo. */
export class Barulho {
  private readonly faladas = new WeakSet<object>();
  private readonly direita = new Vector3();
  private readonly v = new Vector3();
  private camera: PerspectiveCamera | null = null;

  constructor(private readonly gente: Gente, private readonly som: Som) {
    gente.multidao.ouvintes.add(({ tipo, quem }) => {
      const voz = vozDe(quem);
      if (tipo === 'susto' && !quem.caida) this.tocar(quem, 0.7, (s) => ai(s, voz));
      // a pessoa enquadra antes de apertar
      if (tipo === 'fotografou') setTimeout(() => this.tocar(quem, 0.9, clique), 2300);
      if (tipo !== 'atropelado') return;
      const { forca } = quem.caida!;
      const voa = forca > 7;
      this.tocar(quem, 1, (s) => baque(s, Math.min(1, 0.35 + forca / 9), 1, voa));
      this.tocar(quem, 1, (s) => (forca < ROLA ? ui(s, voz) : grito(s, voz, voa ? Math.min(1.7, 0.7 + forca * 0.07) : 0.6)));
    });
  }

  /** Uma vez por quadro, com a câmera no lugar. */
  atualizar(camera: PerspectiveCamera): void {
    this.camera = camera;
    for (const p of this.gente.multidao.pessoas) {
      const b = this.gente.quedas.tomboDe(p)?.baque ?? 0;
      if (b > 0) this.tocar(p, 0.9, (s) => baque(s, Math.min(1, b / 7), 0));
      const { fala } = p;
      if (!fala || this.faladas.has(fala)) continue;
      this.faladas.add(fala);
      this.tocar(p, 0.8, (s) => resmungo(s, vozDe(p), fala.texto, p.humor < -0.3));
    }
  }

  private tocar(p: Pessoa, volume: number, f: (s: Saida) => void): void {
    const { camera } = this;
    if (!camera) return;
    const onde: V3 = [p.x, camera.position.y, p.z];
    this.v.set(...onde).sub(camera.position);
    const longe = this.v.length();
    const lado = longe > 0.5 ? this.v.dot(this.direita.setFromMatrixColumn(camera.matrixWorld, 0)) / longe : 0;
    this.som.em(volume / (1 + (longe / 7) ** 2), lado * 0.7, f);
  }
}
