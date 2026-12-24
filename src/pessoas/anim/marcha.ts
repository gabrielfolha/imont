import type { Quat } from '../../fisica/matematica';
import { mistura } from '../corpo/tecelao';
import { PASSOS_GRAVADOS } from './gravado';

/**
 * O andar de gente gravada, por ritmo: devagar, normal, depressa e trote. Daqui saem o caminho do pé no ar, como ele rola no chão, e o
 * balanço da bacia, do tronco e dos braços. O resto da animação vem do lugar em que cada pé está plantado.
 */

const VOLTA = Math.PI * 2;
/** Quantas casas tem a tabela de cada curva do corpo num ciclo. */
const CASAS = 64;
/** Onde cada canal do corpo começa. */
export const C = { lugar: 0, quadril: 3, cintura: 6, peito: 9, cabeca: 12, braco: 15, cotovelo: 18, torce: 19, mao: 20 } as const;
const CANAIS = PASSOS_GRAVADOS[0]!.corpo.length;
const ESCALA = { rola: 0.002, noAr: 0.002, avanco: 0.001, altura: 0.0005 } as const;
type DoPe = keyof typeof ESCALA;

/** Cada ritmo aberto em tabelas, para custar uma conta por consulta. */
const RITMOS = PASSOS_GRAVADOS.map((g) => ({
  v: g.v, media: Float32Array.from(g.corpo, (c) => c[0]! * 0.0005),
  // o balanço em volta da média, canal ao lado de canal
  corpo: Float32Array.from({ length: (CASAS + 1) * CANAIS }, (_, n) => {
    const f = Math.floor(n / CANAIS) / CASAS;
    const c = g.corpo[n % CANAIS]!;
    let x = 0;
    for (let h = 1; h * 2 < c.length; h++) x += c[h * 2 - 1]! * Math.cos(VOLTA * h * f) + c[h * 2]! * Math.sin(VOLTA * h * f);
    return x * 0.0005;
  }),
  ...(Object.fromEntries(Object.entries(ESCALA).map(([n, e]) => [n, Float32Array.from(g[n as DoPe], (x) => x * e)])) as Record<DoPe, Float32Array>),
}));
const TROTE = RITMOS.length - 1;

const ler = (t: Float32Array, x: number): number => {
  const n = Math.min(1, Math.max(0, x)) * (t.length - 1);
  const i = Math.min(t.length - 2, Math.floor(n));
  return t[i]! + (t[i + 1]! - t[i]!) * (n - i);
};

/** Quanto de cada ritmo gravado entra no passo de agora. */
export class Marcha {
  private readonly peso = Float32Array.from(RITMOS, (_, i) => (i ? 0 : 1));
  /** Média de cada canal do corpo neste ritmo. */
  readonly media = Float32Array.from(RITMOS[0]!.media);
  private readonly e = new Float32Array(CANAIS);
  private readonly d = new Float32Array(CANAIS);

  /** Entre um ritmo e outro as curvas se misturam; a corrida entra pelo tanto que já corre, não pela velocidade. */
  acertar(v: number, corrida: number): void {
    const { peso, media } = this;
    peso.fill(0);
    let i = 0;
    while (i < TROTE - 2 && v > RITMOS[i + 1]!.v) i++;
    const t = Math.min(1, Math.max(0, (v - RITMOS[i]!.v) / (RITMOS[i + 1]!.v - RITMOS[i]!.v)));
    peso[i] = (1 - t) * (1 - corrida);
    peso[i + 1] = t * (1 - corrida);
    peso[TROTE]! += corrida;
    media.fill(0);
    RITMOS.forEach((r, n) => { if (peso[n]) for (let q = 0; q < CANAIS; q++) media[q]! += r.media[q]! * peso[n]!; });
  }

  /** Curva do pé: `rola` no chão, e `noAr`, `avanco` e `altura` no ar, com `x` de 0 a 1. */
  pe(qual: DoPe, x: number): number {
    let s = 0;
    for (let n = 0; n < RITMOS.length; n++) if (this.peso[n]) s += ler(RITMOS[n]![qual], x) * this.peso[n]!;
    return s;
  }

  /** O balanço do corpo em volta da média nesta fase: a lista vale até a próxima chamada do mesmo lado. */
  corpo(fase: number, lado: 'E' | 'D' = 'E'): Float32Array {
    const saida = lado === 'E' ? this.e : this.d;
    const n = (fase - Math.floor(fase)) * CASAS;
    const [i, t] = [Math.floor(n) * CANAIS, n - Math.floor(n)];
    saida.fill(0);
    for (let r = 0; r < RITMOS.length; r++) {
      const w = this.peso[r]!;
      if (!w) continue;
      const { corpo } = RITMOS[r]!;
      for (let q = 0; q < CANAIS; q++) saida[q]! += (corpo[i + q]! * (1 - t) + corpo[i + CANAIS + q]! * t) * w;
    }
    return saida;
  }
}

/** Metros de um passo nesta velocidade, para quem tem 1,70 m. Andando, um pouco mais curto que o gravado: 69 cm a 1,35 m/s, quase 2 passos por segundo. */
export const passo = (v: number, corrida: number): number => mistura(0.34 + 0.235 * v, 0.3 + 0.28 * v, corrida);

/** Parte do ciclo em que cada pé fica no chão. Correndo, o corpo só anda uns 86 cm por cima do pé; o resto é voo. */
export const noChao = (v: number, porCiclo: number, corrida: number): number => mistura(0.67 - 0.03 * v, Math.min(0.325, 0.79 / Math.max(0.1, porCiclo)), corrida);

/** Quanto do apoio o pé pousa à frente do quadril. */
export const aFrente = (corrida: number): number => mistura(0.405, 0.27, corrida);

/** Giro por eixo e ângulo. */
export function deEixo(x: number, y: number, z: number): Quat {
  const a = Math.hypot(x, y, z);
  const f = a > 1e-6 ? Math.sin(a / 2) / a : 0.5;
  return [x * f, y * f, z * f, Math.cos(a / 2)];
}
