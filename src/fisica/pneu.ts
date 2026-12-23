import { limitar } from './matematica';

/**
 * Pneu de "cerdas" (brush com atrito estático): a borracha estica como uma mola
 * em relação ao chão e só escorrega quando passa do atrito disponível. Parado, a
 * mola segura o carro na ladeira sem andar nada; rolando, a borracha se renova e
 * a mesma mola vira ângulo de deriva. Não existe caso especial para velocidade zero.
 */
export const PNEU = {
  /** N/m com a carga nominal. */
  rigidez: 185_000,
  amortecimento: 2_600,
  relaxLongo: 0.16,
  relaxLado: 0.26,
};

export interface EntradaPneu {
  /** Esticamento da borracha, em metros: para a frente e para a esquerda. */
  esticaFrente: number;
  esticaLado: number;
  /** Velocidade do ponto de contato, sem contar o giro da roda. */
  velFrente: number;
  velLado: number;
  /** Giro da roda, rad/s, positivo andando para a frente. */
  omega: number;
  raio: number;
  inercia: number;
  /** Torque do motor e torque máximo do freio (o freio só segura, nunca empurra). */
  torqueMotor: number;
  torqueFreio: number;
  carga: number;
  cargaNominal: number;
  /** Quantas vezes a borracha é mais firme que a de um carro de passeio bem calibrado. */
  rigidez: number;
  /** Atrito do piso debaixo desta roda. */
  atrito: number;
  /** Parte do atrito que se perde arrastando a 6 m/s ou mais. */
  perde: number;
  /** De lado, contra o de frente: a força máxima e a firmeza da borracha. */
  lado: number;
  firme: number;
  dt: number;
}

export interface SaidaPneu {
  forcaFrente: number;
  forcaLado: number;
  esticaFrente: number;
  esticaLado: number;
  omega: number;
  /** 0 = grudado, 1 = todo o atrito usado e escorregando. */
  uso: number;
}

const frear = (omegaLivre: number, delta: number): number =>
  Math.abs(omegaLivre) <= delta ? 0 : omegaLivre - Math.sign(omegaLivre) * delta;

export function calcularPneu(e: EntradaPneu): SaidaPneu {
  const { dt, raio, inercia } = e;
  if (e.carga <= 0) {
    const livre = e.omega + (dt / inercia) * e.torqueMotor;
    return { forcaFrente: 0, forcaLado: 0, esticaFrente: 0, esticaLado: 0, omega: frear(livre, (e.torqueFreio * dt) / inercia), uso: 0 };
  }
  const escala = limitar(e.carga / e.cargaNominal, 0.25, 1.5);
  const k = PNEU.rigidez * e.rigidez * escala;
  const c = PNEU.amortecimento * e.rigidez * escala;
  const rolagem = Math.abs(e.omega * raio) * dt;
  const sx = e.esticaFrente / (1 + rolagem / PNEU.relaxLongo);
  const sy = e.esticaLado / (1 + rolagem / PNEU.relaxLado);

  // giro da roda resolvido de forma implícita junto com a mola do pneu: estável com qualquer passo
  const kc = k * dt + c;
  const a = inercia / dt + raio * raio * kc;
  const livre = ((inercia / dt) * e.omega + e.torqueMotor + raio * (k * sx + kc * e.velFrente)) / a;
  let omega = frear(livre, e.torqueFreio / a);

  let deslizeX = e.velFrente - omega * raio;
  let esticaFrente = sx + deslizeX * dt;
  let esticaLado = sy + e.velLado * dt;
  let forcaFrente = -(k * esticaFrente + c * deslizeX);
  let forcaLado = -e.firme * (k * esticaLado + c * e.velLado);

  const pedido = Math.hypot(forcaFrente, forcaLado / e.lado);
  const deslize = Math.hypot(deslizeX, e.velLado);
  const maximo = e.atrito * (1 - e.perde * Math.min(1, deslize / 6)) * e.carga;
  if (pedido > maximo) {
    const corte = maximo / pedido;
    forcaFrente *= corte;
    forcaLado *= corte;
    omega = frear(e.omega + (dt / inercia) * (e.torqueMotor - raio * forcaFrente), (e.torqueFreio * dt) / inercia);
    // não deixa a roda passar da velocidade do chão num único passo
    const chao = e.velFrente / raio;
    if ((e.omega - chao) * (omega - chao) < 0 && e.torqueFreio === 0) omega = chao;
    deslizeX = e.velFrente - omega * raio;
    esticaFrente = -forcaFrente / k;
    esticaLado = -forcaLado / (k * e.firme);
  }
  return { forcaFrente, forcaLado, esticaFrente, esticaLado, omega, uso: Math.min(1, pedido / maximo) };
}
