import type { Jantar } from './escala';
import type { CarroDoTurno } from './frota';

/** Ninguém janta em menos que isto, em segundos. */
export const JANTAR_MINIMO = 240;
/** Quem largou o carro só pede de volta depois de outros tantos terem chegado, se ainda há quem chegue. */
export const OUTROS_ANTES = 2;
/** Pediu a conta: daqui a tantos segundos aparece na porta. */
export const CONTA = 40;
/** Quem já estava à mesa quando o turno começou chegou há uns tantos segundos. */
const JA_ESTAVA = 1500;

/**
 * Por onde passa um cliente: ainda não veio, vem vindo ao volante, larga o carro e janta, pede a conta, espera na porta,
 * acerta com o manobrista e vai embora.
 */
export type Fase = 'porVir' | 'chegando' | 'jantando' | 'conta' | 'naPorta' | 'acertando' | 'foi';

/** Um cliente nesta noite, do carro que chega ao carro que vai embora. */
export class Visita {
  fase: Fase;
  /** Segundos nesta fase. */
  ha = 0;
  /** O manobrista já tirou o carro da faixa e deixou no estacionamento. */
  guardado: boolean;
  /** Segundos parado na guia, de pisca-alerta, porque a faixa estava cheia. */
  naRua = 0;
  /** O dono mesmo estacionou, na vaga que o manobrista apontou. */
  sozinho = false;
  /** Ele pediu um cuidado com o carro, e não foi atendido. */
  descuido = false;

  constructor(readonly jantar: Jantar, readonly carro: CarroDoTurno) {
    this.guardado = jantar.chega === null;
    this.fase = this.guardado ? 'jantando' : 'porVir';
  }

  get id(): string {
    return this.carro.id;
  }

  get dono(): string {
    return this.carro.dono;
  }

  /** A chave está com o restaurante, e não com ele. */
  get chaveNaCasa(): boolean {
    return this.fase === 'jantando' || this.fase === 'conta' || this.fase === 'naPorta';
  }

  /** Há quantos segundos está à mesa, para o quadro contar. */
  get aMesa(): number {
    return (this.jantar.chega === null ? JA_ESTAVA : 0) + (this.fase === 'jantando' ? this.ha : this.jantar.janta + this.ha);
  }

  mudar(f: Fase): void {
    this.fase = f;
    this.ha = 0;
  }
}
