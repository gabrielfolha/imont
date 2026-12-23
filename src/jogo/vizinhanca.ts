import { casaEm } from '../mapa/identidade';
import type { Missao } from '../mapa/missoes';
import { GUIAS_REBAIXADAS, RUA } from '../mapa/rua';
import type { Vizinhanca } from './incomodo';
import { PISOS } from './lugar';

/** Um carro encostado ocupa mais ou menos isto da pista, em metros. */
const CARRO_ENCOSTADO = 2.1;
/** O portão é mais estreito que a guia rebaixada: ela ainda tem as duas rampinhas. */
const RAMPAS = 0.6;

/** A vizinhança da rua do jogo: os portões das guias rebaixadas, as vagas das missões e quem mora em cada casa. */
export const vizinhancaDaRua = (missoes: readonly Missao[]): Vizinhanca => ({
  pisos: PISOS,
  bocas: GUIAS_REBAIXADAS.map(({ lado, z, largura }) => {
    const s = lado === 'esquerdo' ? 1 : -1;
    const x = s * RUA.linhaMuro;
    return { x, z, rumo: (-s * Math.PI) / 2, largura: largura - RAMPAS, fundo: RUA.linhaMuro - RUA.meiaLargura + CARRO_ENCOSTADO, dono: casaEm(x + s, z) };
  }),
  vagas: missoes.map((m) => m.vaga),
  quemMora: casaEm,
  parada: true,
});
