import { hatch91 } from './fichas';
import { criarHatch91 } from './hatch91';
import type { ItemGaragem } from './tipos';

export { hatch91 } from './fichas';
export { criarHatch91, criarHatch91Estacionado } from './hatch91';
export { rodas } from './rodas';
export type { Acabamento, FichaCarro, ModeloCarro, FabricaCarro, ItemGaragem, LeituraPainel } from './tipos';

/** Todos os carros prontos, na ordem da garagem. */
export const carros: readonly ItemGaragem[] = [{ ficha: hatch91, criar: criarHatch91 }];
