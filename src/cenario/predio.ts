import type { Material, MeshStandardMaterial } from 'three';
import { PILARES } from '../lugares/jabuticabas';
import { GARAGEM, PREDIO } from '../mapa/rua';
import { janela } from './casas';
import type { Materiais } from './materiais';
import type { Montador } from './montador';

const ENFEITE = { solido: false } as const;

const sombrios = new WeakMap<MeshStandardMaterial, MeshStandardMaterial>();

/** O mesmo material para dentro de garagem, onde a luz do céu quase não chega. */
export function sombrio(base: MeshStandardMaterial, m: Materiais): MeshStandardMaterial {
  let c = sombrios.get(base);
  if (!c) {
    c = base.clone();
    c.envMap = m.ambiente;
    c.envMapIntensity = 0.3;
    sombrios.set(base, c);
  }
  return c;
}

/**
 * Prédio baixo sobre a garagem, com pastilha na fachada e portão aberto. Os andares vão para `alto`,
 * que some na câmera de cima para se enxergar o carro na garagem.
 */
export function criarPredio(b: Montador, alto: Montador, m: Materiais): void {
  const p = PREDIO;
  const y = 0.147;
  const teto = y + p.andar;
  const vao = GARAGEM.abertura / 2;
  const dentro = sombrio(m.parede('#d9d4c6'), m);
  const fora = m.pastilha('#3f7f86');
  const e = p.parede;

  // frente: casca de fora em pastilha e de dentro pintada
  for (const [a, c] of [[p.z0, GARAGEM.z - vao], [GARAGEM.z + vao, p.z1]] as const) {
    b.caixa(fora, p.x1 - e / 2, p.x1, y - 0.3, teto, a, c, 0.6);
    b.caixa(dentro, p.x1 - e, p.x1 - e / 2, y - 0.1, teto, a, c);
  }
  b.caixa(fora, p.x1 - e, p.x1, y + GARAGEM.altura, teto, GARAGEM.z - vao, GARAGEM.z + vao, 0.6);
  b.caixa(dentro, p.x0, p.x0 + e, y - 0.1, teto, p.z0, p.z1);
  b.caixa(dentro, p.x0, p.x1, y - 0.1, teto, p.z0, p.z0 + e);
  b.caixa(dentro, p.x0, p.x1, y - 0.1, teto, p.z1 - e, p.z1);

  const amarelo = m.liso('#d8a31c', 0.7);
  const preto = m.liso('#1d1d1d', 0.8);
  const q = PILARES.meia;
  for (const [x, z] of PILARES.pontos) {
    b.caixa(dentro, x - q, x + q, y - 0.1, teto, z - q, z + q);
    // faixas de aviso no pilar, na altura do para-choque
    for (let i = 0; i < 5; i++) b.caixa(i % 2 ? preto : amarelo, x - q - 0.004, x + q + 0.004, y + 0.25 + i * 0.16, y + 0.41 + i * 0.16, z - q - 0.004, z + q + 0.004, 1);
  }
  // batentes e portão basculante recolhido no teto
  for (const s of [-1, 1]) b.caixa(m.metalEscuro, p.x1 - e - 0.02, p.x1 + 0.02, y, y + GARAGEM.altura, GARAGEM.z + s * (vao + 0.03) - 0.04, GARAGEM.z + s * (vao + 0.03) + 0.04, 1);
  b.caixa(m.metalEscuro, p.x1 - 2.6, p.x1 - 0.3, y + GARAGEM.altura + 0.05, y + GARAGEM.altura + 0.1, GARAGEM.z - vao + 0.1, GARAGEM.z + vao - 0.1, 1, ENFEITE);
  // luminárias
  for (const z of [GARAGEM.z - 3, GARAGEM.z + 0.4]) b.caixa(m.lampada, -13.9, -12.5, teto - 0.12, teto - 0.07, z - 0.06, z + 0.06, 1, ENFEITE);

  // andares de cima
  const topo = teto + p.andares * p.andar;
  alto.caixa(dentro, p.x0, p.x1, teto, teto + 0.02, p.z0, p.z1, 3, ENFEITE);
  alto.caixa(m.cimento, p.x0, p.x1 + 0.5, teto + 0.02, teto + 0.3, p.z0, p.z1, 3, ENFEITE);
  alto.caixa(m.parede('#e6dcc6'), p.x0, p.x1 + 0.4, teto + 0.3, topo, p.z0, p.z1, 3, ENFEITE);
  alto.caixa(m.cimento, p.x0 - 0.1, p.x1 + 0.55, topo, topo + 0.5, p.z0 - 0.1, p.z1 + 0.1, 3, ENFEITE);
  const naFrente = (mat: Material, d0: number, d1: number, y0: number, y1: number, z0: number, z1: number, lad = 3) => alto.caixa(mat, -d1, -d0, y0, y1, z0, z1, lad, ENFEITE);
  const face = -(p.x1 + 0.4);
  for (let a = 0; a < p.andares; a++) {
    const base = teto + 0.3 + a * p.andar;
    naFrente(fora, face - 0.02, face, base + 0.05, base + 0.85, p.z0, p.z1, 0.6);
    for (let k = 0; k < 4; k++) janela(m, naFrente, face, base + 0.95, p.z0 + ((k + 0.5) / 4) * (p.z1 - p.z0), 1.9, 1.3);
  }
}
