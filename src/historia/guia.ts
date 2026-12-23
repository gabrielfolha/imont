import type { Pose } from '../mapa/vaga';
import type { CidadeDaHistoria } from './lugares';
import type { Lugar, TipoMarco } from './tipos';

interface Ponto {
  x: number;
  z: number;
}

/** Um lugar a que se pode pedir o caminho: a casa, um comércio, quem chamou ou um ponto qualquer da rua. */
export interface PontoNoMapa extends Ponto {
  /** `casa`, o tipo do comércio, `chamou:0` ou `ponto`. */
  id: string;
  tipo: 'casa' | TipoMarco | 'chamou' | 'ponto';
  nome: string;
}

/** Chegou: a pé, a isto da porta; no carro parado, a isto dela, em metros. */
const [CHEGOU_A_PE, CHEGOU_DE_CARRO] = [8, 18];
/** Saiu do caminho a mais que isto (m): refaz. */
const DESVIOU = 24;
/** De quanto em quanto tempo olha onde ele está, em segundos. */
const OLHAR = 0.4;

/** O destino que o jogador marcou no mapa e o caminho até ele, na mão certa. Mostra, não manda: ele vai por onde quiser. */
export class Guia {
  private alvo: PontoNoMapa | null = null;
  private inteira: readonly Ponto[] = [];
  private espera = 0;
  /** O que falta do caminho, do jogador ao destino. */
  rota: readonly Ponto[] = [];
  /** Marcou, desmarcou ou chegou. */
  aoMudar: (chegou: boolean) => void = () => undefined;

  /** `casa` é a porta dele e `chamaram`, os destinos da missão em curso. */
  constructor(private readonly cidade: CidadeDaHistoria, private readonly casa: () => Lugar, private readonly chamaram: () => readonly Lugar[]) {}

  get marcado(): PontoNoMapa | null {
    return this.alvo;
  }

  /** Tudo que tem nome no mapa, com o que mais se procura na frente. */
  get pontos(): PontoNoMapa[] {
    const { porta } = this.casa();
    const marcos = [...this.cidade.marcos].sort((a, b) => ordem(a.tipo) - ordem(b.tipo));
    return [
      { id: 'casa', tipo: 'casa', nome: 'Casa', ...porta },
      ...marcos.map(({ tipo, nome, x, z }) => ({ id: tipo, tipo, nome, x, z })),
      ...this.chamaram().map((l, i): PontoNoMapa => ({ id: `chamou:${i}`, tipo: 'chamou', nome: l.nome ?? l.rua, ...l.porta })),
    ];
  }

  marcar(p: PontoNoMapa | null): void {
    this.alvo = p;
    this.inteira = this.rota = [];
    this.espera = 0;
    this.aoMudar(false);
  }

  /** Um ponto qualquer do mapa: vale a rua mais perto dele. Falso se não há rua ali. */
  marcarEm(x: number, z: number): boolean {
    const r = this.cidade.ruas.perto(x, z);
    if (r) this.marcar({ id: 'ponto', tipo: 'ponto', nome: this.cidade.ruas.nome(r.peca), x, z });
    return r !== null;
  }

  passo(dt: number, jogador: Pose, aPe: boolean, velocidade: number): void {
    const { alvo } = this;
    if (!alvo || (this.espera -= dt) > 0) return;
    this.espera = OLHAR;
    const falta = Math.hypot(alvo.x - jogador.x, alvo.z - jogador.z);
    if (falta < (aPe ? CHEGOU_A_PE : Math.abs(velocidade) < 0.3 ? CHEGOU_DE_CARRO : 0)) {
      this.marcar(null);
      return this.aoMudar(true);
    }
    if (!this.seguir(jogador)) {
      this.inteira = this.caminho(jogador, alvo);
      this.seguir(jogador);
    }
  }

  /** Apaga o que já ficou para trás. Falso se ele não está mais no caminho. */
  private seguir({ x, z }: Ponto): boolean {
    const { inteira } = this;
    let [k, menor] = [0, Infinity];
    inteira.forEach((p, i) => {
      const d = Math.hypot(p.x - x, p.z - z);
      if (d < menor) [k, menor] = [i, d];
    });
    this.rota = inteira.slice(k);
    return menor < DESVIOU;
  }

  /** Um caminho possível pelas ruas. `rumo` é para onde o carro está virado: não começa mandando dar meia-volta, se há outro jeito. */
  caminho(de: Pose, ate: Ponto): readonly Ponto[] {
    const { ruas } = this.cidade;
    const [a, b] = [de, ate].map((p) => ruas.perto(p.x, p.z, (i) => ruas.ligadas.has(i)));
    if (!a || !b) return [];
    const r = ruas.rota(a, b, Math.cos(de.rumo - ruas.eixo(a.peca, a.s).rumo) >= 0 ? 1 : -1) ?? ruas.rota(a, b);
    return r ? ruas.pontos(r, 4) : [];
  }
}

const NA_FRENTE: readonly TipoMarco[] = ['restaurante', 'posto', 'mercado'];
const ordem = (t: TipoMarco): number => (NA_FRENTE.indexOf(t) + 1 || NA_FRENTE.length + 1);
