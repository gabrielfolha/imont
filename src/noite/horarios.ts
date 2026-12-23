import type { TipoComercio } from '../marcos/nomes';

/** Nunca apaga. */
export const SEMPRE = 1e4;

/** Entre que minutos do dia a luz de cada comércio apaga. Loja de rua fecha às seis e pouco, mas muita vitrine fica acesa até mais tarde. */
const APAGA: Partial<Record<TipoComercio, readonly [number, number]>> = {
  posto: [1500, 1640], farmacia: [1320, 1440], restaurante: [1395, 1450], bar: [1480, 1560], lanchonete: [1380, 1450], padaria: [1200, 1245], mercado: [1260, 1325],
  academia: [1310, 1350], escola: [1340, 1365], ginasio: [1330, 1380], igreja: [1280, 1310], banco: [1320, 1330], estacionamento: [1180, 1260], escritorios: [1290, 1400],
};
/** Aberto a noite toda. */
const DIRETO: ReadonlySet<TipoComercio> = new Set(['hospital', 'hotel', 'apartamentos']);
/** Um posto e uma farmácia em cada tantos são 24 horas. */
const VIRA_A_NOITE: Partial<Record<TipoComercio, number>> = { posto: 0.5, farmacia: 0.3 };

/**
 * O minuto do dia em que vitrine e letreiro deste comércio apagam. `sorte` vai de 0 a 1 e é dele: o mesmo lugar dá sempre a mesma hora.
 * Com meio minuto na conta, a loja fecha e deixa uma luz fraca acesa lá dentro.
 */
export function apagaEm(tipo: TipoComercio, sorte: number): number {
  const outra = (sorte * 7.919) % 1;
  if (DIRETO.has(tipo) || outra < (VIRA_A_NOITE[tipo] ?? 0)) return SEMPRE;
  const faixa = APAGA[tipo] ?? (outra < 0.45 ? [1110, 1190] : [1290, 1390]);
  return Math.round(faixa[0]! + (faixa[1]! - faixa[0]!) * sorte) + ((sorte * 13.37) % 1 < 0.35 ? 0.5 : 0);
}

/** Quanto da luz da loja aparece neste minuto. A conta na placa de vídeo é a mesma. */
export const luzDaLoja = (apaga: number, minuto: number): number => (minuto < apaga ? 1 : apaga % 1 > 0.25 ? 0.16 : 0.015);
export const LUZ_DA_LOJA = /* glsl */ `
float luzDaLoja(float apaga, float minuto) { return minuto < apaga ? 1.0 : fract(apaga) > 0.25 ? 0.16 : 0.015; }`;
