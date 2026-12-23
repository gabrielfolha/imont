import { Group } from 'three';
import { criarHatch91Estacionado } from '../carros';
import type { Objeto } from '../mapa/objetos';

/** Carros estacionados: a versão leve do modelo, em outras cores. */
export function criarEstacionados(objetos: readonly Objeto[]): Group {
  const grupo = new Group();
  for (const o of objetos) {
    if (o.forma.tipo !== 'carro') continue;
    const modelo = criarHatch91Estacionado(o.forma.ficha);
    modelo.definirCor(o.forma.cor);
    modelo.grupo.position.set(...o.pos);
    modelo.grupo.quaternion.set(...o.rot);
    grupo.add(modelo.grupo);
  }
  return grupo;
}
