import { describe, expect, it } from 'vitest';
import { catalogo } from '../src/garagem/catalogo';
import { Encalhados } from '../src/jogo/turno/encalhados';
import { ateAFaixa, nascentes } from '../src/jogo/turno/rua';
import { Sitio, noDesenho } from '../src/jogo/turno/sitio';
import { RestauranteNaCidade } from '../src/lugares/restaurante/na-cidade';
import type { Pose } from '../src/mapa/vaga';
import { ConsultaCidade } from '../src/real/consulta';
import { lerCidade } from './apoio-real';
import { abrir, escalaDe } from './apoio-turno';

const GARAGEM = catalogo.map((c) => c.ficha);
const { indice, relevo, blocos } = lerCidade();
const cidade = new ConsultaCidade(indice, relevo, blocos.values());
const casa = new RestauranteNaCidade(cidade, cidade.lotes.restaurante!);
const NA_RUA = Math.PI / 2;

/** Um carro da rua nesta posição, a tantos metros da guia. */
const naRua = (s: Sitio, x: number, daGuia: number): Pose => ({ x, z: -s.frente.guia - daGuia, rumo: NA_RUA });

describe.each([['no desenho', noDesenho()], ['na avenida', new Sitio(casa, casa.lugar)]] as const)('de onde vem o próximo cliente, %s', (_nome, s) => {
  it('vem do outro lado do cruzamento, e não do nada na frente do portão', () => {
    expect(nascentes(s)[0]![0]).toBeLessThan(-39);
  });

  it('com um carro parado na guia ou na pista, passa ao lado; com a rua fechada, vem atrás ou na frente dele', () => {
    for (const daGuia of [1.1, 5]) {
      const parado = naRua(s, -24, daGuia);
      const [de] = nascentes(s, [parado]);
      expect(de![0]).toBeLessThan(-39);
      for (const [x, z] of ateAFaixa(s, de!, [parado])) if (Math.abs(x - parado.x) < 4) expect(Math.abs(z - parado.z)).toBeGreaterThan(1.9);
    }
    const fechada = nascentes(s, [naRua(s, -24, 1.6), naRua(s, -24, 4.8)]);
    expect(fechada[0]![0]).toBeGreaterThan(-24 + 5);
    expect(fechada.every(([x]) => x > -24 + 5 || x < -24 - 7)).toBe(true);
  });

  it('com um carro passando, ninguém aparece em cima dele', () => {
    const passa = naRua(s, -43, 2.4);
    const lugares = nascentes(s, [], [passa]);
    expect(lugares.length).toBeGreaterThan(0);
    for (const [x] of lugares) expect(x - passa.x).toBeGreaterThan(8);
    expect(nascentes(s, [], [-45, -33, -21, -9].flatMap((x) => [naRua(s, x, 2.4), naRua(s, x, 4)]))).toEqual([]);
  });
});

it('quem chega depois aparece atrás de quem ainda vem pela rua, e a fila entra na ordem', async () => {
  const escala = escalaDe('a-conta');
  const { p, plantao, t, esperar } = await abrir({ ...escala, jantares: escala.jantares.map((j) => (j.chega === null ? j : { ...j, chega: 2 })) }, GARAGEM);
  const vem = t.visitas.filter((v) => v.fase === 'porVir');
  const x = (id: string) => t.sitio.poseDe(plantao.carro(t.carro(id))!).x;
  const [um, dois] = vem;
  esperar(60, { x: 11, z: 6, rumo: Math.PI }, () => dois!.fase === 'chegando');
  expect(um!.fase === 'chegando' ? x(um!.id) - x(dois!.id) : 9).toBeGreaterThan(8);
  esperar(120, undefined, () => vem.every((v) => v.chaveNaCasa));
  expect(vem.map((v) => v.fase)).toEqual(['jantando', 'jantando', 'jantando']);
  expect(p.toques).toBe(0);
});

describe('o trânsito parado', () => {
  it('quem não sai do lugar deixa de ser trânsito e vira obstáculo, até andar', () => {
    const e = new Encalhados();
    const [quieto, anda] = [{ x: 0, z: 0, rumo: 0 }, { x: 9, z: 0, rumo: 0 }];
    for (let i = 0; i < 40; i++) e.olhar(0.25, [quieto, { ...anda, z: i * 0.2 }]);
    expect([e.parados, e.andando.length]).toEqual([[quieto], 1]);
    e.olhar(0.25, [{ ...quieto, z: 1 }]);
    expect(e.parados).toEqual([]);
  });

  it('um carro enguiçado diante do portão de saída não deixa o turno sem clientes', async () => {
    const { p, plantao, t, passar, esperar } = await abrir(escalaDe('primeiro-cliente'), GARAGEM);
    const enguicado = naRua(t.sitio, -20, 1.4);
    Object.assign(p, { naRua: [enguicado] });
    const v = t.visita('marlene');
    esperar(2);
    passar(30, () => v.fase === 'chegando');
    expect(v.fase).toBe('chegando');
    const dela = plantao.carro(v.carro)!;
    let perto = Infinity;
    esperar(60, { x: 11, z: 6, rumo: Math.PI }, () => {
      const q = t.sitio.poseDe(dela);
      if (Math.abs(q.x - enguicado.x) < 4) perto = Math.min(perto, Math.abs(q.z - enguicado.z));
      return v.chaveNaCasa;
    });
    expect(v.chaveNaCasa, JSON.stringify(t.sitio.poseDe(dela))).toBe(true);
    expect(perto).toBeGreaterThan(1.85);
    expect(p.toques).toBe(0);
  });
});
