import { describe, expect, it } from 'vitest';
import { type Aparencia, UNIFORMES } from '../src/pessoas/aparencia';
import { NA_LISTA, cabecaDe, doPovo, roupaDe } from '../src/pessoas/povo';
import { PASSO_RUA } from '../src/transito/transito';
import { TETO } from '../src/vida/lotacao';
import { cidadeViva } from './apoio-vida';

const TODOS = Array.from({ length: NA_LISTA.rua + TETO.gente }, (_, i) => doPovo(i));
const quantos = (l: readonly Aparencia[], f: (a: Aparencia) => boolean) => l.filter(f).length;
const repetidos = (l: readonly string[]) => l.filter((x, i) => l.indexOf(x) !== i);

describe('quem divide a calçada', () => {
  it('ninguém repete a cabeça nem a estampa de outro, nem as de quem trabalha de uniforme', () => {
    const todos = [...TODOS, UNIFORMES.manobrista, UNIFORMES.carteiro, UNIFORMES.gari];
    expect(repetidos(todos.map(roupaDe))).toEqual([]);
    expect(repetidos(todos.map(cabecaDe))).toEqual([]);
    expect(quantos(todos, (a) => cabecaDe(a) === 'careca')).toBeLessThan(2);
  });

  it('metade é mulher, em cada grupo e em qualquer trecho da lista, com idade e corpo variados', () => {
    for (let i = 0; i + 8 <= TODOS.length; i++) expect(quantos(TODOS.slice(i, i + 8), (a) => a.silhueta === 'f')).toBe(4);
    for (const silhueta of ['f', 'm'] as const) {
      const l = TODOS.filter((a) => a.silhueta === silhueta);
      for (const idade of ['jovem', 'adulto', 'idoso'] as const) expect(quantos(l, (a) => a.idade === idade) / l.length).toBeGreaterThan(0.15);
      expect(quantos(l, (a) => a.peso > 0.4) / l.length).toBeGreaterThan(0.15);
      expect(quantos(l, (a) => a.peso < -0.1) / l.length).toBeGreaterThan(0.15);
      expect(Math.max(...l.map((a) => a.altura)) - Math.min(...l.map((a) => a.altura))).toBeGreaterThan(0.1);
      // chapéu é a exceção
      expect(quantos(l, (a) => a.chapeu !== 'nenhum') / l.length).toBeLessThan(0.3);
    }
  });

  it('no centro, a menos de 25 m um do outro ninguém é parecido, e a calçada é meio a meio', () => {
    const { multidao, passo } = cidadeViva({ x: 5.5, z: 11, semente: 1 });
    let [vistas, mulheres, pares] = [0, 0, 0];
    const iguais = new Set<string>();
    for (let k = 0; k < 120 / PASSO_RUA; k++) {
      passo();
      if (k % Math.round(2 / PASSO_RUA)) continue;
      const naRua = multidao.pessoas.filter((p) => p.guia !== 'fora' && p.guia !== 'carro');
      vistas += naRua.length;
      mulheres += quantos(naRua.map((p) => p.aparencia), (a) => a.silhueta === 'f');
      naRua.forEach((p, i) => {
        for (const q of naRua.slice(i + 1)) {
          if (Math.hypot(p.x - q.x, p.z - q.z) > 25) continue;
          pares++;
          if (cabecaDe(p.aparencia) === cabecaDe(q.aparencia) || roupaDe(p.aparencia) === roupaDe(q.aparencia)) iguais.add(`${p.id} e ${q.id}`);
        }
      });
    }
    console.log('pares perto', pares, 'na rua em média', (vistas / 60).toFixed(1), 'mulheres', (mulheres / vistas).toFixed(2));
    expect(pares).toBeGreaterThan(500);
    expect([...iguais]).toEqual([]);
    expect(mulheres / vistas).toBeGreaterThan(0.42);
    expect(mulheres / vistas).toBeLessThan(0.58);
  }, 60_000);
});
