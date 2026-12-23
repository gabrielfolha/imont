import type { Material } from 'three';
import { assentar } from '../src/casa/assentar';
import { Claridade, Vidro } from '../src/casa/claridade';
import { sobrado } from '../src/casa/sobrado';
import { CLASSES } from '../src/cenario/camadas';
import type { MateriaisMalha } from '../src/cenario/malha';
import { criarMestre } from '../src/cenario/superficie';
import type { Texturas } from '../src/cenario/texturas';
import type { Remendos } from './apoio-remendos';

export default {
  arquivos: {
    // o de dentro de casa veste o da rua e troca trechos dele
    'src/casa/claridade.ts': () => {
      const mestre = criarMestre({} as Texturas);
      const { grosso, tinta } = new Claridade(assentar(sobrado), Object.fromEntries(CLASSES.map((c) => [c, mestre])) as unknown as MateriaisMalha).materiais;
      return [grosso, tinta, new Vidro({ opaco: 0.4, brilho: 0.2 }, { opaco: 0.1, brilho: 0 }, '#ffffff').material] as Material[];
    },
  },
} satisfies Remendos;
