import { type V3, limitar } from '../../fisica/matematica';
import { degrau, mistura } from '../corpo/tecelao';
import type { Medidas } from '../esqueleto';
import { Marcha, aFrente, noChao, passo } from './marcha';

export type Chao = (x: number, z: number) => number;

/** Um lugar no chão para o pé: o ponto debaixo do tornozelo com o pé chapado, para onde ele aponta e a ladeira ao longo dele. */
interface Pisada {
  x: number;
  y: number;
  z: number;
  rumo: number;
  /** Inclinação do piso ao longo do pé, em radianos: positiva quando ele desce para a frente. */
  rampa: number;
}

interface Pe extends Pisada {
  noAr: boolean;
  /** Andamento do passo, de 0 a 1. */
  u: number;
  /** De onde saiu, e a inclinação e a dobra dos dedos com que saiu. */
  de: Pisada & { inclina: number; ponta: number };
  /** Para onde vai, já conferido com o piso; `px` e `pz` são o ponto que se pediu. */
  casa: Pisada & { px: number; pz: number; vale: boolean };
  /** O que falta para o pé alcançar o caminho novo, quando o destino muda com ele no ar: some até ele pousar. */
  sobra: { x: number; y: number; z: number; rumo: number };
  /** Quanto da passada cheia este pé faz, de 0 (um passinho parado) a 1. */
  forca: number;
  /** Girando em cima da bola do pé, de 0 a 1. */
  pivo: number;
  /** Quanto o último passo dele subiu (até 1) ou desceu (até -1) um degrau ou a guia. */
  degrau: number;
}

/** Onde o tornozelo tem de estar e como o pé está virado. */
export interface AlvoPe {
  tornozelo: V3;
  rumo: number;
  /** Inclinação do pé: positiva com a ponta para baixo. */
  inclina: number;
  /** Dobra da ponta do pé, para os dedos ficarem no chão quando o calcanhar sobe. */
  ponta: number;
  /** Quanto do peso está neste pé, de 0 a 1. */
  apoio: number;
  noAr: boolean;
}

/** Jeito de andar de cada um. */
export interface Jeito {
  passada: number;
  /** Anda com o corpo de quem vai mais depressa (positivo) ou mais devagar, em m/s. */
  pressa: number;
  /** Distância entre os pés em relação ao quadril, parado. Andando eles quase se alinham. */
  base: number;
  /** Ponta do pé para fora, em radianos. */
  aberto: number;
}

/** O corpo neste quadro, do ponto de vista dos pés. */
interface Momento {
  dt: number;
  x: number;
  z: number;
  rumo: number;
  vx: number;
  vz: number;
  v: number;
  ciclo: number;
  /** Quanto à frente do corpo o pé pousa. */
  frente: number;
  /** Quanto da passada cheia: menos na saída, na parada e no trote manso. */
  forca: number;
  /** Quanto o pé rola: de lado e de ré ele vai quase chapado. */
  rola: number;
  /** Quanto está descendo degraus, de 0 a 1. */
  desce: number;
}

/** Do tornozelo ao fim do calcanhar e à bola do pé, em metros de quem tem 1,70 m. */
const CALCANHAR = -0.07;
const BOLA = 0.118;
/** No fim do passo o pé sai pela ponta dos dedos, não pela bola. */
const DEDOS = 0.036;
/** Bico do sapato. */
const BICO = 0.185;
/** Diferença de altura debaixo do pé que já é degrau, e não ladeira. */
const DEGRAU = 0.085;
/** Folga do calcanhar até a quina de onde se desceu. */
const QUINA = 0.045;
/** Quanto a perna torce antes de o pé girar no chão, em radianos. */
const TORCE = 0.85;
/** Piso de escada, em metros: subindo ou descendo, cada passo vence um degrau. */
const PISO = 0.29;
/** Mais passos por segundo que isto, na escada, e ele passa a pular degraus. */
const DEPRESSA = 4.6;
/** Quem desce um degrau encosta primeiro a ponta do pé, com esta inclinação em radianos. */
const DE_PONTA = 0.45;
/** Quanto do avanço do pé ele perde ao descer, para pousar debaixo do corpo. */
const DEBAIXO = 0.4;
/** Com que pressa o peso vai para cima dos pés, por segundo. */
const PESO = 11;
/** Quantos segundos à frente vale o embalo de quem está acelerando. */
const EMBALA = 0.12;
/** O pé no ar nunca vai de um lugar ao outro mais depressa nem mais devagar que isto, em segundos: o ritmo pode mudar no meio do passo. */
const NO_AR = { ligeiro: 0.17, lento: 0.55 } as const;
/** Até onde a perna no ar fica para trás ou para o lado, do meio do corpo ao pé, andando e correndo: em quem vira de repente ela vem junto. */
const ALCANCA = [0.6, 0.7] as const;
/** Com que pressa some a sobra de quem mudou de destino no ar, por segundo. */
const ACERTA = 11;

export const menorAngulo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
/** Com que inclinação este pé encosta no degrau de baixo. */
const dePonta = (p: Pe): number => DE_PONTA * Math.max(0, -p.degrau);
const pisada = (): Pisada => ({ x: 0, y: 0, z: 0, rumo: 0, rampa: 0 });

/**
 * Passos plantados no mundo: o pé de apoio fica parado no chão até a hora de sair, e o outro voa para onde
 * o corpo vai estar. Andar, correr, frear, virar no lugar e ficar parado usam o mesmo sistema, sem escorregar.
 */
export class Passos {
  readonly pes: [Pe, Pe];
  readonly alvos: [AlvoPe, AlvoPe];
  /** Ciclo de dois passos, de 0 a 1. O pé esquerdo encosta o calcanhar em 0. */
  fase = 0;
  /** Parte do ciclo em que cada pé fica no chão. */
  noChao = 0.62;
  /** Metros de um passo agora, em medida de quem tem 1,70 m. */
  passada = 0;
  /** 0 parado, 1 andando ou correndo. */
  andar = 0;
  corrida = 0;
  /** As curvas gravadas, no ritmo de agora. */
  readonly marcha = new Marcha();
  /** Parado, em que perna está o peso: 1 na esquerda, -1 na direita. A outra descansa um pouco à frente. */
  peso = 0;
  /** Aceleração do corpo no mundo e giro dele, sem os trancos de um quadro só. */
  readonly acelera = { x: 0, z: 0, gira: 0 };
  /** Parado, quanto os pés ficaram longe de onde estariam debaixo do corpo, em metros do mundo: a bacia vai para cima deles. */
  readonly fora = { x: 0, z: 0 };
  private readonly foraVai = { x: 0, z: 0 };
  private antes: { vx: number; vz: number; rumo: number } | null = null;
  private emMarcha = false;
  /** Quantos degraus cada passo vence, e se há escada debaixo dele. */
  private degraus = 1;
  private naEscada = false;
  /** Quanto a escada ou a ladeira encurtam o passo: 1 no plano. */
  private encurta = 1;

  constructor(private readonly m: Medidas, private readonly jeito: Jeito, private readonly chao: Chao) {
    const pe = (): Pe => ({ ...pisada(), noAr: false, u: 0, de: { ...pisada(), inclina: 0, ponta: 0 }, casa: { ...pisada(), px: 0, pz: 0, vale: false }, sobra: { x: 0, y: 0, z: 0, rumo: 0 }, forca: 0, pivo: 0, degrau: 0 });
    const alvo = (): AlvoPe => ({ tornozelo: [0, 0, 0], rumo: 0, inclina: 0, ponta: 0, apoio: 0.5, noAr: false });
    this.pes = [pe(), pe()];
    this.alvos = [alvo(), alvo()];
  }

  /** Planta os dois pés debaixo do corpo. */
  plantar(x: number, z: number, rumo: number): void {
    this.pes.forEach((p, i) => {
      Object.assign(p, this.pousar(this.casa(i, x, z, rumo)), { noAr: false, u: 0, forca: 0, pivo: 0, degrau: 0 });
      p.casa.vale = false;
      this.mirar(i, p, 0, 0, 0);
    });
    this.emMarcha = false;
    this.andar = this.corrida = 0;
    this.antes = null;
    Object.assign(this.acelera, { x: 0, z: 0, gira: 0 });
    Object.assign(this.fora, { x: 0, z: 0 });
    Object.assign(this.foraVai, { x: 0, z: 0 });
  }

  private casa(i: number, x: number, z: number, rumo: number): { x: number; z: number; rumo: number } {
    const s = i === 0 ? 1 : -1;
    const { bacia, k } = this.m;
    const folga = (1 - this.andar) * degrau(0.35, 0.9, -s * this.peso);
    const l = s * (bacia * this.jeito.base * mistura(1, mistura(0.46, 0.3, this.corrida), this.andar) + 0.022 * k * folga);
    const f = 0.075 * k * folga;
    return { x: x + Math.cos(rumo) * l + Math.sin(rumo) * f, z: z - Math.sin(rumo) * l + Math.cos(rumo) * f, rumo: rumo + s * (this.jeito.aberto * mistura(1, 0.7, this.andar) + 0.14 * folga) };
  }

  /** O pé inteiro em cima do piso: na beira de um degrau ou da guia ele se ajeita para a frente ou para trás, e na ladeira se inclina. */
  private pousar({ x, z, rumo }: { x: number; z: number; rumo: number }): Pisada {
    const { k } = this.m;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const piso = (d: number) => this.chao(x + s * d * k, z + c * d * k);
    // descendo da guia, o calcanhar não raspa na quina que ficou para trás; na escada não sobra piso para isso
    const beira = (d: number, tras: number) => d + (piso(CALCANHAR + d - QUINA) - tras > DEGRAU && tras - piso(BICO + d + 0.15) < DEGRAU ? QUINA : 0);
    const [tras, ponta] = [piso(CALCANHAR), piso(BICO)];
    // o calcanhar não encosta no degrau de trás; o bico do sapato pode sobrar para fora do degrau que desce
    const cabe = (d: number, t: number, p: number) => piso(CALCANHAR + d - 0.015) - t < DEGRAU && (Math.abs(t - p) < DEGRAU || (t > p && Math.abs(piso(BOLA + DEDOS + d) - t) < 0.03));
    if (Math.abs(tras - ponta) < DEGRAU && (cabe(0, tras, ponta) || beira(0, tras))) {
      const d = beira(0, tras) * k;
      return { x: x + s * d, y: tras + ((ponta - tras) * -CALCANHAR) / (BICO - CALCANHAR), z: z + c * d, rumo, rampa: Math.atan2(tras - ponta, (BICO - CALCANHAR) * k) };
    }
    for (let n = 1; n < 14; n++) {
      const d = 0.025 * (n >> 1) * (n % 2 ? -1 : 1);
      const [t, p] = n > 1 ? [piso(CALCANHAR + d), piso(BICO + d)] : [tras, ponta];
      if (!cabe(d, t, p)) continue;
      const fora = t - p >= DEGRAU;
      const e = (fora ? d : beira(d, t)) * k;
      return { x: x + s * e, y: fora ? t : (t + p) / 2, z: z + c * e, rumo, rampa: 0 };
    }
    return { x, y: Math.max(tras, ponta), z, rumo, rampa: 0 };
  }

  /** Na escada, um pé de cada vez em cada degrau: nem os dois no mesmo, nem um longe demais do outro. */
  private noDegrau(outro: Pisada, { x, z, rumo }: { x: number; z: number; rumo: number }): Pisada {
    let [melhor, menos] = [null as Pisada | null, Infinity];
    for (const d of [0, -0.5, 0.5, -1, 1]) {
      if (menos < 0.3) break;
      const n = d * PISO;
      const p = this.pousar({ x: x + Math.sin(rumo) * n, z: z + Math.cos(rumo) * n, rumo });
      const vence = Math.abs(p.y - outro.y);
      // esticar a perna para a frente custa mais que encurtar o passo
      const adiante = (p.x - x) * Math.sin(rumo) + (p.z - z) * Math.cos(rumo);
      const custo = (Math.abs(adiante) * (adiante > 0 ? 1.6 : 1)) / PISO + (vence > 0.24 * this.degraus ? 3 : this.naEscada && !p.rampa && vence < 0.06 ? 0.75 : 0);
      if (custo < menos) [melhor, menos] = [p, custo];
    }
    return melhor!;
  }

  /** `ladeira` é quanto o corpo sobe ou desce por metro andado: na escada e na ladeira forte o passo encurta. */
  atualizar(dt: number, x: number, z: number, rumo: number, vx: number, vz: number, ladeira = 0): void {
    const v = Math.hypot(vx, vz);
    const { k } = this.m;
    if (this.pes.some((p) => Math.hypot(p.x - x, p.z - z) > 1.25 * k)) this.plantar(x, z, rumo);
    this.sentir(dt, rumo, vx, vz);
    // quem arranca para correr já empurra o chão como quem corre
    const embala = v > 0.05 ? Math.max(0, (this.acelera.x * vx + this.acelera.z * vz) / v) * EMBALA : 0;
    this.corrida += (degrau(2.05, 2.6, v + embala) - this.corrida) * (1 - Math.exp(-dt * 8));
    const c = this.corrida;
    this.marcha.acertar(v + this.jeito.pressa, c);
    const cheia = passo(v, c) * k * this.jeito.passada;
    this.degraus = Math.max(1, Math.round(v / (DEPRESSA * PISO)));
    this.naEscada = ladeira > 0.2;
    const passada = Math.min(mistura(cheia, Math.min(cheia, PISO * this.degraus), degrau(0.02, 0.45, ladeira)), v * 0.72);
    // descendo, o pé pousa quase debaixo do corpo
    const desce = Math.max(0, -this.pes[0].degrau - this.pes[1].degrau) / 2;
    this.passada = passada / k;
    this.encurta = passada / Math.max(1e-3, Math.min(cheia, v * 0.72));
    const ciclo = v > 0.02 ? (2 * passada) / v : 1;
    const apoio = (this.noChao = noChao(v, (2 * passada) / k, c));
    const quer = v > (this.emMarcha ? 0.07 : 0.14);
    if (quer && !this.emMarcha) this.partir(x, z, vx / v, vz / v, apoio);
    this.emMarcha = quer;
    this.andar += (degrau(0.05, 0.9, v) - this.andar) * (1 - Math.exp(-dt * 9));
    if (quer) this.fase = (this.fase + dt / ciclo) % 1;
    const deFrente = quer ? (vx * Math.sin(rumo) + vz * Math.cos(rumo)) / v : 1;
    const m: Momento = { dt, x, z, rumo, vx, vz, v, ciclo, forca: degrau(0.05, 1.1, v) * mistura(1, Math.min(1, 0.7 + 0.1 * v), c), frente: 2 * passada * apoio * aFrente(c) * (1 - DEBAIXO * desce), rola: mistura(0.25, 1, degrau(-0.1, 0.6, deFrente)), desce };
    if (quer) this.apressar(m, 2 * passada);
    this.pes.forEach((p, i) => (quer ? this.marchar(i, p, m) : this.acomodar(i, p, dt, x, z, rumo)));
    this.equilibrar(dt, x, z, rumo, 1 - this.andar);
  }

  private equilibrar(dt: number, x: number, z: number, rumo: number, parado: number): void {
    let [dx, dz] = [0, 0];
    this.pes.forEach((p, i) => {
      const c = this.casa(i, x, z, rumo);
      const q = p.noAr && p.casa.vale ? p.casa : p;
      dx += (q.x - c.x) / 2;
      dz += (q.z - c.z) / 2;
    });
    const quanto = parado * Math.min(1, (0.1 * this.m.k) / (Math.hypot(dx, dz) || 1));
    // o peso muda de lugar como peso: embala e para, sem dar um tranco quando o pé sai do chão
    const { fora, foraVai: vai } = this;
    const h = Math.min(dt, 0.05);
    vai.x = (vai.x + PESO * PESO * h * (dx * quanto - fora.x)) / (1 + PESO * h) ** 2;
    vai.z = (vai.z + PESO * PESO * h * (dz * quanto - fora.z)) / (1 + PESO * h) ** 2;
    fora.x += vai.x * h;
    fora.z += vai.z * h;
  }

  /** Na curva fechada e na arrancada o pé de apoio fica mais para trás do que devia nesta hora: o passo se apressa, e ninguém se estica. */
  private apressar(m: Momento, porCiclo: number): void {
    let atraso = 0;
    this.pes.forEach((p, i) => {
      const f = (this.fase + (i === 0 ? 0 : 0.5)) % 1;
      if (p.noAr || f > this.noChao) return;
      const adiante = ((p.x - m.x) * m.vx + (p.z - m.z) * m.vz) / m.v;
      const lado = Math.abs((p.x - m.x) * m.vz - (p.z - m.z) * m.vx) / m.v;
      atraso = Math.max(atraso, m.frente - porCiclo * f - adiante + Math.max(0, lado - 0.2 * this.m.k) * 0.5 - 0.02);
      // e o pé cruzado, ou deixado longe do quadril dele, sai logo
      const quadril = (i === 0 ? 1 : -1) * this.m.bacia;
      const longe = Math.hypot(p.x - m.x - Math.cos(m.rumo) * quadril, p.z - m.z + Math.sin(m.rumo) * quadril);
      atraso = Math.max(atraso, (longe - Math.max(0.3 * this.m.k, porCiclo * f - m.frente) - 0.05 * this.m.k) * 3);
      // o pé que já não aponta para onde o corpo vai não segura o peso por muito tempo
      if (f > 0.12) atraso = Math.max(atraso, (Math.abs(menorAngulo(p.rumo - m.rumo)) - 0.7) * 0.8);
    });
    // só até a hora de trocar de pé: o que está no ar ainda tem de pousar
    const f = this.fase % 0.5;
    const ate = f > this.noChao - 0.5 ? 0.5 - 1e-3 - f : 0.5;
    this.fase = (this.fase + Math.max(0, Math.min(ate, (atraso / porCiclo) * (1 - Math.exp(-m.dt * 12)), m.dt * mistura(1.1, 5, degrau(0.12, 0.3, atraso))))) % 1;
  }

  private sentir(dt: number, rumo: number, vx: number, vz: number): void {
    const { antes, acelera: a } = this;
    if (antes && dt > 1e-4) {
      const u = 1 - Math.exp(-dt * 14);
      a.x += ((vx - antes.vx) / dt - a.x) * u;
      a.z += ((vz - antes.vz) / dt - a.z) * u;
      a.gira += (menorAngulo(rumo - antes.rumo) / dt - a.gira) * u;
    }
    if (!antes || dt > 1e-4) this.antes = { vx, vz, rumo };
  }

  /** Sai andando com o pé que está mais atrás (ou com o que já estava no ar). */
  private partir(x: number, z: number, dx: number, dz: number, apoio: number): void {
    const [e, d] = this.pes;
    const adiante = (p: Pe) => (p.x - x) * dx + (p.z - z) * dz;
    const i = e.noAr ? 0 : d.noAr ? 1 : adiante(e) < adiante(d) - 0.01 ? 0 : 1;
    const u = this.pes[i]!.noAr ? this.pes[i]!.u : 0;
    this.fase = (apoio + u * (1 - apoio) + (i === 0 ? 0 : 0.5)) % 1;
  }

  private marchar(i: number, p: Pe, m: Momento): void {
    const f = (this.fase + (i === 0 ? 0 : 0.5)) % 1;
    const apoio = this.noChao;
    const voa = f >= apoio;
    const pede = voa ? (f - apoio) / (1 - apoio) : 1;
    // quem pousou um pouco antes da hora fica: só sai de novo no fim do próximo apoio. E andando, um pé espera o outro
    const outro = this.pes[1 - i]!;
    if (voa && !p.noAr && pede < 0.6 && !(outro.noAr && this.corrida < 0.35 && outro.u < 0.97)) this.soltar(i, p);
    // o pé que ficou torto no chão sai mais chapado: rolando para outro lado ele puxaria a perna
    const reto = p.noAr ? 1 : degrau(0.1, 0.9, (m.vx * Math.sin(p.rumo) + m.vz * Math.cos(p.rumo)) / m.v);
    p.forca += (m.forca * Math.min(m.rola, mistura(0.25, 1, reto)) - p.forca) * (1 - Math.exp(-m.dt * 10));
    if (p.noAr) {
      const voo = (1 - apoio) * m.ciclo;
      // o ritmo mudou no meio do passo: quem ia pousar se apressa, e quem mal saiu do chão segue no tempo dele
      const quer = voa || f < apoio * 0.5 ? pede : 0;
      const longe = degrau(0.4, 0.62, Math.hypot(p.x - m.x, p.z - m.z) / this.m.k) * (1 - this.corrida);
      const u = Math.min(1, p.u + limitar(quer - p.u, m.dt / mistura(Math.max(NO_AR.lento, voo * 1.4), 0.32, longe), m.dt / Math.min(NO_AR.ligeiro, voo)));
      this.voar(i, p, m, u, this.adiante(i, (1 - u) * voo, m));
      if (u < 1) return;
      p.noAr = false;
    }
    const s = voa ? (pede < 0.6 ? 1 : 0) : f / apoio;
    const rola = this.marcha.pe('rola', s) * p.forca;
    this.pisar(i, p, m.dt, m.rumo, rola < 0 ? mistura(rola, dePonta(p) * degrau(0.2, 0, s), Math.max(0, -p.degrau)) : rola);
  }

  /** Quanto à frente do corpo o pé pousa, a esta velocidade. */
  private pousaA(v: number, corrida: number): number {
    const p = passo(v, corrida) * this.jeito.passada * this.encurta;
    return 2 * Math.min(p * this.m.k, v * 0.72 * this.encurta) * noChao(v, 2 * p, corrida) * aFrente(corrida);
  }

  /** Onde pisar daqui a `falta` segundos: o corpo freia, acelera e faz a curva nesse meio-tempo, e o pé já pousa virado para ela. */
  private adiante(i: number, falta: number, m: Momento): { x: number; z: number; rumo: number } {
    const { acelera: a } = this;
    // quem freia para; não volta de ré
    const freia = -(a.x * m.vx + a.z * m.vz) / (m.v * m.v);
    const t = freia > 0 ? Math.min(falta, 0.95 / freia) : Math.min(falta, 0.25);
    const [vx, vz] = [m.vx + a.x * t, m.vz + a.z * t];
    const gira = Math.max(-0.7, Math.min(0.7, a.gira * falta * 0.8));
    const anda = freia > 0 ? t : falta;
    const c = this.casa(i, m.x + ((m.vx + vx) / 2) * anda, m.z + ((m.vz + vz) / 2) * anda, m.rumo + gira);
    // correndo o pé cai mais debaixo do corpo: vale o ritmo que ele vai ter quando pousar
    const la = Math.hypot(vx, vz);
    const corre = mistura(this.corrida, degrau(2.05, 2.6, la), 1 - (1 - t / 0.25) ** 2);
    const frente = la > 0.02 ? (this.pousaA(la, corre) * (1 - DEBAIXO * m.desce)) / la : 0;
    return { x: c.x + vx * frente, z: c.z + vz * frente, rumo: c.rumo };
  }

  /** Pé no chão: rola do calcanhar para os dedos e, se o corpo girou demais, gira em cima da parte que está encostada. */
  private pisar(i: number, p: Pe, dt: number, rumo: number, inclina: number): void {
    const torto = menorAngulo(p.rumo - rumo);
    const passa = Math.abs(torto) - TORCE;
    p.pivo += ((passa > 0 ? 1 : 0) - p.pivo) * (1 - Math.exp(-dt * 14));
    if (passa > 0) {
      const d = (inclina < -0.03 ? CALCANHAR : BOLA) * this.m.k;
      p.x += Math.sin(p.rumo) * d;
      p.z += Math.cos(p.rumo) * d;
      p.rumo -= Math.sign(torto) * passa;
      p.x -= Math.sin(p.rumo) * d;
      p.z -= Math.cos(p.rumo) * d;
    }
    const alto = inclina + 0.2 * p.pivo * (1 - Math.min(1, Math.abs(inclina) / 0.3));
    this.mirar(i, p, alto, -Math.max(0, alto) * 0.92, 0);
    const s = Math.min(1, ((this.fase + (i === 0 ? 0 : 0.5)) % 1) / this.noChao);
    this.alvos[i]!.apoio = degrau(0, 0.14, s) * degrau(1.02, 0.86, s);
  }

  private soltar(i: number, p: Pe): void {
    const { inclina, ponta } = this.alvos[i]!;
    p.noAr = true;
    p.u = 0;
    p.casa.vale = false;
    p.sobra = { x: 0, y: 0, z: 0, rumo: 0 };
    Object.assign(p.de, { x: p.x, y: p.y, z: p.z, rumo: p.rumo, rampa: p.rampa, inclina: inclina - p.rampa, ponta });
  }

  private voar(i: number, p: Pe, { dt, x, z }: Pick<Momento, 'dt' | 'x' | 'z'>, u: number, para: { x: number; z: number; rumo: number }): void {
    const { de, casa, sobra } = p;
    const antes = casa.vale ? { ...casa } : null;
    const { marcha } = this;
    const { k } = this.m;
    if (!casa.vale || Math.hypot(casa.px - para.x, casa.pz - para.z) > 0.012) {
      const nova = this.noDegrau(this.pes[1 - i]!, para);
      // com o passo já no meio, ninguém troca de degrau por um dedo de diferença
      const teima = casa.vale && u > 0.3 && Math.abs(nova.y - casa.y) > 0.03 && Math.hypot(casa.x - para.x, casa.z - para.z) < 0.28 * k;
      Object.assign(casa, teima ? {} : nova, { px: para.x, pz: para.z, vale: true });
    }
    // o pé gira pelo lado em que já vinha girando, mesmo que o corpo passe da meia-volta
    const vinha = antes?.rumo ?? de.rumo;
    casa.rumo = vinha + menorAngulo(para.rumo - vinha);
    const some = Math.exp(-dt * ACERTA) * (p.u < 1 ? Math.min(1, (1 - u) / (1 - p.u)) : 0);
    p.u = u;
    // para subir guia ou degrau o pé ganha altura cedo; para descer, passa da quina e só então baixa
    const sobe = casa.y - de.y;
    // o que o pé sobe ou desce a mais que a ladeira em que pisa
    const vence = sobe + Math.tan((de.rampa + casa.rampa) / 2) * Math.hypot(casa.x - de.x, casa.z - de.z);
    p.degrau += (Math.sign(vence) * degrau(0.05, 0.12, Math.abs(vence)) - p.degrau) * degrau(0, 0.5, u);
    const desce = Math.max(0, -p.degrau);
    const s = mistura(marcha.pe('avanco', u), degrau(0, 0.85, u), desce);
    const [gira, sobeJa] = [degrau(0, 0.9, u), sobe > 0 ? degrau(0, 0.42, u) : degrau(0.4, 1, u)];
    // o destino mudou: o pé segue de onde está, e não de onde estaria
    if (antes) {
      sobra.x += (antes.x - casa.x) * s;
      sobra.y += (antes.y - casa.y) * sobeJa;
      sobra.z += (antes.z - casa.z) * s;
      sobra.rumo += (antes.rumo - casa.rumo) * gira;
    }
    for (const q of ['x', 'y', 'z', 'rumo'] as const) sobra[q] *= some;
    p.x = mistura(de.x, casa.x, s) + sobra.x;
    p.z = mistura(de.z, casa.z, s) + sobra.z;
    this.puxar(p, x, z);
    p.rumo = mistura(de.rumo, casa.rumo, gira) + sobra.rumo;
    p.rampa = mistura(de.rampa, casa.rampa, degrau(0.2, 0.9, u));
    p.pivo = 0;
    p.y = de.y + sobe * sobeJa + sobra.y;
    const arco = Math.sin(Math.PI * u);
    let altura = (marcha.pe('altura', u) * p.forca + arco * (0.032 * (1 - p.forca) + Math.min(0.07, Math.abs(sobe) * 0.4))) * k;
    // sai do chão do jeito que estava e entra na curva do passo
    const pousa = degrau(0.35, 0.95, u) * desce;
    const inclina = mistura(marcha.pe('noAr', u) * p.forca + (de.inclina - marcha.pe('noAr', 0) * p.forca) * degrau(0.45, 0, u), dePonta(p), pousa);
    if (sobe < -0.03) {
      const [sr, cr] = [Math.sin(p.rumo) * k, Math.cos(p.rumo) * k];
      const piso = (d: number) => this.chao(p.x + sr * d, p.z + cr * d) - p.y;
      altura = Math.max(altura, piso(BOLA + DEDOS), piso(CALCANHAR) - (BOLA + DEDOS - CALCANHAR) * k * Math.sin(Math.max(0, inclina)));
    }
    this.mirar(i, p, inclina, de.ponta * degrau(0.25, 0, u) - dePonta(p) * 0.92 * pousa, altura);
    this.alvos[i]!.apoio = 0;
  }

  /** O corpo virou e a perna no ar ficou longe: ela vem atrás dele, em vez de se esticar até onde estava. */
  private puxar(p: Pe, x: number, z: number): void {
    const [dx, dz] = [p.x - x, p.z - z];
    const d = Math.hypot(dx, dz);
    const passa = d - (mistura(ALCANCA[0], ALCANCA[1], this.corrida) - 0.22 * degrau(2.2, 5, Math.abs(this.acelera.gira))) * this.m.k;
    if (passa <= 0) return;
    const [ex, ez] = [(dx / d) * passa, (dz / d) * passa];
    p.x -= ex;
    p.z -= ez;
    p.de.x -= ex;
    p.de.z -= ez;
  }

  /** Parado: termina o passo que estava no ar e dá um passinho se o corpo girou ou se afastou dos pés. */
  private acomodar(i: number, p: Pe, dt: number, x: number, z: number, rumo: number): void {
    const c = this.casa(i, x, z, rumo);
    const outro = this.pes[1 - i]!;
    const torto = Math.abs(menorAngulo(c.rumo - p.rumo));
    // a perna sem peso se ajeita com qualquer passinho
    const leve = (i === 0 ? -1 : 1) * this.peso > 0.8;
    const fora = Math.hypot(c.x - p.x, c.z - p.z);
    p.forca *= Math.exp(-dt * 6);
    if (!p.noAr && !outro.noAr && (fora > (leve ? 0.045 : 0.085) * this.m.k || torto > 0.42)) this.soltar(i, p);
    if (p.noAr) {
      const u = Math.min(1, p.u + dt / mistura(0.38, 0.24, degrau(0.5, 1.3, torto)));
      this.voar(i, p, { dt, x, z }, u, c);
      if (u >= 1) p.noAr = this.alvos[i]!.noAr = false;
      return;
    }
    this.pisar(i, p, dt, rumo, (this.alvos[i]!.inclina - p.rampa) * Math.exp(-dt * 11));
    this.alvos[i]!.apoio = outro.noAr ? 1 : 0.5;
  }

  /** Gira o pé em volta da ponta (calcanhar no ar) ou do calcanhar (ponta no ar), deitado na ladeira. */
  private mirar(i: number, p: Pe, inclina: number, ponta: number, altura: number): void {
    const { k, tornozelo } = this.m;
    const eixo = (inclina > 0 ? BOLA + DEDOS * degrau(0.3, 1, inclina) : CALCANHAR) * k;
    const [s, c] = [Math.sin(inclina), Math.cos(inclina)];
    const [sr, cr] = [Math.sin(p.rampa), Math.cos(p.rampa)];
    const zp = eixo + tornozelo * s - eixo * c;
    const yp = tornozelo * c + eixo * s;
    const z = zp * cr + yp * sr;
    const y = yp * cr - zp * sr;
    Object.assign(this.alvos[i]!, {
      tornozelo: [p.x + Math.sin(p.rumo) * z, p.y + y + altura, p.z + Math.cos(p.rumo) * z], rumo: p.rumo, inclina: inclina + p.rampa, ponta, noAr: p.noAr,
    });
  }

  /** Quanto o piso em que o pé da frente pisa, ou vai pisar já, está abaixo do corpo: zero ou negativo. */
  desce(x: number, z: number, y: number): number {
    const { antes } = this;
    if (!antes || !this.emMarcha) return 0;
    let d = 0;
    for (const p of this.pes) {
      const [q, quanto] = p.noAr && p.casa.vale ? [p.casa, degrau(0.05, 0.7, p.u)] : [p, 1];
      if ((q.x - x) * antes.vx + (q.z - z) * antes.vz > 0) d = Math.min(d, Math.max(-0.4, q.y - y) * quanto);
    }
    return d;
  }

  /** Balanço do ciclo, de -1 a 1. `atraso` em voltas. */
  onda(atraso = 0): number {
    return Math.cos(Math.PI * 2 * (this.fase - atraso));
  }
}
