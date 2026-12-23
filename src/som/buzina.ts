import type { Saida } from './vozes';

/** Dois tons juntos, como a buzina de um carro: um toque curto ou, de gente brava, dois e um comprido. */
export function buzina({ c, destino, volume, lado }: Saida, brava: boolean): void {
  const g = c.createGain();
  const filtro = c.createBiquadFilter();
  const p = c.createStereoPanner();
  filtro.type = 'lowpass';
  filtro.frequency.value = 2600;
  p.pan.value = lado;
  g.gain.value = 0;
  g.connect(filtro).connect(p).connect(destino);
  const inicio = c.currentTime + 0.02;
  let t = inicio;
  for (const dura of brava ? [0.16, 0.16, 0.9] : [0.22]) {
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.16 * volume, t + 0.012);
    g.gain.setValueAtTime(0.16 * volume, t + dura);
    g.gain.linearRampToValueAtTime(0, t + dura + 0.03);
    t += dura + 0.12;
  }
  for (const tom of [405, 508]) {
    const o = c.createOscillator();
    o.type = 'sawtooth';
    o.frequency.value = tom;
    o.connect(g);
    o.start(inicio);
    o.stop(t);
    o.onended = () => p.disconnect();
  }
}
