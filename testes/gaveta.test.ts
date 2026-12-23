import { describe, expect, it } from 'vitest';
import { Gaveta } from '../src/jogo/gaveta';
import { limparOnde } from '../src/jogo/onde';

const armazem = (inicio: Record<string, string> = {}) => {
  const m = new Map(Object.entries(inicio));
  return { m, getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};

describe('gaveta', () => {
  it('guarda tudo numa chave só, cada um na sua parte', () => {
    const a = armazem();
    const g = new Gaveta(() => a);
    g.gravar('imont.opcoes', { som: false });
    g.gravar('lugar', { x: 1 });
    expect([...a.m.keys()]).toEqual(['imont']);
    expect(new Gaveta(() => a).ler('opcoes')).toEqual({ som: false });
    expect(g.ler('nada')).toBeNull();
  });

  it('traz as chaves soltas das versões antigas e as tira do navegador', () => {
    const a = armazem({ 'imont.ajustes': '{"giroVolante":800}', 'imont.garagem': 'estragado{', 'imont.sabe.re': 'true', outra: '1' });
    const g = new Gaveta(() => a);
    expect(g.ler('imont.ajustes')).toEqual({ giroVolante: 800 });
    expect(g.ler('imont.sabe.re')).toBe(true);
    expect(g.ler('imont.garagem')).toBeNull();
    expect(a.m.has('imont.ajustes')).toBe(false);
    expect(a.m.get('outra')).toBe('1');
  });

  it('não perde o que outra aba guardou', () => {
    const a = armazem();
    const [uma, outra] = [new Gaveta(() => a), new Gaveta(() => a)];
    uma.gravar('opcoes', 1);
    outra.gravar('garagem', 2);
    uma.gravar('opcoes', 3);
    expect(JSON.parse(a.m.get('imont')!)).toEqual({ opcoes: 3, garagem: 2 });
  });

  it('sem armazenamento, ou com ele cheio, lembra até fechar a página', () => {
    const cheio = { getItem: () => null, setItem: () => { throw new Error('cheio'); }, removeItem: () => undefined };
    for (const guarda of [() => null, () => cheio]) {
      const g = new Gaveta(guarda);
      g.gravar('opcoes', { som: true });
      expect(g.ler('opcoes')).toEqual({ som: true });
    }
  });

  it('começar do zero apaga só a vida, e nada que ficou na memória volta para lá', () => {
    const a = armazem();
    const g = new Gaveta(() => a);
    g.gravar('historia', { dia: 4 });
    g.gravar('opcoes', { som: true });
    g.esquecer('historia', 'lugar');
    g.gravar('historia', { dia: 4 });
    expect(JSON.parse(a.m.get('imont')!)).toEqual({ opcoes: { som: true } });
  });

  it('serve a quem lê e escreve texto por conta própria', () => {
    const g = new Gaveta(() => armazem());
    expect(g.comoArmazenamento.getItem('imont.historia')).toBeNull();
    g.comoArmazenamento.setItem('imont.historia', '{"dinheiro":60}');
    expect(g.ler('historia')).toEqual({ dinheiro: 60 });
    expect(JSON.parse(g.comoArmazenamento.getItem('imont.historia')!)).toEqual({ dinheiro: 60 });
  });

  it('um lugar estragado não vale', () => {
    expect(limparOnde({ x: 1, y: 2, z: 3, rumo: 0 })).toEqual({ x: 1, y: 2, z: 3, rumo: 0 });
    for (const ruim of [null, 3, {}, { x: 1, y: 2, z: 3 }, { x: 1, y: 'a', z: 3, rumo: 0 }, { x: NaN, y: 2, z: 3, rumo: 0 }]) expect(limparOnde(ruim)).toBeNull();
  });
});
