import { describe, expect, it } from 'vitest';
import { carros } from '../src/carros';
import { NO_QUADRO, chegada } from '../src/jogo/turno/lugar';
import { RECADO, VOLTA } from '../src/jogo/turno/plantao';
import { centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { NADA } from './apoio';
import { MAO, abrir as montar, escalaDe } from './apoio-turno';

const GARAGEM = carros.map((c) => c.ficha);
const abrir = (id: string) => montar(escalaDe(id), GARAGEM);
const naVaga = (id: string, f = GARAGEM[0]!) => centrado(vagaDe(id).vaga, f);

describe('o turno num mundo só, a pé e com chave', () => {
  it('o cliente chega dirigindo, para na porta e dá a chave; até lá o carro é dele', async () => {
    const { p, plantao, t, esperar } = await abrir('primeiro-cliente');
    const marlene = plantao.carro(t.cliente)!;
    const parada = chegada(marlene.carro.ficha, []);
    expect([p.dirigindo, p.dele === marlene]).toEqual([false, true]);
    expect(Math.abs(marlene.objeto.pos[0] - parada.x)).toBeGreaterThan(12);
    expect([marlene.identidade.placa, marlene.identidade.cor]).toEqual([t.cliente.placa, t.cliente.cor.cor]);
    const placas = p.frota.carros.map((c) => c.identidade.placa);
    expect(new Set(placas).size).toBe(placas.length);
    expect(plantao.barra(marlene)).toMatch(/Marlene ainda está com a chave/);
    expect(plantao.chaveCom(t.cliente)).toBe('dono');
    const levou = esperar(30, NO_QUADRO, () => plantao.naMao.size > 0);
    console.log(`a chave veio em ${levou.toFixed(1)} s`);
    expect(levou).toBeLessThan(14);
    const { pos } = marlene.objeto;
    expect(Math.abs(pos[0] - parada.x)).toBeLessThan(0.4);
    expect(Math.abs(pos[2] - parada.z)).toBeLessThan(0.15);
    expect([marlene.carro.pedais.freioMao, marlene.carro.ocupado]).toEqual([1, false]);
    expect(p.mundo.encostos).toHaveLength(0);
    expect([plantao.barra(marlene), plantao.chaveCom(t.cliente)]).toEqual([null, 'voce']);
    expect(plantao.destino).toMatchObject({ que: 'carro' });
    p.destruir();
  });

  it('quem chega para antes de encostar no manobrista e em outro carro', async () => {
    const { p, plantao, t, esperar } = await abrir('primeiro-cliente');
    const marlene = plantao.carro(t.cliente)!;
    const aqui = { x: -10, z: -3.3, rumo: 0 };
    esperar(12, aqui);
    const { pos } = marlene.objeto;
    console.log(`parou a ${(aqui.x - pos[0]).toFixed(1)} m dele`);
    expect(aqui.x - pos[0]).toBeGreaterThan(2.6);
    p.destruir();
  });

  it('só entra em carro de que tem a chave; as outras estão no quadro, e carro da rua não é com ele', async () => {
    const { p, plantao, t, piscaram } = await abrir('a-conta');
    const celia = plantao.carro(t.cliente)!;
    const outro = p.frota.carros.find((c) => plantao.de(c) && c !== celia)!;
    const vizinho = p.frota.carros.find((c) => !plantao.de(c))!;
    expect(plantao.barra(celia)).toMatch(/quadro/);
    expect(plantao.destino).toMatchObject({ que: 'chave' });
    plantao.pegar('celia');
    expect(piscaram).toEqual(['celia']);
    expect(plantao.barra(celia)).toBeNull();
    expect(plantao.destino).toMatchObject({ que: 'carro' });
    expect(plantao.barra(outro)).toMatch(/quadro/);
    expect(plantao.barra(vizinho)).toMatch(/mora/);
    p.destruir();
  });

  it('quem vai tirar outro da frente leva junto a chave do cliente, e o carro pisca quando ele chega perto', async () => {
    const { p, plantao, t, piscaram, fatos, entrar, levar, esperar } = await abrir('vaga-dupla');
    plantao.pegar('rita');
    expect([...plantao.naMao].map((c) => c.id).sort()).toEqual(['osvaldo', 'rita']);
    expect(plantao.destino!.onde.x).toBeCloseTo(t.carro('rita').pose!.x, 1);
    entrar('rita');
    levar(naVaga('6', p.ficha));
    p.largar();
    expect(fatos.map((f) => f.tipo)).toEqual(['largou']);
    expect(plantao.destino!.onde.x).toBeCloseTo(t.carro('osvaldo').pose!.x, 1);
    esperar(0.2, NO_QUADRO);
    expect(piscaram).toEqual(['rita']);
    const { x, z } = t.carro('osvaldo').pose!;
    esperar(0.2, { x, z: z - 8, rumo: 0 });
    expect(piscaram.filter((id) => id === 'osvaldo')).toHaveLength(1);
    p.destruir();
  });

  it('puxar o freio não termina, descer termina, e a chave volta ao quadro; quem jantou chama quando ele volta', async () => {
    const { p, plantao, t, fatos, pedidos, chave, entrar, levar, esperar } = await abrir('primeiro-cliente');
    chave('marlene');
    const c = entrar('marlene');
    levar(naVaga('3', p.ficha));
    esperar(1.5);
    expect([fatos, t.resolvido]).toEqual([[], false]);
    p.largar();
    expect(fatos.map((f) => f.tipo)).toEqual(['guardou']);
    expect(plantao.barra(c)).toMatch(/quadro/);
    expect(plantao.destino).toBeNull();
    // longe da porta, o jantar dura mais
    esperar(RECADO + 4, { ...t.cliente.pose!, x: 10 });
    expect(pedidos).toEqual([]);
    esperar(0.2);
    expect([pedidos, t.pedido.tipo]).toEqual([['marlene'], 'buscar']);
    p.destruir();
  });

  it('três clientes seguidos sem recomeçar: quem chega entra no mapa, e quem recebe o carro vai embora com ele', async () => {
    const cena = await abrir('sexta-a-noite');
    const { p, plantao, t, fatos, pedidos, pagos, chave, entrar, levar, esperar, olhar } = cena;
    const quantos = p.frota.carros.length;
    const { mundo } = p;
    chave('juninho');
    entrar('juninho');
    levar(naVaga('14', p.ficha));
    p.largar();
    esperar(VOLTA + RECADO + 1, undefined, () => pedidos.length > 0);
    expect(pedidos).toEqual(['lurdes']);

    // a chave da próxima está no quadro
    const lurdes = plantao.carro(t.cliente)!;
    expect(plantao.barra(lurdes)).toMatch(/quadro/);
    plantao.pegar('lurdes');
    entrar('lurdes');
    levar(chegada(p.ficha, []));
    esperar(1);
    expect(t.resolvido).toBe(false);
    olhar(true);
    p.largar();
    expect(fatos.map((f) => f.tipo)).toEqual(['guardou', 'entregou']);
    expect(pagos).toEqual([14]);
    expect(t.ganho).toBe(14);
    expect(plantao.barra(lurdes)).toMatch(/já está com/);
    const saiu = lurdes.objeto.pos[0];
    esperar(6);
    console.log(`foi embora ${(lurdes.objeto.pos[0] - saiu).toFixed(1)} m em 6 s`);
    expect(lurdes.objeto.pos[0] - saiu).toBeGreaterThan(10);
    expect(p.frota.carros).toContain(lurdes);
    olhar(false);
    esperar(12);
    expect(p.frota.carros).not.toContain(lurdes);
    expect(plantao.carro(t.carro('lurdes'))).toBeNull();

    expect(pedidos).toEqual(['lurdes', 'ademir']);
    expect(p.frota.carros.length).toBe(quantos);
    chave('ademir');
    const ademir = entrar('ademir');
    expect(p.missao.instrucao).toMatch(/Ademir/);
    levar(naVaga('10', p.ficha));
    p.largar();
    expect(p.mundo === mundo && p.dele === ademir).toBe(true);
    p.destruir();
  });

  it('desce sem ter saído do lugar: ninguém reclama; larga na rampa: reclama, e o serviço continua aberto', async () => {
    const { p, t, fatos, chave, entrar, levar } = await abrir('primeiro-cliente');
    chave('marlene');
    entrar('marlene');
    p.avancar(0.1, () => ({ ...NADA, frente: 0.1 }));
    for (let i = 0; i < 90; i++) p.avancar(1 / 60, () => MAO);
    p.largar();
    expect(fatos).toEqual([]);
    entrar('marlene');
    levar({ x: -2, z: 27.4, rumo: -Math.PI / 2, y: 1.3 });
    p.largar();
    expect([fatos.map((f) => f.tipo), t.resolvido]).toEqual([['recusou'], false]);
    p.destruir();
  });
});
