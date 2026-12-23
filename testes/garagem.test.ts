import { describe, expect, it } from 'vitest';
import { carros, lumiar4, rodas } from '../src/carros';
import { type Conjunto, conjuntos } from '../src/carros/conjuntos';
import { catalogo, montarCatalogo } from '../src/garagem/catalogo';
import { montarCarro, vestir } from '../src/garagem/modelos';
import { CORES, limparVisuais } from '../src/garagem/visual';

describe('catálogo da garagem', () => {
  const ficha = { ...lumiar4, id: 'novo', nome: 'Carro novo' };
  let baixou = 0;
  const modulo = async () => (baixou++, { ficha, criar: carros[0]!.criar });

  it('uma pasta nova vira carro, com nome e medidas antes de baixar, e só baixa quando é escolhida', async () => {
    const lista = montarCatalogo(carros, { '../carros/novo/index.ts': modulo, '../carros/lumiar4/index.ts': modulo }, { '../carros/novo/ficha.ts': { ficha } });
    expect(lista.map((c) => c.id)).toEqual([...carros.map((c) => c.ficha.id), 'novo']);
    const novo = lista.at(-1)!;
    expect([novo.nome, novo.ficha, baixou]).toEqual(['Carro novo', ficha, 0]);
    expect((await novo.carregar()).criar).toBe(carros[0]!.criar);
    expect(baixou).toBe(1);
  });

  it('carro em obra, sem ficha.ts, não aparece', () => {
    expect(montarCatalogo([], { '../carros/novo/index.ts': modulo }, {})).toEqual([]);
  });

  it('nenhum carro repetido, e o primeiro é o que abre o jogo', () => {
    expect(new Set(catalogo.map((c) => c.id)).size).toBe(catalogo.length);
    expect(catalogo[0]!.id).toBe('lumiar4');
    expect(catalogo.some((c) => c.id === 'onibus')).toBe(false);
  });
});

describe('visual', () => {
  it('escolha estragada ou de peça que não existe mais volta ao de fábrica', () => {
    expect(limparVisuais({ a: { cor: 'azul', acabamento: 'cromado', roda: 'quadrada' }, b: { cor: '#15305e', roda: rodas[0]!.id }, c: null })).toEqual({ a: {}, b: { cor: '#15305e', roda: rodas[0]!.id } });
    expect(limparVisuais('lixo')).toEqual({});
    expect(new Set(CORES.map((c) => c.cor)).size).toBe(CORES.length);
  });

  it.each(catalogo.map((c) => [c.id, c] as const))('%s: vem com o seu conjunto e a sua roda, veste e volta exatamente ao de fábrica', async (id, escolhido) => {
    const item = await escolhido.carregar();
    expect(item.ficha).toBe(escolhido.ficha);
    const conjunto = (conjuntos as Record<string, Conjunto | undefined>)[id];
    if (conjunto) expect(item.ficha).toMatchObject(conjunto);
    else expect(carros).toContain(item);
    const c = montarCarro(item);
    expect(rodas.map((r) => r.id)).toContain(c.fabrica.roda);
    const pintura = () => (c.modelo.grupo.getObjectByName('pintura') as unknown as { material: { color: { getHexString(): string }; clearcoat: number; metalness: number } }).material;
    const roda = () => (c.modelo.rodas.de.children[0] as unknown as { geometry: object }).geometry;
    const ler = () => { const { color, clearcoat, metalness } = pintura(); return [color.getHexString(), clearcoat, metalness]; };
    const [antes, g] = [ler(), roda()];
    vestir(c, { cor: '#e0a70f', acabamento: 'fosco', roda: rodas.find((r) => r.id !== c.fabrica.roda)!.id });
    expect(pintura().color.getHexString()).toBe('e0a70f');
    expect(pintura().clearcoat).toBe(0);
    expect(roda()).not.toBe(g);
    vestir(c);
    expect(ler()).toEqual(antes);
    expect(roda()).toBe(g);
  });
});
