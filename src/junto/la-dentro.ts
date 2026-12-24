import type { V3 } from '../fisica/matematica';
import type { JogoReal } from '../real/jogo-real';

/** A tantos metros da calçada fica o nome de quem está lá dentro, e a tantos da parede. */
const [ALTO, AFASTADO] = [2.35, 0.35];
/** Quem já estava lá dentro quando se chegou perto entrou pela porta mais próxima, até tantos metros. */
const ALCANCE = 30;

/**
 * Só se monta por dentro o prédio que está perto de quem joga: o amigo que entrou em outro ficaria atravessado na parede.
 * Devolve onde fica o nome dele, na porta por onde passou; nulo se daqui se vê o lugar em que ele está.
 */
export function atrasDaPorta({ interiores: { atual }, cidade }: Pick<JogoReal, 'interiores' | 'cidade'>, pos: V3, fora: V3 | null): V3 | null {
  if (atual?.pronto) {
    const [u, y, v] = atual.aqui(pos);
    if (atual.m.furos.miolos.some(([x0, y0, z0, x1, y1, z1]) => u > x0 - 0.3 && u < x1 + 0.3 && v > z0 - 0.3 && v < z1 + 0.3 && y > y0 - 0.6 && y < y1)) return null;
  }
  if (fora) return [fora[0], fora[1] + ALTO, fora[2]];
  let melhor: V3 | null = null;
  let menor = ALCANCE;
  for (const p of cidade.portas) {
    const longe = Math.hypot(p.x - pos[0], p.z - pos[2]);
    if (longe >= menor) continue;
    menor = longe;
    melhor = [p.x + Math.sin(p.rumo) * AFASTADO, pos[1] + ALTO, p.z + Math.cos(p.rumo) * AFASTADO];
  }
  return melhor ?? [pos[0], pos[1] + ALTO, pos[2]];
}
