import { type BufferGeometry, MeshStandardMaterial, Triangle, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { montarRua } from '../src/cenario';
import type { Materiais } from '../src/cenario/materiais';
import { criarPredio } from '../src/cenario/predio';
import { FIXOS, PREDIO } from '../src/mapa/obstaculos';
import { RUA } from '../src/mapa/rua';
import { alturaChao } from '../src/mapa/terreno';
import { reacaoDe } from '../src/quebra/reacoes';

type Ponto = readonly [number, number, number];

/** Quanto o desenho pode passar da colisão, em metros. */
const SOBRA = 0.06;
/** Faixa de altura em que o carro encosta: acima do para-choque raspar no chão, abaixo do teto. */
const BAIXO = 0.2;
const ALTO = 1.4;

/** Materiais e telas de mentira: aqui só importa a geometria. */
const materiais = new Proxy({}, {
  get: (_, nome) => {
    const m = new MeshStandardMaterial();
    return ['parede', 'pastilha', 'tinta', 'liso'].includes(String(nome)) ? () => m : m;
  },
}) as unknown as Materiais;

function telaFalsa(): void {
  const contexto: unknown = new Proxy({}, {
    get: (_, nome) => (nome === 'canvas' ? { width: 64, height: 64 } : nome === 'measureText' ? () => ({ width: 10 }) : () => contexto),
    set: () => true,
  });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => contexto }) } });
}

/** O ponto (x, z), na altura y, está dentro da colisão de algum objeto? */
function temCorpo([x, y, z]: Ponto, objetos = FIXOS): boolean {
  return objetos.some((o) => {
    const [dx, dy, dz] = [Math.abs(x - o.pos[0]), Math.abs(y - o.pos[1]), Math.abs(z - o.pos[2])];
    if (o.forma.tipo === 'caixa') return dx <= o.forma.meia[0] + SOBRA && dy <= o.forma.meia[1] + SOBRA && dz <= o.forma.meia[2] + SOBRA;
    if (o.forma.tipo === 'cilindro') return Math.hypot(dx, dz) <= o.forma.raio + SOBRA && dy <= o.forma.altura / 2 + SOBRA;
    return false;
  });
}

/** Onde o carro consegue chegar: a rua entre os muros e a garagem do prédio. */
const naRua = (x: number, z: number) =>
  (Math.abs(x) < RUA.linhaMuro + 0.02 && z > RUA.zInicio + 2 && z < RUA.zFim - 2.7) || (x > PREDIO.x0 && x < PREDIO.x1 && z > PREDIO.z0 && z < PREDIO.z1);

/** Pontos da peça desenhada que o carro poderia tocar, espalhados pelos triângulos dela. */
function alcancaveis(g: BufferGeometry): Ponto[] {
  const p = g.attributes.position!;
  const saida: Ponto[] = [];
  const t = new Triangle();
  const q = new Vector3();
  for (let i = 0; i < p.count; i += 3) {
    t.a.fromBufferAttribute(p, i);
    t.b.fromBufferAttribute(p, i + 1);
    t.c.fromBufferAttribute(p, i + 2);
    const maior = Math.max(t.a.distanceTo(t.b), t.b.distanceTo(t.c), t.c.distanceTo(t.a));
    const n = Math.min(120, Math.max(1, Math.ceil(maior / 0.3)));
    for (let u = 0; u <= n; u++) {
      for (let v = 0; v <= n - u; v++) {
        q.set(0, 0, 0).addScaledVector(t.a, u / n).addScaledVector(t.b, v / n).addScaledVector(t.c, (n - u - v) / n);
        const alto = q.y - alturaChao(q.x, q.z);
        if (alto > BAIXO && alto < ALTO && naRua(q.x, q.z)) saida.push(q.toArray());
      }
    }
  }
  return saida;
}

const onde = (p: Ponto) => p.map((n) => n.toFixed(2)).join(' ');

describe('tudo que se vê é sólido', () => {
  let solidos: Ponto[][];
  let enfeites: Ponto[][];
  beforeAll(() => {
    telaFalsa();
    const pecas = [...montarRua(materiais, true).pecas, ...criarPredio(materiais, null, true).pecas];
    const pontos = (solido: boolean) => pecas.filter((x) => x.solido === solido).map((x) => alcancaveis(x.geometria)).filter((l) => l.length > 0);
    solidos = pontos(true);
    enfeites = pontos(false);
  });

  it('toda peça sólida ao alcance do carro tem colisão no mesmo lugar', () => {
    expect(solidos.length).toBeGreaterThan(60);
    expect(solidos.flatMap((l) => l.filter((p) => !temCorpo(p)).slice(0, 1).map(onde))).toEqual([]);
  });

  it('nenhum enfeite sem corpo fica solto na altura do carro', () => {
    expect(enfeites.flatMap((l) => l.filter((p) => !temCorpo(p)).slice(0, 1).map(onde))).toEqual([]);
  });

  it('todo obstáculo da física aparece desenhado', () => {
    const pontos = solidos.flat();
    const fantasmas = FIXOS.filter((o) => {
      if (o.forma.tipo === 'carro') return false;
      const [mx, mz] = o.forma.tipo === 'caixa' ? [o.forma.meia[0], o.forma.meia[2]] : [o.forma.raio, o.forma.raio];
      return !pontos.some((p) => Math.abs(p[0] - o.pos[0]) < mx + SOBRA && Math.abs(p[2] - o.pos[2]) < mz + SOBRA);
    });
    expect(fantasmas.map((o) => `${o.nome} ${onde(o.pos)}`)).toEqual([]);
  });

  it('tudo que se solta sabe onde está desenhado', () => {
    const { derrubaveis } = montarRua(materiais);
    const soltos = FIXOS.filter((o) => reacaoDe(o).curso < Infinity || o.nome === 'portao');
    expect(soltos.length).toBeGreaterThan(30);
    const perdidos = soltos.filter((o) => !derrubaveis.some((p) => p.nome === o.nome && p.fatias.length > 0 && Math.hypot(p.x - o.pos[0], p.z - o.pos[2]) < 0.05));
    expect(perdidos.map((o) => `${o.nome} ${onde(o.pos)}`)).toEqual([]);
  });

  it.each(['lixeira', 'arvore', 'poste', 'placa', 'pilar', 'muro', 'parede', 'cone', 'cavalete', 'saco', 'vaso', 'orelhao', 'banco', 'grade'])('sem a colisão de %s o teste acusa', (nome) => {
    const resto = FIXOS.filter((o) => o.nome !== nome);
    expect(solidos.flat().some((p) => !temCorpo(p, resto))).toBe(true);
  });
});
