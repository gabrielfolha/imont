import type { PerspectiveCamera } from 'three';
import { Ouvido } from '../som/ouvido';
import { clique } from '../som/rua';
import type { Som } from '../som/som';
import { type Saida, type Voz, ai, baque, grito, resmungo, ui } from '../som/vozes';
import type { Gente } from './gente3d';
import type { Pessoa } from './mente/pessoa';
import { ROLA } from './queda/tombo';

/** A voz sai da aparência: a mesma pessoa fala sempre no mesmo tom. */
export function vozDe({ aparencia: a, id }: Pick<Pessoa, 'aparencia' | 'id'>): Voz {
  const varia = 1 + (((id * 37) % 11) / 10 - 0.5) * 0.24;
  return { tom: (a.silhueta === 'f' ? 205 : 118) * varia * (a.idade === 'idoso' ? 1.08 : 1), boca: (a.silhueta === 'f' ? 1.14 : 1) * (1.7 / a.altura) ** 0.6 };
}

/** Dá som à gente da rua: baque, grito e fala, mais baixo de longe e do lado certo. */
export class Barulho {
  private readonly faladas = new WeakSet<object>();
  private readonly ouvido = new Ouvido();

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
    this.ouvido.atualizar(camera);
    for (const p of this.gente.multidao.pessoas) {
      const b = this.gente.quedas.tomboDe(p)?.baque ?? 0;
      if (b > 0) this.tocar(p, 0.9, (s) => baque(s, Math.min(1, b / 7), 0));
      const { fala } = p;
      if (!fala || this.faladas.has(fala)) continue;
      this.faladas.add(fala);
      this.tocar(p, 0.8, (s) => resmungo(s, vozDe(p), fala.texto, p.humor < -0.3));
    }
  }

  /** Um som que sai deste ponto da rua, na altura da câmera. */
  tocar(p: { x: number; z: number }, volume: number, f: (s: Saida) => void): void {
    const o = this.ouvido.de(p.x, p.z);
    if (o) this.som.em(volume * o.volume, o.lado, f);
  }
}
