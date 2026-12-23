import { type PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { pontas } from '../src/fisica/forma';
import { catalogo } from '../src/garagem/catalogo';
import { Retrovisores } from '../src/tela/retrovisores';

describe('retrovisores', () => {
  it.each(catalogo.map((c) => [c.id, c] as const))('%s: a lateral do próprio carro aparece na beira de dentro dos dois, com a rua e o horizonte', async (id, item) => {
    const { ficha, criar } = await item.carregar();
    const modelo = criar(ficha);
    modelo.grupo.updateMatrixWorld(true);
    const espelhos = new Retrovisores(modelo, ficha);
    const cameras: PerspectiveCamera[] = [];
    const placa = { setRenderTarget: () => undefined, render: (_: Scene, c: PerspectiveCamera) => void (c.updateMatrixWorld(), cameras.push(c.clone())) };
    espelhos.desenhar(placa as unknown as WebGLRenderer, new Scene(), modelo, 3);
    const [esquerdo, , direito] = cameras as [PerspectiveCamera, PerspectiveCamera, PerspectiveCamera];
    const { traseira } = pontas(ficha);
    const medidas = ([[esquerdo, 1], [direito, -1]] as const).map(([c, lado]) => {
      const quina = new Vector3((lado * ficha.largura) / 2, 0.7, traseira + 0.28).project(c);
      const longe = new Vector3(lado * 2, c.position.y, -150).project(c);
      return { daBeira: (1 + lado * quina.x) / 2, horizonte: longe.y };
    });
    console.log(`${id}: lataria até ${medidas.map((m) => `${(m.daBeira * 100).toFixed(0)}%`).join(' e ')} da largura, horizonte em ${medidas.map((m) => m.horizonte.toFixed(2)).join(' e ')}`);
    for (const { daBeira, horizonte } of medidas) {
      expect(daBeira).toBeGreaterThan(0.1);
      expect(daBeira).toBeLessThan(0.27);
      expect(horizonte).toBeGreaterThan(0.1);
      expect(horizonte).toBeLessThan(0.75);
    }
  });
});
