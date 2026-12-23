import { describe, expect, it } from 'vitest';
import { hatch91 as ficha } from '../src/carros';
import type { FotoCarro } from '../src/fisica/carro';
import { type Encaixe, medir } from '../src/jogo/avaliacao';
import { type Instrucao, instruir } from '../src/jogo/guia';
import { planejar } from '../src/jogo/manobra';
import { type Missao, type Vaga, criarMissoes } from '../src/mapa/missoes';

/** Leva um ponto do mapa de sempre para um mapa espelhado e/ou girado em quartos de volta. */
const mover = (x: number, z: number, quartos: number, espelhar: boolean): [number, number] => {
  let p: [number, number] = [espelhar ? -x : x, z];
  for (let i = 0; i < quartos; i++) p = [p[1], -p[0]];
  return p;
};
const girar = (rumo: number, quartos: number, espelhar: boolean) => (espelhar ? -rumo : rumo) + (quartos * Math.PI) / 2;

function outroMapa(m: Missao, quartos: number, espelhar: boolean): Missao {
  const vaga = (v: Vaga): Vaga => {
    const [a, b] = [mover(v.x0, v.z0, quartos, espelhar), mover(v.x1, v.z1, quartos, espelhar)];
    return { x0: Math.min(a[0], b[0]), x1: Math.max(a[0], b[0]), z0: Math.min(a[1], b[1]), z1: Math.max(a[1], b[1]) };
  };
  const [x, z] = mover(m.inicio.x, m.inicio.z, quartos, espelhar);
  return {
    ...m,
    inicio: { x, z, rumo: girar(m.inicio.rumo, quartos, espelhar) },
    vaga: vaga(m.vaga),
    rumo: girar(m.rumo, quartos, espelhar),
    guia: m.guia && ((espelhar ? 'esquerda' : 'direita') as Missao['guia']),
    ...(m.parada && { parada: { ...m.parada, vaga: vaga(m.parada.vaga) } }),
  };
}

/** Passa pelo caminho da manobra e um pouco fora dele, e anota o que a guia e a avaliação dizem. */
function relato(base: Missao, quartos: number, espelhar: boolean): { i: Instrucao; e: Encaixe }[] {
  const m = outroMapa(base, quartos, espelhar);
  const original = planejar(base, ficha);
  const manobra = planejar(m, ficha);
  const saida: { i: Instrucao; e: Encaixe }[] = [];
  original.caminho.forEach(([cx, cz], k) => {
    const rumo0 = base.inicio.rumo + (k / original.caminho.length) * original.angulo + (k % 3) * 0.05;
    const [x, z] = mover(cx + (k % 5) * 0.1, cz, quartos, espelhar);
    const rumo = girar(rumo0, quartos, espelhar);
    const foto = { pos: [x, 0, z], rot: [0, Math.sin(rumo / 2), 0, Math.cos(rumo / 2)], rodas: [] } as unknown as FotoCarro;
    const e = medir(foto, ficha, m.vaga, m.rumo, m.guia);
    const i = instruir({ missao: m, ficha, manobra, ...manobra.via.ver(x, z, rumo), velocidade: -0.5, marcha: 'R', manual: false, dedo: false, encaixe: e, parada: m.parada ? 1 : null, certo: false, faltaSeta: k % 2 === 0 });
    saida.push({ i, e });
  });
  return saida;
}

const trocarLados = (t: string) => t.replace(/direita|esquerda/g, (p) => (p === 'direita' ? 'esquerda' : 'direita')).replace(/Segure ([AD])/, (_, k: string) => `Segure ${k === 'A' ? 'D' : 'A'}`).replace('seta: tecla E', 'seta: tecla Q');

describe('guia, manobra e avaliação em outras ruas', () => {
  const missoes = criarMissoes(ficha);
  it.each(missoes.map((m) => [m.id, m] as const))('%s: rua em outra direção dá as mesmas instruções e medidas', (_, m) => {
    const base = relato(m, 0, false);
    for (const q of [1, 2, 3]) {
      relato(m, q, false).forEach(({ i, e }, k) => {
        expect(i).toEqual(base[k]!.i);
        expect(e.sobra.frente).toBeCloseTo(base[k]!.e.sobra.frente, 6);
        expect(e.guia ?? -1).toBeCloseTo(base[k]!.e.guia ?? -1, 6);
      });
    }
  });

  it.each(missoes.map((m) => [m.id, m] as const))('%s: vaga do outro lado troca direita por esquerda', (_, m) => {
    const base = relato(m, 0, false);
    relato(m, 1, true).forEach(({ i, e }, k) => {
      const b = base[k]!;
      expect(`${i.etapa} ${i.texto} ${i.nota}`).toBe(trocarLados(`${b.i.etapa} ${b.i.texto} ${b.i.nota}`));
      expect(e.guia ?? -1).toBeCloseTo(b.e.guia ?? -1, 6);
      expect(e.sobra.esquerda).toBeCloseTo(b.e.sobra.direita, 6);
    });
  });
});
