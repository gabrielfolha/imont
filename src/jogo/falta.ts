/** Ritmo de quem dirige na cidade, com esquina e sinal, e de quem anda, em m/s. */
const [DE_CARRO, A_PE] = [7.2, 1.7];

export const metrosDe = (rota: readonly { x: number; z: number }[]): number =>
  rota.reduce((s, p, i) => (i ? s + Math.hypot(p.x - rota[i - 1]!.x, p.z - rota[i - 1]!.z) : 0), 0);

export function escreverMetros(m: number): string {
  if (m < 950) return `${Math.max(10, Math.round(m / 10) * 10)} m`;
  return `${(m / 1000).toFixed(m < 9950 ? 1 : 0).replace('.', ',')} km`;
}

/** Segundos de quem vai dirigindo por este caminho. */
export const segundosDeCarro = (rota: readonly { x: number; z: number }[]): number => metrosDe(rota) / DE_CARRO;

/** Quanto falta de um caminho: a distância e o tempo, do jeito que se fala. */
export function quantoFalta(rota: readonly { x: number; z: number }[], aPe: boolean): { distancia: string; tempo: string } | null {
  if (rota.length < 2) return null;
  const m = metrosDe(rota);
  return { distancia: escreverMetros(m), tempo: `${Math.max(1, Math.round(m / (aPe ? A_PE : DE_CARRO) / 60))} min` };
}
