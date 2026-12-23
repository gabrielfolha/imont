import type { Partida } from '../jogo/partida';
import { limitar } from '../fisica/matematica';
import { Embalo } from '../tela/embalo';
import { type RodaOuvida, SOM_DO_PISO, ouvirRodas, trepida } from './escorrega';

/** Um pedacinho de ruído filtrado: daqui a quantos segundos, em que altura (Hz), com que Q, volume e duração. */
export type Estalo = (espera: number, frequencia: number, q: number, ganho: number, duracao: number) => void;

const G = 9.81;
/** Segundos entre uma batida e outra do pedal com o ABS agindo. */
const PEDAL = 0.068;
/** Volume (média) de cada coisa no máximo. O motor fica perto de 0,1. */
const VOLUME = { canto: 0.075, raspa: 0.075, freio: 0.085, vento: 0.075, roda: 0.022, trepida: 0.05, guia: 0.05 } as const;
/** Solavanco, em m/s ganhos de uma vez, a partir do qual a cabine chacoalha, e o que já é o mais alto. */
const CHACOALHA = [0.1, 0.65] as const;
/** Em g: a partir daqui o que está solto no banco escorrega, e abaixo do segundo número ele já parou. */
const SOLTO = [0.5, 0.2] as const;
/** O que chacoalha: a chave no contato, o plástico do painel e o porta-luvas. */
const TRALHA = [[3100, 5, 0.018], [1500, 2.6, 0.026], [560, 1.8, 0.045]] as const;

interface Canto {
  notas: readonly [BiquadFilterNode, BiquadFilterNode];
  voz: OscillatorNode;
  corpo: BiquadFilterNode;
  ganhoVoz: GainNode;
  ganhos: readonly [GainNode, GainNode];
}

const acaso = (a: number, b: number) => a + Math.random() * (b - a);
const rampa = (v: number, [de, ate]: readonly [number, number]) => limitar((v - de) / (ate - de), 0, 1);

/** O que se ouve do carro andando: cada pneu no piso dele, a freada, o vento, as pedras da rua e a cabine. */
export class Rodagem {
  private readonly cantos: Canto[];
  private readonly raspa;
  private readonly freio;
  private readonly vento;
  private readonly roda;
  private readonly pedras: { o: OscillatorNode; g: GainNode };
  private readonly embalo = new Embalo();
  private antes = 0;
  private proximoPedal = 0;
  private proximaTralha = 0;
  private escorregou = false;

  constructor(private readonly c: AudioContext, private readonly destino: AudioNode, ruido: AudioBuffer, private readonly estalo: Estalo) {
    const chiado = c.createBufferSource();
    chiado.buffer = ruido;
    chiado.loop = true;
    chiado.start();
    // a borracha não segura uma nota: ela treme o tempo todo em volta dela
    const treme = this.filtro('lowpass', 55, 0.7);
    const quanto = c.createGain();
    quanto.gain.value = 1300;
    chiado.connect(treme).connect(quanto);
    // frente esquerda, frente direita, trás esquerda, trás direita
    this.cantos = [-0.45, 0.45, -0.3, 0.3].map((lado) => this.criarCanto(chiado, quanto, lado));
    this.raspa = this.faixa(chiado, 420, 0.7);
    this.freio = this.faixa(chiado, 110, 0.9);
    this.vento = this.faixa(chiado, 500, 0.45);
    this.roda = this.faixa(chiado, 200, 0.6);
    const o = c.createOscillator();
    const abafa = this.filtro('lowpass', 260, 0.7);
    const g = this.mudo();
    o.type = 'sawtooth';
    const bamba = c.createGain();
    bamba.gain.value = 160;
    treme.connect(bamba).connect(o.frequency);
    o.connect(abafa).connect(g).connect(destino);
    o.start();
    this.pedras = { o, g };
  }

  private filtro(tipo: BiquadFilterType, hz: number, q: number): BiquadFilterNode {
    const f = this.c.createBiquadFilter();
    f.type = tipo;
    f.frequency.value = hz;
    f.Q.value = q;
    return f;
  }

  private mudo(): GainNode {
    const g = this.c.createGain();
    g.gain.value = 0;
    return g;
  }

  private faixa(chiado: AudioNode, hz: number, q: number): { f: BiquadFilterNode; g: GainNode; q: number } {
    const [f, g] = [this.filtro('bandpass', hz, q), this.mudo()];
    chiado.connect(f).connect(g).connect(this.destino);
    return { f, g, q };
  }

  /** Metade assobio de borracha, com a oitava, e metade uma voz rouca na mesma nota. */
  private criarCanto(chiado: AudioNode, treme: AudioNode, lado: number): Canto {
    const { c } = this;
    const pan = c.createStereoPanner();
    pan.pan.value = lado;
    pan.connect(this.destino);
    const notas = [this.filtro('bandpass', 700, 13), this.filtro('bandpass', 1400, 10)] as const;
    const ganhos = [this.mudo(), this.mudo()] as const;
    notas.forEach((n, i) => chiado.connect(n).connect(ganhos[i]!).connect(pan));
    const voz = c.createOscillator();
    voz.type = 'sawtooth';
    treme.connect(voz.frequency);
    const [corpo, ganhoVoz] = [this.filtro('bandpass', 1300, 0.9), this.mudo()];
    voz.connect(corpo).connect(ganhoVoz).connect(pan);
    voz.start();
    return { notas, voz, corpo, ganhoVoz, ganhos };
  }

  /** Quanto abrir o volume para um filtro deste tamanho soar com esta média: quanto mais fina a faixa, menos ruído passa. */
  private nivel(media: number, hz: number, q: number): number {
    return media / (0.577 * Math.sqrt((Math.PI * hz) / q / this.c.sampleRate));
  }

  private levar(p: AudioParam, para: number, em = 0.05): void {
    p.setTargetAtTime(para, this.c.currentTime, em);
  }

  private tocarFaixa({ f, g, q }: { f: BiquadFilterNode; g: GainNode; q: number }, media: number, hz: number, em = 0.08): void {
    this.levar(f.frequency, hz, em);
    this.levar(g.gain, this.nivel(media, hz, q), em);
  }

  atualizar(p: Partida, tocando: boolean, dentro: boolean): void {
    const t = this.c.currentTime;
    const dt = Math.min(0.1, t - this.antes);
    this.antes = t;
    const { carro } = p;
    const { dv, dw } = this.embalo.medir(carro, dt);
    const { g } = this.embalo;
    const v = Math.abs(carro.velocidade);
    const rodas = ouvirRodas(carro);
    rodas.forEach((r, i) => this.cantar(this.cantos[i]!, r, dentro));

    const pior = rodas.reduce((a, b) => (b.raspa > a.raspa ? b : a));
    const guia = p.pneus.guia && v > 0.05;
    this.tocarFaixa(this.raspa, Math.min(1.4, rodas.reduce((s, r) => s + r.raspa, 0) / 2) * VOLUME.raspa + (guia ? VOLUME.guia : 0), pior.raspa > 0.05 ? SOM_DO_PISO[pior.piso].grave : 420);

    // pisando forte o pneu ronca mesmo sem travar: é a borracha rasgando no asfalto
    const chao = SOM_DO_PISO[rodas[0]!.piso];
    const pisando = Math.max(p.pedais.freio.valor, carro.pedais.freioMao) > 0.1;
    const freando = pisando ? rampa(-g[2] * Math.sign(carro.velocidade), [0.3, 0.85]) * rampa(v, [1, 6]) : 0;
    this.tocarFaixa(this.freio, freando * VOLUME.freio * (chao.canta > 0 ? 1 : 0.5) * (dentro ? 1.1 : 0.9), 85 + Math.min(40, v) * 2.4, 0.05);

    // dentro o vidro segura o vento, e o que sobra é o rodar dos pneus
    this.tocarFaixa(this.vento, VOLUME.vento * Math.min(1.5, (v / 36) ** 2) * (dentro ? 0.7 : 1), (dentro ? 380 : 560) + v * 10, 0.15);
    this.tocarFaixa(this.roda, VOLUME.roda * chao.roda * Math.min(1.6, v / 16) * (dentro ? 1.1 : 0.9), 165 + v * 5);
    const { hz, forca } = trepida(rodas[0]!.piso, v);
    this.levar(this.pedras.o.frequency, hz);
    this.levar(this.pedras.g.gain, forca * VOLUME.trepida * (dentro ? 1 : 0.6));

    if (!tocando) return;
    if (carro.absAgindo && v > 1.5 && t > this.proximoPedal) {
      this.estalo(0, 170, 1.6, dentro ? 0.95 : 0.35, 0.036);
      if (dentro) this.estalo(0.012, 720, 2.4, 0.16, 0.014);
      this.proximoPedal = t + PEDAL;
    }
    // só o que passa da força constante é solavanco
    const solavanco = Math.hypot(dv[1] - g[1] * G * dt, dw[0] * 0.7, dw[2] * 0.7);
    if (solavanco > CHACOALHA[0] && t > this.proximaTralha) this.chacoalhar(rampa(solavanco, CHACOALHA), dentro, !!p.ficha.semAbs);
    this.escorregar(Math.hypot(g[0], g[2]), v, dentro);
  }

  private cantar({ notas, voz, corpo, ganhoVoz, ganhos }: Canto, { canta, hz, afina }: RodaOuvida, dentro: boolean): void {
    const media = canta * VOLUME.canto * (dentro ? 0.75 : 1);
    this.levar(notas[0].frequency, hz, 0.03);
    this.levar(notas[1].frequency, hz * 2.02, 0.03);
    this.levar(voz.frequency, hz, 0.03);
    this.levar(corpo.frequency, hz * 1.7, 0.03);
    this.levar(notas[0].Q, afina, 0.1);
    this.levar(notas[1].Q, afina * 0.8, 0.1);
    // pega depressa e larga depressa: é assim que o ABS e a roda que quica soam picados
    this.levar(ganhos[0].gain, this.nivel(media * 0.8, hz, afina), 0.022);
    this.levar(ganhos[1].gain, this.nivel(media * 0.32, hz * 2, afina * 0.8), 0.022);
    // em piso áspero a voz limpa some e fica o ronco
    this.levar(ganhoVoz.gain, media * 0.95 * Math.min(1, afina / 12), 0.022);
  }

  /** Buraco e lombada: a suspensão bate embaixo e o que está solto na cabine responde. Carro velho tem mais coisa solta. */
  private chacoalhar(forca: number, dentro: boolean, velho: boolean): void {
    this.proximaTralha = this.c.currentTime + acaso(0.07, 0.13);
    this.estalo(0, acaso(70, 105), 1.1, (dentro ? 1.5 : 1) * (0.2 + forca), 0.09);
    const quantos = 1 + Math.round(forca * (velho ? 4 : 2) * Math.random());
    for (let k = 0; k < quantos; k++) {
      const [hz, q, dura] = TRALHA[Math.floor(Math.random() * TRALHA.length)]!;
      this.estalo(acaso(0.005, 0.12), hz * acaso(0.85, 1.2), q, (dentro ? 0.36 : 0.07) * (velho ? 1.5 : 1) * (0.25 + 0.75 * forca), dura);
    }
  }

  /** Freada ou curva forte: o que está no banco escorrega e bate na lateral, uma vez só até a força passar. */
  private escorregar(g: number, v: number, dentro: boolean): void {
    if (g < SOLTO[1]) this.escorregou = false;
    if (g < SOLTO[0] || v < 2 || this.escorregou) return;
    this.escorregou = true;
    if (!dentro) return;
    this.estalo(0.05, 1100, 0.8, 0.09, 0.3);
    this.estalo(0.32, 240, 1.3, 0.75, 0.06);
    this.estalo(0.33, 1700, 3, 0.2, 0.02);
  }
}
