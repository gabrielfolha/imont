import { mistura } from '../corpo/tecelao';

/**
 * Números de gente andando e correndo, medidos em laboratório e publicados há décadas: como o pé rola no chão, por onde ele passa no ar
 * e quanto o corpo sobe e desce. O resto da animação sai daqui e do lugar em que cada pé está plantado.
 */

const GRAU = Math.PI / 180;
const CASAS = 96;

/** Curva macia que passa por estes pontos ([x de 0 a 1, valor]), já calculada em casas para custar uma conta por consulta. */
function curva(pontos: readonly (readonly [number, number])[], vezes = 1): (x: number) => number {
  const inclina = (j: number) => {
    const [a, b] = [pontos[Math.max(0, j - 1)]!, pontos[Math.min(pontos.length - 1, j + 1)]!];
    return (b[1] - a[1]) / (b[0] - a[0]);
  };
  const casas = Float32Array.from({ length: CASAS + 1 }, (_, n) => {
    const x = n / CASAS;
    let i = 0;
    while (i < pontos.length - 2 && pontos[i + 1]![0] <= x) i++;
    const [[x0, y0], [x1, y1]] = [pontos[i]!, pontos[i + 1]!];
    const h = x1 - x0;
    const u = Math.min(1, Math.max(0, (x - x0) / h));
    const [u2, u3] = [u * u, u * u * u];
    return vezes * (y0 * (2 * u3 - 3 * u2 + 1) + inclina(i) * h * (u3 - 2 * u2 + u) + y1 * (3 * u2 - 2 * u3) + inclina(i + 1) * h * (u3 - u2));
  });
  return (x) => {
    const n = Math.min(CASAS, Math.max(0, x * CASAS));
    const i = Math.min(CASAS - 1, Math.floor(n));
    return casas[i]! + (casas[i + 1]! - casas[i]!) * (n - i);
  };
}

interface Curvas {
  /** Inclinação do pé no chão: bate o calcanhar, chapa, e o calcanhar sobe. Positiva com a ponta para baixo. */
  rola: (s: number) => number;
  /** Inclinação do pé no ar. */
  noAr: (u: number) => number;
  /** Quanto do caminho no ar já andou. */
  avanco: (u: number) => number;
  /** Altura do pé no ar, em metros de quem tem 1,70 m. */
  altura: (u: number) => number;
}

const ANDANDO: Curvas = {
  rola: curva([[0, -20], [0.06, -9], [0.12, -1], [0.18, 0], [0.46, 0], [0.62, 6], [0.72, 16], [0.81, 29], [0.89, 43], [1, 60]], GRAU),
  noAr: curva([[0, 60], [0.1, 54], [0.2, 47], [0.3, 38], [0.4, 25], [0.5, 11], [0.6, -2], [0.7, -13], [0.8, -19], [0.9, -21], [1, -20]], GRAU),
  avanco: curva([[0, 0], [0.1, 0.073], [0.2, 0.168], [0.3, 0.282], [0.4, 0.421], [0.5, 0.565], [0.6, 0.708], [0.7, 0.828], [0.8, 0.915], [0.9, 0.971], [1, 1]]),
  altura: curva([[0, 0], [0.1, 0.04], [0.2, 0.065], [0.3, 0.062], [0.4, 0.044], [0.5, 0.03], [0.6, 0.023], [0.7, 0.017], [0.8, 0.014], [0.9, 0.008], [1, 0]]),
};

const CORRENDO: Curvas = {
  rola: curva([[0, -8], [0.08, -4], [0.16, 0], [0.42, 0], [0.6, 14], [0.8, 40], [1, 68]], GRAU),
  noAr: curva([[0, 68], [0.1, 76], [0.2, 80], [0.3, 82], [0.4, 75], [0.5, 57], [0.6, 34], [0.7, 9], [0.8, -9], [0.9, -14], [1, -8]], GRAU),
  avanco: curva([[0, 0], [0.1, 0.061], [0.2, 0.147], [0.3, 0.248], [0.4, 0.356], [0.5, 0.478], [0.6, 0.62], [0.7, 0.755], [0.8, 0.868], [0.9, 0.95], [1, 1]]),
  altura: curva([[0, 0], [0.1, 0.074], [0.2, 0.153], [0.3, 0.225], [0.4, 0.23], [0.5, 0.145], [0.6, 0.07], [0.7, 0.05], [0.8, 0.06], [0.9, 0.045], [1, 0]]),
};

/** A curva do andar e a da corrida, misturadas. */
export const naMarcha = (qual: keyof Curvas, x: number, corrida: number): number =>
  corrida < 0.001 ? ANDANDO[qual](x) : corrida > 0.999 ? CORRENDO[qual](x) : mistura(ANDANDO[qual](x), CORRENDO[qual](x), corrida);

/** Metros de um passo nesta velocidade, para quem tem 1,70 m. Andando a 1,35 m/s dá uns 63 cm: pouco mais de 2 passos por segundo. */
export const passo = (v: number, corrida: number): number => mistura(0.35 + 0.21 * v, 0.3 + 0.28 * v, corrida);

/** Parte do ciclo em que cada pé fica no chão. Correndo, o corpo só anda uns 86 cm por cima do pé; o resto é voo. */
export const noChao = (v: number, porCiclo: number, corrida: number): number => mistura(0.65 - 0.03 * v, Math.min(0.37, 0.86 / Math.max(0.1, porCiclo)), corrida);

/**
 * Quanto a bacia sobe e desce, em metros de quem tem 1,70 m, contando da altura de quem está parado. Andando, o corpo passa por cima
 * da perna de apoio como um pêndulo de ponta-cabeça: alto quando ela está a prumo, baixo com os dois pés no chão, e mais baixo quanto
 * mais comprido o passo. Correndo é o contrário: ele cai em cima da perna, ela amortece e joga para cima, e o alto é no meio do voo.
 */
export const sobeDesce = (fase: number, passada: number, noChao: number, corrida: number): number => {
  const cai = 0.067 * passada * passada;
  const anda = -0.008 - cai / 2 + (cai / 2) * Math.cos(4 * Math.PI * (fase - 0.285));
  return corrida < 0.001 ? anda : mistura(anda, -0.044 + 0.033 * Math.cos(4 * Math.PI * (fase - noChao / 2 - 0.25)), corrida);
};
