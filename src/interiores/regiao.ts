import type { Janela, Ponto, Unidade } from './casco';

/*
 * Que retângulos cabem dentro do contorno, por torto que ele seja. Aqui `u` corre com a parede da porta, da esquerda para a
 * direita de quem olha da rua, e `v` entra no prédio.
 */

/** u0, v0, u1, v1. */
export type R = readonly [u0: number, v0: number, u1: number, v1: number];

export const largura = (r: R): number => r[2] - r[0];
export const fundura = (r: R): number => r[3] - r[1];
export const areaDe = (r: R): number => largura(r) * fundura(r);

const dentro = (c: readonly Ponto[], u: number, v: number): boolean => {
  let sim = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [[a, b], [p, q]] = [c[i]!, c[j]!];
    if (b > v !== q > v && u < ((p - a) * (v - b)) / (q - b) + a) sim = !sim;
  }
  return sim;
};

/** O contorno em casas de um tabuleiro: as linhas passam por todas as quinas dele. */
export class Tabuleiro {
  readonly us: number[];
  readonly vs: number[];
  private readonly livre: boolean[][];

  constructor(contorno: readonly Ponto[], faixa: readonly [number, number] | null, ate = Infinity) {
    const c = contorno.map(([x, z]): Ponto => [x, -z]);
    const [su, sv] = [c.map((p) => p[0]), c.map((p) => p[1])];
    const torto = c.some(([a, b], i) => { const [p, q] = c[(i + 1) % c.length]!; return Math.min(Math.abs(p - a), Math.abs(q - b)) > 0.12; });
    const linhas = (v: number[], mais: number[], de: number, para: number): number[] => {
      const passo = Math.max(0.5, (para - de) / 34);
      const todas = [...v, ...mais, ...(torto ? Array.from({ length: Math.ceil((para - de) / passo) }, (_, k) => de + k * passo) : [])].filter((x) => x > de - 1e-6 && x < para + 1e-6).sort((a, b) => a - b);
      return todas.filter((x, i) => i === 0 || x - todas[i - 1]! > 0.02);
    };
    const [u0, u1] = faixa ?? [-Infinity, Infinity];
    this.us = linhas(su, faixa ? [...faixa] : [], Math.max(u0, Math.min(...su)), Math.min(u1, Math.max(...su)));
    this.vs = linhas(sv, [0], Math.min(...sv), Math.min(ate, Math.max(...sv)));
    if (Number.isFinite(ate) && Math.max(...sv) > ate) this.vs.push(ate);
    this.livre = this.us.slice(1).map((_, i) => this.vs.slice(1).map((__, j) => {
      const [a0, a1, b0, b1] = [this.us[i]! + 0.02, this.us[i + 1]! - 0.02, this.vs[j]! + 0.02, this.vs[j + 1]! - 0.02];
      return a1 > a0 && b1 > b0 && [[a0, b0], [a1, b0], [a0, b1], [a1, b1], [(a0 + a1) / 2, (b0 + b1) / 2]].every(([a, b]) => dentro(c, a!, b!)) && !c.some(([a, b]) => a > a0 && a < a1 && b > b0 && b < b1);
    }));
  }

  /** O maior retângulo livre que agrade. */
  maior(serve: (r: R) => boolean, valor: (r: R) => number = areaDe): R | null {
    const { us, vs, livre } = this;
    let melhor: R | null = null;
    let nota = 0;
    for (let a = 0; a + 1 < us.length; a++) {
      const cheia = vs.slice(1).map(() => true);
      for (let b = a; b + 1 < us.length; b++) {
        for (let j = 0; j < cheia.length; j++) cheia[j] &&= livre[b]![j]!;
        for (let j = 0; j < cheia.length; j++) {
          for (let k = j; k < cheia.length && cheia[k]; k++) {
            const r: R = [us[a]!, vs[j]!, us[b + 1]!, vs[k + 1]!];
            const n = valor(r);
            if (n > nota && serve(r)) [melhor, nota] = [r, n];
          }
        }
      }
    }
    return melhor;
  }

  tomar(r: R): void {
    const { us, vs } = this;
    for (let i = 0; i + 1 < us.length; i++) for (let j = 0; j + 1 < vs.length; j++) if (us[i + 1]! > r[0] + 0.01 && us[i]! < r[2] - 0.01 && vs[j + 1]! > r[1] + 0.01 && vs[j]! < r[3] - 0.01) this.livre[i]![j] = false;
  }
}

export type Lado = 'u0' | 'v0' | 'u1' | 'v1';
export const LADOS: readonly Lado[] = ['u0', 'v0', 'u1', 'v1'];
export const noLado = (r: R, l: Lado): number => r[LADOS.indexOf(l)]!;

/** Um lado de parede de fora: onde o prédio acaba, onde passa a linha do meio da parede daqui e a grossura dela. */
export interface Borda {
  /** O eixo que não muda ao longo dela. */
  eixo: 'u' | 'v';
  fora: number;
  meio: number;
  g: number;
  de: number;
  ate: number;
}

/** Um pedaço retangular do andar: por fora e na linha do meio das paredes. */
export interface Pedaco {
  fora: R;
  r: R;
  bordas: Record<Lado, Borda>;
}

/** Janela já na parede dela: o eixo parado, onde, e de onde até onde. */
export interface JanelaNoLado extends Omit<Janela, 'a' | 'b'> {
  eixo: 'u' | 'v';
  em: number;
  de: number;
  ate: number;
}

export function janelasNoLado(janelas: readonly Janela[]): JanelaNoLado[] {
  return janelas.flatMap(({ a, b, y0, y1, recuo, vitrine }) => {
    const [du, dv] = [Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])];
    // numa parede enviesada a janela não cabe na reta de dentro
    if (Math.min(du, dv) > 0.35) return [];
    const emU = du > dv;
    const [p, q] = emU ? [a[0], b[0]] : [-a[1], -b[1]];
    return [{ eixo: emU ? 'v' as const : 'u' as const, em: emU ? -(a[1] + b[1]) / 2 : (a[0] + b[0]) / 2, de: Math.min(p, q), ate: Math.max(p, q), y0, y1, recuo, vitrine }];
  });
}

/** Quanto a janela pode estar fora da linha do lado e ainda ser dele. */
const RENTE = 0.32;
export const doLado = (w: Pick<JanelaNoLado, 'eixo' | 'em' | 'de' | 'ate'>, b: Pick<Borda, 'eixo' | 'fora' | 'de' | 'ate'>): boolean => w.eixo === b.eixo && Math.abs(w.em - b.fora) < RENTE && w.ate > b.de + 0.2 && w.de < b.ate - 0.2;

const FINA = 0.14;
export function pedacoDe(fora: R, janelas: readonly JanelaNoLado[], frente = 0): Pedaco {
  const borda = (l: Lado): Borda => {
    const eixo = l[0] as 'u' | 'v';
    const [de, ate] = eixo === 'u' ? [fora[1], fora[3]] : [fora[0], fora[2]];
    const onde = noLado(fora, l);
    const fundas = janelas.filter((w) => doLado(w, { eixo, fora: onde, de, ate })).map((w) => w.recuo + 0.05);
    const g = Math.min(0.6, Math.max(FINA, l === 'v0' ? frente : 0, ...fundas));
    return { eixo, fora: onde, meio: onde + (l.endsWith('0') ? 1 : -1) * (g / 2 + 0.015), g, de, ate };
  };
  const bordas = { u0: borda('u0'), v0: borda('v0'), u1: borda('u1'), v1: borda('v1') };
  return { fora, r: [bordas.u0.meio, bordas.v0.meio, bordas.u1.meio, bordas.v1.meio], bordas };
}

export interface Regiao {
  pedacos: Pedaco[];
  janelas: JanelaNoLado[];
}

/** Num prédio largo demais, só o pedaço em volta da porta: o resto fica sendo de outro. */
export function aparar(contorno: readonly Ponto[], faixa: readonly [number, number] | null, largo: number): readonly [number, number] | null {
  const us = contorno.map((p) => p[0]);
  const [a, b] = [Math.max(Math.min(...us), faixa?.[0] ?? -Infinity), Math.min(Math.max(...us), faixa?.[1] ?? Infinity)];
  if (b - a <= largo) return faixa;
  const u0 = Math.min(b - largo, Math.max(a, -largo / 2));
  return [u0, u0 + largo];
}

/** O térreo: o maior retângulo atrás da porta e, na moradia, os braços encostados nele. */
export function regiaoDoTerreo(k: Unidade, ate: number, bracos: number, largo: number): Regiao | null {
  const { contorno, janelas } = k.andares[0]!;
  const t = new Tabuleiro(contorno, aparar(contorno, k.faixa, largo), ate);
  const { meia, recuo } = k.porta;
  const folga = Math.min(meia, 0.42);
  // a porta fica encostada na quina às vezes: basta que o meio dela caia dentro
  const r = t.maior((q) => Math.abs(q[1]) < 0.05 && q[0] < -folga && q[2] > folga && largura(q) > 1.5 && fundura(q) > 1.5, (q) => areaDe(q) * Math.min(1, largura(q) / 2.4) * Math.min(1, fundura(q) / 2.4));
  if (!r) return null;
  const nas = janelasNoLado(janelas);
  const pedacos = [pedacoDe(r, nas, recuo + 0.06)];
  for (let n = 0; n < bracos; n++) {
    t.tomar(pedacos.at(-1)!.fora);
    const braco = t.maior((q) => Math.min(largura(q), fundura(q)) > 1.55 && areaDe(q) > 3.4 && encosto(q, r) !== null);
    if (!braco) break;
    pedacos.push(encostar(braco, pedacos[0]!, nas));
  }
  return { pedacos, janelas: nas };
}

/** Por que lado o braço encosta no pedaço principal, com espaço para uma porta. */
export function encosto(q: R, r: R): Lado | null {
  const [emU, emV] = [Math.min(q[2], r[2]) - Math.max(q[0], r[0]), Math.min(q[3], r[3]) - Math.max(q[1], r[1])];
  if (emV > 1.25) {
    if (Math.abs(q[2] - r[0]) < 0.05) return 'u1';
    if (Math.abs(q[0] - r[2]) < 0.05) return 'u0';
  }
  if (emU > 1.25) {
    if (Math.abs(q[3] - r[1]) < 0.05) return 'v1';
    if (Math.abs(q[1] - r[3]) < 0.05) return 'v0';
  }
  return null;
}

const OPOSTO: Record<Lado, Lado> = { u0: 'u1', u1: 'u0', v0: 'v1', v1: 'v0' };
function encostar(q: R, principal: Pedaco, janelas: readonly JanelaNoLado[]): Pedaco {
  const p = pedacoDe(q, janelas);
  const l = encosto(q, principal.fora)!;
  // a parede do meio é uma só, a do pedaço principal
  const dele = principal.bordas[OPOSTO[l]];
  const bordas = { ...p.bordas, [l]: { ...p.bordas[l], meio: dele.meio, g: dele.g } };
  return { fora: q, bordas, r: [bordas.u0.meio, bordas.v0.meio, bordas.u1.meio, bordas.v1.meio] };
}

/** Um andar de cima: o maior retângulo em que a escada cabe. */
export function regiaoDeCima(andar: Unidade['andares'][number], contem: R | null, ate: number, bracos: number, largo: number): Regiao | null {
  const t = new Tabuleiro(andar.contorno, aparar(andar.contorno, null, largo), ate);
  const r = t.maior((q) => largura(q) > 1.9 && fundura(q) > 1.9 && (!contem || (q[0] < contem[0] + 0.02 && q[1] < contem[1] + 0.02 && q[2] > contem[2] - 0.02 && q[3] > contem[3] - 0.02)));
  if (!r) return null;
  const nas = janelasNoLado(andar.janelas);
  const pedacos = [pedacoDe(r, nas)];
  for (let n = 0; n < bracos; n++) {
    t.tomar(pedacos.at(-1)!.fora);
    const braco = t.maior((q) => Math.min(largura(q), fundura(q)) > 1.55 && areaDe(q) > 3.4 && encosto(q, r) !== null);
    if (!braco) break;
    pedacos.push(encostar(braco, pedacos[0]!, nas));
  }
  return { pedacos, janelas: nas };
}
