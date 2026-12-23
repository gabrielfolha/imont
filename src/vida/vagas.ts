import { type Quat, rumoDe } from '../fisica/matematica';
import { type Forma2, distancia } from '../pessoas/mente/plano';
import { encostados } from '../pessoas/mente/transito-perto';
import type { PecaVia } from '../real/formato';
import { type Vaga, VAGA, naVaga, vagasDaRua } from '../real/parados';
import { Pista } from '../real/vias';
import { type NaLinha, type P2, anguloEntre } from '../transito/linha';
import { type Bate, type Caixa, type Plano, caixaNoEixo, planejar } from '../transito/manobra';
import type { Veiculo } from '../transito/motorista';
import type { RedeViaria, Via } from '../transito/rede';

/** Um carro parado numa vaga: o ponto do chão é o do meio do entre-eixos. */
export interface CarroParado {
  ficha: string;
  cor: string;
  x: number;
  y: number;
  z: number;
  rot: Quat;
}

const MUDOU = 25;
/** De que distância de quem joga se guardam as vagas, em metros. */
const RAIO = 170;

/** O eixo de trás de um carro parado. */
export const eixoDeTras = (c: Pick<CarroParado, 'x' | 'z' | 'rot'>, v: Veiculo): NaLinha => {
  const rumo = rumoDe(c.rot);
  return { x: c.x - (Math.sin(rumo) * v.entreEixos) / 2, z: c.z - (Math.cos(rumo) * v.entreEixos) / 2, rumo };
};

/**
 * Quem está em cada vaga da rua. A conta de partida é a do mapa, a mesma de quem desenha os carros parados; aqui fica
 * só o que a vida mudou: quem foi embora e quem chegou.
 */
export class Vagas {
  lista: readonly Vaga[] = [];
  /** Nulo: o carro que o mapa deixava aqui foi embora. */
  readonly mudou = new Map<number, CarroParado | null>();
  /** Alguém já vem vindo para ela. */
  readonly reservadas = new Set<number>();
  /** Entradas de lote: ali ninguém para. */
  entradas: readonly { x: number; z: number }[] = [];
  /** Coisas que estão na rua e o mapa não sabe: o carro do jogador, o que alguém empurrou. */
  soltos: () => readonly Forma2[] = () => [];
  private readonly daPeca = new WeakMap<PecaVia, Vaga[]>();
  private olhou: { x: number; z: number; vias: readonly PecaVia[] | null } = { x: Infinity, z: 0, vias: null };
  private readonly porTrecho = new WeakMap<RedeViaria, Map<string, Via[]>>();

  constructor(readonly medidas: (ficha: string) => Veiculo) {}

  /** As vagas em volta de quem joga. */
  olhar(vias: readonly PecaVia[], x: number, z: number): void {
    if (vias === this.olhou.vias && Math.hypot(x - this.olhou.x, z - this.olhou.z) < MUDOU) return;
    this.olhou = { x, z, vias };
    const perto = vias.filter((v) => v.estacoes.some((e, i) => (i % 4 === 0 || i === v.estacoes.length - 1) && Math.hypot(e.x - x, e.z - z) < RAIO));
    this.lista = perto.flatMap((v) => {
      let l = this.daPeca.get(v);
      if (!l) this.daPeca.set(v, (l = vagasDaRua(v)));
      return l;
    });
  }

  em(v: Vaga): CarroParado | null {
    const m = this.mudou.get(v.id);
    return m === undefined ? v.parado : m;
  }

  /** Um ponto da vaga: `ao` metros para a frente do carro parado nela e `fora` para o lado da calçada, a partir da guia. */
  ponto(v: Vaga, ao: number, fora: number): P2 {
    const p = new Pista(v.via);
    const [x, , z] = p.em(v.s + ao * v.sentido, v.lado * (v.via.g + fora));
    return [x, z];
  }

  /** Onde ficaria um carro destas medidas. */
  lugar(v: Vaga, medidas: Veiculo): ReturnType<typeof naVaga> {
    return naVaga(v, medidas.largura);
  }

  forma(c: CarroParado): Caixa {
    const v = this.medidas(c.ficha);
    return caixaNoEixo(v, eixoDeTras(c, v));
  }

  livre(v: Vaga): boolean {
    if (this.em(v) || this.reservadas.has(v.id)) return false;
    const [x, z] = this.ponto(v, 0, -1);
    return this.entradas.every((e) => Math.hypot(e.x - x, e.z - z) > 6) && !this.soltos().some((f) => distancia(f, x, z).d < 2.2);
  }

  /** Quantas vagas há a menos de `raio` metros, e quantas têm carro. */
  contar(x: number, z: number, raio: number): { vagas: number; cheias: number } {
    let [vagas, cheias] = [0, 0];
    for (const v of this.lista) {
      const [px, pz] = [v.via.estacoes[0]!.x, v.via.estacoes[0]!.z];
      if (Math.hypot(px - x, pz - z) > raio) continue;
      vagas++;
      if (this.em(v)) cheias++;
    }
    return { vagas, cheias };
  }

  /** O que um carro que manobra nesta vaga não pode encostar: os vizinhos, a guia e o que estiver solto por ali. */
  estorva(v: Vaga): Bate {
    const formas: Forma2[] = [];
    for (const o of this.lista) {
      if (o.id === v.id || o.via.trecho !== v.via.trecho || o.lado !== v.lado || Math.abs(o.s - v.s) > VAGA.comprimento * 3) continue;
      const c = this.em(o);
      if (c) formas.push(this.forma(c));
    }
    const [x, z] = this.ponto(v, 0, 0);
    for (const f of this.soltos()) if (Math.hypot(f.x - x, f.z - z) < 20) formas.push(f);
    const p = new Pista(v.via);
    // a guia, em pedaços que acompanham a curva da rua: um palmo de lataria pode passar por cima dela
    const guia = [-9, -3, 3, 9].map((d): Forma2 => {
      const [a, b] = [p.em(v.s + d - 3, v.lado * (v.via.g + 0.65)), p.em(v.s + d + 3, v.lado * (v.via.g + 0.65))];
      return { tipo: 'caixa', x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, rumo: Math.atan2(b[0] - a[0], b[2] - a[2]), hx: 0.5, hz: 3.05 };
    });
    return (c) => formas.some((f) => Math.hypot(f.x - c.x, f.z - c.z) < 7 && encostados(c, f, 0.1)) || guia.some((f) => encostados(c, f, 0));
  }

  /** A faixa de carro que passa ao lado desta vaga, no sentido em que o carro dela olha. */
  faixa(v: Vaga, rede: RedeViaria): Via | null {
    let por = this.porTrecho.get(rede);
    if (!por) {
      this.porTrecho.set(rede, (por = new Map()));
      for (const via of rede.vias.values()) {
        if (via.passa) continue;
        const t = via.id.slice(0, via.id.indexOf(':'));
        (por.get(t) ?? por.set(t, []).get(t)!).push(via);
      }
    }
    const [x, z] = this.ponto(v, 0, -1);
    const [fx, fz] = this.ponto(v, 1, -1);
    const rumo = Math.atan2(fx - x, fz - z);
    let [melhor, menor]: [Via | null, number] = [null, 4.6];
    for (const via of por.get(String(v.via.trecho)) ?? []) {
      const { s, longe } = via.linha.achar(x, z);
      if (longe < 0.8 || longe > menor || s < 0.5 || s > via.linha.total - 0.5 || Math.abs(anguloEntre(via.linha.em(s).rumo, rumo)) > 0.4) continue;
      [melhor, menor] = [via, longe];
    }
    return melhor;
  }

  /** Como um carro destas medidas entra nesta vaga, vindo pela rua. */
  chegar(v: Vaga, medidas: Veiculo, rede: RedeViaria): { via: Via; plano: Plano } | null {
    const via = this.faixa(v, rede);
    const plano = via && planejar(medidas, eixoDeTras(this.lugar(v, medidas), medidas), via, this.estorva(v));
    return plano && { via: via!, plano };
  }

  /** Como o carro parado nesta vaga sai dela. */
  partir(v: Vaga, c: CarroParado, rede: RedeViaria): { via: Via; plano: Plano } | null {
    const via = this.faixa(v, rede);
    const medidas = this.medidas(c.ficha);
    const plano = via && planejar(medidas, eixoDeTras(c, medidas), via, this.estorva(v), true);
    return plano && { via: via!, plano };
  }
}
