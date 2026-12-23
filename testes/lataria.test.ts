import { beforeAll, describe, expect, it } from 'vitest';
import { desvios } from '../ferramentas/lataria/conferir';
import { Vistas, lerMalha } from '../ferramentas/lataria/malha';
import { type Pose, vaoEntre } from '../ferramentas/lataria/vao';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import * as onibus from '../src/carros/onibus';
import { contorno } from '../src/fisica/forma';
import { type CarroDaRua, Frota, type ObjetoCarro } from '../src/fisica/frota';
import type { Jolt } from '../src/fisica/jolt';
import { emVolta, rumoDe } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import { carregarCarro, catalogo } from '../src/garagem/catalogo';
import { DT, jolt, planoInclinado } from './apoio';
import { Toque, chegadas } from './toque';

const IDS = [...catalogo.map((c) => c.id), 'onibus'];
const item = (id: string) => (id === 'onibus' ? Promise.resolve(onibus) : carregarCarro(id));
const mm = (v: number) => Math.round(v * 1000);

let J: Jolt;
const malhas = new Map<string, { ficha: FichaCarro; tris: Float32Array }>();
async function malhaDe(id: string) {
  let m = malhas.get(id);
  if (!m) {
    const i = await item(id);
    malhas.set(id, (m = { ficha: i.ficha, tris: lerMalha(i) }));
  }
  return m;
}
beforeAll(async () => void (J = await jolt()));

/** O canto do outro carro parado em cima do vão entre o pneu e o para-lama: a forma tampa esse buraco. */
const naCaixaDeRoda = (f: FichaCarro, y: number, z: number) => Math.abs(Math.abs(z) - f.entreEixos / 2) < f.raioRoda + 0.12 && y < 2 * f.raioRoda + 0.1;

describe('a forma da física é a lataria que se vê', () => {
  it.each(IDS)('%s: no máximo 1,5 cm na frente, atrás, dos lados e nos cantos, de 20 cm a 1 m do chão', async (id) => {
    const { ficha, tris } = await malhaDe(id);
    const d = desvios(new Vistas(tris, ficha), ficha);
    console.log(`${id}: ${Object.entries(d).map(([k, o]) => `${k} ${mm(o.quanto)} mm`).join(', ')}`);
    for (const [regiao, o] of Object.entries(d)) expect(Math.abs(o.quanto), `${regiao} em ${o.onde.map((v) => v.toFixed(2))}`).toBeLessThan(0.015);
  });

  it('todo carro tem a sua medida, e o contorno do mapa, do sensor e da nota é ela', async () => {
    for (const id of IDS) {
      const { ficha: f } = await malhaDe(id);
      expect(f.lataria !== undefined, id).toBe(true);
      const c = contorno(f);
      const [largura, comprimento] = [0, 1].map((e) => Math.max(...c.map((p) => p[e]!)) - Math.min(...c.map((p) => p[e]!)));
      expect(Math.abs(largura! - f.largura), `largura de ${id}`).toBeLessThan(0.04);
      expect(Math.abs(comprimento! - f.comprimento), `comprimento de ${id}`).toBeLessThan(0.04);
    }
  });
});

describe('no toque não sobra ar entre dois carros', () => {
  it.each(IDS)('%s: em 0, 15, 30, 45 e 90 graus o vão é de no máximo 2 cm', async (id) => {
    const [a, b] = [await malhaDe(id), await malhaDe(id === 'lumiar4' ? 'hatch91' : 'lumiar4')];
    const t = new Toque(J);
    const vaos: number[] = [];
    for (const graus of [0, 15, 30, 45, 90]) for (const { nome, de, caminho } of chegadas(a.ficha, b.ficha, graus, 0.3)) {
      const r = t.levar(a.ficha, b.ficha, de, caminho);
      expect(r !== null, `${nome} a ${graus} graus`).toBe(true);
      const { vao } = vaoEntre(a.tris, b.tris, r!.pose);
      const [x, y, z] = r!.ponto;
      const [s, c] = [Math.sin(de.rumo), Math.cos(de.rumo)];
      const [dx, dz] = [x - r!.pose.x, z - r!.pose.z];
      const roda = naCaixaDeRoda(a.ficha, y, z) || naCaixaDeRoda(b.ficha, y, dx * s + dz * c);
      vaos.push(vao);
      expect(vao, `${nome} a ${graus} graus, em ${r!.ponto.map((v) => v.toFixed(2))}`).toBeLessThan(roda ? 0.04 : 0.02);
    }
    t.fim();
    console.log(`${id}: vão no toque ${vaos.map(mm).join(' ')} mm`);
  });
});

/** Dois carros de verdade num pátio plano: um parado na origem, o outro andando solto. */
class Patio {
  readonly mundo = new Mundo(J, planoInclinado(0), []);
  readonly frota = new Frota(this.mundo, []);

  por(ficha: FichaCarro, { x, z, rumo }: Pose, kmh = 0): CarroDaRua {
    const o: ObjetoCarro = { nome: 'carro', forma: { tipo: 'carro', ficha, cor: '#888888' }, pos: [x, 0, z], rot: emVolta([0, 1, 0], rumo) };
    const c = this.frota.por(o, { freioMao: 1, marcha: '1' });
    if (!kmh) return c;
    this.mundo.dirigido = c.carro;
    c.carro.ocupado = true;
    c.carro.pedais = { marcha: 'N', acelerador: 0, freio: 0, freioMao: 0, volante: 0 };
    const e = c.carro.guardar();
    c.carro.repor({
      ...e, vel: [(Math.sin(rumo) * kmh) / 3.6, 0, (Math.cos(rumo) * kmh) / 3.6],
      rodas: e.rodas.map((r) => ({ ...r, omega: kmh / 3.6 / c.carro.ficha.raioRoda })), dormindo: false,
    });
    return c;
  }
}

const poseDe = (c: CarroDaRua): Pose => ({ x: c.objeto.pos[0], z: c.objeto.pos[2], rumo: rumoDe(c.objeto.rot) });
/** O carro `b` visto do carro `a`. */
function relativa(a: Pose, b: Pose): Pose {
  const [s, c] = [Math.sin(a.rumo), Math.cos(a.rumo)];
  const [dx, dz] = [b.x - a.x, b.z - a.z];
  return { x: dx * c - dz * s, z: dx * s + dz * c, rumo: b.rumo - a.rumo };
}

describe('o aviso de batida', () => {
  it.each([[0, 2], [30, 2], [45, 5], [90, 5]])('só vem quando a lataria encosta (%i graus, a %i km/h)', async (graus, kmh) => {
    const [a, b] = [await malhaDe('lumiar4'), await malhaDe('hatch91')];
    const p = new Patio();
    const parado = p.por(lumiar4, { x: 0, z: 0, rumo: 0 });
    const rumo = (graus * Math.PI) / 180;
    const longe = 5.2;
    const anda = p.por(hatch91, { x: 0.2 - Math.sin(rumo) * longe, z: -1 - Math.cos(rumo) * longe, rumo }, kmh);
    for (let i = 0; i < 8 / DT && !p.mundo.encostos.length; i++) p.frota.passo(DT);
    expect(p.mundo.encostos.length).toBeGreaterThan(0);
    const { vao } = vaoEntre(a.tris, b.tris, relativa(poseDe(parado), poseDe(anda)));
    console.log(`${graus} graus: avisou com ${mm(vao)} mm de vão`);
    expect(vao).toBeLessThan(0.02);
    p.mundo.destruir();
  });

  it('passar a 3 cm da lataria do outro, de ponta a ponta, não é batida', () => {
    const p = new Patio();
    p.por(lumiar4, { x: 0, z: 0, rumo: 0 });
    const meia = (f: FichaCarro) => Math.max(...contorno(f).map((q) => q[0]));
    const anda = p.por(hatch91, { x: meia(lumiar4) + meia(hatch91) + 0.03, z: -6, rumo: 0 }, 12);
    let toques = 0;
    for (let i = 0; i < 5 / DT; i++) {
      p.frota.passo(DT);
      toques += p.mundo.encostos.length;
    }
    expect(anda.objeto.pos[2]).toBeGreaterThan(4);
    expect(toques).toBe(0);
    p.mundo.destruir();
  });
});

it('a forma medida custa no máximo 10% a mais por passo que a caixa, com 60 carros na rua', async () => {
  const fichas: FichaCarro[] = [];
  for (const { id } of catalogo) fichas.push((await malhaDe(id)).ficha);
  const montar = (caixa: boolean) => {
    const p = new Patio();
    const f = (i: number): FichaCarro => (caixa ? { ...fichas[i % fichas.length]!, lataria: undefined } : fichas[i % fichas.length]!);
    for (let i = 0; i < 60; i++) p.por(f(i), { x: -20 + (i % 10) * 4, z: -20 + Math.floor(i / 10) * 7, rumo: 0 });
    const anda = p.por(f(0), { x: 40, z: -50, rumo: 0 }, 5);
    anda.carro.pedais = { ...anda.carro.pedais, marcha: 'D' };
    for (let i = 0; i < 4 / DT; i++) p.frota.passo(DT);
    return p;
  };
  const [caixa, medida] = [montar(true), montar(false)];
  const custo = [Infinity, Infinity];
  for (let k = 0; k < 24; k++) for (const [i, p] of [caixa, medida].entries()) {
    const t = performance.now();
    for (let n = 0; n < 120; n++) p.frota.passo(DT);
    custo[i] = Math.min(custo[i]!, (performance.now() - t) / 120);
  }
  console.log(`60 carros: ${custo[0]!.toFixed(4)} ms por passo com a caixa, ${custo[1]!.toFixed(4)} com a lataria medida`);
  expect(custo[1]! / custo[0]!).toBeLessThan(1.1);
  caixa.mundo.destruir();
  medida.mundo.destruir();
});
