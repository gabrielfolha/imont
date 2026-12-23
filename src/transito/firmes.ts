import type { Mundo } from '../fisica/mundo';
import type { Objeto } from '../mapa/objetos';

/** A menos de `entra` metros de quem joga a coisa existe na física; a mais de `sai`, é só desenho. */
const PERTO = { entra: 60, sai: 80 };
/** Quanto quem joga anda até se olhar de novo. */
const MUDOU = 8;

/** Postes, placas e abrigos da rua que seguram um carro. Numa cidade inteira, só os de perto ocupam a física. */
export class Firmes {
  private readonly dentro = new Set<Objeto>();
  private olhou = { x: Infinity, z: 0 };

  constructor(private readonly mundo: Mundo, private todos: readonly Objeto[]) {}

  /** A lista mudou: sai da física o que não está mais nela. */
  trocar(todos: readonly Objeto[]): void {
    this.todos = todos;
    this.olhou = { x: Infinity, z: 0 };
    const ficam = new Set(todos);
    for (const o of this.dentro) {
      if (ficam.has(o)) continue;
      this.mundo.tirarObjeto(o);
      this.dentro.delete(o);
    }
  }

  get quantos(): number {
    return this.dentro.size;
  }

  seguir(x: number, z: number): void {
    if (Math.hypot(x - this.olhou.x, z - this.olhou.z) < MUDOU) return;
    this.olhou = { x, z };
    for (const o of this.todos) {
      const longe = Math.hypot(o.pos[0] - x, o.pos[2] - z);
      const ja = this.dentro.has(o);
      if (!ja && longe < PERTO.entra) {
        this.mundo.por(o);
        this.dentro.add(o);
      } else if (ja && longe > PERTO.sai) {
        this.mundo.tirarObjeto(o);
        this.dentro.delete(o);
      }
    }
  }

  destruir(): void {
    for (const o of this.dentro) this.mundo.tirarObjeto(o);
    this.dentro.clear();
  }
}
