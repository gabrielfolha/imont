import type { CarroDaRua } from '../../fisica/frota';
import type { Pose } from '../../mapa/vaga';

/** Como o serviço foi, para o dono decidir o que diz e quanto paga. */
export interface AcertoDeContas {
  valor: number;
  toques: number;
  /** Quanta paciência tinha sobrado, de 1 a 0. */
  paciencia: number;
  /** O ponteiro do tanque voltou mais baixo. */
  gasolina?: boolean;
}

/** Quem recebe os clientes na calçada. O plantão diz o que acontece; aqui estão as pessoas que fazem acontecer. */
export interface Porta {
  aoDarChave: () => void;
  aoPagar: () => void;
  /** O dono está ao volante, pronto para ir. */
  aoPartir: () => void;
  /** O cliente da vez está passando pela porta do carro, ou indo até ela. */
  readonly passando: boolean;
  /** Onde está quem ainda tem a chave, em coordenadas do mundo. */
  readonly onde: Pose | null;
  /** O cliente vem dirigindo este carro. */
  vir(carro: CarroDaRua): void;
  /** Parou na frente da casa e desce com a chave ou, sem carro, sai do restaurante e espera. */
  atender(carro: CarroDaRua | null): void;
  /** O carro está na calçada, com o manobrista ainda dentro. */
  chamar(): void;
  /** O dono acerta com o manobrista e entra no carro. */
  entregar(carro: CarroDaRua, a: AcertoDeContas): void;
  /** Alguma coisa segurou o dono na calçada: está pago, e ele está ao volante. */
  apressar(): void;
  /** O dono foi embora, com carro e tudo. */
  despedir(): void;
  zerar(): void;
}

/** Sem ninguém em cena: a chave e o dinheiro trocam de mão na hora. */
export class NaHora implements Porta {
  aoDarChave: () => void = () => undefined;
  aoPagar: () => void = () => undefined;
  aoPartir: () => void = () => undefined;
  readonly passando = false;
  readonly onde = null;

  vir(): void {}
  atender(carro: CarroDaRua | null): void {
    if (carro) this.aoDarChave();
  }
  chamar(): void {}
  entregar(): void {
    this.apressar();
  }
  apressar(): void {
    this.aoPagar();
    this.aoPartir();
  }
  despedir(): void {}
  zerar(): void {}
}
