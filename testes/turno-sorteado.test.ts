import { describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import { CARAS } from '../src/jogo/turno/clientela';
import { turnoSorteado } from '../src/jogo/turno/sorteado';
import { Turno } from '../src/jogo/turno/turno';
import { vagaDe } from '../src/lugares/restaurante/vagas';
import { provar } from './rota-turno';

/** Um ano e pouco de trabalho. */
const DIAS = Array.from({ length: 300 }, (_, i) => i + 6);
const doDia = (n: number) => turnoSorteado(n, 1000 + n);

describe('os turnos por regra, depois dos cinco primeiros', () => {
  it('o mesmo dia dá sempre o mesmo turno, e dias diferentes, turnos diferentes', () => {
    expect(doDia(17)).toEqual(doDia(17));
    expect(new Set(DIAS.map((n) => JSON.stringify({ ...doDia(n), id: '', semente: 0 }))).size).toBe(DIAS.length);
  });

  it.each([[6, 15], [16, 305]])('do dia %i ao %i, cada cliente tem cara, carro de cor só dele e lugar para parar', (de, ate) => {
    let pedidos = 0;
    for (let n = de; n <= ate; n++) {
      const t = doDia(n);
      const cores = t.carros.map((c) => c.cor.nome);
      expect(new Set(cores).size).toBe(cores.length);
      expect(t.carros.every((c) => CARAS[c.id])).toBe(true);
      const chegam = t.carros.filter((c) => !c.vaga);
      expect(new Set(t.vazias).size).toBeGreaterThan(chegam.length);
      expect(t.carros.some((c) => c.vaga && t.vazias.includes(c.vaga))).toBe(false);
      expect([t.vazias.some((v) => Number(v) > 100), t.vazias.some((v) => Number(v) < 100)]).toEqual([true, true]);
      for (const c of t.carros) {
        const dele = t.pedidos.filter((p) => p.carro === c.id).map((p) => p.tipo);
        expect(dele).toEqual(c.vaga ? ['buscar'] : ['guardar', 'buscar']);
      }
      for (const p of t.pedidos) if (p.tipo === 'buscar') expect(p.limite).toBeGreaterThan(p.calma + 60);
      pedidos += t.pedidos.length;
    }
    console.log(`dias ${de} a ${ate}: ${(pedidos / (ate - de + 1)).toFixed(1)} pedidos por turno`);
  });

  it('dia sim, dia não, alguém está preso atrás de outro carro', () => {
    for (const n of DIAS) {
      const t = new Turno(doDia(n), [hatch91]);
      const presos = t.escala.carros.filter((c) => c.vaga && t.carros.some((o) => /^\d+$/.test(t.onde(o)) && o.pose && vagaDe(t.onde(o)).prende.includes(c.vaga!)));
      if (n % 2 === 0) expect(presos.length).toBeGreaterThan(0);
    }
  });

  it.each(DIAS.slice(0, Number(process.env.IMONT_DIAS ?? 6)))('no dia %i o planejador resolve todos os pedidos', (n) => {
    const t = new Turno(doDia(n), catalogo.map((c) => c.ficha));
    console.log(`dia ${n} (${t.escala.nome}): ${t.escala.pedidos.length} pedidos em ${provar(t)} viagens`);
  });
});
