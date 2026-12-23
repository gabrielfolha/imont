import { describe, expect, it } from 'vitest';
import { type FichaCarro, carros } from '../src/carros';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { Partida } from '../src/jogo/partida';
import { type TurnoEscalado, TURNOS } from '../src/jogo/turno/escala';
import type { CarroDoTurno } from '../src/jogo/turno/frota';
import { type Fato, Turno } from '../src/jogo/turno/turno';
import { type Trecho, comprimento, contarManobras } from '../src/planejador/plano';
import { DT, NADA, jolt } from './apoio';
import { guardar, motorista, naFrente, trazer } from './rota-turno';

/** Dirige o caminho com os comandos do jogador, puxa o freio de mão e devolve o que o turno achou. */
async function dirigir(t: Turno, c: CarroDoTurno, trechos: Trecho[]): Promise<{ fato: Fato; toques: number }> {
  t.entrar(c.id);
  const p = new Partida(await jolt(), c.ficha, { ...AJUSTES_PADRAO }, 'automatico', undefined, t.palco());
  p.juiz = t;
  const piloto = motorista(c, trechos, DT);
  let fato: Fato | null = null;
  t.aoAcontecer = (f) => piloto.pronto && (fato = f);
  const batidas: string[] = [];
  p.aoBater = (e) => batidas.push(`${e.nome} em ${p.foto().pos.map((v) => v.toFixed(1)).join()}`);
  for (let s = 0; s < 500 && !fato; s += DT) {
    p.avancar(DT, () => (piloto.pronto ? { ...NADA, freioMao: 1 } : { ...NADA, ...piloto.comando(p) }));
  }
  const { pos } = p.foto();
  console.log(`${t.escala.id}: ${c.dono}, ${contarManobras(trechos)} manobras, ${comprimento(trechos).toFixed(0)} m, ${p.tempo.toFixed(0)} s, toques ${batidas.join(' ') || 0}, ${JSON.stringify(fato)} em ${pos.map((v) => v.toFixed(1)).join()}`);
  if (!fato) throw new Error('o carro não chegou');
  t.largar(p);
  p.destruir();
  return { fato, toques: batidas.length };
}

/** Joga o turno inteiro do jeito que o planejador mandar. */
async function jogar(escala: TurnoEscalado, f: FichaCarro): Promise<Turno> {
  const t = new Turno(escala, [f]);
  for (;;) {
    const { cliente, pedido } = t;
    if (pedido.tipo === 'guardar') {
      const { fato, toques } = await dirigir(t, cliente, guardar(t, cliente));
      expect([fato.tipo, toques]).toEqual(['fechou', 0]);
    } else {
      const mexer = naFrente(t);
      expect(mexer).not.toBeNull();
      for (const id of mexer!) {
        const { fato, toques } = await dirigir(t, t.carro(id), guardar(t, t.carro(id)));
        expect([fato.tipo, toques]).toEqual(['largou', 0]);
      }
      const { fato, toques } = await dirigir(t, cliente, trazer(t));
      expect([fato.tipo, toques]).toEqual(['fechou', 0]);
    }
    if (t.acabou) return t;
    t.chamar();
  }
}

describe.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('com %s, o planejador acha o caminho e o carro de verdade faz sem encostar', (_id, f) => {
  it.each(TURNOS.map((t) => [t.id, t] as const))('%s', async (_n, escala) => {
    const t = await jogar(escala, f);
    const { ganho, possivel, estrelas, toques } = t.fechamento;
    console.log(`${escala.id} com ${f.id}: R$ ${ganho} de ${possivel}, ${estrelas} estrelas, ${t.tempo.toFixed(0)} s`);
    expect(toques).toBe(0);
    expect(ganho).toBeGreaterThan(0);
  });
});
