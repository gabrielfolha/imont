import { describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { criarMissoes } from '../src/mapa/missoes';
import { criarObstaculos } from '../src/mapa/obstaculos';
import { FALAS } from '../src/pessoas/falas';
import { PASSO_GENTE } from '../src/pessoas/mente/multidao';
import { distancia, formaDoCarro } from '../src/pessoas/mente/plano';
import type { CarroVisto } from '../src/pessoas/mente/transito-perto';
import { povoarRua } from '../src/pessoas/rua';

const objetos = criarObstaculos(criarMissoes(hatch91));

/** Oito minutos com um carro largado ali: quem passa, o que diz, quem fotografa. */
function largar(x: number, z: number, rumo: number) {
  const carro: CarroVisto = { forma: formaDoCarro(hatch91, x, z, rumo), vx: 0, vz: 0 };
  const m = povoarRua(objetos, 11);
  m.foco = { x, z, raio: 14 };
  const r = { fotos: 0, falas: new Set<string>(), juntos: 0, preso: 0, dentro: 0, passaram: new Set<number>() };
  const quieto = m.pessoas.map(() => 0);
  const lado = m.pessoas.map((p) => Math.sign(p.z - z));
  for (let t = 0; t < 480; t += PASSO_GENTE) {
    const antes = m.pessoas.map((p) => [p.x, p.z] as const);
    m.avancar(PASSO_GENTE + 1e-9, [carro]);
    r.juntos = Math.max(r.juntos, m.pessoas.filter((p) => p.fala && (FALAS.naCalcada as readonly string[]).includes(p.fala.texto)).length);
    m.pessoas.forEach((p, i) => {
      if (p.fala) r.falas.add(p.fala.texto);
      if (distancia(carro.forma, p.x, p.z).d < 0.1) r.dentro++;
      if (Math.sign(p.x) === Math.sign(x) && Math.sign(p.z - z) !== lado[i]) r.passaram.add(i);
      lado[i] = Math.sign(p.z - z);
      quieto[i] = p.trajeto && !p.parada && !p.esperando && !p.gesticulando && Math.hypot(p.x - antes[i]![0], p.z - antes[i]![1]) < 0.004 ? quieto[i]! + PASSO_GENTE : 0;
      r.preso = Math.max(r.preso, quieto[i]!);
    });
    for (const e of m.eventos.splice(0)) if (e.tipo === 'fotografou') r.fotos++;
  }
  return r;
}

const ditas = (r: ReturnType<typeof largar>, o: 'naCalcada' | 'faixa' | 'foto') => FALAS[o].filter((f) => r.falas.has(f)).length;

describe('carro parado onde se anda a pé', () => {
  it('na calçada: desviam, comentam um de cada vez e alguém tira foto', () => {
    const r = largar(5.6, 14, 0);
    expect(r.passaram.size).toBeGreaterThan(3);
    expect(r.preso).toBeLessThan(6);
    expect(r.dentro).toBe(0);
    expect(ditas(r, 'naCalcada')).toBeGreaterThan(2);
    expect(r.juntos).toBeLessThan(3);
    expect(r.fotos).toBeGreaterThan(0);
    expect(r.fotos).toBeLessThan(14);
    expect(ditas(r, 'foto')).toBe(r.fotos);
  });

  it('na faixa: reclamam, dão a volta e atravessam', () => {
    const r = largar(1.8, 29.9, 0);
    expect(ditas(r, 'faixa')).toBeGreaterThan(1);
    expect(r.preso).toBeLessThan(6);
    expect(r.dentro).toBe(0);
  });

  it('na vaga, junto da guia, ninguém liga', () => {
    const r = largar(3.4, 14, 0);
    expect(ditas(r, 'naCalcada') + ditas(r, 'faixa') + r.fotos).toBe(0);
  });
});
