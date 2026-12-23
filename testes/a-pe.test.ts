import { Mesh, Scene } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { Bordo } from '../src/bordo';
import { type ItemGaragem, type ModeloCarro, carros, hatch91 } from '../src/carros';
import { CORPO_A_PE, Caminhante } from '../src/fisica/caminhante';
import type { Jolt } from '../src/fisica/jolt';
import type { V3 } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import type { Partida } from '../src/jogo/partida';
import { type Objeto, SEM_GIRO, assentar } from '../src/mapa/objetos';
import { posicionar } from '../src/tela/carro';
import { Andante, PARADO, RITMO } from '../src/pessoas/andante';
import { UNIFORMES } from '../src/pessoas/aparencia';
import { Embarque, medirCabine, quemEmbarca } from '../src/pessoas/embarque';
import { criarEsqueleto } from '../src/pessoas/esqueleto';
import { Manobrista } from '../src/pessoas/manobrista';
import { type Forma2, distancia, formaDoCarro } from '../src/pessoas/mente/plano';
import { darAVolta, noMapa, vaoDaPorta } from '../src/pessoas/mente/vao';
import { type Porta, portasDe } from '../src/pessoas/portas';
import { NADA, jolt, novaPartida, planoInclinado } from './apoio';

const DT = 1 / 60;
/** Todos os modelos da garagem, não só os dois que vêm no pacote principal. */
const outros = import.meta.glob<ItemGaragem>(['../src/carros/*/index.ts', '!../src/carros/{rodas,onibus,longe}/index.ts']);
const todos: readonly ItemGaragem[] = [...carros, ...(await Promise.all(Object.values(outros).map((baixar) => baixar())))];
let J: Jolt;
beforeAll(async () => {
  J = await jolt();
});

/** Plano com uma escada, uma rampa, um muro e um carro parado. */
const caixa = (pos: V3, meia: V3): Objeto => ({ nome: 'parede', pos, rot: SEM_GIRO, forma: { tipo: 'caixa', meia } });

describe('andar a pé', () => {
  const degraus = Array.from({ length: 10 }, (_, i) => caixa([6, 0.085 * (i + 1), 3 + i * 0.29 + 1.5], [0.8, 0.085 * (i + 1), 1.5]));
  let mundo: Mundo;
  beforeAll(() => {
    mundo = new Mundo(J, planoInclinado(0), [caixa([0, 1, 5], [3, 1, 0.1]), ...degraus, caixa([-8, 0.075, 6], [2, 0.075, 3])]);
  });
  afterAll(() => mundo.destruir());
  const andar = (x: number, z: number, segundos: number, correr = false, camera = 0) => {
    const a = new Andante(new Caminhante(mundo, [x, 0.01, z]));
    let [maior, menorY] = [0, 9];
    for (let t = 0; t < segundos; t += DT) {
      a.mandar(DT, { frente: 1, lado: 0, correr }, camera, []);
      maior = Math.max(maior, Math.hypot(a.vx, a.vz));
      menorY = Math.min(menorY, a.caminhante.pos[1]);
    }
    const r = { x: a.x, y: a.caminhante.pos[1], z: a.z, maior, menorY, rumo: a.rumo, anda: Math.hypot(a.vx, a.vz) };
    a.caminhante.destruir();
    return r;
  };

  it('anda e corre no ritmo combinado, para onde a câmera olha', () => {
    const a = andar(20, 0, 3);
    expect(a.anda).toBeCloseTo(RITMO.andar, 1);
    expect(a.z).toBeGreaterThan(RITMO.andar * 2.8);
    const c = andar(20, 0, 3, true, Math.PI / 2);
    expect(c.anda).toBeCloseTo(RITMO.correr, 1);
    expect(c.x).toBeGreaterThan(31.5);
    expect(c.rumo).toBeCloseTo(Math.PI / 2, 2);
    expect(c.menorY).toBeGreaterThan(-0.02);
  });
  it('para no muro, mesmo correndo, e a animação para junto', () => {
    const a = andar(0, 0, 3, true);
    expect(a.z).toBeLessThan(4.9 - CORPO_A_PE.raio + 0.03);
    expect(a.z).toBeGreaterThan(4.5);
    expect(a.anda).toBeLessThan(0.1);
  });
  it('sobe a guia e a escada sem pular', () => {
    expect(andar(-8, 0, 4).y).toBeCloseTo(0.15, 1);
    const e = andar(6, 1.5, 3.6);
    expect(e.y).toBeGreaterThan(1.6);
  });
});

/** O que o manobrista precisa de um bordo, sem tela. */
function noCarro(p: Partida, modelo: ModeloCarro): Bordo {
  return { partida: p, ficha: p.ficha, modelo } as Bordo;
}

describe('descer e voltar para o carro', () => {
  const item = carros.find((c) => c.ficha.id === hatch91.id)!;
  const modelo = item.criar(item.ficha);
  let p: Partida;
  let avisos: string[];
  let parados: Forma2[];
  let m: Manobrista;
  beforeAll(() => {
    p = novaPartida(J, item.ficha);
  });
  afterAll(() => p.destruir());

  /** Põe o carro num lugar da rua, parado e com o freio de mão. */
  function por(x: number, z: number, rumo: number, vizinhos: Forma2[] = []) {
    avisos = [];
    parados = vizinhos;
    const { pos, rot } = assentar(p.ficha, x, z, rumo, p.palco.mapa.altura);
    p.comecar(0);
    p.carro.colocar(pos, rot);
    m = new Manobrista(new Scene(), (t) => avisos.push(t));
    m.assumir(noCarro(p, modelo), () => parados);
    for (let t = 0; t < 0.4; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    posicionar(modelo, p.foto(), 0);
  }
  const passar = (segundos: number, ate = () => false) => {
    let salto = 0;
    let antes = m.corpo.malha.position.clone();
    let quadris = m.animador.armacao.onde('quadril');
    for (let t = 0; t < segundos && !ate(); t += DT) {
      m.passo(DT, PARADO, 0, []);
      m.posar(DT, false);
      const agora = m.corpo.malha.position.clone();
      const q = m.animador.armacao.onde('quadril');
      salto = Math.max(salto, Math.min(antes.distanceTo(agora), Math.hypot(q[0] - quadris[0], q[1] - quadris[1], q[2] - quadris[2])));
      antes = agora;
      quadris = q;
    }
    return salto;
  };

  it('desce pela porta do motorista e entra de novo', () => {
    por(0, 12, 0.3);
    m.sair();
    expect(m.modo).toBe('saindo');
    passar(5, () => m.modo === 'aPe');
    expect(m.modo).toBe('aPe');
    expect(m.noCarro[0]).toBeGreaterThan(p.ficha.largura / 2 + 0.15);
    m.entrar();
    passar(8, () => m.modo === 'dentro');
    expect(m.modo).toBe('dentro');
    expect(avisos).toEqual([]);
  });

  it('com a porta do motorista encostada no vizinho, sai pelo outro lado', () => {
    por(0, 12, 0, [formaDoCarro(p.ficha, p.ficha.largura + 0.3, 12, 0)]);
    m.sair();
    expect(m.modo).toBe('saindo');
    passar(6, () => m.modo === 'aPe');
    expect(m.noCarro[0]).toBeLessThan(-p.ficha.largura / 2 - 0.15);
    expect(avisos.join()).toMatch(/outro lado/);
  });

  it('o carro que ele acabou de escolher, ainda na lista dos parados da rua, abre a porta do mesmo jeito', () => {
    por(0, 12, 0, [{ ...formaDoCarro(p.ficha, 0, 12, 0), alturas: [0, p.ficha.altura] }]);
    const [x, z] = noMapa({ x: 0, z: 12, rumo: 0 }, p.ficha.largura / 2 + 0.6, -0.4);
    m.porEm(x, z, 0);
    m.entrar();
    expect(m.modo).toBe('indo');
    passar(9, () => m.modo === 'dentro');
    expect(m.modo).toBe('dentro');
    expect(avisos).toEqual([]);
  });

  it('espremido por todos os lados, sai pela janela para onde dá para andar e volta do mesmo jeito', () => {
    const [l, f] = [p.ficha.largura + 0.3, p.ficha.comprimento + 0.3];
    // parede atrás, carro na frente e dos dois lados: o vão entre eles não leva a lugar nenhum
    const vizinhos = [formaDoCarro(p.ficha, l, 12, 0), formaDoCarro(p.ficha, -l, 12, 0), formaDoCarro(p.ficha, 0, 12 + f, 0), formaDoCarro(p.ficha, 0, 12 - f, 0)];
    por(0, 12, 0, vizinhos);
    m.sair();
    expect(m.modo).toBe('aPe');
    expect(avisos.join()).toMatch(/janela/);
    for (const v of vizinhos) expect(distancia(v, m.andante.x, m.andante.z).d).toBeGreaterThan(0.25);
    expect(m.andante.corpo.y).toBeLessThan(0.6);
    const [x, z] = noMapa({ x: 0, z: 12, rumo: 0 }, p.ficha.largura / 2 + 0.15, 0);
    m.porEm(x, z, 0);
    m.entrar();
    expect(m.modo).toBe('dentro');
  });

  it('andando devagar, o F para o carro, puxa o freio de mão e aí desce', () => {
    por(0, 12, 0);
    const dirigir = (segundos: number, frente: number, ate = () => false) => {
      let t = 0;
      for (; t < segundos && !ate(); t += DT) p.avancar(DT, () => m.pedais({ ...NADA, frente }));
      return t;
    };
    dirigir(1, 1);
    expect(p.carro.velocidade).toBeGreaterThan(0.6);
    m.sair();
    expect(m.modo).toBe('dentro');
    expect(m.querDescer).toBe(true);
    // acelerar desiste
    dirigir(0.1, 1);
    expect(m.querDescer).toBe(false);
    m.sair();
    expect(dirigir(4, 0, () => m.podeDescer)).toBeLessThan(3);
    m.sair();
    expect(m.modo).toBe('saindo');
    expect(m.querDescer).toBe(false);
    expect(avisos).toEqual([]);
  });

  it('rápido demais, não desce nem freia sozinho', () => {
    por(0, 12, 0);
    for (let t = 0; t < 8 && p.carro.velocidade < 5; t += DT) p.avancar(DT, () => ({ ...NADA, frente: 1 }));
    m.sair();
    expect(m.modo).toBe('dentro');
    expect(m.querDescer).toBe(false);
    expect(avisos.join()).toMatch(/[Rr]ápido/);
  });

  it('do outro lado do carro, dá a volta até a porta do motorista', () => {
    por(0, 12, 0);
    const [x, z] = noMapa({ x: 0, z: 12, rumo: 0 }, -1.6, 1.6);
    m.porEm(x, z, 0);
    m.entrar();
    expect(m.modo).toBe('indo');
    const f = formaDoCarro(p.ficha, 0, 12, 0);
    let perto = 9;
    passar(9, () => {
      if (m.modo === 'indo') perto = Math.min(perto, distancia(f, m.andante.x, m.andante.z).d);
      return m.modo === 'dentro';
    });
    expect(m.modo).toBe('dentro');
    expect(perto).toBeGreaterThan(0.12);
  });
});

/** Metros quadrados de lata que esta porta leva com ela, vista de lado. */
function lataDaPorta({ grupo, lado }: Porta): number {
  let area = 0;
  for (const o of grupo.children) {
    if (!(o instanceof Mesh) || o.name !== 'pintura') continue;
    const [p, idx] = [o.geometry.attributes.position!, o.geometry.index!];
    for (let i = 0; i < idx.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => [p.getY(idx.getX(i + k)), p.getZ(idx.getX(i + k))]) as [[number, number], [number, number], [number, number]];
      const x = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      area += Math.max(0, lado === 'E' ? x : -x) / 2;
    }
  }
  return area;
}

describe('espaço das portas', () => {
  it('a volta no carro nunca o atravessa', () => {
    const f = formaDoCarro(hatch91, 3, -2, 0.7) as Forma2 & { tipo: 'caixa' };
    for (let a = 0; a < 6.28; a += 0.4) {
      for (const lado of [1, -1]) {
        const de = noMapa({ x: 3, z: -2, rumo: 0.7 }, Math.sin(a) * 2.4, Math.cos(a) * 3.2);
        let q = de;
        for (const r of darAVolta(f, de, noMapa({ x: 3, z: -2, rumo: 0.7 }, lado * 1.35, -0.3))) {
          for (let u = 0; u <= 1; u += 0.02) expect(distancia(f, q[0] + (r[0] - q[0]) * u, q[1] + (r[1] - q[1]) * u).d).toBeGreaterThan(0.15);
          q = r;
        }
      }
    }
  });

  it.each(todos.map((c) => [c.ficha.id, c] as const))('%s: as duas portas abrem e o corpo passa sem saltos', (_id, { ficha, criar }) => {
    const modelo = criar(ficha);
    const portas = portasDe(modelo, ficha);
    expect(portas).not.toBeNull();
    // a pintura e o vidro abrem juntos: sem eles, a porta aberta é uma chapa preta, ou a pessoa atravessa a janela
    for (const q of [portas!.E, portas!.D]) {
      expect(lataDaPorta(q)).toBeGreaterThan(0.45);
      expect(q.grupo.children.map((o) => o.name)).toContain('vidro');
    }
    const c = medirCabine(modelo, ficha, portas!.E);
    expect(c.lata).toBeGreaterThan(ficha.largura * 0.4);
    expect(c.dobradica.z - c.tras).toBeGreaterThan(0.7);
    for (const lado of ['E', 'D'] as const) {
      const vao = vaoDaPorta(c, lado, { x: 0, z: 0, rumo: 0 }, []);
      expect(vao).not.toBeNull();
      for (const sentido of ['entrar', 'sair'] as const) {
        const e = new Embarque(sentido, lado, { c, ...quemEmbarca(criarEsqueleto(UNIFORMES.manobrista)), fora: 0, folga: vao!.folga, abre: vao!.abre });
        let antes = e.agora.corpo.quadril;
        while (!e.acabou) {
          e.avancar(DT);
          const q = e.agora.corpo.quadril;
          expect(Math.hypot(q[0] - antes[0], q[1] - antes[1], q[2] - antes[2])).toBeLessThan(0.06);
          expect(e.agora.porta).toBeLessThanOrEqual(vao!.abre + 1e-6);
          antes = q;
        }
      }
    }
  });
});
