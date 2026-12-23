import { suspensoes } from './suspensoes';
import type { FichaCarro, Motor } from './tipos';

/** Tudo o que faz o carro andar e o que o segura no chão, para espalhar na ficha: `{ ...conjuntos.norte, id: 'norte', ... }`. */
export type Conjunto = Pick<FichaCarro, 'tracao' | 'motor' | 'transmissao' | 'arrasto' | 'suspensao' | 'angulos' | 'calibragem' | 'pneuMisto' | 'aderencia' | 'assistenteFreio' | 'freioEletrico' | 'direcao' | 'estabilidade'>;

/**
 * Potência e torque máximos, relações e diferencial vêm de ficha técnica. São valores típicos da
 * categoria: o resto da curva, a inércia, o freio-motor, o rendimento, o conversor, o arrasto, a
 * divisão entre eixos, o acoplamento, a suspensão, a calibragem, o pneu, a direção e os
 * ângulos (só os do norte e do tufao vêm de ficha).
 */
const motor = (lenta: number, corte: number, inercia: number, freioMotor: Motor['freioMotor'], curva: Motor['curva'], turbo?: number): Motor => ({
  curva, lenta, corte, inercia, freioMotor, ...(turbo ? { turbo } : {}),
});

/** 1.3 turbo flex: 270 Nm a 1750 rpm, 176 cv a 5750. */
const turbo13 = motor(800, 6200, 0.16, [16, 44], [[800, 120], [1200, 190], [1750, 270], [3500, 270], [4500, 252], [5000, 239], [5750, 215], [6300, 185]], 0.4);

export const conjuntos = {
  /** 1.6 turbo a gasolina: 240 Nm a 1400 rpm, 165 cv a 6000. Relações típicas da caixa, sem fonte aberta. */
  'lumiar-s5': {
    tracao: 'dianteira',
    motor: motor(800, 6500, 0.16, [16, 46], [[800, 130], [1100, 190], [1400, 240], [4000, 240], [5000, 220], [6000, 193], [6600, 165]], 0.4),
    transmissao: {
      tipo: 'automatico', marchas: [4.044, 2.371, 1.556, 1.159, 0.852, 0.672], re: 3.193, diferencial: 3.683, rendimento: 0.88,
      conversor: { estol: 2400, multiplica: 1.9 }, controleTracao: true,
    },
    arrasto: 0.72,
    angulos: [14, 17],
    suspensao: suspensoes.conforto,
    aderencia: 1.08, assistenteFreio: true, freioEletrico: true,
    direcao: { lateral: 0.875, abre: 0.05, firmeza: 0.95, atraso: 0.05, rapidez: 1, exagero: 3.5 },
    estabilidade: true,
  },
  /** 2.0 16V flex com etanol: 221 Nm a 4500 rpm, 178 cv a 6500. São dois diferenciais (3,850 e 4,278): 3ª, 4ª e ré já vêm corrigidas para um só. */
  vertice: {
    tracao: 'dianteira',
    motor: motor(750, 7000, 0.15, [16, 50], [[750, 130], [1500, 172], [2500, 200], [3500, 215], [4500, 221], [5500, 212], [6500, 192], [7100, 168]]),
    transmissao: {
      tipo: 'duplaEmbreagem', marchas: [3.917, 2.429, 1.596, 1.134, 0.867, 0.702], re: 3.897, diferencial: 3.85, rendimento: 0.9, controleTracao: true,
    },
    arrasto: 0.67,
    angulos: [14, 17],
    suspensao: suspensoes.seda,
    aderencia: 1.08, assistenteFreio: true, freioEletrico: false,
    direcao: { lateral: 0.875, abre: 0.05, firmeza: 1, atraso: 0.04, rapidez: 1.05, exagero: 4 },
    estabilidade: true,
  },
  /** 1.4 8V flex com etanol: 132 Nm a 3200 rpm, 102 cv a 6000. */
  picolo: {
    tracao: 'dianteira',
    motor: motor(850, 6300, 0.13, [13, 38], [[850, 88], [1500, 112], [2200, 126], [3200, 132], [4000, 131], [5000, 127], [6000, 119], [6400, 104]]),
    transmissao: { tipo: 'manual', marchas: [3.73, 2.14, 1.41, 1.12, 0.89], re: 3.31, diferencial: 3.94, rendimento: 0.9 },
    arrasto: 0.77,
    angulos: [17, 24],
    suspensao: suspensoes.compacto,
    calibragem: [30, 30],
    aderencia: 0.98, assistenteFreio: false, freioEletrico: false,
    direcao: { lateral: 0.845, abre: 0.04, firmeza: 0.7, atraso: 0.09, rapidez: 0.95, exagero: 6 },
    estabilidade: false,
  },
  /** 2.2 turbodiesel: 450 Nm a 1500 rpm, 200 cv a 3500. Sem caixa de reduzida: a primeira já é bem curta. */
  major: {
    tracao: 'integral',
    motor: motor(750, 4500, 0.26, [30, 80], [[750, 190], [1100, 320], [1500, 450], [2500, 450], [3000, 432], [3500, 401], [4000, 335], [4600, 220]], 0.6),
    transmissao: {
      tipo: 'automatico', marchas: [4.7, 2.84, 1.91, 1.38, 1, 0.81, 0.7, 0.58, 0.48], re: 3.805, diferencial: 3.136, rendimento: 0.83,
      divisaoFrente: 0.6, acoplamento: 1500, conversor: { estol: 2000, multiplica: 1.9 }, controleTracao: true,
    },
    arrasto: 0.95,
    angulos: [21, 24],
    suspensao: suspensoes.suvGrande,
    calibragem: [35, 35],
    aderencia: 1.04, assistenteFreio: true, freioEletrico: true,
    direcao: { lateral: 0.835, abre: 0.06, firmeza: 0.85, atraso: 0.06, rapidez: 0.95, exagero: 3.5 },
    estabilidade: true,
  },
  norte: {
    tracao: 'dianteira',
    motor: turbo13,
    transmissao: {
      tipo: 'automatico', marchas: [4.459, 2.508, 1.556, 1.142, 0.852, 0.672], re: 3.185, diferencial: 3.683, rendimento: 0.88,
      conversor: { estol: 2400, multiplica: 1.9 }, controleTracao: true,
    },
    arrasto: 0.88,
    angulos: [21.5, 30.7],
    suspensao: suspensoes.suv,
    calibragem: [35, 35],
    aderencia: 1.08, assistenteFreio: true, freioEletrico: true,
    direcao: { lateral: 0.825, abre: 0.06, firmeza: 0.9, atraso: 0.05, rapidez: 1, exagero: 3.5 },
    estabilidade: true,
  },
  /** 2.4 biturbo diesel: 470 Nm a 1500 rpm, 205 cv a 3500. Reduzida de 2,566, sempre com o diferencial central travado. */
  tufao: {
    tracao: 'integral',
    motor: motor(750, 4400, 0.3, [32, 85], [[750, 200], [1100, 340], [1500, 470], [2750, 470], [3500, 411], [4000, 330], [4500, 220]], 0.6),
    transmissao: {
      tipo: 'automatico', marchas: [3.6, 2.09, 1.488, 1, 0.687, 0.58], re: 3.732, diferencial: 4.09, rendimento: 0.8,
      divisaoFrente: 0.4, acoplamento: 700, travas: ['central', 'traseira'], reduzida: 2.566, conversor: { estol: 2000, multiplica: 1.9 }, controleTracao: true,
    },
    arrasto: 1.15,
    angulos: [29, 23],
    suspensao: suspensoes.picape,
    calibragem: [32, 32],
    pneuMisto: true,
    aderencia: 0.99, assistenteFreio: true, freioEletrico: false,
    direcao: { lateral: 0.835, abre: 0.05, firmeza: 0.7, atraso: 0.11, rapidez: 0.85, exagero: 5 },
    estabilidade: true,
  },
  /** 2.0 turbo a gasolina: 380 Nm a 3000 rpm, 253 cv a 5500. Sem caixa de reduzida: a primeira já é bem curta. */
  cerrado: {
    tracao: 'integral',
    motor: motor(750, 6300, 0.18, [18, 52], [[750, 150], [1500, 290], [2200, 360], [3000, 380], [4000, 372], [5000, 345], [5500, 323], [6400, 262]], 0.45),
    transmissao: {
      tipo: 'automatico', marchas: [4.69, 3.31, 3.01, 1.92, 1.45, 1, 0.75, 0.62], re: 2.96, diferencial: 3.81, rendimento: 0.82,
      divisaoFrente: 0.55, acoplamento: 1800, travas: ['traseira'], conversor: { estol: 2300, multiplica: 1.9 }, controleTracao: true,
    },
    arrasto: 1.1,
    angulos: [21.5, 30],
    suspensao: suspensoes.trilha,
    calibragem: [33, 33],
    pneuMisto: true,
    aderencia: 1.08, assistenteFreio: true, freioEletrico: true,
    direcao: { lateral: 0.815, abre: 0.06, firmeza: 0.75, atraso: 0.08, rapidez: 0.95, exagero: 4 },
    estabilidade: true,
  },
  /** 2.0 turbo a gasolina: 350 Nm a 1200 rpm, 211 cv a 5500. */
  sterna: {
    tracao: 'traseira',
    motor: motor(750, 6300, 0.18, [18, 52], [[750, 200], [1200, 350], [4000, 350], [5000, 300], [5500, 270], [6400, 215]], 0.35),
    transmissao: {
      tipo: 'automatico', marchas: [5.35, 3.24, 2.25, 1.64, 1.21, 1, 0.86, 0.72, 0.6], re: 4.8, diferencial: 3.07, rendimento: 0.89,
      conversor: { estol: 2200, multiplica: 1.8 }, controleTracao: true,
    },
    arrasto: 0.62,
    angulos: [13, 14],
    suspensao: suspensoes.cupe,
    calibragem: [34, 37],
    aderencia: 1.17, assistenteFreio: true, freioEletrico: true,
    direcao: { lateral: 0.855, abre: 0.03, firmeza: 1.15, atraso: 0.03, rapidez: 1.1, exagero: 4 },
    estabilidade: true,
  },
  /** 1.6 16V flex com etanol: 158 Nm a 4000 rpm, 116 cv a 5750. */
  carreto: {
    tracao: 'dianteira',
    motor: motor(800, 6500, 0.14, [14, 42], [[800, 92], [1500, 122], [2500, 146], [4000, 158], [5000, 152], [5750, 142], [6600, 116]]),
    transmissao: { tipo: 'manual', marchas: [3.769, 2.095, 1.281, 0.927, 0.74], re: 3.182, diferencial: 4.357, rendimento: 0.9, controleTracao: true },
    arrasto: 0.82,
    angulos: [17, 22],
    suspensao: suspensoes.picapeLeve,
    calibragem: [30, 32],
    aderencia: 0.95, assistenteFreio: true, freioEletrico: false,
    direcao: { lateral: 0.885, abre: 0.05, firmeza: 0.75, atraso: 0.08, rapidez: 0.9, exagero: 5 },
    estabilidade: true,
  },
  /**
   * 1.0 8V flex: 89 Nm a 2500 rpm, 65 cv a 6000. As relações vêm de resumo de busca sobre anos
   * posteriores, sem ficha aberta: conferir se aparecer uma melhor.
   */
  quadradinho: {
    tracao: 'dianteira',
    motor: motor(850, 6400, 0.11, [11, 32], [[850, 66], [1500, 82], [2500, 89], [3500, 88], [4500, 84.5], [5200, 81], [6000, 76], [6500, 66]]),
    transmissao: { tipo: 'manual', marchas: [4.273, 2.238, 1.444, 1.029, 0.872], re: 3.909, diferencial: 4.067, rendimento: 0.9 },
    arrasto: 0.68,
    angulos: [18, 24],
    suspensao: suspensoes.velho,
    calibragem: [28, 28],
    aderencia: 0.94, assistenteFreio: false, freioEletrico: false,
    direcao: { lateral: 0.775, abre: -0.025, firmeza: 0.55, atraso: 0.14, rapidez: 0.8, exagero: 8 },
    estabilidade: false,
  },
  /** Diesel de 6 cilindros atrás: 900 Nm a 1200 rpm, 256 cv a 2200. */
  onibus: {
    tracao: 'traseira',
    motor: motor(600, 2500, 1.9, [90, 210], [[600, 520], [900, 760], [1200, 900], [1600, 900], [2200, 817], [2400, 640], [2550, 380]], 0.7),
    transmissao: {
      tipo: 'automatico', marchas: [3.36, 1.91, 1.42, 1, 0.72, 0.62], re: 4.235, diferencial: 5.875, rendimento: 0.85,
      conversor: { estol: 1500, multiplica: 2.3 },
    },
    arrasto: 4.9,
    angulos: [7, 7],
    suspensao: suspensoes.onibus,
    calibragem: [105, 105],
    aderencia: 0.7, assistenteFreio: false, freioEletrico: false,
    direcao: { lateral: 0.7, abre: 0.06, firmeza: 0.6, atraso: 0.2, rapidez: 0.8, exagero: 4 },
    estabilidade: false,
  },
} as const satisfies Record<string, Conjunto>;
