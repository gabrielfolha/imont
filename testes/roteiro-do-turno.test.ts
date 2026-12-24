import { afterEach, expect, it, vi } from 'vitest';
import { catalogo } from '../src/garagem/catalogo';
import { abrir, escalaDe } from './apoio-turno';
import { paginaDeMentira } from './pagina-de-mentira';

/*
 * O roteiro do navegador joga o turno por nomes de dentro do jogo, em código que o compilador não confere: quando o turno muda,
 * só se descobriria na fila do navegador. Aqui ele roda igual, contra a mesma física, com página, teclado e pessoa de mentira.
 */
const { umTurno } = await import(new URL('../ferramentas/roteiros-turno.mjs', import.meta.url).href);

afterEach(() => vi.unstubAllGlobals());

it('o roteiro faz o primeiro turno inteiro: guarda os três que chegam, devolve os quatro e não raspa em ninguém', async () => {
  const { plantao, p, t, fim } = await abrir(escalaDe('primeiro-cliente'), catalogo.map((c) => c.ficha));
  const { pagina, teclas, jogo } = paginaDeMentira({ p, plantao, assumir: (c) => p.assumir(c), acabou: () => fim.length > 0 });
  const fotos: string[] = [];
  await umTurno({ pagina, foto: async (nome: string) => void fotos.push(nome), nome: 'ensaio' });
  // na calmaria uma das mesas pode pedir a conta também: mais uma devolução, com dois F
  const mesas = t.visitas.length - 4;
  expect([jogo.tela, t.visitas.every((v) => v.fase === 'foi'), t.toques]).toEqual(['resultado', true, 0]);
  expect(mesas).toBeLessThanOrEqual(2);
  expect(teclas.filter((k) => k === 'KeyF').length).toBe(14 + 2 * mesas);
  expect(t.ganho).toBeGreaterThan(20);
  expect(fotos.at(-1)).toMatch(/-fim$/);
}, 180_000);
