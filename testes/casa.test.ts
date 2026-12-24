/// <reference types="node" />
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Mesh, ShaderLib, Vector3 } from 'three';
import { afterEach, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { assentar } from '../src/casa/assentar';
import { Claridade, Vidro, ambientar, salaEm } from '../src/casa/claridade';
import { daDireita, daEsquerda } from '../src/casa/geminadas';
import { CasaNoJogo } from '../src/casa/ligacao';
import { numerar } from '../src/casa/obra';
import { ESPERA } from '../src/casa/portao';
import { sobrado } from '../src/casa/sobrado';
import { CLASSES } from '../src/cenario/camadas';
import type { MateriaisMalha } from '../src/cenario/malha';
import { Lampadas } from '../src/cenario/luzes';
import { criarMestre } from '../src/cenario/superficie';
import { catalogo } from '../src/garagem/catalogo';
import { levar, trazer } from '../src/mapa/pedaco';
import { formaDoCarro } from '../src/pessoas/mente/plano';
import { detalharBloco } from '../src/real/gerar';
import { carroDoLote } from '../src/real/moradas';
import { HORAS_DE_DORMIR, TODAS_AS_HORAS, modeloPor } from '../src/real/parados';
import { EnsaioDeCasa, QUADRO } from './apoio-casa';
import { emVolta, gerar, lerCidade } from './apoio-real';

const planta = assentar(sobrado);
/** O meio do vão do portão e o da garagem, no lote. */
const NO_PORTAO = (planta.portao.de + planta.portao.ate) / 2;
const area = (nome: string) => planta.andares[0]!.comodos.find((c) => c.nome === nome)!.area;
const GARAGEM = area('garagem');
const NA_GARAGEM = (GARAGEM[0] + GARAGEM[2]) / 2;
/** O mais comprido e o mais largo que quem joga pode ter. */
const major = catalogo.find((c) => c.id === 'major')!.ficha;

/** Da garagem para a sala, a cozinha, a escada em U, o corredor, o quarto da frente e a sacada. */
const DA_GARAGEM_PARA_CIMA = [[-0.55, 6.5], [-0.55, 8.02], [1.33, 8.02], [1.33, 11.3], [0.65, 11.9], [0.5, 13], [-0.3, 13.8], [-2.9, 13.8], [-2.9, 12.65], [-0.2, 12.65], [0.9, 12.9], [0.9, 7.6], [2.3, 7.6], [2.3, 6.25]] as const;
/** As duas geminadas ao lado, com a planta virada: nelas a esquerda é a direita. */
const VIZINHAS = { direita: assentar(daDireita, true), esquerda: assentar(daEsquerda, true) };
const virado = (caminho: readonly (readonly [number, number])[]) => caminho.map(([u, v]) => [-u, v] as const);
/** Do lado da cama para o corredor, a escada, a cozinha, a sala, a garagem e a porta do motorista. */
const DA_CAMA_AO_CARRO = [[0.9, 9], [0.9, 12.6], [-0.4, 12.65], [-2.9, 12.65], [-2.9, 13.8], [-0.4, 13.8], [0.1, 12.8], [-0.7, 12.4], [-0.7, 11.4], [NA_GARAGEM, 11.4], [-3.05, 11.2], [-3.05, 8.8]] as const;

let e: EnsaioDeCasa;
afterEach(() => e?.fim());

/** Espera o portão acabar de andar. */
const portaoParado = (limite = 12) => {
  const ate = e.tempo + limite;
  while (e.casa.portao.quer && e.tempo < ate) e.rodar(QUADRO);
  return e.casa.portao;
};

describe('portão da casa do personagem', () => {
  it('abre com a tecla de dentro do carro que chega devagar, e o carro entra na garagem sem encostar em nada', async () => {
    e = await EnsaioDeCasa.abrir(hatch91);
    e.estacionar(NO_PORTAO, -7);
    e.rodar(1);
    expect(e.casa.dica).toBe('abrir o portão');
    expect(e.casa.agir(e.morador())).toBe(true);
    const antes = e.tempo;
    const portao = portaoParado();
    console.log(`o portão abriu em ${(e.tempo - antes).toFixed(1)} s`);
    expect(portao.x).toBe(portao.vao);
    expect(e.tempo - antes).toBeLessThan(6);
    e.toques = 0;
    // vai devagar, mirando no meio da garagem, e freia lá dentro
    e.rodar(16, () => {
      const { u, v } = e.carro;
      const { velocidade } = e.passeio.carro;
      if (v > 8.2) return { frente: 0, tras: velocidade > 0.05 ? 0.5 : 0 };
      return { frente: velocidade < 1.6 ? 0.25 : 0, tras: velocidade > 2.2 ? 0.2 : 0, volante: Math.max(-0.3, Math.min(0.3, (NA_GARAGEM - u) * 0.4)) };
    });
    const { u, v, y } = e.carro;
    console.log(`parou em v ${v.toFixed(2)}, ${Math.abs(u - NA_GARAGEM).toFixed(2)} m fora do meio, com o portão ${portao.x > 0 ? 'aberto' : 'fechado'}`);
    expect(v).toBeGreaterThan(8);
    expect(v).toBeLessThan(10);
    expect(Math.abs(y)).toBeLessThan(0.6);
    expect(e.toques).toBe(0);
  });

  it('não fecha em cima do carro que está no vão, e fecha sozinho depois que ele sai', async () => {
    e = await EnsaioDeCasa.abrir(major);
    const { portao } = e.casa;
    portao.mandar('abrir');
    portaoParado();
    e.estacionar(NO_PORTAO, 0.3);
    e.rodar(1);
    e.toques = 0;
    const onde = e.carro;
    portao.apertar();
    let menos = portao.vao;
    e.rodar(ESPERA + 6, () => void (menos = Math.min(menos, portao.x)));
    expect(portao.vao - menos).toBeLessThan(0.1);
    expect(portao.x).toBe(portao.vao);
    expect(e.toques).toBe(0);
    expect(Math.abs(e.carro.v - onde.v)).toBeLessThan(0.05);
    e.estacionar(NA_GARAGEM, 8.5);
    e.rodar(ESPERA + 8);
    expect([portao.x, portao.fechado]).toEqual([0, true]);
  });

  it('para e volta a abrir quando alguém passa na frente dele', async () => {
    e = await EnsaioDeCasa.abrir(hatch91);
    e.estacionar(NA_GARAGEM, 8.5);
    const { portao } = e.casa;
    portao.mandar('abrir');
    e.descer(NO_PORTAO, 3);
    portaoParado();
    portao.apertar();
    e.rodar(1.5);
    expect(portao.quer).toBe('fechar');
    e.descer(NO_PORTAO, 0.2);
    e.rodar(0.2);
    expect(portao.quer).toBe('abrir');
    expect(portaoParado().x).toBe(portao.vao);
  });

  it('fechado, segura quem está a pé e o carro', async () => {
    e = await EnsaioDeCasa.abrir(hatch91);
    expect(e.empurrar(NO_PORTAO, -2, 0, 0).v).toBeLessThan(0.1);
    e.fim();
    e = await EnsaioDeCasa.abrir(hatch91);
    e.estacionar(NO_PORTAO, -6);
    e.rodar(3, () => ({ frente: 0.3 }));
    expect(e.carro.v).toBeLessThan(-1);
  });
});

describe('batida no portão da casa', () => {
  /** Lança o carro no portão fechado, da rua para dentro ou de dentro para a rua. */
  const bater = async (kmh: number, deDentro = false) => {
    e = await EnsaioDeCasa.abrir(hatch91);
    const batidas: string[] = [];
    e.passeio.quebra.ouvir((i) => {
      if (i.quem && i.efeito !== 'baque') batidas.push(`${i.objeto.nome} a ${(i.velocidade * 3.6).toFixed(0)} km/h: ${i.efeito}`);
    });
    e.lancar(NO_PORTAO, deDentro ? 3.4 : -2.9, kmh, deDentro ? Math.PI : 0);
    e.rodar(0.6, () => void (e.passeio.cambio.marcha = 'N'));
    console.log(`${kmh} km/h${deDentro ? ' de dentro' : ''}: ${batidas.join('; ')}; carro em v ${e.carro.v.toFixed(1)} a ${(e.passeio.carro.velocidade * 3.6).toFixed(0)} km/h`);
    return e.casa.folhaDoPortao;
  };
  const mexido = () => e.passeio.quebra.mexidos.get(e.casa.folhaDoPortao.objeto);

  it('a 27 km/h ele sai do trilho e cai, de um lado ou do outro, e o carro sente', async () => {
    for (const deDentro of [false, true]) {
      const folha = await bater(27, deDentro);
      expect(folha.caida).toBe(true);
      expect(e.passeio.carro.velocidade * 3.6).toBeLessThan(22);
      e.rodar(3);
      expect(Math.abs(mexido()!.agora.rot[3])).toBeLessThan(0.9);
      e.fim();
    }
  });

  it('caído, não abre nem fecha, e quem está a pé passa; no dia seguinte está inteiro e fecha o vão', async () => {
    const folha = await bater(30);
    e.rodar(2);
    e.estacionar(NO_PORTAO, -9);
    e.rodar(0.5);
    const { portao } = e.casa;
    e.casa.apertar();
    expect(portao.quer).toBeNull();
    e.descer(NO_PORTAO, -1.2);
    e.casa.passo(QUADRO, e.morador());
    expect(e.casa.dica ?? '').not.toContain('portão');
    e.casa.amanhecer([]);
    expect([folha.caida, mexido() === undefined, portao.x]).toEqual([false, true, 0]);
    expect(e.empurrar(NO_PORTAO, -2, 0, 0).v).toBeLessThan(0.1);
    e.casa.passo(QUADRO, e.morador());
    expect(e.casa.dica).toBe('abrir o portão');
  });

  it('a 13 km/h só amassa e entorta: continua correndo, leva a marca junto e amanhece novo', async () => {
    const folha = await bater(13);
    expect(folha.caida).toBe(false);
    const { cedido } = mexido()!;
    expect(cedido).toBeGreaterThan(0);
    e.estacionar(NO_PORTAO, -9);
    e.rodar(0.5);
    const { portao } = e.casa;
    portao.mandar('abrir');
    portaoParado();
    expect(portao.x).toBe(portao.vao);
    expect(mexido()!.cedido).toBe(cedido);
    // a física e a conta do portão andam juntas
    const c = e.passeio.mundo.corpoDe(folha.objeto)!.GetPosition();
    const [u] = trazer(e.casa.lugar, c.GetX(), c.GetZ());
    expect(u).toBeCloseTo(portao.meio, 3);
    e.casa.amanhecer([]);
    expect(mexido() === undefined).toBe(true);
    expect(portao.x).toBe(portao.vao);
  });

  it('com um carro no vão, ele amanhece aberto', async () => {
    const folha = await bater(30);
    e.estacionar(NO_PORTAO, 0.2);
    e.rodar(0.5);
    e.casa.amanhecer(e.morador().carros());
    expect([folha.caida, e.casa.portao.x]).toEqual([false, e.casa.portao.vao]);
    e.toques = 0;
    e.rodar(1);
    expect(e.carro.v).toBeCloseTo(0.2, 0);
  });
});

it('cabe na garagem coberta todo carro do jogo, com espaço para abrir a porta de quem dirige', () => {
  const largo = GARAGEM[2] - GARAGEM[0];
  // o teto da sacada também cobre a frente dela
  const fundo = GARAGEM[3] - area('varanda')[1];
  for (const { ficha: f } of catalogo) {
    const folga = largo - f.largura;
    console.log(`${f.nome}: sobram ${folga.toFixed(2)} m de lado e ${(fundo - f.comprimento).toFixed(2)} m de comprido`);
    expect(folga, f.nome).toBeGreaterThan(1.1);
    expect(planta.portao.ate - planta.portao.de - f.largura, f.nome).toBeGreaterThan(1);
    expect(fundo - f.comprimento, f.nome).toBeGreaterThan(0.8);
  }
});

describe('a pé na casa', () => {
  it('entra pelo portão, abre a porta, anda pela casa toda, sobe a escada e chega na sacada', async () => {
    e = await EnsaioDeCasa.abrir(hatch91);
    e.estacionar(NA_GARAGEM, 8.4);
    e.descer(NO_PORTAO, -1.5);
    const m = e.morador();
    e.casa.passo(QUADRO, m);
    expect(e.casa.dica).toBe('abrir o portão');
    e.casa.agir(m);
    portaoParado();
    const levou = e.andar([[NO_PORTAO, 2], ...DA_GARAGEM_PARA_CIMA]);
    console.log(`da rua até a sacada: ${levou?.toFixed(1)} s, no alto de ${e.pe.y.toFixed(2)} m`);
    expect(levou === null).toBe(false);
    expect(e.pe.y).toBeCloseTo(2.8, 1);
    expect(e.casa.comodoEm(e.morador().pe!)?.nome).toBe('sacada');
  });

  it('acorda ao lado da cama, desce e chega à porta do carro na garagem em menos de 20 segundos', async () => {
    e = await EnsaioDeCasa.abrir(hatch91);
    const { casa } = e;
    const lote = (p: { x: number; z: number }) => trazer(casa.lugar, p.x, p.z);
    // o carro amanhece na garagem, de frente para a rua
    const [cu, cv] = lote(casa.vaga);
    e.estacionar(cu, cv, Math.PI);
    e.rodar(1.5);
    expect(e.toques).toBe(0);
    expect(casa.comodoEm(levar(casa.lugar, [e.carro.u, 0.5, e.carro.v]))?.nome).toBe('garagem');
    const acorda = casa.aoAcordar!;
    const [u, v] = lote(acorda);
    const y = acorda.y! - casa.lugar.y;
    e.descer(u, v, y);
    expect(casa.comodoEm(e.morador().pe!)?.nome).toBe('quarto da frente');
    // de frente para a cama se deita; de costas, ou no andar de baixo, não
    const naCama = Math.PI + acorda.rumo - casa.lugar.rumo;
    const olhares = Array.from({ length: 16 }, (_, k) => casa.naCama(e.morador().pe!, casa.lugar.rumo + naCama + (k * Math.PI) / 8));
    expect(olhares.some(Boolean)).toBe(true);
    expect(olhares.every(Boolean)).toBe(false);
    for (let k = 0; k < 16; k++) expect(casa.naCama(e.noMapa(u, v), (k * Math.PI) / 8)).toBe(false);
    // o guarda-roupa do mesmo quarto abre para quem está de frente para ele, e nunca toma o lugar da cama
    let abriu = 0;
    casa.aoVestir = () => void abriu++;
    const armario = casa.obra.roupeiros.find((r) => Math.hypot(r.x - u, r.z - v) < 3 && Math.abs(r.y - y) < 0.1)!;
    const [au, av] = [armario.x + armario.olha[0] * 0.6, armario.z + armario.olha[1] * 0.6];
    const paraEle = Math.atan2(-armario.olha[0], -armario.olha[1]);
    e.descer(au, av, y);
    casa.passo(QUADRO, e.morador(paraEle + Math.PI));
    expect(casa.dica).not.toBe('abrir o guarda-roupa');
    casa.passo(QUADRO, e.morador(paraEle));
    expect(casa.dica).toBe('abrir o guarda-roupa');
    expect(casa.agir(e.morador(paraEle))).toBe(true);
    expect(abriu).toBe(1);
    e.descer(u, v, y);
    for (let k = 0; k < 16; k++) expect(casa.noArmario(e.morador().pe!, casa.lugar.rumo + (k * Math.PI) / 8)).toBe(false);
    casa.aoVestir = null;
    const levou = e.andar(DA_CAMA_AO_CARRO);
    console.log(`da cama à porta do carro: ${levou?.toFixed(1)} s`);
    expect(levou).not.toBeNull();
    expect(levou!).toBeLessThan(20);
    expect(e.pe.y).toBeLessThan(0.3);
  });

  it('nenhuma parede deixa passar: empurrado para todo lado, ninguém sai do cômodo nem do lote', async () => {
    e = await EnsaioDeCasa.abrir(hatch91);
    e.estacionar(NO_PORTAO, -15);
    let testados = 0;
    for (const andar of planta.andares) for (const { nome, area: [x0, z0, x1, z1], aberto, piso } of andar.comodos) {
      // o vazio da escada não tem piso, e quem é empurrado ali desce por ela
      if (aberto || !piso) continue;
      for (let k = 0; k < 16; k++) {
        const { u, v, y } = e.empurrar((x0 + x1) / 2, (z0 + z1) / 2, andar.y, (k * Math.PI) / 8, 2.5);
        testados++;
        const { frente } = planta.lote;
        expect(Math.abs(u) < frente / 2 && v > 6.9 && v < 17.2, `${nome} ${k}: ${u.toFixed(2)}, ${v.toFixed(2)}`).toBe(true);
        expect(y > andar.y - 3 && y < andar.y + 3, `${nome} ${k}: altura ${y.toFixed(2)}`).toBe(true);
      }
    }
    for (let k = 0; k < 16; k++) {
      // do pátio e da sacada não se sai nem se cai
      const patio = e.empurrar(0.5, 3, 0, (k * Math.PI) / 8, 3);
      expect(Math.abs(patio.u) < 3.6 && patio.v > 0 && patio.y > -0.02, `pátio ${k}`).toBe(true);
      const sacada = e.empurrar(1.5, 6.25, 2.8, (k * Math.PI) / 8, 2);
      expect(sacada.y, `sacada ${k}`).toBeGreaterThan(2.75);
    }
    console.log(`${testados} empurrões`);
  });
});

it('por dentro é montada aos poucos, cabe na placa de vídeo e some de longe', async () => {
  e = await EnsaioDeCasa.abrir(hatch91);
  const { casa, cena } = e;
  const { x, z } = casa.lugar;
  const conta = () => {
    let [malhas, triangulos] = [0, 0];
    cena.traverseVisible((o) => {
      const { isMesh, geometry: g } = o as Mesh;
      if (!isMesh) return;
      malhas++;
      triangulos += (g.index?.count ?? g.attributes.position!.count) / 3;
    });
    return { malhas, triangulos };
  };
  casa.desenhar(x + 100, z);
  expect(casa.montada).toBe(false);
  const fora = conta();
  let quadros = 0;
  while (!casa.montada && quadros < 400) {
    casa.desenhar(x, z);
    quadros++;
  }
  const dentro = conta();
  console.log(`de fora ${fora.malhas} desenhos e ${fora.triangulos} triângulos; por dentro ${dentro.malhas} e ${dentro.triangulos}, em ${quadros} quadros`);
  expect(casa.montada).toBe(true);
  expect(quadros).toBeGreaterThan(3);
  expect(dentro.malhas).toBeLessThanOrEqual(60);
  expect(dentro.triangulos).toBeLessThan(80_000);
  expect(fora.triangulos).toBeLessThan(dentro.triangulos);
  // os blocos do pátio vão de divisa a divisa e do portão à casa, e param antes da face de fora do muro
  const [us, vs]: [number[], number[]] = [[], []];
  cena.traverseVisible((o) => {
    const { isMesh, geometry: g } = o as Mesh;
    if (!isMesh) return;
    for (let k = 0; k < g.attributes.position!.count; k++) {
      const p = new Vector3().fromBufferAttribute(g.attributes.position!, k).applyMatrix4(o.matrixWorld);
      const [u, v] = trazer(casa.lugar, p.x, p.z);
      if (v < 5 && Math.abs(p.y - casa.lugar.y - 0.006) < 0.001) [us, vs].forEach((l, i) => l.push([u, v][i]!));
    }
  });
  const meia = planta.lote.frente / 2;
  expect([Math.min(...us), Math.max(...us)].map((u) => Math.round(u * 10) / 10)).toEqual([-meia, meia]);
  expect(Math.max(...us)).toBeLessThan(meia);
  expect(Math.min(...vs)).toBeGreaterThan(0.005);
  expect(Math.min(...vs)).toBeLessThan(0.1);
  casa.desenhar(x + 100, z);
  expect([casa.montada, conta()]).toEqual([false, fora]);
});

describe('a luz de dentro', () => {
  const mestre = criarMestre({} as Parameters<typeof criarMestre>[0]);
  const claridade = new Claridade(planta, Object.fromEntries(CLASSES.map((c) => [c, mestre])) as unknown as MateriaisMalha);

  it('o material de debaixo do teto se monta em cima do da rua, com as tabelas do tamanho da planta', () => {
    for (const m of [claridade.materiais.grosso, claridade.materiais.tinta, new Vidro({ opaco: 0.4, brilho: 0.2 }, { opaco: 0.1, brilho: 0 }, '#ffffff').material]) {
      const s = { uniforms: {} as Record<string, { value: unknown }>, vertexShader: ShaderLib.physical.vertexShader, fragmentShader: ShaderLib.physical.fragmentShader };
      m.onBeforeCompile(s as never, null as never);
      const tabelas = [...s.fragmentShader.matchAll(/uniform vec4 (\w+)\[(\d+)\]/g)].filter(([, nome]) => nome! in s.uniforms);
      expect(tabelas.length).toBe(m === claridade.materiais.grosso || m === claridade.materiais.tinta ? 5 : 0);
      for (const [, nome, n] of tabelas) expect((s.uniforms[nome!]!.value as unknown[]).length, nome).toBe(Number(n));
    }
  });

  it('todo cômodo tem janela ou lâmpada, e onde se fica há janela', () => {
    const { salas, janelas } = ambientar(planta);
    const numeros = numerar(planta);
    expect(salas.length).toBe(numeros.size + 1);
    expect(janelas.length % 2).toBe(0);
    const comodos = [...numeros.keys()];
    for (const [c, n] of numeros) {
      if (/quarto|sala|cozinha|garagem|sacada/.test(c.nome)) expect(claridade.temJanela(n), c.nome).toBe(true);
      else expect(claridade.temJanela(n) || comodos.some((o) => o.lampada && (o === c || (!!c.junto && o.junto === c.junto))), c.nome).toBe(true);
      const [x0, z0, x1, z1] = c.area;
      const y = planta.andares.find((a) => a.comodos.includes(c))!.y;
      expect(salaEm(planta, (x0 + x1) / 2, y + 1, (z0 + z1) / 2), c.nome).toBe(n);
    }
    expect(salaEm(planta, 0, 1, 2)).toBe(numeros.size);
  });

  it('de dia só acende onde não há janela; de noite, por onde se passa, e a frente da casa espera acesa', async () => {
    e = await EnsaioDeCasa.abrir(hatch91);
    const { casa, cena } = e;
    const numeros = [...numerar(planta)];
    const parado = { olha: 0, carroNaMao: false, carro: { x: 900, z: 900, rumo: 0, velocidade: 0, re: false }, carros: () => [] };
    const acesas = (u: number, y: number, v: number) => {
      for (let t = 0; t < 14; t += 0.1) casa.passo(0.1, { ...parado, pe: e.noMapa(u, v, y) });
      return numeros.filter(([, n]) => casa.claridade.lampadas.value[n]!.w > 0).map(([c]) => c.nome);
    };
    const [quarto, corredor] = [[1.9, 2.8, 9.3], [0.9, 2.8, 13.2]] as const;
    expect(acesas(...quarto)).toEqual([]);
    expect(acesas(...corredor)).toEqual(['corredor']);
    const noMuro = () => casa['lanternas'].map(({ vidro }) => vidro.visible);
    // da rua, de dia, o vidro da sala devolve o céu; de noite se vê a sala acesa
    const olho = e.noMapa(0, -3, 1.6);
    const vidro = () => {
      casa.desenhar(olho[0], olho[2], olho);
      return casa['vidros'].janela.material.opacity;
    };
    const deDia = vidro();
    expect(noMuro()).toEqual([false, false]);
    cena.environmentIntensity = 0.2;
    expect(vidro()).toBeLessThan(deDia / 4);
    expect(acesas(0, 0, -3)).toEqual(['varanda', 'garagem', 'sala', 'sacada', 'escada']);
    expect(noMuro()).toEqual([true, true]);
    expect(acesas(...quarto)).toEqual(['varanda', 'garagem', 'sala', 'sacada', 'quarto da frente', 'escada']);
  });
});

it('nada da vizinhança entra nos lotes: nem beiral, nem copa de árvore, nem muro de terreno vazio', () => {
  const { casa, geminadaDireita, geminadaEsquerda } = lerCidade({ i0: 0, j0: 0, i1: -1, j1: -1 }).indice.lotes!;
  const cidade = lerCidade(emVolta(casa!));
  const { lado } = cidade.indice;
  const [i, j] = [Math.floor(casa!.x / lado), Math.floor(casa!.z / lado)];
  const { predios } = gerar(cidade, i, j);
  const perto = detalharBloco(i, j, lado, [...cidade.blocos.values()], cidade.relevo.altura, Object.values(cidade.indice.lotes!));
  for (const [nome, lote] of Object.entries({ casa: casa!, geminadaDireita: geminadaDireita!, geminadaEsquerda: geminadaEsquerda! })) {
    // o vizinho colado pode ter moldura de janela dentro da grossura da parede; a mais de 8 m do chão pode passar um fio
    const [meia, fundo, alto] = [lote.frente / 2 - 0.1, lote.fundo - 0.1, 8];
    for (const { classe, atributos, indices } of [...predios, ...perto.malhas]) {
      const { vetor, tamanho } = atributos.find(({ nome }) => nome === 'position')!;
      let dentro = 0;
      for (let k = 0; k < indices.length; k += 3) {
        const [a, b, c] = [0, 1, 2].map((n) => {
          const p = indices[k + n]! * tamanho;
          const [u, v] = trazer(lote, vetor[p]! + i * lado, vetor[p + 2]! + j * lado);
          return [u, vetor[p + 1]! - lote.y, v];
        }) as [number[], number[], number[]];
        for (let s = 0; s <= 8; s++) for (let t = 0; s + t <= 8; t++) {
          const [u, y, v] = [0, 1, 2].map((e) => (a[e]! * s + b[e]! * t + c[e]! * (8 - s - t)) / 8) as [number, number, number];
          if (Math.abs(u) < meia && v > 0.1 && v < fundo && y > 0.15 && y < alto) dentro++;
        }
      }
      expect(dentro, `${nome}: ${classe}`).toBe(0);
    }
  }
}, 60_000);

describe('as geminadas ao lado', () => {
  const { casa, geminadaDireita, geminadaEsquerda } = lerCidade({ i0: 0, j0: 0, i1: -1, j1: -1 }).indice.lotes!;
  const dosLados = { direita: geminadaDireita!, esquerda: geminadaEsquerda! };

  it('os três lotes são colados, com a mesma frente e o mesmo rumo, e o piso acompanha a ladeira', () => {
    for (const [nome, l] of Object.entries(dosLados)) {
      const [u, v] = trazer(casa!, l.x, l.z);
      expect(u, nome).toBeCloseTo(nome === 'direita' ? -casa!.frente : casa!.frente, 1);
      expect(Math.abs(v), nome).toBeLessThan(0.05);
      expect([l.rumo, l.frente], nome).toEqual([casa!.rumo, casa!.frente]);
      expect(Math.abs(l.y - casa!.y), nome).toBeLessThan(2.4);
      expect(l.rua, nome).toBeUndefined();
    }
    expect(geminadaEsquerda!.y).toBeLessThan(casa!.y);
    expect(casa!.y).toBeLessThan(geminadaDireita!.y);
  });

  it('são a mesma obra, virada; por dentro mudam os móveis e as cores', () => {
    const virada = assentar(sobrado, true);
    const obra = (p: typeof planta) => ({
      portao: p.portao, escadas: p.escadas, blocos: p.blocos, guardas: p.guardas,
      andares: p.andares.map(({ y, comodos, paredes }) => ({ y, paredes, comodos: comodos.map(({ nome, area, piso }) => ({ nome, area, piso })) })),
    });
    for (const [nome, p] of Object.entries(VIZINHAS)) {
      expect(obra(p), nome).toEqual(obra(virada));
      expect(p.andares.map((a) => a.moveis), nome).not.toEqual(virada.andares.map((a) => a.moveis));
      // toda tinta pedida existe
      const pedidas = [...p.andares.flatMap((a) => a.moveis), ...p.enfeites].flatMap((m) => (m.tinta ? [m.tinta] : [])).concat(p.quintal.map((q) => q.tinta));
      for (const t of pedidas) expect(Object.keys(p.tintas), nome).toContain(t);
    }
    // e as três dividem um programa só na placa de vídeo
    const mestre = criarMestre({} as Parameters<typeof criarMestre>[0]);
    const todos = Object.fromEntries(CLASSES.map((c) => [c, mestre])) as unknown as MateriaisMalha;
    const programas = [planta, ...Object.values(VIZINHAS)].map((p) => new Claridade(p, todos).materiais.grosso.customProgramCacheKey());
    expect(new Set(programas).size).toBe(1);
  });

  it.each(Object.keys(VIZINHAS) as (keyof typeof VIZINHAS)[])('na da %s também se entra: portão e portas com a tecla, da rua à sacada, e nenhum móvel no caminho', async (qual) => {
    e = await EnsaioDeCasa.abrir(hatch91, VIZINHAS[qual]);
    // o carro de quem mora lá está na garagem
    const [u, v] = dosLados[qual].carro!;
    e.estacionar(u, v, Math.PI);
    e.descer(-NO_PORTAO, -1.5);
    const m = e.morador();
    e.casa.passo(QUADRO, m, false);
    expect(e.casa.dica).toBeNull();
    e.casa.passo(QUADRO, m);
    expect(e.casa.dica).toBe('abrir o portão');
    e.casa.agir(m);
    portaoParado();
    // até o corredor de cima o caminho é o da casa do personagem; no quarto, cada uma tem a cama de um lado
    const ateOCorredor = DA_GARAGEM_PARA_CIMA.slice(0, -3);
    const noQuarto = { direita: [[0.9, 11.2], [2.95, 9.7], [2.95, 7.5], [1.5, 7.45]], esquerda: [[0.9, 7.6], [1.5, 7.45]] } as const;
    const levou = e.andar(virado([[NO_PORTAO, 2], ...ateOCorredor, ...noQuarto[qual], [1.5, 6.25]]));
    console.log(`na da ${qual}, da rua até a sacada: ${levou?.toFixed(1)} s`);
    expect(levou === null).toBe(false);
    expect(e.casa.comodoEm(e.morador().pe!)?.nome).toBe('sacada');
    // e se chega nos outros quartos: nenhum móvel tampa a porta
    for (const [nome, caminho] of [['quarto da frente', [...noQuarto[qual]].reverse()], ['quarto dos fundos', [[0.9, 12.9], [0.2, 13.2], [0.2, 15]]], ['quarto do lado', [[0.2, 13.2], [-0.22, 12.8], [-0.22, 11]]]] as const) {
      expect(e.andar(virado(caminho)) === null, nome).toBe(false);
      expect(e.casa.comodoEm(e.morador().pe!)?.nome).toBe(nome);
    }
  });

  it('o carro de quem mora lá cabe na garagem, de frente para a rua, e um deles passa o dia fora', () => {
    const horas = Object.entries(dosLados).map(([nome, l]) => {
      const [p] = carroDoLote(l) as [ReturnType<typeof carroDoLote>[number]];
      const { ficha } = catalogo.find((c) => c.id === modeloPor(p.modelo).id)!;
      const f = formaDoCarro(ficha, p.x, p.z, l.rumo + Math.PI);
      const [u, v] = trazer(l, f.x, f.z);
      const g = VIZINHAS[nome as keyof typeof VIZINHAS].andares[0]!.comodos.find((c) => c.nome === 'garagem')!.area;
      expect(Math.abs(u - (g[0] + g[2]) / 2) + ficha.largura / 2, nome).toBeLessThan((g[2] - g[0]) / 2 - 0.3);
      expect(v + ficha.comprimento / 2, nome).toBeLessThan(g[3] - 0.2);
      expect(v - ficha.comprimento / 2, nome).toBeGreaterThan(5.6);
      return p.horas;
    });
    expect(horas).toEqual([TODAS_AS_HORAS, HORAS_DE_DORMIR]);
    expect(carroDoLote(casa!)).toEqual([]);
  });

  it('cada ponto do mapa é de uma casa só, e a tecla fala com a do lote ou com a do portão mais perto', async () => {
    e = await EnsaioDeCasa.abrir(hatch91);
    const tres = new CasaNoJogo(casa!, lerCidade({ i0: 0, j0: 0, i1: -1, j1: -1 }).indice.lotes!, e.cena, e.passeio, e.casa['unicos'], null);
    expect(tres.casas.length).toBe(3);
    const lotes = [casa!, dosLados.direita, dosLados.esquerda];
    lotes.forEach((l, i) => {
      const em = (u: number, v: number, y = 0.1) => levar(l, [u, y, v]);
      for (const u of [-3.4, 0, 3.4]) for (const v of [0.3, 9, 21]) {
        const [x, y, z] = em(u, v);
        expect(tres.em(x, z)).toBe(tres.casas[i]);
        expect(tres.altura(x, z, y)).toBeCloseTo(l.y, 0);
      }
      const p = tres.casas[i]!.folhaDoPortao;
      expect(p).toBeDefined();
      const daFrente = em(i ? -NO_PORTAO : NO_PORTAO, -1);
      expect(tres['qual']({ ...e.morador(), pe: daFrente })).toBe(tres.casas[i]);
    });
    const [x, , z] = levar(casa!, [0, 0, -4]);
    expect(tres.em(x, z)).toBeUndefined();
    expect(tres.altura(x, z, casa!.y)).toBeNull();
  });

  it('as luzes de uma casa não apagam as da outra', () => {
    const lampadas = new Lampadas();
    const [a, b] = [{}, {}];
    const luz = (x: number) => ({ p: [x, 2, 0] as [number, number, number], forca: 5, alcance: 6 });
    const acesas = () => (lampadas.seguir(new Vector3()), lampadas.grupo.children.filter((l) => (l as unknown as { intensity: number }).intensity > 0).length);
    lampadas.acender(a, [luz(1)]);
    lampadas.acender(b, [luz(-1)]);
    expect(acesas()).toBe(2);
    lampadas.acender(b, []);
    expect(acesas()).toBe(1);
  });
});

it('num lote mais comprido ou mais curto a casa fica no lugar, e o quintal estica até o muro do fundo', () => {
  for (const fundo of [18, 22, 30]) {
    const p = assentar(sobrado, false, fundo);
    const maior = (l: readonly (readonly number[])[]) => Math.max(...l.map((r) => r[3]!));
    expect(maior(p.quintal.map((q) => q.area))).toBeCloseTo(fundo, 5);
    expect(maior(p.muros.map((m) => m.linha))).toBeCloseTo(fundo, 5);
    expect(p.andares).toEqual(planta.andares);
    for (const { area: [x0, z0, x1, z1] } of p.quintal) expect(x1 > x0 && z1 > z0).toBe(true);
  }
});

it('espelhada, tudo troca de lado e nada muda de tamanho', () => {
  const outra = assentar(sobrado, true);
  expect((outra.portao.de + outra.portao.ate) / 2).toBeCloseTo(-NO_PORTAO, 5);
  expect(outra.portao.abre === planta.portao.abre).toBe(false);
  planta.andares.forEach((a, i) => a.paredes.forEach((w, j) => {
    const [x0, z0, x1, z1] = w.linha;
    outra.andares[i]!.paredes[j]!.linha.forEach((v, k) => expect(v).toBeCloseTo([-x1, z0, -x0, z1][k]!, 5));
  }));
});

it('a casa não pede arquivo nenhum pela rede', () => {
  const pasta = fileURLToPath(new URL('../src/casa/', import.meta.url));
  for (const f of readdirSync(pasta)) expect(/fetch\(|new URL|Loader|\.(png|jpe?g|webp|mp3|ogg|wav|json|glb)\b/.test(readFileSync(pasta + f, 'utf8')), f).toBe(false);
});
