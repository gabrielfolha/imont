import type { TelhadoVisto } from '../cenario/construcao/telhados';

/*
 * O telhado visto do satélite, em três bits: no horizonte há oito bytes por prédio, e a cor do telhado divide um deles com os andares.
 * Este arquivo não importa nada além de tipos: o preparo (ferramentas/cidade/horizonte.mjs) lê ele direto.
 */

const DE_LONGE: readonly (TelhadoVisto | undefined)[] = [
  undefined, { cor: 'barro', claro: 0.22 }, { cor: 'barro', claro: 0.5 },
  { cor: 'cinza', claro: 0.12 }, { cor: 'cinza', claro: 0.33 }, { cor: 'cinza', claro: 0.6 }, { cor: 'cinza', claro: 0.95 }, { cor: 'pintado', claro: 0.4 },
];

export const telhadoCru = (t: string): TelhadoVisto => ({ cor: t[0] === 'c' ? 'barro' : t[0] === 'z' ? 'pintado' : 'cinza', claro: Number(t[1]) / 9 });

/** De 0, que é não se saber, a 7. */
export function codigoDoTelhado(v: TelhadoVisto | undefined): number {
  if (!v) return 0;
  if (v.cor === 'pintado') return 7;
  if (v.cor === 'barro') return v.claro < 0.36 ? 1 : 2;
  return v.claro < 0.2 ? 3 : v.claro < 0.45 ? 4 : v.claro < 0.75 ? 5 : 6;
}

export const telhadoDoCodigo = (k: number): TelhadoVisto | undefined => DE_LONGE[k];

/** A cor que ele tem no mapa visto do alto, de 0 a 255. */
export function corDoAlto(v: TelhadoVisto): [number, number, number] {
  const [a, b] = v.cor === 'barro' ? [[106, 68, 54], [188, 118, 84]] : v.cor === 'pintado' ? [[82, 104, 100], [150, 182, 190]] : [[86, 87, 88], [226, 225, 220]];
  return [0, 1, 2].map((k) => a![k]! + (b![k]! - a![k]!) * v.claro) as [number, number, number];
}
