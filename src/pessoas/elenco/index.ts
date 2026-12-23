import type { Aparencia } from '../aparencia';
import type { Gente } from '../gente3d';
import type { Parados } from '../pela-porta';
import { Personagem } from './personagem';

/** Quem tem papel na história. É por aqui que uma missão cria gente com nome e cara fixos e manda nela. */
export class Elenco {
  private readonly todos = new Map<string, Personagem>();
  private readonly parados: Parados;

  constructor(private readonly gente: Gente) {
    const { multidao: m } = gente;
    this.parados = (x, z, raio) => m.parados(x, z, raio, []);
  }

  /** Alguém com este nome. Quem já existe volta como estava. */
  criar(nome: string, aparencia: Aparencia, x = 0, z = 0, rumo = 0): Personagem {
    let q = this.todos.get(nome);
    if (q) return q;
    const p = this.gente.multidao.por(aparencia, x, z, rumo, false);
    this.gente.acompanhar();
    q = new Personagem(nome, p, this.gente, this.parados);
    this.todos.set(nome, q);
    return q;
  }

  de(nome: string): Personagem | undefined {
    return this.todos.get(nome);
  }
}

export { Cliente, type Acerto, type Atendente, type Estado, type Fachada } from './cliente';
export { Personagem } from './personagem';
