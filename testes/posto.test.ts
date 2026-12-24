import { describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import { capacidadeDe } from '../src/fisica/tanque';
import { Posses, type Pressoes, calibragemDe, malandro } from '../src/jogo/posses';
import { Abastecimento, LIBRAS, MURCHO, PRECO_LITRO, calibrar, fala, maisMurcho, maisPerto, ocasiaoDe, paradaDe, todasAsFalas, vazar } from '../src/jogo/posto';
import type { Bloco, Predio } from '../src/real/formato';
import { postoDele } from '../src/real/frentista';
import { gerar, lerCidade } from './apoio-real';

const encher = (a: Abastecimento, segundos = 99): number => {
  let t = 0;
  for (; t < segundos && !a.pronto; t += 1 / 60) a.passo(1 / 60);
  return t;
};

describe('abastecer', () => {
  it('põe o que o dinheiro paga e cobra o preço do totem', () => {
    const a = new Abastecimento(50, 40);
    expect(encher(a)).toBeLessThan(5.1);
    expect(a.posto).toBeCloseTo(50 / PRECO_LITRO, 6);
    expect(a.valor).toBe(50);
    expect(ocasiaoDe(a)).toBe('medio');
  });

  it('para na boca do tanque, e completar enche em poucos segundos', () => {
    const pouco = new Abastecimento(100, 3);
    encher(pouco);
    expect([pouco.posto, pouco.valor, ocasiaoDe(pouco)]).toEqual([3, 18.57, 'completou']);
    const tudo = new Abastecimento('completar', 76);
    expect(encher(tudo)).toBeLessThan(5.1);
    expect(tudo.posto).toBe(76);
    expect(ocasiaoDe(new Abastecimento('completar', 0.1))).toBe('cheio');
  });

  it('soltar o gatilho no meio cobra só o que entrou', () => {
    const a = new Abastecimento(100, 60);
    encher(a, 1);
    expect(a.pronto).toBe(false);
    expect(a.posto).toBeGreaterThan(3);
    expect(a.valor).toBeLessThan(40);
    expect(ocasiaoDe(a)).toBe('parou');
  });
});

describe('pneus', () => {
  it('perdem ar devagar, um mais que os outros, e nunca ficam vazios de tudo', () => {
    const p: Pressoes = [32, 32, 32, 32];
    const fraco = malandro('lumiar4');
    vazar(p, 'lumiar4', 20);
    p.forEach((v, i) => (i === fraco ? expect(v / 32).toBeLessThan(MURCHO) : expect(v).toBeGreaterThan(26)));
    vazar(p, 'lumiar4', 1e4);
    expect(Math.min(...p)).toBe(8);
    const furado: Pressoes = [5, 32, 32, 32];
    vazar(furado, 'lumiar4', 1);
    expect(furado[0]).toBe(5);
  });

  it('calibrar leva os quatro às libras escolhidas, para cima ou para baixo, dentro do que o calibrador aceita', () => {
    const p: Pressoes = [18, 40, 25, 32];
    let t = 0;
    for (; t < 30 && !calibrar(p, [30, 34], 1 / 60); t += 1 / 60);
    expect(p).toEqual([30, 30, 34, 34]);
    expect(t).toBeLessThan(8);
    while (!calibrar(p, [90, 0], 1 / 60));
    expect(p).toEqual([LIBRAS.max, LIBRAS.max, LIBRAS.min, LIBRAS.min]);
  });
});

describe('parada', () => {
  const [a, b] = [{ x: 0, z: 0 }, { x: 0, z: 3.4 }];

  it('é a mais perto do carro, e a pé ele também tem que estar ali', () => {
    expect(paradaDe([a, b], { x: 0.5, z: 0.6 })).toBe(a);
    expect(paradaDe([a, b], { x: 0.5, z: 2.6 })).toBe(b);
    expect(paradaDe([a, b], { x: 9, z: 0 })).toBeNull();
    expect(paradaDe([a, b], { x: 0, z: 0 }, { x: 1.5, z: 0 })).toBe(a);
    expect(paradaDe([a, b], { x: 0, z: 0 }, { x: 12, z: 0 })).toBeNull();
    expect(maisPerto([a, b], { x: 0, z: 10 })).toEqual({ parada: b, distancia: 6.6 });
  });
});

describe('o que sobra de uma partida para a outra', () => {
  it('volta igual: bolso, tanque e cada pneu', () => {
    let guardado = '';
    const p = new Posses(null, (v) => (guardado = JSON.stringify(v)));
    p.dinheiro -= 175.5;
    p.usou('hatch91', { tanque: 3.25, pressao: [20, 30, 29, 28] });
    p.guardar();
    const q = new Posses(JSON.parse(guardado));
    expect(q.dinheiro).toBe(-25.5);
    expect(q.carro(hatch91)).toEqual({ tanque: 3.25, pressao: [20, 30, 29, 28] });
  });

  it('carro nunca usado vem com gasolina para o primeiro dia e um pneu baixo, ainda sem estar murcho', () => {
    const c = new Posses().carro(lumiar4);
    expect(c.tanque / capacidadeDe(lumiar4)).toBeCloseTo(0.7, 5);
    const m = maisMurcho(c.pressao, calibragemDe(lumiar4));
    expect(m).toBeGreaterThan(MURCHO);
    expect(m).toBeLessThan(0.9);
  });

  it('dado estragado não quebra: vale o começo', () => {
    for (const ruim of [null, 7, 'x', [], { dinheiro: 'muito', carros: { hatch91: { tanque: NaN, pressao: [1, 2] } } }]) {
      const p = new Posses(ruim);
      expect(p.dinheiro).toBeGreaterThan(0);
      expect(p.carro(hatch91).tanque).toBeGreaterThan(5);
    }
    expect(new Posses({ carros: { hatch91: { tanque: 900, pressao: [30, 30, 30, 30] } } }).carro(hatch91).tanque).toBe(capacidadeDe(hatch91));
  });
});

it('o frentista fala curto e não se repete em seguida', () => {
  const falas = todasAsFalas();
  expect(new Set(falas).size).toBe(falas.length);
  for (const f of falas) expect(f.length, f).toBeLessThanOrEqual(64);
  let antes = '';
  for (let i = 0; i < 40; i++) {
    const f = fala('chegou', (i * 0.37) % 1, antes);
    expect(f).not.toBe(antes);
    antes = f;
  }
});

describe('posto na cidade', () => {
  const c = lerCidade();
  const todos = [...c.blocos.values()].flatMap((b) => b.predios.filter((p) => p.uso === 'posto').map((p) => ({ b, p })));
  /** O da história é o do lote do índice; os outros são postos de verdade, no endereço deles. */
  const lote = c.indice.lotes!.posto!;
  const meioDaFrente = (p: Predio) => { const [u, v] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!]; return [(u[0] + v[0]) / 2, (u[1] + v[1]) / 2] as const; };
  const naFrente = (p: Predio) => { const [x, z] = meioDaFrente(p); return Math.hypot(x - lote.x, z - lote.z) < 3; };
  const daHistoria = todos.find(({ p }) => naFrente(p))!;
  /** As paradas que ficam no terreno deste posto, e não no do vizinho de bloco. */
  const paradasDe = ({ b, p }: (typeof todos)[number]) => gerar(c, b.i, b.j).paradas.filter((q) => { const [x, z] = meioDaFrente(p); return Math.hypot(q.x - x, q.z - z) < 40; });

  it('o da história é um só, num lote por regra e perto de onde se começa, com bombas e calibrador no plano', () => {
    expect(todos.filter(({ p }) => p.porRegra)).toEqual([daHistoria]);
    const paradas = paradasDe(daHistoria);
    expect(paradas.filter((q) => q.tipo === 'abastecer').length).toBeGreaterThanOrEqual(2);
    expect(paradas.some((q) => q.tipo === 'calibrar')).toBe(true);
    const ys = paradas.map((q) => q.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(1);
    const { x, z } = c.indice.partida;
    expect(maisPerto(paradas, { x, z })!.distancia).toBeLessThan(300);
  });

  it('o carro pisa no piso que se vê, e não na terra que mergulha por baixo dele', () => {
    for (const { b } of todos) pisar(gerar(c, b.i, b.j));
  });

  function pisar(g: ReturnType<typeof gerar>): void {
    const chao = g.malhas.filter((m) => m.nome !== 'colisao');
    const altura = (x: number, z: number): number => {
      let alto = -Infinity;
      for (const { posicoes: p, indices } of chao) {
        for (let k = 0; k < indices.length; k += 3) {
          const [i, j, l] = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3];
          const [ax, az, bx, bz] = [p[i]! - p[l]!, p[i + 2]! - p[l + 2]!, p[j]! - p[l]!, p[j + 2]! - p[l + 2]!];
          const area = ax * bz - az * bx;
          if (Math.abs(area) < 1e-9) continue;
          const [dx, dz] = [x - p[l]!, z - p[l + 2]!];
          const [u, v] = [(dx * bz - dz * bx) / area, (ax * dz - az * dx) / area];
          if (u >= 0 && v >= 0 && u + v <= 1) alto = Math.max(alto, u * p[i + 1]! + v * p[j + 1]! + (1 - u - v) * p[l + 1]!);
        }
      }
      return alto;
    };
    for (const p of g.paradas) {
      const [s, k] = [Math.sin(p.rumo), Math.cos(p.rumo)];
      // o pátio de verdade fica na ladeira: cada roda na sua altura, e o meio do carro onde a parada diz
      const rodas = ([[1.3, 0.74], [1.3, -0.74], [-1.3, 0.74], [-1.3, -0.74]] as const).map(([ao, lado]) => altura(p.x + s * ao + k * lado - g.x0, p.z + k * ao - s * lado - g.z0) - p.y);
      expect(Math.abs(rodas.reduce((a, h) => a + h, 0) / 4), p.tipo).toBeLessThan(0.08);
      expect(Math.max(...rodas) - Math.min(...rodas), p.tipo).toBeLessThan(0.6);
    }
  }

  it('o frentista espera atrás da ilha, fora da faixa dos carros, dos dois lados dela', () => {
    const bombas = paradasDe(daHistoria).filter((q) => q.tipo === 'abastecer');
    for (const p of bombas) {
      const { ilha, espera } = postoDele(p);
      expect(Math.hypot(ilha.x, ilha.z)).toBeCloseTo(1, 6);
      for (const q of bombas) {
        // para o lado e para a frente do ponto em que o carro para
        const [dx, dz] = [espera.x - q.x, espera.z - q.z];
        const lado = Math.abs(dx * Math.cos(q.rumo) - dz * Math.sin(q.rumo));
        expect(lado).toBeGreaterThan(1.3);
      }
    }
  });

  it('onde se abastece a guia está rebaixada na frente, numa entrada e numa saída', () => {
    for (const { b, p } of todos.filter((q) => paradasDe(q).some((k) => k.tipo === 'abastecer'))) entradas(b, meioDaFrente(p));
  });

  function entradas(b: Bloco, [x, z]: readonly [number, number]): void {
    const perto = b.vias.flatMap((q) => q.rebaixos.map((r) => ({ r, e: q.estacoes.reduce((m, e) => (Math.abs(e.s - r.s) < Math.abs(m.s - r.s) ? e : m)) })))
      .filter(({ r, e }) => r.largura >= 5.5 && Math.hypot(e.x - x, e.z - z) < 20);
    expect(new Set(perto.map(({ r }) => r.s.toFixed(1))).size, `posto em ${x.toFixed(0)}, ${z.toFixed(0)}`).toBeGreaterThan(1);
  }
});
