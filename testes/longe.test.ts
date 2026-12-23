import { type BufferGeometry, ShaderLib, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros/fichas';
import { carregarMeio, geometriaDeLonge, geometriaDoMeio, idsDeLonge, materialDeLonge } from '../src/carros/longe';
import type { FichaCarro } from '../src/carros/tipos';

const modulos = import.meta.glob<Record<string, unknown>>('../src/carros/*/ficha.ts', { eager: true });
const fichas = new Map<string, FichaCarro>([[hatch91.id, hatch91], [lumiar4.id, lumiar4]]);
for (const [caminho, m] of Object.entries(modulos)) {
  const id = caminho.split('/').at(-2)!;
  const f = Object.values(m).find((v) => (v as FichaCarro | undefined)?.id === id) as FichaCarro | undefined;
  if (f) fichas.set(id, f);
}

const triangulos = (g: BufferGeometry) => g.index!.count / 3;
/** Os três cantos e a normal (com o tamanho da área) de cada triângulo. */
function* faces(g: BufferGeometry) {
  const p = g.attributes.position!;
  for (let i = 0; i < g.index!.count; i += 3) {
    const v = [0, 1, 2].map((k) => g.index!.getX(i + k)) as [number, number, number];
    const [a, b, c] = v.map((k) => new Vector3().fromBufferAttribute(p, k)) as [Vector3, Vector3, Vector3];
    yield { v, a, b, c, n: b.clone().sub(a).cross(c.clone().sub(a)).multiplyScalar(0.5) };
  }
}

beforeAll(carregarMeio);

it('todo carro do jogo tem versão de longe', () => {
  for (const id of fichas.keys()) expect(idsDeLonge, `rode: node ferramentas/gerar-longe.mjs (falta ${id})`).toContain(id);
});

describe.each([...fichas.keys()])('%s de longe', (id) => {
  const f = fichas.get(id)!;
  it.each([['longe', geometriaDeLonge, 150, 350], ['meio', geometriaDoMeio, 1200, 2500]] as const)('%s', (_nome, geometria, min, max) => {
    const g = geometria(id);
    expect(geometria(id)).toBe(g);
    expect(triangulos(g)).toBeGreaterThanOrEqual(min);
    expect(triangulos(g)).toBeLessThanOrEqual(max);

    // medidas da ficha: comprimento e chão na malha toda, largura abaixo dos retrovisores, altura sem a escada do teto
    const [p, cor, brilho, normal] = [g.attributes.position!, g.attributes.color!, g.attributes.brilho!, g.attributes.normal!];
    const caixa = { x: 0, y: 0, y0: 9, z0: 9, z1: -9 };
    for (let i = 0; i < p.count; i++) {
      const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)];
      if (y < f.altura / 2) caixa.x = Math.max(caixa.x, Math.abs(x));
      if (cor.getW(i) === 1 || id !== 'quadradinho') caixa.y = Math.max(caixa.y, y);
      caixa.y0 = Math.min(caixa.y0, y);
      caixa.z0 = Math.min(caixa.z0, z);
      caixa.z1 = Math.max(caixa.z1, z);
    }
    const frente = f.entreEixos / 2 + f.balancoDianteiro;
    expect(Math.abs(caixa.z1 - frente)).toBeLessThan(0.03);
    expect(Math.abs(caixa.z0 - (frente - f.comprimento))).toBeLessThan(0.03);
    expect(Math.abs(2 * caixa.x - f.largura)).toBeLessThan(0.03);
    expect(Math.abs(caixa.y - f.altura)).toBeLessThan(0.03);
    expect(Math.abs(caixa.y0)).toBeLessThan(0.01);

    // cor, brilho e normal de todo vértice
    const pecas = new Set<number>();
    for (let i = 0; i < p.count; i++) {
      for (const c of [cor.getX(i), cor.getY(i), cor.getZ(i), brilho.getX(i), brilho.getY(i)]) expect(c >= 0 && c <= 1).toBe(true);
      expect(Math.abs(Math.hypot(normal.getX(i), normal.getY(i), normal.getZ(i)) - 1)).toBeLessThan(0.01);
      pecas.add(cor.getW(i));
    }
    expect([...pecas].sort()).toEqual([0, 0.25, 0.5, 1]);

    // normais para fora: o volume é positivo, a luz concorda com a face e as pontas olham para o lado delas
    let volume = 0;
    let lataria = 0;
    let total = 0;
    const pontas = [new Vector3(1, 0, 0), new Vector3(-1, 0, 0), new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(0, 0, -1)].map((d) => ({ d, soma: 0 }));
    for (const { v, a, b, c, n } of faces(g)) {
      volume += a.dot(b.clone().cross(c)) / 6;
      const m = new Vector3().fromBufferAttribute(normal, v[0]);
      expect(m.dot(n)).toBeGreaterThan(0);
      const area = n.length();
      total += area;
      if (cor.getW(v[0]) === 1) lataria += area;
      const meio = a.clone().add(b).add(c).divideScalar(3);
      for (const q of pontas) {
        const limite = q.d.y ? f.altura - 0.12 : q.d.x ? f.largura / 2 - 0.08 : (q.d.z > 0 ? frente : f.comprimento - frente) - 0.12;
        if (meio.dot(q.d) > limite) q.soma += n.dot(q.d);
      }
    }
    expect(volume).toBeGreaterThan(0.35 * f.comprimento * f.largura * f.altura);
    // o ônibus é quase todo branco e vidro: só as ondas e o teto de trás pegam cor
    expect(lataria / total).toBeGreaterThan(id === 'onibus' ? 0.15 : 0.2);
    for (const q of pontas) expect(q.soma, `ponta ${q.d.toArray()}`).toBeGreaterThan(0);
  });
});

describe('material de longe', () => {
  it('é um só, e só a lataria pega a cor da instância', () => {
    const m = materialDeLonge();
    expect(materialDeLonge()).toBe(m);
    const { vertexShader, fragmentShader } = ShaderLib.standard;
    const s = { vertexShader, fragmentShader, uniforms: {} } as unknown as Parameters<typeof m.onBeforeCompile>[0];
    m.onBeforeCompile(s, null as never);
    // se o Three.js mudar os pedaços do shader, a troca não acontece calada
    for (const t of ['vBrilho = brilho', 'lataria', 'perto.z']) expect(s.vertexShader).toContain(t);
    for (const t of ['roughnessFactor = vBrilho.x', 'metalnessFactor = vBrilho.y']) expect(s.fragmentShader).toContain(t);
  });

  it('recusa carro que não existe', () => {
    expect(() => geometriaDeLonge('nenhum')).toThrow();
  });
});
