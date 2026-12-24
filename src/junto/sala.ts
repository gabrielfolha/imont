import type { Veste } from '../pessoas/eu';
import { type CarroNaRede, type Estado, type Evento, type HoraDaSala, LETRAS, escreverEvento, escrever, ler, lerEvento, limpar } from './mensagens';
import { Relogios } from './rastro';
import { type Falha, MAIOR, type Ouvinte, type Transporte } from './transporte';

/** Sem notícia por mais que isto, em segundos, ele some da rua; por mais que isto, sai da sala. */
const CALADO = { some: 4, sai: 45 } as const;
/** De quanto em quanto tempo se mede a demora, em segundos. */
const PINGA = 1.5;
/** Quantas mensagens por segundo se aceita de cada um, e quantas de uma vez. Quem passa disto fala sozinho. */
const RITMO = { estado: { por: 45, junto: 60 }, evento: { por: 12, junto: 40 }, pesado: { por: 12, junto: 24 } } as const;
/** Mensagens estragadas ou em excesso até não se ouvir mais ninguém dali, e quantas se perdoa por segundo. */
const PACIENCIA = { limite: 400, perdoa: 5 } as const;
/** Medidas da demora guardadas: vale a menor, que é a que menos esperou em fila. */
const MEDIDAS = 8;
/** Com que rapidez o relógio da sala se acerta, em segundos por segundo; mais torto que `pula`, acerta de uma vez. */
const ACERTO = { devagar: 0.04, pula: 0.6 } as const;
/** Minutos do dia por segundo, os mesmos de quem joga sozinho, e onde a madrugada para. */
const [CORRE, MADRUGADA] = [0.1, 27 * 60];
/** A que horas se acorda depois de uma noite em sala. */
const ACORDA = 10 * 60;

/** Um balde que enche devagar: cada mensagem tira uma gota. */
class Balde {
  private tem: number;
  private em = 0;
  constructor(private readonly r: { por: number; junto: number }) {
    this.tem = r.junto;
  }
  tirar(agora: number): boolean {
    this.tem = Math.min(this.r.junto, this.tem + (agora - this.em) * this.r.por);
    this.em = agora;
    if (this.tem < 1) return false;
    this.tem--;
    return true;
  }
}

/** Outra pessoa na sala. */
export class Membro {
  nome = '';
  sessao = '';
  /** Número de chegada: quem tem o menor manda na hora. Nulo enquanto ele não sabe o seu. */
  ordem: number | null = null;
  carro: CarroNaRede | null = null;
  /** Como ele se fez; nulo é o uniforme de sempre. */
  veste: Veste | null = null;
  readonly relogios = new Relogios();
  /** Está calado há tempo demais, e não aparece na rua. */
  sumido = false;
  deitado = false;
  visto: number;
  /** Ida e volta, em segundos. */
  demora = 0.1;
  readonly baldes = { estado: new Balde(RITMO.estado), evento: new Balde(RITMO.evento), pesado: new Balde(RITMO.pesado) };
  culpas = 0;
  medidas: { demora: number; sala: number }[] = [];
  /** Bytes que chegaram dele, para as medições. */
  bytes = 0;

  constructor(readonly id: string, agora: number) {
    this.visto = agora;
  }

  /** Já se apresentou. */
  get conhecido(): boolean {
    return this.carro !== null;
  }
}

export interface OuvinteDaSala {
  chegou(m: Membro): void;
  /** `volta`: só parou de responder, e pode reaparecer. */
  sumiu(m: Membro, volta: boolean): void;
  voltou(m: Membro): void;
  estado(m: Membro, e: Estado, agora: number): void;
  /** Bytes que não são de carro nem de pessoa: quem cuida do trânsito os confere. Falso: não prestam. */
  outros(m: Membro, dados: ArrayBuffer, agora: number): boolean;
  /** O carro, a pintura ou a roupa dele mudaram. */
  trocouDeCarro(m: Membro): void;
  buzina(m: Membro, liga: boolean): void;
  fala(m: Membro, texto: string): void;
  /** Alguém deitou ou levantou. */
  deitou(): void;
  /** Todos deitaram, e a noite passou. */
  amanheceu(): void;
  falhou(porque: Falha): void;
}

export interface Eu {
  sessao: string;
  nome: string;
  carro: CarroNaRede;
  veste?: Veste | null;
}

/** Os primeiros bytes que são de carro ou de pessoa; o resto é do trânsito. */
const DE_GENTE = new Set([0xc1, 0xa1]);

/**
 * Quem está junto, e o que é de todos: o relógio e a hora do dia. Não sabe de tela nem de física, e não toca em nada
 * que o jogador guarda. `agora` é um relógio que só anda para a frente, em segundos.
 */
export class Sala {
  readonly membros = new Map<string, Membro>();
  ordem: number | null;
  deitado = false;
  /** Bytes mandados, contados uma vez para cada um que os recebe. */
  enviados = 0;
  private transporte: Transporte | null = null;
  private desvio = 0;
  /** O relógio já é o de quem manda, e não só o meu. */
  private acertado = false;
  private pingou = -1e3;
  private passou: number;
  private hora: HoraDaSala;

  /** `minuto` é a hora do dia de quem abre a sala; quem entra usa a sua até saber a dos outros. */
  constructor(readonly eu: Eu, criou: boolean, minuto: number, private readonly ouvinte: OuvinteDaSala, private readonly agora: () => number) {
    this.ordem = criou ? 0 : null;
    this.passou = agora();
    this.hora = { v: criou ? 1 : 0, t: this.relogio, minuto };
  }

  /** O que a ligação chama. */
  readonly naRede: Ouvinte = {
    entrou: (id) => this.entrou(id),
    saiu: (id) => this.saiu(id),
    estado: (id, d) => this.receberEstado(id, d),
    evento: (id, t) => this.receberEvento(id, t),
    falhou: (p) => this.ouvinte.falhou(p),
  };

  ligar(t: Transporte): void {
    this.transporte = t;
    // quem já estava entrou antes de haver por onde responder
    for (const id of this.membros.keys()) this.apresentar(id);
  }

  sair(): void {
    this.transporte?.sair();
    this.transporte = null;
    this.membros.clear();
  }

  /** Os que já se apresentaram, por ordem de chegada. */
  get amigos(): Membro[] {
    return [...this.membros.values()].filter((m) => m.conhecido).sort(porOrdem);
  }

  /** Segundos no relógio da sala, o mesmo para todos. */
  get relogio(): number {
    return this.agora() + this.desvio;
  }

  /** Já se sabe a hora da sala: antes disto vale a de cada um. */
  get certa(): boolean {
    return this.acertado || !this.lider;
  }

  /** A hora do dia na sala, em minutos desde a meia-noite. */
  get minuto(): number {
    const { t, minuto } = this.hora;
    return Math.min(MADRUGADA, minuto + Math.max(0, this.relogio - t) * CORRE);
  }

  /** Segundos desde a última noite da sala, ou desde que ela abriu: diz se já dá sono outra vez. */
  get acordadoHa(): number {
    return this.relogio - this.hora.t;
  }

  /** Quem dá a hora: o mais antigo dos que estão respondendo. Nulo sou eu. */
  get lider(): Membro | null {
    const primeiro = this.amigos.find((m) => !m.sumido);
    return primeiro && porOrdem(primeiro, { ordem: this.ordem, sessao: this.eu.sessao }) < 0 ? primeiro : null;
  }

  get deitados(): { quantos: number; de: number } {
    const todos = this.amigos.filter((m) => !m.sumido);
    return { quantos: todos.filter((m) => m.deitado).length + (this.deitado ? 1 : 0), de: todos.length + 1 };
  }

  private entrou(id: string): void {
    if (this.membros.has(id)) return;
    this.membros.set(id, new Membro(id, this.agora()));
    this.pingou = -1e3;
    this.apresentar(id);
  }

  private get dono(): { carro: CarroNaRede; veste?: Veste } {
    const { carro, veste } = this.eu;
    return { carro, ...(veste && { veste }) };
  }

  private apresentar(id: string | null): void {
    const { sessao, nome } = this.eu;
    this.dizer({ k: 'oi', sessao, nome, ...this.dono, ordem: this.ordem }, id);
    if (this.acertado || this.ordem === 0) this.dizer({ k: 'hora', hora: this.hora, acordou: false }, id);
    if (this.deitado) this.dizer({ k: 'deitou', sim: true }, id);
  }

  private saiu(id: string): void {
    const m = this.membros.get(id);
    if (!m) return;
    this.membros.delete(id);
    if (m.conhecido) this.ouvinte.sumiu(m, false);
    this.conferirNoite();
  }

  /** Conta uma mensagem que não devia ter vindo. */
  private culpar(m: Membro): void {
    m.culpas++;
  }

  private ouvir(id: string, tipo: 'estado' | 'evento' | 'pesado', bytes: number): Membro | null {
    const m = this.membros.get(id);
    if (!m || m.culpas > PACIENCIA.limite) return null;
    m.bytes += bytes;
    if (m.baldes[tipo].tirar(this.agora())) return m;
    this.culpar(m);
    return null;
  }

  private receberEstado(id: string, dados: unknown): void {
    if (!(dados instanceof ArrayBuffer) || dados.byteLength < 1 || dados.byteLength > MAIOR.estado) {
      const m = this.membros.get(id);
      if (m) this.culpar(m);
      return;
    }
    const deGente = DE_GENTE.has(new Uint8Array(dados, 0, 1)[0]!);
    const m = this.ouvir(id, deGente ? 'estado' : 'pesado', dados.byteLength);
    if (!m?.conhecido) return;
    const agora = this.agora();
    if (!deGente) {
      if (!this.ouvinte.outros(m, dados, agora)) return this.culpar(m);
      return this.vivo(m);
    }
    const e = ler(dados);
    if (!e) return this.culpar(m);
    this.vivo(m);
    this.ouvinte.estado(m, e, agora);
  }

  private receberEvento(id: string, texto: unknown): void {
    const m = this.ouvir(id, 'evento', typeof texto === 'string' ? texto.length : 0);
    if (!m) return;
    const e = lerEvento(texto);
    if (!e) return this.culpar(m);
    if (e.k !== 'oi' && !m.conhecido) return;
    this.vivo(m);
    this.aconteceu(m, e);
  }

  private vivo(m: Membro): void {
    m.visto = this.agora();
    if (!m.sumido) return;
    m.sumido = false;
    this.ouvinte.voltou(m);
  }

  private aconteceu(m: Membro, e: Evento): void {
    const { ouvinte } = this;
    switch (e.k) {
      case 'oi':
        return this.conhecer(m, e);
      case 'carro':
        m.carro = e.carro;
        m.veste = e.veste ?? null;
        return ouvinte.trocouDeCarro(m);
      case 'ping':
        return this.dizer({ k: 'pong', t: e.t, sala: this.relogio }, m.id);
      case 'pong':
        return this.medir(m, e.t, e.sala);
      case 'hora':
        return this.saberAHora(m, e.hora, e.acordou);
      case 'buzina':
        return ouvinte.buzina(m, e.liga);
      case 'fala':
        return ouvinte.fala(m, e.texto);
      case 'deitou':
        if (m.deitado === e.sim) return;
        m.deitado = e.sim;
        ouvinte.deitou();
        return this.conferirNoite();
    }
  }

  private conhecer(m: Membro, { sessao, nome, ordem, carro, veste }: Extract<Evento, { k: 'oi' }>): void {
    const novo = !m.conhecido;
    // a mesma pessoa que recarregou a página: o que ficou da outra vez vai embora
    for (const o of [...this.membros.values()]) if (o !== m && o.conhecido && o.sessao === sessao) this.saiu(o.id);
    Object.assign(m, { sessao, nome, ordem, carro, veste: veste ?? null });
    if (novo) this.ouvinte.chegou(m);
    else this.ouvinte.trocouDeCarro(m);
    this.numerar(m);
  }

  /** Cada um tem um número só dele. Dois que chegaram juntos, ou que abriram uma sala já vazia, se acertam pelo sorteio da sessão. */
  private numerar({ ordem, sessao }: Membro): void {
    const depois = sessao < this.eu.sessao;
    if (ordem === null ? this.ordem !== null || depois : this.ordem !== null && (ordem !== this.ordem || !depois)) return;
    this.ordem = ordem === null ? 0 : Math.max(...this.amigos.map((a) => a.ordem ?? 0)) + 1;
    this.apresentar(null);
  }

  /** O nome, o carro ou a roupa mudaram: conta aos outros. */
  mudar(eu: Partial<Pick<Eu, 'nome' | 'carro' | 'veste'>>): void {
    Object.assign(this.eu, eu);
    if (eu.nome !== undefined) this.apresentar(null);
    else this.dizer({ k: 'carro', ...this.dono }, null);
  }

  private medir(m: Membro, t: number, sala: number): void {
    const demora = this.agora() - t;
    if (demora < 0 || demora > 5) return;
    // o que o relógio da sala marcava lá, posto no meu, quando a resposta chegou
    m.medidas.push({ demora, sala: sala + demora / 2 - this.agora() });
    if (m.medidas.length > MEDIDAS) m.medidas.shift();
    m.demora = Math.min(...m.medidas.map((x) => x.demora));
    m.relogios.ida = Math.min(0.2, m.demora / 2);
  }

  private saberAHora(m: Membro, hora: HoraDaSala, acordou: boolean): void {
    const { lider } = this;
    // só vale a de quem manda, ou a de quem já viu uma noite que eu não vi
    if (hora.v < this.hora.v || (hora.v === this.hora.v && lider !== m) || (lider !== m && lider !== null && acordou)) return;
    const nova = hora.v > this.hora.v;
    this.hora = hora;
    // a noite só passa para quem deitou: ninguém faz o dia do outro andar
    if (acordou && nova && this.deitado) this.acordar();
  }

  private acordar(): void {
    this.deitado = false;
    for (const m of this.membros.values()) m.deitado = false;
    this.ouvinte.amanheceu();
  }

  /** Deita ou levanta. A noite só passa quando ninguém está de pé. */
  deitar(sim: boolean): void {
    if (this.deitado === sim) return;
    this.deitado = sim;
    this.dizer({ k: 'deitou', sim }, null);
    this.ouvinte.deitou();
    this.conferirNoite();
  }

  private conferirNoite(): void {
    const { quantos, de } = this.deitados;
    if (this.lider || !this.deitado || quantos < de) return;
    this.hora = { v: this.hora.v + 1, t: this.relogio, minuto: ACORDA };
    this.dizer({ k: 'hora', hora: this.hora, acordou: true }, null);
    this.acordar();
  }

  falar(texto: string): string {
    const dito = limpar(texto, LETRAS.fala);
    if (dito) this.dizer({ k: 'fala', texto: dito }, null);
    return dito;
  }

  buzinar(liga: boolean): void {
    this.dizer({ k: 'buzina', liga }, null);
  }

  private dizer(e: Evento, para: string | null): void {
    const texto = escreverEvento(e);
    if (this.transporte) this.enviados += texto.length * (para === null ? this.membros.size : 1);
    this.transporte?.evento(texto, para);
  }

  /** Conta a todos onde estou. */
  mandar(e: Estado): void {
    this.mandarBytes(escrever(e), null);
  }

  mandarBytes(dados: Uint8Array, para: string | null): void {
    if (!this.transporte || this.membros.size === 0) return;
    this.enviados += dados.length * (para === null ? this.membros.size : 1);
    this.transporte.estado(dados, para);
  }

  /** De tempos em tempos, também com o jogo parado ou a aba escondida: a sala não depende de haver quadro. */
  passo(): void {
    const agora = this.agora();
    const dt = Math.max(0, agora - this.passou);
    this.passou = agora;
    // fiquei parado (o computador dormiu): ninguém tem culpa do meu silêncio
    if (dt > CALADO.some / 2) for (const m of this.membros.values()) m.visto = agora;
    if (agora - this.pingou > PINGA) {
      this.pingou = agora;
      this.dizer({ k: 'ping', t: agora }, null);
    }
    for (const m of [...this.membros.values()]) {
      m.culpas = Math.max(0, m.culpas - PACIENCIA.perdoa * dt);
      const calado = agora - m.visto;
      if (calado > CALADO.sai) this.saiu(m.id);
      else if (calado > CALADO.some && !m.sumido && m.conhecido) {
        m.sumido = true;
        this.ouvinte.sumiu(m, true);
        this.conferirNoite();
      }
    }
    this.acertar(dt);
  }

  /** Leva o relógio para o de quem manda. Quando ele sai, o seguinte já tem o mesmo, e nada pula. */
  private acertar(dt: number): void {
    const { lider } = this;
    if (!lider?.medidas.length) return;
    const certo = lider.medidas.reduce((a, b) => (b.demora < a.demora ? b : a)).sala;
    const falta = certo - this.desvio;
    if (!this.acertado || Math.abs(falta) > ACERTO.pula) this.desvio = certo;
    else this.desvio += Math.sign(falta) * Math.min(Math.abs(falta), ACERTO.devagar * dt);
    this.acertado = true;
  }
}

/** Do mais antigo ao mais novo; quem ainda não sabe a sua ordem vem depois, e entre iguais decide o sorteio da sessão. */
const porOrdem = (a: { ordem: number | null; sessao: string }, b: { ordem: number | null; sessao: string }): number =>
  (a.ordem ?? 1e6) - (b.ordem ?? 1e6) || (a.sessao < b.sessao ? -1 : 1);
