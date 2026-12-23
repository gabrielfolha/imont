import type { EixoSuspensao, Suspensao } from './tipos';

const eixo = (rigidez: number, amortecimento: number, barra: number, sobe: number, desce: number, batente = 6): EixoSuspensao => ({
  rigidez, amortecimento, barra, sobe, desce, batente,
});

/** Valores típicos de cada tipo de carro. A ficha escolhe um ou escreve o seu. */
export const suspensoes = {
  /** Hatch e sedã médios. */
  passeio: { dianteira: eixo(1.45, 0.36, 0.35, 0.085, 0.09), traseira: eixo(1.6, 0.36, 0.35, 0.085, 0.09) },
  /** Popular simples: quase sem barra atrás, inclina mais na curva. */
  popular: { dianteira: eixo(1.45, 0.34, 0.3, 0.085, 0.09), traseira: eixo(1.65, 0.34, 0.12, 0.085, 0.09) },
  /** Baixo e firme. */
  esportivo: { dianteira: eixo(1.75, 0.42, 0.6, 0.07, 0.075), traseira: eixo(1.95, 0.42, 0.45, 0.07, 0.075) },
  /** Alto, de curso maior. */
  suv: { dianteira: eixo(1.4, 0.36, 0.5, 0.1, 0.11), traseira: eixo(1.55, 0.36, 0.45, 0.1, 0.11) },
  /** Picape média: feixe de molas atrás, duro com a caçamba vazia. */
  picape: { dianteira: eixo(1.45, 0.34, 0.45, 0.11, 0.12), traseira: eixo(2, 0.3, 0.1, 0.12, 0.13) },
  /** Picape leve, derivada de carro. */
  picapeLeve: { dianteira: eixo(1.45, 0.35, 0.35, 0.09, 0.095), traseira: eixo(1.95, 0.32, 0.12, 0.1, 0.1) },
  /** Suspensão a ar de ônibus: macia e lenta. */
  onibus: { dianteira: eixo(1.15, 0.36, 0.6, 0.09, 0.1), traseira: eixo(1.25, 0.36, 0.6, 0.09, 0.1) },
} as const satisfies Record<string, Suspensao>;
