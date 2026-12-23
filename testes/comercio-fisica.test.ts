import { type BufferGeometry, Material, Mesh } from 'three';
import { describe, expect, it, vi } from 'vitest';
import { CLASSES, type Classe } from '../src/cenario/camadas';
import { Malha, type MateriaisMalha } from '../src/cenario/malha';
import { Colados, type Erguido, type Lugar, type MateriaisColados, type Solido, TIPOS, erguerComercio } from '../src/marcos';
import { erguerComercios } from '../src/marcos/bloco';
import type { Corpo } from '../src/marcos/tipos';
import { chaoDe } from '../src/real/gerar';
import { lugar } from './apoio-comercio';
import { lerCidade } from './apoio-real';

/*
 * No comércio também o que o carro encontra é o que se vê. Cada tipo é erguido e cortado do para-choque ao capô: a parede da
 * física tem de estar onde há desenho, com porta e vitrine recuadas, e nada desenhado ali pode ficar sem corpo.
 */

vi.setConfig({ testTimeout: 120000 });

/** Do para-choque ao capô, em metros acima do chão. */
const [BAIXO, ALTO] = [0.3, 1.2];
/** Alturas em que se corta o desenho para procurar o que não tem corpo. */
const CORTES = [0.35, 0.5, 0.65] as const;
/** Da batida até o desenho: 5 cm, e meio para o arredondamento da malha. */
const FOLGA = 0.055;
/** Do desenho até o corpo mais perto: puxador e montante podem sair um pouco. */
const SEM_CORPO = 0.08;
/** Do meio-fio para dentro, até onde o carro chega. */
const ALCANCE = 8;
/** Entre dois corpos mais juntos que isto nenhum para-choque entra. */
const FRESTA = 0.25;
/** Quantos de cada tipo se conferem na cidade. */
const DE_CADA = 12;

/** Pano e letra não seguram carro, e o chão se pisa. */
const DE_FORA: ReadonlySet<string> = new Set<Classe | keyof MateriaisColados | 'folhagem'>(['folha', 'folhaBaixa', 'mato', 'caidas', 'folhaLonge', 'tinta', 'escrito', 'chao', 'letras', 'folhagem']);
const etiqueta = (nome: string) => Object.assign(new Material(), { name: nome });
const materiais = Object.fromEntries(CLASSES.map((c) => [c, etiqueta(c)])) as MateriaisMalha;
const colados: MateriaisColados = { letras: etiqueta('letras'), vitrine: etiqueta('vitrine'), folha: etiqueta('folha'), janelas: etiqueta('janelas') };

type XZ = readonly [number, number];
type P = readonly [number, number, number];
type Tri = readonly [P, P, P];
type Alto = (x: number, z: number) => number;
/** Uma malha pronta, como sai da `Malha` ou das peças do bloco. */
interface Crua { classe: string; posicoes: ArrayLike<number>; indices: ArrayLike<number> }
interface Peca { t: Tri; de: string }
interface Volume { c: readonly XZ[]; base: number; topo: number }
interface Medida { pontos: number; ruins: { v: number; onde: string }[] }
const nada = (): Medida => ({ pontos: 0, ruins: [] });
const piores = (m: Medida): string[] => [...m.ruins].sort((a, b) => b.v - a.v).slice(0, 10).map((r) => `${(r.v * 100).toFixed(0)} cm em ${r.onde} (${m.ruins.length} de ${m.pontos})`);
const anotar = (m: Medida, v: number, limite: number, onde: () => string): void => {
  m.pontos++;
  if (v > limite) m.ruins.push({ v, onde: onde() });
};

const dentro = (c: readonly XZ[], x: number, z: number): boolean => {
  let sim = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [[ax, az], [bx, bz]] = [c[i]!, c[j]!];
    if (az > z !== bz > z && x < ((bx - ax) * (z - az)) / (bz - az) + ax) sim = !sim;
  }
  return sim;
};
const ateTrecho = (x: number, z: number, [ax, az]: XZ, [bx, bz]: XZ): number => {
  const [dx, dz] = [bx - ax, bz - az];
  const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - ax - dx * t, z - az - dz * t);
};
const ateVolta = (c: readonly XZ[], x: number, z: number): number => (dentro(c, x, z) ? 0 : Math.min(...c.map((a, i) => ateTrecho(x, z, a, c[(i + 1) % c.length]!))));

/** Vista de cima, a distância de um ponto ao pedaço do triângulo entre duas alturas; infinita se ele não passa ali. */
function ateTriangulo(t: Tri, x: number, z: number, de: number, ate: number): number {
  let volta: readonly P[] = t;
  for (const [y, s] of [[de, 1], [ate, -1]] as const) {
    const corte: P[] = [];
    volta.forEach((a, i) => {
      const b = volta[(i + 1) % volta.length]!;
      const [da, db] = [(a[1] - y) * s, (b[1] - y) * s];
      if (da >= 0) corte.push(a);
      if (da >= 0 === db >= 0) return;
      const f = da / (da - db);
      corte.push([a[0] + (b[0] - a[0]) * f, y, a[2] + (b[2] - a[2]) * f]);
    });
    if (!corte.length) return Infinity;
    volta = corte;
  }
  return ateVolta(volta.map(([a, , c]): XZ => [a, c]), x, z);
}

/** O que está desenhado na altura do carro, guardado por metro quadrado. */
class Desenho {
  private readonly casas = new Map<string, Peca[]>();
  readonly pecas: Peca[] = [];

  /** `teto`: daí para cima nenhum canto do lote tem chão perto, e nem se pergunta a altura dele. */
  constructor(cruas: readonly Crua[], alt: Alto, teto: number) {
    for (const { classe, posicoes: p, indices } of cruas) {
      if (DE_FORA.has(classe)) continue;
      const no = (k: number): P => [p[k * 3]!, p[k * 3 + 1]!, p[k * 3 + 2]!];
      for (let i = 0; i < indices.length; i += 3) {
        const t: Tri = [no(indices[i]!), no(indices[i + 1]!), no(indices[i + 2]!)];
        const [baixo, alto] = [Math.min(t[0][1], t[1][1], t[2][1]), Math.max(t[0][1], t[1][1], t[2][1])];
        if (baixo > teto) continue;
        const chao = t.map(([x, , z]) => alt(x, z));
        if (baixo > Math.max(...chao) + ALTO || alto < Math.min(...chao) + BAIXO) continue;
        this.guardar({ t, de: classe });
      }
    }
  }

  private guardar(q: Peca): void {
    this.pecas.push(q);
    const [xs, zs] = [q.t.map((v) => v[0]), q.t.map((v) => v[2])];
    for (let a = Math.floor(Math.min(...xs) - 0.6); a <= Math.floor(Math.max(...xs) + 0.6); a++) for (let b = Math.floor(Math.min(...zs) - 0.6); b <= Math.floor(Math.max(...zs) + 0.6); b++) {
      const chave = `${a},${b}`;
      const casa = this.casas.get(chave);
      if (casa) casa.push(q);
      else this.casas.set(chave, [q]);
    }
  }

  /** Quanto falta de um ponto até o desenho mais perto entre duas alturas. Mais que 60 cm não se mede. */
  falta(x: number, z: number, de: number, ate: number): number {
    let melhor = 0.6;
    for (const { t } of this.casas.get(`${Math.floor(x)},${Math.floor(z)}`) ?? []) {
      melhor = Math.min(melhor, ateTriangulo(t, x, z, de, ate));
      if (melhor <= FOLGA) break;
    }
    return melhor;
  }
}

/** A mesma caixa que `tecerSolido` põe na física, vista de cima. */
const daCaixa = ({ x, y, z, rumo, meia: [mx, my, mz] }: Solido): Volume => {
  const [sen, cos] = [Math.sin(rumo), Math.cos(rumo)];
  const no = (a: number, b: number): XZ => [x + a * mx * cos + b * mz * sen, z - a * mx * sen + b * mz * cos];
  return { c: [no(-1, 1), no(1, 1), no(1, -1), no(-1, -1)], base: y - my, topo: y + my };
};
const volumesDe = ({ corpo, solidos }: Pick<Erguido, 'corpo' | 'solidos'>): Volume[] => [...corpo.map((q: Corpo) => ({ c: q.contorno, base: q.base, topo: q.topo })), ...solidos.map(daCaixa)];

/** Tira de `faixas` o que fica entre `a` e `b`; sobra de menos de 3 cm não conta. */
const tirar = (faixas: readonly XZ[], a: number, b: number): XZ[] => faixas.flatMap(([p, q]): XZ[] => [[p, Math.min(q, a)], [Math.max(p, b), q]]).filter(([p, q]) => q - p > 0.03);

function conferir(d: Desenho, volumes: readonly Volume[], alt: Alto, perto: (x: number, z: number) => boolean, batida: Medida, solto: Medida): void {
  const onde = (x: number, z: number) => `${x.toFixed(2)}/${z.toFixed(2)}`;
  for (const s of volumes) {
    const giro = Math.sign(s.c.reduce((q, a, i) => q + a[0] * s.c[(i + 1) % s.c.length]![1] - s.c[(i + 1) % s.c.length]![0] * a[1], 0)) || 1;
    s.c.forEach((a, i) => {
      const b = s.c[(i + 1) % s.c.length]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      if (l < 0.04) return;
      const [nx, nz] = [(giro * (b[1] - a[1])) / l, (-giro * (b[0] - a[0])) / l];
      const n = Math.max(1, Math.round(l / 0.25));
      for (let k = 0; k < n; k++) {
        const f = (k + 0.5) / n;
        const [x, z] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
        if (!perto(x, z)) continue;
        const y = alt(x + nx * 0.3, z + nz * 0.3);
        // o pedaço desta parede em que o carro bate, sem o que outro volume encostado ou quase tapa
        let faixas = tirar([[Math.max(s.base, y + BAIXO), Math.min(s.topo, y + ALTO)]], Infinity, Infinity);
        for (const q of volumes) if (faixas.length && q !== s && q.base < y + ALTO && q.topo > y + BAIXO && [0.02, FRESTA].some((v) => dentro(q.c, x + nx * v, z + nz * v))) faixas = tirar(faixas, q.base, q.topo);
        if (faixas.length) anotar(batida, Math.min(...faixas.map(([p, q]) => d.falta(x, z, p, q))), FOLGA, () => `${onde(x, z)} (lado ${i} de ${s.c.length}, ${l.toFixed(2)} m, de ${(s.base - y).toFixed(2)} a ${(s.topo - y).toFixed(2)})`);
      }
    });
  }

  const vistos = new Set<string>();
  for (const { t, de } of d.pecas) for (const h of CORTES) {
    const y = alt((t[0][0] + t[1][0] + t[2][0]) / 3, (t[0][2] + t[1][2] + t[2][2]) / 3) + h;
    const p: XZ[] = [];
    t.forEach((a, i) => {
      const b = t[(i + 1) % 3]!;
      if (a[1] > y === b[1] > y) return;
      const f = (y - a[1]) / (b[1] - a[1]);
      p.push([a[0] + (b[0] - a[0]) * f, a[2] + (b[2] - a[2]) * f]);
    });
    if (p.length !== 2) continue;
    const [a, b] = p as [XZ, XZ];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.15));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      const [x, z] = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
      const chao = alt(x, z);
      const chave = `${h},${Math.round(x * 20)},${Math.round(z * 20)}`;
      // a face comprida na ladeira foge da altura do corte nas pontas
      if (y < chao + BAIXO || y > chao + h + 0.15 || vistos.has(chave) || !perto(x, z)) continue;
      vistos.add(chave);
      let longe = 9;
      for (const q of volumes) {
        // só segura o carro o que passa da altura da roda, e em cima dele não se chega sem passar por ele
        if (y < q.base - 0.1 || y > q.topo + 1.2 || q.topo < chao + BAIXO) continue;
        longe = Math.min(longe, ateVolta(q.c, x, z));
        if (longe <= SEM_CORPO) break;
      }
      anotar(solto, longe, SEM_CORPO, () => `${onde(x, z)} (${de}, a ${h} m do chão)`);
    }
  }
}

function erguer(l: Lugar, simples: boolean): { feito: Erguido; cruas: Crua[] } {
  const [m, x] = [new Malha(), new Colados()];
  m.simples = simples;
  const feito = erguerComercio(m, x, l);
  const cruas: Crua[] = [];
  if (!simples) for (const g of [m.montar(materiais), x.montar(colados)]) g.traverse((o) => {
    if (!(o instanceof Mesh)) return;
    const { attributes, index } = o.geometry as BufferGeometry;
    cruas.push({ classe: (o.material as Material).name, posicoes: attributes['position']!.array, indices: index!.array });
  });
  return { feito, cruas };
}

/** Oito sementes no plano e na ladeira: as pares com o recuo de costume e as ímpares na beira da calçada. */
const CASOS = [0, 0.07, -0.07].flatMap((rampa) => Array.from({ length: 8 }, (_, s) => [s, rampa, s % 2 ? { recuo: 0, calcada: 2 } : { calcada: 2 }] as const));

describe('no comércio, o que se vê é onde se bate', () => {
  it.each(TIPOS)('%s: a física, que sai da versão de longe, é a do desenho de perto', (tipo) => {
    for (const [s, rampa, muda] of CASOS) {
      const [perto, longe] = [erguer(lugar(tipo, s, rampa, muda), false).feito, erguer(lugar(tipo, s, rampa, muda), true).feito];
      expect(longe.corpo, `semente ${s}, rampa ${rampa}`).toEqual(perto.corpo);
      expect(longe.solidos, `semente ${s}, rampa ${rampa}`).toEqual(perto.solidos);
      if (perto.fechado) expect(perto.corpo.length).toBeGreaterThan(0);
      for (const v of volumesDe(perto)) expect([v.base, v.topo, ...v.c.flat()].every(Number.isFinite) && v.topo > v.base).toBe(true);
    }
  });

  it.each(TIPOS)('%s: a batida é no que está desenhado, e nada na altura do carro fica sem corpo', (tipo) => {
    const [batida, solto] = [nada(), nada()];
    for (const [s, rampa, muda] of CASOS) {
      const l = lugar(tipo, s, rampa, muda);
      const { feito, cruas } = erguer(l, false);
      const alt: Alto = (x) => x * rampa;
      // atrás do muro da propaganda ninguém entra
      const perto = (_: number, z: number) => z > (tipo === 'outdoor' ? -0.1 : -ALCANCE);
      const deste = [nada(), nada()] as const;
      conferir(new Desenho(cruas, alt, Math.max(0, alt(l.frente[1][0], 0)) + ALTO + 0.5), volumesDe(feito), alt, perto, ...deste);
      for (const [todos, m] of [[batida, deste[0]], [solto, deste[1]]] as const) {
        todos.pontos += m.pontos;
        todos.ruins.push(...m.ruins.map((r) => ({ ...r, onde: `${r.onde}, semente ${s}, rampa ${rampa}` })));
      }
    }
    expect(batida.pontos).toBeGreaterThan(100);
    expect(piores(batida), 'batida longe do desenho').toEqual([]);
    expect(piores(solto), 'desenho sem corpo').toEqual([]);
  });

  it('nos lotes do centro da cidade também', () => {
    const { relevo, blocos } = lerCidade();
    const terreno = chaoDe([...blocos.values()], relevo.altura);
    // cada ponto pergunta pelo chão muitas vezes: um palmo de grade basta
    const guardado = new Map<string, { altura: number; borda: number }>();
    const medir = (x: number, z: number) => {
      const [a, b] = [Math.round(x * 4), Math.round(z * 4)];
      const chave = `${a},${b}`;
      let v = guardado.get(chave);
      if (!v) guardado.set(chave, (v = { altura: terreno.altura(a / 4, b / 4), borda: terreno.medir(a / 4, b / 4).borda }));
      return v;
    };
    const alt: Alto = (x, z) => medir(x, z).altura;
    const borda: Alto = (x, z) => terreno.medir(x, z).borda;
    const perto = (x: number, z: number) => medir(x, z).borda > 0.3 && medir(x, z).borda < ALCANCE;
    const [batida, solto] = [nada(), nada()];
    const vezes = new Map<string, number>();
    for (const b of blocos.values()) for (const p of b.predios) {
      const [longe] = erguerComercios([p], 0, 0, terreno.altura, borda, true).feitos;
      if (!longe || longe.tipo === 'outdoor' || (vezes.get(longe.tipo) ?? 0) >= DE_CADA) continue;
      vezes.set(longe.tipo, (vezes.get(longe.tipo) ?? 0) + 1);
      const cruas = erguerComercios([p], 0, 0, terreno.altura, borda, false).pecas.map((q): Crua => ({ classe: q.classe, posicoes: q.atributos.find((a) => a.nome === 'position')!.vetor, indices: q.indices }));
      const teto = Math.max(...p.contorno.map(([x, z]) => alt(x, z))) + ALTO + 1.5;
      conferir(new Desenho(cruas, alt, teto), volumesDe(longe), alt, perto, batida, solto);
    }
    const quantos = [...vezes.values()].reduce((s, n) => s + n, 0);
    console.log(`${quantos} comércios do centro; batida longe do desenho ${batida.ruins.length} de ${batida.pontos}; desenho sem corpo ${solto.ruins.length} de ${solto.pontos}\n${[...piores(batida), ...piores(solto)].join('\n')}`);
    expect(quantos).toBeGreaterThan(20);
    // lote torto e terreno de verdade deixam um canto ou outro fora: até 2 em cada 100 pontos
    expect(batida.ruins.length / batida.pontos, piores(batida).join('\n')).toBeLessThan(0.02);
    expect(solto.ruins.length / solto.pontos, piores(solto).join('\n')).toBeLessThan(0.02);
  });
});
