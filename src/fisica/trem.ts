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
  /** Inércia vista pelas rodas motrizes: a do motor com a embreagem colada, a rigidez do óleo no conversor. */
  inercia: number;
}

export const RESISTENCIA_ROLAGEM = 0.013;
/** @deprecated Valores de um carro só. Use `carro.trem.lenta` e `carro.trem.corte`. */
export const ROTACAO = { lenta: 850, corte: 6500 } as const;

const RAD = Math.PI / 30;
const G = 9.81;
/** O pé e a borboleta: o torque chega um instante depois do pedal. */
const ATRASO_PEDAL = 0.07;
/** Segundos com a embreagem no fundo numa troca do manual. */
const TROCA_MANUAL = 0.26;
/** Parte do torque que fica enquanto o automático passa de uma marcha à outra. */
const TORQUE_NA_TROCA = 0.55;
/** Parte do torque que um turbo já tem antes de a turbina encher. */
const SEM_SOPRO = 0.45;
/** Segundos para passar de uma marcha à outra sem soltar a força; no CVT, para acompanhar o pé. */
const TROCA_SOZINHA = { automatico: 0.32, duplaEmbreagem: 0.16, cvt: 0.35 } as const;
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
 * Motor, embreagem ou conversor, e câmbio. O motor tem giro próprio; a embreagem o liga às rodas
 * escorregando (na saída e nas trocas) ou colada. Quem cuida da embreagem é o jogo: solta segurando
 * o giro, pisa ao parar e nunca deixa o motor morrer.
 */
export class TremDeForca {
  readonly lenta: number;
  readonly corte: number;
  /** Marcha engatada agora: 1, 2..., 0 no neutro e -1 na ré. No D é a que o câmbio escolheu. */
  engatada = 0;
  /** Caixa reduzida, nos carros que têm. */
  reduzida = false;
  private readonly torqueMaximo: number;
  private readonly giroDoTorque: number;
  private readonly giroDaPotencia: number;
  private giro: number;
  private pedal = 0;
  /** Motor e rodas girando juntos. */
  private colada = false;
  /** Torque que a embreagem aguenta agora, em Nm. */
  private aperto = 0;
  private troca = 0;
  private naMarcha = 0;
  /** Relação de agora; nos câmbios que trocam sozinhos ela desliza de uma marcha para a outra. */
  private relacao = 0;
  private deslize = 0;
  private corteTracao = 1;
  private sopro = 0;
  private forca = 0;
  /** Watts que o motor tira da gasolina agora, com o atrito dele junto. Zero no freio-motor: a central corta. */
  queima = 0;
  /** Parou por falta de gasolina e ainda não deu a partida de novo. */
  apagado = false;
  private aceleracao = 0;
  private velocidadeAntes = 0;

  constructor(private readonly ficha: FichaCarro) {
    const { curva, lenta, corte } = ficha.motor;
    this.lenta = lenta;
    this.corte = corte;
    this.giro = lenta * RAD;
    [this.giroDoTorque, this.torqueMaximo] = curva.reduce((a, b) => (b[1] > a[1] ? b : a));
    this.giroDaPotencia = curva.reduce((a, b) => (b[0] * b[1] > a[0] * a[1] ? b : a))[0];
  }

  get rpm(): number {
    return this.giro / RAD;
  }

  /** A embreagem ou o conversor está escorregando agora. */
  get patinando(): boolean {
    return !this.colada && this.aperto > 1 && this.engatada !== 0;
  }

  /** O controle de tração está tirando motor. */
  get cortando(): boolean {
    return this.corteTracao < 0.9;
  }

  passo(e: EntradaTrem): SaidaTrem {
    const { ficha, giro } = this;
    const { dt } = e;
    this.pedal += (e.acelerador - this.pedal) * (1 - Math.exp(-dt / ATRASO_PEDAL));
    this.aceleracao += ((e.velocidade - this.velocidadeAntes) / dt - this.aceleracao) * (1 - Math.exp(-dt / 0.3));
    this.velocidadeAntes = e.velocidade;
    this.escolherMarcha(e);

    const pe = this.pedal < 0.02 ? 0 : this.pedal ** 1.35;
    const relacao = this.relacaoAgora(pe, e);
    const lenta = this.lenta * RAD * Math.max(1, e.ajustes.marchaLenta / 6);
    if (relacao === 0) {
      this.colada = false;
      this.aperto = 0;
      this.girarMotor(this.torqueMotor(pe, e.ajustes.acelerador, this.lenta * RAD), dt);
      return this.sair(0, 0);
    }
    const eixo = e.omega * relacao;
    if (this.troca > 0) return this.trocando(eixo, lenta, dt);

    this.controlarTracao(e, Math.sign(relacao));
    this.sopro += (pe - this.sopro) * (1 - Math.exp(-dt / (ficha.motor.turbo ?? 0.01)));
    const sopro = pe > this.sopro ? SEM_SOPRO + ((1 - SEM_SOPRO) * this.sopro) / pe : 1;
    const naTroca = this.deslize > 0 && ficha.transmissao.tipo === 'automatico' ? TORQUE_NA_TROCA : 1;
    const motor = this.torqueMotor(pe * this.corteTracao * sopro * naTroca, e.ajustes.acelerador, lenta);
    const { conversor } = ficha.transmissao;
    const pisou = (e.freio > 0.08 && pe < 0.1 && eixo < 1.35 * lenta) || (e.freio > 0.5 && !conversor);
    const minimo = conversor ? 1.3 * lenta : 0.85 * lenta;
    if (this.colada) {
      if (!pisou && eixo > minimo && eixo < 1.15 * this.corte * RAD) {
        this.giro = eixo;
        return this.sair(motor * (motor > 0 ? ficha.transmissao.rendimento : 1) * relacao, ficha.motor.inercia * relacao * relacao);
      }
      this.colada = false;
      this.aperto = conversor ? 0 : Math.abs(motor);
    }
    const semPe = pisou ? 0 : this.torqueSemPe(eixo, Math.abs(relacao), e.ajustes);
    const passa = conversor ? this.noConversor(conversor, motor, eixo, pe, semPe, minimo, dt) : this.naEmbreagem(motor, eixo, pe, semPe, pisou, dt);
    const encontrou = (giro - eixo) * (this.giro - eixo) <= 0;
    if (encontrou && (conversor ? this.aperto > 0 : !pisou && eixo > 0.9 * lenta)) {
      this.colada = true;
      this.giro = eixo;
    }
    // o óleo é duro perto do giro igual: sem essa parte implícita a roda oscilaria a cada passo
    const oleo = conversor ? this.durezaDoOleo(conversor, eixo) * dt * relacao * relacao : 0;
    return this.sair(passa * (passa > 0 ? ficha.transmissao.rendimento : 1) * relacao, oleo);
  }

  /** Torque que o motor faz agora: pedal, freio-motor, corte e a central segurando a lenta. */
  private torqueMotor(pe: number, forca: number, lenta: number): number {
    const m = this.ficha.motor;
    const { rpm } = this;
    const queima = pe * limitar((this.corte + 60 - rpm) / 120, 0, 1);
    const cheio = torqueCheio(m, rpm);
    const arrasto = torqueArrasto(m, rpm);
    const pedido = queima * cheio * forca - (1 - queima) * arrasto;
    const torque = Math.max(pedido, limitar(3 * (lenta - this.giro), -arrasto, 0.5 * cheio));
    this.queima = (torque + arrasto) * this.giro;
    return torque;
  }

  /** A central tira motor quando a roda gira bem mais que o chão. */
  private controlarTracao({ omega, velocidade, dt }: EntradaTrem, sentido: number): void {
    if (!this.ficha.transmissao.controleTracao) return;
    const sobra = sentido * (omega * this.ficha.raioRoda - velocidade) - 0.35 - 0.05 * Math.abs(velocidade);
    const alvo = limitar(1 - sobra / 0.8, 0.05, 1);
    this.corteTracao += (alvo - this.corteTracao) * (1 - Math.exp(-dt / (alvo < this.corteTracao ? 0.04 : 0.25)));
  }

  /** Sem pé no acelerador: empurra de leve e vai aliviando até a velocidade de lenta. Em Nm na entrada do câmbio. */
  private torqueSemPe(eixo: number, relacao: number, a: AjustesTrem): number {
    const { ficha } = this;
    const giroLenta = (this.lenta * RAD * a.marchaLenta) / 6;
    if (giroLenta <= 0 || eixo > 1.02 * giroLenta) return 0;
    const falta = limitar((1.02 * giroLenta - eixo) / (0.4 * giroLenta), 0, 1);
    const rolagem = eixo < giroLenta ? 1.4 * RESISTENCIA_ROLAGEM : 0;
    const forca = (rolagem + (FORCA_LENTA - rolagem) * falta) * ficha.massa * G;
    return Math.min((forca * ficha.raioRoda) / (relacao * ficha.transmissao.rendimento), 0.45 * torqueCheio(ficha.motor, this.lenta));
  }

  /** Giro em que o pé segura o motor na saída, rad/s. Marcha alta demais sai com o motor amarrado. */
  private giroDeSaida(pe: number): number {
    const { marchas } = this.ficha.transmissao;
    const amarrado = this.engatada > 1 ? Math.min(1, (1.3 * marchas[this.engatada - 1]!) / marchas[0]!) : 1;
    const alvo = Math.max(0.62 * this.giroDoTorque, 1.7 * this.lenta);
    return (this.lenta + (alvo - this.lenta) * amarrado * Math.min(1, pe) ** 0.6) * RAD;
  }

  /** Embreagem escorregando, comandada pelo pé esquerdo do jogo. Gira o motor e devolve o torque que passa. */
  private naEmbreagem(motor: number, eixo: number, pe: number, semPe: number, pisou: boolean, dt: number): number {
    const { ficha, giro } = this;
    const lenta = this.lenta * RAD;
    const saida = this.giroDeSaida(pe);
    let alvo = semPe;
    if (pisou) alvo = 0;
    // já andando (depois de uma troca, ou na descida): só iguala os giros, sem tranco
    else if (eixo > Math.max(lenta, saida)) alvo = Math.abs(motor) + 0.3 * this.torqueMaximo;
    else if (pe > 0) {
      // com pé: vai mordendo conforme o giro sobe, e no giro de saída entrega tudo o que o motor faz
      const segura = motor * limitar((giro - lenta) / (saida - lenta + 1), 0, 1) + (ficha.motor.inercia * Math.max(0, giro - saida)) / 0.12;
      const pneu = (ADERENCIA_SAIDA * pesoMotriz(ficha) * ficha.massa * G * ficha.raioRoda) / (Math.abs(this.relacao) * ficha.transmissao.rendimento);
      alvo = limitar(segura, semPe, Math.max(pneu, semPe));
    }
    // na saída o pé direito também segura: o giro não dispara enquanto a embreagem escorrega
    if (!pisou && eixo < saida) motor = Math.min(motor, this.aperto + (ficha.motor.inercia * (saida + 15 - giro)) / 0.1);
    const maximo = 1.6 * this.torqueMaximo;
    this.aperto = rumoA(this.aperto, Math.min(alvo, maximo), (maximo / (alvo > this.aperto ? 0.4 : 0.08)) * dt);
    // perto de morrer a embreagem alivia
    const passa = this.aperto * limitar((giro / lenta - 0.6) / 0.25, 0, 1) * Math.sign(giro - eixo);
    this.girarMotor(motor - passa, dt);
    return passa;
  }

  /**
   * Conversor: o óleo puxa conforme o quadrado do giro e multiplica o torque enquanto há diferença;
   * andando, ele trava. Gira o motor e devolve o torque que chega ao câmbio.
   */
  private noConversor(
    c: { estol: number; multiplica: number }, motor: number, eixo: number, pe: number, semPe: number, minimo: number, dt: number,
  ): number {
    const { giro } = this;
    const capacidade = this.capacidade(c);
    const razao = Math.max(0, eixo / giro);
    let bomba: number;
    let vezesTorque = 1;
    if (razao > 1) bomba = -0.6 * capacidade * eixo * eixo * Math.min(1, 4 * (razao - 1));
    else {
      bomba = capacidade * giro * giro * Math.min(1, 4 * (1 - razao));
      vezesTorque += (c.multiplica - 1) * Math.max(0, 1 - razao / 0.85);
      // com o pé leve a caixa alivia, senão o carro sairia empurrando sozinho
      const teto = semPe + 12 * pe * this.torqueMaximo;
      bomba *= Math.min(1, teto / Math.max(1e-6, bomba * vezesTorque));
    }
    // trava andando, da segunda em diante; no CVT, na marcha única
    const trava = (this.engatada > 1 || this.ficha.transmissao.tipo === 'cvt') && eixo > 1.15 * minimo && razao > 0.8 && this.deslize === 0;
    this.aperto = trava ? Math.min(this.aperto + (this.torqueMaximo / 0.3) * dt, 1.5 * this.torqueMaximo) : 0;
    const lamina = this.aperto * Math.sign(giro - eixo);
    this.girarMotor(motor - bomba - lamina, dt, this.durezaDoOleo(c, eixo) * dt);
    return bomba * vezesTorque + lamina;
  }

  private capacidade(c: { estol: number }): number {
    return torqueCheio(this.ficha.motor, c.estol) / (c.estol * RAD) ** 2;
  }

  /** Quanto o torque do conversor muda por rad/s de diferença, no pior caso. */
  private durezaDoOleo(c: { estol: number }, eixo: number): number {
    return 4 * this.capacidade(c) * Math.max(this.giro, eixo);
  }

  /** Embreagem no fundo, com o giro indo ao encontro da marcha nova. */
  private trocando(eixo: number, lenta: number, dt: number): SaidaTrem {
    this.troca -= dt;
    this.aperto = this.queima = 0;
    const m = this.ficha.motor;
    const alvo = limitar(eixo, lenta, this.corte * RAD);
    this.girarMotor(limitar((m.inercia * (alvo - this.giro)) / 0.06, -torqueArrasto(m, this.rpm) - 25, torqueCheio(m, this.rpm)), dt);
    return this.sair(0, 0);
  }

  private girarMotor(torque: number, dt: number, extra = 0): void {
    this.giro = Math.max(0.3 * this.lenta * RAD, this.giro + (torque / (this.ficha.motor.inercia + extra)) * dt);
  }

  private sair(torque: number, inercia: number): SaidaTrem {
    this.forca = torque / this.ficha.raioRoda;
    return { torque, inercia };
  }

  private escolherMarcha(e: EntradaTrem): void {
    this.naMarcha += e.dt;
    const { tipo, marchas } = this.ficha.transmissao;
    let nova = 0;
    if (e.marcha === 'R') nova = -1;
    else if (e.marcha === 'D') nova = tipo === 'cvt' ? 1 : this.marchaDoD(e);
    else if (e.marcha !== 'N' && e.marcha !== 'P') nova = tipo === 'cvt' ? 1 : Math.min(Number(e.marcha), marchas.length);
    if (nova === this.engatada) return;
    const andando = this.engatada > 0 && nova > 0;
    if (tipo === 'manual' || !andando) {
      // engatar parado é rápido; trocar andando leva o tempo do pé e da mão
      this.troca = andando ? TROCA_MANUAL : 0.08;
      this.relacao = 0;
      this.colada = false;
    } else this.deslize = TROCA_SOZINHA[tipo];
    this.engatada = nova;
    this.naMarcha = 0;
  }

  private relacaoAgora(pe: number, { velocidade, dt }: EntradaTrem): number {
    const { ficha } = this;
    let alvo = relacaoTotal(ficha, this.engatada, this.reduzida);
    if (ficha.transmissao.tipo === 'cvt' && this.engatada > 0) {
      const baixo = 1.45 * this.lenta;
      const giro = (baixo + (this.giroDaPotencia - baixo) * pe ** 0.8) * RAD;
      alvo = limitar((giro * ficha.raioRoda) / Math.max(0.1, velocidade), relacaoTotal(ficha, ficha.transmissao.marchas.length), alvo);
      this.relacao = this.relacao === 0 ? alvo : this.relacao + (alvo - this.relacao) * (1 - Math.exp(-dt / TROCA_SOZINHA.cvt));
    } else if (this.deslize > dt && this.relacao !== 0) {
      this.relacao += ((alvo - this.relacao) * dt) / this.deslize;
      this.deslize -= dt;
    } else {
      this.relacao = alvo;
      this.deslize = 0;
    }
    return this.relacao;
  }

  /** A marcha que o D quer agora: cedo com pé leve, tarde com pé no fundo, e sem subir marcha que não vence a ladeira. */
  private marchaDoD({ velocidade }: EntradaTrem): number {
    const { ficha, corte, lenta, engatada: g } = this;
    const ultima = ficha.transmissao.marchas.length;
    const giroEm = (marcha: number) => ((velocidade / ficha.raioRoda) * relacaoTotal(ficha, marcha, this.reduzida)) / RAD;
    const pe = this.pedal ** 1.35;
    const faixa = corte - lenta;
    const cedo = lenta + 0.22 * faixa;
    const tarde = Math.min(corte - 0.05 * faixa, 1.07 * this.giroDaPotencia);
    const subir = cedo + (tarde - cedo) * pe ** 1.2;
    const descer = lenta + (0.03 + 0.3 * pe * pe) * faixa;
    const aindaCabe = (marcha: number) => giroEm(marcha) < Math.min(corte - 0.09 * faixa, 0.95 * subir);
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
      const passouDoGiro = giroEm(g) > corte - 0.035 * faixa;
      if (passouDoGiro || (pe > 0 && forcaEm(g + 1) > resistencia)) return g + 1;
    }
    let menor = g;
    while (menor > 1 && giroEm(menor) < descer && aindaCabe(menor - 1)) menor--;
    const semForca = pe > 0.2 && this.aceleracao < -0.1 && forcaEm(g) < resistencia;
    if (menor === g && g > 1 && semForca && aindaCabe(g - 1)) menor--;
    return menor;
  }

  /** Sem gasolina: o giro cai a zero e nada chega às rodas. */
  apagar(dt: number): void {
    this.apagado = true;
    this.giro *= Math.exp(-dt / 0.25);
    this.colada = false;
    this.aperto = this.queima = 0;
  }

  zerar(): void {
    this.apagado = false;
    this.giro = this.lenta * RAD;
    this.engatada = 0;
    this.colada = false;
    this.corteTracao = 1;
    this.sopro = this.pedal = this.aperto = this.troca = this.naMarcha = this.relacao = this.deslize = 0;
    this.forca = this.aceleracao = this.velocidadeAntes = 0;
  }
}
