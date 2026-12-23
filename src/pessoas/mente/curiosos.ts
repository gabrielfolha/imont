import { frase } from '../falas';
import type { Pessoa, TipoEvento } from './pessoa';
import { type Forma2, distancia } from './plano';
import { type Passeio, type RedeAPe, passeiosPerto } from './rede';
import { type CarroVisto, areaDaFaixa, velocidade } from './transito-perto';

/** Segundos parado até o povo reparar, e até alguém achar que merece foto. */
const REPARA = 2.5;
const RENDE_FOTO = 5;
const PERTO = 5;
/** Quem já reparou só torna a reparar depois disto, se passar ali de novo. */
const ESQUECE = 50;

/** Um carro parado onde se anda a pé. */
interface Caso {
  carro: CarroVisto;
  onde: 'faixa' | 'naCalcada' | null;
  ha: number;
  /** Quem já reparou, e com o carro ali há quantos segundos. */
  viram: Map<Pessoa, number>;
  fotos: number;
  /** Segundos até outra pessoa comentar: a rua não fala toda ao mesmo tempo. */
  calados: number;
}

/** Quem passa pelo carro largado na calçada ou na faixa: olha, comenta, e um deles tira foto. O desvio é de cada pessoa. */
export class Curiosos {
  private casos: Caso[] = [];
  private faixas: readonly Forma2[] = [];

  constructor(private rede: RedeAPe, private readonly avisar: (tipo: TipoEvento, quem: Pessoa, carro: CarroVisto) => void) {
    this.trocarRede(rede);
  }

  trocarRede(rede: RedeAPe): void {
    this.rede = rede;
    this.faixas = rede.travessias.map((t) => areaDaFaixa(t, -0.25));
  }

  passo(dt: number, gente: Iterable<Pessoa>, carros: readonly CarroVisto[]): void {
    const antes = this.casos;
    this.casos = [];
    for (const carro of carros) {
      if (velocidade(carro) > 0.25) continue;
      const { x, z } = carro.forma;
      const caso = antes.find((c) => Math.hypot(c.carro.forma.x - x, c.carro.forma.z - z) < 0.4) ?? { carro, onde: this.ondeParou(carro), ha: 0, viram: new Map(), fotos: 0, calados: 0 };
      caso.carro = carro;
      caso.ha += dt;
      caso.calados -= dt;
      this.casos.push(caso);
      if (caso.onde && caso.ha > REPARA) for (const p of gente) this.reparar(caso, caso.onde, p);
    }
  }

  /** O carro ocupa a faixa, ou um pedaço da calçada que faz falta? */
  private ondeParou({ forma: f }: CarroVisto): Caso['onde'] {
    const [s, c] = [Math.sin(f.rumo), Math.cos(f.rumo)];
    const faixas = this.faixas.filter((q) => Math.hypot(q.x - f.x, q.z - f.z) < 14);
    const passeios = [...passeiosPerto(this.rede, f.x, f.z, f.hz + 3)];
    let calcada = 0;
    for (let i = -2; i <= 2; i++) {
      for (const l of [-0.9, 0, 0.9]) {
        const [x, z] = [f.x + (s * f.hz * i) / 2 + c * f.hx * l, f.z + (c * f.hz * i) / 2 - s * f.hx * l];
        if (faixas.some((q) => distancia(q, x, z).d < 0)) return 'faixa';
        if (this.naCalcada(passeios, x, z)) calcada++;
      }
    }
    return calcada >= 2 ? 'naCalcada' : null;
  }

  private naCalcada(passeios: readonly Passeio[], x: number, z: number): boolean {
    return passeios.some(({ pontos, largura }) => pontos.some((b, i) => {
      const a = pontos[i - 1];
      if (!a) return false;
      const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
      const u = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[2]) * dz) / (dx * dx + dz * dz || 1)));
      return Math.hypot(x - a[0] - dx * u, z - a[2] - dz * u) < largura / 2 - 0.15;
    }));
  }

  private reparar(caso: Caso, onde: NonNullable<Caso['onde']>, p: Pessoa): void {
    const { forma } = caso.carro;
    if (Math.hypot(p.x - forma.x, p.z - forma.z) > PERTO + forma.hz || caso.ha - (caso.viram.get(p) ?? -Infinity) < ESQUECE) return;
    if (p.caida || p.guia !== 'mente' || p.parada || p.esperando || p.gesticulando || p.fala || p.manca > 0) return;
    const { d, nx, nz } = distancia(forma, p.x, p.z);
    if (d > PERTO) return;
    caso.viram.set(p, caso.ha);
    const atravessando = !!p.trajeto?.trecho(p.s).travessia;
    const sorte = p.sorte();
    if (!atravessando && d > 1.3 && caso.ha > RENDE_FOTO && caso.ha > caso.fotos * 40 && sorte < 0.55) {
      caso.fotos++;
      caso.calados = 5;
      p.distraida = false;
      p.ficar(5.2, null, Math.atan2(-nx, -nz));
      p.fazer('foto');
      p.reparar(caso.carro, 5);
      p.dizer(frase('foto', p.sorte), 3.6);
      this.avisar('fotografou', p, caso.carro);
      return;
    }
    p.reparar(caso.carro, 1.6 + sorte);
    if (caso.calados > 0 || sorte > 0.8) return;
    caso.calados = 3 + p.sorte() * 3;
    p.dizer(frase(onde, p.sorte));
    p.humor = -0.6;
    // metade para e abre os braços; a outra resmunga andando
    if (!atravessando && p.sorte() < 0.5) p.fazer('reclamar');
    this.avisar('reclamou', p, caso.carro);
  }
}
