import type { FichaCarro, Motor } from '../carros/tipos';
import { limitar, rumoA } from './matematica';

export type MarchaManual = '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9';
export type Marcha = 'P' | 'R' | 'N' | 'D' | MarchaManual;

export interface AjustesTrem {
  /** Multiplica a força do motor. */
  acelerador: number;
  /** Multiplica a força do freio. */
  freio: number;
  /** Quanto o carro anda sozinho sem pé, em km/h; 6 é a lenta natural do carro. */
  marchaLenta: number;
}

export interface EntradaTrem {
  marcha: Marcha;
  /** Pedais de 0 a 1. O freio só serve para saber quando pisar na embreagem. */
  acelerador: number;
  freio: number;
  /** Giro médio das rodas motrizes, rad/s, positivo andando para a frente. */
  omega: number;
  /** Velocidade do carro para a frente, m/s: o D troca por ela, e não pela roda que patina. */
  velocidade: number;
  ajustes: AjustesTrem;
  dt: number;
}

export interface SaidaTrem {
  /** Torque somado nas rodas motrizes, em Nm. */
  torque: number;
  /** Inércia do motor vista pelas rodas motrizes: só existe com a embreagem colada. */
  inercia: number;
}

export const RESISTENCIA_ROLAGEM = 0.013;
/** @deprecated Valores de um carro só. Use `carro.trem.lenta` e `carro.trem.corte`. */
export const ROTACAO = { lenta: 850, corte: 6500 } as const;

const RAD = Math.PI / 30;
const G = 9.81;
/** O pé e a borboleta: o torque chega um instante depois do pedal. */
const ATRASO_PEDAL = 0.07;
/** Segundos com a embreagem no fundo numa troca. */
const TEMPO_TROCA = 0.26;
/** Empurrão do carro sem pé no acelerador, em fração do peso. */
const FORCA_LENTA = 0.07;
/** O pé esquerdo experiente: solta a embreagem até perto do que o pneu aguenta, sem passar. */
const ADERENCIA_SAIDA = 0.85;

function interpolar(curva: Motor['curva'], x: number): number {
  const i = curva.findIndex(([r]) => r >= x);
  if (i === 0) return curva[0]![1];
  if (i < 0) return curva[curva.length - 1]![1];
  const [a, b] = [curva[i - 1]!, curva[i]!];
  return a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]);
}

/** Torque do motor com o pedal no fundo, em Nm. */
export const torqueCheio = (m: Motor, rpm: number): number => interpolar(m.curva, rpm);

/** Quanto o motor segura sem pedal, em Nm. */
export function torqueArrasto(m: Motor, rpm: number): number {
  const [lenta, corte] = m.freioMotor;
  return lenta + (corte - lenta) * limitar((rpm - m.lenta) / (m.corte - m.lenta), -0.5, 1.3);
}

/** Rotações do motor por volta da roda. Zero no neutro, negativa na ré. */
export function relacaoTotal(f: FichaCarro, marcha: number, reduzida = false): number {
  const t = f.transmissao;
  const caixa = marcha < 0 ? -t.re : (t.marchas[marcha - 1] ?? 0);
  return caixa * t.diferencial * (reduzida ? (t.reduzida ?? 1) : 1);
}

/** Peso que o eixo motriz tem para arrancar, em fração do carro, já com um pouco indo para trás. */
function pesoMotriz(f: FichaCarro): number {
  if (f.tracao === 'dianteira') return f.pesoDianteiro - 0.07;
  return f.tracao === 'traseira' ? 1 - f.pesoDianteiro + 0.07 : 1;
}

/**
 * Motor, embreagem e câmbio. O motor tem giro próprio; a embreagem o liga às rodas escorregando
 * (na saída e nas trocas) ou colada. Quem cuida da embreagem é o jogo: solta segurando o giro,
 * pisa ao parar e nunca deixa o motor morrer.
 */
export class TremDeForca {
  readonly lenta: number;
  readonly corte: number;
  /** Marcha engatada agora: 1, 2..., 0 no neutro e -1 na ré. No D é a que o câmbio escolheu. */
  engatada = 0;
  /** Caixa reduzida, nos carros que têm. */
  reduzida = false;
  private giro: number;
  private pedal = 0;
  private colada = false;
  /** Torque que a embreagem aguenta agora, em Nm. */
  private aperto = 0;
  private troca = 0;
  private naMarcha = 0;
  private forca = 0;
  private aceleracao = 0;
  private velocidadeAntes = 0;

  constructor(private readonly ficha: FichaCarro) {
    this.lenta = ficha.motor.lenta;
    this.corte = ficha.motor.corte;
    this.giro = this.lenta * RAD;
  }

  get rpm(): number {
    return this.giro / RAD;
  }

  /** A embreagem está patinando agora. */
  get patinando(): boolean {
    return !this.colada && this.aperto > 1 && this.engatada !== 0;
  }

  passo(e: EntradaTrem): SaidaTrem {
    const { ficha, giro } = this;
    const { dt } = e;
    this.pedal += (e.acelerador - this.pedal) * (1 - Math.exp(-dt / ATRASO_PEDAL));
    this.aceleracao += ((e.velocidade - this.velocidadeAntes) / dt - this.aceleracao) * (1 - Math.exp(-dt / 0.3));
    this.velocidadeAntes = e.velocidade;
    this.escolherMarcha(e);

    const pe = this.pedal < 0.02 ? 0 : this.pedal ** 1.35;
    const lenta = this.lenta * RAD * Math.max(1, e.ajustes.marchaLenta / 6);
    const relacao = relacaoTotal(ficha, this.engatada, this.reduzida);
    if (relacao === 0) {
      this.colada = false;
      this.aperto = 0;
      this.girarMotor(this.torqueMotor(pe, e.ajustes.acelerador, this.lenta * RAD), dt);
      return this.sair(0, 0);
    }
    const eixo = e.omega * relacao;
    if (this.troca > 0) return this.trocando(eixo, lenta, dt);

    let motor = this.torqueMotor(pe, e.ajustes.acelerador, lenta);
    const pisou = (e.freio > 0.08 && pe < 0.1 && eixo < 1.35 * lenta) || e.freio > 0.5;
    if (this.colada) {
      if (!pisou && eixo > 0.85 * lenta && eixo < 1.15 * this.corte * RAD) {
        this.giro = eixo;
        return this.sair(motor * (motor > 0 ? ficha.transmissao.rendimento : 1) * relacao, ficha.motor.inercia * relacao * relacao);
      }
      this.colada = false;
      this.aperto = Math.abs(motor);
    }
    const saida = this.giroDeSaida(pe);
    const alvo = pisou ? 0 : this.apertoPedido(motor, pe, eixo, Math.max(lenta, saida), Math.abs(relacao), e.ajustes);
    // na saída o pé direito também segura: o giro não dispara enquanto a embreagem escorrega
    if (!pisou && eixo < saida) motor = Math.min(motor, this.aperto + (ficha.motor.inercia * (saida + 15 - giro)) / 0.1);
    const maximo = 1.6 * torqueCheio(ficha.motor, 4000);
    this.aperto = rumoA(this.aperto, Math.min(alvo, maximo), (maximo / (alvo > this.aperto ? 0.4 : 0.08)) * dt);
    // perto de morrer a embreagem alivia
    const passa = this.aperto * limitar((giro - 0.6 * lenta) / (0.25 * lenta), 0, 1) * Math.sign(giro - eixo);
    this.girarMotor(motor - passa, dt);
    if ((giro - eixo) * (this.giro - eixo) <= 0 && !pisou && eixo > 0.9 * lenta) {
      this.colada = true;
      this.giro = eixo;
    }
    return this.sair(passa * (passa > 0 ? ficha.transmissao.rendimento : 1) * relacao, 0);
  }

  /** Torque que o motor faz agora: pedal, freio-motor, corte e a central segurando a lenta. */
  private torqueMotor(pe: number, forca: number, lenta: number): number {
    const m = this.ficha.motor;
    const { rpm } = this;
    const queima = pe * limitar((this.corte + 60 - rpm) / 120, 0, 1);
    const cheio = torqueCheio(m, rpm);
    const arrasto = torqueArrasto(m, rpm);
    const pedido = queima * cheio * forca - (1 - queima) * arrasto;
    return Math.max(pedido, limitar(3 * (lenta - this.giro), -arrasto, 0.5 * cheio));
  }

  /** Giro em que o pé segura o motor na saída, rad/s. Marcha alta demais sai com o motor amarrado. */
  private giroDeSaida(pe: number): number {
    const { marchas } = this.ficha.transmissao;
    const amarrado = this.engatada > 1 ? Math.min(1, (1.3 * marchas[this.engatada - 1]!) / marchas[0]!) : 1;
    const giroDoTorque = this.ficha.motor.curva.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    return (this.lenta + (0.62 * giroDoTorque - this.lenta) * amarrado * Math.min(1, pe) ** 0.6) * RAD;
  }

  /** Quanto apertar a embreagem enquanto ela escorrega, em Nm. */
  private apertoPedido(motor: number, pe: number, eixo: number, saida: number, relacao: number, a: AjustesTrem): number {
    const { ficha, giro } = this;
    const naEmbreagem = ficha.raioRoda / (relacao * ficha.transmissao.rendimento);
    const peso = ficha.massa * G;
    // já andando (depois de uma troca, ou na descida): só iguala os giros, sem tranco
    if (eixo > saida) return Math.abs(motor) + 45;
    // sem pé: empurra de leve e vai aliviando até a velocidade de lenta
    const giroLenta = (this.lenta * RAD * a.marchaLenta) / 6;
    const falta = giroLenta > 0 ? limitar((1.02 * giroLenta - eixo) / (0.4 * giroLenta), 0, 1) : 0;
    const rolagem = giroLenta > 0 && eixo < giroLenta ? 1.4 * RESISTENCIA_ROLAGEM : 0;
    const sozinho = Math.min((rolagem + (FORCA_LENTA - rolagem) * falta) * peso * naEmbreagem, 0.45 * torqueCheio(ficha.motor, this.lenta));
    if (pe === 0) return sozinho;
    // com pé: vai mordendo conforme o giro sobe, e no giro de saída entrega tudo o que o motor faz
    const lenta = this.lenta * RAD;
    const segura = motor * limitar((giro - lenta) / (saida - lenta + 1), 0, 1) + (ficha.motor.inercia * Math.max(0, giro - saida)) / 0.12;
    return limitar(segura, sozinho, ADERENCIA_SAIDA * pesoMotriz(ficha) * peso * naEmbreagem);
  }

  /** Embreagem no fundo, com o giro indo ao encontro da marcha nova. */
  private trocando(eixo: number, lenta: number, dt: number): SaidaTrem {
    this.troca -= dt;
    this.aperto = 0;
    const m = this.ficha.motor;
    const alvo = limitar(eixo, lenta, this.corte * RAD);
    this.girarMotor(limitar((m.inercia * (alvo - this.giro)) / 0.06, -torqueArrasto(m, this.rpm) - 25, torqueCheio(m, this.rpm)), dt);
    return this.sair(0, 0);
  }

  private girarMotor(torque: number, dt: number): void {
    this.giro = Math.max(0.3 * this.lenta * RAD, this.giro + (torque / this.ficha.motor.inercia) * dt);
  }

  private sair(torque: number, inercia: number): SaidaTrem {
    this.forca = torque / this.ficha.raioRoda;
    return { torque, inercia };
  }

  private escolherMarcha(e: EntradaTrem): void {
    this.naMarcha += e.dt;
    const nova = e.marcha === 'R' ? -1 : e.marcha === 'D' ? this.marchaDoD(e) : e.marcha === 'N' || e.marcha === 'P' ? 0 : Number(e.marcha);
    if (nova === this.engatada) return;
    // engatar parado é rápido; trocar andando leva o tempo do pé e da mão
    this.troca = this.engatada > 0 && nova > 0 ? TEMPO_TROCA : 0.08;
    this.engatada = nova;
    this.naMarcha = 0;
    this.colada = false;
  }

  /** A marcha que o D quer agora: cedo com pé leve, tarde com pé no fundo, e sem subir marcha que não vence a ladeira. */
  private marchaDoD({ velocidade }: EntradaTrem): number {
    const { ficha, corte, engatada: g } = this;
    const ultima = ficha.transmissao.marchas.length;
    const giroEm = (marcha: number) => ((velocidade / ficha.raioRoda) * relacaoTotal(ficha, marcha, this.reduzida)) / RAD;
    const pe = this.pedal ** 1.35;
    const subir = 2100 + (corte - 300 - 2100) * pe ** 1.2;
    const descer = 1000 + (0.42 * corte - 1000) * pe * pe;
    if (g < 1) {
      let m = 1;
      while (m < ultima && giroEm(m + 1) > 1.2 * descer) m++;
      return m;
    }
    if (this.troca > 0 || this.naMarcha < 0.6) return g;
    const forcaEm = (marcha: number) => {
      const rpm = giroEm(marcha);
      const torque = pe * torqueCheio(ficha.motor, rpm) - (1 - pe) * torqueArrasto(ficha.motor, rpm);
      return (torque * relacaoTotal(ficha, marcha, this.reduzida) * ficha.transmissao.rendimento) / ficha.raioRoda;
    };
    const resistencia = this.forca - ficha.massa * this.aceleracao;
    if (g < ultima && giroEm(g) > subir && giroEm(g + 1) > 1.08 * descer) {
      const passouDoGiro = giroEm(g) > corte - 200;
      if (passouDoGiro || (pe > 0 && forcaEm(g + 1) > resistencia)) return g + 1;
    }
    if (g > 1 && giroEm(g - 1) < Math.min(corte - 500, 0.95 * subir)) {
      const semForca = pe > 0.2 && this.aceleracao < -0.1 && forcaEm(g) < resistencia;
      if (giroEm(g) < descer || semForca) return g - 1;
    }
    return g;
  }

  zerar(): void {
    this.giro = this.lenta * RAD;
    this.engatada = 0;
    this.colada = false;
    this.pedal = this.aperto = this.troca = this.naMarcha = this.forca = this.aceleracao = this.velocidadeAntes = 0;
  }
}
