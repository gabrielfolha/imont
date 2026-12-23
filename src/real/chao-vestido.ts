import type { Material } from 'three';
import type { Texturas } from '../cenario/texturas';
import type { NomeMalha } from './malha';
import { criarAsfalto } from './material-asfalto';
import { criarCalcada } from './material-calcada';
import { criarGuia } from './material-guia';
import { criarTerreno } from './material-terreno';

/** Troca os materiais lisos do chão pelos que usam as fotos em camadas e o que vem no vértice. */
export function vestirChao(materiais: Record<NomeMalha, Material>, t: Texturas): void {
  materiais.asfalto = criarAsfalto(t);
  const remendo = (materiais.remendo = criarAsfalto(t));
  remendo.polygonOffset = true;
  remendo.polygonOffsetFactor = remendo.polygonOffsetUnits = -1;
  materiais.guia = materiais.sarjeta = materiais.saia = criarGuia(t);
  materiais.calcada = criarCalcada(t);
  materiais.grama = materiais.canteiro = materiais.terra = criarTerreno(t);
}
