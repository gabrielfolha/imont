import { type Encaixe, medirBorda } from '../mapa/encaixe';
import { mapaDe } from './mapas';
import { MORRO } from './morro';
import { CORTE, PITANGUEIRA, RUA_PITANGUEIRA } from './pitangueira';
import { LOTE } from './restaurante/medidas';

/** O restaurante com a rua em frente, pronto para ocupar um trecho de rua de verdade. Os terrenos dos lados ficam com quem encaixa. */
export function encaixeDoRestaurante(): Encaixe {
  const { z0: x0, z1: x1 } = RUA_PITANGUEIRA;
  const meia = CORTE.meiaLargura + CORTE.calcada;
  const [frente, muro] = [PITANGUEIRA.z - meia, PITANGUEIRA.z + meia];
  const contorno = [[x0, frente], [x1, frente], [x1, muro], [LOTE.x1, muro], [LOTE.x1, LOTE.z1], [LOTE.x0, LOTE.z1], [LOTE.x0, muro], [x0, muro]] as const;
  const boca = (x: number, rumo: number) => ({ x, y: MORRO.alturaEm(x), z: PITANGUEIRA.z, rumo, pista: CORTE.meiaLargura * 2, larguraTotal: meia * 2 });
  return { id: 'restaurante', contorno, bocas: [boca(x0, -Math.PI / 2), boca(x1, Math.PI / 2)], borda: medirBorda(mapaDe('restaurante'), contorno) };
}
