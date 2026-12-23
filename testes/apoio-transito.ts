import { type Forma2, distancia } from '../src/pessoas/mente/plano';
import type { Motorista } from '../src/transito/motorista';

/** O carro visto de cima. */
export const caixa = (m: Motorista): Forma2 & { tipo: 'caixa' } => {
  const p = m.pose;
  return { tipo: 'caixa', ...p, hx: m.veiculo.largura / 2, hz: m.veiculo.comprimento / 2 };
};

/** Os dois carros se encostam? */
export function encostam(a: Forma2 & { tipo: 'caixa' }, b: Forma2 & { tipo: 'caixa' }): boolean {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.hz + b.hz + 0.5) return false;
  const borda = (f: Forma2 & { tipo: 'caixa' }) => {
    const [s, c] = [Math.sin(f.rumo), Math.cos(f.rumo)];
    const pontos: [number, number][] = [];
    for (let q = -1; q <= 1; q += 0.25) for (const l of [-1, 0, 1]) pontos.push([f.x + s * f.hz * q + c * f.hx * l, f.z + c * f.hz * q - s * f.hx * l]);
    return pontos;
  };
  return borda(a).some(([x, z]) => distancia(b, x, z).d < 0) || borda(b).some(([x, z]) => distancia(a, x, z).d < 0);
}
