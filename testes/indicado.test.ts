import { describe, expect, it, vi } from 'vitest';
import type { FichaCarro } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import type { CarroDaRua } from '../src/fisica/frota';
import type { Partida } from '../src/jogo/partida';
import { NO_QUADRO, PORTA_DA_CASA, RECEBENDO, vagaEm } from '../src/jogo/turno/lugar';
import { noDesenho } from '../src/jogo/turno/sitio';
import { vagaDe } from '../src/lugares/restaurante/vagas';
import type { Objeto } from '../src/mapa/objetos';
import { Colisao } from '../src/planejador/colisao';
import { recuar } from '../src/planejador/plano';
import { abrir, escalaDe } from './apoio-turno';

vi.setConfig({ testTimeout: 120_000 });

const ficha = (id: string): FichaCarro => catalogo.find((c) => c.ficha.id === id)!.ficha;
/** Rumo de quem está ali e olha para lá. */
const olhando = (de: { x: number; z: number }, para: { x: number; z: number }) => Math.atan2(para.x - de.x, para.z - de.z);
/** Graus que faltam para ficar reto na vaga, de frente ou de ré. */
const torto = (a: number, b: number) => (Math.abs(Math.asin(Math.sin(a - b))) * 180) / Math.PI;

/** O que há em volta deste carro, só na lataria: o pneu dele pode encostar na barra do fundo. */
function lataria(p: Partida, c: CarroDaRua): Colisao {
  const { mapa } = noDesenho();
  const outros = p.frota.carros.filter((o) => o !== c).map((o): Objeto => ({ nome: 'carro', forma: o.objeto.forma, pos: o.objeto.pos, rot: o.objeto.rot }));
  return new Colisao(c.carro.ficha, [...mapa.fixos, ...outros], { altura: mapa.altura, rodavel: () => true });
}

/** Seu cliente parou na faixa, com o manobrista do lado, e pergunta onde larga o carro. */
async function naFaixa(carro: string) {
  const turno = await abrir(escalaDe('primeiro-cliente'), [ficha(carro)]);
  const { t, plantao, esperar, perguntaram } = turno;
  const v = t.visita('marlene');
  esperar(90, RECEBENDO, () => perguntaram.length > 0);
  expect(perguntaram).toEqual(['marlene']);
  const c = plantao.carro(v.carro)!;
  return { ...turno, v, c, pose: () => t.sitio.poseDe(c) };
}

describe('o manobrista indica', () => {
  it.each([['hatch91', '4'], ['hatch91', '8'], ['lumiar4', '3'], ['lumiar4', '18'], ['major', '4'], ['cerrado', '8']])('o dono do %s estaciona sozinho na vaga %s, reto e sem encostar em nada', async (carro, id) => {
    const { t, p, plantao, esperar, v, c, pose, fatos, buzinas } = await naFaixa(carro);
    const { vaga, nome } = vagaDe(id);
    const a = plantao.aceno(RECEBENDO, olhando(RECEBENDO, vaga));
    expect([a?.gesto, a?.dica]).toEqual(['apontar', `indicar a vaga ${nome}: Dona Marlene`]);
    a!.fazer();
    const planta = lataria(p, c);
    let folga = 0.4;
    const levou = esperar(150, PORTA_DA_CASA, () => {
      const { x, z, rumo } = pose();
      const eixo = recuar({ x, z, rumo }, c.carro.ficha.entreEixos / 2);
      while (folga > 0 && !planta.livre(eixo, folga)) folga -= 0.02;
      return v.chaveNaCasa;
    });
    const { x, z, rumo } = pose();
    console.log(`${carro} na ${nome}: ${levou.toFixed(0)} s, ${torto(rumo, vaga.rumo).toFixed(1)} graus, passou a ${folga.toFixed(2)} m do mais perto`);
    expect(v.chaveNaCasa).toBe(true);
    expect(vagaEm(c.carro.ficha, { x, z, rumo, y: 0 })?.id).toBe(id);
    expect(torto(rumo, vaga.rumo)).toBeLessThan(4);
    expect(folga).toBeGreaterThan(0.05);
    expect([v.guardado, v.sozinho, buzinas]).toEqual([true, true, []]);
    expect(fatos.at(-1)).toMatchObject({ tipo: 'guardou', texto: expect.stringContaining(nome) as string });
    // o carro já está no lugar dele: não sobra serviço
    expect(t.pedido).toBeNull();
    p.destruir();
  });

  it('sem ninguém dizer nada, ele espera um instante e larga o carro na faixa como sempre', async () => {
    const { p, esperar, v, pose } = await naFaixa('hatch91');
    const levou = esperar(20, RECEBENDO, () => v.chaveNaCasa);
    expect(levou).toBeLessThan(11);
    expect([v.guardado, v.sozinho, pose().z < 14]).toEqual([false, false, true]);
    p.destruir();
  });

  it('chama quem ainda está na rua, e manda parar quem já passou do portão', async () => {
    const { t, p, plantao, esperar } = await abrir(escalaDe('primeiro-cliente'), [ficha('hatch91')]);
    const v = t.visita('marlene');
    const aceno = () => plantao.aceno(RECEBENDO, RECEBENDO.rumo);
    esperar(60, RECEBENDO, () => aceno()?.gesto === 'chamar');
    aceno()!.fazer();
    // chamou uma vez, chega: ele já viu
    expect(aceno()).toBeNull();
    esperar(30, RECEBENDO, () => aceno()?.gesto === 'parar');
    const c = plantao.carro(v.carro)!;
    expect(c.carro.velocidade).toBeGreaterThan(0.5);
    aceno()!.fazer();
    const levou = esperar(8, RECEBENDO, () => v.chaveNaCasa);
    expect(levou).toBeLessThan(4);
    expect(t.sitio.poseDe(c).z).toBeLessThan(10);
    p.destruir();
  });

  it('de longe ou de costas para a rua, não há a quem acenar', async () => {
    const { t, p, plantao, esperar } = await abrir(escalaDe('primeiro-cliente'), [ficha('hatch91')]);
    expect(plantao.aceno(RECEBENDO, 0)).toBeNull();
    esperar(60, { x: -12.7, z: 14, rumo: 0 }, () => t.visita('marlene').chaveNaCasa);
    expect(plantao.aceno(NO_QUADRO, 0)).toBeNull();
    p.destruir();
  });
});
