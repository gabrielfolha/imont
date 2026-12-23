import { readFileSync } from 'node:fs';
import { type BufferGeometry, type Material, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { planejarLoteMurado } from '../src/cenario/construcao/bairro/lote-murado';
import { olharDe } from '../src/cenario/construcao/empena';
import { Malha, type MateriaisMalha } from '../src/cenario/malha';
import { Colados, type Erguido, type Lugar, type MateriaisColados, type TipoComercio, erguerComercio } from '../src/marcos';
import { RAMOS } from '../src/marcos/nomes';
import { CENTRO, MIOLO, noCentro } from '../src/real/centro';
import { type Indice, lerBloco } from '../src/real/formato';
import { PISOS, marcaDoPiso, pisoDo } from '../src/real/pisos-calcada';
import { lugar } from './apoio-comercio';

vi.setConfig({ testTimeout: 30000 });

const material = new MeshStandardMaterial();
const materiais = new Proxy({}, { get: (): Material => material }) as unknown as MateriaisMalha;
const colados: MateriaisColados = { letras: material, vitrine: material, folha: material, janelas: material };

function erguer(l: Lugar, simples: boolean): { feito: Erguido; tri: number; finito: boolean } {
  const [m, x] = [new Malha(), new Colados()];
  m.simples = simples;
  const feito = erguerComercio(m, x, l);
  let [tri, finito] = [0, true];
  for (const g of [m.montar(materiais), x.montar(colados)]) g.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const { index, attributes } = o.geometry as BufferGeometry;
    tri += index!.count / 3;
    finito &&= Object.values(attributes).every((a) => [...a.array].every(Number.isFinite));
  });
  return { feito, tri, finito };
}

/** O mesmo lote, agora no centro e com outra rua passando na direita. */
const deEsquina = (tipo: TipoComercio, s: number, rampa = 0, terreo?: readonly TipoComercio[]): Lugar => {
  const l = lugar(tipo, s, rampa, { recuo: 0, calcada: 2 });
  const largura = l.frente[1][0];
  return { ...l, centro: true, borda: (a, d = 0) => Math.min(0.3 - d, largura + 0.3 - a), ...(terreo && { terreo: terreo.map((t) => ({ tipo: t, nome: RAMOS[t] })) }) };
};

describe('o centro da cidade', () => {
  it('cada lado do prédio sabe para onde dá', () => {
    const borda = (x: number, z: number) => Math.min(0.3 - z, 10.3 - x);
    expect(olharDe([10, 0], [10, -14], borda)).toBe('rua');
    expect(olharDe([0, -14], [0, 0], borda)).toBe('lado');
    expect(olharDe([10, -14], [0, -14], borda)).toBe('fundo');
    // a lateral de um lote raso fica perto da calçada da frente, mas não dá para ela
    expect(olharDe([10, 0], [10, -5], (_, z) => 0.3 - z)).toBe('lado');
    expect(olharDe([10, 0], [10, -14])).toBe('lado');
    // recuada da outra rua, ou com ela em diagonal, continua de esquina; com um lote no meio, não
    const recuada = (x: number, z: number) => Math.min(0.3 - z, 16.2 - x);
    expect(olharDe([10, 0], [10, -14], recuada)).toBe('rua');
    expect(olharDe([10, 0], [10, -14], (x, z) => Math.min(0.3 - z, 12 - x - z * 0.3))).toBe('rua');
    expect(olharDe([10, 0], [10, -14], recuada, (x) => (x > 10.2 && x < 15 ? 0 : -1))).toBe('lado');
  });

  it.each(['roupa', 'bar', 'farmacia', 'oficina', 'borracharia', 'concessionaria', 'mercado', 'escola', 'hospital', 'hotel', 'escritorios', 'apartamentos', 'galeria'] as const)('%s de esquina tem vitrine, porta ou janela também na outra rua, embaixo e em cima', (tipo) => {
    for (let s = 0; s < 8; s++) {
      const l = deEsquina(tipo, s);
      const largura = l.frente[1][0];
      const [m, x] = [new Malha(), new Colados()];
      erguerComercio(m, x, l);
      let [embaixo, emCima] = [0, 0];
      for (const g of [m.montar(materiais), x.montar(colados)]) g.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const p = (o.geometry as BufferGeometry).attributes['position']!;
        for (let k = 0; k < p.count; k++) {
          const [fora, y, z] = [p.getX(k) - largura, p.getY(k), p.getZ(k)];
          // dentro da parede fica o vidro recuado; por fora, o que é rente a ela. As quinas do prédio não contam
          if (z > -1 || z < -8 || Math.abs(fora) > 0.2 || Math.abs(fora) < 0.0095) continue;
          if (y > 0.3 && y < 3.2) embaixo++;
          else if (y > 4.2) emCima++;
        }
      });
      expect(embaixo, `térreo, semente ${s}`).toBeGreaterThan(3);
      if (l.andares > 1) expect(emCima, `andares, semente ${s}`).toBeGreaterThan(3);
    }
  });

  it.each(['roupa', 'bar', 'galeria', 'apartamentos', 'escritorios'] as const)('%s de esquina, no plano e na ladeira: a física de longe é a de perto e o desenho cabe', (tipo) => {
    for (const rampa of [0, 0.12, -0.12]) for (let s = 0; s < 8; s++) {
      const l = deEsquina(tipo, s, rampa);
      const [perto, longe] = [erguer(l, false), erguer(l, true)];
      expect(perto.finito && longe.finito).toBe(true);
      expect(longe.feito.corpo).toEqual(perto.feito.corpo);
      expect(longe.feito.solidos).toEqual(perto.feito.solidos);
      expect(perto.tri, `semente ${s}`).toBeLessThanOrEqual(6000);
      expect(longe.tri, `semente ${s}`).toBeLessThanOrEqual(1500);
      expect(longe.tri).toBeLessThan(perto.tri);
    }
  });

  it('o térreo que se conhece vira loja, mesmo com um lote de cada feitio', () => {
    for (const tipo of ['apartamentos', 'escritorios', 'galeria'] as const) for (let s = 0; s < 6; s++) expect(erguer(deEsquina(tipo, s, 0, ['farmacia', 'bar']), false).finito).toBe(true);
  });

  it('no miolo o terreno vazio é exceção, e o que entra no lugar dele cabe no lote', () => {
    const ler = (n: string): unknown => JSON.parse(readFileSync(new URL(`../public/cidade/${n}`, import.meta.url), 'utf8'));
    const { lado, blocos } = ler('indice.json') as Indice;
    let [murados, crus] = [0, 0];
    for (const k of ['-1_-1', '0_-1', '-1_0', '0_0'].filter((q) => blocos.includes(q))) {
      const { cad: _, ...cru } = ler(`b_${k}.json`) as { cad?: 1; predios: { u: string }[] };
      crus += cru.predios.filter((p) => p.u === 'terreno').length;
      const { predios } = lerBloco(cru, lado);
      murados += predios.filter((p) => p.uso === 'terreno' && Math.hypot(...p.contorno[0]!) < MIOLO).length;
      expect(lerBloco(cru, lado).predios).toEqual(predios);
      for (const p of predios) if (p.uso === 'loja' && p.porRegra) {
        const [a, b, c] = p.contorno;
        expect(Math.hypot(b![0] - a![0], b![1] - a![1])).toBeGreaterThan(4.2);
        expect(Math.hypot(c![0] - b![0], c![1] - b![1])).toBeGreaterThan(5);
      }
    }
    // o que sobra é quase tudo estacionamento
    expect(crus).toBeGreaterThan(40);
    expect(murados / crus).toBeLessThan(0.65);
  });

  it('o muro do terreno vazio é em trechos, e segura o carro onde se vê', () => {
    let portoes = 0;
    for (const rampa of [0, 0.1]) for (let s = 0; s < 24; s++) {
      const L = 7 + (s % 6) * 2.6;
      const chao = (x: number): number => x * rampa;
      const o = planejarLoteMurado({ contorno: [[0, 0], [L, 0], [L, -10], [0, -10]], frente: 0, semente: s * 131 + 5, chao, entradas: s % 4 ? [] : [[L / 2, 1.5]] })!;
      // a frente é de pedaços que se derrubam; o resto da volta é parede
      const corpos = [...o.solidos, ...o.cercados.flatMap((c) => c.trechos.map((t) => ({
        contorno: ([[t.x0, t.z0], [t.x1, t.z0], [t.x1, t.z1], [t.x0, t.z1]] as const).map(([u, v]) => [c.x + u * c.dx - v * c.dz, c.z + u * c.dz + v * c.dx] as const), base: t.y0, topo: t.y1,
      })))];
      const barra = (x: number, z: number): boolean => corpos.some(({ contorno: c, base, topo }) => {
        const [xs, zs] = [c.map((q) => q[0]), c.map((q) => q[1])];
        return x >= Math.min(...xs) - 0.01 && x <= Math.max(...xs) + 0.01 && z >= Math.min(...zs) && z <= Math.max(...zs) && base < chao(x) + 0.3 && topo > chao(x) + 0.9;
      });
      for (let x = 0.05; x < L; x += 0.2) expect(barra(x, -0.03), `${x} no lote ${s}`).toBe(true);
      const m = new Malha(true);
      o.desenhar(m);
      m.marcar('fim');
      portoes += m.partes.some((p) => p.nome === 'portao') ? 1 : 0;
      for (const { geometria } of m.partes) {
        const p = geometria.attributes['position']!;
        for (let k = 0; k < p.count; k++) if (p.getY(k) > chao(p.getX(k)) + 0.35 && p.getY(k) < chao(p.getX(k)) + 1.2) expect(p.getZ(k)).toBeLessThan(0.09);
      }
      let tri = 0;
      m.montar(materiais).traverse((q) => { if (q instanceof Mesh) tri += (q.geometry as BufferGeometry).index!.count / 3; });
      expect(tri).toBeLessThan(4500);
    }
    expect(portoes).toBeGreaterThan(20);
  });

  it('o petit-pavé fica em parte das quadras, e nelas um lote ou outro já trocou', () => {
    const pedra = PISOS.indexOf('petitPave');
    const quadras = Array.from({ length: 400 }, (_, q) => Array.from({ length: 8 }, (_v, k) => pisoDo('rua', 'Rua A', 100, 100, q * 8 + k, q)).filter((d) => d.piso === pedra).length);
    const cheias = quadras.filter((n) => n >= 4).length / quadras.length;
    expect(cheias).toBeGreaterThan(0.14);
    expect(cheias).toBeLessThan(0.36);
    expect(quadras.some((n) => n > 3 && n < 8)).toBe(true);
    expect(noCentro(CENTRO + 1, 0)).toBe(false);
    for (let n = 0; n < 200; n++) {
      const d = pisoDo('avenida', 'Avenida B', 20, 20, n, n >> 3);
      expect([marcaDoPiso(d) & 7, marcaDoPiso(d) >> 3]).toEqual([d.piso, d.tatil]);
      expect(pisoDo('rua', 'Rua A', 900, 0, n, n >> 3).tatil).toBe(0);
    }
  });
});
