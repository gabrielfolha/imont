import type { V3 } from '../fisica/matematica';
import type { Aparencia } from './aparencia';

/**
 * Convenção igual à dos carros: metros, Y para cima, +Z é a frente da pessoa e +X é o lado ESQUERDO dela.
 * Em repouso os braços ficam soltos ao lado do corpo e todo osso tem os eixos do mundo.
 */
export const OSSOS = [
  'quadril', 'cintura', 'peito', 'pescoco', 'cabeca', 'boca', 'sobrancelha', 'palpebra', 'olhos',
  'ombroE', 'bracoE', 'antebracoE', 'maoE', 'dedosE', 'sacolaE',
  'ombroD', 'bracoD', 'antebracoD', 'maoD', 'dedosD', 'sacolaD', 'celular', 'chave', 'nota',
  'coxaE', 'canelaE', 'peE', 'pontaE',
  'coxaD', 'canelaD', 'peD', 'pontaD',
  'chineloE', 'chineloPontaE', 'chineloD', 'chineloPontaD',
] as const;
export type Osso = (typeof OSSOS)[number];
export const TOTAL_OSSOS = OSSOS.length;
export const O = Object.fromEntries(OSSOS.map((n, i) => [n, i])) as Record<Osso, number>;

const PAIS: Record<Osso, Osso | null> = {
  quadril: null, cintura: 'quadril', peito: 'cintura', pescoco: 'peito', cabeca: 'pescoco', boca: 'cabeca', sobrancelha: 'cabeca', palpebra: 'cabeca', olhos: 'cabeca',
  ombroE: 'peito', bracoE: 'ombroE', antebracoE: 'bracoE', maoE: 'antebracoE', dedosE: 'maoE', sacolaE: 'maoE',
  ombroD: 'peito', bracoD: 'ombroD', antebracoD: 'bracoD', maoD: 'antebracoD', dedosD: 'maoD', sacolaD: 'maoD', celular: 'maoD', chave: 'maoD', nota: 'maoD',
  coxaE: 'quadril', canelaE: 'coxaE', peE: 'canelaE', pontaE: 'peE',
  coxaD: 'quadril', canelaD: 'coxaD', peD: 'canelaD', pontaD: 'peD',
  chineloE: 'peE', chineloPontaE: 'pontaE', chineloD: 'peD', chineloPontaD: 'pontaD',
};
/** Pai de cada osso (-1 na raiz). Todo pai vem antes do filho na lista. */
export const PAI: readonly number[] = OSSOS.map((n) => (PAIS[n] ? O[PAIS[n]!] : -1));

/** Medidas do corpo, de onde saem os ossos e a pele. */
export interface Medidas {
  /** Escala em relação a uma pessoa de 1,70 m. */
  k: number;
  m: boolean;
  gordo: number;
  magro: number;
  /** Tamanho da cabeça, que não cresce tanto quanto o corpo. */
  cabeca: number;
  solado: number;
  /** Meia distância entre os ombros e entre os quadris. */
  ombro: number;
  bacia: number;
  braco: number;
  antebraco: number;
  coxa: number;
  canela: number;
  /** Do chão ao tornozelo, já com o solado. */
  tornozelo: number;
}

export interface Esqueleto {
  medidas: Medidas;
  /** Posição de cada osso em repouso, no espaço da pessoa (origem no chão). */
  lugar: V3[];
  /** Distância do osso ao pai. */
  desvio: V3[];
}

const SOLADO: Record<Aparencia['calcado'], number> = { chinelo: 0.02, tenis: 0.03, sapato: 0.022, bota: 0.032 };

export function medir(a: Aparencia): Medidas {
  const k = a.altura / 1.7;
  const m = a.silhueta === 'm';
  const [gordo, magro] = [Math.max(0, a.peso), Math.max(0, -a.peso)];
  const solado = SOLADO[a.calcado];
  return {
    k, m, gordo, magro, solado,
    // um pouco maior que a de verdade, pelo desenho, mas longe da proporção de criança: na rua só há adultos
    cabeca: (0.45 + 0.55 * k) * (m ? 1.07 : 1.03),
    ombro: ((m ? 0.186 : 0.16) + gordo * 0.018 - magro * 0.008) * k,
    bacia: ((m ? 0.086 : 0.09) + gordo * 0.012) * k,
    braco: 0.27 * k,
    antebraco: 0.235 * k,
    coxa: 0.405 * k,
    canela: 0.395 * k,
    tornozelo: solado + 0.068 * k,
  };
}

export function criarEsqueleto(a: Aparencia): Esqueleto {
  const d = medir(a);
  const { k } = d;
  const c = d.cabeca;
  const yCoxa = d.tornozelo + d.canela + d.coxa;
  // tronco: a altura que sobra entre as pernas e a cabeça
  const yCabeca = d.solado + a.altura - 0.205 * c;
  const t = (f: number) => yCoxa + (yCabeca - yCoxa) * f;
  const yBraco = t(0.745);
  const lado = (s: number): V3[] => {
    const x = s * d.ombro;
    const z = -0.022 * k;
    const punho = yBraco - d.braco - d.antebraco;
    return [
      [s * 0.03 * k, t(0.77), z], [x, yBraco, z], [x, yBraco - d.braco, z], [x, punho, z],
      [x, punho - 0.092 * k, z + 0.004 * k], [x, punho - 0.115 * k, z + 0.012 * k],
    ];
  };
  const perna = (s: number): V3[] => {
    const x = s * d.bacia;
    return [[x, yCoxa, 0], [x, d.tornozelo + d.canela, 0], [x, d.tornozelo, 0], [x, d.solado + 0.018 * k, 0.12 * k]];
  };
  const direito = lado(-1);
  // celular, chave e dinheiro moram na palma da mão direita e aparecem quando o osso ganha tamanho
  const naMao: V3 = [direito[3]![0] + 0.022 * k, direito[3]![1] - 0.095 * k, direito[3]![2]];
  // na mesma ordem de OSSOS
  const lugar: V3[] = [
    [0, yCoxa + 0.03 * k, 0], [0, t(0.2), -0.012 * k], [0, t(0.45), -0.02 * k], [0, t(0.86), -0.026 * k], [0, yCabeca, -0.012 * k],
    [0, yCabeca - 0.012 * c, 0.088 * c], [0, yCabeca + 0.088 * c, 0.09 * c], [0, yCabeca + 0.056 * c, 0.068 * c], [0, yCabeca + 0.056 * c, 0.068 * c],
    ...lado(1), ...direito, naMao, naMao, naMao,
    ...perna(1), ...perna(-1),
    // o chinelo dobra com o pé, mas pode sair dele
    ...perna(1).slice(2), ...perna(-1).slice(2),
  ];
  const desvio = lugar.map((p, i): V3 => {
    const q = PAI[i]! < 0 ? ([0, 0, 0] as V3) : lugar[PAI[i]!]!;
    return [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
  });
  return { medidas: d, lugar, desvio };
}
