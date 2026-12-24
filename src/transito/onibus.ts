import type { Motorista } from './motorista';
import type { RedeViaria } from './rede';

/** Segundos para as portas abrirem ou fecharem. */
const PORTA = 1.1;
/** Folga até a guia, parado no ponto, em metros. */
const GUIA = 0.3;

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

  /** `linhas` são as voltas que pode fazer: cada vez que entra na rua, faz a que passa mais perto de quem joga. */
  constructor(private linhas: readonly (readonly string[])[], private readonly sorte: () => number) {
    this.vias = linhas[0] ?? [];
  }

  /** As ruas em volta mudaram. A volta de agora vale até ele sair da rua. */
  trocar(linhas: readonly (readonly string[])[], rede: RedeViaria): void {
    this.linhas = linhas;
    this.escolhida = { x: Infinity, z: 0 };
    this.inteira = this.vias.every((v) => rede.vias.has(v));
  }

  /** Todas as ruas da volta ainda existem. */
  inteira = true;

  /** As ruas da volta de agora. */
  vias: readonly string[];
  /** De onde se escolheu a volta da última vez. */
  private escolhida = { x: Infinity, z: 0 };

  /** Antes de entrar na rua: a volta que passa mais perto deste ponto. */
  escolherVolta(rede: RedeViaria, { x, z }: { x: number; z: number }): void {
    if (Math.hypot(x - this.escolhida.x, z - this.escolhida.z) < 30) return;
    this.escolhida = { x, z };
    const longe = (vias: readonly string[]) => Math.min(...vias.map((v) => rede.vias.get(v)!.linha.achar(x, z).longe));
    const nova = this.linhas.reduce<readonly string[]>((a, b) => (!a.length || longe(b) < longe(a) - 1 ? b : a), []);
    this.inteira = true;
    // a mesma de antes: quem espera nos pontos continua esperando
    if (nova.length !== this.vias.length || nova.some((v, i) => v !== this.vias[i])) this.vias = nova;
  }

  /** Está parado no ponto com as portas abertas de vez. */
  get aberto(): boolean {
    return this.parado === 'aberto';
  }

  /** No cruzamento, a passagem que leva à próxima rua da linha. */
  escolher(depois: readonly string[], rede: RedeViaria): string | undefined {
    return depois.find((id) => this.vias.includes(id) || rede.vias.get(id)!.depois.some((d) => this.vias.includes(d)));
  }

  /** Numa rua estreita ele vai um palmo para o lado livre, longe dos carros parados. */
  private aperto(m: Motorista): number {
    const { livre, aoLado } = m.trecho(m.s + 4).via;
    if (!livre) return 0;
    // com outra faixa no mesmo sentido, o palmo é de quem vem nela
    const palmo = aoLado?.mesmoSentido ? 0.16 : 0.35;
    const falta = (d: number) => Math.max(0, m.veiculo.largura / 2 + 0.12 - d);
    return Math.max(-palmo, Math.min(palmo, falta(livre.direita) - falta(livre.esquerda)));
  }

  /** Metros até onde precisa parar no ponto, ou nulo se não há ponto à frente. */
  passo(m: Motorista, rede: RedeViaria, dt: number): number | null {
    // voltou ao começo da linha: os metros recomeçam
    if (m.s < this.atendido - 5) this.atendido = -Infinity;
    let falta: number | null = null;
    let [ali, encosta] = [0, 0];
    for (const { via, ini } of m.rota) {
      const s = rede.pontos?.get(via.id);
      if (s === undefined || ini + s < m.s - 1.5 || Math.abs(ini + s - this.atendido) < 3) continue;
      [falta, ali, encosta] = [ini + s - m.s, ini + s, Math.max(0, via.guia - m.veiculo.largura / 2 - GUIA)];
      break;
    }
    if (falta === null) {
      this.seta = m.lado < -0.1 ? 1 : 0;
      m.querLado = this.aperto(m);
      return null;
    }
    m.querLado = falta < 16 ? -encosta : this.aperto(m);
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
