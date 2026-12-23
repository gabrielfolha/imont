import { readFileSync } from 'node:fs';
import { type Material, Mesh, MeshStandardMaterial } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { MateriaisMalha } from '../src/cenario/malha';
import { MARCOS, type MateriaisColados, TIPOS, acertoDosMarcos } from '../src/marcos';
import type { Ponto, Solido } from '../src/marcos/tipos';
import { nivelAdro } from '../src/marcos/conhecidos/niveis';
import { chaoVisto, emPisoDeMarco, erguerComercios, erguerMarcos, naVagaDeMarco, pendurar, soltarPecas, tipoDoPredio } from '../src/marcos/bloco';
import { type Bloco, type Indice, type Predio, lerBloco } from '../src/real/formato';
import { PASSO_TERRENO, chaoDe } from '../src/real/gerar';
import { Relevo } from '../src/real/relevo';

// montar centenas de prédios passa dos 5 s quando a máquina está cheia
vi.setConfig({ testTimeout: 30000 });

const ler = (n: string) => readFileSync(new URL(`../public/cidade/${n}`, import.meta.url));
const indice = JSON.parse(ler('indice.json').toString()) as Indice;
const cru = ler('relevo.bin');
const relevo = new Relevo(indice.relevo, cru.buffer.slice(cru.byteOffset, cru.byteOffset + cru.byteLength) as ArrayBuffer);
const CENTRO = ['-2_-1', '-1_-1', '0_-1', '-2_0', '-1_0', '0_0', '-2_1', '-1_1', '0_1'].filter((k) => indice.blocos.includes(k));
const blocos: Bloco[] = CENTRO.map((k) => lerBloco(JSON.parse(ler(`b_${k}.json`).toString()), indice.lado));
const terreno = chaoDe(blocos, relevo.altura);
const chao = (x: number, z: number) => acertoDosMarcos(x, z, terreno.altura(x, z));
const borda = (x: number, z: number) => terreno.medir(x, z).borda;
const praca = MARCOS.find((k) => k.id === 'praca')!;

const material: Material = new MeshStandardMaterial();
const malha = new Proxy({}, { get: () => material }) as MateriaisMalha;
const colados: MateriaisColados = { letras: material, vitrine: material, folha: material, janelas: material };
const triangulos = (pecas: { indices: ArrayLike<number> }[]) => pecas.reduce((s, p) => s + p.indices.length / 3, 0);

const predio = (o: Partial<Predio>): Predio => ({ contorno: [[0, 0], [12, 0], [12, -14], [0, -14]], frente: 0, yFrente: 0, uso: 'comercio', andares: 1, semente: 7, porRegra: false, ...o });

/** Distância até o contorno; 0 do lado de dentro. */
function ateContorno(c: readonly Ponto[], x: number, z: number): number {
  let [dentro, perto] = [false, Infinity];
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [a, b] = [c[i]!, c[j]!];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) dentro = !dentro;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
    perto = Math.min(perto, Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t));
  }
  return dentro ? 0 : perto;
}

/** O piso mais alto da física em cada ponto, nas coordenadas do bloco (0, 0); -Infinity onde não há nenhum. */
function alturaDoPiso({ posicoes: p, indices }: { posicoes: Float32Array; indices: Uint32Array }): (x: number, z: number) => number {
  const CASA = 2;
  const casas = new Map<string, number[]>();
  for (let k = 0; k < indices.length; k += 3) {
    const v = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3];
    const [xs, zs] = [v.map((q) => p[q]!), v.map((q) => p[q + 2]!)];
    for (let a = Math.floor(Math.min(...xs) / CASA); a <= Math.floor(Math.max(...xs) / CASA); a++) for (let b = Math.floor(Math.min(...zs) / CASA); b <= Math.floor(Math.max(...zs) / CASA); b++) {
      const chave = `${a},${b}`;
      (casas.get(chave) ?? casas.set(chave, []).get(chave)!).push(k);
    }
  }
  return (x, z) => {
    let alto = -Infinity;
    for (const k of casas.get(`${Math.floor(x / CASA)},${Math.floor(z / CASA)}`) ?? []) {
      const [a, b, c] = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3];
      const [ux, uz, vx, vz] = [p[b]! - p[a]!, p[b + 2]! - p[a + 2]!, p[c]! - p[a]!, p[c + 2]! - p[a + 2]!];
      const area = ux * vz - uz * vx;
      // face em pé não é piso
      if (Math.abs(area) < 1e-4) continue;
      const [s, t] = [((x - p[a]!) * vz - (z - p[a + 2]!) * vx) / area, (ux * (z - p[a + 2]!) - uz * (x - p[a]!)) / area];
      if (s > -1e-4 && t > -1e-4 && s + t < 1.0001) alto = Math.max(alto, p[a + 1]! + (p[b + 1]! - p[a + 1]!) * s + (p[c + 1]! - p[a + 1]!) * t);
    }
    return alto;
  };
}

/** Se a caixa fica no ponto, com 15 cm de folga, e tapa do piso de baixo até perto do de cima. */
function barra(s: Solido, x: number, z: number, baixo: number, alto: number): boolean {
  const [dx, dz] = [x - s.x, z - s.z];
  const [u, v] = [dx * Math.cos(s.rumo) - dz * Math.sin(s.rumo), dx * Math.sin(s.rumo) + dz * Math.cos(s.rumo)];
  return Math.abs(u) <= s.meia[0] + 0.15 && Math.abs(v) <= s.meia[2] + 0.15 && s.y + s.meia[1] > alto - 0.25 && s.y - s.meia[1] < baixo + 0.25;
}

const TERRACO: readonly (readonly Ponto[])[] = [praca.pisos[1]!, MARCOS.find((k) => k.id === 'mausoleu')!.pisos[0]!, MARCOS.find((k) => k.id === 'jardim')!.pisos[1]!];

describe('marcos e comércios por bloco', () => {
  it('não sobra prédio em cima da praça nem entre as pistas em volta dela', () => {
    for (const b of blocos) for (const p of b.predios) {
      if (naVagaDeMarco(p)) continue;
      const [mx, mz] = [p.contorno.reduce((s, c) => s + c[0], 0) / p.contorno.length, p.contorno.reduce((s, c) => s + c[1], 0) / p.contorno.length];
      expect(emPisoDeMarco(mx, mz), `${p.uso} em ${mx.toFixed(0)}, ${mz.toFixed(0)}`).toBe(false);
      expect(p.contorno.filter(([x, z]) => emPisoDeMarco(x, z)).length).toBeLessThan(2);
    }
  });

  it('só tira prédio de perto de um marco', () => {
    for (const b of blocos) for (const p of b.predios) if (naVagaDeMarco(p)) expect(MARCOS.some((k) => Math.hypot(p.contorno[0]![0] - k.centro[0], p.contorno[0]![1] - k.centro[1]) < k.raio + 30)).toBe(true);
    expect(naVagaDeMarco(predio({}))).toBe(false);
  });

  it('todo prédio do centro vira um comércio inteiro, uma casa do cenário ou dá lugar a um marco', () => {
    for (const b of blocos) {
      const { feitos, resto } = erguerComercios(b.predios, b.i * indice.lado, b.j * indice.lado, chao, borda, true);
      expect(feitos.length + resto.length + b.predios.filter(naVagaDeMarco).length).toBe(b.predios.length);
      for (const p of b.predios.filter((q) => !naVagaDeMarco(q))) {
        for (const simples of [false, true]) {
          const { pecas } = erguerComercios([p], 0, 0, chao, borda, simples);
          expect(triangulos(pecas), `${p.uso} de ${p.andares} andares`).toBeLessThanOrEqual(simples ? 1500 : 6000);
          for (const q of pecas) for (const a of q.atributos) expect((a.vetor as Float32Array).every(Number.isFinite)).toBe(true);
        }
      }
    }
  });

  it('as peças saem relativas ao canto do bloco e voltam iguais do outro lado', () => {
    const { lado } = indice;
    const b = blocos.find((q) => q.i === -1 && q.j === 0)!;
    const { pecas, feitos } = erguerComercios(b.predios, b.i * lado, b.j * lado, chao, borda, false);
    const soltos = soltarPecas(pecas);
    expect(new Set(soltos).size).toBe(soltos.length);
    const grupo = pendurar(pecas, malha, colados);
    let tri = 0;
    grupo.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      tri += o.geometry.index!.count / 3;
      const p = o.geometry.attributes['position']!;
      for (let k = 0; k < p.count; k++) if (Math.abs(p.getX(k) - lado / 2) > 160 || Math.abs(p.getZ(k) - lado / 2) > 160) throw new Error('peça longe do bloco dela');
    });
    expect(tri).toBe(triangulos(pecas));
    // já a porta e as vagas ficam nas coordenadas da cidade, junto da parede do prédio delas (que pode ter a quadra inteira)
    for (const f of feitos) expect(ateContorno(f.predio.contorno, f.porta.x, f.porta.z), `${f.nome} em ${f.porta.x.toFixed(0)}, ${f.porta.z.toFixed(0)}`).toBeLessThan(4);
  });

  it('juntar por quadra não perde triângulo e deixa poucas peças por bloco', () => {
    for (const b of blocos) {
      const { pecas } = erguerComercios(b.predios, b.i * indice.lado, b.j * indice.lado, chao, borda, false);
      expect(pecas.length).toBeLessThan(110);
      for (const p of pecas) {
        const vertices = p.atributos[0]!.vetor.length / p.atributos[0]!.tamanho;
        for (const q of p.atributos) expect(q.vetor.length / q.tamanho).toBe(vertices);
        expect(Array.from(p.indices).reduce((m, i) => Math.max(m, i), 0)).toBe(vertices - 1);
      }
      // a soma dos prédios um a um é a do bloco inteiro
      expect(triangulos(pecas)).toBe(b.predios.reduce((s, p) => s + triangulos(erguerComercios([p], 0, 0, chao, borda, false).pecas), 0));
    }
  });

  it('cada marco sai num bloco só, com paredes e chão para a física', () => {
    const { lado } = indice;
    const [i, j] = [Math.floor(praca.centro[0] / lado), Math.floor(praca.centro[1] / lado)];
    const perto = erguerMarcos(i, j, lado, chao, false);
    const longe = erguerMarcos(i, j, lado, chao, true);
    expect(triangulos(longe.pecas)).toBeLessThan(triangulos(perto.pecas) / 2);
    expect(perto.paredes.length).toBeGreaterThan(0);
    expect(perto.solidos.length).toBeGreaterThan(20);
    expect(erguerMarcos(i + 1, j + 9, lado, chao, false).pecas.length).toBe(0);
    const { posicoes, indices } = perto.chao;
    expect(indices.length).toBeGreaterThan(3000);
    // o piso acompanha o terreno, menos no terraço da matriz (adro, jardim do mausoléu e barranco): esse é alto de
    // propósito, 2,3 m acima do largo como na foto, e aí o que vale é ficar todo no nível do adro
    const adro = nivelAdro(chao);
    for (let k = 0; k < posicoes.length; k += 3) {
      const [x, y, z] = [posicoes[k]! + i * lado, posicoes[k + 1]!, posicoes[k + 2]! + j * lado];
      if (borda(x, z) <= 0.5) continue;
      const onde = `${x.toFixed(1)}, ${z.toFixed(1)}`;
      if (TERRACO.some((p) => ateContorno(p, x, z) < 1)) expect(y - Math.max(adro, chao(x, z)), onde).toBeLessThan(0.5);
      else expect(y - chao(x, z), onde).toBeLessThan(1.3);
      expect(chao(x, z) - y, onde).toBeLessThan(1.3);
    }
  });

  it('no jardim da matriz o morro fica por baixo do piso desenhado: ninguém anda em chão que não se vê', () => {
    const { lado } = indice;
    // com a quadra do leste junto: o último patamar sobe até a calçada de lá
    const leste = ['1_-1', '1_0', '1_1'].filter((k) => indice.blocos.includes(k)).map((k) => lerBloco(JSON.parse(ler(`b_${k}.json`).toString()), lado));
    const daqui = chaoDe([...blocos, ...leste], relevo.altura);
    const piso = alturaDoPiso(erguerMarcos(0, 0, lado, daqui.altura, false).chao);
    const nos = new Map<string, number>();
    const no = (a: number, b: number): number => nos.get(`${a},${b}`) ?? nos.set(`${a},${b}`, daqui.altura(a * PASSO_TERRENO, b * PASSO_TERRENO)).get(`${a},${b}`)!;
    // a mesma malha de triângulos que vai para a física
    const terra = (x: number, z: number): number => {
      const [a, b] = [Math.floor(x / PASSO_TERRENO), Math.floor(z / PASSO_TERRENO)];
      const [u, v] = [x / PASSO_TERRENO - a, z / PASSO_TERRENO - b];
      return u + v <= 1 ? no(a, b) + (no(a + 1, b) - no(a, b)) * u + (no(a, b + 1) - no(a, b)) * v : no(a + 1, b + 1) + (no(a, b + 1) - no(a + 1, b + 1)) * (1 - u) + (no(a + 1, b) - no(a + 1, b + 1)) * (1 - v);
    };
    const fora: string[] = [];
    let pontos = 0;
    for (let x = 157.25; x < 243; x += 0.5) for (let z = 117.25; z < 165; z += 0.5) {
      if (!MARCOS.find((k) => k.id === 'jardim')!.pisos.some((p) => ateContorno(p, x, z) === 0)) continue;
      pontos++;
      // na emenda de dois patamares o ponto pode cair no fio entre eles: vale o que houver a 2 cm
      const y = Math.max(piso(x, z), piso(x - 0.02, z), piso(x + 0.02, z), piso(x, z - 0.02), piso(x, z + 0.02));
      if (terra(x, z) > y + 0.03) fora.push(`${x}, ${z}: ${(terra(x, z) - y).toFixed(2)} m`);
    }
    expect(pontos).toBeGreaterThan(10000);
    expect(fora.length, fora.slice(0, 6).join(' | ')).toBe(0);
  });

  it('do largo ao adro não há degrau solto nem buraco: onde o piso salta há parede, e pela escada e pela rampa se sobe', () => {
    const { lado } = indice;
    const { chao: fisico, solidos } = erguerMarcos(0, 0, lado, chao, false);
    const [largo, plato] = praca.pisos as [readonly Ponto[], readonly Ponto[]];
    const piso = alturaDoPiso(fisico);
    const RODA = 0.1;
    // a roda tem um palmo de largura: fresta mais fina que ela não conta
    const naRoda = (x: number, z: number) => Math.max(piso(x, z), piso(x - RODA, z), piso(x + RODA, z), piso(x, z - RODA), piso(x, z + RODA));
    const PASSO = 0.25;
    const [x0, z0, nx, nz] = [90, 28, 500, 520];
    const alturas = new Float64Array(nx * nz).fill(NaN);
    const buracos: string[] = [];
    for (let a = 0; a < nx; a++) for (let b = 0; b < nz; b++) {
      const [x, z] = [x0 + a * PASSO, z0 + b * PASSO];
      const noLargo = ateContorno(largo, x, z) === 0;
      if (!noLargo && ateContorno(plato, x, z) > 0) continue;
      const y = naRoda(x, z);
      if (noLargo && y === -Infinity) buracos.push(`${x}, ${z}`);
      alturas[a * nz + b] = Math.max(y, chao(x, z));
    }
    expect(buracos.length, buracos.slice(0, 5).join(' | ')).toBeLessThan(40);
    // subida de até 25 cm em 25 cm de chão a roda vence; mais que isso precisa de um volume sólido na frente
    const soltos: string[] = [];
    for (let a = 0; a < nx - 1; a++) for (let b = 0; b < nz - 1; b++) for (const [da, db] of [[1, 0], [0, 1]] as const) {
      const [h, g] = [alturas[a * nz + b]!, alturas[(a + da) * nz + b + db]!];
      if (!(Math.abs(h - g) > 0.25)) continue;
      const [x, z] = [x0 + a * PASSO, z0 + b * PASSO];
      if (![0, 0.5, 1].some((t) => solidos.some((s) => barra(s, x + da * PASSO * t, z + db * PASSO * t, Math.min(h, g), Math.max(h, g))))) soltos.push(`${x}, ${z}: ${Math.abs(h - g).toFixed(2)} m`);
    }
    expect(soltos.length, soltos.slice(0, 8).join(' | ')).toBe(0);
    // do meio dos anéis para fora: três linhas pela escada e uma pela rampa, sem tranco e sem sólido no caminho
    const adro = nivelAdro(chao);
    for (const t of [-0.25, -0.06, 0.16, 0.5]) {
      const em = (r: number): Ponto => [145.6 + Math.cos(t) * r, 104.5 + Math.sin(t) * r];
      let antes = naRoda(...em(21));
      for (let r = 21.1; r < 31; r += 0.1) {
        const [x, z] = em(r);
        const y = naRoda(x, z);
        expect(Math.abs(y - antes), `ângulo ${t}, raio ${r.toFixed(1)}`).toBeLessThan(0.2);
        expect(solidos.some((s) => barra(s, x, z, y + 0.3, y + 0.3)), `sólido no ângulo ${t}, raio ${r.toFixed(1)}`).toBe(false);
        antes = y;
      }
      expect(Math.abs(antes - adro)).toBeLessThan(0.1);
    }
  });

  it('o uso do mapa escolhe o tipo, sempre o mesmo para a mesma semente', () => {
    expect(tipoDoPredio(predio({ uso: 'casa' }))).toBeNull();
    expect(tipoDoPredio(predio({ uso: 'farmacia' }))).toBe('farmacia');
    expect(tipoDoPredio(predio({ uso: 'farmacia', andares: 6 }))).toBe('galeria');
    expect(tipoDoPredio(predio({ uso: 'posto', contorno: [[0, 0], [24, 0], [24, -18], [0, -18]] }))).toBe('posto');
    const vistos = new Set(Array.from({ length: 300 }, (_, semente) => tipoDoPredio(predio({ semente }))));
    expect(vistos.size).toBeGreaterThan(14);
    for (const t of vistos) expect(TIPOS).toContain(t);
    for (let semente = 0; semente < 20; semente++) expect(tipoDoPredio(predio({ semente }))).toBe(tipoDoPredio(predio({ semente })));
  });

  it('o terreno murado vira estacionamento, ganha propaganda ou fica com a cidade', () => {
    const lote = (semente: number, largura = 18): Predio => predio({ uso: 'terreno' as Predio['uso'], porRegra: true, semente, contorno: [[0, 0], [largura, 0], [largura, -10], [0, -10]] });
    const conta = (largura: number) => Array.from({ length: 400 }, (_, s) => tipoDoPredio(lote(s * 7919 + 3, largura))).reduce<Record<string, number>>((c, t) => ({ ...c, [String(t)]: (c[String(t)] ?? 0) + 1 }), {});
    expect(Object.keys(conta(18)).sort()).toEqual(['estacionamento', 'null', 'outdoor']);
    expect(conta(18)['null']).toBeGreaterThan(150);
    // estreito não dá manobra
    expect(conta(8)['estacionamento']).toBeUndefined();
  });

  it('o piso dos pátios passa por cima da malha do terreno que se vê', () => {
    const baixada = (x: number, z: number) => ((x - 7) ** 2 + (z + 5) ** 2) * 0.02;
    const visto = chaoVisto(baixada);
    for (let x = -4; x < 20; x += 0.7) for (let z = -16; z < 4; z += 0.7) {
      expect(visto(x, z)).toBeGreaterThanOrEqual(baixada(x, z));
      expect(visto(x, z)).toBeLessThan(baixada(x, z) + 0.05);
    }
    expect(visto(7, -5)).toBeGreaterThan(baixada(7, -5) + 0.01);
  });
});
