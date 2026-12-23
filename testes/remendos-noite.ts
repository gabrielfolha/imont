import { ensinarNoite } from '../src/noite/mapa-de-luz';
import type { Remendos } from './apoio-remendos';

/** A noite não tem material próprio que remende: ela muda o texto padrão, e todos os outros são montados de novo por cima. */
export default { arquivos: {}, liga: ensinarNoite } satisfies Remendos;
