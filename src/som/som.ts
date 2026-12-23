import type { Partida } from '../jogo/partida';
import type { LeituraSensor } from '../jogo/sensor';
import type { Impacto } from '../quebra/quebra';
import { type Pancada, tocarPancada } from './pancadas';
import type { Saida } from './vozes';

/** Bipe do sensor: notas (Hz) da frente e de trás, duração (s) e com quanta antecedência é marcado no relógio do som. */
const BIPE = { frente: 1240, tras: 820, duracao: 0.05, antes: 0.05 };

/** Sons sintetizados, discretos: motor, pneu e batida. Só liga depois de um clique ou tecla. */
export class Som {
  private ctx: AudioContext | null = null;
  private geral!: GainNode;
  private osc: { o: OscillatorNode; razao: number }[] = [];
  private filtroMotor!: BiquadFilterNode;
  private ganhoMotor!: GainNode;
  private ganhoPneu!: GainNode;
  private ganhoRolagem!: GainNode;
  private ruido!: AudioBuffer;
  private bipe!: { o: OscillatorNode; g: GainNode };
  private proximoBipe = 0;
  private proximoAbs = 0;
  /** O que o bipe está fazendo: só o que muda vira ordem nova no relógio do som. */
  private bipando: 'nada' | 'batidas' | 'continuo' = 'nada';
  /** Hora das últimas batidas. */
  private pancadas: number[] = [];
  /** Segura o volume quando várias batidas caem juntas. */
  private teto: DynamicsCompressorNode | null = null;
  ligado = true;

  iniciar(): void {
    if (this.ctx) return void this.ctx.resume();
    const c = new AudioContext();
    this.ctx = c;
    this.geral = c.createGain();
    this.geral.gain.value = 0;
    this.geral.connect(c.destination);

    this.ruido = c.createBuffer(1, c.sampleRate * 2, c.sampleRate);
    const d = this.ruido.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;

    this.filtroMotor = c.createBiquadFilter();
    this.filtroMotor.type = 'lowpass';
    this.filtroMotor.Q.value = 0.8;
    this.ganhoMotor = c.createGain();
    this.filtroMotor.connect(this.ganhoMotor).connect(this.geral);
    // quatro cilindros: a explosão é a segunda ordem do giro; a primeira e a meia dão o "ronco" de 1.0
    for (const [razao, forca, tipo] of [[1, 0.5, 'sawtooth'], [0.5, 0.34, 'triangle'], [0.25, 0.2, 'triangle'], [2.01, 0.13, 'sawtooth']] as const) {
      const o = c.createOscillator();
      const g = c.createGain();
      o.type = tipo;
      g.gain.value = forca;
      o.connect(g).connect(this.filtroMotor);
      o.start();
      this.osc.push({ o, razao });
    }
    const o = c.createOscillator();
    const suave = c.createBiquadFilter();
    const g = c.createGain();
    o.type = 'square';
    suave.type = 'lowpass';
    suave.frequency.value = 2600;
    g.gain.value = 0;
    o.connect(suave).connect(g).connect(this.geral);
    o.start();
    this.bipe = { o, g };
    this.ganhoPneu = this.chiado(1500, 5);
    this.ganhoRolagem = this.chiado(260, 0.7);
  }

  private chiado(frequencia: number, q: number): GainNode {
    const c = this.ctx!;
    const f = c.createBufferSource();
    f.buffer = this.ruido;
    f.loop = true;
    const filtro = c.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.frequency.value = frequencia;
    filtro.Q.value = q;
    const g = c.createGain();
    g.gain.value = 0;
    f.connect(filtro).connect(g).connect(this.geral);
    f.start();
    return g;
  }

  atualizar(p: Partida, tocando: boolean, dentro: boolean): void {
    const c = this.ctx;
    if (!c) return;
    const t = c.currentTime;
    const { rpm } = p.carro.trem;
    const carga = p.pedais.acelerador.valor;
    for (const { o, razao } of this.osc) o.frequency.setTargetAtTime((rpm / 30) * razao, t, 0.03);
    this.filtroMotor.frequency.setTargetAtTime((dentro ? 260 : 420) + rpm * 0.12 + carga * 700, t, 0.05);
    this.ganhoMotor.gain.setTargetAtTime(!p.dirigindo || !p.carro.ligado ? 0 : 0.05 + carga * 0.06 + (rpm / 6000) * 0.05, t, 0.06);
    const { uso, guia } = p.pneus;
    const v = Math.abs(p.carro.velocidade);
    // com o ABS o pneu só reclama baixinho; travado, canta
    const { absAgindo } = p.carro;
    this.ganhoPneu.gain.setTargetAtTime(uso * (absAgindo ? 0.05 : 0.13), t, 0.05);
    if (absAgindo && tocando && v > 1.5 && t > this.proximoAbs) {
      this.estalo(0, 190, 1.6, dentro ? 0.55 : 0.28, 0.035);
      this.proximoAbs = t + 0.065;
    }
    this.ganhoRolagem.gain.setTargetAtTime(Math.min(1, v / 9) * 0.1 + (guia && v > 0.05 ? 0.16 : 0), t, 0.08);
    this.geral.gain.setTargetAtTime(this.ligado && tocando ? 0.8 : 0, t, 0.08);
  }

  /** Bipe do sensor de estacionamento. Chamado a cada quadro; as batidas são marcadas no relógio do som, sem tremer. */
  sensor(b: LeituraSensor['bipe'], volume: number): void {
    const c = this.ctx;
    if (!c) return;
    const { o, g } = this.bipe;
    const t = c.currentTime;
    const forca = 0.16 * volume;
    const fazer = !b ? 'nada' : b.intervalo === 0 ? 'continuo' : 'batidas';
    if (fazer !== this.bipando) {
      this.bipando = fazer;
      g.gain.cancelScheduledValues(t);
      g.gain.setTargetAtTime(fazer === 'continuo' ? forca : 0, t, 0.005);
      if (b) o.frequency.setValueAtTime(BIPE[b.onde], t);
      this.proximoBipe = t + 0.02;
    }
    if (!b || fazer !== 'batidas') return;
    // chegou mais perto entre um bipe e outro: não espera o intervalo antigo
    this.proximoBipe = Math.min(this.proximoBipe, t + BIPE.antes + b.intervalo);
    while (this.proximoBipe < t + BIPE.antes) {
      const em = Math.max(t, this.proximoBipe);
      o.frequency.setValueAtTime(BIPE[b.onde], em);
      g.gain.setTargetAtTime(forca, em, 0.003);
      g.gain.setTargetAtTime(0, em + BIPE.duracao, 0.006);
      this.proximoBipe = em + b.intervalo;
    }
  }

  /** Relé da seta: um estalo seco, mais agudo ao acender. Dentro do carro ouve-se mais. */
  rele(acendeu: boolean, dentro: boolean): void {
    this.estalo(0, acendeu ? 2700 : 1900, 3.5, dentro ? 0.5 : 0.28, 0.028);
  }

  /** Alavanca do freio de mão: subindo, os dentes da catraca; descendo, o botão e a batida no fim do curso. */
  freioDeMao(puxou: boolean): void {
    if (puxou) for (let i = 0; i < 6; i++) this.estalo(i * 0.032, 1500 + i * 130, 4, 0.5 + i * 0.05, 0.02);
    else this.estalo(0, 2300, 4, 0.35, 0.02);
    this.estalo(puxou ? 0.2 : 0.11, 210, 1.2, 1.1, 0.07);
  }

  /** Mensagem no celular: ele treme no bolso e dá duas notas baixas. */
  celular(): void {
    const c = this.ctx;
    if (!c || !this.ligado) return;
    [[0, 740, 0.05], [0.11, 988, 0.05], [0, 92, 0.12], [0.16, 92, 0.12]].forEach(([espera, f, ganho]) => {
      const [t, o, g] = [c.currentTime + espera!, c.createOscillator(), c.createGain()];
      o.type = f! < 200 ? 'triangle' : 'sine';
      o.frequency.value = f!;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(ganho!, t + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0005, t + 0.14);
      o.connect(g).connect(this.geral);
      o.start(t);
      o.stop(t + 0.16);
    });
  }

  /** Retrovisor de fora: a mola do pé solta e a concha bate no fim do curso. Abrindo, vai com a mão, mais devagar. */
  retrovisor(dobrou: boolean, volume: number): void {
    this.estalo(0, dobrou ? 1500 : 1100, 2.2, 0.9 * volume, 0.03);
    this.estalo(dobrou ? 0.05 : 0.34, 420, 1.4, 1.1 * volume, 0.06);
  }

  /** Um pedacinho de ruído filtrado, daqui a `espera` segundos. */
  private estalo(espera: number, frequencia: number, q: number, ganho: number, duracao: number): void {
    const c = this.ctx;
    if (!c || !this.ligado) return;
    const t = c.currentTime + espera;
    const f = c.createBufferSource();
    f.buffer = this.ruido;
    const filtro = c.createBiquadFilter();
    filtro.type = 'bandpass';
    filtro.frequency.value = frequencia;
    filtro.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(ganho, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + duracao);
    f.connect(filtro).connect(g).connect(this.geral);
    f.start(t, Math.random());
    f.stop(t + duracao + 0.01);
  }

  /** Um som que vem de um ponto da rua, já com o volume e o lado de quem ouve. */
  em(volume: number, lado: number, tocar: (s: Saida) => void): void {
    if (this.ctx && this.ligado && volume > 0.02) tocar({ c: this.ctx, destino: this.geral, ruido: this.ruido, volume, lado });
  }

  /** A mesa de som, para quem mantém sons contínuos; nula antes do primeiro clique. */
  get saida(): Saida | null {
    return this.ctx && { c: this.ctx, destino: this.geral, ruido: this.ruido, volume: 1, lado: 0 };
  }

  /** Lata contra lata, entre dois carros. */
  batida(velocidade: number): void {
    this.pancada({ nome: 'carro', materia: 'lataria', efeito: 'aguenta', velocidade, energia: 0, lataria: false }, 0);
  }

  /** Batida em qualquer coisa da rua, com o som do que ela é feita, a `distancia` metros do ouvido. */
  impacto(i: Impacto, distancia: number): void {
    this.pancada({ nome: i.objeto.nome, materia: i.materia, efeito: i.efeito, velocidade: i.velocidade, energia: i.energia, lataria: i.quem !== null }, distancia);
  }

  /** No máximo algumas por vez, para uma pilha caindo não virar chiado. */
  private pancada(p: Pancada, distancia: number): void {
    const c = this.ctx;
    if (!c || !this.ligado) return;
    this.pancadas = this.pancadas.filter((t) => c.currentTime - t < 0.1);
    if (this.pancadas.length >= 5) return;
    this.pancadas.push(c.currentTime);
    if (!this.teto) {
      this.teto = new DynamicsCompressorNode(c, { threshold: -12, knee: 8, ratio: 10, attack: 0.002, release: 0.12 });
      this.teto.connect(this.geral);
    }
    tocarPancada({ c, saida: this.teto, ruido: this.ruido }, p, distancia);
  }
}
