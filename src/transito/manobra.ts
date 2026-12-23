import type { Forma2 } from '../pessoas/mente/plano';
import { type NaLinha, anguloEntre } from './linha';
import type { Veiculo } from './motorista';
import type { Via } from './rede';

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

  /** `entrando`: a faixa volta a ser dos outros assim que ele sai de cima dela. `naChegada` é a velocidade com que acaba. */
  constructor(private readonly pernas: readonly Perna[], private readonly entreEixos: number, readonly entrando: boolean, private readonly naChegada = 0, v = 0) {
    this.v = v;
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
    const quer = Math.min(re ? DE_RE : ADIANTE, Math.sqrt(fim * fim + 2 * ARRANCA * Math.max(0, resta)) + 0.06, livre < 0.45 ? 0 : Math.sqrt(2 * ARRANCA * (livre - 0.4)));
    this.v = quer < this.v ? Math.max(quer, this.v - 3 * dt) : Math.min(quer, this.v + ARRANCA * dt);
    const anda = Math.min(resta, this.v * dt);
    this.s += anda;
    if (resta - anda < 0.02 && !ultima) {
      this.i++;
      this.s = this.v = 0;
      this.pausa = TROCA;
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
    de > 0.5 && ate < via.linha.total - 0.5 && s > frente && !via.faixas.some((f) => de < f.fim + 0.5 && ate > f.s - 0.3);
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
