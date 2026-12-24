import { sorteio } from '../cenario/ruido';
import { type Forma2, distancia } from '../pessoas/mente/plano';
import { type CarroVisto, encostados } from '../pessoas/mente/transito-perto';
import { Destrava } from './destrava';
import { Entradas } from './entradas';
import { Folgas } from './folgas';
import { Licenca } from './licenca';
import { type P2, anguloEntre } from './linha';
import { CARRO, type Chegada, type Frente, type Jeito, Motorista, OLHA, type Solto, type Trecho, type Veiculo } from './motorista';
import { Manobra, RETO, caixaNoEixo, manobraDeRe } from './manobra';
import { LinhaDeOnibus } from './onibus';
import { RE_MINIMA, planejarRe } from './recuo';
import type { RedeViaria, Via } from './rede';
import { RuaApertada } from './rua-apertada';
import type { Cor } from './semaforo';

export const PASSO_RUA = 1 / 30;

/** Uma coisa que não é do trânsito e pode estar no caminho: o carro do jogador, alguém na pista. */
export interface Estorvo {
  forma: Forma2;
  vx: number;
  vz: number;
  jogador: boolean;
  /** Alguém para o trânsito ali com a mão: ninguém dá a volta, espera. */
  segura?: true;
  /** As luzes dele: a de ré, o pisca-alerta e a seta, 1 para a esquerda. */
  re?: boolean;
  seta?: -1 | 0 | 1;
  alerta?: boolean;
  /** O carro do trânsito que uma batida deixou parado ali. */
  quem?: Motorista;
}

export interface EventoTransito {
  /** `buzina`: cansou de esperar. `susto`: freou forte por causa de alguém. `esbarrão` e `batida`: alguém encostou nele. `obrigado`: deram a vez a ele. */
  tipo: 'buzina' | 'susto' | 'esbarrão' | 'batida' | 'obrigado';
  quem: Motorista;
  /** Velocidade da batida, em m/s. */
  forca?: number;
}

interface NaVia {
  m: Motorista;
  /** Metros da via em que estão o para-choque de trás e o da frente. */
  tras: number;
  frente: number;
  /** Guarda lugar para uma manobra: para quem vem atrás, é uma parede. */
  parado?: true;
}

/** O que está segurando o carro. */
interface Barreira extends Frente {
  estorvo: Estorvo;
}

/** Freada, em m/s², que se aceita dar para não passar no amarelo. */
const FREIA_NO_AMARELO = 2.7;
/** Segundos na linha com o farol aberto para ainda ir no amarelo. */
const ESPEROU_O_VERDE = 4;
/** Segundos que quem está parado na linha leva para passar por ela. */
const SAIR_DA_LINHA = 1.6;
const FOLGA = 2;
/** Mais perto que isto, em metros, está na fila dele. */
const NA_FILA = 9;
/** Segundos na linha até ter preferência sobre quem chegou depois. */
const CANSA = 14;
/** O mesmo onde há farol: quem vira à esquerda pode perder um verde inteiro esperando quem vem de frente. */
const CANSA_NO_FAROL = 42;
/** Quanto uma rua precisa ter a mais que o carro para ele esperar nela. */
const CABE = 5;
/** Atrás de quem parou no meio da rua fica mais longe, para poder dar a volta. */
const FOLGA_VOLTA = 4.2;
/** Atrás de quem está manobrando para estacionar, a esta distância. */
const FOLGA_MANOBRA = 6;
/** Mais perto que isto de quem dá ré ou liga a seta para estacionar, volta de ré; e segundos entre uma ré e outra. */
const [SEM_LUGAR, OUTRA_RE] = [4.4, 1.5];
/** Que parte da paciência se espera quem estaciona até passar ao largo dele, a tantos metros, se a rua deixa. */
const [LOGO, AO_LARGO] = [0.2, 0.9];
/** Com a seta ligada e mais devagar que isto, em m/s, procura onde parar. Com a ré engatada e parado há mais segundos que isto, não. */
const [PROCURA_VAGA, ESQUECEU] = [3, 25];
/** Mais devagar que isto, em m/s, vai a passo; e segundos que se leva para passar por ele. */
const [A_PASSO, ENQUANTO_PASSA] = [1.6, 5];
/** A menos disto da guia, em metros, quem joga está encostado. */
const RENTE = 0.5;
/** Segundos com alguém no caminho da manobra até largar a vaga e seguir, e metros da faixa em que ainda não está nela. */
const [LARGA_A_VAGA, FORA_DA_FAIXA] = [6, 2.1];
/** E tantos segundos sem reclamar. */
const CALMA = 15;
/** Segundos de frente para quem joga até a primeira buzinada. */
const ESTRANHA = 0.9;
/** De frente para quem joga: segundos até procurar por onde passar, e até dar ré. */
const [TENTA_PASSAR, DA_RE] = [2, 3.4];
/** Metros de ré quando não há um vão certo para onde voltar. */
const UM_POUCO = 6;
/** Segundos no canto, depois da ré, até tentar seguir. */
const ESPEROU = 4;
/** Quantos carros da fila voltam juntos. */
const FILA_DE_RE = 9;
/** Quem vem de frente a mais que isto, em m/s, está mesmo andando na contramão; e segundos até buzinar de novo para ele. */
const [CONTRA, OUTRO_APITO] = [1.5, 8];
/** Quem espera para sair da vaga há mais que isto, menos a paciência de quem passa, em segundos, ganha a vez. */
const DEIXA_A_VEZ = 9;
/** Segundos de seta antes de sair do lugar para dar a volta em alguém. */
const AVISA = 0.8;
/** Segundos parado para deixar alguém sair de uma garagem, e quanto demora até ser gentil de novo. */
const [DEIXA_SAIR, OUTRA_VEZ] = [9, 25];
/** Quem dá a volta no fim da rua já fez isso muitas vezes: vai mais ligeiro que quem estaciona. */
const NO_FIM_DA_RUA = 1.5;
/** Metros para o lado que pedem seta. */
const MUDA = 0.45;
/** Mais comprido que isto, em metros, varre a faixa do lado quando vira; e a tantos metros da esquina já conta como virando. */
const [LONGO, VAI_VIRAR] = [9, 16];
const VAZIO: readonly NaVia[] = [];
const VAZIO_BOCAS: NonNullable<Via['bocas']> = [];
/** Quem levou uma batida só volta sozinho para uma faixa a menos disto dele, em metros, e quase no rumo dela, em radianos. */
const VOLTA = { longe: 3.3, torto: 0.75 };

/** Um carro largado na rua, sem ninguém: não é de quem joga nem do trânsito. */
const quieto = (e: Estorvo): boolean => e.forma.tipo === 'caixa' && !e.jogador && !e.quem && Math.hypot(e.vx, e.vz) < 0.05;

/** Os carros da rua: cada um segue a sua rota, respeita farol e faixa, espera a vez no cruzamento e não bate em ninguém. */
export class Transito {
  readonly motoristas: Motorista[] = [];
  /** Quem saiu da rua e espera uma entrada, e por onde se entra. */
  readonly entradas: Entradas;
  private readonly fora: ReadonlySet<Motorista>;
  private naVia = new Map<string, NaVia[]>();
  private readonly sorte: () => number;
  private sobra = 0;
  tempo = 0;
  /** Segundos que os faróis andam à frente do relógio do trânsito: em sala, todos veem os mesmos sinais. */
  sinal = 0;
  /** Segundos que já passaram desde o último passo: o desenho adianta os carros por eles. */
  get resto(): number {
    return this.sobra;
  }

  estorvos: readonly Estorvo[] = [];
  readonly apertada: RuaApertada;
  private readonly destrava: Destrava;
  private readonly licenca: Licenca;
  private readonly folgas: Folgas;
  /** Quem joga está manobrando, até este segundo. */
  private manobrando = 0;
  /** Em que segundo o carro de quem joga andou pela última vez. */
  private andouEm = 0;
  /** Os que querem sair da vaga e esperam um vão. */
  private saindo: readonly Motorista[] = [];
  private rumoDele: { rumo: number; em: number } | null = null;
  /** Tem alguém a pé na faixa, ou esperando para atravessar? */
  aPe: (travessia: string) => 'ninguém' | 'espera' | 'passa' = () => 'ninguém';
  readonly ouvintes = new Set<(e: EventoTransito) => void>();

  constructor(public rede: RedeViaria, semente = 1) {
    this.sorte = sorteio(semente);
    this.entradas = new Entradas(rede, this.sorte, {
      livre: (id, de, ate) => {
        const via = this.rede.vias.get(id);
        return !this.quem(id).some((o) => o.tras < ate && o.frente > de) && !(via && this.apertada.dentro(via, de + 6, ate));
      },
      sozinho: (x, z, raio) => !this.estorvos.some((e) => distancia(e.forma, x, z).d < raio),
    });
    this.fora = this.entradas.fora;
    this.folgas = new Folgas(rede, (x, z, raio) => this.quietos(x, z, raio));
    this.apertada = new RuaApertada(this, this.folgas);
    this.destrava = new Destrava(this);
    this.licenca = new Licenca(this, this.folgas);
  }

  /** A cidade em volta de quem joga é outra. Quem está numa rua que continua nem percebe; os das que ficaram para trás saem. */
  trocarRede(rede: RedeViaria, linhas: readonly (readonly string[])[] = []): void {
    const antes = this.rede;
    this.rede = rede;
    this.entradas.trocarRede(rede);
    this.folgas.trocarRede(rede);
    for (const m of this.motoristas) {
      m.linha?.trocar(linhas, rede);
      const segue = m.trocarRede(rede);
      if (!this.naRua(m) || m.solto) continue;
      if (!segue) {
        this.entradas.fora.add(m);
        continue;
      }
      // o que estava medido em metros da rua antiga: ela pode começar agora noutro ponto
      const andou = (id: string): number => {
        const [a, b] = [antes.vias.get(id)?.linha, rede.vias.get(id)?.linha];
        if (!a || !b) return NaN;
        return Math.abs(a.total - b.total) < 1e-3 ? 0 : b.achar(m.pose.x, m.pose.z).s - a.achar(m.pose.x, m.pose.z).s;
      };
      m.ocupa = m.ocupa.map((o) => ({ via: o.via, de: o.de + andou(o.via), ate: o.ate + andou(o.via) })).filter((o) => !Number.isNaN(o.de));
      if (m.chegada && andou(m.chegada.via) !== 0) this.desistir(m);
    }
  }

  private jeito(): Jeito {
    const [a, b, c] = [this.sorte(), this.sorte(), this.sorte()];
    // um tranquilo, um apressado, um que olha três vezes antes de ir, e os outros
    if (a < 0.2) return { pressa: 0.78 + a * 0.35, folga: 1.4 + b * 0.5, paciencia: 6 + c * 4, espia: 0.8 + b * 0.5 };
    if (a > 0.82) return { pressa: 1.06 + (a - 0.82) * 0.6, folga: 1 + b * 0.2, paciencia: 1.8 + c * 1.6, espia: 0.3 + b * 0.2 };
    if (b > 0.85) return { pressa: 0.85 + a * 0.1, folga: 1.4 + b * 0.3, paciencia: 5 + c * 3, espia: 1.6 + c };
    return { pressa: 0.88 + a * 0.2, folga: 1.1 + b * 0.5, paciencia: 2.5 + c * 5, espia: 0.5 + c * 0.5 };
  }

  por(veiculo: Veiculo = CARRO, jeito = this.jeito()): Motorista {
    const m: Motorista = new Motorista(this.motoristas.length, veiculo, jeito, this.rede, (d) => m.linha?.escolher(d, this.rede) ?? m.guia?.(d) ?? d[Math.floor(this.sorte() * d.length)]!);
    m.trilha = (via) => this.folgas.trilha(via, veiculo.largura);
    this.motoristas.push(m);
    this.entradas.fora.add(m);
    return m;
  }

  /** Um ônibus que faz uma destas voltas, sempre pelas mesmas ruas, e para nos pontos delas. */
  porOnibus(veiculo: Veiculo, linhas: readonly (readonly string[])[]): Motorista {
    const m = this.por(veiculo, { pressa: 0.85, folga: 1.6, paciencia: 5, espia: 1 });
    m.linha = new LinhaDeOnibus(linhas, this.sorte);
    return m;
  }

  /** Espalha os que ainda estão fora pelas ruas, longe uns dos outros. */
  espalhar(): void {
    this.medir();
    this.entradas.espalhar(() => this.medir());
  }

  /** Está na rua, e não esperando para entrar no bairro. */
  naRua(m: Motorista): boolean {
    return !this.fora.has(m);
  }

  /** Está na rua, no comando de quem dirige: nem fora do bairro, nem solto por uma batida. */
  dirige(m: Motorista): boolean {
    return !m.solto && !m.naVaga && !this.fora.has(m);
  }

  /** Só passeia: pode receber um destino. */
  livre(m: Motorista): boolean {
    return this.dirige(m) && !m.chegada && !m.manobra && !m.contorna && !m.cedeu && m.espera <= 0;
  }

  /** Parado numa vaga, com a saída dela já escolhida: por onde volta para a rua. */
  estacionar(m: Motorista, via: Via, s: number, saida: Manobra): void {
    m.largar(via.id, s);
    m.manobra = saida;
    m.naVaga = saida.presa = true;
    this.entradas.fora.delete(m);
  }

  avisar(e: EventoTransito): void {
    for (const f of this.ouvintes) f(e);
  }

  /** Uma batida tirou o carro da mão de quem dirige: ele fica onde a física o deixar, e os outros o contornam. */
  soltar(m: Motorista, onde: Solto): void {
    m.solto = onde;
    m.alerta = true;
    m.seta = 0;
    m.manobra = m.chegada = m.guia = m.recua = null;
    m.retorna = m.encosta = m.aguarda = m.deve = false;
    m.contorna = m.cedeu = m.teima = 0;
    m.ocupa = [];
    m.maximo = Infinity;
    m.passes.clear();
    m.apertos.clear();
  }

  /** O carro batido some da rua e volta por outra entrada. */
  recolher(m: Motorista): void {
    m.solto = null;
    m.alerta = m.naVaga = m.vazio = false;
    m.fala = null;
    this.entradas.fora.add(m);
  }

  /** O carro batido tenta voltar para uma faixa perto dele. `frente` e `tras` são os eixos. Devolve falso se não dá, ou não dá agora. */
  retomar(m: Motorista, frente: P2, tras: P2): boolean {
    const rumo = Math.atan2(frente[0] - tras[0], frente[1] - tras[1]);
    const { comprimento, balanco } = m.veiculo;
    let melhor: { t: Trecho; s: number; longe: number } | null = null;
    for (const t of m.rota) {
      if (t.ini > m.s + 25) break;
      // ficou parado numa rua que não está mais na rede
      if (this.rede.vias.get(t.via.id) !== t.via) continue;
      const { s, longe } = t.via.linha.achar(frente[0], frente[1]);
      if (longe < (melhor?.longe ?? VOLTA.longe) && Math.abs(anguloEntre(t.via.linha.em(s).rumo, rumo)) < VOLTA.torto) melhor = { t, s: s + balanco, longe };
    }
    if (!melhor) return false;
    const { t, s } = melhor;
    // na fila os outros estão a dois metros dele: só não pode haver ninguém no mesmo lugar
    if (this.quem(t.via.id).some((o) => !m.atravessa.has(o.m) && o.tras < s + 0.4 && o.frente > s - comprimento - 0.4)) return false;
    const { solto } = m;
    // quem encostou atrás ou do lado não o segura; de nariz com alguém, só sai dali de ré
    const [dx, dz] = [Math.sin(rumo), Math.cos(rumo)];
    const nariz = m.pose;
    const dele = { tipo: 'caixa', ...nariz, hx: m.veiculo.largura / 2, hz: comprimento / 2 } as const;
    const naFrente = this.estorvos.some((e) => e.quem !== m && !(e.quem && m.atravessa.has(e.quem)) && (e.forma.x - nariz.x) * dx + (e.forma.z - nariz.z) * dz > comprimento * 0.35 && encostados(dele, e.forma));
    m.retomar(t.ini + s, frente, tras);
    if (naFrente && !this.darRe(m, UM_POUCO, true)) {
      this.soltar(m, solto!);
      return false;
    }
    // parado dentro do cruzamento, acaba de sair dele
    const i = m.rota.indexOf(t);
    if (t.via.passa && i >= 0) for (const q of this.ateSair(m, i)) if (q.via.passa) m.passes.add(q);
    return true;
  }

  avancar(dt: number): void {
    this.sobra = Math.min(0.25, this.sobra + dt);
    while (this.sobra >= PASSO_RUA) {
      this.sobra -= PASSO_RUA;
      this.passo(PASSO_RUA);
    }
  }

  private quem(via: string): readonly NaVia[] {
    return this.naVia.get(via) ?? VAZIO;
  }

  private medir(): void {
    this.naVia = new Map();
    const por = (via: string, n: NaVia) => {
      const l = this.naVia.get(via);
      if (l) l.push(n);
      else this.naVia.set(via, [n]);
    };
    for (const m of this.motoristas) {
      if (!this.dirige(m)) continue;
      for (const o of m.ocupa) por(o.via, { m, tras: o.de, frente: o.ate, parado: true });
      if (m.manobra) continue;
      const tras = m.s - m.veiculo.comprimento;
      for (const { via, ini } of m.rota) {
        if (ini > m.s || ini + via.linha.total < tras) continue;
        const n: NaVia = { m, tras: tras - ini, frente: m.s - ini };
        // vai voltar de ré para a vaga que acabou de passar: quem vem atrás espera antes dela
        const vaga = m.chegada?.via === via.id && !m.chegada.plano.frontal ? m.chegada.plano.de : Infinity;
        if (n.frente > vaga && n.tras > vaga) Object.assign(n, { tras: vaga, parado: true });
        por(via.id, n);
      }
    }
  }

  private passo(dt: number): void {
    this.tempo += dt;
    this.medir();
    this.folgas.passo(this.tempo);
    this.olharQuemJoga();
    this.saindo = this.motoristas.filter((m) => m.naVaga && m.pede && this.naRua(m));
    this.licenca.olhar(this.andouEm);
    for (const m of this.motoristas) {
      this.licenca.passo(m, dt);
      if (!this.dirige(m)) continue;
      this.destrava.contar(m, dt);
      this.dirigir(m, dt);
    }
    for (const m of this.motoristas) if (this.dirige(m) && m.acabou) this.entradas.fora.add(m);
    this.entradas.passo(this.motoristas, () => this.medir());
  }

  private dirigir(m: Motorista, dt: number): void {
    if (m.manobra) return this.manobrar(m, dt);
    if (this.licenca.espera(m)) return m.passo(dt, [{ metros: 0.05, v: 0, sobra: 0.35 }]);
    const frente: Frente[] = [];
    if (m.chegada) this.chegando(m, m.chegada, frente);
    if (!m.manobra) this.retornando(m, frente);
    if (m.manobra) return;
    const olho = this.destrava.passo(m, dt);
    if (olho) {
      if (m.manobra) return;
      const ponto = m.linha?.passo(m, this.rede, dt) ?? null;
      if (ponto !== null) olho.push({ metros: ponto, v: 0, sobra: 0.25 });
      m.passo(dt, [...frente, ...olho]);
      m.seta = this.seta(m);
      return;
    }
    const lider = this.lider(m);
    if (lider) {
      frente.push(lider);
      const boca = this.boca(m, lider);
      if (boca !== null) frente.push({ metros: Math.max(0.05, boca), v: 0, sobra: 0.4 });
    }
    const longo = this.aoLadoDoLongo(m);
    if (longo) frente.push(longo);
    frente.push(...this.apertada.passo(m, lider?.metros ?? Infinity, dt));
    const vez = this.cruzamentos(m, lider?.metros ?? Infinity);
    if (vez !== null) frente.push({ metros: vez, v: 0, sobra: 0.35 });
    const faixa = this.faixas(m);
    if (faixa !== null) frente.push({ metros: faixa, v: 0, sobra: 0.35 });
    const barreira = this.barreira(m);
    if (barreira) frente.push(barreira);
    const noMeio = this.destrava.noMeio(m);
    if (noMeio) frente.push(noMeio);
    if (m.cedeu) this.segurar(m, frente, dt);
    const sai = this.deixarSair(m, dt);
    if (sai !== null) frente.push({ metros: Math.max(0.05, sai), v: 0, sobra: 0.5 });
    const ponto = m.linha?.passo(m, this.rede, dt) ?? null;
    if (ponto !== null) frente.push({ metros: ponto, v: 0, sobra: 0.25 });
    if (m.espera > 0) {
      m.espera -= dt;
      frente.push({ metros: 0.05, v: 0, sobra: 0.35 });
    }
    m.naVez = vez !== null && vez < 4 && m.v < 0.3 ? m.naVez + dt : 0;
    const v = m.v;
    m.passo(dt, frente);
    this.reclamar(m, barreira, v, dt);
    m.seta = this.seta(m);
  }

  /** Está chegando à vaga: seta, pé no freio e, no lugar certo, a manobra. */
  private chegando(m: Motorista, c: Chegada, frente: Frente[]): void {
    const t = m.rota.find((q) => q.via.id === c.via && q.ini + c.plano.s > m.s - 1.2);
    if (!t) {
      // passou do ponto, ou a rota não vai mais por ali
      if (!m.guia) this.desistir(m);
      return;
    }
    const falta = t.ini + c.plano.s - m.s;
    if (falta > 60) return;
    m.maximo = Math.sqrt((c.plano.frontal ? 1.9 : 2.4) ** 2 + 2 * 1.3 * Math.max(0, falta - 1));
    if (!c.plano.frontal) frente.push({ metros: Math.max(0.05, falta + 0.3), v: 0, sobra: 0.3 });
    const chegou = c.plano.frontal ? falta < 0.15 : falta < 0.9 && m.v < 0.15;
    if (!chegou) return;
    const como = c.comecar();
    if (como === 'espera') return;
    this.desistir(m);
    if (como === 'foi') m.passes.clear();
  }

  /** A rua não tem saída: perto do fim dela, com a outra faixa livre, dá a volta. */
  private retornando(m: Motorista, frente: Frente[]): void {
    const i = m.rota.findIndex((q) => q.via.retorno && q.ini + q.via.linha.total > m.s);
    const { via, ini } = m.rota[Math.max(0, i)]!;
    // vai parar antes, numa vaga desta mesma rua
    if (i < 0 || m.chegada?.via === via.id) {
      if (m.ocupa.length) m.ocupa = [];
      if (!m.chegada) m.maximo = Infinity;
      m.semSaida = false;
      return;
    }
    const { s, pernas, toma: [vem, vai] } = via.retorno!;
    const { balanco, entreEixos } = m.veiculo;
    const falta = ini + s + RETO * 0.7 + entreEixos + balanco - m.s;
    if (falta > 40) return;
    m.semSaida = falta < -RETO * 0.3;
    if (m.semSaida) {
      // passou do lugar da volta: vem de ré até ele
      if (m.v < 0.1 && (m.tenta -= PASSO_RUA) <= 0) {
        m.tenta = OUTRA_RE;
        if (this.darRe(m, RETO * 0.5 - falta) > 0) return;
      }
      return void frente.push({ metros: Math.max(0.05, ini + via.linha.total - m.s), v: 0, sobra: 0.5 });
    }
    m.maximo = Math.min(m.chegada ? m.maximo : Infinity, Math.sqrt(1.9 ** 2 + 2 * 1.3 * Math.max(0, falta - 1)));
    const outra = via.depois[0]!;
    const minha = { via: via.id, de: vem[0], ate: vem[1] };
    const outroAntes = this.quem(via.id).some((o) => o.m !== m && o.frente > m.s - ini + 0.5 && o.tras < vem[1]);
    // quem vem atrás espera antes do lugar da volta; a vez é do primeiro da fila
    m.ocupa = falta < 25 && !outroAntes ? [minha] : [];
    if (outroAntes || this.quem(outra).some((o) => o.m !== m && o.tras < vai[1] && o.frente > vai[0] - 1)) {
      return void frente.push({ metros: Math.max(0.05, falta + 0.3), v: 0, sobra: 0.3 });
    }
    if (falta > RETO * 0.5) return;
    m.ocupa = [minha, { via: outra, de: vai[0], ate: vai[1] }];
    m.manobra = new Manobra(pernas, entreEixos, false, 2.6, m.v, m.s - balanco - entreEixos - ini - s, NO_FIM_DA_RUA);
    m.retorna = true;
    m.seta = 1;
    m.maximo = Infinity;
    m.passes.clear();
  }

  /** Segue pela rua sem destino. */
  desistir(m: Motorista): void {
    m.chegada = m.guia = null;
    m.maximo = Infinity;
  }

  /** Um passo da manobra: para se há alguém no caminho dela e devolve a faixa assim que saiu dela. */
  private manobrar(m: Motorista, dt: number): void {
    const b = m.manobra!;
    let livre = Infinity;
    let doJogador = false;
    const perto: { f: CarroVisto['forma']; jogador: boolean }[] = [];
    const [aqui, logo] = [b.em(), caixaNoEixo(m.veiculo, b.em(1.2), 0.35)];
    for (const { forma, jogador, quem } of this.estorvos) {
      if (quem && m.atravessa.has(quem)) continue;
      if (forma.tipo === 'caixa') perto.push({ f: forma, jogador });
      else if (distancia(logo, forma.x, forma.z).d < forma.r) [livre, doJogador] = [0, jogador];
    }
    for (const o of this.motoristas) {
      if (o === m || !this.naRua(o) || m.atravessa.has(o)) continue;
      const p = o.pose;
      if (Math.hypot(p.x - aqui.x, p.z - aqui.z) < 11) perto.push({ f: { tipo: 'caixa', ...p, hx: o.veiculo.largura / 2, hz: o.veiculo.comprimento / 2 }, jogador: false });
    }
    const agora = caixaNoEixo(m.veiculo, aqui);
    for (const d of [0.7, 1.4]) {
      if (livre <= d) continue;
      const la = caixaNoEixo(m.veiculo, b.em(d));
      // de quem já está colado nele, só não chega mais perto
      const bate = perto.find(({ f }) => Math.hypot(f.x - aqui.x, f.z - aqui.z) < 14 && encostados(la, f, 0.12) && !(encostados(agora, f, 0.12) && Math.hypot(f.x - la.x, f.z - la.z) > Math.hypot(f.x - agora.x, f.z - agora.z)));
      if (bate) [livre, doJogador] = [d - 0.7, bate.jogador];
    }
    if (m.aindaNao && livre > 1 && m.aindaNao.every((o) => this.brecha(m, o.via, o.de, o.ate, 6, m.preso))) {
      Object.assign(m, { ocupa: m.aindaNao, aindaNao: null });
      b.presa = false;
    }
    const andou = b.passo(dt, livre);
    if (m.recua) return this.recuando(m, b, andou, dt);
    m.rodou += andou;
    if (m.retorna && b.acabou) {
      // daqui em diante a rota é a da outra faixa
      m.rota.splice(0, m.rota.indexOf(m.trecho(m.s)) + 1);
      return m.rota.length ? this.seguirViagem(m) : void this.entradas.fora.add(m);
    }
    if (b.entrando && m.ocupa.length && (b.acabou || this.saiuDaFaixa(m))) m.ocupa = [];
    m.a = 0;
    m.v = b.v;
    m.freando = b.v < 0.05;
    const antes = m.preso;
    m.preso = livre < 0.5 ? Math.max(0, antes) + dt : 0;
    if (doJogador) this.buzinar(m, antes);
    if (m.preso > LARGA_A_VAGA && !m.retorna && !m.aindaNao) this.largarAVaga(m, b);
  }

  /** Alguém parou no caminho da manobra e não sai: quem ainda está na vaga espera nela, e os outros seguem pela rua. */
  private largarAVaga(m: Motorista, b: Manobra): void {
    const [f, t] = m.eixos();
    const { linha } = m.trecho(m.s).via;
    const { s, longe } = linha.achar(f.x, f.z);
    const torto = Math.abs(anguloEntre(linha.em(s).rumo, Math.atan2(f.x - t.x, f.z - t.z)));
    if (longe < FORA_DA_FAIXA && torto < VOLTA.torto) return this.seguirViagem(m);
    if (b.entrando) return;
    b.presa = true;
    Object.assign(m, { aindaNao: m.ocupa, ocupa: [] });
  }

  /** Um passo da ré para dar passagem: ele volta pela rota, e no fim dela fica onde está. */
  private recuando(m: Motorista, b: Manobra, andou: number, dt: number): void {
    const r = m.recua!;
    m.s += andou;
    r.andou -= andou;
    r.parado = b.v < 0.05 ? r.parado + dt : 0;
    Object.assign(m, { a: 0, v: b.v, freando: b.v < 0.05 });
    if (!b.acabou && r.parado < 5) return;
    const [f, t] = m.eixos();
    m.manobra = null;
    // saiu de ré do cruzamento: a vez volta para os outros
    for (const p of m.passes) if (p.ini > m.s - 0.5) m.passes.delete(p);
    const linha = m.em(m.s - m.veiculo.balanco, 0);
    m.retomar(m.s, [f.x, f.z], [t.x, t.z], (f.x - linha.x) * Math.cos(linha.rumo) - (f.z - linha.z) * Math.sin(linha.rumo));
    if (r.segura) Object.assign(m, { cedeu: this.tempo, deve: true });
    else m.querLado = 0;
  }

  /**
   * Dá ré pela rua, até `quer` metros, para outro passar; quem está atrás dele volta junto. Com `segura`, depois fica
   * no canto até a frente abrir. Devolve quantos metros vai, ou zero se não há como.
   */
  darRe(m: Motorista, quer: number, segura = false, fila = 0, reto = false): number {
    if (fila >= FILA_DE_RE || m.manobra || !this.dirige(m) || m.v > 0.3 || (m.linha && m.linha.portas > 0)) return 0;
    const { comprimento } = m.veiculo;
    const tras = m.s - comprimento;
    const { x, z } = m.pose;
    const estorva = this.quietos(x, z, quer + 8);
    for (const e of this.estorvos) if (e.quem !== m && !(e.quem && m.atravessa.has(e.quem)) && !estorva.includes(e.forma) && Math.hypot(e.forma.x - x, e.forma.z - z) < quer + 8) estorva.push(e.forma);
    for (const o of this.motoristas) if (o !== m && o.naVaga && this.naRua(o) && Math.hypot(o.pose.x - x, o.pose.z - z) < quer + 8) estorva.push(caixaNoEixo(o.veiculo, o.eixos()[1]));
    let metros = quer;
    // gente na faixa que ficou para trás, e quem vem logo atrás dele
    let atras: { o: NaVia; falta: number } | null = null;
    for (const { via, ini } of m.rota) {
      if (ini > m.s) break;
      for (const f of via.faixas) if (ini + f.s < tras && this.aPe(f.travessia) !== 'ninguém') metros = Math.min(metros, tras - ini - f.fim - 0.3);
      for (const o of this.quem(via.id)) {
        const falta = tras - ini - o.frente;
        if (o.m !== m && !m.atravessa.has(o.m) && falta > -0.5 && falta < (atras?.falta ?? quer + 6)) atras = { o, falta };
      }
    }
    // a esquina de trás também serve, se ninguém passa por ela
    const esquina = this.esquinaLivre(m);
    const planejar = (d: number) => planejarRe(m, d, estorva, esquina, reto);
    let re = planejar(metros);
    if (!re) return 0;
    if (atras && atras.falta - 1 < re.metros) {
      const cabe = atras.falta - 1;
      metros = cabe + (atras.o.parado ? 0 : this.darRe(atras.o.m, re.metros - cabe + 0.3, false, fila + 1, reto));
      re = metros < RE_MINIMA ? null : metros < re.metros ? planejar(metros) : re;
      if (!re) return 0;
    }
    for (const p of [...m.passes]) if (p.ini > tras) m.passes.delete(p);
    if (esquina && tras - re.metros < esquina.ini + esquina.via.linha.total) m.passes.add(esquina);
    m.apertos.clear();
    const { preso } = m;
    m.manobra = manobraDeRe(m.veiculo, re.poses);
    m.ocupa = m.rota.filter((t) => t.ini < m.s && t.ini + t.via.linha.total > tras - re.metros).map((t) => ({ via: t.via.id, de: tras - re.metros - t.ini, ate: m.s - t.ini }));
    Object.assign(m, { contorna: 0, cedeu: 0, seta: 0, naVez: 0, teima: 0, naGuia: 0, preso, recua: { andou: 0, parado: 0, segura } });
    return re.metros;
  }

  /** O cruzamento de onde ele acabou de sair, se dá para voltar um pouco para dentro dele. */
  private esquinaLivre(m: Motorista): Trecho | null {
    const t = m.trecho(m.s - m.veiculo.comprimento);
    const e = t.via.passa ? t : m.rota[m.rota.indexOf(t) - 1];
    if (!e?.via.passa) return null;
    const cruza = new Set(e.via.passa.cruza.map((q) => q.via));
    if (this.motoristas.some((o) => o !== m && !m.atravessa.has(o) && this.dirige(o) && [...o.passes].some((q) => cruza.has(q.via.id)))) return null;
    return [...cruza].some((v) => this.vemVindo(m, v, 5)) ? null : e;
  }

  /** Deu ré para quem está na frente e continua no canto: segue quando ele passa ou abre caminho, ou desvia se ele não se mexe. */
  private segurar(m: Motorista, frente: Frente[], dt: number): void {
    const b = this.barreira(m, 0);
    if (!b || b.v > 0.8) {
      // quem foi embora para a frente, ou chegou para o lado, abriu caminho
      Object.assign(m, { cedeu: 0, querLado: 0, preso: 0 });
      return;
    }
    frente.push({ metros: 0.05, v: 0, sobra: 0.3 });
    const ha = this.tempo - m.cedeu;
    if (ha < ESPEROU || (m.tenta -= dt) > 0) return;
    m.tenta = 0.5;
    if (this.darAVolta(m, b)) m.cedeu = 0;
    else if (b.metros < 4 && this.deFrente(m, b.estorvo)) this.darRe(m, UM_POUCO, true);
  }

  private saiuDaFaixa(m: Motorista): boolean {
    const c = caixaNoEixo(m.veiculo, m.manobra!.em());
    const [s, k] = [Math.sin(c.rumo), Math.cos(c.rumo)];
    return m.ocupa.every(({ via }) => {
      const linha = this.rede.vias.get(via)?.linha;
      return !linha || [1, -1].every((f) => [1, -1].every((l) => Math.abs(linha.achar(c.x + s * c.hz * f + k * c.hx * l, c.z + k * c.hz * f - s * c.hx * l).lado) > 1.05));
    });
  }

  /** Acabou de sair da vaga: dali em diante segue a rota como os outros. */
  seguirViagem(m: Motorista): void {
    const v = m.manobra?.v ?? 0;
    const [f, t] = m.eixos();
    const { via, ini } = m.trecho(m.s);
    m.manobra = null;
    m.retomar(ini + via.linha.achar(f.x, f.z).s + m.veiculo.balanco, [f.x, f.z], [t.x, t.z]);
    m.v = v;
  }

  /** O carro da frente na rota, contando quem ainda não acabou de sair da mesma faixa. */
  private lider(m: Motorista): Frente | null {
    let melhor: Frente | null = null;
    m.atrasDe = null;
    const ver = (o: NaVia, ini: number) => {
      if (o.m === m || ini + o.frente <= m.s || m.atravessa.has(o.m)) return;
      const metros = ini + o.tras - m.s;
      if (metros < (melhor?.metros ?? OLHA)) melhor = { metros, v: o.parado ? 0 : o.m.v, sobra: this.destrava.procura(o.m) ? FOLGA_VOLTA : FOLGA };
      if (melhor?.metros === metros && metros < NA_FILA) m.atrasDe = o.m;
    };
    for (const { via, ini } of m.rota) {
      if (ini + via.linha.total < m.s || ini > m.s + OLHA) continue;
      for (const o of this.quem(via.id)) ver(o, ini);
      const { esquerda, direita, mesmoSentido } = via.aoLado ?? {};
      // quem está dando a volta em alguém ocupa também a faixa do lado
      if (mesmoSentido) {
        for (const o of esquerda ? this.quem(esquerda) : VAZIO) if (o.m.lado < -0.7) ver(o, ini);
        for (const o of direita ? this.quem(direita) : VAZIO) if (o.m.lado > 0.7) ver(o, ini);
      }
      for (const j of via.passa?.junto ?? []) for (const o of this.quem(j.via)) if (o.tras < j.ate) ver(o, ini);
    }
    return melhor;
  }

  /** Metros até a linha em que precisa esperar, ou nulo se pode seguir. */
  private cruzamentos(m: Motorista, lider: number): number | null {
    for (const [i, t] of m.rota.entries()) {
      // antes ainda dá a volta no fim da rua
      if (t.via.retorno && t.ini + t.via.linha.total > m.s) return null;
      if (!t.via.passa || i === 0 || t.ini + t.via.linha.total < m.s) continue;
      if (t.ini > m.s + OLHA) return null;
      const antes = m.rota[i - 1]!;
      // estaciona antes de chegar lá: não toma a vez de ninguém
      if (m.chegada && antes.via.id === m.chegada.via) return null;
      const retem = antes.via.faixas.find((f) => f.s > antes.via.linha.total / 2);
      let linha = (retem ? antes.ini + retem.s : t.ini - 1) - m.s;
      if (m.passes.has(t)) {
        // fechou antes de chegar na linha, e ainda dá para parar
        const cor = this.cor(t.via);
        if (linha < 0.7 || m.contorna || !cor || cor === 'verde' || (m.v * m.v) / (2 * linha) > FREIA_NO_AMARELO) continue;
        m.passes.delete(t);
        m.apertos.clear();
      }
      // já passou da linha: segura antes de entrar
      if (linha < -0.8) linha = Math.max(0.05, t.ini - 0.3 - m.s);
      // quem está atrás de outro na fila não reserva a vez
      if (linha > m.paraEm + 7 || lider < linha) return linha;
      const ate = this.ateSair(m, i);
      // no PARE para mesmo, dá uma olhada e só então vai
      if (t.via.passa.pare && linha > -0.8 && m.naVez < m.jeito.espia) return linha;
      if (!this.podePassar(m, t, ate, linha)) return linha;
      for (const q of ate) if (q.via.passa) m.passes.add(q);
    }
    return null;
  }

  /** A cor do farol que cuida desta passagem, agora ou daqui a `mais` segundos; sem farol, nulo. */
  cor(via: Via, mais = 0): Cor | null {
    const { cruzamento = '', grupo = null } = via.passa ?? {};
    return grupo ? this.rede.farois.get(cruzamento)!.cor(grupo, this.tempo + this.sinal + mais) : null;
  }

  /**
   * Da passagem `i` até a primeira rua em que o carro cabe inteiro. Numa rotatória, ou onde um cruzamento cola no
   * outro, só se entra com o caminho livre até o fim: quem parasse no meio trancaria todo mundo.
   */
  ateSair(m: Motorista, i: number): Trecho[] {
    let k = i + 1;
    while (k + 2 < m.rota.length && m.rota[k]!.via.linha.total < m.veiculo.comprimento + CABE) k += 2;
    return m.rota.slice(i, k + 1);
  }

  private podePassar(m: Motorista, t: Trecho, ate: readonly Trecho[], linha: number): boolean {
    const p = t.via.passa!;
    const saida = ate.at(-1)!;
    const c = m.veiculo.comprimento;
    const cor = this.cor(t.via);
    // quem passou o verde inteiro na linha, vendo os outros virem de frente, vai no amarelo
    const suaVez = m.naVez > ESPEROU_O_VERDE && this.cor(t.via, SAIR_DA_LINHA) !== 'vermelho';
    if (cor === 'vermelho' || (cor === 'amarelo' && !suaVez && (m.v < 2.5 || (m.v * m.v) / (2 * Math.max(0.1, linha)) < FREIA_NO_AMARELO))) return false;
    const cruza = new Set(ate.flatMap(({ via }) => via.passa?.cruza.map((q) => q.via) ?? []));
    for (const o of this.motoristas) {
      if (o === m || !this.dirige(o)) continue;
      if (!m.atravessa.has(o)) for (const w of o.passes) if (cruza.has(w.via.id)) return false;
      // quem está ali há um tempão não fica vendo os outros passarem
      if (o.naVez > CANSA && o.naVez > m.naVez && this.passaria(o, cruza)) return false;
    }
    // não para em cima do cruzamento
    if (this.cheia(saida.via, c) || (m.naVez < CANSA && this.fechada(m, saida.via))) return false;
    const tempo = (linha + 5 + t.via.linha.total + c) / Math.max(3.2, (m.v + 6) / 2);
    for (const q of p.cruza) if (q.cede && this.vemVindo(m, q.via, tempo + 0.8)) return false;
    return !this.jogadorPassa(m, t) && this.apertada.daEsquina(m, saida);
  }

  private cheia(via: Via, comprimento: number): boolean {
    return this.quem(via.id).some((o) => o.tras < comprimento + 5 && o.m.v < 2.2);
  }

  /** Quem joga, ou alguém que bateu, está parado logo depois da esquina, no meio da faixa: não há onde caber antes dele. */
  private fechada(m: Motorista, via: Via): boolean {
    const { comprimento, largura } = m.veiculo;
    return this.estorvos.some(({ forma, vx, vz, jogador, quem }) => {
      if (forma.tipo !== 'caixa' || (!jogador && !quem) || Math.hypot(vx, vz) > 0.8) return false;
      const { s, lado, longe } = via.linha.achar(forma.x, forma.z);
      return longe < 6 && s > 0.1 && s - forma.hz < comprimento + 2 && Math.abs(lado) < largura / 2 + forma.hx - 0.1;
    });
  }

  /**
   * Virando, um ônibus joga a traseira para fora. Numa rua de duas faixas no mesmo sentido, quem vem na do lado não emparelha
   * com ele nesta hora, e ele só começa a virar depois que passou quem já estava ali.
   */
  private aoLadoDoLongo(m: Motorista): Frente | null {
    const { via, ini } = m.trecho(m.s);
    if (!via.aoLado?.mesmoSentido) return null;
    const vira = (o: Motorista): Trecho | null => {
      const w = o.veiculo.comprimento > LONGO ? o.rota.find((q) => q.via.passa && q.ini + q.via.linha.total > o.s) : undefined;
      return w?.via.passa!.vira && w.ini - o.s < VAI_VIRAR ? w : null;
    };
    const eu = vira(m);
    const [frente, tras] = [m.s - ini, m.s - ini - m.veiculo.comprimento];
    let melhor: Frente | null = null;
    for (const id of [via.aoLado.esquerda, via.aoLado.direita]) {
      for (const o of id ? this.quem(id) : VAZIO) {
        const passou = o.tras > frente;
        if (eu && o.frente > tras && !passou && (o.m.v > 0.5 || o.frente > frente)) melhor = { metros: Math.max(0.05, eu.ini - m.s), v: 0, sobra: 0.4 };
        else if (!eu && passou && vira(o.m)) melhor = { metros: Math.max(0.05, o.tras - frente), v: o.m.v, sobra: 1 };
      }
    }
    return melhor;
  }

  /** Dá para tomar este pedaço da rua por `tempo` segundos sem atrapalhar quem vem? Depois de esperar muito, basta que dê para ele frear. */
  brecha(m: Motorista, via: string, de: number, ate: number, tempo: number, esperou: number): boolean {
    const linha = this.rede.vias.get(via)?.linha;
    if (!linha) return true;
    if (this.quem(via).some((o) => o.m !== m && o.tras < ate + 0.8 && o.frente > de - 1.2)) return false;
    if (this.apertada.dentro(this.rede.vias.get(via)!, de, ate, true)) return false;
    const falta = (o: Motorista): number => {
      const w = o.rota.find((t) => t.via.id === via);
      return w ? w.ini + de - o.s : -1;
    };
    // atrás de quem parou para ele sair, ninguém vem
    const segura = Math.min(...this.motoristas.filter((o) => o.cedeA === m && o.v < 0.3).map(falta).filter((d) => d >= 0));
    for (const o of this.motoristas) {
      if (o === m || !this.dirige(o) || o.manobra) continue;
      const d = falta(o);
      if (d >= segura || d < 0 || d > OLHA || d / Math.max(3, o.v) > tempo) continue;
      if (esperou > 10 && d > o.paraEm + 5) continue;
      return false;
    }
    return !this.vemDeFora(linha.em((de + ate) / 2), (ate - de) / 2, tempo);
  }

  /** Quem não é do trânsito chega a menos de `raio` metros daqui antes de `tempo`? */
  private vemDeFora({ x, z }: { x: number; z: number }, raio: number, tempo: number): boolean {
    return this.estorvos.some((e) => {
      const [dx, dz] = [x - e.forma.x, z - e.forma.z];
      const longe = Math.hypot(dx, dz) || 1;
      const vem = (e.vx * dx + e.vz * dz) / longe;
      return vem > 1.2 && longe < 60 && (longe - raio) / vem < tempo;
    });
  }

  /** Quem espera na linha só não vai porque o caminho dele cruza com este? */
  private passaria(o: Motorista, cruza: ReadonlySet<string>): boolean {
    const i = o.rota.findIndex((w) => w.via.passa && w.ini > o.s);
    if (i < 0) return false;
    const cor = this.cor(o.rota[i]!.via);
    if (cor && (cor !== 'verde' || o.naVez < CANSA_NO_FAROL)) return false;
    const ate = this.ateSair(o, i);
    return ate.some((w) => cruza.has(w.via.id)) && !this.cheia(ate.at(-1)!.via, o.veiculo.comprimento);
  }

  /** Alguém com preferência chega ao cruzamento, por esta via, antes de `tempo`? */
  vemVindo(m: Motorista, via: string, tempo: number): boolean {
    if (this.cor(this.rede.vias.get(via)!) === 'vermelho') return false;
    for (const o of this.motoristas) {
      if (o === m || !this.dirige(o)) continue;
      const w = o.rota.find((x) => x.via.id === via && x.ini > o.s - 1);
      if (!w || w.ini - o.s > OLHA) continue;
      if (o.v < 0.4) {
        // os dois parados: vai quem espera há mais tempo, e ninguém espera para sempre
        if (o.naVez > 0 && (o.naVez > m.naVez || (o.naVez === m.naVez && o.id < m.id)) && m.naVez < 5) return true;
        continue;
      }
      if ((w.ini - o.s) / Math.max(2.5, o.v) < tempo) return true;
    }
    return false;
  }

  /** O carro do jogador está dentro do cruzamento, ou vai estar logo? */
  private jogadorPassa(m: Motorista, t: Trecho): boolean {
    for (const e of this.estorvos) {
      if (!e.jogador) continue;
      for (let s = 0; s <= t.via.linha.total; s += 1.5) {
        const p = t.via.linha.em(s);
        if (Math.hypot(e.forma.x - p.x, e.forma.z - p.z) > 30) break;
        for (const q of [0, 0.7, 1.4]) if (distancia({ ...e.forma, x: e.forma.x + e.vx * q, z: e.forma.z + e.vz * q }, p.x, p.z).d < m.veiculo.largura / 2 + 0.4) return true;
      }
    }
    return false;
  }

  /** Metros até a faixa de pedestre em que precisa parar. */
  private faixas(m: Motorista): number | null {
    let melhor: number | null = null;
    for (const { via, ini } of m.rota) {
      if (ini > m.s + OLHA) break;
      for (const f of via.faixas) {
        const d = ini + f.s - m.s;
        if (d < -0.5 || d > m.paraEm + 9 || (melhor !== null && d > melhor)) continue;
        const quem = this.aPe(f.travessia);
        if (quem === 'ninguém') continue;
        const freada = (m.v * m.v) / (2 * Math.max(0.1, d));
        if (quem === 'passa' ? freada < 7 : freada < 2.6) melhor = Math.max(0.05, d);
      }
    }
    return melhor;
  }

  /** O que está em cima do caminho e não é do trânsito. Com `lado`, de um caminho assim afastado da linha. */
  private barreira(m: Motorista, lado?: number): Barreira | null {
    let melhor: Barreira | null = null;
    const ate = Math.min(OLHA, m.paraEm + 12);
    // quem está dando a volta, ou foi para o canto, já mediu o espaço: passa mais rente
    const rente = m.contorna > 0 || m.encosta || m.apertos.size > 0;
    const calma = this.tempo < this.manobrando;
    for (const e of this.estorvos) {
      if (e.quem && m.atravessa.has(e.quem)) continue;
      const meia = m.veiculo.largura / 2 + (rente || quieto(e) ? 0.08 : 0.25);
      const eixo = m.em(m.s);
      const longe = Math.hypot(e.forma.x - eixo.x, e.forma.z - eixo.z);
      const raio = e.forma.tipo === 'circulo' ? e.forma.r : Math.hypot(e.forma.hx, e.forma.hz);
      if (longe - raio > ate + 14 + Math.hypot(e.vx, e.vz) * 2) continue;
      // quem vem de frente na faixa dele chega na metade do tempo: vê de mais longe
      const contra = e.jogador ? Math.max(0, -e.vx * Math.sin(eixo.rumo) - e.vz * Math.cos(eixo.rumo)) : 0;
      const alcance = contra > CONTRA ? Math.min(OLHA, ate + contra * 2.5) : ate;
      for (let d = 0.2; d <= Math.min(alcance, melhor?.metros ?? alcance); d += 0.8) {
        const p = m.em(m.s + d, lado);
        const [ao, de] = [e.vx * Math.sin(p.rumo) + e.vz * Math.cos(p.rumo), Math.abs(e.vx * Math.cos(p.rumo) - e.vz * Math.sin(p.rumo))];
        const agora = distancia(e.forma, p.x, p.z).d < meia;
        const q = Math.min(2.2, d / Math.max(3, m.v));
        const logo = !agora && de > 0.8 && distancia({ ...e.forma, x: e.forma.x + e.vx * q, z: e.forma.z + e.vz * q }, p.x, p.z).d < meia + 0.3;
        if (!agora && !logo) continue;
        const parado = Math.hypot(e.vx, e.vz) < 0.5;
        melhor = { metros: d, v: contra > CONTRA ? ao : agora ? Math.max(0, ao) : 0, sobra: e.jogador && calma && !m.contorna ? FOLGA_MANOBRA : (e.jogador || e.quem) && parado && !m.contorna ? FOLGA_VOLTA : FOLGA * 0.8, estorvo: e };
        break;
      }
    }
    return melhor;
  }

  /** Buzina, e depois de um tempo dá a volta em quem parou no caminho. */
  private reclamar(m: Motorista, b: Barreira | null, vAntes: number, dt: number): void {
    const avisar = (tipo: EventoTransito['tipo']) => this.avisar({ tipo, quem: m });
    if (b?.estorvo.jogador && m.a < -4.2 && vAntes > 3 && m.preso >= 0) {
      avisar('susto');
      m.preso = -1.5;
    }
    if (m.preso < 0) return void (m.preso = Math.min(0, m.preso + dt));
    if (b?.estorvo.segura) return void (m.preso = 0);
    if (b && this.naContramao(m, b)) {
      m.apitou = this.tempo;
      avisar('buzina');
    }
    if (b && m.v > 0.4 && this.daParaVer(m, b)) this.darAVolta(m, b);
    if (b && this.procuraVaga(m, b) && (m.tenta -= dt) <= 0) {
      m.tenta = 0.5;
      // enquanto passa por ele, ele ainda anda um pouco
      if (this.darAVolta(m, b, AO_LARGO, b.v * ENQUANTO_PASSA)) return;
    }
    if (!b || m.v > 0.4) {
      if (m.deve && m.v > 1) {
        m.deve = false;
        if (!b) avisar('obrigado');
      }
      return void (m.preso = Math.max(0, m.preso - dt * 2));
    }
    const e = b.estorvo;
    if (e.jogador && this.esperaOFarol(m, e)) return void (m.preso = 0);
    const antes = m.preso;
    // quem está estacionando ganha tempo, e espaço
    const encostou = this.encostou(m, e);
    const calma = e.jogador && !encostou && this.tempo < this.manobrando;
    m.preso += calma ? (dt * m.jeito.paciencia) / CALMA : dt;
    if (calma && !m.contorna && b.metros < SEM_LUGAR && (m.outraRe -= dt) <= 0) {
      m.outraRe = OUTRA_RE;
      if (this.darRe(m, FOLGA_MANOBRA + 1 - b.metros, false, 0, true)) return;
    }
    if (e.jogador) this.buzinar(m, antes);
    const frente = this.deFrente(m, e);
    if (frente && e.jogador && !m.deve && m.preso > ESTRANHA) {
      m.deve = true;
      avisar('buzina');
    }
    if (m.cedeu || (m.tenta -= dt) > 0) return;
    m.tenta = 0.5;
    if ((encostou || (calma && m.preso > m.jeito.paciencia * LOGO)) && this.darAVolta(m, b, AO_LARGO)) return;
    if (m.preso > (frente ? TENTA_PASSAR : m.contorna ? 4 : m.jeito.paciencia + 1.5) && this.darAVolta(m, b)) return;
    if (m.preso > DA_RE && (frente || m.contorna)) this.darRe(m, this.ateOnde(m), true);
  }

  /** Quem joga vem de frente, na faixa dele, numa rua que diz a mão: uma buzinada curta, e outra só bem depois. */
  private naContramao(m: Motorista, { estorvo: e, metros }: Barreira): boolean {
    if (!e.jogador || this.tempo - m.apitou < OUTRO_APITO) return false;
    const { via, ini } = m.trecho(m.s + metros);
    if (!via.diz) return false;
    const { rumo } = via.linha.em(m.s + metros - ini);
    return e.vx * Math.sin(rumo) + e.vz * Math.cos(rumo) < -CONTRA;
  }

  /** Chegando, já vê que aquele carro não vai sair dali: atravessado ou de frente, e parado há um tempo. */
  private daParaVer(m: Motorista, b: Barreira): boolean {
    if (m.contorna || b.metros < 5 || b.metros > 18 || b.v > 0.1 || (m.tenta -= PASSO_RUA) > 0) return false;
    m.tenta = 0.5;
    return this.encostou(m, b.estorvo) || (this.deFrente(m, b.estorvo) && (b.estorvo.jogador ? this.tempo - this.andouEm > 4 && this.tempo > this.manobrando : quieto(b.estorvo)));
  }

  /** Quem joga vai a passo de gente, de seta ligada, à procura de onde parar: não é para ir atrás dele a rua inteira. */
  private procuraVaga(m: Motorista, { estorvo: e, v, metros }: Barreira): boolean {
    return !m.contorna && e.jogador && !e.re && !!(e.seta || e.alerta) && v > 0.1 && v < A_PASSO && metros < 14 && !this.deFrente(m, e) && !this.esperaOFarol(m, e);
  }

  /** Quem joga já parou rente à guia, e não é numa fila: dali não sai tão cedo, e o jeito é passar por ele. */
  private encostou(m: Motorista, e: Estorvo): boolean {
    if (!e.jogador || e.re || e.forma.tipo !== 'caixa' || this.tempo - this.andouEm < 1 || this.deFrente(m, e) || this.esperaOFarol(m, e)) return false;
    const { via } = m.trecho(m.s);
    const { x, z, rumo, hx, hz } = e.forma;
    const { s, lado } = via.linha.achar(x, z);
    if (Math.abs(Math.sin(rumo - via.linha.em(s).rumo)) > 0.2 || via.guia + lado - hx > RENTE) return false;
    return !this.quem(via.id).some((o) => o.tras > s + hz - 0.5 && o.tras < s + hz + 8);
  }

  noSinal(m: Motorista): boolean {
    return this.destrava.noSinal(m);
  }

  cabeNaMao(m: Motorista, metros: number): boolean {
    return this.destrava.cabeNaMao(m, metros);
  }

  /** Quem joga vem de frente, perto e na mão dele. */
  naMaoDele(m: Motorista): boolean {
    return this.licenca.naMaoDele(m);
  }

  /** Metros de ré para dar passagem: até o vão mais perto, ou só um pouco. */
  private ateOnde(m: Motorista): number {
    const vao = this.apertada.ateOVao(m);
    return Math.min(40, Number.isFinite(vao) ? Math.max(UM_POUCO, vao) : UM_POUCO + 2);
  }

  /** Está virado para ele, ou atravessado na rua: dali não vai sair para o mesmo lado. */
  private deFrente(m: Motorista, { forma }: Estorvo): boolean {
    return forma.tipo === 'caixa' && Math.cos(forma.rumo - m.em(m.s).rumo) < 0.5;
  }

  /** Quem está parado à frente dele só espera o sinal abrir. */
  private esperaOFarol(m: Motorista, e: Estorvo): boolean {
    if (this.deFrente(m, e)) return false;
    const t = m.rota.find((q) => q.via.passa && q.ini > m.s);
    const cor = t && t.ini - m.s < 26 ? this.cor(t.via) : null;
    return cor !== null && cor !== 'verde';
  }

  /** Quem espera pelo jogador buzina quando a paciência acaba, e torna a buzinar de tempos em tempos. `antes` é há quanto tempo já esperava no passo anterior. */
  private buzinar(m: Motorista, antes: number): void {
    const { paciencia } = m.jeito;
    const vez = (t: number) => Math.floor((t - paciencia) / (paciencia * 0.8 + 1.5));
    if (m.preso > paciencia && (antes <= paciencia || vez(m.preso) > vez(antes))) this.avisar({ tipo: 'buzina', quem: m });
  }

  /** Procura um lado com espaço para passar, sem ninguém vindo. Devolve se achou. */
  private darAVolta(m: Motorista, b: Barreira, folga = 0.2, anda = 0): boolean {
    const i = m.rota.indexOf(m.trecho(m.s));
    const t = m.rota[i]!;
    if (t.via.passa) return false;
    const { comprimento, largura } = m.veiculo;
    // até onde vai o que está parado
    let fim = b.metros;
    while (fim < 30 && distancia(b.estorvo.forma, m.em(m.s + fim, 0).x, m.em(m.s + fim, 0).z).d < largura / 2 + 1.6) fim += 0.5;
    const sai = m.s + fim + 0.5 + anda;
    // perto da esquina, só acaba a volta depois dela quem vai reto, e com a vez
    let ate: readonly Trecho[] = [];
    if (sai + comprimento + 4 > t.ini + t.via.linha.total) {
      const c = m.rota[i + 1];
      if (c?.via.passa?.vira !== 0 || sai + 5 > c.ini + c.via.linha.total) return false;
      ate = this.ateSair(m, i + 1);
      if (!m.passes.has(c) && !this.podePassar(m, c, ate, Math.max(0.1, c.ini - 1 - m.s))) return false;
    }
    const meio = m.em(m.s + fim / 2, 0);
    const parados = this.quietos(meio.x, meio.z, fim / 2 + 9);
    const naLinha = (m.travado < 12 && this.destrava.pertoDoFarol(m)) || this.licenca.naMaoDele(m);
    const outra = this.folgas.outra(t.via);
    const naRuaToda = outra ? outra.linha.achar(meio.x, meio.z).longe + outra.guia : t.via.aoLado?.esquerda ? Infinity : (t.via.livre?.esquerda ?? t.via.largura / 2);
    for (const lado of [0, -0.4, -0.8, 1.2, 1.6, 2, 2.4, 2.8, 3.2, -1.2, -1.6]) {
      if (lado > 1 && naLinha) continue;
      if (Math.abs(lado - m.lado) < 0.15 || lado > naRuaToda - largura / 2 - 0.1 || -lado > t.via.guia - largura / 2 - 0.1) continue;
      if (Math.abs(lado) > t.via.largura / 2 - largura / 2 && !this.ladoLivre(m, t, sai, lado > 0 ? 'esquerda' : 'direita')) continue;
      if (!this.cabe(m, lado, sai, parados, folga)) continue;
      if (m.v < 0.3 && !m.contorna) m.espera = Math.max(m.espera, AVISA);
      m.querLado = lado;
      m.contorna = sai;
      for (const q of ate) if (q.via.passa) m.passes.add(q);
      return true;
    }
    return false;
  }

  private cabe(m: Motorista, lado: number, ate: number, parados: readonly Forma2[], folga: number): boolean {
    const [meia, larga] = [m.veiculo.largura / 2 + 0.2, m.veiculo.largura / 2 + folga];
    const falta = lado - m.lado;
    for (let s = m.s; s <= ate; s += 0.7) {
      const p = m.em(s, m.lado + m.chega(falta, s - m.s + m.veiculo.balanco));
      if (this.estorvos.some((e) => distancia(e.forma, p.x, p.z).d < (e.jogador ? larga : meia)) || parados.some((f) => distancia(f, p.x, p.z).d < meia)) return false;
    }
    return true;
  }

  /** Carros que o mapa deixou parados a menos de tantos metros deste ponto. */
  parados: (x: number, z: number, raio: number) => readonly Forma2[] = () => [];

  /** Tudo o que está parado na rua e não vai sair dali sozinho: não são carros de quem joga, nem do trânsito. */
  quietos(x: number, z: number, raio: number): Forma2[] {
    const saida = [...this.parados(x, z, raio)];
    for (const e of this.estorvos) if (quieto(e) && Math.hypot(e.forma.x - x, e.forma.z - z) < raio + 3) saida.push(e.forma);
    return saida;
  }

  /** Quem joga anda de ré, ou vira devagar: está manobrando. */
  private olharQuemJoga(): void {
    const e = this.estorvos.find((q) => q.jogador && q.forma.tipo === 'caixa');
    if (!e || e.forma.tipo !== 'caixa') return void (this.rumoDele = null);
    const { rumo } = e.forma;
    const v = e.vx * Math.sin(rumo) + e.vz * Math.cos(rumo);
    if (Math.abs(v) > 0.3) this.andouEm = this.tempo;
    if (v < -0.25 || (e.re && this.tempo - this.andouEm < ESQUECEU)) this.manobrando = this.tempo + (e.re === undefined ? 5 : 2.5);
    else if ((e.seta || e.alerta) && Math.abs(v) < PROCURA_VAGA && this.tempo - this.andouEm < ESQUECEU) this.manobrando = Math.max(this.manobrando, this.tempo + 1.5);
    const antes = this.rumoDele;
    if (antes && this.tempo - antes.em < 0.3) return;
    if (antes && Math.abs(anguloEntre(antes.rumo, rumo)) / (this.tempo - antes.em) > 0.12 && Math.abs(v) < 2.2) this.manobrando = Math.max(this.manobrando, this.tempo + 3);
    this.rumoDele = { rumo, em: this.tempo };
  }

  /** Quem joga manobra logo à frente dele: é esperar. */
  manobraNaFrente(m: Motorista): boolean {
    if (this.tempo > this.manobrando) return false;
    const { x, z, rumo } = m.pose;
    const [dx, dz] = [Math.sin(rumo), Math.cos(rumo)];
    return this.estorvos.some(({ jogador, forma }) => {
      const [a, b] = [forma.x - x, forma.z - z];
      const adiante = a * dx + b * dz;
      return jogador && forma.tipo === 'caixa' && adiante > 0 && adiante < 14 && Math.abs(a * dz - b * dx) < 3;
    });
  }

  /** Metros até uma entrada de garagem, posto ou mercado que ele fecharia se parasse na fila; nulo se cabe inteiro depois dela. */
  private boca(m: Motorista, lider: Frente): number | null {
    if (lider.v > 2) return null;
    const para = lider.metros - FOLGA;
    for (const { via, ini } of m.rota) {
      if (ini > m.s + para) break;
      for (const { s, meia } of via.bocas ?? VAZIO_BOCAS) {
        if (this.fecharia(m, ini + s - meia - m.s, meia * 2, para)) return ini + s - meia - m.s;
      }
      // nem em cima da faixa de pedestre; a da saída do cruzamento é de quem já está nele
      for (const f of via.faixas) if (f.s > 12 && this.fecharia(m, ini + f.s - m.s, f.fim - f.s, para)) return ini + f.s - m.s;
    }
    return null;
  }

  /** Parando daqui a `para` metros ficaria em cima do que vai de `de` a `de + metros`, e ainda dá para parar antes? */
  private fecharia(m: Motorista, de: number, metros: number, para: number): boolean {
    return de >= 0 && de <= para && para - m.veiculo.comprimento <= de + metros && (m.v * m.v) / (2 * Math.max(0.1, de)) < 2.6;
  }

  /** Metros até onde para e deixa sair quem põe o nariz para fora de uma garagem; nulo se não há ninguém, ou se já foi gentil demais. */
  private deixarSair(m: Motorista, dt: number): number | null {
    const ja = m.cedeA;
    m.cedeA = null;
    if (this.tempo < m.gentil.volta || m.contorna) return null;
    for (const o of this.saindo) {
      if (this.tempo - o.pede!.desde < DEIXA_A_VEZ - m.jeito.paciencia || Math.hypot(o.pose.x - m.pose.x, o.pose.z - m.pose.z) > 32) continue;
      for (const f of o.pede!.faixas) {
        const w = m.rota.find((q) => q.via.id === f.via);
        const falta = w ? w.ini + f.de - 1.4 - m.s : -1;
        if (falta < 0.3 || falta > 22 || (m.v * m.v) / (2 * falta) > (ja === o ? 4 : 1.5)) continue;
        if (this.cansouDeCeder(m, dt)) return null;
        m.cedeA = o;
        return falta;
      }
    }
    for (const e of this.estorvos) {
      if (!e.jogador || e.forma.tipo !== 'caixa') continue;
      const { x, z, rumo, hx, hz } = e.forma;
      if (Math.hypot(x - m.pose.x, z - m.pose.z) > 32) continue;
      const v = Math.hypot(e.vx, e.vz);
      for (const { via, ini } of m.rota) {
        if (via.passa || ini > m.s + 25 || ini + via.linha.total < m.s) continue;
        const q = via.linha.achar(x, z);
        const giro = rumo - via.linha.em(q.s).rumo;
        const [ao, de] = [Math.abs(Math.cos(giro)) * hz + Math.abs(Math.sin(giro)) * hx, Math.abs(Math.sin(giro)) * hz + Math.abs(Math.cos(giro)) * hx];
        // vem de fora da pista, atravessado, com a ponta na guia ou já na faixa
        if (Math.abs(Math.cos(giro)) > 0.85 || q.lado > -via.guia + 0.6 || q.lado + de < -via.guia - 0.8 || v > 4) continue;
        const falta = ini + q.s - ao - 1.2 - m.s;
        if (falta < 0.3 || falta > 22 || (m.v * m.v) / (2 * falta) > 2) continue;
        return this.cansouDeCeder(m, dt) ? null : falta;
      }
    }
    m.gentil.ha = 0;
    return null;
  }

  private cansouDeCeder(m: Motorista, dt: number): boolean {
    if (m.v >= 0.3 || (m.gentil.ha += dt) <= DEIXA_SAIR) return false;
    m.gentil = { ha: 0, volta: this.tempo + OUTRA_VEZ };
    return true;
  }

  /** Ninguém na faixa do lado enquanto dura a volta. */
  private ladoLivre(m: Motorista, t: Trecho, ate: number, lado: 'esquerda' | 'direita'): boolean {
    const id = t.via.aoLado?.[lado];
    if (!id) return true;
    const via = this.rede.vias.get(id);
    if (!via) return false;
    const tempo = (ate - m.s + m.veiculo.comprimento) / 2.2;
    const total = via.linha.total;
    const contra = !t.via.aoLado!.mesmoSentido;
    // na contramão tudo anda ao contrário: o fim da volta fica no começo dela
    const [a, b] = contra ? [total - (ate - t.ini) - 3, total - (m.s - t.ini) + 5] : [m.s - m.veiculo.comprimento - t.ini - 2, ate - t.ini + 4];
    if (contra && this.vemDeFora(via.linha.em((a + b) / 2), (b - a) / 2, tempo)) return false;
    return !this.motoristas.some((o) => {
      if (!this.dirige(o)) return false;
      const w = o.rota.find((x) => x.via === via);
      if (!w) return false;
      const [frente, tras] = [o.s - w.ini, o.s - o.veiculo.comprimento - w.ini];
      // quem está preso atrás de alguém não vem
      const vem = o.v < 0.3 && o.imovel > 3 ? 0 : Math.max(o.v, 4);
      return tras < b && frente + vem * (contra ? tempo : 1.5) > a;
    });
  }

  private seta(m: Motorista): -1 | 0 | 1 {
    if (m.contorna) {
      if (m.s - m.veiculo.comprimento < m.contorna) return m.querLado > m.lado + 0.1 ? 1 : m.querLado < m.lado - 0.1 ? -1 : m.seta;
      m.querLado = m.contorna = 0;
    }
    if (m.linha?.seta) return m.linha.seta;
    // vai mudar de lado dentro da rua: por um carro parado, para encostar, ou de volta à faixa
    const [logo, longe] = [m.puxa(Math.max(4, m.v * 1.2)), m.puxa(Math.max(9, m.v * 2.6))];
    const lado = Math.abs(logo) > Math.abs(longe) ? logo : longe;
    if (Math.abs(lado) > MUDA) m.pisca = { para: lado > 0 ? 1 : -1, ate: this.tempo + 1 };
    if (this.tempo < m.pisca.ate) return m.pisca.para;
    if (m.rota.some(({ via, ini }) => via.retorno && ini < m.s && ini + via.retorno.s - m.s < 15 && m.chegada?.via !== via.id)) return 1;
    const vaga = m.chegada && m.rota.find((t) => t.via.id === m.chegada!.via && t.ini + m.chegada!.plano.s > m.s - 1);
    if (vaga && vaga.ini + m.chegada!.plano.s - m.s < 32 && !m.rota.some((t) => t.via.passa && t.ini > m.s && t.ini < vaga.ini)) return m.chegada!.plano.lado;
    for (const { via, ini } of m.rota) {
      if (!via.passa || ini + via.linha.total * (via.passa.saiEm === undefined ? 0.7 : 0.95) < m.s) continue;
      if (via.passa.saiEm !== undefined) return m.s > ini + via.passa.saiEm ? -1 : 0;
      return ini - m.s < 28 ? via.passa.vira : 0;
    }
    return 0;
  }
}
