import { describe, expect, it } from 'vitest';
import { ConsultaCidade, type RuaPerto } from '../src/real/consulta';
import { Contramao, naContramao } from '../src/real/contramao';
import type { Estacao, PecaVia, Ponta } from '../src/real/formato';
import { Tecelao } from '../src/real/malha';
import { type Papel, type Traco, eixoPintado, esquinasDe, guiasAmarelas, paradaNaEsquina, pintar, planejarPintura } from '../src/real/pintura';
import { bocasDeContramao, planejarSinais, tecerSinais } from '../src/real/sinalizacao';
import { Pista, tecerVia } from '../src/real/vias';
import { lerCidade } from './apoio-real';

const lisa: Ponta = { cruzamento: false, faixaPedestre: false, linhaPare: false, cede: false };
const esquina: Ponta = { ...lisa, cruzamento: true };
const para: Ponta = { ...esquina, linhaPare: true };

/** Uma rua reta para +Z, longe do centro: a esquerda dela é +X, e a mão de quem segue as estações é -X. */
function rua(outra: Partial<PecaVia> = {}, comprimento = 48): PecaVia {
  const estacoes: Estacao[] = [];
  for (let s = 0; s <= comprimento; s += 4) estacoes.push({ x: 3000, y: 0, z: s, rumo: 0, s });
  return { tipo: 'rua', g: 3.6, calcada: [2, 2], maoUnica: false, faixas: 2, piso: 'asfalto', nome: 'Rua A', trecho: 5, estacoes, rebaixos: [], livres: [], defeitos: [], pontas: [lisa, lisa], ...outra };
}
const papeis = (q: readonly Traco[]) => new Set(q.map((x) => x.papel));
const amarelos = (q: readonly Traco[]) => q.filter((x) => x.tinta === 'tintaAmarela');
/** Trechos em que a esquina tem o PARE escrito no chão, e em que não tem nada pintado. */
const trechoCom = (f: (p: ReturnType<typeof paradaNaEsquina>) => boolean, ponta: 0 | 1) => Array.from({ length: 500 }, (_, k) => k + 1).find((trecho) => f(paradaNaEsquina({ ...rua(), trecho }, ponta)))!;

describe('pintura das ruas: a regra', () => {
  it('rua de bairro não tem linha no meio: só a retenção e o PARE, e nem sempre', () => {
    for (let trecho = 1; trecho < 80; trecho++) {
      const p = papeis(planejarPintura(rua({ trecho, pontas: [esquina, para] })));
      expect([...p].every((x) => x === 'retencao' || x === 'pare')).toBe(true);
    }
    const nada = trechoCom((p) => !p.linha, 1);
    expect(planejarPintura(rua({ trecho: nada, pontas: [esquina, para] }))).toEqual([]);
  });

  it('pedra e terra não têm tinta nenhuma', () => {
    for (const piso of ['paralelepipedo', 'bloquete', 'terra'] as const) {
      for (const tipo of ['rua', 'coletora', 'avenida'] as const) expect(planejarPintura(rua({ piso, tipo, maoUnica: true, pontas: [para, para] }))).toEqual([]);
    }
  });

  it('avenida, coletora e rodovia de mão dupla têm amarelo no meio', () => {
    for (const [tipo, faixas, g] of [['avenida', 2, 4.8], ['avenida', 4, 6.5], ['coletora', 2, 4.4], ['rodovia', 2, 6.1]] as const) {
      const via = rua({ tipo, faixas, g });
      const eixo = planejarPintura(via).filter((q) => q.papel === 'eixo');
      expect(eixo.length).toBeGreaterThan(0);
      expect(eixo.every((q) => q.tinta === 'tintaAmarela' && Math.abs((q.ua[0] + q.ua[1]) / 2 - eixoPintado(via)!) < 0.2)).toBe(true);
    }
  });

  it('mão única não tem amarelo: tem branco tracejado entre as faixas e seta', () => {
    for (const [tipo, faixas, g] of [['avenida', 2, 3.8], ['coletora', 2, 3.8], ['rua', 1, 3.1]] as const) {
      const plano = planejarPintura(rua({ tipo, faixas, g, maoUnica: true, pontas: [esquina, para] }));
      expect(amarelos(plano)).toEqual([]);
      expect(papeis(plano).has('seta')).toBe(true);
      expect(papeis(plano).has('faixa')).toBe(faixas > 1);
    }
  });

  it('a seta aponta para onde as estações andam', () => {
    const plano = planejarPintura(rua({ maoUnica: true, faixas: 1, g: 3.1, pontas: [esquina, esquina] })).filter((q) => q.papel === 'seta');
    const pontas = plano.filter((q) => q.ua[1] - q.ua[0] > 0.5);
    expect(pontas.length).toBe(2);
    for (const p of pontas) {
      // larga no começo, um bico no fim, e a haste acaba onde ela começa
      expect(p.ub[1] - p.ub[0]).toBeLessThan(0.02);
      expect(plano.some((h) => h !== p && Math.abs(h.b - p.a) < 1e-6)).toBe(true);
    }
  });

  it('o PARE fica na mão de quem chega e se lê de lá', () => {
    for (const ponta of [0, 1] as const) {
      const trecho = trechoCom((p) => p.escrita, ponta);
      const via = rua({ trecho, pontas: ponta ? [esquina, para] : [para, esquina] });
      const plano = planejarPintura(via);
      const letras = plano.filter((q) => q.papel === 'pare');
      const meio = (q: Traco) => (q.ua[0] + q.ua[1] + q.ub[0] + q.ub[1]) / 4;
      // quem chega ao fim anda para +Z, com a direita em u negativo; quem chega ao começo, o contrário
      const direita = ponta ? -1 : 1;
      expect(letras.length).toBeGreaterThan(12);
      expect(letras.every((q) => meio(q) * direita > 0)).toBe(true);
      // o P vem antes do E da esquerda para a direita dele
      expect((meio(letras.at(-1)!) - meio(letras[0]!)) * direita).toBeGreaterThan(1);
      // e as letras ficam antes da retenção, que fica antes da esquina
      const longe = (q: Traco) => (ponta ? 48 - (q.a + q.b) / 2 : (q.a + q.b) / 2);
      const retencao = plano.find((q) => q.papel === 'retencao')!;
      expect(Math.min(...letras.map(longe))).toBeGreaterThan(longe(retencao));
      expect(longe(retencao)).toBeLessThan(2);
    }
  });

  it('no semáforo há retenção, sem a palavra', () => {
    const plano = planejarPintura(rua({ trecho: trechoCom((p) => p.escrita, 1), pontas: [esquina, para] }), [false, true]);
    expect([...papeis(plano)]).toEqual(['retencao']);
  });

  it('a esquina em que se para nunca fica sem tinta e sem placa', () => {
    for (let trecho = 0; trecho < 3000; trecho++) for (const ponta of [0, 1] as const) {
      const p = paradaNaEsquina({ ...rua(), trecho }, ponta);
      expect(p.linha || p.placa).toBe(true);
    }
  });

  it('o remendo corta a linha, e a tinta vai por cima do asfalto dos dois lados do lombo', () => {
    const via = rua({ tipo: 'coletora', g: 4.4, nome: 'Rua B', trecho: 9, pontas: [esquina, { ...para, faixaPedestre: true }], defeitos: [{ tipo: 'buraco', s: 41, lado: 0, a: 0.4, b: 0, h: 0.05 }] });
    const t = new Tecelao();
    pintar(t, via, tecerVia(new Tecelao(), via), { farol: () => true, para: () => false });
    const p = new Pista(via);
    let conta = 0;
    for (const m of t.malhas()) {
      expect(m.cores!.length).toBe(m.posicoes.length);
      for (let k = 0; k < m.indices.length; k += 3) {
        const [x, y, z] = [0, 1, 2].map((c) => [0, 1, 2].reduce((s, a) => s + m.posicoes[m.indices[k + a]! * 3 + c]!, 0) / 3) as [number, number, number];
        // só o que está no asfalto: a guia amarela sobe
        if (Math.abs(x - 3000) > via.g - 0.45) continue;
        conta++;
        expect(y - p.em(z, x - 3000)[1]).toBeGreaterThan(0.002);
        expect(Math.hypot(z - 41, x - 3000)).toBeGreaterThan(0.38);
      }
    }
    expect(conta).toBeGreaterThan(20);
  });
});

describe('pintura e placas na cidade gravada', () => {
  // o centro e um pedaço de bairro, com o que houver de avenida e rodovia neles
  const cidade = lerCidade({ i0: -7, j0: -7, i1: 6, j1: 6 });
  const blocos = [...cidade.blocos.values()];
  const vias = blocos.flatMap((b) => b.vias);
  const cruzamentos = blocos.flatMap((b) => b.cruzamentos);
  const esquinas = esquinasDe(blocos);
  const planos = new Map(vias.map((v) => [v, planejarPintura(v, [esquinas.farol(v.estacoes[0]!), esquinas.farol(v.estacoes.at(-1)!)])]));

  it('nenhuma rua de mão única tem amarelo separando faixa', () => {
    const podem: Papel[] = ['lombada', 'ponto'];
    let unicas = 0;
    for (const [v, plano] of planos) {
      if (!v.maoUnica) continue;
      unicas++;
      expect(amarelos(plano).filter((q) => !podem.includes(q.papel))).toEqual([]);
    }
    expect(unicas).toBeGreaterThan(100);
  });

  it('nenhuma rua comum fora do centro tem linha no meio, e as da cidade que têm são as grandes', () => {
    const conta = { com: 0, sem: 0, grandes: 0, falhas: 0 };
    for (const [v, plano] of planos) {
      if (v.maoUnica || v.tipo === 'servico' || v.estacoes.at(-1)!.s - v.estacoes[0]!.s < 20) continue;
      const tem = plano.some((q) => q.papel === 'eixo');
      conta[tem ? 'com' : 'sem']++;
      if (v.tipo === 'rua' && v.faixas < 4 && Math.hypot(v.estacoes[0]!.x, v.estacoes[0]!.z) > 550) expect(tem).toBe(false);
      if (v.tipo === 'rua' || v.piso !== 'asfalto') continue;
      conta.grandes++;
      if (!tem) conta.falhas++;
    }
    console.log(`peças de mão dupla: ${conta.com} com linha amarela, ${conta.sem} sem; das ${conta.grandes} de avenida, coletora e rodovia, ${conta.falhas} perderam todos os traços pelo desgaste`);
    expect(conta.falhas).toBeLessThan(conta.grandes * 0.04);
    expect(conta.sem).toBeGreaterThan(conta.com);
  });

  it('todo quarteirão de mão única asfaltado tem seta, no sentido em que a consulta manda andar', () => {
    const consulta = new ConsultaCidade(cidade.indice, cidade.relevo, blocos);
    const com = new Map<number, { metros: number; setas: number }>();
    let conferidas = 0;
    for (const [v, plano] of planos) {
      if (!v.maoUnica || v.piso !== 'asfalto') continue;
      const p = new Pista(v);
      const pontas = plano.filter((q) => q.papel === 'seta' && q.ua[1] - q.ua[0] > 0.5);
      const t = com.get(v.trecho) ?? { metros: 0, setas: 0 };
      com.set(v.trecho, { metros: t.metros + p.s1 - p.s0, setas: t.setas + pontas.length });
      for (const q of pontas) {
        const u = (q.ua[0] + q.ua[1]) / 2;
        const [base, bico] = [p.em(q.a, u), p.em(q.b, (q.ub[0] + q.ub[1]) / 2)];
        const perto = consulta.ruaPerto(base[0], base[2]);
        // onde outra rua passa colada, a consulta pode responder por ela
        if (perto?.via !== v) continue;
        conferidas++;
        expect(Math.cos(Math.atan2(bico[0] - base[0], bico[2] - base[2]) - consulta.sentidoEm(base[0], base[2])!)).toBeGreaterThan(0.95);
      }
    }
    const longos = [...com.values()].filter((t) => t.metros > 35);
    console.log(`${conferidas} setas conferidas em ${com.size} quarteirões de mão única; ${longos.filter((t) => !t.setas).length} de ${longos.length} com mais de 35 m sem seta`);
    expect(conferidas).toBeGreaterThan(100);
    expect(longos.filter((t) => t.setas === 0)).toEqual([]);
  });

  it('toda boca de contramão tem a placa de sentido proibido virada para o cruzamento', () => {
    let bocas = 0;
    for (const c of cruzamentos) {
      const sinais = planejarSinais(c, esquinas);
      const proibidos = sinais.filter((s) => s.tipo === 'proibido');
      for (const b of bocasDeContramao(c)) {
        bocas++;
        const daqui = proibidos.filter((s) => s.trecho === b.trecho && Math.hypot(s.x - b.estacao.x, s.z - b.estacao.z) < b.g + 3.5);
        expect(daqui.length).toBeGreaterThan(0);
        // quem lê está do lado do cruzamento: a face olha contra o rumo de quem entraria
        for (const s of daqui) expect(s.fx * Math.sin(b.estacao.rumo) + s.fz * Math.cos(b.estacao.rumo)).toBeCloseTo(1, 5);
      }
      // e nenhuma fecha uma rua em que se pode entrar
      for (const s of proibidos) expect(c.bracos.find((b) => b.trecho === s.trecho && b.maoUnica && !b.sai)).toBeDefined();
    }
    console.log(`${bocas} bocas de contramão, todas com placa`);
    expect(bocas).toBeGreaterThan(30);
  });

  it('a seta da esquina aponta para dentro da mão única, e o PARE nunca fica num semáforo', () => {
    let setas = 0;
    for (const c of cruzamentos) for (const s of planejarSinais(c, esquinas)) {
      if (s.tipo === 'pare') expect(c.semaforo).toBe(false);
      if (s.tipo !== 'seta') continue;
      setas++;
      const r = c.bracos.find((b) => b.trecho === s.trecho && b.sai)!;
      const direita = Math.sin(r.estacao.rumo) * s.fz - Math.cos(r.estacao.rumo) * s.fx;
      expect(direita > 0).toBe(s.para === 'direita');
    }
    expect(setas).toBeGreaterThan(30);
  });

  it('cada placa é um pedaço da malha, para o carro derrubar uma sem levar a outra', () => {
    const c = cruzamentos.find((q) => planejarSinais(q, esquinas).length > 1)!;
    const t = new Tecelao();
    const placas = tecerSinais(t, c, esquinas);
    let fim = 0;
    for (const p of placas) {
      expect(p.inicio).toBe(fim);
      expect(p.total).toBeGreaterThan(0);
      fim = p.inicio + p.total;
    }
    expect(fim).toBe(t.indices('placa'));
  });

  it('guia amarela só onde há guia', () => {
    let metros = 0;
    for (const v of vias) for (const q of guiasAmarelas(v)) {
      expect(v.calcada[q.lado > 0 ? 0 : 1]).toBeGreaterThan(0);
      metros += q.b - q.a;
    }
    expect(metros).toBeGreaterThan(500);
  });
});

describe('aviso de contramão', () => {
  const perto = (via: PecaVia, lado: 1 | -1, distancia: number): RuaPerto => ({ via, nome: '', distancia, lado, rumo: 0, s: 24, x: 3000, y: 0, z: 24, onde: 'pista' });
  /** Anda `s` segundos e diz se a luz está acesa. */
  const andar = (r: RuaPerto | null, rumo: number, v: number, s: number) => {
    const c = new Contramao();
    let acesa = false;
    for (let t = 0; t < s; t += 1 / 60) acesa = c.olhar({ ruaPerto: () => r }, 3000, 24, rumo, v, 1 / 60);
    return acesa;
  };

  it('na mão única acende logo para quem vem contra, e só para ele', () => {
    const via = rua({ maoUnica: true, faixas: 1, g: 3.1 });
    expect(andar(perto(via, 1, 0.5), Math.PI, 6, 1.5)).toBe(true);
    expect(andar(perto(via, 1, 0.5), 0, 6, 5)).toBe(false);
    expect(andar(perto(via, 1, 0.5), Math.PI / 2, 6, 5)).toBe(false);
    // de ré ou manobrando devagar, não
    expect(andar(perto(via, 1, 0.5), Math.PI, -3, 5)).toBe(false);
    expect(andar(perto(via, 1, 0.5), Math.PI, 0.8, 5)).toBe(false);
  });

  it('na mão dupla vale a linha amarela, com tempo de passar por um carro parado', () => {
    const via = rua({ tipo: 'coletora', g: 4.4 });
    expect(andar(perto(via, 1, 1.8), 0, 8, 1)).toBe(false);
    expect(andar(perto(via, 1, 1.8), 0, 8, 3)).toBe(true);
    expect(andar(perto(via, -1, 1.8), 0, 8, 5)).toBe(false);
    expect(andar(perto(via, -1, 1.8), Math.PI, 8, 5)).toBe(true);
  });

  it('na rua de bairro sem linha não acende', () => {
    expect(andar(perto(rua(), 1, 1.8), 0, 8, 5)).toBe(false);
    expect(andar(null, 0, 8, 5)).toBe(false);
  });

  it('naContramao olha só rumo e velocidade', () => {
    expect([naContramao(3.1, 0, 5), naContramao(0.3, 0, 5), naContramao(3.1, 0, 1), naContramao(-3.1, 3.1, 5)]).toEqual([true, false, false, false]);
  });
});
