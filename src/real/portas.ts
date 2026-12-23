import type { Implantacao } from '../cenario/construcao';
import type { TipoComercio, VagaFrente } from '../marcos/tipos';
import type { Predio } from './formato';

/** Por onde se entra num prédio: o ponto fica na calçada, a um passo da porta ou do portão. */
export interface Porta {
  x: number;
  z: number;
  /** De costas para o prédio, olhando para a rua. */
  rumo: number;
  tipo: TipoComercio | 'casa' | 'predio' | 'loja';
  /** Lote em que se entra de carro: a guia em frente fica livre. */
  aberto?: true;
  vagas?: readonly VagaFrente[];
}

const frenteDe = (p: Predio) => {
  const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  return { a, b, nx: -(b[1] - a[1]) / l, nz: (b[0] - a[0]) / l };
};

/** As portas das lojas, dos postos e das repartições. */
export function portasDoComercio(feitos: readonly { predio: Predio; tipo: TipoComercio; fechado: boolean; porta: { x: number; z: number }; vagas: readonly VagaFrente[] }[]): Porta[] {
  return feitos.filter((f) => f.tipo !== 'outdoor').map(({ predio, tipo, fechado, porta, vagas }) => {
    const { nx, nz } = frenteDe(predio);
    return { x: porta.x, z: porta.z, rumo: Math.atan2(nx, nz), tipo, ...(!fechado && { aberto: true as const }), ...(vagas.length > 0 && { vagas }) };
  });
}

/** O portão das construções do bairro, que já vem do plano delas, na calçada. */
export function portaDaObra(p: Predio, porta: readonly [number, number]): Porta | null {
  if (p.uso === 'edicula' || p.uso === 'terreno') return null;
  const { nx, nz } = frenteDe(p);
  return { x: porta[0], z: porta[1], rumo: Math.atan2(nx, nz), tipo: p.uso === 'predio' ? 'predio' : p.uso === 'galpao' ? 'loja' : 'casa' };
}

/** O portão de gente da casa, onde a construção o pôs; sem muro, a porta fica no meio da frente. */
export function portaDaCasa(p: Predio, l: Implantacao, frente: readonly (readonly [number, number])[]): Porta | null {
  if (p.uso === 'terreno' || p.uso === 'edicula') return null;
  const { a, b, nx, nz } = frenteDe(p);
  const tipo = l.uso === 'loja' ? 'loja' : l.uso === 'predio' ? 'predio' : 'casa';
  const de = l.gente ? (l.gente[0] + l.gente[1]) / 2 / l.largura : 0.5;
  const [q, r] = l.gente ? (frente as readonly [typeof a, typeof b]) : [a, b];
  return { x: q[0] + (r[0] - q[0]) * de + nx * 0.6, z: q[1] + (r[1] - q[1]) * de + nz * 0.6, rumo: Math.atan2(nx, nz), tipo };
}
