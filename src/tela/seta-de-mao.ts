/** Onde vai uma seta: o meio dela e para onde se anda, em metros da cidade. */
export interface SetaDeMao {
  x: number;
  z: number;
  rumo: number;
}

/** Uma seta por quarteirão; na quadra comprida, uma a cada tantos metros. Pedaço menor que isto não leva nenhuma. */
const [ENTRE, CURTA] = [130, 16];

/** As setas de uma rua de mão única, no sentido dos pontos dela: x, z, x, z... */
export function setasDaRua(pontos: readonly number[]): SetaDeMao[] {
  const trechos: { x: number; z: number; dx: number; dz: number; de: number; m: number }[] = [];
  let total = 0;
  for (let k = 2; k < pontos.length; k += 2) {
    const [x, z] = [pontos[k - 2]!, pontos[k - 1]!];
    const [dx, dz] = [pontos[k]! - x, pontos[k + 1]! - z];
    const m = Math.hypot(dx, dz);
    if (m < 0.01) continue;
    trechos.push({ x, z, dx, dz, de: total, m });
    total += m;
  }
  if (total < CURTA) return [];
  const n = Math.max(1, Math.round(total / ENTRE));
  return Array.from({ length: n }, (_, i) => {
    const s = (total * (i + 0.5)) / n;
    const t = trechos.find((v) => s <= v.de + v.m) ?? trechos.at(-1)!;
    const f = (s - t.de) / t.m;
    return { x: t.x + t.dx * f, z: t.z + t.dz * f, rumo: Math.atan2(t.dx, t.dz) };
  });
}

/** Junta ao traço em curso uma haste e as duas abas da ponta. `g` já está em metros da cidade; `t` é meio comprimento. */
export function tracarSeta(g: CanvasRenderingContext2D, { x, z, rumo }: SetaDeMao, t: number): void {
  const [s, c] = [Math.sin(rumo) * t, Math.cos(rumo) * t];
  g.moveTo(x - s, z - c);
  g.lineTo(x + s, z + c);
  g.moveTo(x + s - (s + c) * 0.62, z + c - (c - s) * 0.62);
  g.lineTo(x + s, z + c);
  g.lineTo(x + s - (s - c) * 0.62, z + c - (c + s) * 0.62);
}
