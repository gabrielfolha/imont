import { describe, expect, it } from 'vitest';
import { carros, lumiar4, rodas } from '../src/carros';
import { conjuntos } from '../src/carros/conjuntos';
import { catalogo, montarCatalogo } from '../src/garagem/catalogo';
import { montarCarro, vestir } from '../src/garagem/modelos';
import { CORES, limparVisuais } from '../src/garagem/visual';

describe('catálogo da garagem', () => {
  const ficha = { ...lumiar4, id: 'tufao', nome: 'Tufão' };
  let baixou = 0;
  const modulo = async () => (baixou++, { ficha, criar: carros[0]!.criar });

  it('uma pasta nova vira carro, com o conjunto do mesmo id, e só baixa quando é escolhida', async () => {
    const lista = montarCatalogo(carros, { '../carros/tufao/index.ts': modulo, '../carros/lumiar4/index.ts': modulo }, { '../carros/tufao/ficha.ts': { tufao: ficha } });
    expect(lista.map((c) => c.id)).toEqual([...carros.map((c) => c.ficha.id), 'tufao']);
    const novo = lista.at(-1)!;
    expect([novo.nome, novo.ficha.tracao, baixou]).toEqual(['Tufão', 'integral', 0]);
    const { ficha: f } = await novo.carregar();
    expect(f.motor).toEqual(conjuntos.tufao.motor);
    expect(f.transmissao.reduzida).toBeGreaterThan(1);
    expect(baixou).toBe(1);
  });

  it('carro em obra, sem ficha.ts, e ônibus não aparecem', () => {
    expect(montarCatalogo([], { '../carros/tufao/index.ts': modulo, '../carros/onibus/index.ts': modulo }, { '../carros/onibus/ficha.ts': { f: { ...ficha, id: 'onibus' } } })).toEqual([]);
  });

  it('nenhum carro repetido, e o primeiro é o que abre o jogo', () => {
    expect(new Set(catalogo.map((c) => c.id)).size).toBe(catalogo.length);
    expect(catalogo[0]!.id).toBe('lumiar4');
    expect(catalogo.map((c) => c.id)).toEqual(expect.arrayContaining(['quadradinho', 'carreto', 'tufao', 'cerrado', 'norte', 'major', 'sterna', 'vertice', 'picolo']));
  });
});

describe('visual', () => {
  it('escolha estragada ou de peça que não existe mais volta ao de fábrica', () => {
    expect(limparVisuais({ a: { cor: 'azul', acabamento: 'cromado', roda: 'quadrada' }, b: { cor: '#15305e', roda: rodas[0]!.id }, c: null })).toEqual({ a: {}, b: { cor: '#15305e', roda: rodas[0]!.id } });
    expect(limparVisuais('lixo')).toEqual({});
    expect(new Set(CORES.map((c) => c.cor)).size).toBe(CORES.length);
  });

  it.each(carros.map((c) => [c.ficha.id, c] as const))('%s: veste e volta exatamente ao de fábrica', (_id, item) => {
    const c = montarCarro(item);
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
