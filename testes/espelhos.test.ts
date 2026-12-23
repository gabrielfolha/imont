import { Box3, Matrix4, type Mesh, type PerspectiveCamera, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import { DOBRADO, anguloDobrado, dobrarEspelhos } from '../src/carros/comum/espelhos';
import { CarrosNaRua } from '../src/cenario/carros';
import { type CarroDaRua, type Dobrou, Frota, type ObjetoCarro } from '../src/fisica/frota';
import { retrovisoresDe } from '../src/fisica/forma';
import type { Jolt } from '../src/fisica/jolt';
import { emVolta, rumoDe } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import { carregarCarro, catalogo } from '../src/garagem/catalogo';
import { montarCarro } from '../src/garagem/modelos';
import type { Objeto } from '../src/mapa/objetos';
import { Retrovisores } from '../src/tela/retrovisores';
import { DT, NADA, distancia, jolt, novaPartida, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

/** Da carroceria para fora, a ponta da caixa do espelho na física, em metros do meio do carro. */
const ponta = (f: FichaCarro) => retrovisoresDe(f)[0]![0] + 0.07;
/** Quanto o espelho passa por cima da outra coisa. */
const SOBRA = 0.05;

class Pista {
  readonly mundo: Mundo;
  readonly frota: Frota;
  readonly dobras: [CarroDaRua, Dobrou][] = [];
  toques = 0;
  impactos = 0;

  constructor(fixos: Objeto[] = []) {
    this.mundo = new Mundo(J, planoInclinado(0), fixos);
    this.frota = new Frota(this.mundo, []);
    this.frota.aoDobrar = (c, e) => e && this.dobras.push([c, e]);
  }

  por(ficha: FichaCarro, x: number, z: number, rumo = 0): CarroDaRua {
    const o: ObjetoCarro = { nome: 'carro', forma: { tipo: 'carro', ficha, cor: '#888888' }, pos: [x, 0, z], rot: emVolta([0, 1, 0], rumo) };
    return this.frota.por(o, { freioMao: 1, marcha: '1' });
  }

  rodar(segundos: number): void {
    for (let i = 0, n = Math.round(segundos / DT); i < n; i++) {
      this.frota.passo(DT);
      this.toques += this.mundo.encostos.length;
      this.impactos += this.mundo.impactos.length;
    }
  }

  /** Solto e em ponto morto a esta velocidade (km/h, negativa de ré), por dois segundos. */
  passar(c: CarroDaRua, kmh: number): { velocidade: number; rumo: number } {
    this.mundo.dirigido = c.carro;
    c.carro.ocupado = true;
    c.carro.pedais = { marcha: 'N', acelerador: 0, freio: 0, freioMao: 0, volante: 0 };
    const e = c.carro.guardar();
    c.carro.repor({ ...e, vel: [0, 0, kmh / 3.6], rodas: e.rodas.map((r) => ({ ...r, omega: kmh / 3.6 / c.carro.ficha.raioRoda })), dormindo: false });
    this.rodar(2);
    return { velocidade: c.carro.velocidade, rumo: rumoDe(c.objeto.rot) };
  }

  fim(): void {
    this.mundo.destruir();
  }
}

const poste = (x: number, z: number): Objeto => ({ nome: 'poste', forma: { tipo: 'cilindro', raio: 0.12, altura: 6 }, pos: [x, 3, z], rot: [0, 0, 0, 1] });
const muro = (x: number, z: number): Objeto => ({ nome: 'muro', forma: { tipo: 'caixa', meia: [0.1, 1.2, 6] }, pos: [x, 1.2, z], rot: [0, 0, 0, 1] });

describe('retrovisor que dobra', () => {
  const x = ponta(hatch91) - SOBRA;
  const sozinho = (kmh: number) => {
    const p = new Pista();
    const c = p.por(hatch91, 0, 0);
    p.rodar(1);
    const r = p.passar(c, kmh);
    p.fim();
    return r;
  };

  it.each([
    ['poste, de frente', () => [poste(x + 0.12, 5)], 15, 1],
    ['poste, de ré', () => [poste(x + 0.12, -2)], -8, -1],
    ['muro comprido', () => [muro(x + 0.1, 10)], 15, 1],
    ['poste a 50 km/h', () => [poste(x + 0.12, 8)], 50, 1],
  ] as const)('passando 5 cm em cima de %s, o espelho dobra e o carro segue igual', (_, fixos, kmh, para) => {
    const livre = sozinho(kmh);
    const p = new Pista([...fixos()]);
    const c = p.por(hatch91, 0, 0);
    p.rodar(1);
    const r = p.passar(c, kmh);
    expect(c.carro.espelhos).toEqual([para, 0]);
    expect(Math.abs(r.velocidade / livre.velocidade - 1)).toBeLessThan(0.02);
    expect((Math.abs(r.rumo - livre.rumo) * 180) / Math.PI).toBeLessThan(0.5);
    // não é batida: nem toque na nota, nem marca na lataria
    expect([p.toques, p.impactos, c.batidas.length, p.dobras.length]).toEqual([0, 0, 0, 1]);
    expect(p.frota.foto(c).espelhos[0]).toBeCloseTo(anguloDobrado(para), 5);
    p.fim();
  });

  it('espelho com espelho: dobram os dois, e o carro parado nem acorda', () => {
    const livre = sozinho(15);
    const p = new Pista();
    const c = p.por(hatch91, 0, 0);
    const parado = p.por(lumiar4, ponta(hatch91) + ponta(lumiar4) - SOBRA, 6);
    p.rodar(2);
    expect(parado.carro.dormindo).toBe(true);
    const antes = parado.objeto.pos;
    const r = p.passar(c, 15);
    // o meu esquerdo vai para trás; o direito dele, empurrado por quem vem de trás, vai para a frente
    expect([c.carro.espelhos, parado.carro.espelhos]).toEqual([[1, 0], [0, -1]]);
    expect(parado.carro.dormindo).toBe(true);
    expect(distancia(parado.objeto.pos, antes)).toBe(0);
    expect(p.frota.foto(parado).espelhos[1]).toBeCloseTo(-DOBRADO.frente, 5);
    expect(Math.abs(r.velocidade / livre.velocidade - 1)).toBeLessThan(0.02);
    expect((Math.abs(r.rumo - livre.rumo) * 180) / Math.PI).toBeLessThan(0.5);
    expect([p.toques, p.impactos]).toEqual([0, 0]);
    p.fim();
  });

  it('a lataria continua dura: encostar de lado para o carro e conta como batida', () => {
    const p = new Pista([muro(hatch91.largura / 2 + 0.1 - 0.02, 10)]);
    const c = p.por(hatch91, 0, 0);
    p.rodar(1);
    p.passar(c, 15);
    expect(p.toques).toBeGreaterThan(0);
    p.fim();
  });

  it('gente esbarrando dobra o de um carro que dorme, e ninguém o abre sozinho', () => {
    const p = new Pista();
    const c = p.por(hatch91, 3, 4, Math.PI / 2);
    p.rodar(2);
    const [ex, , ez] = retrovisoresDe(hatch91)[0]!;
    // o carro olha para +X: o espelho esquerdo dele fica para -Z
    const [gx, gz] = [3 + ez, 4 - ex];
    expect(p.frota.esbarrar(gx, gz - 0.6, 0.25, 1.2, 0) === null).toBe(true);
    expect(p.frota.esbarrar(gx, gz - 0.2, 0.25, 1.2, 0, 3) === null).toBe(true);
    expect(p.frota.esbarrar(gx, gz - 0.2, 0.25, 1.2, 0) === c).toBe(true);
    // andando no rumo do carro, a pessoa o leva para a frente
    expect(c.carro.espelhos).toEqual([-1, 0]);
    // dobrado, não esbarra outra vez
    expect(p.frota.esbarrar(gx, gz - 0.2, 0.25, 1.2, 0) === null).toBe(true);
    p.rodar(3);
    expect([c.carro.dormindo, p.frota.foto(c).espelhos[0]]).toEqual([true, -DOBRADO.frente]);
    p.fim();
  });

  it('G abre os dois; vai embora e volta como estava', () => {
    const p = new Pista();
    const c = p.por(hatch91, 0, 0);
    p.rodar(1);
    c.carro.dobrarEspelho(1, 1);
    const estado = c.carro.guardar();
    const { objeto } = c;
    p.frota.tirar(c);
    const volta = p.frota.por(objeto, { volta: { estado, batidas: [], posto: objeto.pos } });
    expect(p.frota.foto(volta).espelhos).toEqual([0, DOBRADO.tras]);
    expect(p.frota.abrirEspelhos(volta)).toBe(true);
    expect(p.frota.abrirEspelhos(volta)).toBe(false);
    p.rodar(0.6);
    expect(p.frota.foto(volta).espelhos).toEqual([0, 0]);
    p.fim();
  });

  it('sentar ao volante ajeita os espelhos, e recomeçar a missão também', () => {
    const p = novaPartida(J, lumiar4);
    p.carro.dobrarEspelho(0, 1);
    p.comecar(0);
    expect(p.carro.espelhos).toEqual([0, 0]);
    const outro = p.frota.carros[0]!;
    outro.carro.dobrarEspelho(1, 1);
    p.assumir(outro);
    for (let i = 0; i < 240; i++) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    expect(p.foto().espelhos).toEqual([0, 0]);
    p.destruir();
  });
});

describe('o espelho na tela', () => {
  const caixa = (o: { traverse: Mesh['traverse'] }): Box3 => {
    const [b, v] = [new Box3(), new Vector3()];
    o.traverse((m) => {
      const { geometry: g } = m as Mesh;
      if (!g?.index || m.name.startsWith('retrovisor')) return;
      for (let i = 0; i < g.index.count; i++) b.expandByPoint(v.fromBufferAttribute(g.attributes.position!, g.index.getX(i)).applyMatrix4(m.matrixWorld));
    });
    return b;
  };
  const triangulos = (m: { traverse: Mesh['traverse'] }) => {
    let n = 0;
    m.traverse((o) => void (n += ((o as Mesh).geometry?.index?.count ?? 0) / 3));
    return n;
  };

  it.each(catalogo)('$id: a concha gira inteira no pé dela, sem entrar na porta nem levar lataria', async ({ id, ficha }) => {
    const m = await carregarCarro(id);
    const inteiro = triangulos(m.criar(ficha).grupo);
    const { modelo } = montarCarro(m);
    const sombra = triangulos(modelo.grupo.getObjectByName('contato')!);
    expect(triangulos(modelo.grupo) - sombra).toBe(inteiro);
    const vidro = modelo.retrovisores.esquerdo.position;
    // a física usa o lugar da ficha
    expect(vidro.distanceTo(new Vector3(...ficha.espelho!))).toBeLessThan(0.005);
    const grupos = ['espelhoEsquerdo', 'espelhoDireito'].map((n) => modelo.grupo.getObjectByName(n)!);
    const medir = (a: number) => {
      dobrarEspelhos(modelo, [a, a]);
      modelo.grupo.position.set(0, 0, 0);
      modelo.grupo.quaternion.identity();
      modelo.grupo.updateMatrixWorld(true);
      return grupos.map(caixa).map(({ min, max }, i) => (i === 0 ? { dentro: min.x, fora: max.x } : { dentro: -max.x, fora: -min.x }));
    };
    const aberto = medir(0);
    for (const e of aberto) {
      expect(e.fora).toBeGreaterThan(vidro.x + 0.05);
      expect(e.dentro).toBeGreaterThan(vidro.x - 0.2);
    }
    for (const a of [DOBRADO.tras, -DOBRADO.frente]) {
      medir(a).forEach((e, i) => {
        expect(aberto[i]!.fora - e.fora).toBeGreaterThan(0.02);
        expect(aberto[i]!.dentro - e.dentro).toBeLessThan(0.01);
      });
    }
    medir(0);
  });

  it('num carro parado só o espelho muda de lugar, e aberto de novo ele volta para a turma dos iguais', () => {
    const p = novaPartida(J, lumiar4);
    const rua = new CarrosNaRua();
    const mover = () => rua.atualizar(p.frota.carros, p.dele, (c) => p.foto(c));
    const lugares = (c: CarroDaRua) => rua.copia(c)!.map((x) => ({ nome: x.nome, cor: x.cor?.getHexString(), lugar: x.lugar.elements.slice() }));
    mover();
    const [c, vizinho] = p.frota.carros as [CarroDaRua, CarroDaRua];
    const [antes, doVizinho] = [lugares(c), lugares(vizinho)];
    c.carro.dobrarEspelho(0, 1);
    p.frota.abrirEspelhos(vizinho);
    const { pos } = c.objeto;
    p.frota.esbarrar(pos[0] + 50, pos[2], 0.3, 1, 0);
    const [ex, , ez] = retrovisoresDe(c.carro.ficha)[1]!;
    p.frota.esbarrar(pos[0] + ex, pos[2] + ez, 0.3, 0, -1);
    for (let i = 0; i < 120; i++) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    mover();
    const dobrado = lugares(c);
    expect(dobrado.length).toBeGreaterThan(antes.length);
    // cada peça de antes continua lá, no mesmo lugar e na mesma cor
    for (const peca of antes) expect(dobrado).toContainEqual(peca);
    const fora = dobrado.filter((d) => !antes.some((a) => a.lugar.every((n, i) => n === d.lugar[i])));
    expect(fora.length).toBeGreaterThanOrEqual(2);
    expect(lugares(vizinho)).toEqual(doVizinho);
    p.frota.abrirEspelhos(c);
    for (let i = 0; i < 240; i++) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    mover();
    expect(lugares(c)).toEqual(antes);
    p.destruir();
  });

  it('dobrado para trás, o espelho da tela olha para a própria porta', async () => {
    const { modelo, ficha } = montarCarro(await carregarCarro('lumiar4'));
    const espelhos = new Retrovisores(modelo, ficha);
    const vistas: Vector3[] = [];
    const r = { setRenderTarget: () => undefined, render: (_: unknown, c: PerspectiveCamera) => vistas.push(c.getWorldDirection(new Vector3())) } as never;
    const olhar = (a: number) => {
      vistas.length = 0;
      dobrarEspelhos(modelo, [a, a]);
      modelo.grupo.matrixWorld.copy(new Matrix4());
      modelo.grupo.updateMatrixWorld(true);
      espelhos.desenhar(r, {} as never, modelo, 3);
      return vistas.map((v) => v.clone());
    };
    const [e, , d] = olhar(0) as [Vector3, Vector3, Vector3];
    expect([e.z, d.z].every((z) => z < -0.97)).toBe(true);
    const [e2, dentro, d2] = olhar(DOBRADO.tras) as [Vector3, Vector3, Vector3];
    expect(e2.x).toBeLessThan(-0.7);
    expect(d2.x).toBeGreaterThan(0.7);
    expect(dentro.z).toBeLessThan(-0.97);
    olhar(0);
    espelhos.destruir();
  });
});
