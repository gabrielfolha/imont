/** Vozes e tombos de desenho animado, feitos só de osciladores e ruído: ninguém foi gravado (nem machucado). */

/** Onde o som sai e como ele chega: volume de 0 a 1 e lado de -1 (esquerda) a 1. */
export interface Saida {
  c: AudioContext;
  destino: AudioNode;
  ruido: AudioBuffer;
  volume: number;
  lado: number;
}

/** Jeito da voz de cada um. */
export interface Voz {
  /** Tom da fala, em Hz. */
  tom: number;
  /** Tamanho da boca: 1 homem adulto, maior é voz mais fina. */
  boca: number;
}

/** Vogais pelas três ressonâncias da boca, em Hz. */
const VOGAIS = { a: [760, 1250, 2600], e: [480, 1850, 2550], i: [300, 2250, 3000], o: [480, 850, 2500], u: [330, 720, 2400] } as const;
type Vogal = keyof typeof VOGAIS;
const FORCAS = [1, 0.62, 0.28];

/** Um lado do estéreo com o volume certo, que se desliga sozinho quando o som acaba. */
export function mesa({ c, destino, volume, lado }: Saida, dura: number): GainNode {
  const g = c.createGain();
  const p = c.createStereoPanner();
  g.gain.value = volume;
  p.pan.value = lado;
  g.connect(p).connect(destino);
  setTimeout(() => p.disconnect(), (dura + 0.5) * 1000);
  return g;
}

interface Canto {
  /** [instante de 0 a 1, tom em relação ao da voz]. */
  tom: readonly (readonly [number, number])[];
  /** [instante de 0 a 1, vogal]. */
  boca: readonly (readonly [number, Vogal])[];
  dura: number;
  forca: number;
  /** Tremor da voz, em Hz para cima e para baixo. */
  treme?: number;
}

function cantar(s: Saida, saida: AudioNode, v: Voz, k: Canto, em: number): void {
  const { c } = s;
  const fim = em + k.dura;
  const fonte = c.createOscillator();
  fonte.type = 'sawtooth';
  k.tom.forEach(([u, r], i) => (i ? fonte.frequency.exponentialRampToValueAtTime(v.tom * r, em + u * k.dura) : fonte.frequency.setValueAtTime(v.tom * r, em)));
  if (k.treme) {
    const lfo = c.createOscillator();
    const fundo = c.createGain();
    lfo.frequency.value = 7.5;
    fundo.gain.value = k.treme;
    lfo.connect(fundo).connect(fonte.frequency);
    lfo.start(em);
    lfo.stop(fim);
  }
  const ar = c.createBufferSource();
  const arG = c.createGain();
  ar.buffer = s.ruido;
  arG.gain.value = 0.06;
  ar.connect(arG);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, em);
  g.gain.exponentialRampToValueAtTime(k.forca, em + Math.min(0.035, k.dura * 0.25));
  g.gain.setValueAtTime(k.forca, em + k.dura * 0.62);
  g.gain.exponentialRampToValueAtTime(0.0001, fim);
  g.connect(saida);
  FORCAS.forEach((f, n) => {
    const b = c.createBiquadFilter();
    const bg = c.createGain();
    b.type = 'bandpass';
    b.Q.value = 7 + n * 3;
    bg.gain.value = f * 2.4;
    k.boca.forEach(([u, w], i) => {
      const hz = VOGAIS[w][n]! * v.boca;
      if (i) b.frequency.linearRampToValueAtTime(hz, em + u * k.dura);
      else b.frequency.setValueAtTime(hz, em);
    });
    fonte.connect(b);
    arG.connect(b);
    b.connect(bg).connect(g);
  });
  fonte.start(em);
  ar.start(em, Math.random());
  fonte.stop(fim + 0.02);
  ar.stop(fim + 0.02);
}

/** "Aaaaaai!" de quem levanta voo: sobe, treme no alto e despenca. */
export function grito(s: Saida, v: Voz, dura: number): void {
  const t = s.c.currentTime;
  cantar(s, mesa(s, dura), v, { dura, forca: 0.5, treme: v.tom * 0.14, tom: [[0, 1.6], [0.16, 2.7], [0.5, 2.5], [1, 1.25]], boca: [[0, 'u'], [0.12, 'a'], [0.72, 'a'], [1, 'i']] }, t);
}

/** "Ui!" curto. */
export function ui(s: Saida, v: Voz): void {
  cantar(s, mesa(s, 0.3), v, { dura: 0.28, forca: 0.42, tom: [[0, 1.5], [0.45, 2.3], [1, 1.7]], boca: [[0, 'u'], [0.5, 'i'], [1, 'i']] }, s.c.currentTime);
}

/** "Ai!" de susto. */
export function ai(s: Saida, v: Voz): void {
  cantar(s, mesa(s, 0.4), v, { dura: 0.36, forca: 0.4, tom: [[0, 1.9], [0.3, 2.5], [1, 1.5]], boca: [[0, 'a'], [0.45, 'a'], [1, 'i']] }, s.c.currentTime);
}

/** Fala embolada, no compasso do texto: uma sílaba de mentira para cada três letras. */
export function resmungo(s: Saida, v: Voz, texto: string, bravo: boolean): void {
  const n = Math.max(2, Math.min(11, Math.round(texto.length / 3.2)));
  const cada = 0.125;
  const m = mesa(s, n * cada + 0.3);
  const pergunta = texto.endsWith('?');
  let t = s.c.currentTime + 0.05;
  for (let i = 0; i < n; i++) {
    const u = i / Math.max(1, n - 1);
    const letras = Object.keys(VOGAIS) as Vogal[];
    const [a, b] = [letras[Math.floor(Math.random() * 5)]!, letras[Math.floor(Math.random() * 5)]!];
    const tom = (bravo ? 1.35 : 1.05) * (1 + Math.sin(i * 2.4) * 0.13) * (pergunta ? 0.92 + u * u * 0.45 : 1.1 - u * 0.22);
    const dura = cada * (0.72 + Math.random() * 0.45);
    cantar(s, m, v, { dura, forca: bravo ? 0.27 : 0.2, tom: [[0, tom], [0.5, tom * 1.07], [1, tom * 0.94]], boca: [[0, a], [1, b]] }, t);
    t += cada * (Math.random() < 0.16 ? 1.7 : 1);
  }
}

/** Corpo mole batendo em lata (`lata` 1) ou no chão (0): um baque surdo, com um "boing" quando a pessoa sai voando. */
export function baque(s: Saida, forca: number, lata: number, mola = false): void {
  const { c } = s;
  const t = c.currentTime;
  const m = mesa(s, 0.8);
  const f = c.createBufferSource();
  const filtro = c.createBiquadFilter();
  const g = c.createGain();
  f.buffer = s.ruido;
  filtro.type = 'lowpass';
  filtro.frequency.setValueAtTime(500 + lata * 900, t);
  filtro.frequency.exponentialRampToValueAtTime(110, t + 0.12);
  g.gain.setValueAtTime(0.75 * forca, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
  f.connect(filtro).connect(g).connect(m);
  f.start(t, Math.random());
  f.stop(t + 0.2);
  const tom = (de: number, ate: number, ganho: number, dura: number, tipo: OscillatorType, em = 0) => {
    const o = c.createOscillator();
    const og = c.createGain();
    o.type = tipo;
    o.frequency.setValueAtTime(de, t + em);
    o.frequency.exponentialRampToValueAtTime(ate, t + em + dura);
    og.gain.setValueAtTime(ganho, t + em);
    og.gain.exponentialRampToValueAtTime(0.001, t + em + dura);
    o.connect(og).connect(m);
    o.start(t + em);
    o.stop(t + em + dura + 0.02);
    return o;
  };
  tom(120, 46, 0.8 * forca, 0.2, 'sine');
  if (lata) tom(310, 180, 0.16 * forca * lata, 0.13, 'triangle');
  if (!mola) return;
  const o = tom(170, 460, 0.2, 0.6, 'triangle', 0.03);
  const lfo = c.createOscillator();
  const fundo = c.createGain();
  lfo.frequency.setValueAtTime(26, t);
  lfo.frequency.linearRampToValueAtTime(12, t + 0.6);
  fundo.gain.setValueAtTime(75, t);
  fundo.gain.linearRampToValueAtTime(12, t + 0.6);
  lfo.connect(fundo).connect(o.frequency);
  lfo.start(t);
  lfo.stop(t + 0.65);
}
