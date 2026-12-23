import type { NomeObjeto } from '../mapa/objetos';
import type { Impacto } from '../quebra/quebra';
import type { Materia } from '../quebra/reacoes';

/** O que se ouve de uma batida. */
export interface Pancada extends Pick<Impacto, 'materia' | 'efeito' | 'velocidade' | 'energia'> {
  nome: NomeObjeto;
  /** Foi um carro que bateu: a lataria dele soa junto. */
  lataria: boolean;
}

/** Onde os sons desta batida saem, e com que força. */
interface Mesa {
  c: AudioContext;
  saida: AudioNode;
  /** Chiado pronto, de onde sai todo estalo. */
  ruido: AudioBuffer;
}

type Tipo = BiquadFilterType;
const acaso = (a: number, b: number) => a + Math.random() * (b - a);

/** Um pedaço de ruído filtrado que nasce forte e some. Com `ate`, o filtro desliza. */
function chiado({ c, saida, ruido }: Mesa, espera: number, tipo: Tipo, de: number, q: number, ganho: number, dura: number, ate = de): void {
  const t = c.currentTime + espera;
  const f = c.createBufferSource();
  f.buffer = ruido;
  f.loop = true;
  const filtro = c.createBiquadFilter();
  filtro.type = tipo;
  filtro.Q.value = q;
  filtro.frequency.setValueAtTime(de, t);
  filtro.frequency.exponentialRampToValueAtTime(ate, t + dura);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(ganho, t + Math.min(0.004, dura / 4));
  g.gain.exponentialRampToValueAtTime(0.0006, t + dura);
  f.connect(filtro).connect(g).connect(saida);
  f.start(t, Math.random());
  f.stop(t + dura + 0.02);
}

/** Uma nota que cai de `de` para `ate` e some: o corpo da pancada. */
function nota({ c, saida }: Mesa, espera: number, tipo: OscillatorType, de: number, ate: number, ganho: number, dura: number): void {
  const t = c.currentTime + espera;
  const o = c.createOscillator();
  o.type = tipo;
  o.frequency.setValueAtTime(de, t);
  o.frequency.exponentialRampToValueAtTime(ate, t + dura * 0.7);
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(ganho, t + 0.003);
  g.gain.exponentialRampToValueAtTime(0.0006, t + dura);
  o.connect(g).connect(saida);
  o.start(t);
  o.stop(t + dura + 0.02);
}

/** Cacos caindo depois da pancada. */
function cacos(m: Mesa, quantos: number, agudo: number, ganho: number, dura: number): void {
  for (let k = 0; k < quantos; k++) chiado(m, 0.05 + Math.random() ** 1.6 * dura, 'bandpass', agudo * acaso(0.6, 1.6), 5, ganho * acaso(0.3, 1), acaso(0.015, 0.04));
}

/** Chapa e cano soam em notas que não combinam entre si. `f` é a mais grave. */
function sino(m: Mesa, f: number, ganho: number, dura: number): void {
  for (const [razao, forca, resto] of [[1, 1, 1], [2.74, 0.6, 0.62], [5.36, 0.34, 0.38], [8.9, 0.16, 0.2]] as const) nota(m, 0, 'sine', f * razao * acaso(0.985, 1.015), f * razao * 0.995, ganho * forca, dura * resto);
}

/** Nota mais grave de cada coisa de metal, em Hz. */
const TOM_METAL: Partial<Record<NomeObjeto, number>> = { placa: 410, lixeira: 235, portao: 118, grade: 290, banca: 150, cacamba: 92 };

const SONS: Record<Materia, (m: Mesa, forca: number, i: Pancada) => void> = {
  madeira(m, f, i) {
    chiado(m, 0, 'bandpass', 1300, 1.4, 0.7 * f, 0.06, 500);
    nota(m, 0, 'triangle', 190, 90, 0.5 * f, 0.12);
    if (i.efeito === 'baque' && i.nome === 'arvore') {
      nota(m, 0, 'sine', 78, 40, 0.8 * f, 0.34);
      chiado(m, 0, 'highpass', 2600, 0.4, 0.3 * f, 0.7);
    }
    if (i.nome !== 'arvore' || i.efeito === 'aguenta' || i.efeito === 'baque') return;
    // folhas chacoalhando
    chiado(m, 0.02, 'highpass', 3200, 0.5, 0.16 * f, i.efeito === 'solta' ? 1.6 : 0.7);
    if (i.efeito === 'balanca') return;
    // fibras rasgando, uma atrás da outra
    const fibras = i.efeito === 'solta' ? 13 : 5;
    for (let k = 0; k < fibras; k++) chiado(m, 0.02 + (k / fibras) ** 1.5 * 0.7 + acaso(0, 0.03), 'bandpass', acaso(800, 2600), 2.2, 0.75 * f * acaso(0.35, 1), acaso(0.02, 0.05), 420);
  },
  metal(m, f, i) {
    const tom = (TOM_METAL[i.nome] ?? 260) * acaso(0.94, 1.06);
    chiado(m, 0, 'highpass', 2200, 0.7, 0.45 * f, 0.035);
    sino(m, tom, 0.26 * f, i.efeito === 'baque' ? 0.35 : 0.75);
    if (i.nome === 'portao') chiado(m, 0.01, 'bandpass', 320, 1.1, 0.7 * f, 0.4, 160);
    if (i.efeito === 'cede') chiado(m, 0.03, 'bandpass', 900, 9, 0.35 * f, 0.3, 480);
  },
  plastico(m, f, i) {
    nota(m, 0, 'triangle', i.nome === 'cone' ? 360 : 230, 130, 0.55 * f, 0.07);
    chiado(m, 0, 'bandpass', i.nome === 'saco' ? 420 : 900, 0.9, 0.55 * f, i.nome === 'saco' ? 0.14 : 0.05);
  },
  concreto(m, f, i) {
    nota(m, 0, 'sine', 92, 36, 0.9 * f, 0.32);
    chiado(m, 0, 'lowpass', 1500, 0.6, 0.8 * f, 0.24, 190);
    if (i.efeito === 'cede' || i.efeito === 'solta') {
      cacos(m, i.efeito === 'solta' ? 26 : 12, 2600, 0.4 * f, i.efeito === 'solta' ? 1.1 : 0.5);
      chiado(m, 0.02, 'bandpass', 620, 1.6, 0.8 * f, 0.13, 240);
    }
    if (i.nome === 'poste' && i.efeito !== 'aguenta' && i.efeito !== 'baque') zumbido(m, 0.14 * f, i.efeito === 'balanca' ? 0.5 : 1.3);
    if (i.nome === 'poste' && i.efeito === 'baque') nota(m, 0, 'sine', 58, 28, f, 0.6);
  },
  reboco(m, f) {
    nota(m, 0, 'sine', 105, 46, 0.7 * f, 0.22);
    chiado(m, 0, 'lowpass', 1900, 0.6, 0.65 * f, 0.18, 260);
    cacos(m, Math.round(9 * f), 3000, 0.3 * f, 0.6);
  },
  barro(m, f, i) {
    chiado(m, 0, 'bandpass', 2300, 1.3, 0.6 * f, 0.05);
    for (const n of [910, 1720]) nota(m, 0, 'sine', n * acaso(0.95, 1.05), n * 0.98, 0.2 * f, 0.09);
    if (i.efeito === 'solta') cacos(m, 12, 2800, 0.35 * f, 0.5);
  },
  lataria(m, f) {
    chiado(m, 0, 'lowpass', 900 + f * 2200, 0.7, 0.55 * f, 0.24, 140);
    nota(m, 0, 'sine', 110, 48, 0.5 * f, 0.2);
    sino(m, 170, 0.07 * f, 0.3);
  },
};

/** Fio encostando: zumbido de 60 Hz cortado aos trancos. */
function zumbido({ c, saida }: Mesa, ganho: number, dura: number): void {
  const t = c.currentTime + 0.05;
  const o = c.createOscillator();
  o.type = 'sawtooth';
  o.frequency.value = 120;
  const filtro = c.createBiquadFilter();
  filtro.type = 'highpass';
  filtro.frequency.value = 900;
  const g = c.createGain();
  g.gain.setValueAtTime(0, t);
  for (let e = 0; e < dura; e += acaso(0.03, 0.12)) g.gain.setValueAtTime(Math.random() < 0.5 ? ganho * (1 - e / dura) : 0, t + e);
  g.gain.setValueAtTime(0, t + dura);
  o.connect(filtro).connect(g).connect(saida);
  o.start(t);
  o.stop(t + dura + 0.02);
}

/** Toca a batida, mais baixa quanto mais longe do ouvido, em metros. */
export function tocarPancada(m: Mesa, i: Pancada, distancia: number): void {
  const forca = Math.min(1, 0.16 + (i.velocidade / 9) ** 0.7) * (i.efeito === 'baque' ? 0.6 : 1) / (1 + Math.max(0, distancia - 4) / 9);
  if (forca < 0.03) return;
  // carro contra coisa pesada: a pancada da própria lataria vem junto
  if (i.lataria && i.efeito !== 'baque' && i.materia !== 'lataria' && i.energia > 300) SONS.lataria(m, forca * Math.min(0.9, i.energia / 6000 + 0.25), i);
  SONS[i.materia](m, forca, i);
}
