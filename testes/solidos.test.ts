import { type BufferAttribute, type BufferGeometry, MeshStandardMaterial, Triangle, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { montarMapa } from '../src/cenario';
import type { MateriaisMalha, Peca } from '../src/cenario/malha';
import { criarMateriais } from '../src/cenario/materiais';
import { type IdMapa, mapaDe } from '../src/lugares/mapas';
import { LOTE, SALAO } from '../src/lugares/restaurante/medidas';
import { PITANGUEIRA, RUA_PITANGUEIRA } from '../src/lugares/pitangueira';
import type { Mapa } from '../src/mapa/mapa';
import type { Objeto } from '../src/mapa/objetos';
import { PREDIO, RUA } from '../src/mapa/rua';
import { type V3, girar, rumoDe } from '../src/fisica/matematica';
import { reacaoDe } from '../src/quebra/reacoes';

type Ponto = readonly [number, number, number];

/** Quanto o desenho pode passar da colisão, em metros. */
const SOBRA = 0.06;
/** Faixa de altura em que o carro encosta: acima do para-choque raspar no chão, abaixo do teto. */
const BAIXO = 0.2;
const ALTO = 1.4;

/** Material de mentira: aqui só importa a geometria. */
const falso = new MeshStandardMaterial();
const unicos: MateriaisMalha = { grosso: falso, miudo: falso, chao: falso, tinta: falso, longe: falso, vidro: falso, escrito: falso, folha: falso, folhaBaixa: falso, mato: falso, caidas: falso, folhaLonge: falso };

function telaFalsa(): void {
  const contexto: unknown = new Proxy({}, {
    get: (_, nome) => (nome === 'canvas' ? { width: 64, height: 64 } : nome === 'measureText' ? () => ({ width: 10 }) : () => contexto),
    set: () => true,
  });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => contexto }) } });
}

/** O ponto está dentro da colisão de algum objeto? */
function temCorpo([x, y, z]: Ponto, objetos: readonly Objeto[]): boolean {
  return objetos.some((o) => {
    const dy = Math.abs(y - o.pos[1]);
    if (o.forma.tipo === 'cilindro') return Math.hypot(x - o.pos[0], z - o.pos[2]) <= o.forma.raio + SOBRA && dy <= o.forma.altura / 2 + SOBRA;
    if (o.forma.tipo !== 'caixa') return false;
    const [s, c] = [Math.sin(rumoDe(o.rot)), Math.cos(rumoDe(o.rot))];
    const [dx, dz] = [x - o.pos[0], z - o.pos[2]];
    return Math.abs(dx * c - dz * s) <= o.forma.meia[0] + SOBRA && dy <= o.forma.meia[1] + SOBRA && Math.abs(dx * s + dz * c) <= o.forma.meia[2] + SOBRA;
  });
}

const dentro = (x: number, z: number, x0: number, x1: number, z0: number, z1: number) => x > x0 && x < x1 && z > z0 && z < z1;

/** Onde o carro consegue chegar em cada mapa. */
const ALCANCE: Record<IdMapa, (x: number, z: number) => boolean> = {
  jabuticabas: (x, z) => dentro(x, z, -RUA.linhaMuro - 0.02, RUA.linhaMuro + 0.02, RUA.zInicio + 2, RUA.zFim - 2.7) || dentro(x, z, PREDIO.x0, PREDIO.x1, PREDIO.z0, PREDIO.z1),
  restaurante: (x, z) => dentro(x, z, RUA_PITANGUEIRA.z0, RUA_PITANGUEIRA.z1, PITANGUEIRA.z - 4.97, PITANGUEIRA.z + 4.97)
    || (dentro(x, z, LOTE.x0, LOTE.x1, LOTE.z0, LOTE.z1) && !dentro(x, z, SALAO.x0 + 0.1, SALAO.x1 - 0.1, SALAO.z0 + 0.1, SALAO.z1 - 0.1)),
};

/** Pontos da peça desenhada que o carro poderia tocar, espalhados pelos triângulos dela, em qualquer andar. */
function alcancaveis(g: BufferGeometry, mapa: Mapa): Ponto[] {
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
        if (!ALCANCE[mapa.id as IdMapa](q.x, q.z)) continue;
        const alto = q.y - mapa.altura(q.x, q.z, q.y);
        if (alto > BAIXO && alto < ALTO) saida.push(q.toArray());
      }
    }
  }
  return saida;
}

/** A faixa em que o para-choque encosta, medida do pé do objeto. */
const PARACHOQUE = [0.25, 0.75] as const;

/** Até onde vai o desenho de uma peça para os quatro lados, só na altura pedida. Nulo se ali não há nada. */
function ateOnde({ fatias }: Peca, [baixo, alto]: readonly [number, number], centro: V3, lados: readonly V3[]): number[] | null {
  const longe = lados.map(() => -Infinity);
  const [a, b, v] = [new Vector3(), new Vector3(), new Vector3()];
  const contar = (p: Vector3) => lados.forEach((l, i) => (longe[i] = Math.max(longe[i]!, (p.x - centro[0]) * l[0] + (p.z - centro[2]) * l[2])));
  for (const { malha, inicio, total } of fatias) {
    const pos = malha.geometry.attributes.position as BufferAttribute;
    const ler = (i: number, em: Vector3) => em.fromBufferAttribute(pos, malha.geometry.index?.getX(i) ?? i).applyMatrix4(malha.matrixWorld);
    for (let i = inicio; i < inicio + total; i += 3) {
      for (let k = 0; k < 3; k++) {
        ler(i + k, a);
        ler(i + ((k + 1) % 3), b);
        if (a.y >= baixo && a.y <= alto) contar(a);
        for (const y of [baixo, alto]) if ((a.y - y) * (b.y - y) < 0) contar(v.lerpVectors(a, b, (y - a.y) / (b.y - a.y)));
      }
    }
  }
  return longe[0] === -Infinity ? null : longe;
}

const onde = (p: Ponto) => p.map((n) => n.toFixed(2)).join(' ');

/** O que cada mapa tem para bater. */
const TEM: Record<IdMapa, Objeto['nome'][]> = {
  jabuticabas: ['lixeira', 'arvore', 'poste', 'placa', 'pilar', 'muro', 'parede', 'banca', 'ponto', 'orelhao', 'banco', 'propaganda', 'cacamba', 'cavalete', 'cone', 'saco', 'entulho', 'grade'],
  restaurante: ['lixeira', 'arvore', 'poste', 'placa', 'pilar', 'muro', 'parede', 'mureta', 'degrau', 'corrimao', 'balcao', 'vaso', 'orelhao', 'propaganda', 'saco', 'guarita', 'cancela', 'extintor'],
};

describe.each(['jabuticabas', 'restaurante'] as const)('tudo que se vê é sólido em %s', (id) => {
  const mapa = mapaDe(id);
  let solidos: Ponto[][];
  let enfeites: Ponto[][];
  beforeAll(() => {
    telaFalsa();
    const { pecas } = montarMapa(criarMateriais(), unicos, mapa, true);
    const pontos = (solido: boolean) => pecas.filter((x) => x.solido === solido).map((x) => alcancaveis(x.geometria, mapa)).filter((l) => l.length > 0);
    solidos = pontos(true);
    enfeites = pontos(false);
  });

  it('toda peça sólida ao alcance do carro tem colisão no mesmo lugar', () => {
    expect(solidos.length).toBeGreaterThan(60);
    expect(solidos.flatMap((l) => l.filter((p) => !temCorpo(p, mapa.fixos)).slice(0, 1).map(onde))).toEqual([]);
  });

  it('nenhum enfeite sem corpo fica solto na altura do carro', () => {
    expect(enfeites.flatMap((l) => l.filter((p) => !temCorpo(p, mapa.fixos)).slice(0, 1).map(onde))).toEqual([]);
  });

  it('todo obstáculo da física aparece desenhado', () => {
    const pontos = solidos.flat();
    const fantasmas = mapa.fixos.filter((o) => {
      const topo = o.forma.tipo === 'caixa' ? o.pos[1] + o.forma.meia[1] : Infinity;
      if (o.nome === 'laje' || topo - mapa.altura(o.pos[0], o.pos[2]) < BAIXO + 0.05 || !ALCANCE[id](o.pos[0], o.pos[2])) return false;
      return !pontos.some((p) => temCorpo(p, [o]));
    });
    expect(fantasmas.map((o) => `${o.nome} ${onde(o.pos)}`)).toEqual([]);
  });

  it('tudo que se solta sabe onde está desenhado', () => {
    const { derrubaveis } = montarMapa(criarMateriais(), unicos, mapa);
    const soltos = mapa.fixos.filter((o) => reacaoDe(o).curso < Infinity || o.nome === 'portao');
    expect(soltos.length).toBeGreaterThan(id === 'jabuticabas' ? 30 : 18);
    // o muro é desenhado em vários pedaços, que têm de cobrir a frente inteira
    const coberto = (o: Objeto): boolean => {
      const [mx, , mz] = o.forma.tipo === 'caixa' ? o.forma.meia : [0, 0, 0];
      const meio = Math.max(mx, mz);
      const [ex, , ez] = girar(o.rot, mx > mz ? [1, 0, 0] : [0, 0, 1]);
      const dele = derrubaveis.filter((p) => p.nome === 'muro' && p.fatias.length > 0 && Math.abs((p.x - o.pos[0]) * -ez + (p.z - o.pos[2]) * ex) < 0.4);
      const n = Math.max(1, Math.floor(meio / 0.1));
      return Array.from({ length: n }, (_, k) => -meio + ((k + 0.5) * 2 * meio) / n).every((s) => dele.some((p) => Math.abs((p.x - o.pos[0]) * ex + (p.z - o.pos[2]) * ez - s) < (p.meio ?? 0) + 0.12));
    };
    const perdidos = soltos.filter((o) => (o.nome === 'muro' ? !coberto(o) : !derrubaveis.some((p) => p.nome === o.nome && p.fatias.length > 0 && Math.hypot(p.x - o.pos[0], p.z - o.pos[2]) < 0.1)));
    expect(perdidos.map((o) => `${o.nome} ${onde(o.pos)}`)).toEqual([]);
  });

  it('a colisão do que quebra ou amassa não passa do que se vê, na altura do para-choque', () => {
    const { derrubaveis } = montarMapa(criarMateriais(), unicos, mapa);
    const sobras: string[] = [];
    const maior: Record<string, number> = {};
    for (const o of mapa.fixos) {
      const peca = derrubaveis.find((p) => p.nome === o.nome && Math.hypot(p.x - o.pos[0], p.z - o.pos[2]) < 0.1);
      if (!peca || o.nome === 'muro' || o.forma.tipo === 'carro') continue;
      const meia: V3 = o.forma.tipo === 'caixa' ? o.forma.meia : [o.forma.raio, o.forma.altura / 2, o.forma.raio];
      const pe = o.nome === 'cacamba' ? mapa.altura(o.pos[0], o.pos[2]) : o.pos[1] - meia[1];
      const faixa = [Math.max(pe + PARACHOQUE[0], o.pos[1] - meia[1]), Math.min(pe + PARACHOQUE[1], o.pos[1] + meia[1])] as const;
      if (faixa[1] - faixa[0] < 0.05) continue;
      const lados = ([[1, 0, 0], [-1, 0, 0], [0, 0, 1], [0, 0, -1]] as V3[]).map((l) => girar(o.rot, l));
      const ve = ateOnde(peca, faixa, o.pos, lados);
      const sobra = ve ? Math.max(...ve.map((d, i) => meia[i < 2 ? 0 : 2] - d)) : Infinity;
      maior[o.nome] = Math.max(maior[o.nome] ?? -Infinity, Math.round(sobra * 1000) / 10);
      if (sobra > SOBRA) sobras.push(`${o.nome} ${onde(o.pos)}: ${(sobra * 100).toFixed(1)} cm`);
    }
    console.log(id, 'colisão além do desenho, em cm', maior);
    expect(sobras).toEqual([]);
  });

  it.each(TEM[id])('sem a colisão de %s o teste acusa', (nome) => {
    const resto = mapa.fixos.filter((o) => o.nome !== nome);
    expect(solidos.flat().some((p) => !temCorpo(p, resto))).toBe(true);
  });
});
