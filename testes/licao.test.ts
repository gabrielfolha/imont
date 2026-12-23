import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Partida } from '../src/jogo/partida';
import { LicaoRe } from '../src/tela/licao';

const partida = (freio: number, velocidade = 0) => ({ pedais: { freio: { valor: freio } }, carro: { velocidade } }) as unknown as Partida;

describe('dica da ré', () => {
  beforeEach(() => {
    const guardado = new Map<string, string>();
    vi.stubGlobal('localStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v) });
    return () => vi.unstubAllGlobals();
  });

  /** Uma sessão: abre o jogo e pisa no S parado três vezes. */
  const sessao = (antes?: (l: LicaoRe) => void): string[] => {
    const avisos: string[] = [];
    const l = new LicaoRe((t) => t && avisos.push(t));
    antes?.(l);
    l.comecou();
    for (let i = 0; i < 3; i++) {
      l.olhar(partida(0), 1);
      l.olhar(partida(1), 1);
    }
    return avisos;
  };

  it('aparece duas vezes na vida, contando as outras visitas', () => {
    expect(sessao()).toHaveLength(2);
    expect(sessao()).toHaveLength(0);
  });

  it('some de vez para quem já engatou a ré, nesta versão ou na anterior', () => {
    sessao((l) => l.aprendeu());
    expect(sessao()).toHaveLength(0);
    localStorage.setItem('imont.sabe.re', 'true');
    expect(sessao()).toHaveLength(0);
  });

  it('a pé não aparece, nem quando ele volta com o pé no freio', () => {
    const avisos: string[] = [];
    const l = new LicaoRe((t) => avisos.push(t));
    l.olhar(partida(0), 1);
    l.saiu();
    l.olhar(partida(1), 1);
    expect(avisos).toHaveLength(0);
  });
});
