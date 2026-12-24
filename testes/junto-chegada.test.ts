import { describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import type { FichaCarro } from '../src/carros';
import { emVolta } from '../src/fisica/matematica';
import { Chegada, type JaEstava, type QuemChega, aoLado } from '../src/junto/chegada';
import { seCobrem } from '../src/junto/corpo-do-amigo';
import type { Pose } from '../src/mapa/vaga';
import { type Forma2, formaDoCarro } from '../src/pessoas/mente/plano';
import { ConsultaCidade } from '../src/real/consulta';
import { calcadaPerto, vagaPerto } from '../src/real/destino';
import { lerCidade } from './apoio-real';

const { indice, relevo, blocos } = lerCidade();
const cidade = new ConsultaCidade(indice, relevo, blocos.values());
/** Uma rua do centro: onde todos nascem, a pé na calçada e com o carro ao lado. */
const CARRO = vagaPerto(cidade, [], lumiar4, { x: -10.7, z: 134 })!;
const PE = calcadaPerto(cidade, [], CARRO)!;

interface Um {
  ordem: number | null;
  pe: Pose;
  carro: Pose;
  ficha: FichaCarro;
  andando: boolean;
  mudancas: number;
  chegada: Chegada;
}

const noLugar = ({ x, z, rumo }: Pose) => ({ pos: [x, cidade.altura(x, z), z] as const, rot: emVolta([0, 1, 0], rumo) });

/** Tantos jogadores no mesmo ponto. O que um vê do outro é de `atraso` passos atrás. */
function nascer(quantos: number, atraso = 2): { todos: Um[]; passar(passos: number): void } {
  const todos: Um[] = [];
  const antes: { ordem: number | null; pe: Pose; carro: Pose }[][] = [];
  for (let i = 0; i < quantos; i++) {
    const um: Um = { ordem: null, pe: PE, carro: CARRO, ficha: i % 2 ? hatch91 : lumiar4, andando: false, mudancas: 0, chegada: null! };
    const jogo: QuemChega = {
      mapas: cidade,
      get ordem() { return um.ordem; },
      get pessoa() { return um.pe; },
      get carro() { return { ...noLugar(um.carro), ficha: um.ficha, andando: um.andando }; },
      amigos: () => (antes.at(-1 - atraso) ?? []).flatMap((o, k): JaEstava[] => (k === i ? [] : [{ ordem: o.ordem, ficha: todos[k]!.ficha, pessoa: o.pe, carro: noLugar(o.carro) }])),
      coisas: (_, semOCarro) => todos.flatMap((o): Forma2[] => (o === um && semOCarro ? [] : [formaDoCarro(o.ficha, o.carro.x, o.carro.z, o.carro.rumo)])),
      porDePe: (p) => ((um.pe = p), um.mudancas++, true),
      estacionar: (p) => ((um.carro = p), um.mudancas++, true),
    };
    um.chegada = new Chegada(jogo);
    todos.push(um);
  }
  let t = 0;
  return { todos, passar(passos) {
    for (let n = 0; n < passos; n++) {
      antes.push(todos.map(({ ordem, pe, carro }) => ({ ordem, pe, carro })));
      t += 0.15;
      for (const um of todos) um.chegada.passo(t);
    }
  } };
}

/** Quem está dentro de quem: pessoas a menos de um metro, e carros que se cobrem. */
function sobrepostos(todos: Um[]): string[] {
  return todos.flatMap((a, i) => todos.slice(i + 1).flatMap((b, k) => [
    ...(Math.hypot(a.pe.x - b.pe.x, a.pe.z - b.pe.z) < 1 ? [`pessoas ${i} e ${i + 1 + k}`] : []),
    ...(seCobrem(a.ficha, noLugar(a.carro), b.ficha, noLugar(b.carro)) ? [`carros ${i} e ${i + 1 + k}`] : []),
  ]));
}

describe('quem começa uma partida nova na sala', () => {
  it('nasce um passo ao lado de quem já estava, na mesma calçada, com o carro na vaga seguinte', () => {
    const { todos: [a, b], passar } = nascer(2);
    // os números só são conhecidos depois de já se verem, como na rede de verdade
    passar(8);
    expect(sobrepostos([a!, b!])).toHaveLength(2);
    [a!.ordem, b!.ordem] = [0, 1];
    passar(8);
    expect(sobrepostos([a!, b!])).toEqual([]);
    expect(a!.mudancas).toBe(0);
    expect(Math.hypot(a!.pe.x - b!.pe.x, a!.pe.z - b!.pe.z)).toBeCloseTo(1.2, 1);
    expect(cidade.ruaPerto(b!.pe.x, b!.pe.z)).toMatchObject({ onde: 'calcada', lado: cidade.ruaPerto(PE.x, PE.z)!.lado });
    expect(cidade.ruaPerto(b!.carro.x, b!.carro.z)!.onde).toBe('pista');
    expect(Math.hypot(a!.carro.x - b!.carro.x, a!.carro.z - b!.carro.z)).toBeLessThan(25);
  });

  it('cabem seis, ainda que cheguem todos juntos', () => {
    const { todos, passar } = nascer(6);
    todos.forEach((um, i) => (um.ordem = i));
    passar(80);
    expect(sobrepostos(todos)).toEqual([]);
    for (const { pe, carro } of todos) {
      expect(cidade.ruaPerto(pe.x, pe.z)!.onde).toBe('calcada');
      expect(cidade.ruaPerto(carro.x, carro.z)!.onde).toBe('pista');
      expect(Math.hypot(pe.x - PE.x, pe.z - PE.z)).toBeLessThan(9);
    }
  });

  it('quem já saiu andando ou dirigindo não é puxado de volta', () => {
    const { todos: [a, b], passar } = nascer(2);
    [a!.ordem, b!.ordem] = [0, 1];
    passar(8);
    b!.pe = { ...b!.pe, x: b!.pe.x + 5 };
    b!.andando = true;
    passar(2);
    Object.assign(b!, { pe: { ...PE }, carro: { ...CARRO }, mudancas: 0 });
    passar(8);
    expect(b!.mudancas).toBe(0);
  });

  it('com a calçada tomada dos dois lados, fica no lugar livre mais perto', () => {
    const r = cidade.ruaPerto(PE.x, PE.z)!;
    const gente = [-2, -1, 0, 1, 2].map((k) => ({ x: PE.x + Math.sin(r.rumo) * 1.2 * k, z: PE.z + Math.cos(r.rumo) * 1.2 * k }));
    const p = aoLado(cidade, [], gente, PE)!;
    expect(Math.min(...gente.map((o) => Math.hypot(o.x - p.x, o.z - p.z)))).toBeGreaterThan(1.1);
    expect(Math.hypot(p.x - PE.x, p.z - PE.z)).toBeLessThan(5);
  });
});
