import { describe, expect, it } from 'vitest';
import type { FichaCarro } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import { type TurnoEscalado, TURNOS } from '../src/jogo/turno/escala';
import { carrosDaRua } from '../src/jogo/turno/frota';
import { cabeNaVaga, encostadas } from '../src/jogo/turno/patio';
import { noDesenho } from '../src/jogo/turno/sitio';
import { turnoSorteado } from '../src/jogo/turno/sorteado';
import { Turno } from '../src/jogo/turno/turno';
import { VAGAS, vagaDe } from '../src/lugares/restaurante/vagas';
import { cantosDo } from '../src/jogo/turno/lugar';
import { LOTE } from '../src/lugares/restaurante/medidas';

const GARAGEM = catalogo.map((c) => c.ficha);
const DIAS = Array.from({ length: 60 }, (_, i) => turnoSorteado(i + 6, 2000 + i));
const TODOS: readonly TurnoEscalado[] = [...TURNOS, ...DIAS];
const SOBRIAS = ['branco', 'prata', 'preto', 'cinza'];

const contar = (l: readonly string[]): [string, number][] => [...new Set(l)].map((k): [string, number] => [k, l.filter((v) => v === k).length / l.length]).sort((a, b) => b[1] - a[1]);
const porCento = (l: [string, number][]) => l.map(([k, p]) => `${k} ${(p * 100).toFixed(0)}%`).join(', ');

describe('os carros do estacionamento', () => {
  it('o ônibus não é carro de cliente, e todos os outros podem aparecer', () => {
    expect(GARAGEM.length).toBeGreaterThanOrEqual(12);
    const vistos = new Set(TODOS.flatMap((t) => new Turno(t, GARAGEM).carros.map((c) => c.ficha.id)));
    expect([...vistos].sort()).toEqual(GARAGEM.map((f) => f.id).sort());
    expect(vistos.has('onibus')).toBe(false);
  });

  it.each(TURNOS.map((t) => [t.id, t] as const))('%s: uma mistura de cidade do interior', (id, escala) => {
    const { carros } = new Turno(escala, GARAGEM);
    const [modelos, cores] = [contar(carros.map((c) => c.ficha.id)), contar(carros.map((c) => c.cor.nome))];
    console.log(`${id}, ${carros.length} carros: ${porCento(modelos)}; ${porCento(cores)}`);
    const parte = (l: [string, number][], ...ids: string[]) => l.filter(([k]) => ids.includes(k)).reduce((s, [, p]) => s + p, 0);
    expect(modelos.length).toBeGreaterThanOrEqual(9);
    expect(modelos[0]![1]).toBeLessThan(0.25);
    expect(parte(modelos, 'hatch91')).toBeLessThanOrEqual(0.15);
    expect(parte(cores, ...SOBRIAS)).toBeGreaterThan(0.68);
    expect(parte(cores, 'amarelo', 'bege')).toBeLessThan(0.09);
  });

  it('nunca dois modelos iguais lado a lado, nem um carro igual ao que o cliente pede', () => {
    for (const escala of TODOS) {
      const t = new Turno(escala, GARAGEM);
      const naVaga = new Map(t.carros.filter((c) => c.pose).map((c) => [t.onde(c), c]));
      for (const v of VAGAS) {
        const c = naVaga.get(v.id);
        for (const o of VAGAS) if (c && encostadas(v, o)) expect([escala.id, v.id, o.id, naVaga.get(o.id)?.ficha.id]).not.toEqual([escala.id, v.id, o.id, c.ficha.id]);
      }
      for (const { id } of escala.carros) {
        const c = t.carro(id);
        expect(t.carros.filter((o) => o.ficha === c.ficha && o.cor === c.cor).map((o) => o.id)).toEqual([id]);
      }
    }
  });

  it('cada um cabe onde está: dentro do lote, e na vaga até com o bico', () => {
    for (const escala of TODOS) {
      const t = new Turno(escala, GARAGEM);
      for (const c of t.carros.filter((o) => o.pose)) {
        const onde = t.onde(c);
        if (onde === 'rua') continue;
        const v = vagaDe(onde);
        expect([escala.id, onde, c.ficha.id, cabeNaVaga(c.ficha, v)]).toEqual([escala.id, onde, c.ficha.id, true]);
        for (const [x, z] of cantosDo(c.ficha, c.pose!)) {
          expect(Math.min(x - LOTE.x0, LOTE.x1 - x, LOTE.z1 - z)).toBeGreaterThan(LOTE.parede);
        }
      }
    }
  });

  it('na rua em frente também não há dois iguais seguidos, nem para-choque com para-choque', () => {
    const rua = carrosDaRua(GARAGEM, noDesenho()).map((o) => ({ x: o.pos[0], ficha: (o.forma as { ficha: FichaCarro }).ficha }));
    console.log(rua.map((c) => `${c.x} ${c.ficha.id}`).join(', '));
    rua.forEach((c, i) => {
      const antes = rua[i - 1];
      if (!antes) return;
      expect(c.ficha).not.toBe(antes.ficha);
      expect(c.x - antes.x - (c.ficha.comprimento + antes.ficha.comprimento) / 2).toBeGreaterThan(0.4);
    });
  });
});
