import { sorteio } from '../cenario/ruido';
import { type Forma2, distancia } from '../pessoas/mente/plano';
import { CARRO, type Frente, type Jeito, Motorista, OLHA, type Trecho, type Veiculo } from './motorista';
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
}

export interface EventoTransito {
  /** `buzina`: cansou de esperar. `susto`: freou forte por causa de alguém. */
  tipo: 'buzina' | 'susto';
  quem: Motorista;
}

interface NaVia {
  m: Motorista;
  /** Metros da via em que estão o para-choque de trás e o da frente. */
  tras: number;
  frente: number;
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

/** Os carros da rua: cada um segue a sua rota, respeita farol e faixa, espera a vez no cruzamento e não bate em ninguém. */
export class Transito {
  readonly motoristas: Motorista[] = [];
  /** Quem saiu do bairro e espera uma entrada livre. */
  private readonly fora = new Set<Motorista>();
  private readonly entradas: readonly Via[];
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
  /** Dá para um carro surgir aqui sem ninguém ver? */
  escondido: (x: number, z: number) => boolean = () => true;
  readonly ouvintes = new Set<(e: EventoTransito) => void>();

  constructor(readonly rede: RedeViaria, semente = 1) {
    this.sorte = sorteio(semente);
    const chega = new Set([...rede.vias.values()].flatMap((v) => v.depois));
    this.entradas = [...rede.vias.values()].filter((v) => !chega.has(v.id));
  }

  private jeito(): Jeito {
    const r = this.sorte;
    return { pressa: 0.85 + r() * 0.25, folga: 1.1 + r() * 0.6, paciencia: 2.5 + r() * 5 };
  }

  por(veiculo: Veiculo = CARRO, jeito = this.jeito()): Motorista {
    const m: Motorista = new Motorista(this.motoristas.length, veiculo, jeito, this.rede, (d) => m.linha?.escolher(d, this.rede) ?? d[Math.floor(this.sorte() * d.length)]!);
    this.motoristas.push(m);
    this.fora.add(m);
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
    const ruas = [...this.rede.vias.values()].filter((v) => !v.passa && v.linha.total > 16);
    for (const m of [...this.fora]) {
      for (let i = 0; i < 40 && this.fora.has(m); i++) {
        const minhas = m.linha ? ruas.filter((v) => m.linha!.vias.includes(v.id)) : ruas;
        const via = minhas[Math.floor(this.sorte() * minhas.length)]!;
        const c = m.veiculo.comprimento;
        const s = c + this.sorte() * Math.max(0, via.linha.total - c - 6);
        this.medir();
        if (this.quem(via.id).some((o) => o.tras < s + 7 && o.frente > s - c - 7)) continue;
        m.largar(via.id, s, 0);
        this.fora.delete(m);
      }
    }
  }

  /** Está na rua, e não esperando para entrar no bairro. */
  naRua(m: Motorista): boolean {
    return !this.fora.has(m);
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
    for (const m of this.motoristas) {
      if (this.fora.has(m)) continue;
      const tras = m.s - m.veiculo.comprimento;
      for (const { via, ini } of m.rota) {
        if (ini > m.s || ini + via.linha.total < tras) continue;
        const n = { m, tras: tras - ini, frente: m.s - ini };
        const l = this.naVia.get(via.id);
        if (l) l.push(n);
        else this.naVia.set(via.id, [n]);
      }
    }
  }

  private passo(dt: number): void {
    this.tempo += dt;
    this.medir();
    for (const m of this.motoristas) if (!this.fora.has(m)) this.dirigir(m, dt);
    for (const m of this.motoristas) if (!this.fora.has(m) && m.acabou) this.fora.add(m);
    for (const m of this.fora) this.entrar(m);
  }

  private entrar(m: Motorista): void {
    if (!this.entradas.length) return;
    const via = m.linha ? this.rede.vias.get(m.linha.vias[0]!)! : this.entradas[Math.floor(this.sorte() * this.entradas.length)]!;
    const c = m.veiculo.comprimento;
    const { x, z } = via.linha.em(c / 2);
    if (this.quem(via.id).some((o) => o.tras < c + 9) || !this.escondido(x, z)) return;
    if (this.estorvos.some((e) => distancia(e.forma, x, z).d < c + 4)) return;
    m.largar(via.id, c, via.limite * 0.5);
    this.fora.delete(m);
    this.medir();
  }

  private dirigir(m: Motorista, dt: number): void {
    const frente: Frente[] = [];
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
    m.naVez = vez !== null && vez < 4 && m.v < 0.3 ? m.naVez + dt : 0;
    const v = m.v;
    m.passo(dt, frente);
    this.reclamar(m, barreira, v, dt);
    m.seta = this.seta(m);
  }

  /** O carro da frente na rota, contando quem ainda não acabou de sair da mesma faixa. */
  private lider(m: Motorista): Frente | null {
    let melhor: Frente | null = null;
    const ver = (o: NaVia, ini: number) => {
      if (o.m === m || ini + o.frente <= m.s) return;
      const metros = ini + o.tras - m.s;
      if (metros < (melhor?.metros ?? OLHA)) melhor = { metros, v: o.m.v, sobra: FOLGA };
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
      if (!t.via.passa || i === 0 || t.ini + t.via.linha.total < m.s) continue;
      if (t.ini > m.s + OLHA) return null;
      const antes = m.rota[i - 1]!;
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
      if (o === m || this.fora.has(o)) continue;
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
      if (o === m || this.fora.has(o)) continue;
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
        melhor = { metros: d, v: agora ? Math.max(0, ao) : 0, sobra: e.jogador && parado && !m.contorna ? FOLGA_VOLTA : FOLGA * 0.8, estorvo: e };
        break;
      }
    }
    return melhor;
  }

  /** Buzina, e depois de um tempo dá a volta em quem parou no caminho. */
  private reclamar(m: Motorista, b: Barreira | null, vAntes: number, dt: number): void {
    const avisar = (tipo: EventoTransito['tipo']) => this.ouvintes.forEach((f) => f({ tipo, quem: m }));
    if (b?.estorvo.jogador && m.a < -4.2 && vAntes > 3 && m.preso >= 0) {
      avisar('susto');
      m.preso = -1.5;
    }
    if (m.preso < 0) return void (m.preso = Math.min(0, m.preso + dt));
    if (!b || m.v > 0.4) return void (m.preso = Math.max(0, m.preso - dt * 2));
    const antes = m.preso;
    m.preso += dt;
    const { paciencia } = m.jeito;
    const vez = (t: number) => Math.floor((t - paciencia) / (paciencia * 0.8 + 1.5));
    if (b.estorvo.jogador && m.preso > paciencia && (antes <= paciencia || vez(m.preso) > vez(antes))) avisar('buzina');
    if (m.preso > paciencia + 1.5 && !m.contorna) this.darAVolta(m, b);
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
      if (this.fora.has(o)) return false;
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
    for (const { via, ini } of m.rota) {
      if (!via.passa || ini + via.linha.total * 0.7 < m.s) continue;
      return ini - m.s < 28 ? via.passa.vira : 0;
    }
    return 0;
  }
}
