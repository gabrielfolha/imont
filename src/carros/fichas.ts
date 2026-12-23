import { lataria as latariaHatch } from './hatch91/lataria';
import { lataria as latariaLumiar } from './lumiar4/lataria';
import { suspensoes } from './suspensoes';
import type { FichaCarro } from './tipos';

/** Hatch popular quadrado do começo dos anos 90. Medidas típicas da categoria. */
export const hatch91: FichaCarro = {
  id: 'hatch91',
  nome: 'Hatch 91',
  comprimento: 3.81,
  largura: 1.6,
  altura: 1.35,
  entreEixos: 2.36,
  balancoDianteiro: 0.78,
  bitolaDianteira: 1.35,
  bitolaTraseira: 1.37,
  raioRoda: 0.288,
  larguraPneu: 0.175,
  espelho: [0.876, 0.952, 0.4],
  lataria: latariaHatch,
  vaoLivre: 0.14,
  angulos: [18, 24],
  suspensao: suspensoes.popular,
  calibragem: [28, 28],
  massa: 945,
  tanque: 50,
  alturaCG: 0.52,
  pesoDianteiro: 0.61,
  tracao: 'dianteira',
  motor: {
    curva: [[950, 92], [1500, 112], [2000, 122], [2600, 129], [3200, 130], [4000, 124], [4800, 111], [5600, 95], [6100, 82]],
    lenta: 950,
    corte: 6000,
    inercia: 0.13,
    freioMotor: [14, 36],
  },
  transmissao: { tipo: 'manual', marchas: [3.9, 2.12, 1.29, 0.97, 0.83], re: 3.6, diferencial: 4.77, rendimento: 0.9 },
  arrasto: 0.83,
  diametroGiro: 10.3,
  voltasVolante: 3.8,
  semAbs: true,
};

/** Hatch médio de cinco portas de 2011, teto em arco. É o carro principal do jogo. */
export const lumiar4: FichaCarro = {
  id: 'lumiar4',
  nome: 'Lumiar 4',
  comprimento: 4.26,
  largura: 1.773,
  altura: 1.458,
  entreEixos: 2.608,
  balancoDianteiro: 0.935,
  bitolaDianteira: 1.505,
  bitolaTraseira: 1.51,
  raioRoda: 0.316,
  larguraPneu: 0.205,
  espelho: [0.888, 1.045, 0.5],
  lataria: latariaLumiar,
  vaoLivre: 0.13,
  suspensao: suspensoes.passeio,
  massa: 1275,
  tanque: 45,
  alturaCG: 0.54,
  pesoDianteiro: 0.62,
  tracao: 'dianteira',
  // 1.6 16V flex com etanol: 15,8 kgfm a 4000 rpm e 113 cv a 6000 rpm; o resto da curva é típico da categoria
  motor: {
    curva: [[850, 88], [1500, 118], [2000, 130], [2500, 139], [3000, 147], [3500, 152], [4000, 155], [4500, 153], [5000, 148], [5500, 141], [6000, 132], [6600, 117]],
    lenta: 850,
    corte: 6500,
    inercia: 0.14,
    freioMotor: [14, 42],
  },
  transmissao: { tipo: 'manual', marchas: [3.417, 1.81, 1.281, 0.975, 0.767], re: 3.583, diferencial: 4.692, rendimento: 0.9 },
  arrasto: 0.66,
  diametroGiro: 11.3,
  voltasVolante: 2.88,
};
