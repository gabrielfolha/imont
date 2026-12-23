import { Group } from 'three';
import { type FabricaCarro, carros, criarHatch91Estacionado, criarLumiar4Estacionado } from '../carros';
import type { Objeto } from '../mapa/objetos';

/** Versão leve de cada carro, pelo id da ficha. Quem ainda não tem a sua para na rua com o modelo inteiro. */
const PARADOS: Record<string, FabricaCarro> = { hatch91: criarHatch91Estacionado, lumiar4: criarLumiar4Estacionado };

/** Carros estacionados: a versão leve do modelo, em outras cores. */
export function criarEstacionados(objetos: readonly Objeto[]): Group {
  const grupo = new Group();
  for (const o of objetos) {
    if (o.forma.tipo !== 'carro') continue;
    const { ficha } = o.forma;
    const criar = PARADOS[ficha.id] ?? carros.find((c) => c.ficha.id === ficha.id)?.criar ?? criarHatch91Estacionado;
    const modelo = criar(ficha);
    modelo.definirCor(o.forma.cor);
    modelo.grupo.position.set(...o.pos);
    modelo.grupo.quaternion.set(...o.rot);
    grupo.add(modelo.grupo);
  }
  return grupo;
}
