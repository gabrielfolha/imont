import { describe, expect, it } from 'vitest';
import { caixaNoEixo } from '../src/transito/manobra';
import { type Rua, montarBairro } from '../src/transito/bairro';
import { CARRO, type Motorista } from '../src/transito/motorista';
import type { Via } from '../src/transito/rede';
import { type Estorvo, type EventoTransito, PASSO_RUA, Transito } from '../src/transito/transito';

const CALMO = { pressa: 1, folga: 1.3, paciencia: 6, espia: 0.7 };

/** Uma esquina de quatro pontas em z = 0: a rua q chega de baixo, a r segue para cima e a avenida t-u corta as duas. */
function esquina(q: Partial<Rua> = {}, mexer: (v: Via) => Via = (v) => v): Transito {
  const rua = { pista: 8, calcada: 2.5, limite: 9 };
  const b = montarBairro(
    [{ id: 'a', x: 0, z: -160 }, { id: 'b', x: 0, z: 0 }, { id: 'c', x: 0, z: 260 }, { id: 'd', x: -200, z: 0 }, { id: 'e', x: 200, z: 0 }],
    [
      { id: 'q', de: 'a', ate: 'b', ...rua, ...q }, { id: 'r', de: 'b', ate: 'c', ...rua },
      { id: 't', de: 'd', ate: 'b', ...rua, preferencial: true }, { id: 'u', de: 'b', ate: 'e', ...rua, preferencial: true },
    ],
  );
  const t = new Transito({ ...b, vias: new Map([...b.vias].map(([id, v]) => [id, mexer(v)])) });
  t.entradas.escondido = () => false;
  return t;
}

/** Um carro nesta rua que segue reto na esquina. */
function carro(t: Transito, via: string, s: number, v: number): Motorista {
  const m = t.por(CARRO, CALMO);
  t.entradas.fora.delete(m);
  m.guia = (depois) => depois.find((d) => t.rede.vias.get(d)?.passa?.vira === 0);
  m.largar(via, s, v);
  m.guia = (depois) => depois.find((d) => t.rede.vias.get(d)?.passa?.vira === 0);
  m.rota.length = 1;
  m.planejar();
  return m;
}

/** O carro de quem joga com o eixo de trás neste metro da faixa. */
function dele(t: Transito, via: string, s: number, v = 0, vira = 0): Estorvo {
  const p = t.rede.vias.get(via)!.linha.em(s);
  const forma = caixaNoEixo(CARRO, { ...p, rumo: p.rumo + vira });
  return { forma, vx: Math.sin(forma.rumo) * v, vz: Math.cos(forma.rumo) * v, jogador: true };
}

const PARE = { pare: [false, true], placa: [false, true] } as const;

describe('PARE', () => {
  /** Segundos parado na linha, e o menor vão que deixou para quem passava na avenida. */
  function chegar(naAvenida: readonly number[]): { parado: number; saiu: number } {
    const t = esquina(PARE);
    const m = carro(t, 'q:ida', 90, 8);
    for (const s of naAvenida) carro(t, 't:ida', s, 8);
    const linha = t.rede.vias.get('q:ida')!.linha.total;
    let parado = 0;
    for (let k = 0; k < 40 / PASSO_RUA; k++) {
      t.avancar(PASSO_RUA);
      if (m.v < 0.1) parado += PASSO_RUA;
      if (m.v < 0.1 && m.s < linha) expect(linha - m.s).toBeLessThan(5.6);
      if (m.s > linha + 6) return { parado, saiu: t.tempo };
    }
    return { parado, saiu: Infinity };
  }

  it('para de verdade, e com a avenida livre sai logo', () => {
    const { parado, saiu } = chegar([]);
    expect(parado).toBeGreaterThan(0.4);
    expect(parado).toBeLessThan(3);
    expect(saiu).toBeLessThan(20);
  });

  it('vindo gente na avenida, espera passar', () => {
    const { parado, saiu } = chegar([70, 84, 98]);
    expect(parado).toBeGreaterThan(3);
    expect(saiu).toBeLessThan(35);
  });

  it('sem placa chega devagar, olhando, e não para à toa', () => {
    const t = esquina();
    const m = carro(t, 'q:ida', 90, 8);
    const linha = t.rede.vias.get('q:ida')!.linha.total;
    let menor = Infinity;
    while (m.s < linha + 2) {
      t.avancar(PASSO_RUA);
      menor = Math.min(menor, m.v);
      expect(t.tempo).toBeLessThan(20);
    }
    expect(menor).toBeGreaterThan(2);
    expect(menor).toBeLessThan(6);
  });
});

it('na lombada tira o pé, passa inteiro devagar e volta a andar', () => {
  const t = esquina({}, (v) => (v.id === 'r:ida' ? { ...v, baques: [{ s: 100, meia: 0.75, v: 4.4 }] } : v));
  const m = carro(t, 'r:ida', 20, 8);
  let depois = 0;
  let em = 0;
  while (m.s < 150) {
    t.avancar(PASSO_RUA);
    if (m.s > 99.3 && m.s < 100.75 + CARRO.comprimento * 0.8) em = Math.max(em, m.v);
    if (m.s > 110) depois = Math.max(depois, m.v);
    expect(m.v < 0.1).toBe(false);
  }
  expect(em).toBeLessThan(5.2);
  expect(depois).toBeGreaterThan(7);
});

it('não entra no cruzamento com quem joga parado logo depois dele, e segue quando ele anda', () => {
  const t = esquina();
  const m = carro(t, 'q:ida', 100, 8);
  const linha = t.rede.vias.get('q:ida')!.linha.total;
  let s = 3;
  for (let k = 0; k < 14 / PASSO_RUA; k++) {
    t.estorvos = [dele(t, 'r:ida', s)];
    t.avancar(PASSO_RUA);
    expect(m.s).toBeLessThan(linha + 0.2);
  }
  while (m.s < linha + 25) {
    s += 7 * PASSO_RUA;
    t.estorvos = [dele(t, 'r:ida', s, 7)];
    t.avancar(PASSO_RUA);
    expect(t.tempo).toBeLessThan(28);
  }
});

describe('quem joga vem na contramão', () => {
  function encontro(diz: boolean): { buzinas: number; m: Motorista; longe: number } {
    const t = esquina({}, (v) => (diz ? { ...v, diz: true } : v));
    const m = carro(t, 'r:ida', 30, 9);
    let buzinas = 0;
    t.ouvintes.add((e: EventoTransito) => void (e.tipo === 'buzina' && buzinas++));
    let longe = Infinity;
    for (let s = 130; s > m.s + 6 && t.tempo < 12; s -= 7 * PASSO_RUA) {
      t.estorvos = [dele(t, 'r:ida', s, 7, Math.PI)];
      t.avancar(PASSO_RUA);
      longe = s - m.s;
    }
    return { buzinas, m, longe };
  }

  it('freia antes de chegar nele e buzina uma vez', () => {
    const { buzinas, m } = encontro(true);
    expect(m.v).toBeLessThan(2);
    expect(buzinas).toBe(1);
  });

  it('na rua sem pintura freia, mas não reclama: ali todo mundo usa o meio', () => {
    const { buzinas, m } = encontro(false);
    expect(m.v).toBeLessThan(2);
    expect(buzinas).toBe(0);
  });
});

describe('quem quer sair da vaga numa rua cheia', () => {
  /** Segundos até abrir um vão de seis segundos na frente dele. */
  function espera(pede: boolean): number {
    const t = esquina({ limite: 6 });
    const parado = t.por(CARRO, CALMO);
    t.entradas.fora.delete(parado);
    parado.largar('q:ida', 110);
    parado.naVaga = true;
    const faixas = [{ via: 'q:ida', de: 104, ate: 113 }];
    if (pede) parado.pede = { faixas, desde: 0 };
    for (let k = 0; k < 9; k++) carro(t, 'q:ida', 96 - k * 11, 5);
    while (t.tempo < 60) {
      t.avancar(PASSO_RUA);
      if (t.brecha(parado, 'q:ida', 104, 113, 6, 0)) return t.tempo;
    }
    return Infinity;
  }

  it('alguém para e deixa sair, sem esperar a fila acabar', () => {
    expect(espera(true)).toBeLessThan(12);
    expect(espera(false)).toBeGreaterThan(15);
  });
});
