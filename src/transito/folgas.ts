import type { Forma2 } from '../pessoas/mente/plano';
import { encostados } from '../pessoas/mente/transito-perto';
import type { Caixa } from './manobra';
import type { RedeViaria, Via } from './rede';

/*
 * Por onde se passa numa rua com carro parado. De metro em metro mede-se quanto há livre de cada lado da faixa; dali
 * saem o caminho de quem passa (no meio do vão), o de quem encosta para outro passar, e os apertos: os pedaços de mão
 * dupla em que só cabe um carro de cada vez. Quem vai e quem espera, decide-se em rua-apertada.ts.
 */

/** Dois carros desta largura se cruzam com `ENTRE` metros de meio a meio. */
const COMUM = 1.8;
const ENTRE = COMUM + 0.2;
/** Indo para o lado, a lataria fica para trás do caminho dos eixos e a traseira abre para o outro lado: quanto mais de espaço isso pede, por metro para o lado a cada metro. */
const ATRASO = 0.3;
/** Metros antes e depois de um aperto em que a traseira de quem encosta, ou a frente de quem sai, ainda sobra para o meio. */
const TRASEIRA = 0.6;
/** Um vão mais curto que isto, em metros, não serve para esperar: o carro não cabe inteiro nele. */
const VAO = 6.2;
/** O carro com que se procura um vão de um lado só: onde ele espera encostado, outro igual passa rente. */
const MEDIO = { comprimento: 4.5, largura: COMUM, balanco: 0.85, entreEixos: 2.6 };
/** Folga em volta de cada um, em metros; e só se procura num aperto mais comprido que isto. */
const [RENTE, COMPRIDO] = [0.05, 26];
/** Metros antes do aperto em que se espera. */
export const PARA = 1.6;
/** O que está parado vale um pouco antes e um pouco depois dele: o carro dobra em volta, não em cima. */
const BORDA = 1;
/** Como se vai para o lado: até quantos metros a cada metro andado, e quanto isso muda por metro, que é o volante. */
interface Vira {
  reta: number;
  curva: number;
}
const PASSA: Vira = { reta: 0.36, curva: 0.07 };
const ENCOSTA: Vira = { reta: 0.52, curva: 0.16 };
/** Com menos sobra que isto, em metros, vai-se pelo meio. */
const JUSTO = 0.9;
/** Folga de cada lado de quem passa, se houver. */
const FOLGA = 0.22;
/** Com menos sobra que isto, em metros, somando os dois lados, não se tenta. */
const NAO_CABE = 0.16;
/** Quanto se anda conforme a sobra: de 19 a 23 km/h entre os retrovisores. */
const DEVAGAR = [[0.6, 5.2], [1.25, 6.4]] as const;
/** Chegando para o lado, não mais que isto, em m/s de lado, e em m/s² na curva. */
const [DE_LADO, NA_CURVA] = [1.6, 2];
/** De quanto em quanto tempo se olha de novo quem está parado numa rua, em segundos. */
const DE_NOVO = 2.5;
/** Ruas medidas por passo, no máximo. */
const POR_PASSO = 2;

/** Um pedaço de mão dupla em que não cabem dois. */
export interface Aperto {
  /** De que metro a que metro de cada uma das duas faixas ele vai. */
  readonly em: ReadonlyMap<string, readonly [de: number, ate: number]>;
  /** As faixas que têm o obstáculo do lado delas. */
  readonly tapa: ReadonlySet<string>;
  /** As faixas que, depois dele, não têm onde parar: quem vem por elas toma também o aperto seguinte. */
  readonly emenda: ReadonlySet<string>;
  /** Por que faixa entrou o último, e quantos seguidos por ela. */
  ultimo: string;
  seguidos: number;
}

interface Medida {
  via: Via;
  /** Livre à direita e à esquerda da linha da faixa, em cada metro dela. */
  direita: Float32Array;
  esquerda: Float32Array;
  /** Daqui até a linha da outra mão, em cada metro. */
  outra: Float32Array;
  /** Há alguma coisa parada do lado direito dela, neste metro. */
  tapado: Uint8Array;
}

/** O caminho de um carro desta largura por uma faixa. */
export class Trilha {
  /** A velocidade que cada metro deixa, a quem vai pelo meio e a quem vai pelo canto. */
  private readonly veloz: readonly [meio: Float32Array, canto: Float32Array];

  constructor(private readonly passa: Float32Array, private readonly canto: Float32Array, private readonly sobra: Float32Array) {
    const de = (l: Float32Array) => sobra.map((x, k) => {
      const [antes, aqui, depois] = [l[k - 1] ?? l[k]!, l[k]!, l[k + 1] ?? l[k]!];
      const [vira, dobra] = [Math.abs(depois - aqui), Math.abs(depois - 2 * aqui + antes)];
      return Math.min(DEVAGAR.find(([ate]) => x < ate)?.[1] ?? Infinity, vira > 0.04 ? DE_LADO / vira : Infinity, dobra > 0.01 ? Math.sqrt(NA_CURVA / dobra) : Infinity);
    });
    this.veloz = [de(passa), de(canto)];
  }

  static em(l: Float32Array, s: number): number {
    const n = l.length - 1;
    const k = Math.min(n, Math.max(0, s));
    const i = Math.min(n, Math.floor(k));
    return l[i]! + (l[Math.min(n, i + 1)]! - l[i]!) * (k - i);
  }

  /** Quanto se afasta da linha da faixa neste metro, para a esquerda: no meio do vão, ou encostado à direita. */
  lado(s: number, encosta = false): number {
    return Trilha.em(encosta ? this.canto : this.passa, s);
  }

  /** O que sobra dos dois lados, somados, para um carro desta largura. */
  folga(s: number): number {
    return Trilha.em(this.sobra, s);
  }

  /** Chama `f` com cada metro entre `de` e `ate` em que é preciso ir devagar, e a que velocidade. */
  devagar(de: number, ate: number, encosta: boolean, f: (s: number, v: number) => void): void {
    const l = this.veloz[encosta ? 1 : 0];
    for (let k = Math.max(0, Math.floor(de)); k <= Math.min(l.length - 1, ate); k++) if (l[k]! < 20) f(k, l[k]!);
  }

  /** O primeiro metro, entre `de` e `ate`, em que ele não cabe; nulo se passa por todos. */
  naoCabe(de: number, ate: number): number | null {
    for (let k = Math.max(0, Math.ceil(de)); k <= Math.min(this.sobra.length - 1, ate); k++) if (this.sobra[k]! < NAO_CABE) return k;
    return null;
  }
}

interface Rua {
  medidas: Map<string, Medida>;
  apertos: readonly Aperto[];
  /** Por faixa e por largura do carro, em pedaços de 5 cm. */
  trilhas: Map<string, Map<number, Trilha>>;
  olhada: number;
  marca: number;
}

const NENHUM: readonly Aperto[] = [];

/** Sobe e desce em volta de cada ponto alto de `l`, sem passar por baixo de nenhum, como um carro consegue: sai dele em curva e depois reto. */
function rampa(l: Float32Array, { reta, curva }: Vira): Float32Array {
  const desce: number[] = [];
  for (let d = 0; (desce.at(-1) ?? 0) < 4; d++) desce.push(d < reta / curva ? (curva * d * d) / 2 : reta * d - (reta * reta) / (2 * curva));
  return l.map((_, k) => {
    let r = -Infinity;
    for (let j = Math.max(0, k - desce.length + 1); j < Math.min(l.length, k + desce.length); j++) r = Math.max(r, l[j]! - desce[Math.abs(k - j)]!);
    return r;
  });
}

const preso = (x: number, de: number, ate: number): number => Math.min(ate, Math.max(de, x));

/** Até onde vai cada coisa parada, medida na linha desta faixa. */
function medir(via: Via, outra: Via | null, formas: readonly Forma2[]): Medida {
  const { linha } = via;
  const n = Math.ceil(linha.total) + 1;
  const [direita, esquerda, ate, tapado] = [new Float32Array(n), new Float32Array(n), new Float32Array(n), new Uint8Array(n)];
  for (let k = 0; k < n; k++) {
    const p = linha.em(Math.min(k, linha.total));
    direita[k] = via.guia;
    ate[k] = outra ? outra.linha.achar(p.x, p.z).longe : 0;
    esquerda[k] = outra ? ate[k]! + outra.guia : Math.min(20, via.livre?.esquerda ?? 20);
  }
  for (const f of formas) {
    const c = linha.achar(f.x, f.z);
    // adiante ou atrás da rua, e não ao lado dela
    if (Math.abs(Math.abs(c.lado) - c.longe) > 0.3 || c.longe > 12) continue;
    let [s0, s1, l0, l1] = [c.s, c.s, c.lado, c.lado];
    const juntar = (x: number, z: number) => {
      const q = linha.achar(x, z);
      [s0, s1, l0, l1] = [Math.min(s0, q.s), Math.max(s1, q.s), Math.min(l0, q.lado), Math.max(l1, q.lado)];
    };
    if (f.tipo === 'circulo') [s0, s1, l0, l1] = [c.s - f.r, c.s + f.r, c.lado - f.r, c.lado + f.r];
    else {
      const [s, k] = [Math.sin(f.rumo), Math.cos(f.rumo)];
      for (const a of [-1, 1]) for (const b of [-1, 0, 1]) juntar(f.x + s * f.hz * b + k * f.hx * a, f.z + k * f.hz * b - s * f.hx * a);
    }
    const m = Math.min(n - 1, Math.round(c.s));
    // de que lado da rua ele está: na mão dupla, de que lado do meio dela
    const naDireita = c.lado < (outra ? (esquerda[m]! - via.guia) / 2 : 0);
    for (let k = Math.max(0, Math.floor(s0 - BORDA)); k < Math.min(n, s1 + BORDA + 1); k++) {
      if (naDireita) {
        direita[k] = Math.min(direita[k]!, -l1);
        tapado[k] = 1;
      } else esquerda[k] = Math.min(esquerda[k]!, l0);
    }
  }
  return { via, direita, esquerda, outra: ate, tapado };
}

/** O mais à direita que um carro desta largura vai, deixando espaço para outro passar. */
function encostado({ direita, esquerda }: Medida, largura: number): Float32Array {
  return rampa(direita.map((d, k) => {
    const total = d + esquerda[k]!;
    const folga = preso((total - largura - COMUM) / 3, 0.1, 0.3);
    return total < largura + 2 * folga ? (esquerda[k]! - d) / 2 : -d + largura / 2 + folga;
  }), ENCOSTA);
}

const inclina = (l: Float32Array, k: number): number => Math.abs(l[Math.min(l.length - 1, k + 1)]! - l[Math.max(0, k - 1)]!) / 2;

/** Onde as duas mãos não cabem lado a lado, nem com cada uma no seu canto. */
function apertar(ida: Medida, volta: Medida): Aperto[] {
  const [a, b] = [encostado(ida, COMUM), encostado(volta, COMUM)];
  const [l, m] = [ida.via.linha, volta.via.linha];
  const naVolta = (k: number): number => {
    const p = l.em(Math.min(k, l.total));
    return m.achar(p.x, p.z).s;
  };
  const pedacos: [number, number][] = [];
  for (let k = 0; k < a.length; k++) {
    const q = Math.min(b.length - 1, Math.round(naVolta(k)));
    if (ida.outra[k]! - a[k]! - b[q]! >= ENTRE + ATRASO * (inclina(a, k) + inclina(b, q))) continue;
    const ultimo = pedacos.at(-1);
    // num vão curto demais entre dois apertos não cabe quem espera: é um aperto só
    if (ultimo && k - ultimo[1] <= VAO + TRASEIRA * 2) ultimo[1] = k;
    else pedacos.push([k, k]);
  }
  const partes = pedacos.flatMap(([k0, k1]) => {
    let resto: Parte = { de: Math.max(0, k0 - TRASEIRA), ate: Math.min(a.length - 1, k1 + TRASEIRA), emenda: new Set() };
    const saida = [resto];
    for (const { de, ate, quem } of recuos(ida, volta, a, b, naVolta, k0, k1)) {
      // quem vai por aqui espera com a frente no fim do vão; quem vem, com a frente no começo dele
      const [x, y] = [quem === 'volta' ? de - PARA : de, quem === 'ida' ? ate + PARA : ate];
      if (x < resto.de + 2 || y > resto.ate - 2) continue;
      const depois: Parte = { de: y, ate: resto.ate, emenda: new Set() };
      resto.ate = x;
      if (quem === 'volta') resto.emenda.add(ida.via.id);
      if (quem === 'ida') depois.emenda.add(volta.via.id);
      saida.push((resto = depois));
    }
    return saida;
  });
  return partes.map(({ de, ate, emenda }) => {
    const [x, y] = [naVolta(ate), naVolta(de)];
    const tapa = (r: Medida, i: number, j: number) => r.tapado.subarray(Math.floor(i), Math.ceil(j) + 1).some(Boolean);
    return {
      em: new Map([[ida.via.id, [de, ate]], [volta.via.id, [Math.min(x, y), Math.max(x, y)]]]),
      tapa: new Set([...(tapa(ida, de, ate) ? [ida.via.id] : []), ...(tapa(volta, Math.min(x, y), Math.max(x, y)) ? [volta.via.id] : [])]),
      emenda, ultimo: '', seguidos: 0,
    };
  });
}

/** Um pedaço de aperto, em metros da ida. */
interface Parte {
  de: number;
  ate: number;
  emenda: Set<string>;
}

/** O carro com o para-choque da frente neste metro, indo por esta linha. */
function noCanto({ linha }: Via, canto: Float32Array, s: number): Caixa {
  const eixo = (d: number) => linha.em(Math.max(0, s - d), Trilha.em(canto, Math.max(0, s - d)));
  const [f, t] = [eixo(MEDIO.balanco), eixo(MEDIO.balanco + MEDIO.entreEixos)];
  const meio = MEDIO.entreEixos + MEDIO.balanco - MEDIO.comprimento / 2;
  const rumo = Math.atan2(f.x - t.x, f.z - t.z);
  return { tipo: 'caixa', x: t.x + Math.sin(rumo) * meio, z: t.z + Math.cos(rumo) * meio, rumo, hx: MEDIO.largura / 2 + RENTE, hz: MEDIO.comprimento / 2 };
}

/**
 * Dentro de um aperto comprido, os vãos de um lado só: um encosta onde cabe inteiro, espera parado, e o outro passa rente.
 * De onde a onde fica o carro, em metros da ida, e quem pode esperar ali.
 */
function recuos(ida: Medida, volta: Medida, a: Float32Array, b: Float32Array, naVolta: (k: number) => number, k0: number, k1: number): { de: number; ate: number; quem: 'ida' | 'volta' }[] {
  const saida: { de: number; ate: number; quem: 'ida' | 'volta' }[] = [];
  if (k1 - k0 < COMPRIDO) return saida;
  const { comprimento: c } = MEDIO;
  for (const quem of ['ida', 'volta'] as const) {
    const [espera, passa] = quem === 'ida' ? [ida, volta] : [volta, ida];
    const [ce, cp] = quem === 'ida' ? [a, b] : [b, a];
    const cabe = (k: number): boolean => {
      // no meio dele já não sobra rua
      const m = Math.round(quem === 'ida' ? k - c / 2 : k + c / 2);
      if (ida.outra[m]! - a[m]! - b[Math.min(b.length - 1, Math.round(naVolta(m)))]! < COMUM) return false;
      const eu = noCanto(espera.via, ce, quem === 'ida' ? k : naVolta(k));
      const la = passa.via.linha.achar(eu.x, eu.z).s;
      for (let s = la - c / 2 - 1; s < la + c * 1.5 + 1; s += 0.75) if (encostados(eu, noCanto(passa.via, cp, s), 0)) return false;
      return true;
    };
    let de = -1;
    for (let k = k0 + 3; k <= k1 - 2; k++) {
      const sim = k < k1 - 2 && cabe(k);
      if (sim && de < 0) de = k;
      if (sim || de < 0) continue;
      const k2 = k - 1;
      saida.push(quem === 'ida' ? { de: de - c, ate: k2, quem } : { de, ate: k2 + c, quem });
      de = -1;
    }
  }
  return saida.sort((x, y) => x.de - y.de);
}

/** Tira as quinas do caminho, sem sair dos limites. */
function macia(l: Float32Array, baixo: Float32Array, alto: Float32Array): Float32Array {
  for (let v = 0; v < 3; v++) {
    const antes = l;
    l = antes.map((x, k) => preso((antes[Math.max(0, k - 1)]! + 2 * x + antes[Math.min(antes.length - 1, k + 1)]!) / 4, baixo[k]!, alto[k]!));
  }
  return l;
}

/** O caminho de um carro desta largura: na linha da faixa onde dá, e no meio do vão onde aperta. */
function trilhar(r: Medida, apertos: readonly Aperto[], largura: number): Trilha {
  const { direita, esquerda, via } = r;
  const n = direita.length;
  const sobra = direita.map((d, k) => d + esquerda[k]! - largura);
  const [baixo, alto] = [new Float32Array(n), new Float32Array(n)];
  for (let k = 0; k < n; k++) {
    const f = Math.min(FOLGA, Math.max(0, sobra[k]! / 2));
    [baixo[k], alto[k]] = [-direita[k]! + largura / 2 + f, esquerda[k]! - largura / 2 - f];
    if (baixo[k]! > alto[k]!) baixo[k] = alto[k] = (esquerda[k]! - direita[k]!) / 2;
  }
  // no mais justo de cada aperto vai-se pelo meio, e de um para o outro reto, sem entrar em cada vão do caminho
  const meio = new Float32Array(n);
  const noMeio = (k: number) => (baixo[k]! + alto[k]!) / 2;
  const justos = apertos.flatMap((a) => {
    const [de, ate] = a.em.get(via.id)!;
    const l = Array.from({ length: Math.floor(Math.min(n - 1, ate)) - Math.ceil(de) + 1 }, (_, i) => Math.ceil(de) + i);
    const menor = Math.min(...l.map((k) => sobra[k]!));
    return l.filter((k) => sobra[k]! < Math.max(JUSTO, menor + 0.05));
  }).sort((a, b) => a - b);
  if (justos.length) {
    justos.forEach((k, i) => {
      const [antes, x] = [justos[i - 1] ?? k, noMeio(k)];
      for (let j = antes; j <= k; j++) meio[j] = x + (j === k ? 0 : ((noMeio(antes) - x) * (k - j)) / (k - antes));
    });
    const [a, b] = [justos[0]!, justos.at(-1)!];
    const some = (de: number, metros: number) => Math.sign(meio[de]!) * Math.max(0, Math.abs(meio[de]!) - metros * PASSA.reta);
    for (let k = a - 1; k >= 0; k--) meio[k] = some(a, a - k);
    for (let k = b + 1; k < n; k++) meio[k] = some(b, k - b);
  }
  const [piso, teto] = [rampa(baixo, PASSA), rampa(alto.map((x) => -x), PASSA).map((x) => -x)];
  const passa = macia(meio.map((m, k) => (piso[k]! <= teto[k]! ? preso(m, piso[k]!, teto[k]!) : preso((piso[k]! + teto[k]!) / 2, baixo[k]!, alto[k]!))), baixo, alto);
  const canto = encostado(r, largura).map((x, k) => Math.min(x, Math.max(baixo[k]!, alto[k]!)));
  return new Trilha(passa, macia(canto, canto.map((x) => x - 0.3), canto.map((x) => x + 1)), sobra);
}

/** Quem está parado em cada rua, e por onde se passa. As ruas são medidas quando alguém precisa delas, umas poucas por passo. */
export class Folgas {
  private readonly ruas = new Map<string, Rua>();
  private readonly pedidas = new Set<string>();
  private feitas = 0;
  private tempo = 0;

  constructor(private rede: RedeViaria, private readonly parados: (x: number, z: number, raio: number) => readonly Forma2[]) {}

  trocarRede(rede: RedeViaria): void {
    this.rede = rede;
    for (const r of new Set(this.ruas.values())) {
      const novas = [...r.medidas.values()].map(({ via: { id, linha: velha } }) => {
        const nova = rede.vias.get(id);
        const [a, b] = [nova?.linha.pontos[0], velha.pontos[0]!];
        return nova && Math.abs(nova.linha.total - velha.total) < 1e-3 && Math.hypot(a![0] - b[0], a![1] - b[1]) < 1e-3 ? nova : null;
      });
      // a mesma rua em outra rede: o que se mediu continua valendo
      if (novas.every(Boolean)) for (const v of novas) r.medidas.get(v!.id)!.via = v!;
      else for (const id of r.medidas.keys()) this.ruas.delete(id);
    }
  }

  /** Um passo: mede as que faltam e torna a olhar as que alguém usa. */
  passo(tempo: number): void {
    this.tempo = tempo;
    this.feitas = 0;
    for (const id of this.pedidas) {
      if (this.feitas >= POR_PASSO) return;
      this.pedidas.delete(id);
      const via = this.rede.vias.get(id);
      if (via) this.olhar(via);
    }
  }

  /** A outra mão da mesma rua, na mão dupla. */
  outra(via: Via): Via | null {
    const id = via.aoLado && !via.aoLado.mesmoSentido ? via.aoLado.esquerda : null;
    return (id && this.rede.vias.get(id)) || null;
  }

  /** Dentro do cruzamento, e onde há mais de uma faixa para o mesmo lado, cada um vai na sua. */
  private simples({ passa, aoLado }: Via): boolean {
    return !passa && !(aoLado?.mesmoSentido && [aoLado.esquerda, aoLado.direita].some((o) => o && this.rede.vias.has(o)));
  }

  private olhar(via: Via): Rua {
    const { linha } = via;
    const m = linha.em(linha.total / 2);
    const formas = this.parados(m.x, m.z, linha.total / 2 + 8);
    const marca = formas.reduce((h, f) => h + Math.round(f.x * 40) * 7 + Math.round(f.z * 40) * 13 + 1, 0);
    const antes = this.ruas.get(via.id);
    if (antes && antes.marca === marca) {
      antes.olhada = this.tempo;
      return antes;
    }
    this.feitas++;
    const outra = this.outra(via);
    const [minha, dela] = [medir(via, outra, formas), outra && medir(outra, via, formas)];
    const r: Rua = { medidas: new Map([[via.id, minha]]), apertos: dela ? apertar(minha, dela) : NENHUM, trilhas: new Map(), olhada: this.tempo, marca };
    if (dela) r.medidas.set(dela.via.id, dela);
    for (const id of r.medidas.keys()) this.ruas.set(id, r);
    return r;
  }

  private rua(via: Via): Rua | null {
    if (!this.simples(via)) return null;
    const r = this.ruas.get(via.id);
    if (!r) {
      if (this.feitas < POR_PASSO) return this.olhar(via);
      this.pedidas.add(via.id);
      return null;
    }
    if (this.tempo - r.olhada > DE_NOVO) this.pedidas.add(via.id);
    return r;
  }

  apertos(via: Via): readonly Aperto[] {
    return this.rua(via)?.apertos ?? NENHUM;
  }

  /** O caminho por esta faixa; nulo onde se vai pela linha dela. */
  trilha(via: Via, largura: number): Trilha | null {
    const r = this.rua(via);
    if (!r) return null;
    const medida = Math.ceil(largura * 20 - 1e-6);
    let por = r.trilhas.get(via.id);
    if (!por) r.trilhas.set(via.id, (por = new Map()));
    let t = por.get(medida);
    if (!t) por.set(medida, (t = trilhar(r.medidas.get(via.id)!, r.apertos, medida / 20)));
    return t;
  }
}
