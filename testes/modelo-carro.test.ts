import { Box3, Mesh, MeshStandardMaterial, Raycaster, Vector3 } from 'three';
import type { BufferGeometry, Object3D } from 'three';
import { describe, expect, it } from 'vitest';
import { carros, criarHatch91Estacionado, criarLumiar4Estacionado, hatch91, lumiar4, rodas } from '../src/carros';
import type { ItemGaragem, ModeloCarro } from '../src/carros';

type Modulo = ItemGaragem & { criarEstacionado: ItemGaragem['criar'] };
const pastas = import.meta.glob<Modulo>(['../src/carros/*/index.ts', '!../src/carros/rodas/index.ts']);
/** Pasta sem `ficha.ts` é carro em obra. O ônibus fica fora da garagem, mas está pronto. */
const prontos = new Set(['onibus', ...Object.keys(import.meta.glob('../src/carros/*/ficha.ts')).map((c) => c.split('/').at(-2)!)]);
/** CARRO=<id> confere só um carro, mesmo que ainda esteja em obra. */
const escolhido = (globalThis as { process?: { env: Record<string, string | undefined> } }).process?.env.CARRO;
const novos = await Promise.all(Object.entries(pastas).filter(([c]) => { const id = c.split('/').at(-2)!; return escolhido ? id === escolhido : prontos.has(id); }).map(([, baixar]) => baixar()));
const conferidos: readonly ItemGaragem[] = escolhido ? novos : [...carros, ...novos];
/** Carros com a malha enxugada: até 60 mil triângulos dirigido e 12 mil parado, porque um pátio tem dezenas deles. */
const ENXUTOS = new Set(['hatch91', 'lumiar4', 'lumiar-s5']);
/** O Lumiar S5 passa dos 60 mil por causa dos comandos de avião no teto e no console. */
const TETO_DIRIGIDO: Readonly<Record<string, number>> = { 'lumiar-s5': 66000 };
/** Triângulos da versão parada. */
const parados: readonly (readonly [string, ItemGaragem['criar'], ItemGaragem['ficha'], number])[] = [
  ...(escolhido ? [] : [['hatch91', criarHatch91Estacionado, hatch91, 12000], ['lumiar4', criarLumiar4Estacionado, lumiar4, 12000]] as const),
  ...novos.map((m) => [m.ficha.id, m.criarEstacionado, m.ficha, ENXUTOS.has(m.ficha.id) ? 12000 : 16000] as const),
];

const malhas = (c: ModeloCarro) => {
  const l: Mesh[] = [];
  c.grupo.updateMatrixWorld(true);
  c.grupo.traverse((o) => o instanceof Mesh && o.visible && l.push(o));
  return l;
};
const triangulos = (l: Mesh[]) => l.reduce((s, m) => s + (m.geometry as BufferGeometry).index!.count / 3, 0);
const nome = (c: ModeloCarro, n: string) => c.grupo.getObjectByName(n) as Mesh;

/** Pontos espalhados pelos triângulos, no espaço do carro. */
function amostras(m: Mesh): Vector3[] {
  const g = m.geometry as BufferGeometry;
  const p = g.attributes.position!;
  const r: Vector3[] = [];
  const v = [new Vector3(), new Vector3(), new Vector3()] as const;
  for (let i = 0; i < g.index!.count; i += 3) {
    v.forEach((q, k) => q.fromBufferAttribute(p, g.index!.getX(i + k)));
    r.push(v[0].clone(), v[0].clone().add(v[1]).add(v[2]).divideScalar(3), v[0].clone().lerp(v[1], 0.5), v[1].clone().lerp(v[2], 0.5));
  }
  return r;
}

/** Erro na altura do teto, que pode ser pintado ou de vidro preto. A antena, no meio, não conta. */
function erroDoTeto(c: ModeloCarro, altura: number) {
  const topo = ['pintura', 'paleta'].map((n) => amostras(nome(c, n)).reduce((y, p) => (Math.abs(p.x) > 0.1 ? Math.max(y, p.y) : y), 0));
  expect(topo[0], 'pintura acima do teto').toBeLessThan(altura + 0.02);
  return Math.min(...topo.map((y) => Math.abs(y - altura)));
}

describe.each(conferidos.map((c) => [c.ficha.id, c] as const))('modelo %s', (_id, { ficha, criar }) => {
  const c = criar(ficha);

  it('tem as medidas da ficha, com erro menor que 2 cm', () => {
    c.grupo.updateMatrixWorld(true);
    const lata = new Box3().setFromObject(nome(c, 'pintura'));
    const tudo = lata.clone();
    for (const n of ['freio', 'farol', 'placas', 'setaEsquerda', 'setaDireita']) tudo.expandByObject(nome(c, n));
    // os espelhos externos não contam na largura: mede só o que está abaixo da cintura
    const larga = new Box3().setFromPoints(amostras(nome(c, 'pintura')).filter((p) => p.y < 0.85));
    const abaixo = new Box3().setFromPoints(amostras(nome(c, 'paleta')).filter((p) => p.y < 0.8));
    const z1 = Math.max(tudo.max.z, abaixo.max.z);
    const z0 = Math.min(tudo.min.z, abaixo.min.z);
    const x1 = Math.max(larga.max.x, abaixo.max.x);
    const x0 = Math.min(larga.min.x, abaixo.min.x);
    expect(Math.abs(z1 - z0 - ficha.comprimento)).toBeLessThan(0.02);
    expect(Math.abs(z1 - (ficha.entreEixos / 2 + ficha.balancoDianteiro))).toBeLessThan(0.02);
    expect(Math.abs(x1 - x0 - ficha.largura)).toBeLessThan(0.02);
    expect(erroDoTeto(c, ficha.altura)).toBeLessThan(0.02);
    expect(Math.min(lata.min.y, abaixo.min.y)).toBeGreaterThan(ficha.vaoLivre - 0.02);
  });

  it('põe as rodas nos eixos, com o raio e a largura da ficha', () => {
    const zd = ficha.entreEixos / 2;
    const esperado = {
      de: [ficha.bitolaDianteira / 2, zd],
      dd: [-ficha.bitolaDianteira / 2, zd],
      te: [ficha.bitolaTraseira / 2, -zd],
      td: [-ficha.bitolaTraseira / 2, -zd],
    } as const;
    for (const [k, [x, z]] of Object.entries(esperado)) {
      const r = c.rodas[k as keyof typeof c.rodas];
      expect(r.position.x).toBeCloseTo(x, 5);
      expect(r.position.y).toBeCloseTo(ficha.raioRoda, 5);
      expect(r.position.z).toBeCloseTo(z, 5);
      for (const d of rodas) {
        c.definirRoda(d.id);
        r.updateMatrixWorld(true);
        const b = new Box3().setFromObject(r).getSize(new Vector3());
        expect(Math.abs(b.y / 2 - ficha.raioRoda)).toBeLessThan(0.004);
        expect(Math.abs(b.x - ficha.larguraPneu)).toBeLessThan(0.02);
      }
    }
    expect(() => c.definirRoda('não existe')).toThrow();
  });

  it('esterça 40 graus para os dois lados sem atravessar a lataria', () => {
    const pontos = [...amostras(nome(c, 'pintura')), ...amostras(nome(c, 'paleta'))];
    const zd = ficha.entreEixos / 2;
    for (const lado of [1, -1])
      for (const graus of [0, 40, -40]) {
        const a = (graus * Math.PI) / 180;
        const dentro = pontos.filter((p) => {
          const x = p.x - (lado * ficha.bitolaDianteira) / 2;
          const y = p.y - ficha.raioRoda;
          const z = p.z - zd;
          const xl = x * Math.cos(a) - z * Math.sin(a);
          const zl = x * Math.sin(a) + z * Math.cos(a);
          return Math.abs(xl) < ficha.larguraPneu / 2 - 0.012 && Math.hypot(y, zl) < ficha.raioRoda - 0.012 && Math.hypot(y, zl) > 0.16;
        });
        expect(dentro.length, `lado ${lado}, ${graus} graus`).toBeLessThanOrEqual(4);
      }
  });

  it('tem espelhos com UV de 0 a 1, virados para trás e um pouco para o motorista', () => {
    c.grupo.updateMatrixWorld(true);
    for (const [k, m] of Object.entries(c.retrovisores)) {
      const uv = (m.geometry as BufferGeometry).attributes.uv!;
      const us = Array.from({ length: uv.count }, (_, i) => uv.getX(i));
      const vs = Array.from({ length: uv.count }, (_, i) => uv.getY(i));
      expect([Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)].map((v) => +v.toFixed(4))).toEqual([0, 1, 0, 1]);
      const p = m.getWorldPosition(new Vector3());
      const n = new Vector3(0, 0, 1).transformDirection(m.matrixWorld);
      expect(n.z, k).toBeLessThan(-0.6);
      const olho = c.olhoMotorista.clone().sub(p).normalize();
      expect(Math.sign(n.x), k).toBe(Math.sign(olho.x));
      // o raio que sai do olho volta para trás do carro, quase no nível do chão
      const volta = olho.clone().negate().reflect(n);
      expect(volta.z, k).toBeLessThan(-0.95);
      expect(Math.abs(volta.y), k).toBeLessThan(0.15);
      // a figura não pode ficar deitada nem de cabeça para baixo
      expect(new Vector3(0, 1, 0).transformDirection(m.matrixWorld).y, k).toBeGreaterThan(0.9);
    }
  });

  it('deixa o motorista ver o capô, a rua e os três espelhos', () => {
    // só peça opaca atrapalha a visão
    const opacas = malhas(c).filter((m) => m.name !== 'vidro' && !m.name.startsWith('retrovisor'));
    const livre = (alvo: Vector3, folga: number) => {
      const d = alvo.clone().sub(c.olhoMotorista);
      const r = new Raycaster(c.olhoMotorista, d.clone().normalize(), 0.05, d.length() - folga);
      return r.intersectObjects(opacas as Object3D[], false).length === 0;
    };
    for (const m of Object.values(c.retrovisores)) expect(livre(m.getWorldPosition(new Vector3()), 0.005), m.name).toBe(true);
    expect(livre(new Vector3(c.olhoMotorista.x, 0, 14), 0.01), 'rua à frente').toBe(true);
    // o ônibus não tem capô
    if (ficha.id === 'onibus') return;
    // um palmo de capô aparece por cima do painel
    const r = new Raycaster(c.olhoMotorista, new Vector3(0, 0, 1));
    const ve = Array.from({ length: 60 }, (_, i) => {
      r.set(c.olhoMotorista, new Vector3(-0.1, -0.12 - i * 0.004, 1).normalize());
      return r.intersectObjects(opacas as Object3D[], false)[0]?.object.name;
    });
    expect(ve.filter((n) => n === 'pintura').length).toBeGreaterThan(2);
  });

  it('não tem nada colado na câmera do motorista', () => {
    const perto = malhas(c).flatMap(amostras).filter((p) => p.distanceTo(c.olhoMotorista) < 0.12);
    expect(perto.length).toBe(0);
  });

  it('tem luzes prontas para acender e pintura separada por unidade', () => {
    for (const m of Object.values(c.luzes)) {
      expect(m).toBeInstanceOf(MeshStandardMaterial);
      expect(m.emissive.getHex()).not.toBe(0);
      expect(m.emissiveIntensity).toBe(0);
    }
    const d = criar(ficha);
    c.definirCor('#ff0000');
    d.definirCor('#00ff00', 'fosco');
    const cor = (x: ModeloCarro) => (nome(x, 'pintura').material as MeshStandardMaterial).color.getHexString();
    expect(cor(c)).toBe('ff0000');
    expect(cor(d)).toBe('00ff00');
    expect(d.luzes.freio).not.toBe(c.luzes.freio);
    // mesma geometria nas duas unidades
    expect(nome(d, 'pintura').geometry).toBe(nome(c, 'pintura').geometry);
  });

  it('leva velocidade e giro para o painel', () => {
    expect(c.definirPainel).toBeDefined();
    for (const l of [{ velocidade: 0, rpm: 0, marcha: 'P' }, { velocidade: 87.4, rpm: 3100, marcha: '3' }, { velocidade: 400, rpm: 9000, marcha: 'D' }]) expect(() => c.definirPainel!(l)).not.toThrow();
  });

  it('cabe no orçamento de triângulos e desenhos', () => {
    if (ENXUTOS.has(ficha.id)) expect(triangulos(malhas(criar(ficha))), 'roda de fábrica').toBeLessThan(TETO_DIRIGIDO[ficha.id] ?? 60000);
    for (const d of rodas) {
      c.definirRoda(d.id);
      const l = malhas(c);
      expect(l.length).toBeLessThanOrEqual(20);
      // 66 mil é a conta do carro com a roda dele; a de outro carro pode passar um pouco
      expect(triangulos(l), d.id).toBeLessThan(68000);
    }
  });
});

describe.each(parados)('versão estacionada %s', (id, criar, ficha, limite) => {
  it('é mais leve e mantém o contrato', () => {
    const c = criar(ficha);
    // os outros trazem a própria roda parada: neles só ela conta
    for (const d of ENXUTOS.has(id) ? rodas : [null]) {
      if (d) c.definirRoda(d.id);
      const l = malhas(c);
      // fora a placa, que tem o seu próprio desenho para cada carro ter a dele
      expect(l.filter((m) => m.name !== 'placa').length).toBeLessThanOrEqual(14);
      expect(triangulos(l), d?.id).toBeLessThanOrEqual(limite);
    }
    expect(c.retrovisores.interno).toBeInstanceOf(Mesh);
    expect(c.volante).toBeDefined();
    expect(c.definirPainel).toBeUndefined();
  });

  it.runIf(ENXUTOS.has(id))('continua do tamanho do carro de verdade', () => {
    const c = criar(ficha);
    c.grupo.updateMatrixWorld(true);
    expect(erroDoTeto(c, ficha.altura)).toBeLessThan(0.02);
    // o para-choque pode ser pintado ou de plástico
    const casco = ['pintura', 'paleta'].reduce((b, n) => b.expandByObject(nome(c, n)), new Box3());
    expect(Math.abs(casco.max.z - casco.min.z - ficha.comprimento)).toBeLessThan(0.05);
    // nenhum vértice pode sumir no infinito quando a malha é enxugada
    for (const m of malhas(c)) for (const v of (m.geometry as BufferGeometry).attributes.position!.array) if (!Number.isFinite(v)) throw new Error(m.name);
  });
});
