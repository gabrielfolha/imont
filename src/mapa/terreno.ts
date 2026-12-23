import type { Mapa } from './mapa';

/*
 * O chão para quem desenha. A física e o planejador recebem o mapa deles; a tela só mostra um por vez,
 * então guarda aqui qual é e em que andar está o carro.
 */
let mapa: Mapa | null = null;
let andar = 0;

export function usarMapa(m: Mapa): void {
  mapa = m;
  andar = 0;
}

export const mapaEmUso = (): Mapa => {
  if (!mapa) throw new Error('Nenhum mapa em uso');
  return mapa;
};

/** Diz a altura em que o carro está: onde há dois andares, o chão passa a ser o dele. */
export const olharAndar = (y: number): void => void (andar = y);

/** Altura do chão em qualquer ponto do mapa em uso, no andar em que o carro está ou no pedido. */
export const alturaChao = (x: number, z: number, y = andar): number => mapaEmUso().altura(x, z, y);
