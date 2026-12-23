import { Raycaster, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { pontas } from '../src/fisica/forma';
import { catalogo } from '../src/garagem/catalogo';
import { GuiasRe } from '../src/jogo/guias-re';
import { naImagem } from '../src/tela/lente-re';
import { olhoDaRe } from '../src/tela/olho-da-re';

const graus = (r: number) => (r * 180) / Math.PI;

describe('câmera de ré em cada carro', () => {
  it.each(catalogo.map((c) => [c.id, c] as const))('%s: fica fora da lataria, vê a beirada do para-choque embaixo e as guias inteiras', async (id, item) => {
    const { ficha, criar } = await item.carregar();
    const modelo = criar(ficha);
    const t = performance.now();
    const { onde, inclinacao, comeca } = olhoDaRe(modelo, ficha);
    const levou = performance.now() - t;
    const { traseira } = pontas(ficha);
    const [s, c] = [Math.sin(inclinacao), Math.cos(inclinacao)];
    const ver = (x: number, y: number, z: number) => naImagem([x, (onde.z - z) * s + (y - onde.y) * c, (onde.z - z) * c - (y - onde.y) * s]);
    // de fora para dentro, a primeira coisa que se acha atrás da câmera é a lataria: nada na frente da lente
    const raio = new Raycaster(new Vector3(0.013, onde.y, traseira - 1), new Vector3(0, 0, 1));
    const lataria = raio.intersectObject(modelo.grupo).filter((h) => h.object.visible)[0]!;
    // o pedaço mais alto do carro que ainda aparece, descendo do horizonte para o para-choque
    let beirada = -1;
    for (let a = 0.6; a < Math.PI / 2; a += 0.004) {
      const olhar = new Raycaster(onde.clone().setX(0.013), new Vector3(0, -Math.sin(a), -Math.cos(a)), 0.02, onde.y / Math.sin(a) - 0.03);
      const h = olhar.intersectObject(modelo.grupo)[0];
      if (!h) continue;
      beirada = ver(0, h.point.y, h.point.z)[1];
      break;
    }
    const guias = new GuiasRe(ficha);
    const [perto, longe] = [guias.ponto(1, comeca), guias.ponto(1, 3)].map(([x, z]) => ver(x, 0, z)) as [[number, number], [number, number]];
    console.log(`${id}: altura ${onde.y.toFixed(2)} m, ${((onde.z - traseira) * 100).toFixed(0)} cm para dentro da ponta, ${graus(inclinacao).toFixed(0)} graus, para-choque em ${beirada.toFixed(2)}, chão a partir de ${comeca.toFixed(2)} m, guia de (${perto.map((n) => n.toFixed(2))}) a (${longe.map((n) => n.toFixed(2))}), ${levou.toFixed(0)} ms`);
    expect(lataria.point.z).toBeGreaterThan(onde.z);
    expect(beirada, 'beirada do para-choque').toBeGreaterThan(-1);
    expect(beirada).toBeLessThan(-0.45);
    expect(Math.abs(perto[0])).toBeLessThan(1);
    expect(perto[1]).toBeGreaterThan(-1);
    expect(longe[1]).toBeLessThan(0.9);
  });
});
