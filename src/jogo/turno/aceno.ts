import type { NomeGesto } from '../../pessoas/anim/gestos';
import { type VagaMarcada, vagaDe } from '../../lugares/restaurante/vagas';
import type { Pose } from '../../mapa/vaga';
import { noAlto } from './lugar';

/** O que o braço do manobrista diz agora a quem vem chegando, se ele apertar a tecla. */
export interface Aceno {
  dica: string;
  gesto: NomeGesto;
  /** Para onde ele se vira, em coordenadas do mundo. */
  onde: Pose;
  fazer(): void;
}

/** De tanto a tanto (m) se aponta uma vaga, e quanto o olhar pode passar do meio dela. */
const [PERTO, LONGE, DO_MEIO] = [2, 27, 1.35];

/** O que fica na direção em que ele olha: quantos metros adiante e quanto para o lado. */
export function naMira(aqui: Pose, rumo: number, { x, z }: { x: number; z: number }): { adiante: number; lado: number } {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const [dx, dz] = [x - aqui.x, z - aqui.z];
  return { adiante: dx * s + dz * c, lado: Math.abs(dx * c - dz * s) };
}

/**
 * A vaga do térreo para onde ele está olhando, em coordenadas do restaurante. No miolo, com a de trás também livre, é ela:
 * ninguém tranca uma vaga vazia.
 */
export function vagaNaMira(aqui: Pose, rumo: number, livres: readonly VagaMarcada[]): VagaMarcada | null {
  if (noAlto(aqui.y)) return null;
  let melhor: { v: VagaMarcada; nota: number } | null = null;
  for (const v of livres) {
    if (v.paralela || noAlto(v.vaga.y)) continue;
    const { adiante, lado } = naMira(aqui, rumo, v.vaga);
    if (adiante < PERTO || adiante > LONGE || lado > DO_MEIO) continue;
    const nota = lado + adiante * 0.05;
    if (!melhor || nota < melhor.nota) melhor = { v, nota };
  }
  if (!melhor) return null;
  const { v } = melhor;
  const atras = v.prende.map(vagaDe).find((o) => livres.includes(o));
  return atras ?? v;
}
