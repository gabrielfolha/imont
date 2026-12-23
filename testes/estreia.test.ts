import { BatchedMesh, BoxGeometry, BufferGeometry, Float32BufferAttribute, Group, Mesh, MeshBasicMaterial, Scene } from 'three';
import { describe, expect, it } from 'vitest';
import { estrear, umaDeCada } from '../src/tela/estreia';

const [lata, vidro] = [new MeshBasicMaterial(), new MeshBasicMaterial()];
const caixa = new BoxGeometry();

function rua(): { grupo: Group; malhas: Mesh[]; escondida: Mesh; lote: BatchedMesh } {
  const lote = new BatchedMesh(2, 100, 100, vidro);
  lote.addInstance(lote.addGeometry(caixa));
  const malhas: Mesh[] = [...Array.from({ length: 30 }, () => new Mesh(caixa, lata)), new Mesh(caixa, vidro), lote];
  const escondida = new Mesh(caixa, new MeshBasicMaterial());
  escondida.visible = false;
  malhas[3]!.frustumCulled = false;
  malhas[4]!.layers.set(2);
  return { grupo: new Group().add(...malhas, escondida), malhas, escondida, lote };
}

describe('a estreia de uma malha na tela', () => {
  it('conta cada jeito de pintar uma vez: outro material, um lote ou outros dados por ponto', () => {
    const { grupo } = rua();
    const lisa = new BufferGeometry().setAttribute('position', new Float32BufferAttribute(9, 3));
    grupo.add(new Mesh(lisa, lata));
    // lata, vidro, vidro em lote, a escondida e a lata sem normal
    expect(umaDeCada(grupo).length).toBe(5);
  });

  it('mostra tudo aos poucos lá embaixo, um jeito novo por quadro, e devolve cada coisa como estava', async () => {
    const { grupo, malhas, escondida, lote } = rua();
    const cena = new Scene();
    const entraram: number[] = [];
    let antes = 0;
    await estrear(cena, grupo, async () => {
      expect(grupo.parent).toBe(cena);
      expect(grupo.position.y).toBeLessThan(-1000);
      expect(lote.perObjectFrustumCulled).toBe(false);
      const agora = malhas.filter((m) => m.layers.mask !== 0);
      expect(agora.every((m) => !m.frustumCulled)).toBe(true);
      entraram.push(agora.length - antes);
      antes = agora.length;
    });
    expect(antes).toBe(malhas.length);
    expect(Math.max(...entraram)).toBeLessThanOrEqual(12);
    // o vidro solto e o lote são jeitos novos: nunca no mesmo quadro
    expect(entraram.filter((n) => n > 0).length).toBeGreaterThanOrEqual(4);
    expect(grupo.position.y).toBe(0);
    expect(malhas.map((m) => m.frustumCulled)).toEqual(malhas.map((_, i) => i !== 3));
    expect(malhas[4]!.layers.mask).toBe(4);
    expect(malhas[0]!.layers.mask).toBe(1);
    expect(lote.perObjectFrustumCulled).toBe(true);
    expect(escondida.layers.mask).toBe(1);
  });

  it('a sombra de um jeito novo entra um quadro depois dele, e no fim faz sombra quem fazia', async () => {
    const { grupo, malhas } = rua();
    const comSombra = [malhas[0]!, malhas[1]!, malhas[30]!];
    for (const m of comSombra) m.castShadow = true;
    const entrou = new Map<Mesh, { tela: number; sombra: number }>(comSombra.map((m) => [m, { tela: 0, sombra: 0 }]));
    let quadro = 0;
    await estrear(new Scene(), grupo, async () => {
      quadro++;
      for (const [m, q] of entrou) {
        if (m.layers.mask) q.tela ||= quadro;
        if (m.layers.mask && m.castShadow) q.sombra ||= quadro;
      }
    });
    // a lata e o vidro são os primeiros do seu jeito; a segunda lata já é conhecida
    for (const m of [malhas[0]!, malhas[30]!]) expect(entrou.get(m)!.sombra).toBe(entrou.get(m)!.tela + 1);
    expect(malhas.filter((m) => m.castShadow)).toEqual(comSombra);
  });
});
