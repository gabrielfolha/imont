import { Corpos } from '../mapa/corpos';
import { Mapa } from '../mapa/mapa';
import { NO_LUGAR, levarObjeto } from '../mapa/pedaco';
import { criarPedacoRua } from '../mapa/pedacoRua';
import { RUA, alturaRua } from '../mapa/rua';
import { criarJabuticabas } from './jabuticabas';
import { MORRO } from './morro';
import { CORTE, PITANGUEIRA, RUA_PITANGUEIRA } from './pitangueira';
import { criarRestaurante } from './restaurante/pedaco';

/** O que se carrega por inteiro: a rua de bairro das primeiras aulas ou o restaurante com a rua em frente. */
export type IdMapa = 'jabuticabas' | 'restaurante';

/** Altura do muro que fecha uma rua que não leva a lugar nenhum. */
const ALTURA_FECHO = 2.6;

const montar: Record<IdMapa, () => Mapa> = {
  jabuticabas: () => {
    const c = new Corpos((_, z) => alturaRua(z));
    const m = RUA.linhaMuro;
    c.caixa('muro', -m, m, RUA.zInicio + 2, RUA.zInicio + 2.3, ALTURA_FECHO);
    c.caixa('muro', -m, m, RUA.zFim - 3, RUA.zFim - 2.7, ALTURA_FECHO);
    return new Mapa('jabuticabas', 'Rua das Jabuticabas', [{ pedaco: criarJabuticabas(), lugar: NO_LUGAR }], c.lista);
  },
  restaurante: () => {
    const c = new Corpos((_, z) => MORRO.alturaEm(z));
    const l = CORTE.meiaLargura + CORTE.calcada;
    const { z0, z1 } = RUA_PITANGUEIRA;
    c.caixa('muro', -l, l, z0, z0 + 0.3, ALTURA_FECHO);
    c.caixa('muro', -l, l, z1 - 0.3, z1, ALTURA_FECHO);
    // o lote vem antes da rua: onde os dois se sobrepõem, vale o piso dele
    return new Mapa('restaurante', 'Panela Torta', [
      { pedaco: criarRestaurante(), lugar: NO_LUGAR },
      { pedaco: criarPedacoRua(RUA_PITANGUEIRA), lugar: PITANGUEIRA },
    ], c.lista.map((o) => levarObjeto(PITANGUEIRA, o)));
  },
};

const prontos = new Map<IdMapa, Mapa>();

/** O mapa com esse nome, montado uma vez só: é dado, não ocupa memória de placa de vídeo. */
export function mapaDe(id: IdMapa): Mapa {
  let mapa = prontos.get(id);
  if (!mapa) prontos.set(id, (mapa = montar[id]()));
  return mapa;
}
