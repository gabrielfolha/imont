import { hatch91 } from '../../carros';
import type { Objeto } from '../../mapa/objetos';
import { caminhos } from '../../planejador/busca';
import { Colisao } from '../../planejador/colisao';
import { type CarroDoTurno, comoObjeto } from './frota';
import { ALTO, ENTRADA, SAIDA } from './lugar';
import { noDesenho } from './sitio';

/** Metade da largura que um carro precisa para passar com calma. */
const PASSA = 1.05;

/** Com o carro ali, ainda se vai do portão de entrada ao de saída e ao andar de cima? O que já estava fechado não conta. */
export function corredorLivre(outros: readonly CarroDoTurno[], carro: CarroDoTurno): boolean {
  const sitio = noDesenho();
  const { mapa } = sitio;
  const chega = (objetos: readonly Objeto[]) => {
    const ate = caminhos(new Colisao(hatch91, objetos, mapa), ENTRADA, ALTO, PASSA);
    return [SAIDA, ALTO].map((p) => Number.isFinite(ate(p)));
  };
  const parados = [...mapa.fixos, ...outros.map((c) => comoObjeto(c, sitio))];
  const [antes, depois] = [chega(parados), chega([...parados, comoObjeto(carro, sitio)])];
  return depois.every((d, i) => d || !antes[i]);
}
