import type { CarroDaRua, Frota, ObjetoCarro } from '../../fisica/frota';
import type { Missao } from '../../mapa/missoes';
import type { Pose } from '../../mapa/vaga';

/** Quem ouve o mundo enquanto o turno corre. */
export interface OuvinteDoTurno {
  /** Um passo da física. */
  passo(m: MundoDoTurno, dt: number): void;
  /** O carro fica aqui: puxou o freio de mão parado ou, com `desceu`, já saiu dele. */
  ficou(m: MundoDoTurno, desceu: boolean): void;
}

/** O que o turno usa do mundo em que acontece: a `Partida` do mapa próprio ou o passeio pela cidade. */
export interface MundoDoTurno {
  readonly frota: Frota;
  /** O carro em que ele está ou, a pé, o último de que desceu ou a que está chegando. */
  readonly dele: CarroDaRua;
  readonly dirigindo: boolean;
  /** Raspões do carro que ele dirige, desde sempre. */
  readonly toques: number;
  juiz: OuvinteDoTurno | null;
  readonly missao: Missao | null;
  trocarMissao(m: Missao | null): void;
  chegar(o: ObjetoCarro): CarroDaRua;
  tirar(c: CarroDaRua): void;
  /** Este passa a ser o carro da vez, sem ninguém ao volante. */
  escolher(c: CarroDaRua): void;
  /** Quem mais ocupa a rua agora e não é da frota, como o trânsito. */
  readonly naRua?: readonly Pose[];
}
