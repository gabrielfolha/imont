import { describe, expect, it } from 'vitest';
import { Malha } from '../src/cenario/malha';
import { girar } from '../src/fisica/matematica';
import type { Objeto } from '../src/mapa/objetos';
import { type PlanoCalcadas, desenharCalcadas, planejarCalcadas, tecerCalcadas } from '../src/real/calcadas';
import type { Bloco, PecaVia } from '../src/real/formato';
import { Tecelao } from '../src/real/malha';
import { objetosDe, soltasDe } from '../src/real/soltas';
import { Chao, eixosDe } from '../src/real/terreno';
import { Pista } from '../src/real/vias';
import { pontoDaRua } from '../src/transito/ponto-da-rua';
import { lerCidade } from './apoio-real';

const cidade = lerCidade();
const blocos = [...cidade.blocos.values()];
const vizinhos = (b: Bloco) => blocos.filter((v) => Math.abs(v.i - b.i) < 2 && Math.abs(v.j - b.j) < 2);
const todos = blocos.map((b) => planejarCalcadas(b, vizinhos(b), new Chao(cidade.relevo.altura, eixosDe(vizinhos(b))), cidade.indice.lado));
const pes = todos.flatMap((p) => [...p.arvores.map((a) => ({ nome: 'arvore', ...a })), ...p.postes.map((a) => ({ nome: 'poste', ...a })), ...p.coisas.map((c) => ({ nome: c.nome as string, ...c.lugar }))]);

/** Onde o ponto cai na rua mais perto: `s` ao longo e `u` de través. */
function naRua(x: number, z: number): { via: PecaVia; s: number; u: number } {
  let melhor = { via: blocos[0]!.vias[0]!, s: 0, u: Infinity };
  for (const via of blocos.flatMap((b) => b.vias)) {
    const p = new Pista(via);
    for (let i = 1; i < via.estacoes.length; i++) {
      const [a, b] = [via.estacoes[i - 1]!, via.estacoes[i]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const f = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz)));
      const s = a.s + (b.s - a.s) * f;
      const q = p.quadro(s);
      const u = Math.hypot(x - q.x, z - q.z) * Math.sign((x - q.x) * q.nx + (z - q.z) * q.nz);
      if (Math.abs(u) - via.g < Math.abs(melhor.u) - melhor.via.g) melhor = { via, s, u };
    }
  }
  return melhor;
}

/** Os cantos de um corpo, vistos de cima. */
function cantos({ forma: f, pos, rot }: Objeto): [number, number][] {
  if (f.tipo === 'carro') return [];
  const [mx, mz] = f.tipo === 'caixa' ? [f.meia[0], f.meia[2]] : [f.raio, f.raio];
  return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => {
    const g = f.tipo === 'caixa' ? girar(rot, [a! * mx, 0, b! * mz]) : [a! * mx, 0, b! * mz];
    return [pos[0] + g[0]!, pos[2] + g[2]!];
  });
}

describe('o que fica em pé na calçada da cidade', () => {
  it('tem de tudo: árvore, poste, lixeira, orelhão e banco', () => {
    const nomes = new Set(pes.map((p) => p.nome));
    for (const n of ['arvore', 'poste', 'lixeira', 'orelhao', 'banco']) expect(nomes).toContain(n);
    expect(new Set(todos.flatMap((p) => p.arvores.map((a) => a.especie))).size).toBeGreaterThan(3);
  });

  it('nada na pista nem na frente de garagem', () => {
    const ruins = pes.filter((p) => {
      const { via, s, u } = naRua(p.x, p.z);
      const dentro = Math.abs(u) - via.g;
      const calcada = via.calcada[u > 0 ? 0 : 1];
      // no canteiro do meio da avenida vale só não invadir nenhuma das pistas
      if (dentro < 0.3 || (calcada > 1.2 && dentro > calcada - 0.3)) return true;
      return via.rebaixos.some((r) => r.lado === Math.sign(u) && Math.abs(r.s - s) < r.largura / 2 + 0.6);
    });
    expect(ruins.map((p) => { const { via, s, u } = naRua(p.x, p.z); return `${p.nome} em ${p.x.toFixed(1)} ${p.z.toFixed(1)}, trecho ${via.trecho} s ${s.toFixed(1)}, ${(Math.abs(u) - via.g).toFixed(2)} da guia de ${via.calcada}`; })).toEqual([]);
  });

  it('a guia em que o ônibus encosta fica livre', () => {
    let quantos = 0;
    const ruins = pes.filter((p) => {
      const { via, s, u } = naRua(p.x, p.z);
      const q = pontoDaRua(via);
      if (q) quantos++;
      return q !== null && u < 0 && s > q.de && s < q.ate;
    });
    expect(quantos).toBeGreaterThan(20);
    expect(ruins.map((p) => `${p.nome} em ${p.x.toFixed(1)} ${p.z.toFixed(1)}`)).toEqual([]);
  });

  it('a fiação passa de um bloco para o outro sem ponta solta', () => {
    const chave = (p: { x: number; z: number }) => `${p.x.toFixed(2)} ${p.z.toFixed(2)}`;
    const postes = new Set(todos.flatMap((p) => p.postes.map(chave)));
    const fios = todos.flatMap((p) => p.fios);
    expect(postes.size).toBe(todos.reduce((n, p) => n + p.postes.length, 0));
    expect(fios.flat().filter((p) => !postes.has(chave(p)))).toEqual([]);
    expect(Math.max(...fios.map(([a, b]) => Math.hypot(a.x - b.x, a.z - b.z)))).toBeLessThan(66);
    const ligados = new Set(fios.flat().map(chave));
    expect([...postes].filter((p) => !ligados.has(p)).length).toBeLessThan(postes.size * 0.03);
  });

  it('o desenho não passa do corpo na altura do carro', () => {
    const plano = todos[0]!;
    const vazio: PlanoCalcadas = { arvores: [], postes: [], fios: [], ramais: [], coisas: [], mato: [], canteiros: [], fechos: [], quintal: [] };
    const caixa = (pontos: readonly (readonly [number, number])[]) => [0, 1].flatMap((k) => [Math.min(...pontos.map((p) => p[k]!)), Math.max(...pontos.map((p) => p[k]!))]);
    const um = (p: Partial<PlanoCalcadas>, nome: string, y: number) => {
      const m = new Malha(true);
      desenharCalcadas(m, { ...vazio, ...p });
      m.marcar('');
      const visto: [number, number][] = [];
      for (const { geometria } of m.partes) {
        const v = geometria.attributes.position!;
        for (let i = 0; i < v.count; i++) if (v.getY(i) > y + 0.05 && v.getY(i) < y + 1.4) visto.push([v.getX(i), v.getZ(i)]);
      }
      // o que se derruba tem corpo próprio; o fecho do lote faz parte da colisão do bloco
      const t = new Tecelao();
      tecerCalcadas(t, { ...vazio, ...p }, 'poste', 'terra');
      const preso = t.malhas()[0]?.posicoes ?? [];
      const corpo = [...Array.from({ length: preso.length / 3 }, (_, i): [number, number] => [preso[i * 3]!, preso[i * 3 + 2]!]), ...soltasDe({ ...vazio, ...p }).coisas.flatMap(objetosDe).flatMap(cantos)];
      const [a, b] = [caixa(visto), caixa(corpo)];
      const folga = 0.065;
      if (a[0]! < b[0]! - folga || a[1]! > b[1]! + folga || a[2]! < b[2]! - folga || a[3]! > b[3]! + folga) return [`${nome} visto ${a.map((n) => n.toFixed(2))} corpo ${b.map((n) => n.toFixed(2))}`];
      return [];
    };
    expect([
      ...plano.arvores.flatMap((a) => um({ arvores: [a] }, 'arvore', a.y)),
      ...plano.postes.flatMap((a) => um({ postes: [a] }, 'poste', a.y)),
      ...todos.flatMap((p) => p.fechos).slice(0, 60).flatMap((f) => um({ fechos: [f] }, f.tipo, Math.min(f.a[1], f.b[1]))),
      ...todos.flatMap((p) => p.coisas).slice(0, 80).flatMap((c) => um({ coisas: [c] }, c.nome, c.lugar.y)),
    ]).toEqual([]);
  });

  it('a versão de longe é leve', () => {
    for (const plano of todos) {
      const m = new Malha();
      m.com({ simples: true }, () => desenharCalcadas(m, plano));
      const n = [...(m as unknown as { baldes: Map<string, { n: number }> }).baldes.values()].reduce((s, b) => s + b.n, 0);
      expect(n).toBeLessThan(8000);
    }
  });
});
