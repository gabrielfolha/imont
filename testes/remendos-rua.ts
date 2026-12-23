import { MeshPhysicalMaterial, type Texture } from 'three';
import { materialDeLonge } from '../src/carros/longe/material';
import { pinturaOnibus } from '../src/carros/onibus/materiais';
import { tuboRuim } from '../src/cenario/garagem/instalacoes';
import { materialDosSinais } from '../src/cenario/garagem/sinais';
import { pouparLampadas } from '../src/cenario/luzes';
import { criarFolhagem } from '../src/cenario/plantas/folhagem';
import { criarMestre, criarVidro } from '../src/cenario/superficie';
import type { Texturas } from '../src/cenario/texturas';
import { criarMateriaisMarcos } from '../src/marcos/materiais';
import { criarMaterialPessoa } from '../src/pessoas/material';
import { criarAsfalto } from '../src/real/material-asfalto';
import { criarCalcada } from '../src/real/material-calcada';
import { criarGuia } from '../src/real/material-guia';
import { criarTerreno } from '../src/real/material-terreno';
import { criarMateriaisReais } from '../src/real/materiais-reais';
import { lente } from '../src/transito/lote';
import { materialDasLuzes } from '../src/transito/semaforo3d';
import type { Remendos } from './apoio-remendos';

/** As fotos não mudam o texto: só ocupam o lugar delas. */
const fotos = {} as Texturas;

export default {
  arquivos: {
    'src/carros/longe/material.ts': () => [materialDeLonge()],
    'src/carros/onibus/materiais.ts': () => [pinturaOnibus()],
    'src/cenario/garagem/instalacoes.ts': () => [tuboRuim()],
    'src/cenario/garagem/sinais.ts': () => [materialDosSinais()],
    'src/cenario/plantas/folhagem.ts': () => [criarFolhagem({} as Texture)],
    'src/cenario/superficie.ts': () => [criarMestre(fotos), criarVidro()],
    'src/marcos/materiais.ts': () => {
      const { letras, vitrine, folha, janelas } = criarMateriaisMarcos();
      return [letras, vitrine, folha, janelas];
    },
    'src/pessoas/material.ts': () => [criarMaterialPessoa(true), criarMaterialPessoa(false)],
    'src/real/material-asfalto.ts': () => [criarAsfalto(fotos)],
    'src/real/material-calcada.ts': () => [criarCalcada(fotos)],
    'src/real/material-guia.ts': () => [criarGuia(fotos)],
    'src/real/material-terreno.ts': () => [criarTerreno(fotos)],
    'src/real/materiais-reais.ts': () => Object.values(criarMateriaisReais()),
    'src/transito/lote.ts': () => [lente(new MeshPhysicalMaterial(), 'lente')],
    'src/transito/semaforo3d.ts': () => [materialDasLuzes()],
  },
  liga: pouparLampadas,
} satisfies Remendos;
