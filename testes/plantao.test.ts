import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { Bordo } from '../src/bordo';
import { carros } from '../src/carros';
import type { CarroDaRua } from '../src/fisica/frota';
import { rumoDe } from '../src/fisica/matematica';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { Partida } from '../src/jogo/partida';
import { type TurnoEscalado, TURNOS } from '../src/jogo/turno/escala';
import { NO_QUADRO, chegada } from '../src/jogo/turno/lugar';
import { Plantao, RECADO } from '../src/jogo/turno/plantao';
import { porExtenso } from '../src/jogo/turno/rotulo';
import { type Fato, type Fechamento, Turno } from '../src/jogo/turno/turno';
import { PORTA } from '../src/lugares/restaurante/medidas';
import { centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { assentar } from '../src/mapa/objetos';
import type { Pose } from '../src/mapa/vaga';
import { APe } from '../src/pessoas/a-pe';
import { PARADO } from '../src/pessoas/andante';
import type { Multidao } from '../src/pessoas/mente/multidao';
import { DT, NADA, jolt } from './apoio';
import { guardar, motorista } from './rota-turno';

const GARAGEM = carros.map((c) => c.ficha);
const turno = (id: string): TurnoEscalado => TURNOS.find((t) => t.id === id)!;
const MAO = { ...NADA, freioMao: 1 };

/** Um turno no mundo dele, com o manobrista a pé, e tudo que ele contou. */
async function abrir(id: string) {
  const plantao = new Plantao(new Turno(turno(id), GARAGEM));
  const { palco, turno: t } = plantao;
  const p = new Partida(await jolt(), t.cliente.ficha, { ...AJUSTES_PADRAO }, 'automatico', undefined, palco);
  plantao.comecar(p);
  const fatos: Fato['tipo'][] = [];
  const fim: Fechamento[] = [];
  const pedidos: string[] = [];
  plantao.aoAcontecer = (f) => fatos.push(f.tipo);
  plantao.aoAcabar = (f) => fim.push(f);
  plantao.aoPedir = () => pedidos.push(t.cliente.id);
  let olhando = false;
  return {
    plantao, p, t, fatos, fim, pedidos,
    olhar: (sim: boolean) => (olhando = sim),
    /** Passa o tempo com ele a pé em `pes`, ou sem mexer em nada no carro. */
    esperar(segundos: number, pes: Pose | null = p.dirigindo ? null : NO_QUADRO) {
      for (let s = 0; s < segundos; s += 1 / 60) {
        p.avancar(1 / 60, () => MAO);
        plantao.avancar(1 / 60, pes, () => olhando);
      }
    },
    /** Entra no carro, se nada barra. */
    entrar(id: string) {
      const c = plantao.carro(t.carro(id))!;
      expect(plantao.barra(c)).toBeNull();
      p.assumir(c);
      return c;
    },
    /** Leva o carro até lá num instante, para o teste não ter que dirigir. */
    levar(ate: Pose) {
      const { pos, rot } = assentar(p.ficha, ate.x, ate.z, ate.rumo, (x, z) => t.mapa.altura(x, z, ate.y));
      p.carro.colocar(pos, rot);
      p.frota.saltar(p.dele);
      // uma acelerada: ele está dirigindo de verdade
      p.avancar(0.05, () => ({ ...NADA, frente: 0.2 }));
      for (let i = 0; i < 60; i++) p.avancar(1 / 60, () => MAO);
    },
  };
}

describe('o turno num mundo só, a pé e de carro', () => {
  it('antes de o mundo do turno existir, não aponta para lugar nenhum', () => {
    const { destino, marcas } = new Plantao(new Turno(turno('vaga-dupla'), GARAGEM));
    expect([destino, marcas]).toEqual([null, []]);
  });

  it('começa a pé, com cada carro como o dono deixou, e o relógio só anda quando ele se mexe', async () => {
    const { p, plantao, t, esperar } = await abrir('primeiro-cliente');
    expect(p.dirigindo).toBe(false);
    expect(plantao.de(p.dele)?.id).toBe('marlene');
    expect([p.dele.identidade.placa, p.dele.identidade.cor]).toEqual([t.cliente.placa, t.cliente.cor.cor]);
    expect(p.dele.carro.pedais.freioMao).toBe(1);
    const placas = p.frota.carros.map((c) => c.identidade.placa);
    expect(new Set(placas).size).toBe(placas.length);
    expect(placas.length).toBeGreaterThan(30);
    esperar(2);
    expect(t.tempo).toBe(0);
    expect(plantao.destino).toMatchObject({ que: 'carro' });
    esperar(1, { ...NO_QUADRO, x: 0 });
    expect(t.tempo).toBeGreaterThan(0.9);
    p.destruir();
  });

  it.each(TURNOS.map((t) => [t.id, t] as const))('%s: ninguém nasce dentro de um carro, e o que se vai dirigir primeiro está à mão ou tem dono e lugar', async (id, { pedidos }) => {
    const { p, plantao, t } = await abrir(id);
    expect(p.dirigindo).toBe(false);
    const { x, z } = p.palco.aPe!;
    expect(Math.hypot(x - PORTA.x, z)).toBeLessThan(6);
    expect(z).toBeLessThan(0);
    if (pedidos[0]!.tipo === 'guardar') expect(Math.hypot(t.cliente.pose!.x - x, t.cliente.pose!.z - z)).toBeLessThan(6);
    expect(plantao.rotulo(plantao.carro(t.cliente)!)).toMatchObject({ papel: 'pedido', lugar: pedidos[0]!.tipo === 'guardar' ? 'na rua' : `vaga ${t.escala.carros[0]!.vaga}` });
    p.destruir();
  });

  it('vaga dupla: diz quem está na frente do carro pedido, até alguém tirar', async () => {
    const { p, plantao, t, entrar, levar, esperar } = await abrir('vaga-dupla');
    const [osvaldo, rita] = ['osvaldo', 'rita'].map((id) => plantao.carro(t.carro(id))!) as [CarroDaRua, CarroDaRua];
    expect(plantao.presos).toEqual([rita]);
    expect(plantao.marcas).toEqual([{ objeto: rita.objeto, papel: 'prende' }, { objeto: osvaldo.objeto, papel: 'pedido' }]);
    expect([osvaldo, rita].map((c) => porExtenso(plantao.rotulo(c)))).toEqual(['Hatch 91 bege do Seu Osvaldo, vaga 19', 'Lumiar 4 vinho da Rita do 302, vaga 13']);
    expect([osvaldo, rita].map((c) => plantao.rotulo(c).papel)).toEqual(['pedido', 'prende']);
    plantao.procurar('rita');
    expect(plantao.destino).toMatchObject({ onde: t.carro('rita').pose });
    entrar('rita');
    levar(centrado(vagaDe('6').vaga, p.ficha));
    esperar(0.1);
    expect([plantao.presos, plantao.rotulo(rita).papel]).toEqual([[], null]);
    p.largar();
    esperar(0.1);
    expect(plantao.rotulo(rita).lugar).toBe('vaga 6');
    expect(plantao.destino).toMatchObject({ que: 'carro', onde: t.cliente.pose });
    p.destruir();
  });

  it('entra em qualquer carro, com chave ou sem, do turno ou da rua, e o mapa mostra o que o cliente pediu', async () => {
    const { p, plantao, t, esperar } = await abrir('a-conta');
    const celia = plantao.carro(t.cliente)!;
    const outro = p.frota.carros.find((c) => plantao.de(c) && c !== celia)!;
    const vizinho = p.frota.carros.find((c) => !plantao.de(c))!;
    for (const c of [celia, outro, vizinho]) expect(plantao.barra(c)).toBeNull();
    expect(plantao.destino).toMatchObject({ que: 'carro', onde: t.cliente.pose });
    for (const c of [vizinho, outro, celia]) {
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

  it('guarda dirigindo de verdade: puxar o freio não termina, descer termina', async () => {
    const { p, plantao, t, fatos, fim, entrar, esperar } = await abrir('primeiro-cliente');
    const trechos = guardar(t, t.cliente);
    t.atual = null;
    entrar('marlene');
    const piloto = motorista(t.cliente, trechos, DT);
    for (let s = 0; s < 400 && !piloto.pronto; s += DT) p.avancar(DT, () => ({ ...NADA, ...piloto.comando(p) }));
    expect(p.toques).toBe(0);
    esperar(1.5);
    expect([fatos, t.resolvido]).toEqual([[], false]);
    p.largar();
    expect(fatos).toEqual(['fechou']);
    expect(t.ganho).toBeGreaterThan(0);
    expect(plantao.destino).toBeNull();
    esperar(RECADO + 0.2);
    expect(fim.map((f) => f.id)).toEqual(['primeiro-cliente']);
    esperar(1);
    expect(fim).toHaveLength(1);
    p.destruir();
  });

  it('três clientes seguidos sem recomeçar: quem chega entra no mapa, e o entregue só vai embora quando ninguém olha', async () => {
    const { p, plantao, t, fatos, fim, pedidos, entrar, levar, esperar, olhar } = await abrir('sexta-a-noite');
    const quantos = p.frota.carros.length;
    const { mundo } = p;
    entrar('juninho');
    levar(centrado(vagaDe('14').vaga, p.ficha));
    p.largar();
    expect(fatos).toEqual(['fechou']);
    esperar(RECADO + 0.2);
    expect(pedidos).toEqual(['lurdes']);

    const lurdes = entrar('lurdes');
    levar(chegada(p.ficha, []));
    esperar(1);
    expect(t.resolvido).toBe(false);
    p.largar();
    expect(fatos).toEqual(['fechou', 'fechou']);
    expect(plantao.barra(lurdes)).toMatch(/dono/);
    olhar(true);
    esperar(2);
    expect(p.frota.carros.length).toBe(quantos);
    olhar(false);
    // ainda está passando pela porta: o carro espera
    esperar(0.5, null);
    expect(p.dele === lurdes).toBe(true);
    esperar(0.1, NO_QUADRO);
    expect([p.dele === lurdes, plantao.carro(t.carro('lurdes')) === null, p.frota.carros.length]).toEqual([false, true, quantos - 1]);

    esperar(RECADO);
    expect(pedidos).toEqual(['lurdes', 'ademir']);
    expect(p.frota.carros.length).toBe(quantos);
    const ademir = entrar('ademir');
    expect(p.missao.instrucao).toMatch(/Ademir/);
    expect(p.encaixe.perto).toBe(false);
    levar(centrado(vagaDe('10').vaga, p.ficha));
    p.largar();
    esperar(RECADO + 0.2);
    expect(fim).toHaveLength(1);
    expect(fim[0]!.servicos).toHaveLength(3);
    expect(p.mundo === mundo && p.dele === ademir).toBe(true);
    p.destruir();
  });

  it('desce sem ter saído do lugar: ninguém reclama; larga na rampa: reclama, e o serviço continua aberto', async () => {
    const { p, t, fatos, entrar, levar } = await abrir('primeiro-cliente');
    entrar('marlene');
    p.avancar(0.1, () => ({ ...NADA, frente: 0.1 }));
    for (let i = 0; i < 90; i++) p.avancar(1 / 60, () => MAO);
    p.largar();
    expect(fatos).toEqual([]);
    entrar('marlene');
    levar({ x: -2, z: 27.4, rumo: -Math.PI / 2, y: 1.3 });
    p.largar();
    expect([fatos, t.resolvido]).toEqual([['recusou'], false]);
    p.destruir();
  });
});
