import type { Aparencia } from '../aparencia';
import type { CarroComPortas } from '../pela-porta';
import { Cliente, type Fachada } from './cliente';
import type { Ato, Elenco } from './index';
import type { Manobrista } from '../manobrista';

/** Quanto o cliente janta e quanto espera pelo carro antes de perder a paciência, em segundos. */
const JANTA = 25;
const ESPERA = 75;
const GORJETA = 12;
/** O carro parado até aqui da porta, em metros, está entregue. */
const NA_PORTA = 9;

/**
 * Cena de teste: um cliente chega, entrega a chave, janta, pede o carro e vai embora, sem turno nem restaurante.
 * No jogo quem conta o tempo e a gorjeta é a missão.
 */
export class CenaCliente implements Ato {
  readonly cliente: Cliente;
  private t = 0;
  private toquesAntes = 0;

  constructor(elenco: Elenco, nome: string, quem: Aparencia, private readonly casa: Fachada, private readonly manobrista: Manobrista, private readonly carro: () => { portas: CarroComPortas; velocidade: number; toques: number }) {
    this.cliente = new Cliente(elenco.criar(nome, quem), casa, manobrista);
    this.cliente.aoMudar = () => (this.t = 0);
    this.cliente.chegar(carro().portas, 'Cuidado que a embreagem é baixa. E eu também sou.');
  }

  passo(dt: number): void {
    const { cliente: c, casa, manobrista: m } = this;
    this.t += dt;
    if (c.estado === 'jantando' && this.t > JANTA) {
      this.toquesAntes = this.carro().toques;
      c.pedir('O meu é aquele que você guardou. Espero.');
    } else if (c.estado === 'esperando') {
      c.paciencia = Math.max(0, 1 - this.t / ESPERA);
      const { portas, velocidade, toques } = this.carro();
      const { pos } = portas.foto();
      const perto = Math.hypot(pos[0] - casa.fora[0], pos[2] - casa.fora[1]) < NA_PORTA;
      const raspou = toques - this.toquesAntes;
      const chegou = m.aPe && Math.hypot(m.x - c.quem.p.x, m.z - c.quem.p.z) < NA_PORTA;
      if (perto && chegou && Math.abs(velocidade) < 0.1) c.receber(portas, { valor: Math.max(0, Math.round(GORJETA * c.paciencia) - raspou * 3), toques: raspou, paciencia: c.paciencia });
    } else if (c.estado === 'aoVolante' && this.t > 2.5) c.partir();
    c.passo(dt);
  }

  zerar(): void {
    this.cliente.zerar();
  }
}
