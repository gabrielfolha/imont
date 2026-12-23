import { hatch91 } from '../../carros';
import type { Mapa } from '../../mapa/mapa';
import type { Objeto } from '../../mapa/objetos';
import { caminhos } from '../../planejador/busca';
import { Colisao } from '../../planejador/colisao';
import { ALTO, ENTRADA, SAIDA } from './lugar';

/** Metade da largura que um carro precisa para passar com calma. */
const PASSA = 1.05;

/** Com o carro ali, ainda se vai do portão de entrada ao de saída e ao andar de cima? O que já estava fechado não conta. */
export function corredorLivre(mapa: Mapa, soltos: readonly Objeto[], carro: Objeto): boolean {
  const chega = (objetos: readonly Objeto[]) => {
    const ate = caminhos(new Colisao(hatch91, objetos, mapa), ENTRADA, ALTO, PASSA);
    return [SAIDA, ALTO].map((p) => Number.isFinite(ate(p)));
  };
  const parados = [...mapa.fixos, ...soltos];
  const [antes, depois] = [chega(parados), chega([...parados, carro])];
  return depois.every((d, i) => d || !antes[i]);
}
