import type { CarroDaRua } from '../../fisica/frota';
import type { Visita } from './visita';

/** Como o serviço foi, para o dono decidir o que diz e quanto paga. */
export interface AcertoDeContas {
  valor: number;
  toques: number;
  /** Quanta paciência tinha sobrado, de 1 a 0. */
  paciencia: number;
  /** O ponteiro do tanque voltou mais baixo. */
  gasolina?: boolean;
}

/** Quem recebe os clientes. O plantão diz o que acontece; aqui estão as pessoas que fazem acontecer, várias ao mesmo tempo. */
export interface Porta {
  /** O cliente largou a chave, na mão do manobrista ou no contato: o carro é com ele. */
  aoDarChave: (v: Visita) => void;
  aoPagar: (v: Visita) => void;
  /** O dono está ao volante, pronto para ir. */
  aoPartir: (v: Visita) => void;
  /** Alguém está passando pela porta de um carro, ou indo até ela. */
  readonly passando: boolean;
  /** Este já está de pé na calçada, esperando o carro. */
  pronto(v: Visita): boolean;
  /** O cliente vem dirigindo este carro. */
  vir(v: Visita, carro: CarroDaRua): void;
  /** Parou na faixa de entrega: desce, larga a chave e entra. */
  chegar(v: Visita, carro: CarroDaRua): void;
  /** Pagou a conta: sai do restaurante, diz o que quer e espera na calçada. */
  sair(v: Visita): void;
  /** O que ele diz ao volante: pergunta onde larga o carro, aceita a vaga que lhe apontaram ou recusa. */
  dizer(v: Visita, o: 'largoAqui' | 'aliSim' | 'naoEntro'): void;
  /** O carro dele está na frente da porta, com o manobrista ainda dentro. */
  chamar(v: Visita): void;
  /** O dono acerta com o manobrista e entra no carro. */
  entregar(v: Visita, carro: CarroDaRua, a: AcertoDeContas): void;
  /** Alguma coisa segurou alguém: passa-se logo ao fim do que ele estava fazendo, seja largar a chave ou pegar o carro de volta. */
  apressar(v: Visita): void;
  /** O dono foi embora, com carro e tudo. */
  despedir(v: Visita): void;
  zerar(): void;
}

/** Sem ninguém em cena: a chave e o dinheiro trocam de mão na hora. */
export class NaHora implements Porta {
  aoDarChave: (v: Visita) => void = () => undefined;
  aoPagar: (v: Visita) => void = () => undefined;
  aoPartir: (v: Visita) => void = () => undefined;
  readonly passando = false;

  pronto(): boolean {
    return true;
  }
  vir(): void {}
  chegar(v: Visita): void {
    this.aoDarChave(v);
  }
  sair(): void {}
  dizer(): void {}
  chamar(): void {}
  entregar(v: Visita): void {
    this.aoPagar(v);
    this.aoPartir(v);
  }
  apressar(): void {}
  despedir(): void {}
  zerar(): void {}
}
