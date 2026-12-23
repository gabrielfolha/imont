import { type BufferGeometry, type Material, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { olharDe } from '../src/cenario/construcao/empena';
import { Malha, type MateriaisMalha } from '../src/cenario/malha';
import { Colados, type Erguido, type Lugar, type MateriaisColados, type TipoComercio, erguerComercio } from '../src/marcos';
import { RAMOS } from '../src/marcos/nomes';
import { CENTRO, noCentro } from '../src/real/centro';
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
  });

  it.each(['roupa', 'bar', 'galeria', 'apartamentos', 'escritorios'] as const)('%s de esquina, no plano e na ladeira: a física de longe é a de perto e o desenho cabe', (tipo) => {
    for (const rampa of [0, 0.12, -0.12]) for (let s = 0; s < 8; s++) {
      const l = deEsquina(tipo, s, rampa);
      const [perto, longe] = [erguer(l, false), erguer(l, true)];
      expect(perto.finito && longe.finito).toBe(true);
      expect(longe.feito.corpo).toEqual(perto.feito.corpo);
      expect(longe.feito.solidos).toEqual(perto.feito.solidos);
      expect(perto.tri, `semente ${s}`).toBeLessThanOrEqual(14000);
      expect(longe.tri, `semente ${s}`).toBeLessThanOrEqual(1500);
      expect(longe.tri).toBeLessThan(perto.tri);
    }
  });

  it('o térreo que se conhece vira loja, mesmo com um lote de cada feitio', () => {
    for (const tipo of ['apartamentos', 'escritorios', 'galeria'] as const) for (let s = 0; s < 6; s++) expect(erguer(deEsquina(tipo, s, 0, ['farmacia', 'bar']), false).finito).toBe(true);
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
