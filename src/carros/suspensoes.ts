import type { EixoSuspensao, Suspensao } from './tipos';

const eixo = (rigidez: number, amortecimento: number, barra: number, sobe: number, desce: number, firma = 0, batente = 6): EixoSuspensao => ({
  rigidez, amortecimento, barra, sobe, desce, batente, firma,
});

/** Valores típicos de cada tipo de carro. A ficha escolhe um ou escreve o seu. */
export const suspensoes = {
  /** Hatch e sedã médios. */
  passeio: { dianteira: eixo(1.45, 0.36, 0.35, 0.085, 0.09), traseira: eixo(1.6, 0.36, 0.35, 0.085, 0.09) },
  /** Popular simples: quase sem barra atrás, inclina mais na curva. */
  popular: { dianteira: eixo(1.45, 0.34, 0.3, 0.085, 0.09), traseira: eixo(1.65, 0.34, 0.12, 0.085, 0.09) },
  /** Baixo e firme. */
  esportivo: { dianteira: eixo(1.75, 0.42, 0.6, 0.07, 0.075), traseira: eixo(1.95, 0.42, 0.45, 0.07, 0.075) },
  /** Cupê baixo e duro: quase não inclina e assenta na hora. */
  cupe: { dianteira: eixo(1.85, 0.5, 0.75, 0.07, 0.075, 0.7), traseira: eixo(2, 0.5, 0.5, 0.07, 0.075, 0.7) },
  /** Sedã médio de estrada: firme e certinho. */
  seda: { dianteira: eixo(1.55, 0.46, 0.5, 0.08, 0.085, 0.8), traseira: eixo(1.7, 0.45, 0.4, 0.08, 0.085, 0.8) },
  /** Crossover de luxo: macio no buraco, mas sem balançar. */
  conforto: { dianteira: eixo(1.32, 0.46, 0.5, 0.09, 0.095, 0.8), traseira: eixo(1.45, 0.45, 0.45, 0.09, 0.095, 0.8) },
  /** Hatch médio com dez anos de rua: já meio solto. */
  hatchMedio: { dianteira: eixo(1.3, 0.34, 0.3, 0.085, 0.09, 0.3), traseira: eixo(1.45, 0.34, 0.25, 0.085, 0.09, 0.3) },
  /** Hatch compacto: mole de lado, com pouca barra. */
  compacto: { dianteira: eixo(1.35, 0.32, 0.2, 0.085, 0.09, 0.2), traseira: eixo(1.5, 0.32, 0.05, 0.085, 0.09, 0.2) },
  /** Carro velho: mola macia, amortecedor cansado e nenhuma barra. Inclina e continua balançando. */
  velho: { dianteira: eixo(1.3, 0.28, 0.15, 0.09, 0.095), traseira: eixo(1.48, 0.26, 0, 0.09, 0.095) },
  /** SUV médio novo: alto, mas controlado. */
  suv: { dianteira: eixo(1.4, 0.48, 0.4, 0.1, 0.11, 0.9), traseira: eixo(1.5, 0.48, 0.3, 0.1, 0.11, 0.9) },
  /** SUV grande de sete lugares: mais macio e mais pesado que o médio. */
  suvGrande: { dianteira: eixo(1.28, 0.48, 0.35, 0.1, 0.11, 0.9), traseira: eixo(1.4, 0.48, 0.3, 0.1, 0.11, 0.9) },
  /** Jipe de trilha: curso comprido e barra fina, para a roda procurar o chão. */
  trilha: { dianteira: eixo(1.45, 0.42, 0.15, 0.12, 0.13, 0.6), traseira: eixo(1.55, 0.42, 0.1, 0.12, 0.13, 0.6) },
  /** Picape média: feixe de molas atrás, duro com a caçamba vazia. */
  picape: { dianteira: eixo(1.3, 0.36, 0.3, 0.11, 0.12, 0.4), traseira: eixo(1.75, 0.3, 0.05, 0.12, 0.13, 0.4) },
  /** Picape leve, derivada de carro. */
  picapeLeve: { dianteira: eixo(1.35, 0.36, 0.3, 0.09, 0.095, 0.3), traseira: eixo(1.8, 0.31, 0.05, 0.1, 0.1, 0.3) },
  /** Suspensão a ar de ônibus: macia e lenta. */
  onibus: { dianteira: eixo(1.15, 0.36, 0.6, 0.09, 0.1, 0.5), traseira: eixo(1.25, 0.36, 0.6, 0.09, 0.1, 0.5) },
} as const satisfies Record<string, Suspensao>;
