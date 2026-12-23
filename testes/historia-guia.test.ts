import { describe, expect, it } from 'vitest';
import { Guia } from '../src/historia/guia';
import { cidadeDaHistoria } from './apoio-historia';

const cidade = cidadeDaHistoria();
cidade.enderecos.usar(null);
const casa = cidade.casa();
const novo = () => new Guia(cidade, () => casa, () => []);

describe('o destino marcado no mapa', () => {
  it('marca o trabalho, encurta o caminho enquanto ele anda e desmarca quando ele chega na porta', () => {
    const g = novo();
    const mudou: (string | null)[] = [];
    g.aoMudar = (chegou) => void mudou.push(chegou?.id ?? null);
    const trabalho = g.pontos.find((p) => p.id === 'restaurante')!;
    expect(g.pontos.slice(0, 4).map((p) => p.id)).toEqual(['casa', 'restaurante', 'posto', 'mercado']);
    g.marcar(trabalho);
    g.passo(1, casa, false, 0);
    const inteira = g.rota;
    expect(inteira.length).toBeGreaterThan(20);
    const fim = inteira.at(-1)!;
    expect(Math.hypot(fim.x - trabalho.x, fim.z - trabalho.z)).toBeLessThan(12);
    const meio = inteira[Math.floor(inteira.length / 2)]!;
    g.passo(1, { ...meio, rumo: 0 }, false, 9);
    expect(g.rota.length).toBeLessThan(inteira.length * 0.6);
    expect(g.rota.at(-1)).toBe(fim);
    // passou na porta sem parar: continua marcado
    g.passo(1, { ...trabalho, rumo: 0 }, false, 9);
    expect(g.marcado).toBe(trabalho);
    g.passo(1, { ...trabalho, rumo: 0 }, true, 0);
    expect(g.marcado).toBeNull();
    expect(g.rota).toEqual([]);
    expect(mudou).toEqual([null, 'restaurante']);
  });

  it('quem sai do caminho ganha outro, e um ponto qualquer leva o nome da rua e o número', () => {
    const g = novo();
    const l = cidade.marco('banco');
    expect(g.marcarEm(l.x, l.z)).toBe(true);
    expect(g.marcado!.nome).toMatch(new RegExp(`^${l.rua}, \\d+$`));
    g.passo(1, casa, false, 5);
    const antes = g.rota;
    const outro = cidade.marco('escola');
    g.passo(1, outro, false, 5);
    expect(g.rota[0]).not.toEqual(antes[0]);
    expect(Math.hypot(g.rota[0]!.x - outro.x, g.rota[0]!.z - outro.z)).toBeLessThan(12);
    expect(g.marcarEm(1e5, 1e5)).toBe(false);
  });
});
