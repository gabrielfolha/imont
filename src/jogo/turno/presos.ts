import type { FichaCarro } from '../../carros';
import { type Pose, visto } from '../../mapa/vaga';
import { cantosDo, noAlto, vagaEm } from './lugar';

/** De quanto chão livre (m) um carro precisa na frente da vaga para sair dela. */
const SAIDA = 4.6;
/** Do meio da vaga para cada lado, a parte da largura por onde o carro passa. */
const PASSAGEM = 0.4;
/** Mais longe que isto (m) do meio da vaga, nem vale a conta. */
const PERTO = 9;
/** Em quantos pedaços se confere cada lado da carroceria. */
const PEDACOS = 6;

export interface Parado {
  ficha: FichaCarro;
  pose: Pose;
}

/** Quem está parado na frente da vaga deste carro e não o deixa sair. Vazio também para quem não está em vaga nenhuma. */
export function naFrenteDe<T extends Parado>({ ficha, pose }: Parado, outros: readonly T[]): T[] {
  const marcada = vagaEm(ficha, pose);
  // da baliza se sai esterçando, e não em frente
  if (!marcada || marcada.paralela) return [];
  const { vaga } = marcada;
  const naFaixa = ([x, z]: readonly [number, number]) => {
    const v = visto(vaga, x, z);
    return v.frente > vaga.comprimento / 2 && v.frente < vaga.comprimento / 2 + SAIDA && Math.abs(v.esquerda) < vaga.largura * PASSAGEM;
  };
  return outros.filter(({ ficha: f, pose: p }) => {
    if (noAlto(p.y) !== noAlto(vaga.y) || Math.hypot(p.x - vaga.x, p.z - vaga.z) > PERTO) return false;
    const c = cantosDo(f, p);
    return c.some(([x, z], i) => {
      const [a, b] = c[(i + 1) % c.length]!;
      return Array.from({ length: PEDACOS }, (_, k) => k / PEDACOS).some((k) => naFaixa([x + (a - x) * k, z + (b - z) * k]));
    });
  });
}
