import type { FichaCarro, ModeloCarro } from '../carros';
import type { V3 } from '../fisica/matematica';
import type { Encaixe, PeLivre } from './anim/animador';
import { degrau, mistura } from './corpo/tecelao';
import { type Esqueleto, type Medidas, O } from './esqueleto';
import type { LadoCarro, Porta } from './portas';

/** O que a animação precisa saber do carro, medido uma vez, no espaço dele. Descrito para o lado esquerdo (+X); o direito é espelhado. */
export interface MedidasDaCabine {
  /** Lata na altura da porta, dobradiça e beira de trás. */
  lata: number;
  dobradica: { x: number; z: number };
  tras: number;
  macaneta: number;
  /** Junta do quadril de quem está sentado, e altura do assoalho. */
  banco: V3;
  piso: number;
  /** Até onde a cabeça sobe sem furar o forro. */
  teto: number;
}

/** Quanto a porta abre com espaço de sobra. */
export const ABERTURA = 1.12;
/** Com menos que isto ninguém passa. */
export const ABERTURA_MINIMA = 0.5;

/** Mede a cabine de qualquer carro da garagem. Sem porta que abra, valem as medidas da ficha. */
export function medirCabine(m: ModeloCarro, f: FichaCarro, porta: Porta | null): MedidasDaCabine {
  const o = m.olhoMotorista;
  return {
    lata: porta ? Math.abs(porta.ponta.x) : f.largura / 2 - 0.02,
    dobradica: porta ? { x: Math.abs(porta.eixo.x), z: porta.eixo.z } : { x: f.largura / 2 - 0.05, z: o.z + 0.85 },
    tras: porta ? porta.ponta.z : o.z - 0.25,
    macaneta: porta?.macaneta ?? f.altura * 0.56,
    banco: [Math.abs(o.x), o.y - 0.61, o.z - 0.02],
    piso: Math.min(o.y - 0.85, f.vaoLivre + 0.1),
    teto: f.altura - 0.085,
  };
}

/** Valores que mudam com o tempo: cada chave é [instante, ...valores], e entre duas ele sai devagar, corre e chega devagar. */
export function canal(chaves: readonly (readonly number[])[], t: number): number[] {
  let i = 0;
  while (i + 1 < chaves.length && chaves[i + 1]![0]! <= t) i++;
  const a = chaves[i]!;
  const b = chaves[i + 1];
  if (!b) return a.slice(1);
  const u = degrau(a[0]!, b[0]!, t);
  return a.slice(1).map((v, k) => v + (b[k + 1]! - v) * u);
}

/** Segundos de cada parte. Entrar vai do fim ao banco; sair é o mesmo caminho de trás para a frente. */
export const TEMPO = { entrar: 2.75, sair: 2.55, trocarDeBanco: 0.95 } as const;
const T = 2.9;

/** Onde a pessoa fica de pé para abrir a porta, no espaço do carro. `folga` é o espaço livre do lado de fora. */
export function lugarDaPorta(c: MedidasDaCabine, lado: LadoCarro, folga: number): { x: number; z: number; rumo: number } {
  const s = lado === 'E' ? 1 : -1;
  const x = c.lata + Math.min(0.44, Math.max(0.25, folga - 0.27));
  return { x: s * x, z: c.tras - 0.06, rumo: s * -1.05 };
}

/** O ponto da maçaneta por fora e do puxador por dentro, com a porta aberta neste tanto. */
function naPorta(c: MedidasDaCabine, abertura: number, x: number, y: number, z: number): V3 {
  const [dx, dz] = [x - c.dobradica.x, z - c.dobradica.z];
  const [s, k] = [Math.sin(-abertura), Math.cos(-abertura)];
  return [c.dobradica.x + dx * k + dz * s, y, c.dobradica.z - dx * s + dz * k];
}

export interface Instante {
  corpo: Encaixe;
  /** Ângulo da porta, em radianos. */
  porta: number;
}

interface Cena {
  c: MedidasDaCabine;
  m: Medidas;
  /** Quadril de pé, acima do chão. */
  alto: number;
  /** Do quadril ao alto da cabeça. */
  tronco: number;
  /** Altura do chão do lado de fora (a calçada é mais alta que a rua). */
  fora: number;
  folga: number;
  /** Até onde a porta abre. */
  abre: number;
}

/** Quadril de quem está sentado: gente alta afunda no banco para a cabeça caber. */
const assento = ({ c, tronco }: Cena): V3 => [c.banco[0], Math.max(c.banco[1] - 0.14, Math.min(c.banco[1], c.teto - tronco * 0.95)), c.banco[2]];

/** Do quadril ao tornozelo, para a frente: perna quase esticada, com o joelho embaixo do volante. */
const adiante = (cena: Cena): number => {
  const { c, m } = cena;
  const desce = assento(cena)[1] - c.piso - m.tornozelo;
  return Math.min(0.74, Math.max(0.52, Math.sqrt(Math.max(0, ((m.coxa + m.canela) * 0.925) ** 2 - desce * desce - 0.015))));
};

/** Medidas de quem embarca, tiradas do esqueleto. */
export const quemEmbarca = ({ medidas: m, lugar }: Esqueleto): Pick<Cena, 'm' | 'alto' | 'tronco'> => ({ m, alto: lugar[0]![1] - 0.012, tronco: lugar[O.cabeca]![1] - lugar[0]![1] + 0.215 * m.cabeca });

/** A pessoa num instante de entrar pelo lado esquerdo: `t` de 0 (de pé, porta fechada) a 1 (sentada, porta fechada). */
function entrando(cena: Cena, u: number): Instante {
  const { c, m, alto, fora, folga, abre } = cena;
  const t = u * T;
  const a = lugarDaPorta(c, 'E', folga);
  const [bx, bz] = [c.lata + Math.min(0.2, Math.max(0.1, folga - 0.36)), Math.max(c.tras + 0.3, c.banco[2] + 0.12)];
  const [sx, sy, sz] = assento(cena);
  const porta = canal([[0.32, 0], [0.92, abre], [2.18, abre], [2.72, 0]], t)[0]!;
  const y = fora + alto;
  const [qx, qy, qz] = canal([[0, a.x, y, a.z], [0.6, a.x, y, a.z], [1.12, bx, y - 0.02, bz], [1.6, mistura(bx, sx, 0.52), sy + 0.045, mistura(bz, sz, 0.75)], [2.0, sx, sy, sz], [T, sx, sy, sz]], t);
  const [rumo] = canal([[0.45, a.rumo], [1.12, -0.3], [1.7, 0.12], [2.05, 0]], t);
  const [inclina, tomba, curva] = canal([[0.7, 0, 0, 0.02], [1.12, 0.05, 0, 0.12], [1.55, 0.02, 0.3, 0.78], [1.78, -0.16, 0.22, 0.86], [2.0, -0.3, 0.05, 0.45], [2.25, -0.38, 0, 0.12], [T, -0.38, 0, 0.12]], t);
  const [sentado] = canal([[1.12, 0], [1.7, 1]], t);
  // pés: de pé no lugar da porta, um passo até a abertura, e um de cada vez para dentro
  const chao = fora + m.tornozelo;
  const base = m.bacia;
  const [ca, sa] = [Math.cos(a.rumo), Math.sin(a.rumo)];
  const dentro = c.piso + m.tornozelo + 0.015;
  const soleira = Math.max(c.piso, fora) + m.tornozelo + 0.1;
  const longe = sz + adiante(cena);
  const [dx, dy, dz, dr, di] = canal([
    [0.62, a.x - ca * base, chao, a.z + sa * base, a.rumo - 0.1, 0], [0.78, mistura(a.x, bx, 0.5), chao + 0.06, mistura(a.z, bz, 0.5), -0.6, 0.2], [0.95, bx - base, chao, bz + 0.02, -0.25, 0],
    [1.1, bx - base, chao, bz + 0.02, -0.25, 0], [1.23, c.lata + 0.03, soleira, bz + 0.16, -0.2, 0.15], [1.38, c.lata - 0.1, soleira + 0.03, bz + 0.36, -0.1, 0.1], [1.56, mistura(sx, c.lata, 0.5), dentro + 0.02, longe + 0.03, 0, -0.15], [1.76, mistura(sx, c.lata, 0.22), dentro + 0.01, longe + 0.075, 0, -0.2], [1.98, sx - 0.12, dentro, longe, 0.02, -0.3],
  ], t);
  const [ex, ey, ez, er, ei] = canal([
    [0.8, a.x + ca * base, chao, a.z - sa * base, a.rumo + 0.1, 0], [0.98, mistura(a.x, bx, 0.5) + 0.06, chao + 0.06, mistura(a.z, bz, 0.5), -0.5, 0.2], [1.14, bx + base * 0.8, chao, bz + 0.02, -0.05, 0],
    [1.72, bx + base * 0.8, chao, bz + 0.02, -0.05, 0.12], [1.98, c.lata - 0.05, soleira + 0.05, bz + 0.3, 0.05, 0.1], [2.26, sx + 0.14, dentro, longe - 0.02, 0.06, -0.26],
  ], t);
  // mão esquerda: maçaneta por fora, a própria coxa enquanto senta, depois o puxador por dentro; a direita se apoia no banco
  const fora1 = degrau(0.12, 0.34, t) * degrau(0.95, 0.74, t);
  const dentro1 = degrau(1, 1.26, t) * degrau(2.88, 2.7, t);
  const macaneta = naPorta(c, porta, c.lata + 0.05, c.macaneta, c.tras + 0.13);
  const puxador = naPorta(c, porta, c.lata - 0.15, c.macaneta - 0.06, mistura(c.tras, c.dobradica.z, 0.42));
  const pe = (p: V3, r: number, inc: number): PeLivre => ({ p, rumo: r, inclina: inc });
  return {
    porta,
    corpo: {
      quadril: [qx!, qy!, qz!], rumo: rumo!, inclina: inclina!, tomba: tomba!, curva: curva!, sentado: sentado!,
      pes: { D: pe([dx!, dy!, dz!], dr!, di!), E: pe([ex!, ey!, ez!], er!, ei!) },
      maos: { E: t < 0.98 ? { p: macaneta, forca: fora1 } : { p: puxador, forca: dentro1, naCoxa: degrau(2.2, 1.94, t) }, D: { p: [sx + 0.12, sy + 0.02, sz + 0.1], forca: degrau(1.3, 1.55, t) * degrau(2.05, 1.85, t) * 0.8 } },
    },
  };
}

const espelharV = ([x, y, z]: V3): V3 => [-x, y, z];

/** O mesmo movimento feito pela porta do outro lado: troca a esquerda pela direita. */
function espelhar({ corpo: e, porta }: Instante): Instante {
  const pe = (p: PeLivre): PeLivre => ({ p: espelharV(p.p), rumo: -p.rumo, inclina: p.inclina });
  const mao = (h: Encaixe['maos']['E']) => ({ ...h, p: espelharV(h.p) });
  return { porta, corpo: { ...e, quadril: espelharV(e.quadril), rumo: -e.rumo, tomba: -e.tomba, pes: { E: pe(e.pes.D), D: pe(e.pes.E) }, maos: { E: mao(e.maos.D), D: mao(e.maos.E) } } };
}

/** Sentado, passando de um banco para o outro. `u` de 0 (esquerdo) a 1 (direito). */
function trocandoDeBanco(cena: Cena, u: number): Encaixe {
  const { c, m } = cena;
  const [sx, sy, sz] = assento(cena);
  const x = mistura(sx, -sx, degrau(0.15, 0.85, u));
  const meio = Math.sin(Math.PI * degrau(0.05, 0.95, u));
  const dentro = c.piso + m.tornozelo + 0.015;
  const pe = (s: number, de: number, ate: number): PeLivre => {
    const v = degrau(de, ate, u);
    return { p: [mistura(sx, -sx, v) + s * 0.13, dentro + Math.sin(Math.PI * v) * 0.16, sz + adiante(cena) - 0.02], rumo: 0, inclina: -0.28 };
  };
  return {
    quadril: [x, sy + meio * 0.13, sz], rumo: 0, inclina: -0.38 + meio * 0.26, tomba: 0, curva: 0.12 + meio * 0.8, sentado: 1,
    pes: { D: pe(-1, 0, 0.55), E: pe(1, 0.4, 1) },
    maos: { E: { p: [sx * 0.6, sy + 0.05, sz], forca: 0 }, D: { p: [-sx * 0.5, sy + 0.05, sz], forca: meio * 0.8 } },
  };
}

/** Sentado no banco da esquerda ou no da direita. */
export const sentar = (cena: Cena, banco: LadoCarro = 'E'): Encaixe => {
  const i = entrando(cena, 1);
  return (banco === 'E' ? i : espelhar(i)).corpo;
};

/** Entrar ou sair de um carro, do começo ao fim. Só faz conta: quem desenha e quem abre a porta é de fora. */
export class Embarque {
  private t = 0;
  readonly total: number;

  /** `lado` é a porta usada; o motorista senta sempre no esquerdo, então pela direita ele troca de banco por dentro. */
  constructor(readonly sentido: 'entrar' | 'sair', readonly lado: LadoCarro, private readonly cena: Cena, private readonly banco: LadoCarro = 'E', private readonly pressa = 1) {
    this.total = (TEMPO[sentido] + (lado === banco ? 0 : TEMPO.trocarDeBanco)) / pressa;
  }

  avancar(dt: number): void {
    this.t = Math.min(this.total, this.t + dt);
  }

  get acabou(): boolean {
    return this.t >= this.total;
  }

  get agora(): Instante {
    const t = this.t * this.pressa;
    const porta = TEMPO[this.sentido];
    const troca = this.lado !== this.banco;
    // sair é entrar ao contrário, com a troca de banco antes; ao entrar ela vem depois
    const naPorta = this.sentido === 'entrar' ? t < porta : !troca || t > TEMPO.trocarDeBanco;
    if (!naPorta) {
      const v = this.sentido === 'entrar' ? (t - porta) / TEMPO.trocarDeBanco : 1 - t / TEMPO.trocarDeBanco;
      // de quem usa a porta para o banco em que se senta
      const u = this.lado === 'E' ? v : 1 - v;
      return { corpo: trocandoDeBanco(this.cena, u), porta: 0 };
    }
    const v = this.sentido === 'entrar' ? t / porta : 1 - (t - (troca ? TEMPO.trocarDeBanco : 0)) / porta;
    const i = entrando(this.cena, v);
    return this.lado === 'E' ? i : espelhar(i);
  }
}

export type { Cena as CenaDoCarro };
