import type { Corpos } from '../mapa/corpos';
import { type PedacoRua, criarPedacoRua } from '../mapa/pedacoRua';
import { ALTURA_CALCADA } from '../mapa/perfilRua';
import { type Area, retangulo } from '../mapa/planta';
import { GARAGEM, JABUTICABAS, PREDIO } from '../mapa/rua';

/** Pilares da garagem do prédio (centro), quadrados. */
export const PILARES = { meia: 0.17, pontos: [[-12.0, GARAGEM.z + 1.52], [-12.0, GARAGEM.z - 1.52]] as [number, number][] };

/** Térreo do prédio: frente com o portão, fundo, laterais e pilares. */
function predio(c: Corpos): void {
  const p = PREDIO;
  const e = p.parede;
  const vao = GARAGEM.abertura / 2;
  const chao = ALTURA_CALCADA;
  const parede = (x0: number, x1: number, z0: number, z1: number) => c.caixa('parede', x0, x1, z0, z1, p.andar, -0.05);
  parede(p.x1 - e, p.x1, p.z0, GARAGEM.z - vao);
  parede(p.x1 - e, p.x1, GARAGEM.z + vao, p.z1);
  parede(p.x0, p.x0 + e, p.z0, p.z1);
  parede(p.x0, p.x1, p.z0, p.z0 + e);
  parede(p.x0, p.x1, p.z1 - e, p.z1);
  // o que vem do teto para cima só importa para a câmera
  c.entre('laje', p.x0, p.x1 + 0.6, chao + p.andar, chao + p.andar * (p.andares + 1), p.z0, p.z1);
  for (const [x, z] of PILARES.pontos) c.caixa('pilar', x - PILARES.meia, x + PILARES.meia, z - PILARES.meia, z + PILARES.meia, p.andar, -0.05);
}

/** A rua de bairro, com o prédio de garagem no térreo. */
export function criarJabuticabas(): PedacoRua {
  const rua = criarPedacoRua(JABUTICABAS, predio);
  const garagem: Area = { tipo: 'piso', pontos: retangulo(PREDIO.x0 + 0.2, PREDIO.x1 + 0.01, PREDIO.z0 + 0.2, PREDIO.z1 - 0.2) };
  return { ...rua, planta: [rua.planta[0]!, garagem, ...rua.planta.slice(1)], lampadas: [...rua.lampadas, [-13.2, 2.65, GARAGEM.z - 0.6]] };
}
