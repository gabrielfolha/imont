import { type BufferGeometry, type Material, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { Malha, type MateriaisMalha } from '../src/cenario/malha';
import { Colados, type Erguido, type Lugar, MARCOS, type MateriaisColados, TIPOS, type TipoComercio, chaoComMarcos, erguerComercio, tipoDoMapa } from '../src/marcos';
import { emPisoDeMarco } from '../src/marcos/bloco';
import { recorteIcone, recorteTexto } from '../src/marcos/letras';
import { AVISOS, ICONES, NOMES } from '../src/marcos/nomes';

// montar centenas de prédios passa dos 5 s quando a máquina está cheia
vi.setConfig({ testTimeout: 30000 });

const material = new MeshStandardMaterial();
const materiais = new Proxy({}, { get: (): Material => material }) as unknown as MateriaisMalha;
const colados: MateriaisColados = { letras: material, vitrine: material, folha: material, janelas: material };

interface Tamanho { largura: number; fundo: number; andares: number; recuo: number }
const COMUM: Tamanho = { largura: 11, fundo: 14, andares: 1, recuo: 2 };
const TAMANHOS: Partial<Record<TipoComercio, Tamanho>> = {
  posto: { largura: 28, fundo: 22, andares: 1, recuo: 3 },
  mercado: { largura: 32, fundo: 30, andares: 1, recuo: 11 },
  concessionaria: { largura: 26, fundo: 24, andares: 1, recuo: 8 },
  escola: { largura: 42, fundo: 22, andares: 2, recuo: 6 },
  ginasio: { largura: 34, fundo: 44, andares: 1, recuo: 6 },
  igreja: { largura: 13, fundo: 26, andares: 1, recuo: 4 },
  hospital: { largura: 46, fundo: 26, andares: 4, recuo: 9 },
  hotel: { largura: 18, fundo: 18, andares: 6, recuo: 0 },
  escritorios: { largura: 18, fundo: 20, andares: 8, recuo: 0 },
  apartamentos: { largura: 17, fundo: 22, andares: 10, recuo: 0 },
  galeria: { largura: 20, fundo: 18, andares: 4, recuo: 0 },
  estacionamento: { largura: 18, fundo: 10, andares: 1, recuo: 0 },
  outdoor: { largura: 14, fundo: 10, andares: 1, recuo: 0 },
};

function lugar(tipo: TipoComercio, semente: number, rampa = 0, muda: Partial<Tamanho> = {}): Lugar {
  const t = { ...COMUM, ...TAMANHOS[tipo], ...muda };
  return {
    tipo, semente, andares: t.andares, recuo: t.recuo, chao: (a) => a * rampa,
    frente: [[0, 0], [t.largura, 0]], contorno: [[0, 0], [t.largura, 0], [t.largura, -t.fundo], [0, -t.fundo]],
  };
}

function erguer(l: Lugar, simples = false): { gs: BufferGeometry[]; feito: Erguido; tri: number; malhas: number } {
  const [m, x] = [new Malha(), new Colados()];
  m.simples = simples;
  const feito = erguerComercio(m, x, l);
  const gs: BufferGeometry[] = [];
  for (const g of [m.montar(materiais), x.montar(colados)]) g.traverse((o) => { if (o instanceof Mesh) gs.push(o.geometry as BufferGeometry); });
  return { gs, feito, tri: gs.reduce((t, g) => t + g.index!.count / 3, 0), malhas: gs.length };
}

const numeros = (gs: BufferGeometry[]) => gs.flatMap((g) => Object.values(g.attributes).flatMap((a) => [...a.array]));

describe('comércios', () => {
  it.each(TIPOS)('%s sai igual para a mesma semente e diferente para outra', (tipo) => {
    const [a, b, c] = [numeros(erguer(lugar(tipo, 5)).gs), numeros(erguer(lugar(tipo, 5)).gs), numeros(erguer(lugar(tipo, 6)).gs)];
    const igual = (p: number[], q: number[]) => p.length === q.length && p.every((v, i) => v === q[i]);
    expect(igual(a, b)).toBe(true);
    expect(igual(a, c)).toBe(false);
  });

  it.each(TIPOS)('%s não tem número quebrado e cabe em 6 mil triângulos, no plano e na ladeira de 20%', (tipo) => {
    for (const rampa of [0, 0.2, -0.2]) for (let s = 0; s < 8; s++) {
      const { gs, tri } = erguer(lugar(tipo, s, rampa));
      expect(numeros(gs).every(Number.isFinite)).toBe(true);
      expect(tri).toBeLessThanOrEqual(6000);
    }
  });

  it.each(TIPOS)('%s de longe pesa menos da metade e no máximo 1500 triângulos', (tipo) => {
    for (let s = 0; s < 6; s++) {
      const [perto, longe] = [erguer(lugar(tipo, s)).tri, erguer(lugar(tipo, s), true).tri];
      expect(longe).toBeLessThanOrEqual(1500);
      expect(longe).toBeLessThan(perto);
    }
  });

  it.each(TIPOS)('%s aceita lote estreito, contorno torto e sentido trocado', (tipo) => {
    for (const muda of [{ largura: 5.2, fundo: 7 }, { largura: 8, fundo: 9, andares: 3 }]) expect(numeros(erguer(lugar(tipo, 3, 0.05, muda)).gs).every(Number.isFinite)).toBe(true);
    const l = lugar(tipo, 4);
    const [a, b, c, d] = l.contorno as [[number, number], [number, number], [number, number], [number, number]];
    const torto = [a, b, [c[0] + 1.5, c[1] + 2], [(c[0] + d[0]) / 2, c[1] - 1], d] as const;
    for (const contorno of [torto, [...torto].reverse()]) expect(numeros(erguer({ ...l, contorno }).gs).every(Number.isFinite)).toBe(true);
  });

  /** Um carro de 4,2 x 1,8 m parado ali não encosta em nada sólido. */
  const livre = (feito: Erguido, p: { x: number; y: number; z: number; rumo: number }): boolean => feito.solidos.every((q) => [-0.9, 0, 0.9].every((u) => [-2.1, -1, 0, 1, 2.1].every((v) => {
    const [x, z] = [p.x + u * Math.cos(p.rumo) + v * Math.sin(p.rumo) - q.x, p.z - u * Math.sin(p.rumo) + v * Math.cos(p.rumo) - q.z];
    const [a, b] = [x * Math.cos(q.rumo) - z * Math.sin(q.rumo), x * Math.sin(q.rumo) + z * Math.cos(q.rumo)];
    return Math.abs(a) >= q.meia[0] || Math.abs(b) >= q.meia[2] || q.y - q.meia[1] > p.y + 1.8;
  })));

  it('o posto dá onde parar para abastecer e para calibrar, fora de qualquer coisa sólida', () => {
    for (let s = 0; s < 12; s++) for (const largura of [22, 28, 40]) {
      const { feito } = erguer(lugar('posto', s, 0, { largura }));
      expect(feito.fechado).toBe(false);
      expect(feito.paradas.filter((p) => p.tipo === 'abastecer').length).toBeGreaterThanOrEqual(2);
      expect(feito.paradas.filter((p) => p.tipo === 'calibrar').length).toBe(1);
      for (const p of feito.paradas) expect(livre(feito, p), `semente ${s}, ${p.tipo}`).toBe(true);
    }
  });

  it('no estacionamento o carro passa pelo portão e cabe em cada vaga', () => {
    for (let s = 0; s < 16; s++) for (const [largura, fundo] of [[10, 10], [16, 10], [22, 10], [22, 20]] as const) {
      const { feito } = erguer(lugar('estacionamento', s, 0, { largura, fundo }));
      expect(feito.fechado).toBe(false);
      expect(feito.vagas.length).toBeGreaterThanOrEqual(Math.floor((largura - 0.5) / 2.4));
      for (const d of [1, 0, -1, -2, -3, -4]) expect(livre(feito, { ...feito.porta, z: feito.porta.z + d, rumo: Math.PI }), `portão, semente ${s}, ${d}`).toBe(true);
      for (const v of feito.vagas) expect(livre(feito, v), `vaga, semente ${s}, ${largura} m`).toBe(true);
    }
  });

  it('com recuo cabem vagas na frente, de tamanho de carro e uma delas reservada', () => {
    const { feito } = erguer(lugar('mercado', 2));
    expect(feito.vagas.length).toBeGreaterThan(5);
    expect(feito.vagas.some((v) => v.reservada)).toBe(true);
    for (const v of feito.vagas) {
      expect(v.largura).toBeGreaterThan(2.2);
      expect(v.comprimento).toBeGreaterThan(4.4);
    }
  });

  it('a etiqueta do mapa diz qual comércio erguer', () => {
    expect(tipoDoMapa({ amenity: 'fuel', shop: 'convenience' })).toBe('posto');
    expect(tipoDoMapa({ amenity: 'pharmacy' })).toBe('farmacia');
    expect(tipoDoMapa({ amenity: 'pharmacy' }, 5)).toBe('galeria');
    expect(tipoDoMapa({ building: 'yes' })).toBeNull();
  });

  it('todo nome, aviso e desenho tem lugar na folha de letreiros', () => {
    for (const t of TIPOS) {
      expect(NOMES[t].length).toBeGreaterThan(3);
      for (const n of NOMES[t]) expect(recorteTexto(n).u1).toBeGreaterThan(0);
    }
    for (const a of AVISOS) expect(recorteTexto(a).u1).toBeGreaterThan(0);
    for (const i of ICONES) expect(recorteIcone(i).u1).toBeGreaterThan(0);
  });
});

describe('pontos conhecidos', () => {
  const morro = (x: number, z: number) => 20 + x * 0.03 - z * 0.05 + Math.sin(x / 40) * 1.5;
  it.each(MARCOS.map((k) => [k.id, k] as const))('%s cabe em 25 mil triângulos, sem número quebrado, perto do centro dele', (_, k) => {
    for (const simples of [false, true]) {
      const [m, x] = [new Malha(), new Colados()];
      m.simples = simples;
      const solidos: Erguido['solidos'] = [];
      k.erguer({ m, x, chao: chaoComMarcos(morro), solidos, terra: (a, b) => !emPisoDeMarco(a, b) });
      let tri = 0;
      for (const g of [m.montar(materiais), x.montar(colados)]) g.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        const geo = o.geometry as BufferGeometry;
        tri += geo.index!.count / 3;
        const p = geo.attributes['position']!;
        for (let i = 0; i < p.count; i++) {
          const longe = Math.hypot(p.getX(i) - k.centro[0], p.getZ(i) - k.centro[1]);
          if (!(longe <= k.raio)) throw new Error(`${k.id}: ponto a ${longe} m do centro`);
        }
        for (const a of Object.values(geo.attributes)) if (![...a.array].every(Number.isFinite)) throw new Error(`${k.id}: número quebrado`);
      });
      expect(tri, k.id).toBeLessThanOrEqual(simples ? 9000 : 25000);
    }
  });
});
