import type { V3 } from '../fisica/matematica';
import { type Ocasiao, frase } from '../pessoas/falas';
import type { Falante } from '../tela/baloes';
import type { Motorista } from './motorista';
import type { Transito } from './transito';

type Motivo = Extract<Ocasiao, 'batida' | 'esbarrao' | 'travado' | 'freada'>;

/** Uma frase não atropela a outra, e o mesmo motorista descansa este tanto entre duas, em segundos. */
const DESCANSO = 3.5;
/** Segundos que o balão fica: um tanto fixo e mais um pouco por letra. */
const DURA = { base: 1.9, letra: 0.045 };

/** O que quem dirige tem a dizer sobre quem joga, em balões em cima do carro. */
export class Queixas {
  private readonly fila: { m: Motorista; por: Motivo; em: number }[] = [];
  private readonly calado = new Map<Motorista, number>();

  constructor(private readonly transito: Transito, private readonly sorte: () => number) {
    transito.ouvintes.add(({ tipo, quem }) => {
      if (tipo === 'susto') this.reclamar(quem, 'freada', 0.4);
      if (tipo === 'buzina' && sorte() < 0.6) this.reclamar(quem, 'travado', 0.5);
    });
  }

  /** Daqui a `em` segundos ele fala. A batida passa na frente de qualquer outro assunto. */
  reclamar(m: Motorista, por: Motivo, em: number): void {
    const i = this.fila.findIndex((q) => q.m === m);
    if (i >= 0) {
      if (por !== 'batida') return;
      this.fila.splice(i, 1);
    }
    this.fila.push({ m, por, em });
  }

  passo(dt: number): void {
    const { tempo } = this.transito;
    for (const q of [...this.fila]) {
      if ((q.em -= dt) > 0) continue;
      this.fila.splice(this.fila.indexOf(q), 1);
      if (!this.transito.naRua(q.m) || (this.calado.get(q.m) ?? 0) > tempo) continue;
      const texto = frase(q.por, this.sorte);
      const ate = tempo + DURA.base + texto.length * DURA.letra;
      q.m.fala = { texto, ate };
      this.calado.set(q.m, ate + DESCANSO);
    }
    for (const m of this.transito.motoristas) if (m.fala && m.fala.ate < tempo) m.fala = null;
  }

  /** `teto` é o ponto em cima da cabeça de quem dirige cada carro. */
  falantes(teto: (m: Motorista) => V3): Falante[] {
    return this.transito.motoristas.flatMap((m): Falante[] => (m.fala && this.transito.naRua(m) ? [{ onde: teto(m), texto: m.fala.texto, bravo: true, zonza: false }] : []));
  }
}
