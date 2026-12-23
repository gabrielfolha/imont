import type { Pose } from '../mapa/vaga';
import type { CidadeDaHistoria } from './lugares';
import type { NaRua } from './ruas';
import type { Lugar, TipoMarco } from './tipos';

interface Ponto {
  x: number;
  z: number;
}

/** Um lugar a que se pode pedir o caminho: a casa, um comércio, quem chamou ou um ponto qualquer da rua. */
export interface PontoNoMapa extends Ponto {
  /** `casa`, o tipo do comércio, `chamou:0`, `conhecido:praca` ou `ponto`. */
  id: string;
  tipo: 'casa' | TipoMarco | 'chamou' | 'ponto';
  nome: string;
}

/** Chegou: a pé, a isto da porta; de carro, a isto dela e abaixo desta velocidade. Metros e m/s. */
const CHEGOU_A_PE = 8;
const CHEGOU_DE_CARRO = { perto: 22, devagar: 3 };
/** Saiu do caminho a mais que isto (m): refaz. */
const DESVIOU = 24;
/** Quanto do caminho à frente se procura primeiro, em pontos: a volta no quarteirão passa duas vezes pela mesma rua. */
const ADIANTE = 60;
/** Um ponto do caminho a cada tantos metros. */
const PASSO = 4;
/** De quanto em quanto tempo olha onde ele está e, sem caminho nenhum, tenta outra vez, em segundos. */
const [OLHAR, TENTAR] = [0.4, 4];
/** De quanto em quanto se alarga a procura por uma rua, em metros. */
const ANEL = 50;

/** O destino que o jogador marcou no mapa e o caminho até ele, na mão certa. Mostra, não manda: ele vai por onde quiser. */
export class Guia {
  private alvo: PontoNoMapa | null = null;
  private inteira: readonly Ponto[] = [];
  /** Em que ponto do caminho ele está. */
  private onde = 0;
  private aPe = false;
  private espera = 0;
  /** O que falta do caminho, do jogador ao destino. */
  rota: readonly Ponto[] = [];
  /** Marcou, desmarcou ou chegou; se chegou, aonde. */
  aoMudar: (chegou: PontoNoMapa | null) => void = () => undefined;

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
      ...this.chamaram().map((l, i): PontoNoMapa => ({ id: `chamou:${i}`, tipo: 'chamou', nome: l.nome ?? this.cidade.enderecos.em(l.rua, l.porta), ...l.porta })),
    ];
  }

  marcar(p: PontoNoMapa | null): void {
    this.alvo = p;
    this.inteira = this.rota = [];
    this.onde = this.espera = 0;
    this.aoMudar(null);
  }

  /** Um ponto qualquer do mapa: vale a beira da rua mais perto dele. Falso se não há rua a menos de `alcance` metros. `como`: um lugar conhecido, que não fica na rua. */
  marcarEm(x: number, z: number, alcance = 40, como?: { id: string; nome: string }): boolean {
    const r = this.ruaPerto(x, z, alcance);
    if (r) this.marcarNaRua(r, como);
    return r !== null;
  }

  /** Um lugar que já se sabe em que rua fica, como o de um endereço: na esquina não vale a rua do lado. */
  marcarNaRua(r: NaRua, como?: { id: string; nome: string }): void {
    const { ruas, enderecos } = this.cidade;
    const { x, z } = ruas.ponto({ ...r, fora: Math.sign(r.fora) * Math.min(Math.abs(r.fora), ruas.via(r.peca).g) });
    this.marcar({ id: 'ponto', nome: enderecos.escrever(r), ...como, tipo: 'ponto', x, z });
  }

  /** Os números das ruas chegaram: o ponto já marcado passa a dizer o dele. */
  numerar(): void {
    const { alvo } = this;
    if (alvo?.id !== 'ponto') return;
    const [, rua, numero] = /^(.*?)(?:, (\d+))?$/.exec(alvo.nome)!;
    this.alvo = { ...alvo, nome: this.cidade.enderecos.em(rua!, alvo, numero ? Number(numero) : null) };
  }

  /** A rua mais perto, mesmo a mais de uma quadra: procura em volta, cada vez mais longe. */
  private ruaPerto(x: number, z: number, alcance: number): NaRua | null {
    const { ruas } = this.cidade;
    const serve = (i: number) => ruas.ligadas.has(i);
    let melhor: NaRua | null = ruas.perto(x, z, serve);
    for (let raio = ANEL; !melhor && raio <= alcance; raio += ANEL) {
      let menor = Infinity;
      const n = Math.ceil((raio * 2 * Math.PI) / ANEL);
      for (let k = 0; k < n; k++) {
        const a = (k / n) * 2 * Math.PI;
        const r = ruas.perto(x + Math.sin(a) * raio, z + Math.cos(a) * raio, serve);
        if (!r) continue;
        const p = ruas.ponto(r);
        const d = Math.hypot(p.x - x, p.z - z);
        if (d < menor) [melhor, menor] = [r, d];
      }
    }
    return melhor;
  }

  passo(dt: number, jogador: Pose, aPe: boolean, velocidade: number): void {
    const { alvo } = this;
    if (!alvo || (this.espera -= dt) > 0) return;
    this.espera = OLHAR;
    const falta = Math.hypot(alvo.x - jogador.x, alvo.z - jogador.z);
    if (falta < (aPe ? CHEGOU_A_PE : Math.abs(velocidade) < CHEGOU_DE_CARRO.devagar ? CHEGOU_DE_CARRO.perto : 0)) {
      this.alvo = null;
      this.inteira = this.rota = [];
      return this.aoMudar(alvo);
    }
    // quem desceu do carro, ou entrou nele, tem outro caminho
    if (aPe === this.aPe && this.seguir(jogador)) return;
    this.aPe = aPe;
    this.onde = 0;
    this.inteira = this.caminho(jogador, alvo, aPe);
    if (!this.inteira.length) this.espera = TENTAR;
    this.seguir(jogador);
  }

  /** Apaga o que já ficou para trás. Falso se ele não está mais no caminho. */
  private seguir({ x, z }: Ponto): boolean {
    const { inteira } = this;
    const maisPerto = (de: number, ate: number): [k: number, d: number] => {
      let [k, menor] = [de, Infinity];
      for (let i = de; i < ate; i++) {
        const d = Math.hypot(inteira[i]!.x - x, inteira[i]!.z - z);
        if (d < menor) [k, menor] = [i, d];
      }
      return [k, menor];
    };
    let [k, d] = maisPerto(Math.max(0, this.onde - 5), Math.min(inteira.length, this.onde + ADIANTE));
    if (d >= DESVIOU) [k, d] = maisPerto(0, inteira.length);
    this.onde = k;
    this.rota = inteira.slice(k);
    return d < DESVIOU;
  }

  /** Um caminho possível pelas ruas. O rumo é para onde o carro está virado: não começa mandando dar meia-volta, se há outro jeito. A pé não há mão. */
  caminho(de: Pose, ate: Ponto, aPe = false): readonly Ponto[] {
    const { ruas } = this.cidade;
    // de um lote fundo ou do meio de um parque, o caminho começa na rua mais perto
    const [a, b] = [de, ate].map((p) => this.ruaPerto(p.x, p.z, 400));
    if (!a || !b) return [];
    const r = aPe ? ruas.rota(a, b, undefined, true) : (ruas.rota(a, b, Math.cos(de.rumo - ruas.eixo(a.peca, a.s).rumo) >= 0 ? 1 : -1) ?? ruas.rota(a, b));
    return r ? ruas.pontos(r, PASSO, aPe) : [];
  }
}

const NA_FRENTE: readonly TipoMarco[] = ['restaurante', 'posto', 'mercado'];
const ordem = (t: TipoMarco): number => (NA_FRENTE.indexOf(t) + 1 || NA_FRENTE.length + 1);
