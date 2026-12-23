import { gravar, ler } from './ajustes';

const CHAVE = 'imont.progresso';

/** Melhores estrelas de cada fase, guardadas neste navegador. Sem armazenamento, vale só até fechar a página. */
export class Progresso {
  private readonly melhores = new Map<string, number>();

  constructor() {
    const lido = ler(CHAVE);
    if (typeof lido !== 'object' || lido === null) return;
    for (const [id, n] of Object.entries(lido)) if (n === 1 || n === 2 || n === 3) this.melhores.set(id, n);
  }

  estrelas(id: string): number {
    return this.melhores.get(id) ?? 0;
  }

  /** Só guarda se for melhor que antes. */
  anotar(id: string, estrelas: number): void {
    if (estrelas <= this.estrelas(id)) return;
    this.melhores.set(id, estrelas);
    gravar(CHAVE, Object.fromEntries(this.melhores));
  }
}
