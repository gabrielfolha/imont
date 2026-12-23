import type { Saida } from './vozes';

/** Uma nota que nasce batida e some sozinha. */
function nota({ c, destino, volume, lado }: Saida, tom: number, espera: number, dura: number, forca: number, onda: OscillatorType): void {
  const t = c.currentTime + espera;
  const o = c.createOscillator();
  const g = c.createGain();
  const p = c.createStereoPanner();
  o.type = onda;
  o.frequency.value = tom;
  p.pan.value = lado;
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(forca * volume, t + 0.006);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dura);
  o.connect(g).connect(p).connect(destino);
  o.onended = () => p.disconnect();
  o.start(t);
  o.stop(t + dura + 0.02);
}

/** O alarme que destrava: dois bipes curtos. */
export function alarme(s: Saida): void {
  for (const espera of [0, 0.48]) nota(s, 2050, espera, 0.11, 0.16, 'square');
}

/** Moedas caindo no bolso: quanto mais, mais tilintam. */
export function moedas(s: Saida, valor: number): void {
  const n = Math.min(9, 2 + Math.round(valor / 2));
  for (let i = 0; i < n; i++) {
    const tom = 2300 + ((i * 617) % 1100);
    nota(s, tom, i * 0.07, 0.3, 0.14, 'sine');
    nota(s, tom * 1.52, i * 0.07 + 0.004, 0.16, 0.07, 'sine');
  }
}
