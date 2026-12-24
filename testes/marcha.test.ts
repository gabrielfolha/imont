import { describe, expect, it } from 'vitest';
import { RITMO } from '../src/pessoas/andante';
import { Animador } from '../src/pessoas/anim/animador';
import { JEITOS, jeitoDe } from '../src/pessoas/anim/jeitos';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { criarEsqueleto } from '../src/pessoas/esqueleto';
import { NA_LISTA, doPovo } from '../src/pessoas/povo';
import { type Medida, type Quadro, andar } from './passada';

/** A tecla apertada até onde dá 1,3 m/s, o passo de quem anda na rua. */
const NA_RUA = 1.3 / RITMO.andar;
const depois = (m: Medida, t: number): Quadro[] => m.quadros.filter((q) => q.t > t);
const faixa = (l: number[]) => ({ min: Math.min(...l), max: Math.max(...l) });
/** Os quadros em que o pé esquerdo acabou de encostar ou está para sair. */
const trocas = (l: Quadro[], sentido: 'pousa' | 'sai') => l.filter((q, i) => i > 0 && i < l.length - 1 && (sentido === 'pousa' ? q.pes.E.noChao && !l[i - 1]!.pes.E.noChao : q.pes.E.noChao && !l[i + 1]!.pes.E.noChao));

describe('andar como gente', () => {
  const m = andar(() => ({ frente: NA_RUA }), 8);
  const l = depois(m, 2);
  const pousos = trocas(l, 'pousa');

  it('a passada e a cadência são as de quem anda a 1,3 m/s', () => {
    const ciclo = (pousos.at(-1)!.t - pousos[0]!.t) / (pousos.length - 1);
    expect(2 / ciclo).toBeGreaterThan(1.85);
    expect(2 / ciclo).toBeLessThan(2.1);
    expect(1.3 * ciclo).toBeGreaterThan(1.22);
    expect(1.3 * ciclo).toBeLessThan(1.42);
  });
  // na gravação o joelho de apoio chega a 30°
  it('o joelho dobra uns 60° no ar e uns 30° quando recebe o peso, e já sai do chão dobrado', () => {
    const noAr = faixa(l.filter((q) => !q.pes.E.noChao).map((q) => q.pes.E.joelho));
    expect(noAr.max).toBeGreaterThan(54);
    expect(noAr.max).toBeLessThan(68);
    const cheio = faixa(l.filter((q) => q.pes.E.noChao && q.pes.E.calcanhar < 0.01).map((q) => q.pes.E.joelho));
    expect(cheio.max).toBeGreaterThan(14);
    expect(cheio.max).toBeLessThan(34);
    for (const q of trocas(l, 'sai')) expect(q.pes.E.joelho).toBeGreaterThan(28);
  });
  it('encosta o calcanhar primeiro e solta a ponta por último', () => {
    for (const q of pousos) expect(q.pes.E.inclina).toBeLessThan(-8);
    for (const q of trocas(l, 'sai')) expect(q.pes.E.inclina).toBeGreaterThan(40);
  });
  it('o corpo sobe e desce uns 4 cm e vai um pouco à frente', () => {
    const q = faixa(l.map((x) => x.quadril));
    expect(q.max - q.min).toBeGreaterThan(0.025);
    expect(q.max - q.min).toBeLessThan(0.058);
    const t = faixa(l.map((x) => x.tronco));
    expect(t.min).toBeGreaterThan(2);
    expect(t.max).toBeLessThan(6);
  });
});

describe('correr como gente', () => {
  const l = depois(andar(() => ({ frente: 1, correr: true }), 6), 2);
  it('tem fase no ar, joelho alto e nunca trava a perna no chão', () => {
    const voa = l.filter((q) => !q.pes.E.noChao && !q.pes.D.noChao).length / l.length;
    expect(voa).toBeGreaterThan(0.25);
    expect(voa).toBeLessThan(0.6);
    expect(faixa(l.map((q) => q.pes.E.joelho)).max).toBeGreaterThan(84);
    expect(faixa(l.filter((q) => q.pes.E.noChao).map((q) => q.pes.E.joelho)).max).toBeLessThan(60);
  });
});

describe('a gente na rua', () => {
  it('cada um tem o seu ritmo: ninguém marcha junto', () => {
    const passos = Array.from({ length: 12 }, (_, i) => {
      const a = sortearAparencia(100 + i);
      const anim = new Animador(criarEsqueleto(a), a, 100 + i, () => 0);
      const c = { x: 0, y: 0, z: 0, rumo: 0, vx: 0, vz: 1.3 };
      anim.colocar(c);
      let voltas = 0;
      for (let [t, antes] = [0, 0]; t < 12; t += 1 / 30) {
        c.z += 1.3 / 30;
        anim.atualizar(1 / 30, c);
        if (anim.passos.fase < antes - 0.5) voltas++;
        antes = anim.passos.fase;
      }
      return voltas + anim.passos.fase;
    });
    const media = passos.reduce((a, x) => a + x, 0) / passos.length;
    expect(Math.max(...passos) - Math.min(...passos)).toBeGreaterThan(1);
    for (const p of passos) expect(Math.abs(p / media - 1)).toBeLessThan(0.4);
  });
});

describe('cada um anda de um jeito', () => {
  it.each(Object.entries(JEITOS))('%s: o pé não escorrega, e a mão ocupada volta para o lugar', (_n, j) => {
    // anda na sua velocidade, para e anda de novo
    const v = (t: number) => j.passo * (t < 3 ? 1 : t < 3.4 ? (3.4 - t) / 0.4 : t < 4.4 ? 0 : Math.min(1, (t - 4.4) / 0.4));
    let z = 0;
    const m = andar(() => ({}), 7, undefined, (_c, t) => ({ x: 0, y: 0, z: (z += v(t) / 60), rumo: 0, vx: 0, vz: v(t) }), j);
    expect(m.escorregou.length).toBeGreaterThan(6);
    expect(Math.max(...m.escorregou)).toBeLessThan(0.03);
    expect(Math.max(...depois(m, 0.5).map((q) => q.estalo))).toBeLessThan(33);
  });
  it('na calçada cheia há pelo menos seis jeitos e quatro velocidades, e ninguém corre', () => {
    const l = Array.from({ length: 24 }, (_, i) => jeitoDe(doPovo(NA_LISTA.rua + i), 11 + i));
    expect(new Set(l.map((j) => `${j.passo} ${j.passada}`)).size).toBeGreaterThan(6);
    expect(new Set(l.map((j) => j.maos)).size).toBeGreaterThan(2);
    const passos = l.map((j) => j.passo);
    expect(Math.max(...passos) - Math.min(...passos)).toBeGreaterThan(0.5);
    expect(Math.max(...passos)).toBeLessThan(1.8);
  });
});

describe('o pé não escorrega', () => {
  it.each([
    ['anda e para', (t: number) => ({ frente: t > 0.5 && t < 2.6 ? 1 : 0 }), 4],
    ['corre e para', (t: number) => ({ frente: t > 0.5 && t < 2.6 ? 1 : 0, correr: true }), 4.5],
    ['anda, corre e anda', (t: number) => ({ frente: 1, correr: t > 1.5 && t < 3.5 }), 5],
    ['vira a esquina', (t: number) => (t < 1.5 ? { frente: 1 } : { lado: 1 }), 3.5],
    ['dá meia-volta', (t: number) => ({ frente: t < 1.5 ? 1 : -1 }), 4],
    ['faz uma curva larga', (t: number) => ({ frente: Math.cos(t * 0.9), lado: Math.sin(t * 0.9) }), 6],
    ['parado, sai para trás', (t: number) => ({ frente: t < 1 ? 0 : -1 }), 3],
  ] as const)('%s: menos de 3 cm por passo, sem tranco', (_n, roteiro, segundos) => {
    const m = andar(roteiro, segundos);
    expect(m.escorregou.length).toBeGreaterThan(2);
    expect(m.escorregou.reduce((a, x) => a + x, 0) / m.escorregou.length).toBeLessThan(0.025);
    expect(Math.max(...m.escorregou)).toBeLessThan(0.03);
    expect(Math.max(...m.quadros.map((q) => q.tranco))).toBeLessThan(60);
  });
  // a tecla muda em qualquer hora do passo: nenhuma perna pula de lugar e o corpo não dá soco
  it.each([
    ['sai correndo', (p: number) => (t: number) => ({ frente: t > 0.8 + p ? 1 : 0, correr: true }), 2.2],
    ['corre e para', (p: number) => (t: number) => ({ frente: t < 1.4 + p ? 1 : 0, correr: true }), 2.9],
    ['passa a correr', (p: number) => (t: number) => ({ frente: 1, correr: t > 1.4 + p }), 2.6],
    ['vira a esquina', (p: number) => (t: number) => (t < 1.4 + p ? { frente: 1 } : { lado: 1 }), 2.8],
    ['dá meia-volta', (p: number) => (t: number) => ({ frente: t < 1.4 + p ? 1 : -1 }), 3.2],
    ['dá meia-volta correndo', (p: number) => (t: number) => ({ frente: t < 1.4 + p ? 1 : -1, correr: true }), 3.2],
    ['parado, sai para trás', (p: number) => (t: number) => ({ frente: t < 0.8 + p ? 0 : -1 }), 2.4],
  ] as const)('%s em qualquer hora do passo', (_n, roteiro, segundos) => {
    for (let n = 0; n < 8; n++) {
      const m = andar(roteiro(n * 0.08), segundos);
      const l = depois(m, 0.3);
      expect(Math.max(...l.map((q) => q.estalo))).toBeLessThan(33);
      expect(Math.max(...l.map((q) => q.tranco))).toBeLessThan(60);
      expect(Math.max(...m.escorregou)).toBeLessThan(0.03);
    }
  });
  it('parar em qualquer ponto do passo não faz o corpo pular', () => {
    for (let n = 0; n < 8; n++) {
      const para = 1.6 + n * 0.07;
      const l = depois(andar((t) => ({ frente: t < para ? 1 : 0 }), para + 1.4), para);
      expect(Math.max(...l.map((q) => q.tranco))).toBeLessThan(45);
    }
  });
  it('parado, os pés ficam onde estão e o corpo respira', () => {
    const l = andar(() => ({}), 6).quadros;
    const q = faixa(l.map((x) => x.quadril));
    expect(q.max - q.min).toBeLessThan(0.03);
    expect(new Set(l.map((x) => x.tronco.toFixed(3))).size).toBeGreaterThan(50);
  });
});

describe('o pé acerta a altura do piso', () => {
  const degraus = (z: number) => 0.17 * Math.max(0, Math.min(8, Math.floor((z - 3) / 0.29) + 1));
  it.each([
    ['guia acima', (z: number) => (z > 3 ? 0.15 : 0)],
    ['guia abaixo', (z: number) => (z > 3 ? 0 : 0.15)],
    ['rampa de 20% acima', (z: number) => Math.max(0, z - 3) * 0.2],
    ['rampa de 20% abaixo', (z: number) => -Math.max(0, z - 3) * 0.2],
    ['escada acima', degraus],
    ...[0, 0.1, 0.2].map((d) => [`escada abaixo, começando ${d} m antes`, (z: number) => degraus(8.6 - d - z)] as const),
  ] as const)('%s', (_n, piso) => {
    const l = andar(() => ({ frente: 1 }), 4.5, piso).quadros;
    for (const q of l) {
      for (const p of [q.pes.E, q.pes.D]) {
        if (!p.noChao) continue;
        expect(Math.min(p.calcanhar, p.bola)).toBeGreaterThan(-0.02);
        expect(Math.min(p.calcanhar, p.bola)).toBeLessThan(0.058);
      }
    }
    expect(Math.max(...l.map((q) => q.tranco))).toBeLessThan(110);
  });
});
