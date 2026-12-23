const CHAVE = 'imont.progresso';

/** Melhores estrelas de cada fase, guardadas neste navegador. Sem armazenamento, vale só até fechar a página. */
export class Progresso {
  private readonly melhores = new Map<string, number>();

  constructor() {
    try {
      const lido: unknown = JSON.parse(localStorage.getItem(CHAVE) ?? 'null');
      if (typeof lido !== 'object' || lido === null) return;
      for (const [id, n] of Object.entries(lido)) if (n === 1 || n === 2 || n === 3) this.melhores.set(id, n);
    } catch {
      // navegação privada ou dado estragado: começa do zero
    }
  }

  estrelas(id: string): number {
    return this.melhores.get(id) ?? 0;
  }

  /** Só guarda se for melhor que antes. */
  anotar(id: string, estrelas: number): void {
    if (estrelas <= this.estrelas(id)) return;
    this.melhores.set(id, estrelas);
    try {
      localStorage.setItem(CHAVE, JSON.stringify(Object.fromEntries(this.melhores)));
    } catch {
      // armazenamento cheio ou proibido: o jogo segue
    }
  }
}
