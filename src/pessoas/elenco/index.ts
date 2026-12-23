import type { Aparencia } from '../aparencia';
import type { Gente } from '../gente3d';
import type { Parados } from '../pela-porta';
import { Personagem, type Ponto } from './personagem';

/** Uma cena em andamento, que anda com o relógio do jogo. */
export interface Ato {
  passo(dt: number): void;
  /** A missão recomeçou. */
  zerar(): void;
}

/** Quem tem papel na história. É por aqui que uma missão cria gente com nome e cara fixos e manda nela. */
export class Elenco {
  private readonly todos = new Map<string, Personagem>();
  private readonly parados: Parados;
  private readonly atos = new Set<Ato>();

  constructor(private readonly gente: Gente) {
    const { multidao: m } = gente;
    this.parados = (x, z, raio) => m.parados(x, z, raio, []);
  }

  /** Alguém com este nome, neste ponto da rua ou, sem ponto, fora de vista até entrar em cena. Quem já existe volta como estava. */
  criar(nome: string, aparencia: Aparencia, onde?: Ponto, rumo = 0): Personagem {
    let q = this.todos.get(nome);
    if (q) return q;
    const p = this.gente.multidao.por(aparencia, ...(onde ?? [0, 0]), rumo, false);
    this.gente.acompanhar();
    q = new Personagem(nome, p, this.gente, this.parados);
    if (!onde) q.sumir().passo(0);
    this.todos.set(nome, q);
    return q;
  }

  /** Põe uma cena para andar. */
  encenar<A extends Ato>(a: A): A {
    this.atos.add(a);
    return a;
  }

  encerrar(a: Ato): void {
    a.zerar();
    this.atos.delete(a);
  }

  passo(dt: number): void {
    for (const a of this.atos) a.passo(dt);
  }

  zerar(): void {
    for (const a of this.atos) this.encerrar(a);
  }

  de(nome: string): Personagem | undefined {
    return this.todos.get(nome);
  }
}

export { Cliente, type Acerto, type Atendente, type Estado, type Fachada } from './cliente';
export { Personagem, type Ponto } from './personagem';
export { Vizinhos, type Portao, type Reclamacao, type Rua } from './vizinhos';
