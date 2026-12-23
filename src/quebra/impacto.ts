import { type Reacao, energiaParaSoltar } from './reacoes';

/** O carro chegando num objeto. */
export interface Golpe {
  /** Quanto do carro empurra naquele ponto, em kg: menos que a massa toda quando pega de canto. */
  massa: number;
  /** Velocidade de aproximação, em m/s. */
  velocidade: number;
  /** Força com que o carro já encostado empurra, em N. */
  empurrao: number;
}

export type Efeito = 'aguenta' | 'balanca' | 'cede' | 'solta';

export interface Desfecho {
  efeito: Efeito;
  /** Quanto da base já foi vencido depois deste golpe, de 0 a 1. */
  cedido: number;
  /** Velocidade que sobra ao carro na direção da batida e a que o objeto ganha, em m/s. */
  carro: number;
  objeto: number;
  /** O que o carro perdeu, em J, e a parte que ficou na base. */
  perdida: number;
  naBase: number;
}

/** Rigidez da frente de um carro amassando, em N/m: dá a força do pico da batida. */
const RIGIDEZ_DO_CARRO = 6e5;
/** Tempo que um objeto solto leva para pegar a velocidade do carro, em s. */
const TEMPO_DE_PEGAR = 0.03;

/**
 * Decide o que a batida faz. A energia do carro primeiro vence a base; com o que sobra, carro e objeto saem juntos.
 * `cedido` é o quanto a base já tinha sido vencida antes.
 */
export function decidir(g: Golpe, r: Reacao, cedido = 0): Desfecho {
  const energia = (g.massa * g.velocidade ** 2) / 2;
  const total = energiaParaSoltar(r);
  const sempre = r.certeza === undefined ? Infinity : (g.massa * r.certeza ** 2) / 2;
  const falta = Math.min(total * (1 - cedido), sempre);
  const parou = { carro: 0, objeto: 0, perdida: energia, naBase: energia };
  if (energia < falta) {
    const parte = total === Infinity ? 0 : energia / total;
    if (parte >= r.cede) return { ...parou, efeito: 'cede', cedido: Math.min(1, cedido + parte) };
    return { ...parou, efeito: parte >= r.balanca ? 'balanca' : 'aguenta', cedido };
  }
  const depois = Math.sqrt(Math.max(0, g.velocidade ** 2 - (2 * falta) / g.massa));
  const carro = (depois * (g.massa - r.quica * r.massa)) / (g.massa + r.massa);
  const objeto = (depois * (1 + r.quica) * g.massa) / (g.massa + r.massa);
  return { efeito: 'solta', cedido: 1, carro, objeto, perdida: energia - (g.massa * carro ** 2) / 2, naBase: Math.min(energia, falta) };
}

/** Força de pico no para-choque, em N. */
export function forcaDoPico(g: Golpe, r: Reacao, d: Desfecho): number {
  const rigido = g.velocidade * Math.sqrt(RIGIDEZ_DO_CARRO * g.massa);
  if (d.efeito !== 'solta') return Math.max(g.empurrao, rigido);
  return Math.min(rigido, r.forca + (r.massa * d.objeto) / TEMPO_DE_PEGAR);
}
