import type { Ator } from './ator';
import { UNIFORMES } from './aparencia';
import { type Eu, type Veste, aparenciaDe, lerEu, salvarEu } from './eu';

/** O que o personagem de quem joga veste: a roupa dele nas folgas e o uniforme no turno. Sem nada escolhido, é o uniforme sempre, como antes. */
export class Roupa {
  private escolhido = lerEu();
  private vestida = '';

  constructor() {
    this.vestida = this.chave(null);
  }

  get eu(): Eu | null {
    return this.escolhido;
  }

  /** Guarda a escolha nova; nulo volta ao de sempre. */
  escolher(eu: Eu | null): void {
    this.escolhido = eu;
    salvarEu(eu);
  }

  private chave(v: Veste | null): string {
    return JSON.stringify(v);
  }

  /** Troca a roupa se ela não é a da hora. Chame com a rua parada: no escuro ou atrás de um menu. */
  conferir(quem: Pick<Ator, 'vestir'> & { veste: Veste | null }, noTurno: boolean): void {
    const { eu } = this;
    const veste = eu && { eu, uniforme: noTurno };
    const chave = this.chave(veste);
    if (chave === this.vestida || !quem.vestir(veste ? aparenciaDe(veste.eu, veste.uniforme) : UNIFORMES.manobrista)) return;
    this.vestida = chave;
    quem.veste = veste;
  }
}
