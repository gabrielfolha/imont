import type { RedeViaria } from './rede';

const chegadas = new WeakMap<RedeViaria, Map<string, string[]>>();

/** De que vias se entra em cada uma. */
function chegam(rede: RedeViaria): Map<string, string[]> {
  let m = chegadas.get(rede);
  if (!m) {
    chegadas.set(rede, (m = new Map()));
    for (const v of rede.vias.values()) for (const d of v.depois) (m.get(d) ?? m.set(d, []).get(d)!).push(v.id);
  }
  return m;
}

/** Metros do fim de cada via até o começo desta, pelo caminho mais curto. Só as que estão a menos de `ate` metros. */
export function distancias(rede: RedeViaria, alvo: string, ate = 900): Map<string, number> {
  const volta = chegam(rede);
  const saida = new Map<string, number>();
  const fila = new Map<string, number>((volta.get(alvo) ?? []).map((id) => [id, 0]));
  while (fila.size) {
    let [id, d] = ['', Infinity];
    for (const [q, m] of fila) if (m < d) [id, d] = [q, m];
    fila.delete(id);
    saida.set(id, d);
    const via = rede.vias.get(id)!;
    const adiante = d + via.linha.total + (via.passa?.vira ? 12 : 0);
    if (adiante > ate) continue;
    for (const q of volta.get(id) ?? []) if (!saida.has(q) && adiante < (fila.get(q) ?? Infinity)) fila.set(q, adiante);
  }
  return saida;
}

/** Quem escolhe, em cada cruzamento, a saída que leva mais depressa a esta via. */
export function rumoA(rede: RedeViaria, alvo: string, mapa = distancias(rede, alvo)): (depois: readonly string[]) => string | undefined {
  return (depois) => {
    if (depois.includes(alvo)) return alvo;
    let [melhor, menor]: [string | undefined, number] = [undefined, Infinity];
    for (const id of depois) {
      const d = mapa.get(id);
      if (d !== undefined && d + rede.vias.get(id)!.linha.total < menor) [melhor, menor] = [id, d + rede.vias.get(id)!.linha.total];
    }
    return melhor;
  };
}
