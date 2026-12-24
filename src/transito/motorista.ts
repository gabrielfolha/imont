import type { Voz } from '../som/vozes';
import { PELO_OLHO } from './destrava';
import type { Aperto, Trilha } from './folgas';
import type { NaLinha, P2 } from './linha';
import type { Manobra, Plano } from './manobra';
import type { LinhaDeOnibus } from './onibus';
import type { RedeViaria, Via } from './rede';

/** Medidas de quem anda na rua, em metros. */
export interface Veiculo {
  comprimento: number;
  largura: number;
  /** Do para-choque da frente ao eixo da frente, e entre os eixos. */
  balanco: number;
  entreEixos: number;
  /** Quanto acelera e quanto freia sem susto, m/s². */
  arranca: number;
  freia: number;
}

export const CARRO: Veiculo = { comprimento: 4.1, largura: 1.7, balanco: 0.8, entreEixos: 2.5, arranca: 1.7, freia: 2.2 };

/** Um jeito de dirigir: nada muito diferente, mas ninguém igual. */
export interface Jeito {
  /** Vezes a velocidade da via. */
  pressa: number;
  /** Segundos até o carro da frente. */
  folga: number;
  /** Segundos parado atrás de alguém até buzinar. */
  paciencia: number;
  /** Segundos parado no PARE, olhando para os lados. */
  espia: number;
}

/** Um pedaço da rota: a via e em que metro da viagem ela começa. */
export interface Trecho {
  via: Via;
  ini: number;
}

/** Quanto se olha para a frente, em metros. */
export const OLHA = 55;
const DURA = 7.5;
/** Quantos metros do caminho que ficou para trás ele ainda lembra. */
const DE_VOLTA = 14;
/** O que segura quem já parou. */
const NO_FREIO = 1.5;
/** Metros para o lado a cada metro andado, no desvio mais fechado, e quanto isso muda por metro, com o volante virado. */
const [DESVIA, FECHA] = [0.6, 0.3];
/** Quem é mais comprido que isto, em metros, sai do ponto bem na diagonal: de volante virado, a frente dele abre para a faixa do lado. */
const [COMPRIDO, NA_DIAGONAL] = [8, 0.17];
/** O mesmo, para acabar de chegar lá: mais macio, que a frente ainda está torta. */
const ENDIREITA = 0.13;
/** Indo para o lado, não mais que isto, m/s; e na curva para chegar lá, m/s². */
const [PARA_O_LADO, NO_DESVIO] = [1.8, 3];
/** Devagar assim passa ao lado de quem parou no caminho, m/s. */
const PASSANDO = 3.2;
/** No canto para outro passar, ninguém anda mais que isto, m/s. */
const NO_CANTO = 4.5;
/** Para ver se dá para ir ao canto: metros que se olham adiante, de quanto em quanto, e quanto se pode passar para dentro dele. */
const [ADIANTE, PALMO, RASPA] = [16, 0.5, 0.06];
/** Aceleração de lado confortável numa curva. */
const DE_LADO = 2.3;

/** Sem ninguém a quem dar a vez. */
const QUIETO = { encosta: false, naGuia: 0, lampejo: 0, aguarda: false, teima: 0, tenta: 0, recua: null, cedeu: 0, deve: false } as const;

const SEM_BAQUE: NonNullable<Via['baques']> = [];
/** Chega a uma esquina sem farol, onde não tem a vez, a no máximo isto, em m/s. */
const OLHANDO = 5;

/** De 1 a 0, macio nas duas pontas, enquanto `x` vai de 0 a `ate`. */
const sumindo = (x: number, ate: number): number => {
  const u = Math.min(1, Math.max(0, x / ate));
  return 1 - u * u * (3 - 2 * u);
};

/** O que manda na aceleração: alguma coisa à frente, a tantos metros, andando a tanto. */
export interface Frente {
  metros: number;
  v: number;
  /** Quanto sobra quando os dois param. */
  sobra: number;
}

/** Onde está um carro que levou uma batida e agora só obedece à física. `x, z` é o meio dele. */
export interface Solto extends NaLinha {
  vx: number;
  vz: number;
}

/** A volta ao caminho depois de uma batida: o que cada eixo tinha de sobra, no metro `de` da viagem, some em `metros`. */
interface Desvio {
  frente: P2;
  tras: P2;
  de: number;
  metros: number;
}

/** Pedaço de uma via que este carro toma para si, em metros dela. */
export interface Ocupa {
  via: string;
  de: number;
  ate: number;
}

/** Uma ré pela rua para dar passagem: quanto já andou e há quantos segundos não anda. */
export interface Recuo {
  andou: number;
  parado: number;
  /** Depois dela fica no canto, até quem está na frente passar. */
  segura: boolean;
}

/** A vaga em que vai estacionar: por que faixa chega, o caminho da manobra e quem a começa quando o carro chega lá. */
export interface Chegada {
  via: string;
  plano: Plano;
  /** Começa a manobra, espera mais um pouco parado antes dela, ou desiste. */
  comecar: () => 'foi' | 'espera' | 'não dá';
}

/**
 * Um motorista da rua: sabe a rota e a velocidade, e acelera conforme o que tem pela frente. `s` são os metros
 * da viagem até o para-choque da frente. Não sabe se o carro dele é desenho ou física.
 */
export class Motorista {
  s = 0;
  v = 0;
  a = 0;
  /** Afastado da faixa, para a esquerda. */
  lado = 0;
  querLado = 0;
  /** Metros para a esquerda a cada metro andado, agora. */
  vira = 0;
  readonly rota: Trecho[] = [];
  private readonly rastro: { s: number; lado: number }[] = [];
  /** Cruzamentos em que já pode entrar, ou que ainda está atravessando. */
  readonly passes = new Set<Trecho>();
  /** Até que metro vai dando a volta em alguém parado no caminho. */
  contorna = 0;
  /** Segundos parado por culpa de quem está no caminho. */
  preso = 0;
  /** Segundos parado na linha de um cruzamento, esperando a vez. */
  naVez = 0;
  /** Segundos sem sair do lugar, fora do sinal fechado, e o metro mais longe a que já chegou. */
  imovel = 0;
  avanco = 0;
  /** O mesmo, sem que o sinal fechado, a ré ou um passinho à frente voltem a conta a zero; e o metro de onde não sai. */
  travado = 0;
  marco = 0;
  /** Travou com estes, um por causa do outro: até o segundo do trânsito de cada um, passam um pelo outro. */
  readonly atravessa = new Map<Motorista, number>();
  /** Espera com razão: na fila de um sinal que não abriu, ou de alguém que manobra. */
  comRazao = false;
  /** Está no canto, ou na fila de quem está, e os da outra mão passam. */
  vendoPassar = false;
  /** O carro logo à frente dele, na mesma fila. */
  atrasDe: Motorista | null = null;
  /** Cansou das regras: até este metro vai devagar por onde couber. Zero: segue as regras. */
  peloOlho = 0;
  /** Segundos até poder dar outra ré para abrir espaço. */
  outraRe = 0;
  /** Pisca para que lado: 1 esquerda, -1 direita. */
  seta: -1 | 0 | 1 = 0;
  freando = false;
  /** Só o ônibus tem linha: as paradas dele, e quanto as portas estão abertas. */
  linha: LinhaDeOnibus | null = null;
  /** Fora do comando da rua: quem manda nele é a física. */
  solto: Solto | null = null;
  /** Segundos que ainda fica parado onde está, reclamando de um esbarrão. */
  espera = 0;
  alerta = false;
  /** O que está dizendo, e até que segundo do trânsito. */
  fala: { texto: string; ate: number } | null = null;
  voz: Voz = { tom: 120, boca: 1 };
  private desvio: Desvio | null = null;
  /** Estacionando ou saindo da vaga: enquanto dura, o carro segue este caminho e não a rota. */
  manobra: Manobra | null = null;
  /** O que a manobra tira dos outros. */
  ocupa: readonly Ocupa[] = [];
  /** Ia sair da vaga e fecharam a frente: o que volta a tomar da faixa quando abrir. */
  aindaNao: readonly Ocupa[] | null = null;
  chegada: Chegada | null = null;
  /** Para onde quer ir: escolhe a saída de cada cruzamento. Sem isto, qualquer uma serve. */
  guia: ((depois: readonly string[]) => string | undefined) | null = null;
  /** Metros andados fora da rota, com os de ré para menos: é por eles que a roda gira na manobra. */
  rodou = 0;
  /** O carro dele: modelo, cor e quem está ao volante. */
  carro: { ficha: string; cor: string; cara: number } | null = null;
  /** Parado na vaga, fora do trânsito. */
  naVaga = false;
  /** Ninguém ao volante. */
  vazio = false;
  /** A mais que isto não anda, m/s: está procurando lugar. */
  maximo = Infinity;
  /** Está dando a volta no fim de uma rua sem saída. */
  retorna = false;
  /** Passou do lugar de dar a volta: não tem por onde seguir. */
  semSaida = false;
  /** Os apertos da rua que são dele até sair deles. */
  readonly apertos = new Set<Aperto>();
  /** Vem alguém: vai pelo canto, e não pelo meio do vão. */
  encosta = false;
  /** Segundos parado no canto, vendo os outros passarem. */
  naGuia = 0;
  /** Até que segundo do trânsito pisca o farol para alguém. */
  lampejo = 0;
  /** Esperando num canto, de pisca-alerta. */
  aguarda = false;
  /** Segundos de frente para outro, nenhum dos dois cedendo. */
  teima = 0;
  /** Segundos até procurar de novo por onde passar. */
  tenta = 0;
  recua: Recuo | null = null;
  /** Em que segundo do trânsito deu ré para quem está na frente dele. Zero: já seguiu. */
  cedeu = 0;
  /** Há quantos segundos está parado para alguém sair de uma garagem, e em que segundo do trânsito volta a fazer isso. */
  gentil = { ha: 0, volta: 0 };
  /** Para quem está parado, para ele sair da vaga. */
  cedeA: Motorista | null = null;
  /** Quer sair da vaga e espera um vão: as faixas de que precisa, e desde que segundo do trânsito. */
  pede: { faixas: readonly Ocupa[]; desde: number } | null = null;
  /** Em que segundo buzinou para quem vinha na contramão. */
  apitou = -99;
  /** Quem joga estava de frente para ele: se abrir caminho, ganha um agradecimento. */
  deve = false;
  /** Seta de quem muda de lado dentro da rua: para onde, e até que segundo fica acesa. */
  pisca: { para: -1 | 1; ate: number } = { para: 1, ate: 0 };
  /** O caminho entre os carros parados desta faixa; nulo onde se vai pela linha dela. */
  trilha: (via: Via) => Trilha | null = () => null;

  constructor(readonly id: number, readonly veiculo: Veiculo, readonly jeito: Jeito, private rede: RedeViaria, private readonly escolher: (depois: readonly string[]) => string) {}

  /** Começa a viagem no metro `s` desta via. */
  largar(via: string, s: number, v = 0): void {
    this.rota.length = 0;
    this.rota.push({ via: this.rede.vias.get(via)!, ini: 0 });
    Object.assign(this, { s, v, a: 0, lado: 0, querLado: 0, vira: 0, contorna: 0, preso: 0, naVez: 0, solto: null, espera: 0, alerta: false, fala: null, desvio: null, manobra: null, ocupa: [], aindaNao: null, chegada: null, guia: null, maximo: Infinity, naVaga: false, vazio: false, pede: null, cedeA: null, retorna: false, semSaida: false, comRazao: false, vendoPassar: false, atrasDe: null, imovel: 0, avanco: s, travado: 0, marco: s, peloOlho: 0, outraRe: 0, ...QUIETO });
    this.passes.clear();
    this.apertos.clear();
    for (const o of this.atravessa.keys()) o.atravessa.delete(this);
    this.atravessa.clear();
    this.rastro.length = 0;
    this.planejar();
  }

  /** Emenda vias até ter o que olhar, e esquece as que já ficaram para trás. */
  planejar(): void {
    const { rota } = this;
    for (;;) {
      const { via, ini } = rota.at(-1)!;
      const fim = ini + via.linha.total;
      // o plano acaba sempre numa rua em que dá para parar
      if ((fim > this.s + OLHA && !via.passa && via.linha.total > this.veiculo.comprimento + 5) || via.depois.length === 0) break;
      // não dá outra volta na mesma praça se há por onde sair dela
      const novas = via.depois.filter((d) => !rota.some((t) => t.via.id === d));
      rota.push({ via: this.rede.vias.get(this.escolher(novas.length ? novas : via.depois))!, ini: fim });
    }
    const passou = this.s - this.veiculo.comprimento - 3;
    for (const t of this.passes) if (t.ini + t.via.linha.total < passou) this.passes.delete(t);
    // guarda um pedaço do que já passou: pode ser preciso voltar de ré
    while (rota.length > 1 && rota[1]!.ini < passou - DE_VOLTA) this.passes.delete(rota.shift()!);
  }

  /**
   * As ruas em volta mudaram: as que continuam têm o mesmo nome, mas podem começar noutro ponto ou levar a outras. Segue
   * de onde está, no mesmo metro da viagem. Devolve falso se a rua em que está não existe mais.
   */
  trocarRede(rede: RedeViaria): boolean {
    this.rede = rede;
    const { rota, s } = this;
    if (!rota.length) return false;
    const aqui = this.trecho(s);
    const via = rede.vias.get(aqui.via.id);
    const p = aqui.via.linha.em(s - aqui.ini);
    const onde = via?.linha.achar(p.x, p.z);
    if (!via || onde!.longe > 0.5) return false;
    if (Math.abs(via.linha.total - aqui.via.linha.total) > 1e-3) aqui.ini = s - onde!.s;
    aqui.via = via;
    const i = rota.indexOf(aqui);
    const trocar = (k: number, ini: (v: Via) => number): boolean => {
      const nova = rede.vias.get(rota[k]!.via.id);
      if (nova) Object.assign(rota[k]!, { via: nova, ini: ini(nova) });
      return !!nova;
    };
    // onde o caminho se interrompe, o que vem depois (ou o que veio antes) sai da rota
    const cortar = (de: number, quantos: number): void => rota.splice(de, quantos).forEach((t) => this.passes.delete(t));
    for (let k = i + 1; k < rota.length; k++) if (!trocar(k, () => rota[k - 1]!.ini + rota[k - 1]!.via.linha.total)) cortar(k, rota.length - k);
    for (let k = i - 1; k >= 0; k--) {
      if (trocar(k, (v) => rota[k + 1]!.ini - v.linha.total)) continue;
      cortar(0, k + 1);
      break;
    }
    if (!this.naVaga) this.planejar();
    return true;
  }

  /** O trecho em que está o metro `s` da viagem. */
  trecho(s: number): Trecho {
    const { rota } = this;
    let i = rota.length - 1;
    while (i > 0 && rota[i]!.ini > s) i--;
    return rota[i]!;
  }

  em(s: number, lado = this.ladoEm(s)): NaLinha {
    const t = this.trecho(s);
    return t.via.linha.em(s - t.ini, lado);
  }

  /** Quanto quer se afastar da faixa neste metro: o que decidiu, ou o que os carros parados deixam. */
  private alvo(s: number): number {
    if (this.contorna || this.cedeu || this.linha) return this.querLado;
    const t = this.trecho(s);
    return this.trilha(t.via)?.lado(s - t.ini, this.encosta) ?? 0;
  }

  /** Quantos metros para a esquerda ainda vai, daqui a `metros`. */
  puxa(metros: number): number {
    return this.alvo(this.s - this.veiculo.balanco + metros) - this.lado;
  }

  /** Quanto muda de lado por metro, no volante mais virado que esta velocidade aceita. */
  private get fecha(): number {
    return Math.min(FECHA, NO_DESVIO / Math.max(1, this.v * this.v));
  }

  /** O mais que ele inclina para chegar a um lado a estes metros para a esquerda. */
  private inclina(falta: number): number {
    return falta > 0 && this.veiculo.comprimento > COMPRIDO ? NA_DIAGONAL : DESVIA;
  }

  /**
   * Quantos dos `falta` metros para o lado consegue ir em `d` metros andados: vira, vai reto na diagonal e endireita,
   * como em `irParaOLado`. Quem está parado conta com a velocidade em que vai passar.
   */
  chega(falta: number, d: number): number {
    const quer = Math.abs(falta);
    const v = this.peloOlho ? this.v : Math.max(this.v, PASSANDO);
    const vira = this.fecha * 1.2;
    const endireita = Math.min(this.fecha, ENDIREITA);
    const ja = Math.max(0, this.vira * Math.sign(falta));
    const reta = Math.max(ja, Math.min(this.inclina(falta), PARA_O_LADO / v, Math.sqrt((2 * quer + (ja * ja) / vira) / (1 / vira + 1 / endireita))));
    const um = (reta - ja) / vira;
    if (d < um) return Math.sign(falta) * Math.min(quer, ja * d + (vira * d * d) / 2);
    const [foi, resta] = [(reta * reta - ja * ja) / (2 * vira), (reta * reta) / (2 * endireita)];
    const dois = Math.max(0, quer - foi - resta) / Math.max(0.01, reta);
    if (d < um + dois) return Math.sign(falta) * Math.min(quer, foi + reta * (d - um));
    const fim = Math.max(0, reta - endireita * (d - um - dois));
    return Math.sign(falta) * Math.max(0, quer - (fim * fim) / (2 * endireita));
  }

  /** Quanto se afasta da faixa neste metro: por onde já passou, ou para onde está indo. */
  ladoEm(s: number): number {
    const d = s - (this.s - this.veiculo.balanco);
    if (d >= 0) return this.lado + this.chega(this.alvo(s) - this.lado, d);
    for (let i = this.rastro.length - 1; i >= 0; i--) if (this.rastro[i]!.s <= s) return this.rastro[i]!.lado;
    return this.rastro[0]?.lado ?? this.lado;
  }

  /** A rua acabou e o carro inteiro já saiu dela. */
  get acabou(): boolean {
    const { via, ini } = this.rota.at(-1)!;
    return via.depois.length === 0 && this.s > ini + via.linha.total - 0.5;
  }

  /**
   * Volta a seguir a rota daqui, com a frente no metro `s` dela. O carro sai de onde a batida o deixou e entra no
   * caminho andando, primeiro o eixo da frente e depois o de trás. `lado` é o quanto já está afastado dela.
   */
  retomar(s: number, frente: P2, tras: P2, lado = 0): void {
    const { balanco, entreEixos } = this.veiculo;
    Object.assign(this, { s, v: 0, a: 0, lado, querLado: lado, vira: 0, contorna: 0, preso: 0, naVez: 0, solto: null, espera: 0, alerta: false, desvio: null, manobra: null, ocupa: [], aindaNao: null, retorna: false, ...QUIETO });
    this.rastro.length = 0;
    if (lado) this.rastro.push({ s: s - balanco, lado });
    const [f, t] = [this.em(s - balanco), this.em(s - balanco - entreEixos)];
    const sobra = (p: P2, q: NaLinha): P2 => [p[0] - q.x, p[1] - q.z];
    const [sf, st] = [sobra(frente, f), sobra(tras, t)];
    this.desvio = { frente: sf, tras: st, de: s, metros: 5 + 2.6 * Math.max(Math.hypot(...sf), Math.hypot(...st)) };
    this.planejar();
  }

  /** Onde estão os dois eixos com o para-choque da frente no metro `s`: na linha, ou voltando para ela. */
  eixos(s = this.s): [frente: NaLinha, tras: NaLinha] {
    if (this.manobra) return this.manobra.eixos(s - this.s);
    const { balanco, entreEixos } = this.veiculo;
    const [f, t] = [this.em(s - balanco), this.em(s - balanco - entreEixos)];
    const d = this.desvio;
    if (d) {
      const andou = s - d.de;
      const [kf, kt] = [sumindo(andou, d.metros), sumindo(andou - entreEixos * 0.6, d.metros)];
      f.x += d.frente[0] * kf;
      f.z += d.frente[1] * kf;
      t.x += d.tras[0] * kt;
      t.z += d.tras[1] * kt;
      // a roda aponta para onde o eixo anda, e não para onde a rua vai
      const puxa = (sumindo(andou + 0.1, d.metros) - kf) * 10;
      f.rumo = Math.atan2(Math.sin(f.rumo) + d.frente[0] * puxa, Math.cos(f.rumo) + d.frente[1] * puxa);
    }
    return [f, t];
  }

  /** Meio do carro e para onde ele aponta. */
  get pose(): NaLinha {
    if (this.solto) return this.solto;
    const { comprimento, balanco } = this.veiculo;
    const [f, t] = this.eixos();
    const rumo = Math.atan2(f.x - t.x, f.z - t.z);
    const atras = comprimento / 2 - balanco;
    return { x: f.x - Math.sin(rumo) * atras, z: f.z - Math.cos(rumo) * atras, rumo };
  }

  /** Velocidade para onde o carro aponta: de ré é negativa. */
  get anda(): number {
    return this.manobra?.re ? -this.v : this.v;
  }

  /** Metros para parar sem susto, contando a reação. */
  get paraEm(): number {
    return (this.v * this.v) / (2 * this.veiculo.freia) + this.v * 0.3;
  }

  /** A mais rápida que a via e as curvas adiante deixam. */
  private teto(): number {
    const { freia } = this.veiculo;
    let teto = this.peloOlho ? PELO_OLHO : this.contorna > this.s - this.veiculo.comprimento ? PASSANDO : this.encosta ? Math.min(this.maximo, NO_CANTO) : this.maximo;
    for (const { via, ini } of this.rota) {
      const fim = ini + via.linha.total;
      if (fim < this.s - this.veiculo.comprimento || ini > this.s + OLHA) continue;
      this.trilha(via)?.devagar(this.s - this.veiculo.comprimento * 0.8 - ini, this.s + this.paraEm + 14 - ini, this.encosta, (s, v) => {
        teto = Math.min(teto, Math.sqrt(v * v + 2 * freia * 0.7 * Math.max(0, ini + s - this.s)));
      });
      for (const b of via.baques ?? SEM_BAQUE) {
        // até a roda de trás passar
        if (ini + b.s + b.meia < this.s - this.veiculo.comprimento * 0.85) continue;
        teto = Math.min(teto, Math.sqrt(b.v * b.v + 2 * freia * 0.6 * Math.max(0, ini + b.s - b.meia - this.s)));
      }
      const ate = Math.max(0, ini - this.s);
      if (via.passa?.olha && ate > 0) teto = Math.min(teto, Math.sqrt(OLHANDO ** 2 + 2 * freia * 0.6 * ate));
      teto = Math.min(teto, Math.sqrt((via.limite * this.jeito.pressa) ** 2 + 2 * freia * 0.7 * ate));
      via.linha.curvasEntre(Math.max(0, this.s - this.veiculo.comprimento * 0.7 - ini), Math.min(via.linha.total, this.s + OLHA - ini), (s, k) => {
        teto = Math.min(teto, Math.sqrt(DE_LADO / k + 2 * freia * 0.7 * Math.max(0, ini + s - this.s)));
      });
    }
    return teto;
  }

  /** Quanto o volante dele inclina o caminho no fim de `ds` metros, querendo ir para o alvo: em curva, reto, e em curva de volta. */
  private virando(eixo: number, ds: number, lado: number, vira: number): number {
    const { fecha } = this;
    const falta = this.alvo(eixo) - lado;
    const de = Math.abs(falta) < 0.004 && Math.abs(vira) < 0.02 ? 0 : vira;
    const caminho = (this.alvo(eixo + 0.6) - this.alvo(eixo - 0.6)) / 1.2;
    const reta = Math.min(this.inclina(falta), PARA_O_LADO / Math.max(0.1, this.v));
    // o caminho mudou de repente: o que ele inclina não conta
    const quer = (Math.abs(caminho) < reta ? caminho : 0) + Math.sign(falta) * Math.min(Math.sqrt(2 * Math.min(fecha, ENDIREITA) * Math.abs(falta)), Math.abs(falta) / ds);
    return de + Math.max(-fecha * ds * 1.2, Math.min(fecha * ds * 1.2, Math.max(-reta, Math.min(reta, quer)) - de));
  }

  private irParaOLado(eixo: number, ds: number): void {
    if (ds <= 0) return;
    this.vira = this.virando(eixo, ds, this.lado, this.vira);
    this.lado += this.vira * ds;
  }

  /** Dá para ir daqui para o canto sem raspar no próximo carro parado? Entre um e outro às vezes não sobra rua para ir e voltar. */
  vaiParaOCanto(): boolean {
    if (this.encosta || this.contorna || this.cedeu || this.linha) return true;
    let { lado, vira } = this;
    const eixo = this.s - this.veiculo.balanco;
    this.encosta = true;
    let cabe = true;
    for (let d = PALMO; d < ADIANTE && cabe; d += PALMO) {
      vira = this.virando(eixo + d, PALMO, lado, vira);
      lado += vira * PALMO;
      cabe = lado > this.alvo(eixo + d) - RASPA;
    }
    this.encosta = false;
    return cabe;
  }

  /** Segue a velocidade da via sem encostar em nada do que está à frente. */
  passo(dt: number, frente: readonly Frente[]): void {
    const { arranca, freia } = this.veiculo;
    const { v } = this;
    const teto = Math.max(0.5, this.teto());
    let a = v > teto ? -Math.min(freia * 1.3, (v - teto) * 2.5) : arranca * (1 - (v / teto) ** 4);
    for (const f of frente) {
      // atrás de quem anda guarda distância; de quem parou, só a de parar
      const folga = 0.35 + (this.jeito.folga - 0.35) * Math.min(1, Math.max(0, f.v) / 4);
      const quer = f.sobra + Math.max(0, v * folga + (v * (v - f.v)) / (2 * Math.sqrt(arranca * freia)));
      const falta = Math.max(0.05, f.metros);
      a = Math.min(a, arranca * (1 - (v / teto) ** 4 - (quer / falta) ** 2));
    }
    this.a = Math.max(-DURA, Math.min(this.a + 6 * dt, a));
    const antes = this.v;
    this.v = Math.max(0, v + this.a * dt);
    // parado, o pé já está no freio: não freia mais que isto, e sai sem demora quando abre
    if (this.v < 0.05 && this.a < 0) Object.assign(this, { v: 0, a: Math.max(this.a, -NO_FREIO) });
    this.s += ((antes + this.v) / 2) * dt;
    const eixo = this.s - this.veiculo.balanco;
    this.irParaOLado(eixo, ((antes + this.v) / 2) * dt);
    if (eixo - (this.rastro.at(-1)?.s ?? -9) > 0.2) {
      this.rastro.push({ s: eixo, lado: this.lado });
      if (this.rastro.length > 60) this.rastro.shift();
    }
    if (this.desvio && this.s > this.desvio.de + this.desvio.metros + this.veiculo.entreEixos) this.desvio = null;
    this.freando = this.a < -0.7 || (this.v < 0.1 && frente.length > 0);
    this.planejar();
  }
}
