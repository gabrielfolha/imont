import { hatch91, lumiar4, lumiarS5 } from './fichas';
import { criarHatch91 } from './hatch91';
import { criarLumiar4 } from './lumiar4';
import { criarLumiarS5 } from './lumiar-s5';
import type { ItemGaragem } from './tipos';

export { hatch91, lumiar4, lumiarS5 } from './fichas';
export { criarHatch91, criarHatch91Estacionado } from './hatch91';
export { criarLumiar4, criarLumiar4Estacionado } from './lumiar4';
export { criarLumiarS5, criarLumiarS5Estacionado } from './lumiar-s5';
export { rodas } from './rodas';
export type { Acabamento, FichaCarro, ModeloCarro, FabricaCarro, ItemGaragem, LeituraPainel } from './tipos';

/** Todos os carros prontos, na ordem da garagem. */
export const carros: readonly ItemGaragem[] = [
  { ficha: lumiar4, criar: criarLumiar4 },
  { ficha: lumiarS5, criar: criarLumiarS5 },
  { ficha: hatch91, criar: criarHatch91 },
];
