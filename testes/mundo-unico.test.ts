import { describe, expect, it } from 'vitest';
import { carroDe } from '../src/garagem/catalogo';
import { lerVisuais } from '../src/garagem/visual';
import { cadernoNovo, lerCaderno, salvarCaderno } from '../src/historia/caderno';
import { lerAjustes, lerOpcoes, salvarOpcoes } from '../src/jogo/ajustes';
import { lerOnde, salvarOnde } from '../src/jogo/onde';
import { Posses } from '../src/jogo/posses';
import { Progresso } from '../src/jogo/progresso';
import { abreOMundo } from '../src/mundo-unico';

describe('o endereço do jogo', () => {
  it('sem nada, abre o mundo único, e um link de fora com sobras também', () => {
    for (const busca of ['', '?', '?mundo', '?mundo&x=3&z=4', '?utm_source=zap']) expect(abreOMundo(busca), busca).toBe(true);
  });

  it('a cidade sem história, o turno no mapa dele e as fases antigas só abrem a pedido', () => {
    for (const busca of ['?cidade', '?cidade&x=3&z=4', '?turno', '?fases']) expect(abreOMundo(busca), busca).toBe(false);
  });
});

describe('quem já jogava antes do mundo único', () => {
  // o que a versão das fases deixava no navegador, com o câmbio do jeito antigo
  const velho = {
    progresso: { reta: 3, baliza: 2, ladeira: 1 }, opcoes: { cambio: 'manual', direcao: 'trackpad', som: false, ajuda: 'completa', carro: 'hatch91' },
    ajustes: { giroVolante: 800, forcaFreio: 1.2 }, garagem: { hatch91: { cor: '#335577' } }, 'sabe.re': { visto: 2 }, 'sabe.olhar': 1, lugar: { x: 10, y: 3, z: 20, rumo: 1 },
  };
  const guardado = new Map([['imont', JSON.stringify(velho)]]);
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true, value: { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) },
  });
  const agora = () => JSON.parse(guardado.get('imont')!) as Record<string, unknown>;

  it('abre com as escolhas dele e no primeiro dia da vida', () => {
    expect(lerOpcoes()).toMatchObject({ caixa: 'manual', direcao: 'trackpad', som: false, ajuda: 'completa', carro: 'hatch91' });
    expect(lerAjustes()).toMatchObject({ giroVolante: 800, forcaFreio: 1.2 });
    expect(lerVisuais().hatch91?.cor).toBe('#335577');
    expect(lerOnde()).toEqual(velho.lugar);
    expect(lerCaderno()).toEqual(cadernoNovo());
  });

  it('jogar a vida nova não apaga as estrelas das fases', () => {
    salvarOpcoes({ ...lerOpcoes(), caixa: 'carro' });
    salvarOnde({ x: 1, y: 2, z: 3, rumo: 0 });
    salvarCaderno({ ...cadernoNovo(), dinheiro: 90 });
    const { historia, opcoes: _, lugar: __, ...resto } = agora();
    const { opcoes: ___, lugar: ____, ...antes } = velho;
    expect(resto).toEqual(antes);
    expect(historia).toMatchObject({ dinheiro: 90 });
    const p = new Progresso();
    expect(['reta', 'baliza', 'ladeira', 'nenhuma'].map((f) => p.estrelas(f))).toEqual([3, 2, 1, 0]);
  });

  it('o menu mostra o dinheiro com que ele começa a jogar, e quem já tinha dinheiro no bolso o traz', () => {
    const guarda = (partes: Record<string, unknown>) => ({ getItem: (k: string) => (k in partes ? JSON.stringify(partes[k]) : null) });
    expect(lerCaderno(guarda({})).dinheiro).toBe(150);
    expect(lerCaderno(guarda({})).dinheiro).toBe(new Posses().dinheiro);
    expect(lerCaderno(guarda({ 'imont.posses': { dinheiro: 320.5, carros: {} } })).dinheiro).toBe(320.5);
    expect(lerCaderno(guarda({ 'imont.posses': { dinheiro: 320.5 }, 'imont.historia': { v: 1, dinheiro: 12 } })).dinheiro).toBe(12);
  });

  it('um carro que saiu da garagem vira o primeiro dela', () => {
    expect(carroDe('nao-existe').ficha.id).toBe(carroDe('').ficha.id);
  });
});
