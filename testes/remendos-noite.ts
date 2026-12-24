import { MeshStandardMaterial } from 'three';
import { ensinarNoite } from '../src/noite/mapa-de-luz';
import { comSalao } from '../src/noite/salao';
import type { Remendos } from './apoio-remendos';

/** Além do salão atrás do vidro, a noite muda o texto padrão, e todos os outros materiais são montados de novo por cima. */
export default { arquivos: { 'src/noite/salao.ts': () => [comSalao(new MeshStandardMaterial())] }, liga: ensinarNoite } satisfies Remendos;
