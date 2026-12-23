export type Cor = 'verde' | 'amarelo' | 'vermelho';

/** Quem anda junto, e por quantos segundos de verde. */
export interface Fase {
  verdes: readonly string[];
  /** Pedestres que atravessam enquanto esta fase está aberta. */
  pes: readonly string[];
  verde: number;
}

export const AMARELO = 3;
/** Todos no vermelho, para o cruzamento esvaziar. */
export const LIMPA = 1.8;
/** O boneco verde pisca pelo tempo de quem já está na faixa terminar. */
export const PISCA = 7;

/** Um cruzamento com ciclo fixo. É só uma conta sobre o relógio: dois carros que olham ao mesmo tempo veem o mesmo. */
export class Semaforo {
  readonly ciclo: number;

  constructor(readonly fases: readonly Fase[], private readonly atraso = 0) {
    this.ciclo = fases.reduce((s, f) => s + f.verde + AMARELO + LIMPA, 0);
  }

  /** A fase deste instante e os segundos desde que ela abriu. */
  private agora(t: number): { fase: Fase; i: number; ha: number } {
    let ha = (((t + this.atraso) % this.ciclo) + this.ciclo) % this.ciclo;
    for (const [i, fase] of this.fases.entries()) {
      const dura = fase.verde + AMARELO + LIMPA;
      if (ha < dura) return { fase, i, ha };
      ha -= dura;
    }
    return { fase: this.fases[0]!, i: 0, ha: 0 };
  }

  cor(grupo: string, t: number): Cor {
    const { fase, ha } = this.agora(t);
    if (!fase.verdes.includes(grupo)) return 'vermelho';
    return ha < fase.verde ? 'verde' : ha < fase.verde + AMARELO ? 'amarelo' : 'vermelho';
  }

  /** O boneco da faixa: aberto, piscando com contagem, ou fechado. `resta` são os segundos até fechar, ou até abrir. */
  pe(grupo: string, t: number): { cor: 'verde' | 'pisca' | 'vermelho'; resta: number } {
    const { fase, i, ha } = this.agora(t);
    const fecha = fase.verde + AMARELO - 1;
    if (fase.pes.includes(grupo) && ha < fecha) return { cor: ha < fecha - PISCA ? 'verde' : 'pisca', resta: fecha - ha };
    let resta = fase.verde + AMARELO + LIMPA - ha;
    for (let k = 1; k <= this.fases.length; k++) {
      const f = this.fases[(i + k) % this.fases.length]!;
      if (f.pes.includes(grupo)) break;
      resta += f.verde + AMARELO + LIMPA;
    }
    return { cor: 'vermelho', resta };
  }
}
