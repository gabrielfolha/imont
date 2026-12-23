import { type V3, limitar } from '../fisica/matematica';
import type { Som } from '../som/som';
import { type Saida, mesa } from '../som/vozes';

/** Um pedaço de ruído filtrado que nasce forte e some. */
function chiado(s: Saida, g: AudioNode, espera: number, tipo: BiquadFilterType, hz: number, q: number, forca: number, dura: number, ate = hz): void {
  const t = s.c.currentTime + espera;
  const f = s.c.createBufferSource();
  f.buffer = s.ruido;
  const filtro = s.c.createBiquadFilter();
  filtro.type = tipo;
  filtro.Q.value = q;
  filtro.frequency.setValueAtTime(hz, t);
  filtro.frequency.exponentialRampToValueAtTime(ate, t + dura);
  const v = s.c.createGain();
  v.gain.setValueAtTime(0.0001, t);
  v.gain.linearRampToValueAtTime(forca, t + Math.min(0.006, dura / 4));
  v.gain.exponentialRampToValueAtTime(0.0005, t + dura);
  f.connect(filtro).connect(v).connect(g);
  f.start(t, Math.random());
  f.stop(t + dura + 0.02);
}

/** Uma nota curta de coisa batida, que cai um pouco. */
function toque(s: Saida, g: AudioNode, espera: number, hz: number, forca: number, dura: number): void {
  const t = s.c.currentTime + espera;
  const [o, v] = [s.c.createOscillator(), s.c.createGain()];
  o.type = 'triangle';
  o.frequency.setValueAtTime(hz, t);
  o.frequency.exponentialRampToValueAtTime(hz * 0.7, t + dura);
  v.gain.setValueAtTime(forca, t);
  v.gain.exponentialRampToValueAtTime(0.0005, t + dura);
  o.connect(v).connect(g);
  o.start(t);
  o.stop(t + dura + 0.02);
}

export type SomDeCasa = 'macaneta' | 'fechou' | 'correu' | 'portinha' | 'luz' | 'rele' | 'batente';

const TOCAR: Record<SomDeCasa, (s: Saida) => void> = {
  macaneta(s) {
    const g = mesa(s, 0.5);
    chiado(s, g, 0, 'bandpass', 2400, 5, 0.5, 0.025);
    chiado(s, g, 0.07, 'bandpass', 1500, 4, 0.45, 0.03);
    chiado(s, g, 0.1, 'bandpass', 700, 9, 0.12, 0.3, 980);
  },
  fechou(s) {
    const g = mesa(s, 0.4);
    toque(s, g, 0, 120, 0.7, 0.12);
    chiado(s, g, 0, 'lowpass', 900, 0.8, 0.6, 0.07);
    chiado(s, g, 0.03, 'bandpass', 2100, 5, 0.4, 0.025);
  },
  correu(s) {
    const g = mesa(s, 0.8);
    chiado(s, g, 0, 'bandpass', 620, 1.4, 0.3, 0.5, 900);
    chiado(s, g, 0.44, 'lowpass', 700, 0.8, 0.5, 0.06);
  },
  portinha(s) {
    const g = mesa(s, 0.8);
    chiado(s, g, 0, 'bandpass', 3100, 7, 0.4, 0.03);
    for (const [e, hz] of [[0.02, 1240], [0.02, 1790], [0.05, 860]] as const) toque(s, g, e, hz, 0.1, 0.3);
  },
  luz(s) {
    chiado(s, mesa(s, 0.1), 0, 'bandpass', 2900, 5, 0.35, 0.02);
  },
  rele(s) {
    const g = mesa(s, 0.3);
    chiado(s, g, 0, 'bandpass', 1900, 5, 0.5, 0.025);
    toque(s, g, 0.01, 190, 0.3, 0.08);
  },
  batente(s) {
    const g = mesa(s, 0.9);
    toque(s, g, 0, 96, 0.7, 0.16);
    for (const [hz, f] of [[410, 0.22], [655, 0.14], [1130, 0.07]] as const) toque(s, g, 0, hz, f, 0.55);
    chiado(s, g, 0, 'lowpass', 1600, 0.8, 0.5, 0.06);
  },
};

/** Os sons da casa, cada um de onde ele sai, e o motorzinho do portão enquanto ele anda. */
export class SonsDaCasa {
  private motor: { v: GainNode; lado: StereoPannerNode; o: OscillatorNode; dentes: OscillatorNode } | null = null;
  private ouvido: { x: number; z: number; direita: readonly [number, number] } = { x: 0, z: 0, direita: [1, 0] };

  constructor(private readonly som: Som) {}

  /** De onde se ouve: a câmera e o rumo dela. */
  ouvir(x: number, z: number, rumo: number): void {
    this.ouvido = { x, z, direita: [-Math.cos(rumo), Math.sin(rumo)] };
  }

  private de([x, , z]: V3): { volume: number; lado: number } {
    const { ouvido: o } = this;
    const [dx, dz] = [x - o.x, z - o.z];
    const d = Math.hypot(dx, dz);
    return { volume: 1 / (1 + (d / 5) ** 2), lado: d > 0.5 ? limitar(((dx * o.direita[0] + dz * o.direita[1]) / d) * 0.7, -1, 1) : 0 };
  }

  tocar(qual: SomDeCasa, onde: V3): void {
    const { volume, lado } = this.de(onde);
    this.som.em(volume, lado, TOCAR[qual]);
  }

  /** O motor do portão: `anda` é a velocidade da folha, de 0 a 1. Parado, ele se cala. */
  portao(anda: number, onde: V3): void {
    if (!this.motor) {
      const s = anda > 0 && this.som.ligado ? this.som.saida : null;
      if (!s) return;
      const { c } = s;
      const [v, lado, o, filtro, dentes, dv] = [c.createGain(), c.createStereoPanner(), c.createOscillator(), c.createBiquadFilter(), c.createOscillator(), c.createGain()];
      v.gain.value = 0;
      o.type = 'sawtooth';
      filtro.type = 'lowpass';
      filtro.frequency.value = 420;
      // a cremalheira batendo dente por dente no pinhão
      dentes.type = 'square';
      dv.gain.value = 0.05;
      o.connect(filtro).connect(v);
      dentes.connect(dv).connect(filtro);
      v.connect(lado).connect(s.destino);
      o.start();
      dentes.start();
      this.motor = { v, lado, o, dentes };
    }
    const { v, lado, o, dentes } = this.motor;
    const t = v.context.currentTime;
    const daqui = this.de(onde);
    v.gain.setTargetAtTime(anda > 0.02 && this.som.ligado ? daqui.volume * 0.09 * (0.5 + anda / 2) : 0, t, 0.06);
    lado.pan.setTargetAtTime(daqui.lado, t, 0.1);
    o.frequency.setTargetAtTime(70 + anda * 55, t, 0.12);
    dentes.frequency.setTargetAtTime(4 + anda * 13, t, 0.12);
  }
}
