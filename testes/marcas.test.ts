import { describe, expect, it } from 'vitest';
import { Gaveta } from '../src/jogo/gaveta';
import { LIMITE, type Marca, Marcas } from '../src/real/marcas';

const armazem = () => {
  const m = new Map<string, string>();
  return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v), removeItem: (k: string) => void m.delete(k) };
};
/** Um navegador novo, que sempre devolve o mesmo armazém. */
const guarda = () => {
  const a = armazem();
  return () => a;
};
const marca = (muda: Partial<Marca> = {}): Marca => ({ x: 10.04, y: 2, z: -3.25, rumo: 90, olhar: 180.4, rua: 'Rua de Teste', carro: null, kmh: 0, dia: 2, minutos: 605, ...muda });

describe('lugares marcados', () => {
  it('continuam lá quando a página abre de novo, até limpar', () => {
    const a = armazem();
    const m = new Marcas(new Gaveta(() => a));
    expect(m.marcar(marca())).toBe(true);
    m.marcar(marca({ rua: '', carro: 'Hatch', kmh: 41.6 }));
    const depois = new Marcas(new Gaveta(() => a));
    expect(depois.lista).toEqual(m.lista);
    depois.limpar();
    expect(new Marcas(new Gaveta(() => a)).lista).toEqual([]);
  });

  it('o texto tem uma linha por lugar, com tudo que ajuda a achar', () => {
    const m = new Marcas(new Gaveta(guarda()));
    m.marcar(marca());
    m.marcar(marca({ rua: '', carro: 'Hatch', kmh: 41.6 }));
    expect(m.texto.split('\n')).toEqual([
      '1. Rua de Teste: x 10.0, y 2.0, z -3.3, rumo 90°, olhar 180°, a pé, 0 km/h, dia 2, 10:05',
      '2. Rua sem nome no mapa: x 10.0, y 2.0, z -3.3, rumo 90°, olhar 180°, Hatch, 42 km/h, dia 2, 10:05',
    ]);
  });

  it('cheia, avisa em vez de perder os antigos', () => {
    const m = new Marcas(new Gaveta(() => null));
    for (let i = 0; i < LIMITE; i++) expect(m.marcar(marca({ x: i }))).toBe(true);
    expect(m.marcar(marca({ x: 999 }))).toBe(false);
    expect(m.lista).toHaveLength(LIMITE);
    expect(m.lista[0]!.x).toBe(0);
  });

  it('dado estragado fica de fora', () => {
    const g = new Gaveta(guarda());
    g.gravar('marcas', [marca(), { x: 1 }, null, marca({ rumo: null as unknown as number })]);
    expect(new Marcas(g).lista).toEqual([marca()]);
  });
});
