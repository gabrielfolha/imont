import { gravar, ler } from '../jogo/ajustes';
import type { Entrada } from '../jogo/entrada';

const CHAVE = 'imont.sabe.olhar';
/** Quantas vezes a dica aparece na vida de quem joga, quanto fica na tela e o descanso entre elas, em segundos. */
const [VEZES, FICA, DESCANSA] = [3, 3, 25];

export const CLIQUE_PARA_OLHAR = 'Clique para olhar em volta';

/** Quem mexe o mouse solto, dirigindo, quer olhar: a dica diz como. Some de vez no primeiro clique que prende o ponteiro. */
export class LicaoOlhar {
  private vistas = Number(ler(CHAVE)) || 0;
  private descanso = 0;

  constructor(private readonly avisar: (texto: string, segundos: number) => void) {}

  /** Uma vez por quadro, dirigindo. `livre`: não há outro aviso na tela. */
  olhar(e: Entrada, livre: boolean, dt: number): void {
    if (this.vistas >= VEZES || e.peloTrackpad || e.imposto) return;
    if (e.preso) return void (e.prendeuNoClique && this.lembrar(VEZES));
    this.descanso -= dt;
    if (!livre || this.descanso > 0 || !e.mexeu) return;
    this.descanso = DESCANSA;
    this.avisar(CLIQUE_PARA_OLHAR, FICA);
    this.lembrar(this.vistas + 1);
  }

  private lembrar(vistas: number): void {
    this.vistas = vistas;
    gravar(CHAVE, vistas);
  }
}
