/** Os sons curtos da rua, por código: buzina, porta de ônibus e celular tirando foto. */
import { type Saida, mesa } from './vozes';

export interface Buzina {
  /** Nota mais grave das duas cornetas, em Hz. */
  tom: number;
  /** Toques em sequência: [começo, duração], em segundos. */
  toques: readonly (readonly [number, number])[];
}

/** Um toquinho de "ô, abriu", e a mão pesada de quem levou susto ou cansou. */
export const TOQUE = { leve: [[0, 0.13], [0.2, 0.16]], bravo: [[0, 0.75]], insistente: [[0, 0.3], [0.38, 0.3], [0.78, 0.95]] } as const;

export function buzina(s: Saida, { tom, toques }: Buzina): void {
  const { c } = s;
  const fim = Math.max(...toques.map(([a, d]) => a + d));
  const m = mesa(s, fim + 0.1);
  const boca = c.createBiquadFilter();
  boca.type = 'bandpass';
  boca.frequency.value = 1500;
  boca.Q.value = 0.55;
  boca.connect(m);
  // duas cornetas em terça, como nos carros de verdade
  for (const [nota, ganho] of [[tom, 0.3], [tom * 1.26, 0.26]] as const) {
    const g = c.createGain();
    g.gain.value = 0;
    g.connect(boca);
    for (const [k, forca] of [[1, 1], [2.003, 0.45]] as const) {
      const o = c.createOscillator();
      const og = c.createGain();
      o.type = 'sawtooth';
      o.frequency.value = nota * k;
      og.gain.value = forca;
      o.connect(og).connect(g);
      o.start();
      o.stop(c.currentTime + fim + 0.1);
    }
    for (const [ini, dura] of toques) {
      const t = c.currentTime + ini;
      g.gain.setTargetAtTime(ganho, t, 0.006);
      g.gain.setTargetAtTime(0, t + dura, 0.018);
    }
  }
}

/** Um sopro de ruído num tom, subindo e sumindo. */
function sopro(s: Saida, de: number, ate: number, q: number, dura: number, ganho: number, em = 0): void {
  const { c } = s;
  const m = mesa(s, em + dura);
  const f = c.createBufferSource();
  const filtro = c.createBiquadFilter();
  const g = c.createGain();
  const t = c.currentTime + em;
  f.buffer = s.ruido;
  f.loop = true;
  filtro.type = 'bandpass';
  filtro.Q.value = q;
  filtro.frequency.setValueAtTime(de, t);
  filtro.frequency.exponentialRampToValueAtTime(ate, t + dura);
  g.gain.setValueAtTime(0.0001, c.currentTime);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(ganho, t + Math.min(0.05, dura * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0008, t + dura);
  f.connect(filtro).connect(g).connect(m);
  f.start(t, Math.random());
  f.stop(t + dura + 0.02);
}

/** O ar da porta do ônibus: abre com um suspiro comprido, fecha com um curto e a batida da borracha. */
export function porta(s: Saida, abre: boolean): void {
  if (abre) return sopro(s, 2600, 900, 0.8, 0.75, 0.6);
  sopro(s, 1500, 3200, 0.9, 0.4, 0.4);
  sopro(s, 420, 160, 1.2, 0.16, 0.9, 0.9);
}

/** O freio de ar solta a pressão quando o ônibus para. */
export const freioDeAr = (s: Saida): void => sopro(s, 5200, 2600, 0.7, 0.34, 0.5);

/** O tique-taque do celular tirando foto. */
export function clique(s: Saida): void {
  sopro(s, 3400, 2600, 2.5, 0.035, 0.8);
  sopro(s, 2300, 1700, 2.5, 0.05, 0.7, 0.075);
}
