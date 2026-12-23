import { sorteio } from '../cenario/ruido';
import { type Forma2, distancia } from '../pessoas/mente/plano';
import { type CarroVisto, encostados } from '../pessoas/mente/transito-perto';
import { Entradas } from './entradas';
import { type P2, anguloEntre } from './linha';
import { CARRO, type Chegada, type Frente, type Jeito, Motorista, OLHA, type Solto, type Trecho, type Veiculo } from './motorista';
import { Manobra, RETO, caixaNoEixo } from './manobra';
import { LinhaDeOnibus } from './onibus';
import type { RedeViaria, Via } from './rede';
import type { Cor } from './semaforo';

export const PASSO_RUA = 1 / 30;

/** Uma coisa que não é do trânsito e pode estar no caminho: o carro do jogador, alguém na pista. */
export interface Estorvo {
  forma: Forma2;
  vx: number;
  vz: number;
  jogador: boolean;
  /** O carro do trânsito que uma batida deixou parado ali. */
  quem?: Motorista;
}

export interface EventoTransito {
  /** `buzina`: cansou de esperar. `susto`: freou forte por causa de alguém. `esbarrão` e `batida`: alguém encostou nele. */
  tipo: 'buzina' | 'susto' | 'esbarrão' | 'batida';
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
const FOLGA = 2;
/** Segundos na linha até ter preferência sobre quem chegou depois. */
const CANSA = 14;
/** O mesmo onde há farol: quem vira à esquerda pode perder um verde inteiro esperando quem vem de frente. */
const CANSA_NO_FAROL = 42;
/** Quanto uma rua precisa ter a mais que o carro para ele esperar nela. */
const CABE = 5;
/** Atrás de quem parou no meio da rua fica mais longe, para poder dar a volta. */
const FOLGA_VOLTA = 4.2;
const VAZIO: readonly NaVia[] = [];
/** Quem levou uma batida só volta sozinho para uma faixa a menos disto dele, em metros, e quase no rumo dela, em radianos. */
const VOLTA = { longe: 3.3, torto: 0.75 };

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
  /** Segundos que já passaram desde o último passo: o desenho adianta os carros por eles. */
  get resto(): number {
    return this.sobra;
  }

  estorvos: readonly Estorvo[] = [];
  /** Tem alguém a pé na faixa, ou esperando para atravessar? */
  aPe: (travessia: string) => 'ninguém' | 'espera' | 'passa' = () => 'ninguém';
  readonly ouvintes = new Set<(e: EventoTransito) => void>();

  constructor(public rede: RedeViaria, semente = 1) {
    this.sorte = sorteio(semente);
    this.entradas = new Entradas(rede, this.sorte, {
      livre: (via, de, ate) => !this.quem(via).some((o) => o.tras < ate && o.frente > de),
      sozinho: (x, z, raio) => !this.estorvos.some((e) => distancia(e.forma, x, z).d < raio),
    });
    this.fora = this.entradas.fora;
  }

  /** A cidade em volta de quem joga é outra. Quem está numa rua que continua nem percebe; os das que ficaram para trás saem. */
  trocarRede(rede: RedeViaria, linhas: readonly (readonly string[])[] = []): void {
    const antes = this.rede;
    this.rede = rede;
    this.entradas.trocarRede(rede);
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
    const r = this.sorte;
    return { pressa: 0.85 + r() * 0.25, folga: 1.1 + r() * 0.6, paciencia: 2.5 + r() * 5 };
  }

  por(veiculo: Veiculo = CARRO, jeito = this.jeito()): Motorista {
    const m: Motorista = new Motorista(this.motoristas.length, veiculo, jeito, this.rede, (d) => m.linha?.escolher(d, this.rede) ?? m.guia?.(d) ?? d[Math.floor(this.sorte() * d.length)]!);
    this.motoristas.push(m);
    this.entradas.fora.add(m);
    return m;
  }

  /** Um ônibus que faz uma destas voltas, sempre pelas mesmas ruas, e para nos pontos delas. */
  porOnibus(veiculo: Veiculo, linhas: readonly (readonly string[])[]): Motorista {
    const m = this.por(veiculo, { pressa: 0.85, folga: 1.6, paciencia: 5 });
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
  private dirige(m: Motorista): boolean {
    return !m.solto && !m.naVaga && !this.fora.has(m);
  }

  /** Só passeia: pode receber um destino. */
  livre(m: Motorista): boolean {
    return this.dirige(m) && !m.chegada && !m.manobra && !m.contorna && m.espera <= 0;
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
    m.manobra = m.chegada = m.guia = null;
    m.retorna = false;
    m.ocupa = [];
    m.maximo = Infinity;
    m.passes.clear();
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
    if (this.quem(t.via.id).some((o) => o.tras < s + 1.5 && o.frente > s - comprimento - 3)) return false;
    // ninguém encostado nele, e quem bateu já saiu da frente
    const dele = this.estorvos.find((e) => e.quem === m)?.forma;
    if (dele?.tipo === 'caixa' && this.estorvos.some((e) => e.quem !== m && encostados(dele, e.forma))) return false;
    m.retomar(t.ini + s, frente, tras);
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
    for (const m of this.motoristas) if (this.dirige(m)) this.dirigir(m, dt);
    for (const m of this.motoristas) if (this.dirige(m) && m.acabou) this.entradas.fora.add(m);
    this.entradas.passo(this.motoristas, () => this.medir());
  }

  private dirigir(m: Motorista, dt: number): void {
    if (m.manobra) return this.manobrar(m, dt);
    const frente: Frente[] = [];
    if (m.chegada) this.chegando(m, m.chegada, frente);
    if (!m.manobra) this.retornando(m, frente);
    if (m.manobra) return;
    const lider = this.lider(m);
    if (lider) frente.push(lider);
    const vez = this.cruzamentos(m, lider?.metros ?? Infinity);
    if (vez !== null) frente.push({ metros: vez, v: 0, sobra: 0.35 });
    const faixa = this.faixas(m);
    if (faixa !== null) frente.push({ metros: faixa, v: 0, sobra: 0.35 });
    const barreira = this.barreira(m);
    if (barreira) frente.push(barreira);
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
    if (m.semSaida) return void frente.push({ metros: Math.max(0.05, ini + via.linha.total - m.s), v: 0, sobra: 0.5 });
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
    m.manobra = new Manobra(pernas, entreEixos, false, 2.6, m.v, m.s - balanco - entreEixos - ini - s);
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
    for (const { forma, jogador } of this.estorvos) {
      if (forma.tipo === 'caixa') perto.push({ f: forma, jogador });
      else if (distancia(logo, forma.x, forma.z).d < forma.r) [livre, doJogador] = [0, jogador];
    }
    for (const o of this.motoristas) {
      if (o === m || !this.naRua(o)) continue;
      const p = o.pose;
      if (Math.hypot(p.x - aqui.x, p.z - aqui.z) < 11) perto.push({ f: { tipo: 'caixa', ...p, hx: o.veiculo.largura / 2, hz: o.veiculo.comprimento / 2 }, jogador: false });
    }
    for (const d of [0.7, 1.4]) {
      if (livre <= d) continue;
      const bate = perto.find(({ f }) => Math.hypot(f.x - aqui.x, f.z - aqui.z) < 14 && encostados(caixaNoEixo(m.veiculo, b.em(d)), f, 0.12));
      if (bate) [livre, doJogador] = [d - 0.7, bate.jogador];
    }
    m.rodou += b.passo(dt, livre);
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
    const { via, ini } = m.rota[0]!;
    m.manobra = null;
    m.retomar(ini + via.linha.achar(f.x, f.z).s + m.veiculo.balanco, [f.x, f.z], [t.x, t.z]);
    m.v = v;
  }

  /** O carro da frente na rota, contando quem ainda não acabou de sair da mesma faixa. */
  private lider(m: Motorista): Frente | null {
    let melhor: Frente | null = null;
    const ver = (o: NaVia, ini: number) => {
      if (o.m === m || ini + o.frente <= m.s) return;
      const metros = ini + o.tras - m.s;
      if (metros < (melhor?.metros ?? OLHA)) melhor = { metros, v: o.parado ? 0 : o.m.v, sobra: FOLGA };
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
        if (linha < 0.3 || !cor || cor === 'verde' || (m.v * m.v) / (2 * linha) > FREIA_NO_AMARELO) continue;
        m.passes.delete(t);
      }
      // já passou da linha: segura antes de entrar
      if (linha < -0.8) linha = Math.max(0.05, t.ini - 0.3 - m.s);
      // quem está atrás de outro na fila não reserva a vez
      if (linha > m.paraEm + 7 || lider < linha) return linha;
      const ate = this.ateSair(m, i);
      if (!this.podePassar(m, t, ate, linha)) return linha;
      for (const q of ate) if (q.via.passa) m.passes.add(q);
    }
    return null;
  }

  /** A cor do farol que cuida desta passagem; sem farol, nulo. */
  cor(via: Via): Cor | null {
    const { cruzamento = '', grupo = null } = via.passa ?? {};
    return grupo ? this.rede.farois.get(cruzamento)!.cor(grupo, this.tempo) : null;
  }

  /**
   * Da passagem `i` até a primeira rua em que o carro cabe inteiro. Numa rotatória, ou onde um cruzamento cola no
   * outro, só se entra com o caminho livre até o fim: quem parasse no meio trancaria todo mundo.
   */
  private ateSair(m: Motorista, i: number): Trecho[] {
    let k = i + 1;
    while (k + 2 < m.rota.length && m.rota[k]!.via.linha.total < m.veiculo.comprimento + CABE) k += 2;
    return m.rota.slice(i, k + 1);
  }

  private podePassar(m: Motorista, t: Trecho, ate: readonly Trecho[], linha: number): boolean {
    const p = t.via.passa!;
    const saida = ate.at(-1)!;
    const c = m.veiculo.comprimento;
    const cor = this.cor(t.via);
    if (cor === 'vermelho' || (cor === 'amarelo' && (m.v < 2.5 || (m.v * m.v) / (2 * Math.max(0.1, linha)) < FREIA_NO_AMARELO))) return false;
    const cruza = new Set(ate.flatMap(({ via }) => via.passa?.cruza.map((q) => q.via) ?? []));
    for (const o of this.motoristas) {
      if (o === m || !this.dirige(o)) continue;
      for (const w of o.passes) if (cruza.has(w.via.id)) return false;
      // quem está ali há um tempão não fica vendo os outros passarem
      if (o.naVez > CANSA && o.naVez > m.naVez && this.passaria(o, cruza)) return false;
    }
    // não para em cima do cruzamento
    if (this.cheia(saida.via, c)) return false;
    const tempo = (linha + 5 + t.via.linha.total + c) / Math.max(3.2, (m.v + 6) / 2);
    for (const q of p.cruza) if (q.cede && this.vemVindo(m, q.via, tempo + 0.8)) return false;
    return !this.jogadorPassa(m, t);
  }

  private cheia(via: Via, comprimento: number): boolean {
    return this.quem(via.id).some((o) => o.tras < comprimento + 5 && o.m.v < 2.2);
  }

  /** Dá para tomar este pedaço da rua por `tempo` segundos sem atrapalhar quem vem? Depois de esperar muito, basta que dê para ele frear. */
  brecha(m: Motorista, via: string, de: number, ate: number, tempo: number, esperou: number): boolean {
    const linha = this.rede.vias.get(via)?.linha;
    if (!linha) return true;
    if (this.quem(via).some((o) => o.m !== m && o.tras < ate + 0.8 && o.frente > de - 1.2)) return false;
    for (const o of this.motoristas) {
      if (o === m || !this.dirige(o) || o.manobra) continue;
      const w = o.rota.find((t) => t.via.id === via);
      const falta = w ? w.ini + de - o.s : -1;
      if (falta < 0 || falta > OLHA || falta / Math.max(3, o.v) > tempo) continue;
      if (esperou > 10 && falta > o.paraEm + 5) continue;
      return false;
    }
    const meio = linha.em((de + ate) / 2);
    return !this.estorvos.some((e) => {
      const [dx, dz] = [meio.x - e.forma.x, meio.z - e.forma.z];
      const longe = Math.hypot(dx, dz) || 1;
      const vem = (e.vx * dx + e.vz * dz) / longe;
      return vem > 1.2 && longe < 60 && (longe - (ate - de) / 2) / vem < tempo;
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
  private vemVindo(m: Motorista, via: string, tempo: number): boolean {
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

  /** O que está em cima do caminho e não é do trânsito. */
  private barreira(m: Motorista): Barreira | null {
    let melhor: Barreira | null = null;
    const ate = Math.min(OLHA, m.paraEm + 12);
    // quem está dando a volta já mediu o espaço: passa mais rente
    const meia = m.veiculo.largura / 2 + (m.contorna ? 0.08 : 0.25);
    for (const e of this.estorvos) {
      const eixo = m.em(m.s);
      const longe = Math.hypot(e.forma.x - eixo.x, e.forma.z - eixo.z);
      const raio = e.forma.tipo === 'circulo' ? e.forma.r : Math.hypot(e.forma.hx, e.forma.hz);
      if (longe - raio > ate + 14) continue;
      for (let d = 0.2; d <= Math.min(ate, melhor?.metros ?? ate); d += 0.8) {
        const p = m.em(m.s + d);
        const [ao, de] = [e.vx * Math.sin(p.rumo) + e.vz * Math.cos(p.rumo), Math.abs(e.vx * Math.cos(p.rumo) - e.vz * Math.sin(p.rumo))];
        const agora = distancia(e.forma, p.x, p.z).d < meia;
        const q = Math.min(2.2, d / Math.max(3, m.v));
        const logo = !agora && de > 0.8 && distancia({ ...e.forma, x: e.forma.x + e.vx * q, z: e.forma.z + e.vz * q }, p.x, p.z).d < meia + 0.3;
        if (!agora && !logo) continue;
        const parado = Math.hypot(e.vx, e.vz) < 0.5;
        melhor = { metros: d, v: agora ? Math.max(0, ao) : 0, sobra: (e.jogador || e.quem) && parado && !m.contorna ? FOLGA_VOLTA : FOLGA * 0.8, estorvo: e };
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
    if (!b || m.v > 0.4) return void (m.preso = Math.max(0, m.preso - dt * 2));
    const antes = m.preso;
    m.preso += dt;
    if (b.estorvo.jogador) this.buzinar(m, antes);
    if (m.preso > m.jeito.paciencia + 1.5 && !m.contorna) this.darAVolta(m, b);
  }

  /** Quem espera pelo jogador buzina quando a paciência acaba, e torna a buzinar de tempos em tempos. `antes` é há quanto tempo já esperava no passo anterior. */
  private buzinar(m: Motorista, antes: number): void {
    const { paciencia } = m.jeito;
    const vez = (t: number) => Math.floor((t - paciencia) / (paciencia * 0.8 + 1.5));
    if (m.preso > paciencia && (antes <= paciencia || vez(m.preso) > vez(antes))) this.avisar({ tipo: 'buzina', quem: m });
  }

  /** Procura um lado com espaço para passar, sem ninguém vindo. */
  private darAVolta(m: Motorista, b: Barreira): void {
    const t = m.trecho(m.s);
    if (t.via.passa) return;
    const { comprimento, largura } = m.veiculo;
    // até onde vai o que está parado
    let fim = b.metros;
    while (fim < 30 && distancia(b.estorvo.forma, m.em(m.s + fim, 0).x, m.em(m.s + fim, 0).z).d < largura / 2 + 1.6) fim += 0.5;
    const sai = m.s + fim + 0.5;
    if (sai + comprimento + 4 > t.ini + t.via.linha.total) return;
    for (const lado of [1.6, 2, 2.4, 2.8, 3.2, -1.2, -1.6]) {
      if (Math.abs(lado) > t.via.largura / 2 - largura / 2 && !this.ladoLivre(m, t, sai, lado > 0 ? 'esquerda' : 'direita')) continue;
      if (this.cabe(m, lado, sai)) {
        m.querLado = lado;
        m.contorna = sai;
        return;
      }
    }
  }

  private cabe(m: Motorista, lado: number, ate: number): boolean {
    const meia = m.veiculo.largura / 2 + 0.2;
    for (let s = m.s; s <= ate; s += 0.7) {
      const p = m.em(s, Math.sign(lado) * Math.min(Math.abs(lado), (s - m.s + m.veiculo.balanco) * 0.55));
      if (this.estorvos.some((e) => distancia(e.forma, p.x, p.z).d < meia)) return false;
      if (this.parados(p.x, p.z).some((f) => distancia(f, p.x, p.z).d < meia)) return false;
    }
    return true;
  }

  /** Coisas que nunca saem do lugar perto deste ponto: carro parado, poste, guia. */
  parados: (x: number, z: number) => readonly Forma2[] = () => [];

  /** Ninguém na faixa do lado enquanto dura a volta. */
  private ladoLivre(m: Motorista, t: Trecho, ate: number, lado: 'esquerda' | 'direita'): boolean {
    const id = t.via.aoLado?.[lado];
    if (!id) return true;
    const via = this.rede.vias.get(id)!;
    const tempo = (ate - m.s + m.veiculo.comprimento) / 2.2;
    const total = via.linha.total;
    const contra = !t.via.aoLado!.mesmoSentido;
    // na contramão tudo anda ao contrário: o fim da volta fica no começo dela
    const [a, b] = contra ? [total - (ate - t.ini) - 3, total - (m.s - t.ini) + 5] : [m.s - m.veiculo.comprimento - t.ini - 2, ate - t.ini + 4];
    return !this.motoristas.some((o) => {
      if (!this.dirige(o)) return false;
      const w = o.rota.find((x) => x.via === via);
      if (!w) return false;
      const [frente, tras] = [o.s - w.ini, o.s - o.veiculo.comprimento - w.ini];
      return tras < b && frente + Math.max(o.v, 4) * (contra ? tempo : 1.5) > a;
    });
  }

  private seta(m: Motorista): -1 | 0 | 1 {
    if (m.contorna) {
      if (m.s - m.veiculo.comprimento < m.contorna) return m.querLado > 0 ? 1 : -1;
      m.querLado = 0;
      if (Math.abs(m.lado) < 0.05) m.contorna = 0;
      return m.lado > 0 ? -1 : 1;
    }
    if (m.linha?.seta) return m.linha.seta;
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
