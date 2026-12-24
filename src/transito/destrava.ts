import type { Forma2 } from '../pessoas/mente/plano';
import { encostados } from '../pessoas/mente/transito-perto';
import { type Caixa, caixaNoEixo } from './manobra';
import type { Frente, Motorista, Trecho } from './motorista';
import type { RedeViaria, Via } from './rede';
import type { RuaApertada } from './rua-apertada';
import type { Cor } from './semaforo';
import type { Estorvo } from './transito';

/*
 * A válvula da rua. As regras da vez às vezes dão um nó: um espera o outro, e ninguém anda. Quem não sai do lugar há
 * um tempo, sem sinal fechado, deixa as regras de lado e vai pelo olho: anda devagar por onde cabe, contorna quem está
 * parado ou dá ré, sem encostar em ninguém. Quem nem assim sai, some quando ninguém estiver vendo.
 */

/** Segundos sem sair do lugar até ir pelo olho. Cada um cansa num segundo diferente, para dois não irem ao mesmo tempo. */
const CANSA = { de: 9, mais: 1.3, jeitos: 5 };
/** Segundos até contornar quem só está na fila, e que ele também não anda. */
const FILA_MORTA = 24;
/** Quem dá a vez numa rua apertada, vendo os outros passarem, cansa bem mais devagar. */
const DANDO_A_VEZ = 0.25;
/** E quem só espera a sua no canto, sem ver ninguém passar, um pouco mais devagar. */
const NA_VEZ = 0.45;
/** E para a última saída conta pela metade: enquanto os outros passam, a rua não travou. */
const VENDO_PASSAR = 0.5;
/** Quem manobra na frente dele parou há menos que isto, em segundos: só trocava de marcha. */
const MANOBRANDO = 3;
/**
 * Dois que não saem do lugar há tantos segundos, um por causa do outro, passam um pelo outro devagar. Com o outro
 * parado há menos tempo, espera mais. E por quantos segundos isso vale, ou até deixarem de se tocar.
 */
const [TRAVOU, TRAVOU_SO, ATRAVESSA] = [20, 32, 9];
/** A menos disto do farol, em metros, não vai para a outra mão: até aqui para a esquerda, ainda é a dele. */
const [NA_LINHA, NA_MAO] = [16, 0.9];
/** Metros que leva para voltar da outra mão para a dele. */
const NA_FAIXA = 9;
/** Só quem andou isto, em metros, saiu mesmo do lugar. */
const SAIU = 3;
/** Andou isto, em metros: não está parado. E isto pelo olho: volta às regras. */
const [ANDOU, BASTA] = [1.5, 10];
/** Ir de ré para trás disto, em metros, é outra viagem. */
const OUTRA_VIAGEM = 60;
/** Quanto se olha adiante, em metros, e de quanto em quanto. */
const [OLHA, PALMO] = [26, 0.7];
/** Devagar assim se vai pelo olho, em m/s. */
export const PELO_OLHO = 2.4;
/** Folga para os lados, em metros: a de quem escolhe por onde ir, a de quem escolhe pela segunda vez e a de quem já está indo. */
const [FOLGA, JUSTO, RENTE] = [0.16, 0.1, 0.07];
/** Mais perto que isto, em metros, já encostou. */
const ENCOSTA = 0.02;
/** Para a tantos metros do carro da frente; e de quem está no caminho e não deixa passar, com espaço para virar. */
const [PARA, ESPACO] = [2.2, 6.5];
/** Metros de ré para abrir espaço, e segundos até outra; de frente para quem joga, que vem atrás, volta mais e logo. */
const [RE, OUTRA_RE] = [6, 7];
const [RE_DELE, OUTRA_DELE] = [12, 2.5];
/** Parado atrás de quem joga, uma ré basta para ter espaço: a outra só daqui a tanto. */
const OUTRA_ATRAS = 25;
/** Quem está na fila de alguém que procura por onde passar deixa isto para ele, em metros. */
const DA_ESPACO = 5;
/** Segundos até procurar outro lado. */
const PROCURA = 0.5;
/** Do lado em que está a cada um destes, em metros para a esquerda da faixa. */
const LADOS = [0, 0.4, -0.4, 0.8, -0.8, 1.2, -1.2, 1.7, 2.2, 2.7, 3.2, 3.7] as const;
/** Até onde se vê quem vem da outra mão, em metros. */
const LA_LONGE = 80;
/** Mais rápido que isto, em m/s, está andando. */
const ANDA = 0.4;
/** Quem espera com razão e volta a poder andar tem isto, em segundos, para sair pelas regras. */
const SAI_JA = 4.5;
/** Quem acabou de ganhar a vez no cruzamento já conta como quem anda nele, por tantos segundos. */
const ENTRANDO = 3;
/** Metros à frente em que quem tem a vez no cruzamento ainda olha quem passa por ele pelo olho. */
const NO_MEIO = 12;

/** O que a rua responde a quem vai pelo olho. */
export interface RuaDeTodos {
  readonly rede: RedeViaria;
  readonly motoristas: readonly Motorista[];
  readonly estorvos: readonly Estorvo[];
  readonly tempo: number;
  naRua(m: Motorista): boolean;
  dirige(m: Motorista): boolean;
  cor(via: Via): Cor | null;
  /** Quem joga estaciona logo à frente dele? */
  manobraNaFrente(m: Motorista): boolean;
  aPe: (travessia: string) => 'ninguém' | 'espera' | 'passa';
  quietos(x: number, z: number, raio: number): Forma2[];
  /** Da passagem `i` até a primeira rua em que o carro cabe inteiro. */
  ateSair(m: Motorista, i: number): Trecho[];
  /** Alguém que anda chega ao cruzamento, por esta via, antes de `tempo`? */
  vemVindo(m: Motorista, via: string, tempo: number): boolean;
  darRe(m: Motorista, metros: number, segura?: boolean): number;
  /** Quem joga vem de frente, perto e na mão dele: a outra mão não serve para passar ninguém. */
  naMaoDele(m: Motorista): boolean;
  readonly apertada: RuaApertada;
}

/** Uma coisa no caminho. */
interface Coisa {
  f: Forma2;
  vx: number;
  vz: number;
  quem?: Motorista;
  jogador?: boolean;
  segura?: true | undefined;
  /** Parado na guia, ou largado na rua: não sai dali. */
  fixo?: boolean;
}

interface Vista {
  /** Metros livres até a primeira coisa no caminho. */
  livre: number;
  bate: Coisa | null;
}

export class Destrava {
  /** Desde quando cada um tem a vez em algum cruzamento. */
  private readonly foi = new WeakMap<Motorista, number>();

  constructor(private readonly rua: RuaDeTodos) {}

  /** Conta há quanto tempo este carro não sai do lugar, fora do sinal fechado. */
  contar(m: Motorista, dt: number): void {
    if (!m.passes.size) this.foi.delete(m);
    else if (!this.foi.has(m)) this.foi.set(m, this.rua.tempo);
    const b = m.manobra;
    const daFrente = m.v < ANDA && m.atrasDe && this.rua.dirige(m.atrasDe) ? m.atrasDe : null;
    const manobra = daFrente?.manobra && !daFrente.recua && daFrente.imovel < MANOBRANDO;
    m.comRazao = this.noSinal(m) || (m.v < ANDA && this.rua.manobraNaFrente(m)) || !!manobra || !!daFrente?.comRazao;
    m.vendoPassar = ((m.aguarda || m.naVez > 0) && this.passaAlguem(m)) || !!daFrente?.vendoPassar;
    if (m.naVaga || (b && !m.recua && b.v > 0.05) || m.s > m.avanco + ANDOU || m.s < m.avanco - OUTRA_VIAGEM || (m.linha?.portas ?? 0) > 0) {
      m.imovel = 0;
      m.avanco = m.s;
    } else if (!m.comRazao) m.imovel += dt * (m.vendoPassar ? DANDO_A_VEZ : m.aguarda ? NA_VEZ : 1);
    else if (!m.peloOlho) m.imovel = Math.min(m.imovel, CANSA.de - SAI_JA);
    if (m.naVaga || m.s > m.marco + SAIU || m.s < m.marco - OUTRA_VIAGEM || (m.linha?.portas ?? 0) > 0) Object.assign(m, { travado: 0, marco: m.s });
    else if (!m.comRazao) m.travado += m.vendoPassar ? dt * VENDO_PASSAR : dt;
    for (const [o, ate] of m.atravessa) {
      const longe = !this.rua.naRua(o) || o.naVaga || !encostados(this.caixa(m, 0, 0.3), this.caixa(o, 0, 0.3));
      if (!longe || this.rua.tempo < ate) continue;
      m.atravessa.delete(o);
      o.atravessa.delete(m);
    }
  }

  /** A última saída: quem está à frente dele também não anda, nenhum dos dois vai a lugar nenhum, e deixam de se ver. */
  private atravessar(m: Motorista, o: Motorista): boolean {
    if (m.travado < TRAVOU || o.v > ANDA || o.solto || !this.rua.dirige(o) || (o.travado < TRAVOU && m.travado < TRAVOU_SO)) return false;
    const ate = this.rua.tempo + ATRAVESSA;
    m.atravessa.set(o, ate);
    o.atravessa.set(m, ate);
    // cada um volta ao caminho dele
    for (const q of [m, o]) if (!q.manobra) Object.assign(q, { contorna: 0, querLado: 0, cedeu: 0, peloOlho: q.s + BASTA, tenta: 0 });
    return true;
  }

  /** Vem alguém da outra mão, andando? */
  private passaAlguem(m: Motorista): boolean {
    const { x, z, rumo } = m.pose;
    const [dx, dz] = [Math.sin(rumo), Math.cos(rumo)];
    return this.rua.motoristas.some((o) => {
      if (o === m || o.v < ANDA || !this.rua.dirige(o)) return false;
      const p = o.pose;
      const adiante = (p.x - x) * dx + (p.z - z) * dz;
      return adiante > -6 && adiante < LA_LONGE && Math.abs((p.x - x) * dz - (p.z - z) * dx) < 7 && Math.cos(p.rumo - rumo) < -0.3;
    });
  }

  /** O sinal à frente dele não abriu, ou alguém na rua lhe pede para esperar. */
  noSinal(m: Motorista): boolean {
    if (this.rua.estorvos.some((e) => e.segura) && this.olhar(m, RENTE, 9).bate?.segura) return true;
    const t = m.rota.find((q) => q.via.passa && q.ini > m.s - 0.5);
    const cor = t && !m.passes.has(t) ? this.rua.cor(t.via) : null;
    return cor !== null && cor !== 'verde';
  }

  /** O que segura quem vai pelo olho; nulo para quem segue as regras. */
  passo(m: Motorista, dt: number): Frente[] | null {
    if (!m.peloOlho) {
      if ((m.imovel < CANSA.de + (m.id % CANSA.jeitos) * CANSA.mais && m.travado < TRAVOU) || m.comRazao) return null;
      Object.assign(m, { peloOlho: m.s + BASTA, tenta: 0, espera: 0, cedeu: 0, cedeA: null, aguarda: false, teima: 0 });
    }
    // atrás de quem estaciona, as regras já dizem o que fazer
    if (!m.contorna && this.rua.manobraNaFrente(m)) {
      Object.assign(m, { peloOlho: 0, imovel: 0 });
      return null;
    }
    // volta às regras já no caminho dela, e não ainda a meio de um desvio
    if (m.s > m.peloOlho && !m.contorna && !m.trecho(m.s).via.passa && (Math.abs(m.puxa(0)) < 0.12 || m.s > m.peloOlho + BASTA * 2)) {
      m.peloOlho = 0;
      return null;
    }
    m.tenta -= dt;
    m.outraRe -= dt;
    const saida: Frente[] = [];
    const linha = this.linha(m);
    if (linha !== null) saida.push({ metros: Math.max(0.05, linha), v: 0, sobra: 0.35 });
    const faixa = this.faixa(m);
    if (faixa !== null) saida.push({ metros: Math.max(0.05, faixa), v: 0, sobra: 0.35 });
    const aperto = this.rua.apertada.vezNoOlho(m, dt);
    if (aperto !== null) saida.push({ metros: Math.max(0.05, aperto), v: 0, sobra: 0.3 });
    const { livre, bate } = this.olhar(m, RENTE, OLHA);
    m.atrasDe = null;
    if (!bate) return saida;
    const parado = Math.hypot(bate.vx, bate.vz) < ANDA;
    const naFila = parado && this.naFila(m, bate);
    if (naFila) m.atrasDe = naFila;
    else if (bate.quem && this.atravessar(m, bate.quem)) return saida;
    // de quem anda, e de quem ele já contorna, chega perto; de quem não deixa passar, guarda o espaço para virar
    const deFrente = Math.cos((bate.f.tipo === 'caixa' ? bate.f.rumo : 0) - m.pose.rumo) < 0.5;
    const sobra = !parado || m.contorna ? 0.45 : naFila ? (this.procura(naFila) ? DA_ESPACO : PARA) : livre > ESPACO ? (deFrente ? livre : ESPACO) : livre > PARA ? livre : 0.45;
    const parar = { metros: Math.max(0.05, livre), v: 0, sobra };
    if (!parado || m.tenta > 0 || (linha !== null && linha < 1) || (naFila && (m.imovel < FILA_MORTA || naFila.imovel < FILA_MORTA))) return [...saida, parar];
    m.tenta = PROCURA;
    if (this.contornar(m, bate, livre)) return saida;
    // não há por onde: abre espaço, e na volta tenta de mais longe
    const [re, outra] = !bate.jogador ? [RE, OUTRA_RE + (m.id % 3)] : deFrente ? [RE_DELE, OUTRA_DELE] : [RE, OUTRA_ATRAS];
    if (!naFila && livre < PARA + 1.5 && m.outraRe <= 0 && m.v < 0.1) {
      m.outraRe = outra;
      this.rua.darRe(m, re);
    }
    return [...saida, parar];
  }

  /** Está parado, à procura de por onde passar. */
  procura(m: Motorista): boolean {
    return m.peloOlho > 0 && m.v < 0.3 && m.imovel > CANSA.de;
  }

  /** Quem está no caminho é só o carro da frente, na mesma fila? */
  private naFila(m: Motorista, { quem }: Coisa): Motorista | null {
    return quem && this.rua.dirige(quem) && !quem.manobra && Math.cos(quem.pose.rumo - m.pose.rumo) > 0.8 && m.rota.some((t) => t.via.id === quem.trecho(quem.s).via.id) ? quem : null;
  }

  private caixa(m: Motorista, d: number, folga: number): Caixa {
    const [f, t] = m.eixos(m.s + d);
    return { ...caixaNoEixo(m.veiculo, { x: t.x, z: t.z, rumo: Math.atan2(f.x - t.x, f.z - t.z) }), hx: m.veiculo.largura / 2 + folga };
  }

  /** O que há em volta deste carro. */
  private coisas(m: Motorista): Coisa[] {
    const { x, z } = m.pose;
    const saida: Coisa[] = this.rua.quietos(x, z, OLHA + 3).map((f) => ({ f, vx: 0, vz: 0, fixo: true }));
    for (const e of this.rua.estorvos) if (!e.quem && Math.hypot(e.forma.x - x, e.forma.z - z) < OLHA + 20) saida.push({ f: e.forma, vx: e.vx, vz: e.vz, jogador: e.jogador, segura: e.segura });
    for (const o of this.rua.motoristas) {
      if (o === m || !this.rua.naRua(o) || m.atravessa.has(o)) continue;
      const p = o.pose;
      if (Math.hypot(p.x - x, p.z - z) > OLHA + 6 * o.v) continue;
      const v = o.solto ? 0 : o.anda;
      saida.push({ f: { tipo: 'caixa', ...p, hx: o.veiculo.largura / 2, hz: o.veiculo.comprimento / 2 }, vx: o.solto?.vx ?? Math.sin(p.rumo) * v, vz: o.solto?.vz ?? Math.cos(p.rumo) * v, quem: o });
    }
    return saida;
  }

  /** Anda com os olhos pelo caminho de agora, até `ate` metros, e diz o que há nele. */
  private olhar(m: Motorista, folga: number, ate = OLHA / 2, coisas = this.coisas(m)): Vista {
    const aqui = this.caixa(m, 0, folga);
    const [dx, dz] = [Math.sin(aqui.rumo), Math.cos(aqui.rumo)];
    const colado = this.caixa(m, 0, ENCOSTA);
    // já está encostado nela, e ela não está à frente: seguir só o afasta
    const solta = (c: Coisa): boolean => encostados(colado, c.f, 0) && (c.f.x - aqui.x) * dx + (c.f.z - aqui.z) * dz < aqui.hz * 0.6;
    const perto = coisas.filter((c) => !solta(c)).map((c) => ({ c, rente: encostados(aqui, c.f, 0) || (c.fixo && !m.contorna) }));
    for (let d = PALMO / 2; d <= ate; d += PALMO) {
      const larga = this.caixa(m, d, folga);
      const justa = { ...larga, hx: larga.hx - folga + ENCOSTA };
      const quando = Math.min(6, d / PELO_OLHO);
      for (const { c, rente } of perto) {
        // de quem já está rente, só não pode encostar; e o caminho da rua já desvia dos carros parados nela
        const eu = rente ? justa : larga;
        const anda = Math.hypot(c.vx, c.vz) > ANDA;
        // quem anda conta onde está e por onde vai passar
        const bate = encostados(eu, c.f, 0) || (anda && [quando - 0.6, quando, quando + 0.6].some((q) => q > 0 && encostados(eu, { ...c.f, ...this.daqui(c, q) }, 0.1)));
        if (bate) return { livre: d - PALMO / 2, bate: c };
      }
    }
    return { livre: ate, bate: null };
  }

  private daqui({ f, vx, vz, quem }: Coisa, q: number): { x: number; z: number } {
    if (!quem || quem.manobra || quem.solto) return { x: f.x + vx * q, z: f.z + vz * q };
    const { x, z } = quem.em(quem.s - quem.veiculo.comprimento / 2 + quem.v * q);
    return { x, z };
  }

  /** Quanto dá para ir para este lado sem sair do asfalto. */
  private noAsfalto(m: Motorista, lado: number): boolean {
    const { via } = m.trecho(m.s);
    const meia = m.veiculo.largura / 2;
    if (-lado > via.guia - meia - 0.08) return false;
    if (via.passa) return Math.abs(lado) < 2.8;
    const outra = this.rua.rede.vias.get(via.aoLado?.esquerda ?? '');
    const p = m.em(m.s, 0);
    // a outra mão, ou a outra faixa, vai até a guia dela
    const esquerda = outra ? outra.linha.achar(p.x, p.z).longe + (via.aoLado!.mesmoSentido ? via.largura / 2 : outra.guia) : via.largura / 2;
    return lado < esquerda - meia - 0.08;
  }

  /** Escolhe um lado por onde passa inteiro por quem está parado ali. */
  private contornar(m: Motorista, b: Coisa, livre: number): boolean {
    const { querLado, contorna, encosta } = m;
    const coisas = this.coisas(m);
    // até onde vai quem está no caminho
    const { comprimento } = m.veiculo;
    const folga = m.imovel > CANSA.de * 1.7 ? JUSTO : FOLGA;
    const aqui = m.lado;
    Object.assign(m, { contorna: 0, querLado: 0 });
    const parados = coisas.filter((c) => Math.hypot(c.vx, c.vz) < ANDA);
    let fim = livre;
    // atrás dele pode haver outro parado, sem vão em que se caiba: contorna os dois
    for (let d = livre; d < Math.min(OLHA, fim + comprimento + 2); d += PALMO) {
      const eu = this.caixa(m, d, folga);
      if (encostados(eu, b.f, 0.1) || parados.some((c) => encostados(eu, c.f, 0.1))) fim = d;
    }
    Object.assign(m, { querLado, contorna });
    const passa = fim + comprimento * 0.6;
    if (passa > OLHA) return false;
    let melhor: { lado: number; nota: number } | null = null;
    const daOutra = this.rua.naMaoDele(m);
    const naLinha = daOutra || (this.pertoDoFarol(m) && m.travado < TRAVOU);
    // ficar no lado em que já está também serve: a faixa dele é que volta para cima do outro
    for (const lado of [aqui, ...LADOS]) {
      if ((lado > NA_MAO && daOutra) || (lado !== aqui && (!this.noAsfalto(m, lado) || (lado > NA_MAO && naLinha)))) continue;
      Object.assign(m, { querLado: lado, contorna: m.s + OLHA * 2, encosta: false });
      const vista = this.olhar(m, folga, passa, coisas);
      const nota = Math.abs(lado - aqui) + (lado > 1 ? 0.5 : 0);
      if (vista.livre >= passa && nota < (melhor?.nota ?? Infinity)) melhor = { lado, nota };
    }
    Object.assign(m, { querLado, contorna, encosta });
    if (!melhor) return false;
    m.querLado = melhor.lado;
    m.contorna = m.s + fim + 0.3;
    m.peloOlho = Math.max(m.peloOlho, m.contorna + 2);
    return true;
  }

  /** Para a frente, de volta à faixa dele, passa inteiro por estes metros, sem uma linha em que pare antes de chegar nela? */
  cabeNaMao(m: Motorista, metros: number): boolean {
    const linha = this.linha(m);
    return (linha === null || linha > NA_FAIXA) && this.olhar(m, RENTE, metros).livre >= metros;
  }

  /** Está na fila de um farol: quem vai para a outra mão ali fecha a saída de quem vira para esta rua. */
  pertoDoFarol(m: Motorista): boolean {
    const t = m.rota.find((q) => q.via.passa && q.ini > m.s);
    return !!t && t.ini - m.s < NA_LINHA && this.rua.cor(t.via) !== null;
  }

  /** Metros até a linha do cruzamento em que ainda não pode entrar; nulo se o caminho dele está livre. */
  private linha(m: Motorista): number | null {
    const i = m.rota.findIndex((t) => t.via.passa && !m.passes.has(t) && t.ini + t.via.linha.total > m.s);
    const t = m.rota[i];
    if (!t || t.ini - m.s > 12) return null;
    const falta = t.ini - 0.7 - m.s;
    const ate = this.rua.ateSair(m, i);
    const passes = () => {
      for (const q of ate) if (q.via.passa) m.passes.add(q);
      return null;
    };
    // já está nele: sai dali
    if (falta < -1.2) return passes();
    const cor = this.rua.cor(t.via);
    if (cor && cor !== 'verde') return falta;
    const saida = ate.at(-1)!;
    const inteiro = saida.ini + m.veiculo.comprimento + 0.6 - m.s;
    const tempo = inteiro / PELO_OLHO;
    const cruza = new Set(ate.flatMap(({ via }) => via.passa?.cruza.map((q) => q.via) ?? []));
    // só entra com o caminho livre até caber inteiro na rua de destino, e sem ninguém chegando
    if (this.olhar(m, RENTE, inteiro).livre < inteiro) return falta;
    for (const o of this.rua.motoristas) {
      if (o === m || !this.rua.dirige(o) || m.atravessa.has(o)) continue;
      const anda = o.v > ANDA || this.rua.tempo - (this.foi.get(o) ?? this.rua.tempo) < ENTRANDO;
      if (anda && [...o.passes].some((q) => cruza.has(q.via.id) && q.ini + q.via.linha.total > o.s - o.veiculo.comprimento)) return falta;
    }
    for (const v of cruza) if (this.rua.vemVindo(m, v, Math.min(tempo, 7))) return falta;
    return passes();
  }

  /** Quem tem a vez e já entra no cruzamento só não passa por cima de quem anda ali pelo olho, sem vez nenhuma. */
  noMeio(m: Motorista): Frente | null {
    if (![...m.passes].some((t) => t.ini < m.s + NO_MEIO && t.ini + t.via.linha.total > m.s)) return null;
    if (!this.rua.motoristas.some((o) => o !== m && o.peloOlho > 0 && Math.hypot(o.pose.x - m.pose.x, o.pose.z - m.pose.z) < NO_MEIO + 8)) return null;
    const { livre, bate } = this.olhar(m, RENTE, NO_MEIO, this.coisas(m).filter((c) => (c.quem?.peloOlho ?? 0) > 0));
    return bate ? { metros: Math.max(0.05, livre), v: 0, sobra: 0.45 } : null;
  }

  /** Metros até a faixa em que alguém atravessa. */
  private faixa(m: Motorista): number | null {
    for (const { via, ini } of m.rota) {
      if (ini > m.s + 10) return null;
      for (const f of via.faixas) {
        const d = ini + f.s - m.s;
        if (d > -0.6 && d < 10 && this.rua.aPe(f.travessia) === 'passa') return d;
      }
    }
    return null;
  }
}
