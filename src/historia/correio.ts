import { anotarRecado } from './caderno';
import { falar } from './falas';
import { Gerador, idGerada, numeroDe } from './gerador';
import type { CidadeDaHistoria } from './lugares';
import { MISSOES } from './missoes';
import type { Motor } from './motor';
import type { Missao } from './tipos';

/** Missões ao todo: as escritas e as do gerador. */
export const TOTAL = 100;
/** Quantos convites ficam abertos ao mesmo tempo. */
const ABERTOS = 3;
/** Segundos: até o primeiro convite, entre um e outro, e depois que uma missão acaba. */
const [PRIMEIRO, ENTRE, DEPOIS] = [5, 75, 14];
/** Quem ouviu "agora não" volta a chamar depois disto, em segundos. */
const DE_NOVO = 420;

/** Quem chama, quando e para quê: as escritas primeiro, na ordem delas, e depois as do gerador, até completar cem. */
export class Correio {
  private readonly gerador: Gerador;
  private falta = PRIMEIRO;
  private relogio = 0;
  private readonly adiadas = new Map<string, number>();

  constructor(cidade: CidadeDaHistoria) {
    this.gerador = new Gerador(cidade);
  }

  readonly missaoDe = (id: string): Missao | null => (numeroDe(id) === null ? (MISSOES.find((m) => m.id === id) ?? null) : this.gerador.porId(id));

  /** Convites que ainda valem, do mais velho ao mais novo. */
  abertos(motor: Motor): Missao[] {
    const c = motor.caderno;
    return c.convites.flatMap((id) => (c.feitas[id] || motor.ativa?.missao === id || c.paradas.some((p) => p.missao === id) ? [] : (this.missaoDe(id) ?? [])));
  }

  /** Quantas já foram feitas, das cem. */
  feitas(motor: Motor): number {
    return Object.keys(motor.caderno.feitas).length;
  }

  recusar(motor: Motor, id: string): void {
    const c = motor.caderno;
    c.convites = c.convites.filter((v) => v !== id);
    this.adiadas.set(id, this.relogio + DE_NOVO);
    // o aplicativo não se ofende
    const de = this.missaoDe(id)?.de;
    if (de && de !== 'chamarrao') anotarRecado(c, { de, texto: falar('recusa.ok', c.usadas), missao: id });
    motor.ouvintes.mudou();
  }

  acabou(): void {
    this.falta = Math.min(this.falta, DEPOIS);
  }

  /** Manda o próximo convite quando chega a hora. No meio de uma missão ninguém chama. */
  passo(dt: number, motor: Motor): Missao | null {
    this.relogio += dt;
    if (motor.emMissao || this.abertos(motor).length >= ABERTOS) return null;
    if ((this.falta -= dt) > 0) return null;
    this.falta = ENTRE;
    const m = this.proxima(motor);
    if (!m) return null;
    motor.caderno.convites.push(m.id);
    anotarRecado(motor.caderno, { de: m.de, texto: m.convite, missao: m.id });
    motor.ouvintes.recado(m.de, m.convite);
    motor.ouvintes.mudou();
    return m;
  }

  private proxima(motor: Motor): Missao | null {
    const c = motor.caderno;
    const livre = (id: string) => !c.convites.includes(id) && (this.adiadas.get(id) ?? 0) <= this.relogio;
    const escrita = motor.disponiveis(MISSOES).find((m) => livre(m.id));
    // depois das primeiras histórias, uma em cada três vagas é de gente que não se conhece
    const mistura = c.geradas < Math.floor(Object.keys(c.feitas).length / 3);
    if (escrita && !mistura) return escrita;
    for (let n = 1; n <= TOTAL - MISSOES.length; n++) {
      const id = idGerada(n);
      if (c.feitas[id] || c.paradas.some((p) => p.missao === id) || !livre(id)) continue;
      const m = this.gerador.porId(id);
      if (!m) continue;
      c.geradas = Math.max(c.geradas, n);
      return m;
    }
    return escrita ?? null;
  }
}
