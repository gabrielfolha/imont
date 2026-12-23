import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { Bordo } from '../src/bordo';
import { carros } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import type { CarroDaRua } from '../src/fisica/frota';
import { rumoDe } from '../src/fisica/matematica';
import { TURNOS } from '../src/jogo/turno/escala';
import { NO_QUADRO, chegada } from '../src/jogo/turno/lugar';
import { Plantao, RECADO, VOLTA } from '../src/jogo/turno/plantao';
import { lugarEmPalavras, porExtenso } from '../src/jogo/turno/rotulo';
import { Turno } from '../src/jogo/turno/turno';
import { PORTA } from '../src/lugares/restaurante/medidas';
import { centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { APe } from '../src/pessoas/a-pe';
import { PARADO } from '../src/pessoas/andante';
import type { Multidao } from '../src/pessoas/mente/multidao';
import { NADA } from './apoio';
import { MAO, abrir as montar, assentado, escalaDe, semTurno } from './apoio-turno';

const GARAGEM = catalogo.map((c) => c.ficha);
const abrir = (id: string) => montar(escalaDe(id), GARAGEM);
const naVaga = (id: string, f = GARAGEM[0]!) => centrado(vagaDe(id).vaga, f);

describe('o turno num mundo só, a pé e de carro', () => {
  it('antes de o mundo do turno existir, não aponta para lugar nenhum', () => {
    expect(new Plantao(new Turno(escalaDe('vaga-dupla'), GARAGEM)).noMapa).toMatchObject({ destino: null, marcas: [], livres: [] });
  });

  it('o cliente chega dirigindo, para na porta e dá a chave; até lá ninguém toma o volante dele', async () => {
    const { p, plantao, t, piscaram, esperar } = await abrir('primeiro-cliente');
    const marlene = plantao.carro(t.cliente)!;
    const parada = chegada(marlene.carro.ficha, []);
    expect([p.dirigindo, p.dele === marlene]).toEqual([false, true]);
    expect(Math.abs(marlene.objeto.pos[0] - parada.x)).toBeGreaterThan(12);
    expect([marlene.identidade.placa, marlene.identidade.cor]).toEqual([t.cliente.placa, t.cliente.cor.cor]);
    const placas = p.frota.carros.map((c) => c.identidade.placa);
    expect(new Set(placas).size).toBe(placas.length);
    expect(plantao.barra(marlene)).toMatch(/está com Dona Marlene/);
    expect(plantao.pendurada(t.cliente)).toBe(false);
    const levou = esperar(30, NO_QUADRO, () => piscaram.length > 0);
    console.log(`a chave veio em ${levou.toFixed(1)} s`);
    expect(levou).toBeLessThan(14);
    const { pos } = marlene.objeto;
    expect(Math.abs(pos[0] - parada.x)).toBeLessThan(0.4);
    expect(Math.abs(pos[2] - parada.z)).toBeLessThan(0.15);
    expect([marlene.carro.pedais.freioMao, marlene.carro.ocupado]).toEqual([1, false]);
    expect(p.mundo.encostos).toHaveLength(0);
    expect(plantao.barra(marlene)).toBeNull();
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

  it.each(TURNOS.map((t) => [t.id, t] as const))('%s: ninguém nasce dentro de um carro, e o pedido tem dono e lugar', async (id, { pedidos: [pedido], carros: [c] }) => {
    const { p, plantao, t } = await abrir(id);
    expect(p.dirigindo).toBe(false);
    const { x, z } = p.palco.aPe!;
    expect(Math.hypot(x - PORTA.x, z)).toBeLessThan(6);
    expect(z).toBeLessThan(0);
    expect(plantao.rotulo(plantao.carro(t.cliente)!)).toMatchObject({ papel: 'pedido', lugar: pedido!.tipo === 'guardar' ? 'na rua' : lugarEmPalavras(c!.vaga!) });
    p.destruir();
  });

  it('entra em qualquer carro, do turno ou da rua, e o mapa mostra o que o cliente pediu', async () => {
    const { p, plantao, t, esperar } = await abrir('a-conta');
    const celia = plantao.carro(t.cliente)!;
    const outro = p.frota.carros.find((c) => plantao.de(c) && c !== celia)!;
    const vizinho = p.frota.carros.find((c) => !plantao.de(c))!;
    expect(plantao.destino).toMatchObject({ que: 'carro', onde: t.cliente.pose });
    for (const c of [vizinho, outro, celia]) {
      expect(plantao.barra(c)).toBeNull();
      p.assumir(c);
      esperar(0.2);
      expect(t.atual).toBe(plantao.de(c));
      p.largar();
      expect(t.resolvido).toBe(false);
    }
    p.destruir();
  });

  it('entre carros lado a lado, F pega o do cliente, ou o que ele está olhando quando não há cliente esperando', async () => {
    const { p, plantao, t, entrar, levar } = await abrir('vaga-dupla');
    entrar('rita');
    levar({ x: 14.6, z: 14.4, rumo: 0 });
    p.largar();
    const modelo = carros.find((c) => c.ficha.id === p.ficha.id)!;
    const aPe = new APe(new Scene(), { parados: () => [], pessoas: [], outros: [] } as unknown as Multidao, () => undefined);
    aPe.assumir({ partida: p, ficha: p.ficha, modelo: modelo.criar(modelo.ficha), pronto: () => true } as unknown as Bordo);
    const osvaldo = plantao.carro(t.cliente)!;
    const [x, , z] = osvaldo.objeto.pos;
    const rumo = rumoDe(osvaldo.objeto.rot);
    // onde estava o carro da frente: os vizinhos dos dois lados estão mais perto que o do cliente
    aPe.comecar({ x: x + 3.6 * Math.sin(rumo), z: z + 3.6 * Math.cos(rumo), rumo: rumo + Math.PI }, 0);
    aPe.esperado = () => plantao.esperado;
    aPe.dono = (c) => plantao.de(c)?.dono ?? null;
    aPe.passo(1 / 60, PARADO);
    expect(aPe.alvo).toBe(osvaldo);
    expect(aPe.dica).toBe('entrar no carro: Seu Osvaldo');
    aPe.esperado = () => null;
    const vizinhos = [1, -1].map((lado) => {
      aPe.camera.comecar(rumo + Math.PI + (lado * Math.PI) / 2);
      aPe.passo(1 / 60, PARADO);
      return aPe.alvo;
    });
    expect(new Set(vizinhos).size).toBe(2);
    for (const c of vizinhos) expect(c).not.toBe(osvaldo);
    p.destruir();
  });

  it('vaga dupla: diz quem está na frente do carro pedido, até alguém tirar, e o pedido pisca quando ele chega perto', async () => {
    const { p, plantao, t, piscaram, fatos, entrar, levar, esperar } = await abrir('vaga-dupla');
    const [osvaldo, rita] = ['osvaldo', 'rita'].map((id) => plantao.carro(t.carro(id))!) as [CarroDaRua, CarroDaRua];
    expect(plantao.presos).toEqual([rita]);
    expect(plantao.noMapa.marcas).toEqual([{ objeto: rita.objeto, papel: 'prende' }, { objeto: osvaldo.objeto, papel: 'pedido' }]);
    expect([osvaldo, rita].map((c) => porExtenso(plantao.rotulo(c)))).toEqual(['Hatch 91 bege do Seu Osvaldo, vaga B 19', 'Lumiar 4 vinho da Rita do 302, vaga B 13']);
    plantao.procurar('rita');
    expect(piscaram).toEqual(['rita']);
    expect(plantao.destino!.onde.x).toBeCloseTo(t.carro('rita').pose!.x, 1);
    entrar('rita');
    levar(naVaga('6', p.ficha));
    esperar(0.1);
    expect([plantao.presos, plantao.rotulo(rita).papel]).toEqual([[], null]);
    p.largar();
    expect(fatos.map((f) => f.tipo)).toEqual(['largou']);
    expect(plantao.destino!.onde.x).toBeCloseTo(t.carro('osvaldo').pose!.x, 1);
    esperar(0.2, NO_QUADRO);
    expect(piscaram).toEqual(['rita']);
    const { x, z } = t.carro('osvaldo').pose!;
    esperar(0.2, { x, z: z - 8, rumo: 0 });
    expect(piscaram).toEqual(['rita', 'osvaldo']);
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
    expect([plantao.barra(c), plantao.pendurada(t.cliente), plantao.destino]).toEqual([null, true, null]);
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

    const lurdes = entrar('lurdes');
    levar(chegada(p.ficha, []));
    esperar(1);
    expect(t.resolvido).toBe(false);
    olhar(true);
    p.largar();
    expect(fatos.map((f) => f.tipo)).toEqual(['guardou', 'entregou']);
    expect(pagos).toEqual([14]);
    expect(t.ganho).toBe(14);
    expect(plantao.barra(lurdes)).toMatch(/está com Dona Lurdes/);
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

describe('o turno que começa num mundo que já está andando', () => {
  it('os carros chegam todos de uma vez, ninguém para em cima do carro dele, e no fim só sobra o que era dele', async () => {
    const sitio = assentado({ x: 412.6, y: 11.8, z: -233.1, rumo: 0.71 });
    // largou o próprio carro na vaga em que o da Dra. Célia costuma ficar
    const p = await semTurno(GARAGEM, sitio, vagaDe('116').vaga);
    const meu = p.dele;
    p.toques = 3;
    const { missao, mundo } = p;
    const antes = { ...meu.objeto };
    const { plantao, t, fim, entrar, levar, esperar } = await montar(escalaDe('a-conta'), GARAGEM, sitio, p);
    expect([p.dirigindo, p.juiz === plantao, p.dele === meu]).toEqual([false, true, true]);
    const celia = plantao.carro(t.cliente)!;
    expect([t.onde(t.cliente), t.escala.vazias.includes(t.onde(t.cliente))]).toEqual([expect.stringMatching(/^\d+$/), true]);
    // a partida continua com o mesmo mundo, e ninguém nasceu dentro de ninguém
    for (let i = 0; i < 60; i++) p.avancar(1 / 60, () => MAO);
    expect(Math.hypot(meu.objeto.pos[0] - antes.pos[0], meu.objeto.pos[2] - antes.pos[2])).toBeLessThan(0.05);
    expect(plantao.livres.length).toBeGreaterThan(3);
    expect([plantao.barra(meu), plantao.barra(celia), plantao.rotulo(meu).doDono]).toEqual([null, null, 'que é seu']);
    entrar('celia');
    levar(chegada(p.ficha, []));
    esperar(1);
    p.largar();
    esperar(60, undefined, () => fim.length > 0);
    expect(fim).toHaveLength(1);
    // o que ele tinha raspado antes do turno não é da conta de ninguém aqui
    expect([fim[0]!.toques, fim[0]!.ganho]).toEqual([0, 14]);
    plantao.fechar();
    expect([p.frota.carros.length, p.frota.carros[0] === meu, p.dele === meu, p.juiz, p.mundo === mundo, p.missao === missao]).toEqual([1, true, true, null, true, true]);
    p.destruir();
  });
});
