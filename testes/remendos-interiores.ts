import type { Material } from 'three';
import { CLASSES } from '../src/cenario/camadas';
import type { MateriaisMalha } from '../src/cenario/malha';
import { criarMestre } from '../src/cenario/superficie';
import type { Texturas } from '../src/cenario/texturas';
import { Furos } from '../src/interiores/furos';
import { LuzDeDentro } from '../src/interiores/luz';
import type { Remendos } from './apoio-remendos';

const daRua = (): MateriaisMalha => {
  const mestre = criarMestre({} as Texturas);
  return Object.fromEntries(CLASSES.map((c) => [c, mestre])) as unknown as MateriaisMalha;
};

export default {
  arquivos: {
    // o prédio da rua, sem o que cai dentro do interior montado
    'src/interiores/furos.ts': () => {
      const mestre = criarMestre({} as Texturas);
      return [...new Furos([mestre]).pares].map(([, furado]) => furado) as Material[];
    },
    // o de dentro veste o da rua e troca trechos dele
    'src/interiores/luz.ts': () => {
      const { paredes, tinta } = new LuzDeDentro(daRua());
      return [paredes, tinta] as Material[];
    },
  },
} satisfies Remendos;
