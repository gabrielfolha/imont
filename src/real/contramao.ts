import type { ConsultaCidade } from './consulta';
import { eixoPintado } from './pintura';

/** Devagar assim, em m/s, ainda é manobra. */
const ANDANDO = 1.5;

/** Se quem anda com este rumo vem contra o sentido da rua ali. Rumos em radianos, velocidade em m/s, positiva para a frente. */
export const naContramao = (rumo: number, sentido: number, velocidade: number): boolean => velocidade > ANDANDO && Math.cos(rumo - sentido) < -0.6;

/** De quanto em quanto tempo se olha a rua, em segundos. */
const OLHA = 0.15;
/** Quanto o carro passa da linha amarela, em metros, até estar mesmo do outro lado dela. */
const PASSOU = 0.6;
/** Segundos do lado errado até avisar: na mão única logo; na mão dupla, o tempo de passar por um carro parado. */
const TOLERA = { unica: 0.8, dupla: 2 };

/**
 * Diz se quem dirige está na contramão, para a luzinha do painel. Só vale onde a rua diz a mão dela: na mão única e onde
 * há linha amarela. Na rua de bairro sem pintura todo mundo usa o meio.
 */
export class Contramao {
  private espera = 0;
  private ha = 0;
  private acesa = false;

  olhar(cidade: Pick<ConsultaCidade, 'ruaPerto'>, x: number, z: number, rumo: number, velocidade: number, dt: number): boolean {
    this.espera -= dt;
    if (this.espera > 0) return this.acesa;
    const passou = OLHA - this.espera;
    this.espera = OLHA;
    const r = cidade.ruaPerto(x, z);
    const [de, ate] = r ? [r.via.estacoes[0]!.s, r.via.estacoes.at(-1)!.s] : [0, 0];
    // dentro do cruzamento não há mão: quem vira ali corta por onde for
    const naRua = r !== null && r.onde === 'pista' && r.via.tipo !== 'servico' && (!r.via.pontas[0].cruzamento || r.s > de + 1) && (!r.via.pontas[1].cruzamento || r.s < ate - 1);
    const eixo = naRua && !r.via.maoUnica ? eixoPintado(r.via) : null;
    let errado = false;
    if (naRua && r.via.maoUnica) errado = naContramao(rumo, r.rumo, velocidade);
    else if (naRua && eixo !== null) {
      // quanto está à esquerda da linha, para quem segue as estações
      const u = r.distancia * r.lado - eixo;
      errado = Math.abs(u) > PASSOU && naContramao(rumo, u < 0 ? r.rumo : r.rumo + Math.PI, velocidade);
    }
    this.ha = errado ? this.ha + Math.min(passou, 0.5) : 0;
    this.acesa = errado && this.ha > (r!.via.maoUnica ? TOLERA.unica : TOLERA.dupla);
    return this.acesa;
  }
}
