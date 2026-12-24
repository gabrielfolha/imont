import { ChaoDosPneus } from '../src/fisica/chao-pneu';
import { CAMADA } from '../src/fisica/jolt';
import { catalogo } from '../src/garagem/catalogo';
import { Sitio } from '../src/jogo/turno/sitio';
import { RestauranteNaCidade } from '../src/lugares/restaurante/na-cidade';
import { ConsultaCidade } from '../src/real/consulta';
import type { Passeio } from '../src/real/passeio';
import { jolt } from './apoio';
import { emVolta, lerCidade } from './apoio-real';
import { cidadeSolida } from './apoio-rua-fisica';

export const lote = lerCidade().indice.lotes!.restaurante!;
const { indice, relevo, blocos } = lerCidade(emVolta(lote));
const cidade = new ConsultaCidade(indice, relevo, blocos.values());
export const casa = new RestauranteNaCidade(cidade, cidade.lotes.restaurante!);
export const sitio = new Sitio(casa, casa.lugar);
/** Onde ele deixa o carro dele antes do turno, na avenida, longe dos portões. */
const O_DELE = { x: -27, z: -4.9, rumo: Math.PI / 2 };

/** A avenida e o restaurante na física, com o piso de cada um, como `src/real/lote.ts` monta no jogo; ele a pé, com o carro na rua. */
export async function restauranteDeVerdade(): Promise<Passeio> {
  const p = cidadeSolida(await jolt(), catalogo[0]!.ficha, lote);
  const { mundo } = p;
  const malhas = casa.mapa.malhas();
  for (const { posicoes, indices } of malhas) mundo.porMalha(Float32Array.from(posicoes), Uint32Array.from(indices), [0, 0, 0], CAMADA.chao, 0.6);
  for (const o of casa.mapa.fixos) mundo.por(o);
  const [rua, daqui, piso] = [mundo.chao, new ChaoDosPneus(malhas), p.pisoEm];
  mundo.chao = {
    contatos: (pneu, centro, eixo) => {
      const la = rua.contatos(pneu, centro, eixo);
      return casa.dentro(centro[0], centro[2], 1) ? [...la, ...daqui.contatos(pneu, centro, eixo)] : la;
    },
  };
  // sem isto o pátio vira o mato do terreno vazio, e metade dos carros patina na rampa
  p.pisoEm = (x, z) => (casa.dentro(x, z) ? casa.mapa.piso(x, z) : piso(x, z));
  const { x, z, rumo } = sitio.levar(O_DELE);
  p.colocar(x, z, rumo);
  p.largar();
  return p;
}
