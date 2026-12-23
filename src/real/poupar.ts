import type { Material, Scene } from 'three';
import type { MateriaisMalha } from '../cenario/malha';
import type { MateriaisColados } from '../marcos';
import type { NomeMalha } from './malha';

/**
 * O mesmo quadro desenha a rua até quatro vezes: na tela, em um ou dois espelhos e na câmera de ré. O que custa é a
 * quantidade de peças, e aqui fica o que só a primeira vez precisa fazer.
 */
export class VariasVistas {
  /** O que ninguém nota numa imagem de um palmo. Nada disto faz sombra, que é a mesma para todas as vistas. */
  private readonly miudezas: readonly Material[];

  constructor(private readonly cena: Scene, daRua: Record<NomeMalha, Material>, unicos: MateriaisMalha, colados: MateriaisColados) {
    this.miudezas = [daRua.remendo, daRua.tampa, unicos.escrito, unicos.caidas, colados.letras];
    // a cena nunca sai do lugar: sem isto ela manda todo mundo refazer a posição a cada vista
    cena.matrixAutoUpdate = false;
  }

  /** Acerta a posição de tudo uma vez só e desenha as vistas pequenas; a da tela vem depois, na mesma chamada. */
  desenhar(pequenas: () => void, tela: () => void): void {
    this.cena.updateMatrixWorld();
    this.cena.matrixWorldAutoUpdate = false;
    for (const m of this.miudezas) m.visible = false;
    pequenas();
    for (const m of this.miudezas) m.visible = true;
    tela();
    this.cena.matrixWorldAutoUpdate = true;
  }
}
