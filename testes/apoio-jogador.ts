import type { CarroVisto } from '../src/pessoas/mente/transito-perto';
import type { P2 } from '../src/transito/linha';
import type { Motorista } from '../src/transito/motorista';
import type { Via } from '../src/transito/rede';
import { PASSO_RUA, type Transito } from '../src/transito/transito';
import { caixa, encostam } from './apoio-transito';

/** Segundos parado, sem contar os do sinal fechado nem os de quem espera outro manobrar, a partir dos quais alguém mofa. */
export const MOFA = 45;

/** Quanto tempo cada um fica parado sem ser pelo sinal. */
export class Relogio {
  readonly problemas: string[] = [];
  pior = 0;
  private readonly ha = new Map<Motorista, number>();

  constructor(private readonly t: Transito) {}

  olhar(): void {
    const { t } = this;
    for (const m of t.motoristas) {
      if (!t.naRua(m) || m.naVaga || m.v > 0.1) {
        this.ha.set(m, 0);
        continue;
      }
      const passa = m.rota.find((q) => q.via.passa && q.ini > m.s - 1);
      const cor = passa ? t.cor(passa.via) : null;
      const n = (this.ha.get(m) ?? 0) + (m.comRazao || (cor && cor !== 'verde') ? 0 : PASSO_RUA);
      if (n > MOFA && (this.ha.get(m) ?? 0) <= MOFA) this.problemas.push(`${m.id} em ${m.trecho(m.s).via.id} (${m.pose.x.toFixed(0)}, ${m.pose.z.toFixed(0)}) aos ${t.tempo.toFixed(0)} s, preso ${m.preso.toFixed(0)} vez ${m.naVez.toFixed(0)}${m.solto ? ' solto' : ''}${m.manobra ? ' manobra' : ''}${m.cedeu ? ' cedeu' : ''}`);
      this.ha.set(m, n);
      this.pior = Math.max(this.pior, n);
    }
  }
}

/** Um carro de quem joga que segue uma linha e para quando há alguém a menos de tantos metros da frente dele. */
export class QuemJoga {
  s = 0;
  v = 0;
  parado = 0;
  pior = 0;
  voltas = 0;
  noSinal = false;
  /** Os sinais do caminho dele: em que metro fica cada um, e a passagem que ele libera. */
  sinais: readonly { s: number; via: Via }[] = [];
  constructor(private readonly t: Transito, private readonly linha: readonly P2[], private readonly veloz = 4.5, private readonly espaco = 1.6) {}

  em(s: number): { x: number; z: number; rumo: number } {
    let resta = s;
    for (let i = 1; ; i++) {
      const [a, b] = [this.linha[i - 1]!, this.linha[i]!];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (resta <= l || i === this.linha.length - 1) return { x: a[0] + ((b[0] - a[0]) * resta) / l, z: a[1] + ((b[1] - a[1]) * resta) / l, rumo: Math.atan2(b[0] - a[0], b[1] - a[1]) };
      resta -= l;
    }
  }

  get total(): number {
    return this.linha.reduce((s, p, i) => (i ? s + Math.hypot(p[0] - this.linha[i - 1]![0], p[1] - this.linha[i - 1]![1]) : 0), 0);
  }

  private forma(s: number): CarroVisto['forma'] {
    // o rumo de um carro é o da reta entre os dois eixos
    const [f, t] = [this.em(s + 1.25), this.em(Math.max(0, s - 1.25))];
    return { tipo: 'caixa', x: (f.x + t.x) / 2, z: (f.z + t.z) / 2, rumo: Math.atan2(f.x - t.x, f.z - t.z), hx: 0.87, hz: 2.05 };
  }

  get visto(): CarroVisto {
    const forma = this.forma(this.s);
    return { forma, vx: Math.sin(forma.rumo) * this.v, vz: Math.cos(forma.rumo) * this.v };
  }

  passo(): void {
    const carros = this.t.motoristas.filter((m) => this.t.naRua(m)).map(caixa);
    // quanto precisa para parar, e os sinais fechados até lá
    const ate = this.espaco + (this.v * this.v) / 6;
    const palmos = [0.5, 1, ...Array.from({ length: Math.ceil(ate / 1.2) }, (_, i) => Math.min(ate, this.espaco + i * 1.2))];
    const fechado = this.sinais.some((q) => q.s > this.s + 1.5 && q.s < this.s + 3 + ate && this.t.cor(q.via) !== 'verde');
    const livre = !fechado && palmos.every((d) => !carros.some((c) => encostam(this.forma(this.s + d), c)));
    this.noSinal = fechado;
    this.v = livre ? Math.min(this.veloz, this.v + 1.5 * PASSO_RUA) : Math.max(0, this.v - 5 * PASSO_RUA);
    this.s += this.v * PASSO_RUA;
    this.parado = this.v < 0.1 && !fechado ? this.parado + PASSO_RUA : this.v < 0.1 ? this.parado : 0;
    this.pior = Math.max(this.pior, this.parado);
    if (this.s < this.total - 1.3) return;
    this.s = this.v = 0;
    this.voltas++;
  }
}

/** O que a física faz com o carro em que encostaram: fica solto até passar o susto, e depois tenta voltar à faixa. */
export function encostar(t: Transito, m: Motorista): () => void {
  t.soltar(m, { ...m.pose, vx: 0, vz: 0 });
  let ha = 0;
  return () => {
    ha += PASSO_RUA;
    if (!m.solto || ha < 6 || Math.floor(ha * 2) === Math.floor((ha - PASSO_RUA) * 2)) return;
    const { x, z, rumo } = m.solto;
    const { comprimento, balanco, entreEixos } = m.veiculo;
    const eixo = (d: number): P2 => [x + Math.sin(rumo) * d, z + Math.cos(rumo) * d];
    t.retomar(m, eixo(comprimento / 2 - balanco), eixo(comprimento / 2 - balanco - entreEixos));
  };
}

export const daGente = (t: Transito, jogador: readonly CarroVisto[]) => [
  ...jogador.map((c) => ({ ...c, jogador: true })),
  ...t.motoristas.filter((m) => m.solto).map((m) => ({ forma: caixa(m), vx: 0, vz: 0, jogador: false, quem: m })),
];
