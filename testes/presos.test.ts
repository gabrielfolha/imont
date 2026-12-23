import { describe, expect, it } from 'vitest';
import { catalogo } from '../src/garagem/catalogo';
import { TURNOS } from '../src/jogo/turno/escala';
import { cabeNaVaga } from '../src/jogo/turno/patio';
import { naFrenteDe } from '../src/jogo/turno/presos';
import { doDono } from '../src/jogo/turno/rotulo';
import { Turno } from '../src/jogo/turno/turno';
import { VAGAS, centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { naFrente } from './rota-turno';

const GARAGEM = catalogo.map((c) => c.ficha);
const ids = (l: readonly { id: string }[]) => l.map((c) => c.id).sort();
const parados = (t: Turno) => t.carros.flatMap((c) => (c.pose ? [{ id: c.id, ficha: c.ficha, pose: c.pose }] : []));

describe('quem está na frente de quem', () => {
  it.each(GARAGEM.map((f) => [f.id, f] as const))('com %s em todas as vagas, só prende quem está na saída da vaga', (_id, ficha) => {
    const cheio = VAGAS.filter((v) => cabeNaVaga(ficha, v)).map(({ id, vaga }) => ({ id, ficha, pose: centrado(vaga, ficha) }));
    for (const c of cheio) {
      const na = VAGAS.filter((v) => v.prende.includes(c.id) && cabeNaVaga(ficha, v));
      expect([c.id, ids(naFrenteDe(c, cheio.filter((o) => o !== c)))]).toEqual([c.id, ids(na)]);
    }
  });

  it.each(TURNOS.flatMap((t) => t.jantares.filter((j) => j.chega === null).map((j) => [t.id, j.carro, t] as const)))('%s, %s: é quem o planejador manda tirar', (_id, quem, escala) => {
    const t = new Turno(escala, GARAGEM);
    const todos = parados(t);
    const pedido = todos.find((c) => c.id === quem)!;
    expect(ids(naFrenteDe(pedido, todos.filter((c) => c !== pedido)))).toEqual([...naFrente(t, t.carro(quem))!].sort());
  });

  it('vê também o carro largado torto no corredor, e não o que está no outro andar', () => {
    const [ficha] = GARAGEM as [(typeof GARAGEM)[0]];
    const dentro = { ficha, pose: centrado(vagaDe('13').vaga, ficha) };
    const { x, z } = vagaDe('13').vaga;
    const torto = { ficha, pose: { x: x + 1.2, z: z - 5, rumo: 1.9 } };
    expect(naFrenteDe(dentro, [torto])).toEqual([torto]);
    expect(naFrenteDe(dentro, [{ ficha, pose: { ...torto.pose, y: 2.75 } }])).toEqual([]);
    expect(naFrenteDe(torto, [dentro])).toEqual([]);
  });

  it('fala o nome do dono do jeito que se fala', () => {
    expect(['Seu Osvaldo', 'Rita do 302', 'Dra. Célia', 'O cozinheiro', 'A gerente', 'Mesa 4', 'Bodas de prata', 'Tio Ademir'].map(doDono)).toEqual([
      'do Seu Osvaldo', 'da Rita do 302', 'da Dra. Célia', 'do cozinheiro', 'da gerente', 'da Mesa 4', 'das Bodas de prata', 'do Tio Ademir',
    ]);
  });
});
