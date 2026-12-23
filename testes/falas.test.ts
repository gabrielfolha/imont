import { describe, expect, it } from 'vitest';
import { sorteio } from '../src/cenario/ruido';
import { Baralho, FALAS, type Memoria, type Ocasiao, naHora } from '../src/pessoas/falas';
import { CLIENTE } from '../src/pessoas/falas/cliente';

const ocasioes = Object.keys(FALAS) as Ocasiao[];

describe('falas', () => {
  it('cada situação do cliente tem pelo menos 40, todas curtas e diferentes', () => {
    for (const o of Object.keys(CLIENTE) as Ocasiao[]) expect(FALAS[o].length, o).toBeGreaterThanOrEqual(40);
    for (const o of ocasioes) {
      expect(new Set(FALAS[o]).size, o).toBe(FALAS[o].length);
      for (const f of FALAS[o]) expect(f.length, f).toBeLessThanOrEqual(50);
    }
  });

  it('só repete depois de dizer todas, e nunca a mesma duas vezes seguidas', () => {
    const [b, sorte] = [new Baralho(), sorteio(3)];
    for (const o of ocasioes) {
      const n = FALAS[o].length;
      const ditas = Array.from({ length: n * 3 }, () => b.tirar(o, sorte));
      expect(new Set(ditas.slice(0, n)).size, o).toBe(n);
      ditas.forEach((f, i) => i && expect(f).not.toBe(ditas[i - 1]));
    }
  });

  it('ninguém dá boa-noite com o sol alto, nem fala da noite de dia', () => {
    const [manha, tarde, noite] = [9, 14.5, 20].map((h) => (f: string) => naHora(f, h * 60)) as [(f: string) => string, (f: string) => string, (f: string) => string];
    expect([manha('Boa noite! Fome é o que não falta.'), tarde('Obrigado, craque! Boa noite!'), noite('Boa noite, chefe!')]).toEqual(['Bom dia! Fome é o que não falta.', 'Obrigado, craque! Boa tarde!', 'Boa noite, chefe!']);
    for (const o of ocasioes) for (const f of FALAS[o]) for (const deDia of [manha, tarde]) expect(deDia(f), f).not.toMatch(/\bnoite\b/i);
  });

  it('outra partida continua o baralho de onde parou', () => {
    let guardado = '';
    const m: Memoria = { ler: () => (guardado ? JSON.parse(guardado) : null), gravar: (d) => void (guardado = JSON.stringify(d)) };
    const antes = new Baralho();
    antes.lembrar(m);
    const ditas = Array.from({ length: 20 }, () => antes.tirar('demora', () => 0));
    const depois = new Baralho();
    depois.lembrar(m);
    for (let i = 0; i < FALAS.demora.length - 20; i++) expect(ditas).not.toContain(depois.tirar('demora', () => 0));
    // o que estiver estragado na memória não atrapalha
    guardado = '{"demora":[999,"x",3],"nada":[1],"espera":7}';
    depois.lembrar(m);
    expect(FALAS.demora).toContain(depois.tirar('demora', () => 0.5));
  });
});
