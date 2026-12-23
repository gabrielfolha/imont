import type { Motorista } from './motorista';
import type { RedeViaria } from './rede';

/** Segundos para as portas abrirem ou fecharem. */
const PORTA = 1.1;
/** Quanto encosta na guia no ponto, em metros. */
const ENCOSTA = 0.45;

/** Uma linha de ônibus: as ruas que faz, sempre as mesmas, e a parada em cada ponto delas. */
export class LinhaDeOnibus {
  /** De 0 (fechadas) a 1. */
  portas = 0;
  seta: -1 | 0 | 1 = 0;
  /** Segundos que ainda fica no ponto, com as portas abertas. */
  private espera = 0;
  private parado: 'não' | 'abrindo' | 'aberto' | 'fechando' = 'não';
  /** O último ponto em que parou, pelo metro da viagem. */
  private atendido = -Infinity;
  /** Quantos segundos quem sobe e desce ainda precisa das portas abertas. */
  segura: () => boolean = () => false;

  constructor(readonly vias: readonly string[], private readonly sorte: () => number) {}

  /** Está parado no ponto com as portas abertas de vez. */
  get aberto(): boolean {
    return this.parado === 'aberto';
  }

  /** No cruzamento, a passagem que leva à próxima rua da linha. */
  escolher(depois: readonly string[], rede: RedeViaria): string | undefined {
    return depois.find((id) => this.vias.includes(id) || rede.vias.get(id)!.depois.some((d) => this.vias.includes(d)));
  }

  /** Metros até onde precisa parar no ponto, ou nulo se não há ponto à frente. */
  passo(m: Motorista, rede: RedeViaria, dt: number): number | null {
    // voltou ao começo da linha: os metros recomeçam
    if (m.s < this.atendido - 5) this.atendido = -Infinity;
    let falta: number | null = null;
    let ali = 0;
    for (const { via, ini } of m.rota) {
      const s = rede.pontos?.get(via.id);
      if (s === undefined || ini + s < m.s - 1.5 || Math.abs(ini + s - this.atendido) < 3) continue;
      [falta, ali] = [ini + s - m.s, ini + s];
      break;
    }
    if (falta === null) {
      this.seta = m.lado < -0.1 ? 1 : 0;
      return null;
    }
    m.querLado = falta < 16 ? -ENCOSTA : 0;
    this.seta = falta < 30 ? -1 : 0;
    if (this.parado === 'não' && m.v < 0.05 && falta < 1.2) this.parado = 'abrindo';
    if (this.parado === 'abrindo' && (this.portas = Math.min(1, this.portas + dt / PORTA)) === 1) {
      this.parado = 'aberto';
      this.espera = 5 + this.sorte() * 4;
    } else if (this.parado === 'aberto' && (this.espera -= dt) <= 0 && !(this.segura() && this.espera > -14)) this.parado = 'fechando';
    else if (this.parado === 'fechando' && (this.portas = Math.max(0, this.portas - dt / PORTA)) === 0) {
      this.parado = 'não';
      this.atendido = ali;
      m.querLado = 0;
      return null;
    }
    return Math.max(0.05, falta);
  }
}
