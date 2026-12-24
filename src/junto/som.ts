import type { Som } from '../som/som';
import type { Saida } from '../som/vozes';

/** Quem segura a buzina e some da rede não buzina para sempre, em segundos. */
const CHEGA = 4;

/** A buzina de um carro, enquanto alguém a segura. */
export class BuzinaDeCarro {
  private toca: { g: GainNode; p: StereoPannerNode; parar: () => void; desde: number } | null = null;

  /** `tom` é a nota mais grave, em Hz. */
  constructor(private readonly som: Som, private readonly tom: number) {}

  /** Uma vez por quadro: `volume` 0 é calada. */
  tocar(volume: number, lado: number): void {
    const s = this.som.saida;
    if (!s) return;
    const agora = s.c.currentTime;
    if (this.toca && (volume <= 0 || agora - this.toca.desde > CHEGA)) {
      // só recomeça depois de soltar
      this.toca.g.gain.setTargetAtTime(0, agora, 0.018);
      if (volume > 0) return;
      this.toca.parar();
      this.toca = null;
      return;
    }
    if (volume <= 0) return;
    this.toca ??= ligar(s, this.tom);
    this.toca.g.gain.setTargetAtTime(volume, agora, 0.008);
    this.toca.p.pan.setTargetAtTime(lado, agora, 0.05);
  }
}

/** Duas cornetas em terça, como nos carros de verdade. */
function ligar({ c, destino }: Saida, tom: number): NonNullable<BuzinaDeCarro['toca']> {
  const [g, p, boca] = [c.createGain(), c.createStereoPanner(), c.createBiquadFilter()];
  boca.type = 'bandpass';
  boca.frequency.value = 1500;
  boca.Q.value = 0.55;
  g.gain.value = 0;
  boca.connect(g).connect(p).connect(destino);
  const cornetas = [[tom, 0.3], [tom * 1.26, 0.26], [tom * 2.003, 0.13], [tom * 2.52, 0.11]].map(([nota, forca]) => {
    const [o, og] = [c.createOscillator(), c.createGain()];
    o.type = 'sawtooth';
    o.frequency.value = nota!;
    og.gain.value = forca!;
    o.connect(og).connect(boca);
    o.start();
    return o;
  });
  return { g, p, desde: c.currentTime, parar: () => {
    for (const o of cornetas) o.stop(c.currentTime + 0.15);
    setTimeout(() => p.disconnect(), 400);
  } };
}

/** O motor do carro de um amigo, ouvido da rua. */
export class MotorDoAmigo {
  private voz: { ronco: OscillatorNode; meio: OscillatorNode; tampa: BiquadFilterNode; g: GainNode; p: StereoPannerNode } | null = null;

  constructor(private readonly som: Som) {}

  tocar(rpm: number, volume: number, lado: number): void {
    const s = this.som.saida;
    if (!s || (!this.voz && (rpm <= 0 || volume < 0.02))) return;
    this.voz ??= ligarMotor(s);
    const { ronco, meio, tampa, g, p } = this.voz;
    const t = s.c.currentTime;
    // quatro cilindros: duas explosões por volta
    const giro = Math.max(15, rpm / 30);
    g.gain.setTargetAtTime(rpm > 0 ? volume * (0.12 + rpm / 40_000) : 0, t, 0.1);
    ronco.frequency.setTargetAtTime(giro, t, 0.06);
    meio.frequency.setTargetAtTime(giro / 2, t, 0.06);
    tampa.frequency.setTargetAtTime(190 + rpm * 0.16, t, 0.1);
    p.pan.setTargetAtTime(lado, t, 0.08);
  }

  destruir(): void {
    if (!this.voz) return;
    const { ronco, meio, p } = this.voz;
    ronco.stop();
    meio.stop();
    p.disconnect();
    this.voz = null;
  }
}

function ligarMotor({ c, destino }: Saida) {
  const [ronco, meio] = [c.createOscillator(), c.createOscillator()];
  const [tampa, g, p] = [c.createBiquadFilter(), c.createGain(), c.createStereoPanner()];
  ronco.type = 'sawtooth';
  meio.type = 'triangle';
  tampa.type = 'lowpass';
  g.gain.value = 0;
  ronco.connect(tampa);
  meio.connect(tampa);
  tampa.connect(g).connect(p).connect(destino);
  ronco.start();
  meio.start();
  return { ronco, meio, tampa, g, p };
}
