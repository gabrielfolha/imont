import type { Forma2 } from '../pessoas/mente/plano';
import { type NaLinha, anguloEntre } from './linha';
import type { Veiculo } from './motorista';
import { type Via, ateOnde } from './rede';

export type Caixa = Forma2 & { tipo: 'caixa' };

/** Um pedaço da manobra: por onde passa o eixo de trás, sem trocar de marcha. */
interface Perna {
  poses: readonly NaLinha[];
  /** Metros andados até cada pose. */
  ate: readonly number[];
  re: boolean;
}

/** Passo entre duas poses do caminho, em metros. */
const PASSO = 0.25;
/** Giro mínimo do eixo de trás, em metros: um carro comum com o volante no batente. */
const FECHA = 4.1;
/** De ré, para a frente, e quanto acelera, em m/s e m/s². */
const [DE_RE, ADIANTE, ARRANCA] = [1.25, 2.1, 0.8];
/** Segundos parado para trocar de marcha e virar o volante. */
const TROCA = 0.7;

/** O carro visto de cima com o eixo de trás nesta pose. */
export function caixaNoEixo(v: Veiculo, p: NaLinha, folga = 0): Caixa {
  const meio = v.entreEixos + v.balanco - v.comprimento / 2;
  return { tipo: 'caixa', x: p.x + Math.sin(p.rumo) * meio, z: p.z + Math.cos(p.rumo) * meio, rumo: p.rumo, hx: v.largura / 2 + folga, hz: v.comprimento / 2 + folga };
}

const recuar = (p: NaLinha, metros: number): NaLinha => ({ x: p.x - Math.sin(p.rumo) * metros, z: p.z - Math.cos(p.rumo) * metros, rumo: p.rumo });

/** Um S macio de uma pose à outra, sempre para a frente. Nulo se a curva é fechada demais para um carro. */
function esse(a: NaLinha, b: NaLinha): NaLinha[] | null {
  const reta = Math.hypot(b.x - a.x, b.z - a.z);
  const braco = reta * 0.46;
  const p1 = [a.x + Math.sin(a.rumo) * braco, a.z + Math.cos(a.rumo) * braco] as const;
  const p2 = [b.x - Math.sin(b.rumo) * braco, b.z - Math.cos(b.rumo) * braco] as const;
  const n = Math.max(6, Math.ceil(reta / PASSO));
  const poses = Array.from({ length: n + 1 }, (_, i): NaLinha => {
    const u = i / n;
    const [k0, k1, k2, k3] = [(1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u * u * (1 - u), u ** 3];
    const [d0, d1, d2] = [3 * (1 - u) ** 2, 6 * u * (1 - u), 3 * u * u];
    const dx = (p1[0] - a.x) * d0 + (p2[0] - p1[0]) * d1 + (b.x - p2[0]) * d2;
    const dz = (p1[1] - a.z) * d0 + (p2[1] - p1[1]) * d1 + (b.z - p2[1]) * d2;
    return { x: a.x * k0 + p1[0] * k1 + p2[0] * k2 + b.x * k3, z: a.z * k0 + p1[1] * k1 + p2[1] * k2 + b.z * k3, rumo: Math.atan2(dx, dz) };
  });
  for (let i = 1; i <= n; i++) {
    const [p, q] = [poses[i - 1]!, poses[i]!];
    if (Math.abs(anguloEntre(p.rumo, q.rumo)) > Math.hypot(q.x - p.x, q.z - p.z) / FECHA) return null;
  }
  return poses;
}

function perna(poses: readonly NaLinha[], re: boolean): Perna {
  let s = 0;
  return { poses, re, ate: poses.map((p, i) => (s += i ? Math.hypot(p.x - poses[i - 1]!.x, p.z - poses[i - 1]!.z) : 0)) };
}

/** Estacionar ou sair da vaga: um caminho já conferido, que o carro percorre devagar, com ré e tudo. */
export class Manobra {
  private i = 0;
  private s = 0;
  private pausa = 0.35;
  v: number;
  /** Pronto para sair, esperando a brecha. */
  presa = false;

  /** `entrando`: a faixa volta a ser dos outros assim que ele sai de cima dela. `naChegada` é a velocidade com que acaba; `inicio`, a que metro do caminho começa; `ritmo`, quantas vezes mais ligeiro que quem estaciona. */
  constructor(private readonly pernas: readonly Perna[], private readonly entreEixos: number, readonly entrando: boolean, private readonly naChegada = 0, v = 0, inicio = 0, private readonly ritmo = 1) {
    this.v = v;
    this.s = inicio;
    if (v > 0) this.pausa = 0;
  }

  get re(): boolean {
    return this.pernas[this.i]!.re;
  }

  get acabou(): boolean {
    return this.i === this.pernas.length - 1 && this.s >= this.pernas[this.i]!.ate.at(-1)! - 0.02;
  }

  /** O eixo de trás `metros` adiante no caminho, sem passar do fim desta perna. */
  em(metros = 0): NaLinha & { curva: number } {
    const { poses, ate, re } = this.pernas[this.i]!;
    const s = Math.min(ate.at(-1)!, this.s + metros);
    let k = 1;
    while (k < ate.length - 1 && ate[k]! < s) k++;
    const [a, b] = [poses[k - 1]!, poses[k]!];
    const l = ate[k]! - ate[k - 1]! || 1;
    const u = (s - ate[k - 1]!) / l;
    const giro = anguloEntre(a.rumo, b.rumo);
    return { x: a.x + (b.x - a.x) * u, z: a.z + (b.z - a.z) * u, rumo: a.rumo + giro * u, curva: (re ? -1 : 1) * (giro / l) };
  }

  /** Os dois eixos, com a roda da frente apontada para onde a curva pede. */
  eixos(metros = 0): [frente: NaLinha, tras: NaLinha] {
    const { x, z, rumo, curva } = this.em(metros);
    const L = this.entreEixos;
    return [{ x: x + Math.sin(rumo) * L, z: z + Math.cos(rumo) * L, rumo: rumo + Math.atan(curva * L) }, { x, z, rumo }];
  }

  /** `livre` são os metros até alguma coisa no caminho. */
  passo(dt: number, livre: number): number {
    if (this.presa) return 0;
    if (this.pausa > 0) {
      this.pausa -= dt;
      return 0;
    }
    const { ate, re } = this.pernas[this.i]!;
    const ultima = this.i === this.pernas.length - 1;
    const resta = ate.at(-1)! - this.s;
    const fim = ultima ? this.naChegada : 0;
    const arranca = ARRANCA * this.ritmo;
    const quer = Math.min((re ? DE_RE : ADIANTE) * this.ritmo, Math.sqrt(fim * fim + 2 * arranca * Math.max(0, resta)) + 0.06, livre < 0.45 ? 0 : Math.sqrt(2 * arranca * (livre - 0.4)));
    this.v = quer < this.v ? Math.max(quer, this.v - 3 * dt) : Math.min(quer, this.v + arranca * dt);
    const anda = Math.min(resta, this.v * dt);
    this.s += anda;
    if (resta - anda < 0.02 && !ultima) {
      this.i++;
      this.s = this.v = 0;
      this.pausa = TROCA / this.ritmo;
    }
    return re ? -anda : anda;
  }
}

/** O que a rua diz de uma pose do carro: encosta em outro carro parado, sobe na calçada? */
export type Bate = (c: Caixa) => boolean;

/** Um jeito de ligar a vaga à faixa. */
export interface Plano {
  /** De frente: entra na vaga andando para a frente. Senão, passa dela e volta de ré. */
  frontal: boolean;
  /** Metro da faixa em que fica o para-choque da frente quando a manobra começa (ou acaba, para quem sai). */
  s: number;
  /** Pedaço da faixa que a manobra ocupa. */
  de: number;
  ate: number;
  /** Quanto recua dentro da vaga. */
  recuo: number;
  /** A frente passa por cima da faixa do lado. */
  abre: boolean;
  /** De que lado da faixa fica a vaga: 1 esquerda, -1 direita. */
  lado: 1 | -1;
}

const BALIZA = [5.8, 6.6, 7.6, 8.8] as const;
const DE_FRENTE = [7.2, 8.4, 9.8] as const;
const RECUOS = [0, 0.7, 1.3] as const;

const livreEm = (v: Veiculo, poses: readonly NaLinha[], bate: Bate): boolean => poses.every((p, i) => (i % 2 === 1 && i < poses.length - 1) || !bate(caixaNoEixo(v, p, 0.06)));

/** Confere os cantos do carro contra a beira da faixa do lado de lá. */
function passaDoMeio(v: Veiculo, via: Via, poses: readonly NaLinha[], paraDentro: 1 | -1): boolean {
  return poses.some((p, i) => {
    if (i % 3) return false;
    const c = caixaNoEixo(v, p);
    const [s, k] = [Math.sin(c.rumo), Math.cos(c.rumo)];
    return [1, -1].some((f) => [1, -1].some((l) => via.linha.achar(c.x + s * c.hz * f + k * c.hx * l, c.z + k * c.hz * f - s * c.hx * l).lado * paraDentro > via.largura / 2 + 0.1));
  });
}

/**
 * Como se entra nesta vaga, ou se sai dela, por esta faixa. `tras` é o eixo de trás do carro parado na vaga.
 * `saindo` só quer o caminho de saída, que é o da baliza ao contrário.
 */
export function planejar(v: Veiculo, tras: NaLinha, via: Via, bate: Bate, saindo = false): Plano | null {
  const cauda = v.comprimento - v.balanco - v.entreEixos;
  const frente = v.entreEixos + v.balanco;
  const aqui = via.linha.achar(tras.x, tras.z);
  const lado: 1 | -1 = aqui.lado > 0 ? 1 : -1;
  const paraDentro: 1 | -1 = aqui.lado > 0 ? -1 : 1;
  const serve = (s: number, de: number, ate: number): boolean =>
    de > 0.5 && ate < ateOnde(via) - 0.5 && s > frente && !via.faixas.some((f) => de < f.fim + 0.5 && ate > f.s - 0.3);
  if (!saindo) {
    for (const x of DE_FRENTE) {
      const [s, de, ate] = [aqui.s - x + frente, aqui.s - x - cauda, aqui.s + frente + 0.5];
      if (!serve(s, de, ate)) continue;
      const poses = esse(via.linha.em(aqui.s - x), tras);
      if (poses && livreEm(v, poses, bate)) return { frontal: true, s, de, ate, recuo: 0, abre: passaDoMeio(v, via, poses, paraDentro), lado };
    }
  }
  for (const recuo of RECUOS) {
    const p0 = recuar(tras, recuo);
    if (recuo && bate(caixaNoEixo(v, p0, 0.12))) break;
    for (const x of BALIZA) {
      const fim = aqui.s - recuo + x;
      const [s, de, ate] = [fim + frente, aqui.s - recuo - cauda - 0.6, fim + frente + 0.4];
      if (!serve(s, de, ate)) continue;
      const poses = esse(p0, via.linha.em(fim));
      if (poses && livreEm(v, poses, bate)) return { frontal: false, s, de, ate, recuo, abre: passaDoMeio(v, via, poses, paraDentro), lado };
    }
  }
  return null;
}

/** A manobra de entrar, de onde o carro está agora. Nulo se daqui não dá mais. */
export function entrar(v: Veiculo, plano: Plano, agora: NaLinha, tras: NaLinha, bate: Bate, veloz = 0): Manobra | null {
  if (plano.frontal) {
    const poses = esse(agora, tras);
    return poses && livreEm(v, poses, bate) ? new Manobra([perna(poses, false)], v.entreEixos, true, 0, veloz) : null;
  }
  const p0 = recuar(tras, plano.recuo);
  const poses = esse(p0, agora);
  if (!poses || !livreEm(v, poses, bate)) return null;
  const pernas = [perna(poses.reverse(), true)];
  if (plano.recuo) pernas.push(perna([p0, recuar(tras, plano.recuo / 2), tras], false));
  return new Manobra(pernas, v.entreEixos, true);
}

/** A manobra de sair, até a faixa. */
export function sair(v: Veiculo, plano: Plano, tras: NaLinha, via: Via): Manobra | null {
  const p0 = recuar(tras, plano.recuo);
  const poses = esse(p0, via.linha.em(plano.s - v.entreEixos - v.balanco));
  if (!poses) return null;
  const pernas = [perna(poses, false)];
  if (plano.recuo) pernas.unshift(perna([tras, recuar(tras, plano.recuo / 2), p0], true));
  return new Manobra(pernas, v.entreEixos, false, 2.6);
}

/** Uma ré só, por estas poses do eixo de trás. */
export const manobraDeRe = (v: Veiculo, poses: readonly NaLinha[]): Manobra => new Manobra([perna(poses, true)], v.entreEixos, false);

/** Uma volta no meio da rua. O caminho é um só: foi conferido com o maior dos carros, e os outros cabem dentro dele. */
export interface Retorno {
  /** Metro da faixa em que o eixo de trás entra no caminho, ainda reto por `RETO` metros. */
  s: number;
  pernas: readonly Perna[];
  /** O que ela toma da faixa em que se vem e daquela em que se vai, em metros de cada uma. */
  toma: readonly [vem: readonly [number, number], vai: readonly [number, number]];
}

/** As medidas que contêm todos os carros da rua. */
const MAIOR: Veiculo = { comprimento: 5.44, largura: 1.95, balanco: 1, entreEixos: 3.13, arranca: 1, freia: 1 };
/** Giro do eixo de trás de um carro comprido com o volante no batente. */
const GIRO = 4.5;
/** O começo reto do caminho: o carro o pega onde estiver. */
export const RETO = 2;
/** Quanto da lataria pode passar por cima da guia. */
const POR_CIMA = 0.15;
/** Vezes, no máximo, que se troca de marcha, e metros que valem uma ida ou uma ré. */
const [IDAS_E_VINDAS, VALE] = [7, 0.7];
/** Só se procura lugar para a volta nestes últimos metros da rua. */
const NO_FIM = 45;

/** O volante todo virado: de frente a frente vai para a esquerda, de ré a traseira vai para a direita. Até não caber mais. */
function arco(p: NaLinha, re: boolean, cabe: (p: NaLinha) => boolean): NaLinha[] {
  const poses = [p];
  const passo = re ? -PASSO : PASSO;
  const giro = PASSO / GIRO;
  for (let q = p; poses.length < 40; poses.push(q)) {
    const meio = q.rumo + giro / 2;
    q = { x: q.x + Math.sin(meio) * passo, z: q.z + Math.cos(meio) * passo, rumo: q.rumo + giro };
    if (!cabe(q)) break;
  }
  return poses;
}

/** Como se dá a volta no fim da faixa `vem` para sair pela faixa `vai`, a outra mão da mesma rua. Nulo se não há espaço. */
export function retornar(vem: Via, vai: Via, bate: Bate): Retorno | null {
  const { linha } = vem;
  const fim = linha.em(linha.total);
  const outra = vai.linha.em(0);
  // de guia a guia, medido da faixa em que se vem
  const [direita, esquerda] = [-vem.guia - POR_CIMA, linha.achar(outra.x, outra.z).lado + vai.guia + POR_CIMA];
  const cabe = (p: NaLinha): boolean => {
    const c = caixaNoEixo(MAIOR, p);
    const [s, k] = [Math.sin(c.rumo), Math.cos(c.rumo)];
    for (const f of [1, -1]) {
      for (const l of [1, -1]) {
        const [x, z] = [c.x + s * c.hz * f + k * c.hx * l, c.z + k * c.hz * f - s * c.hx * l];
        if ((x - fim.x) * Math.sin(fim.rumo) + (z - fim.z) * Math.cos(fim.rumo) > 0) return false;
        const { lado } = linha.achar(x, z, Math.max(0, linha.total - NO_FIM - 20));
        if (lado < direita || lado > esquerda) return false;
      }
    }
    return !bate(c);
  };
  /** Daqui já dá para ir de uma vez até a outra faixa? */
  const sair = (p: NaLinha): NaLinha[] | null => {
    const { s } = vai.linha.achar(p.x, p.z);
    if (Math.abs(anguloEntre(p.rumo, vai.linha.em(s).rumo)) > 1.3) return null;
    for (const x of [4.5, 6, 7.5, 9.5]) {
      const poses = s + x < vai.linha.total - 1 ? esse(p, vai.linha.em(s + x)) : null;
      if (poses?.every(cabe)) return poses;
    }
    return null;
  };
  const tentar = (s: number): Perna[] | null => {
    const pernas: Perna[] = [];
    let p = linha.em(s);
    let antes = Array.from({ length: RETO / PASSO }, (_, i) => linha.em(s - RETO + i * PASSO));
    if (!cabe(p) || !antes.every(cabe)) return null;
    for (let n = 0; n < IDAS_E_VINDAS; n++) {
      const re = n % 2 === 1;
      const poses = arco(p, re, cabe);
      if (!re) {
        for (let k = 0; k < poses.length; k += 2) {
          const resto = sair(poses[k]!);
          if (resto) return [...pernas, perna([...antes, ...poses.slice(0, k), ...resto], false)];
        }
      }
      if ((poses.length - 1) * PASSO < VALE) return null;
      pernas.push(perna([...antes, ...poses], re));
      antes = [];
      p = poses.at(-1)!;
    }
    return null;
  };
  for (let s = linha.total - MAIOR.balanco - MAIOR.entreEixos - 0.4; s > Math.max(RETO + 3, linha.total - NO_FIM); s -= 1) {
    const pernas = tentar(s);
    if (!pernas) continue;
    // de que metro a que metro da rua ela vai, com a lataria
    let [de, ate] = [Infinity, 0];
    for (const p of pernas.flatMap((q) => q.poses)) {
      const c = caixaNoEixo(MAIOR, p);
      const { s: m } = linha.achar(c.x, c.z);
      const giro = p.rumo - linha.em(m).rumo;
      const meio = Math.abs(Math.cos(giro)) * c.hz + Math.abs(Math.sin(giro)) * c.hx;
      [de, ate] = [Math.min(de, m - meio), Math.max(ate, m + meio)];
    }
    const [a, b] = [linha.em(ate), linha.em(de)].map((p) => vai.linha.achar(p.x, p.z).s) as [number, number];
    return { s: s - RETO, pernas, toma: [[de, ate], [a, b]] };
  }
  return null;
}
