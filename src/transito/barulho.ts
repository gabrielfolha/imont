import type { PerspectiveCamera } from 'three';
import { Ouvido } from '../som/ouvido';
import { TOQUE, buzina, freioDeAr, porta } from '../som/rua';
import type { Som } from '../som/som';
import { type Saida, resmungo } from '../som/vozes';
import type { Motorista } from './motorista';
import type { Transito } from './transito';

/** Quantos motores se ouvem ao mesmo tempo: os que chegam mais alto. */
const VOZES = 3;
/** Fim de cada marcha, em m/s. */
const MARCHAS = [4.2, 7.5, 11.5, 17];

interface Motor {
  dono: Motorista | null;
  ronco: OscillatorNode;
  meio: OscillatorNode;
  tampa: BiquadFilterNode;
  chia: GainNode;
  sai: GainNode;
  lado: StereoPannerNode;
}

/** Giro do motor de quem anda assim, em explosões por segundo. */
function giroDe(m: Motorista): number {
  const pesado = !!m.linha;
  let de = 0;
  for (const ate of MARCHAS) {
    if (m.v < ate) return (pesado ? 21 : 27) + ((m.v - de * 0.55) / (ate - de * 0.55)) * (pesado ? 38 : 68);
    de = ate;
  }
  return pesado ? 60 : 95;
}

/** Dá som ao trânsito: motores de quem está perto, buzina com o tom de cada carro e o ar do ônibus. */
export class BarulhoDoTransito {
  private readonly ouvido = new Ouvido();
  private readonly motores: Motor[] = [];
  private readonly faladas = new WeakSet<object>();
  /** O que cada ônibus fazia no quadro passado. */
  private readonly onibus = new Map<Motorista, { portas: number; v: number }>();

  constructor(private readonly transito: Transito, private readonly som: Som) {
    transito.ouvintes.add(({ tipo, quem }) => {
      const tom = quem.linha ? 262 : 330 + ((quem.id * 53) % 9) * 14;
      const toques = tipo === 'susto' || tipo === 'batida' ? TOQUE.bravo : tipo === 'esbarrão' || tipo === 'obrigado' ? TOQUE.leve : quem.preso > quem.jeito.paciencia * 2.5 ? TOQUE.insistente : TOQUE.leve;
      this.tocar(quem, tipo === 'obrigado' ? 0.35 : 0.55, (s) => buzina(s, { tom, toques }));
    });
  }

  private tocar(m: Motorista, volume: number, f: (s: Saida) => void): void {
    const { x, z } = m.pose;
    const o = this.ouvido.de(x, z);
    if (o) this.som.em(volume * o.volume, o.lado, f);
  }

  /** Uma vez por quadro, com a câmera no lugar. */
  atualizar(camera: PerspectiveCamera): void {
    this.ouvido.atualizar(camera);
    for (const m of this.transito.motoristas) {
      if (m.linha) this.ar(m, m.linha.portas);
      const { fala } = m;
      if (!fala || this.faladas.has(fala)) continue;
      this.faladas.add(fala);
      this.tocar(m, 0.8, (s) => resmungo(s, m.voz, fala.texto, true));
    }
    this.motorDePerto();
  }

  private ar(m: Motorista, portas: number): void {
    const antes = this.onibus.get(m) ?? { portas, v: m.v };
    if (portas > 0 && antes.portas === 0) this.tocar(m, 0.8, (s) => porta(s, true));
    if (portas < 1 && antes.portas === 1) this.tocar(m, 0.8, (s) => porta(s, false));
    if (m.v < 0.05 && antes.v >= 0.05) this.tocar(m, 0.6, freioDeAr);
    this.onibus.set(m, { portas, v: m.v });
  }

  private motorDePerto(): void {
    const s = this.som.saida;
    if (!s) return;
    while (this.motores.length < VOZES) this.motores.push(ligar(s));
    const t = s.c.currentTime;
    const perto = this.transito.motoristas
      .filter((m) => this.transito.naRua(m) && !m.vazio)
      .map((m) => ({ m, o: this.ouvido.de(m.pose.x, m.pose.z)! }))
      .sort((a, b) => b.o.volume - a.o.volume)
      .slice(0, VOZES);
    // cada motor continua na mesma voz, para o som não pular de um carro para outro
    for (const v of this.motores) if (!perto.some((p) => p.m === v.dono)) v.dono = null;
    for (const p of perto) if (!this.motores.some((v) => v.dono === p.m)) this.motores.find((v) => !v.dono)!.dono = p.m;
    for (const v of this.motores) {
      const p = perto.find((q) => q.m === v.dono);
      const forca = p ? p.o.volume * (p.m.linha ? 0.34 : 0.17) * (0.55 + 0.45 * Math.max(0, Math.min(1, p.m.a))) : 0;
      v.sai.gain.setTargetAtTime(forca, t, 0.12);
      if (!p) continue;
      const giro = giroDe(p.m);
      v.ronco.frequency.setTargetAtTime(giro, t, 0.09);
      v.meio.frequency.setTargetAtTime(giro / 2, t, 0.09);
      v.tampa.frequency.setTargetAtTime(170 + giro * 5 + Math.max(0, p.m.a) * 160, t, 0.12);
      v.chia.gain.setTargetAtTime(Math.min(0.9, p.m.v * 0.07), t, 0.12);
      v.lado.pan.setTargetAtTime(p.o.lado, t, 0.08);
    }
  }
}

function ligar({ c, destino, ruido }: Saida): Motor {
  const [ronco, meio] = [c.createOscillator(), c.createOscillator()];
  const tampa = c.createBiquadFilter();
  const chia = c.createGain();
  const sai = c.createGain();
  const lado = c.createStereoPanner();
  ronco.type = 'sawtooth';
  meio.type = 'triangle';
  tampa.type = 'lowpass';
  chia.gain.value = sai.gain.value = 0;
  ronco.connect(tampa);
  meio.connect(tampa);
  const f = c.createBufferSource();
  const chao = c.createBiquadFilter();
  f.buffer = ruido;
  f.loop = true;
  chao.type = 'bandpass';
  chao.frequency.value = 620;
  chao.Q.value = 0.6;
  f.connect(chao).connect(chia).connect(sai);
  tampa.connect(sai).connect(lado).connect(destino);
  for (const o of [ronco, meio, f]) o.start();
  return { dono: null, ronco, meio, tampa, chia, sai, lado };
}
