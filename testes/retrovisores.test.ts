import { type PerspectiveCamera, Scene, Vector3, type WebGLRenderer } from 'three';
import { describe, expect, it } from 'vitest';
import { pontas } from '../src/fisica/forma';
import { catalogo } from '../src/garagem/catalogo';
import { BAIXAM, Retrovisores } from '../src/tela/retrovisores';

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

  it.each(catalogo.map((c) => [c.id, c] as const))('%s: de ré, quem está 3 m atrás segue inteiro no espelho direito, do para-choque ao farol', async (id, item) => {
    const { ficha, criar } = await item.carregar();
    const modelo = criar(ficha);
    const espelhos = new Retrovisores(modelo, ficha);
    let vistas: PerspectiveCamera[] = [];
    const placa = { setRenderTarget: () => undefined, render: (_: Scene, c: PerspectiveCamera) => void (c.updateMatrixWorld(), vistas.push(c.clone())) };
    const direito = () => {
      vistas = [];
      espelhos.desenhar(placa as unknown as WebGLRenderer, new Scene(), modelo, 3);
      return vistas[2]!;
    };
    const { traseira } = pontas(ficha);
    const altura = (y: number, c: PerspectiveCamera) => new Vector3(-ficha.largura / 2 - 0.9, y, traseira - 3).project(c).y;
    const antes = altura(0.5, direito());
    espelhos.engatar(true, true, 10);
    const [paraChoque, farol] = [altura(0.4, direito()), altura(0.8, direito())];
    expect(paraChoque).toBeGreaterThan(-1);
    expect(farol).toBeLessThan(0.95);
    // só os modernos baixam, e quem desligou nos ajustes não vê diferença
    expect(altura(0.5, direito()) - antes > 0.1).toBe(BAIXAM.has(id));
    espelhos.engatar(true, false, 10);
    expect(altura(0.5, direito())).toBeCloseTo(antes, 3);
  });
});
