import { Vector3 } from 'three';
import type { ModeloCarro } from '../carros';
import { limitar } from '../fisica/matematica';

/** O motorista olha um pouco para baixo, em radianos. */
export const QUEDA = 0.1;
/** Até que parte da meia tela o vidro do espelho de dentro pode chegar: sobra lugar para a moldura. */
const NA_BEIRA = 0.95;
/** O mais que a cabeça encosta no banco, em metros. */
const RECUO = 0.15;
/** Moldura em volta do vidro do espelho de dentro, em metros. */
const MOLDURA = 0.022;

export interface Assento {
  /** Quanto a cabeça recua do olho do modelo, em metros, para o espelho de dentro caber na tela. */
  recuo: number;
  /** Parte da altura da tela livre acima do espelho de dentro, com o motorista olhando para a frente. */
  livre: number;
}

const pontos = new WeakMap<ModeloCarro, Vector3[]>();

/** O vidro do espelho de dentro visto do olho do motorista: x para a direita, y para cima, z para a frente. */
function espelhoDeDentro(m: ModeloCarro): Vector3[] {
  let ps = pontos.get(m);
  if (ps) return ps;
  const v = m.retrovisores.interno;
  const p = v.geometry.attributes.position!;
  const paraCarro = m.grupo.matrixWorld.clone().invert().multiply(v.matrixWorld);
  ps = Array.from({ length: p.count }, (_, i) => new Vector3(p.getX(i), p.getY(i), p.getZ(i)).applyMatrix4(paraCarro).sub(m.olhoMotorista));
  for (const q of ps) q.x *= -1;
  pontos.set(m, ps);
  return ps;
}

/** `meia` é a tangente de meio ângulo de visão na horizontal; `aspecto`, a largura da tela pela altura. */
export function assentar(m: ModeloCarro, meia: number, aspecto: number): Assento {
  const [s, c] = [Math.sin(QUEDA), Math.cos(QUEDA)];
  const vidro = espelhoDeDentro(m);
  const recuo = limitar(Math.max(...vidro.map((q) => (q.x / (meia * NA_BEIRA) + q.y * s) / c - q.z)), 0, RECUO);
  const alto = Math.max(...vidro.map((q) => {
    const [y, z] = [q.y + MOLDURA, q.z + recuo];
    return (y * c + z * s) / (z * c - y * s);
  }));
  return { recuo, livre: 0.5 - (alto * aspecto) / meia / 2 };
}
