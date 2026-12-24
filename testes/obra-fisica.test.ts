import { type BufferGeometry, Material, Mesh } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { CAMADA, CAMADAS, CLASSES, type Classe, acabamento } from '../src/cenario/camadas';
import { portao } from '../src/cenario/construcao/aberturas';
import { areaDe } from '../src/cenario/construcao/paredes';
import { Malha, type MateriaisMalha } from '../src/cenario/malha';
import type { Bloco, Predio } from '../src/real/formato';
import { type Obra, Vizinhanca, edificioDe, moradaDe } from '../src/real/moradas';
import { Chao, eixosDe } from '../src/real/terreno';
import { lerCidade } from './apoio-real';

/*
 * O que o carro encontra é o que se vê. Cada tipo de casa e de prédio é erguido em lotes da cidade e cortado na altura do
 * para-choque: a parede desenhada tem de estar onde a física bate, e nada desenhado ali pode ficar sem corpo.
 */

const TIPOS = ['antiga', 'madeira', 'caixote', 'garagem', 'meia', 'simples', 'novo', 'telhado', 'mista', 'armazem', 'geminada', 'reforma', 'obra', 'edicula', 'pilotis', 'torre', 'galpao', 'cooperativa', 'silos'] as const;
/** Quantos de cada tipo se conferem, e em quantos blocos se olha tudo. */
const DE_CADA = 12;
const BLOCOS = 160;
/** Primo com o número de blocos: passa por todos sem repetir e sem ficar num bairro só. */
const SALTO = 701;
/** Do meio-fio para dentro, até onde o carro chega. */
const ALCANCE = 8;
/** Altura do para-choque em cima do chão. */
const FAIXA = [0.3, 0.4, 0.5, 0.6, 0.7] as const;
/** O limite combinado para a batida longe da parede, com meio centímetro para o arredondamento da malha. */
const FOLGA = 0.055;
/** Entre uma barra e outra da grade não há desenho, mas o para-choque não passa: olha-se um palmo para cada lado. */
const PALMO = 0.14;
/** Acima disto o carro entra visivelmente no que está desenhado. */
const SEM_CORPO = 0.12;
/** Em ladeira forte uma janela pode cair na altura do para-choque, e o vidro fica uns 10 cm para dentro: até esta parte dos pontos. */
const NAS_JANELAS = { fundo: 0.12, parte: 0.01 };

/** Planta cede e o chão se pisa: não são parede. */
const DE_FORA: ReadonlySet<Classe> = new Set(['folha', 'folhaBaixa', 'mato', 'caidas', 'folhaLonge', 'tinta', 'escrito', 'chao']);
const materiais = Object.fromEntries(CLASSES.map((c) => {
  const m = new Material();
  m.name = c;
  return [c, m];
})) as MateriaisMalha;

type XZ = readonly [number, number];
type Tri = readonly [ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number];
interface Corte { a: XZ; b: XZ; de: string }
interface Medida { pontos: number; ruins: { v: number; onde: string }[]; pior: number }
/** Os maiores erros, para a falha dizer aonde ir. */
const piores = (m: Medida): string[] => [...m.ruins].sort((a, b) => b.v - a.v).slice(0, 12).map((r) => `${(r.v * 100).toFixed(0)} cm em ${r.onde} (${m.ruins.length} de ${m.pontos})`);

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

/** O desenho de uma obra, perto da origem para não perder precisão, guardado por metro quadrado. */
class Desenho {
  private readonly casas = new Map<string, { t: Tri; de: string }[]>();
  readonly tris: { t: Tri; de: string }[] = [];

  constructor(o: Pick<Obra, 'desenhar'>, readonly ox: number, readonly oz: number) {
    const m = new Malha();
    m.em({ x: -ox, z: -oz, dx: 1, dz: 0 }, () => o.desenhar(m));
    m.montar(materiais).traverse((x) => {
      if (!(x instanceof Mesh)) return;
      const classe = (x.material as Material).name as Classe;
      if (DE_FORA.has(classe)) return;
      const g = x.geometry as BufferGeometry;
      const [p, camada, idx] = [g.attributes.position!.array, g.attributes.camada!.array, g.index!.array];
      for (let i = 0; i < idx.length; i += 3) {
        const c = camada[idx[i]! * 4]!;
        // o miolo da cerca-viva é planta
        if (c === CAMADA.grama) continue;
        const t = [0, 1, 2].flatMap((k) => [p[idx[i + k]! * 3]!, p[idx[i + k]! * 3 + 1]!, p[idx[i + k]! * 3 + 2]!]) as unknown as Tri;
        const este = { t, de: `${classe}/${CAMADAS[c]}` };
        this.tris.push(este);
        const [x0, x1, z0, z1] = [Math.min(t[0], t[3], t[6]), Math.max(t[0], t[3], t[6]), Math.min(t[2], t[5], t[8]), Math.max(t[2], t[5], t[8])];
        for (let a = Math.floor(x0 - 0.7); a <= Math.floor(x1 + 0.7); a++) for (let b = Math.floor(z0 - 0.7); b <= Math.floor(z1 + 0.7); b++) (this.casas.get(`${a},${b}`) ?? this.casas.set(`${a},${b}`, []).get(`${a},${b}`)!).push(este);
      }
    });
  }

  /** Um triângulo cortado na altura `y`. */
  static cortar({ t, de }: { t: Tri; de: string }, y: number): Corte | null {
    const p: XZ[] = [];
    for (let k = 0; k < 9; k += 3) {
      const j = (k + 3) % 9;
      const [ya, yb] = [t[k + 1]!, t[j + 1]!];
      if (ya > y === yb > y) continue;
      const f = (y - ya) / (yb - ya);
      p.push([t[k]! + (t[j]! - t[k]!) * f, t[k + 2]! + (t[j + 2]! - t[k + 2]!) * f]);
    }
    return p.length === 2 ? { a: p[0]!, b: p[1]!, de } : null;
  }

  /** Quanto falta, de um ponto da parede da física para dentro dela, até o que está desenhado na largura de um palmo para cada lado. */
  falta(x: number, y: number, z: number, nx: number, nz: number): number {
    let melhor = 0.6;
    for (const c of this.casas.get(`${Math.floor(x)},${Math.floor(z)}`) ?? []) {
      const s = Desenho.cortar(c, y);
      if (!s) continue;
      // o trecho cortado, medido ao longo da parede (u) e para fora dela (v), só na parte que cabe no palmo
      const naParede = ([px, pz]: XZ): XZ => [(px - x) * -nz + (pz - z) * nx, (px - x) * nx + (pz - z) * nz];
      let [[ua, va], [ub, vb]] = [naParede(s.a), naParede(s.b)];
      if (ua > ub) [ua, va, ub, vb] = [ub, vb, ua, va];
      if (ub < -PALMO || ua > PALMO) continue;
      const em = (u: number): number => (ub - ua < 1e-6 ? Math.max(va, vb) : va + ((vb - va) * (u - ua)) / (ub - ua));
      const [v0, v1] = [em(Math.max(ua, -PALMO)), em(Math.min(ub, PALMO))];
      if (Math.min(v0, v1) < 0.15) melhor = Math.min(melhor, Math.max(0, -Math.max(v0, v1)));
    }
    return melhor;
  }
}

/** Os silos ficam no pátio, longe da rua: ali o `alcance` é o contorno inteiro. */
function conferir(o: Obra, p: Predio, chao: Chao, batida: Medida, solto: Medida, alcance = ALCANCE): void {
  const [ox, oz] = p.contorno[0]!.map(Math.floor) as [number, number];
  const d = new Desenho(o, ox, oz);
  const alt = (x: number, z: number) => chao.altura(x + ox, z + oz);
  const perto = (x: number, z: number) => alcance === Infinity || chao.medir(x + ox, z + oz).borda < alcance;
  // o fecho da frente se derruba: o corpo de cada pedaço é à parte
  const doFecho = (o.cercados ?? []).flatMap((c) => c.trechos.map((t) => ({
    base: t.y0, topo: t.y1, contorno: ([[t.x0, t.z1], [t.x1, t.z1], [t.x1, t.z0], [t.x0, t.z0]] as XZ[]).map(([u, v]): XZ => [c.x + u * c.dx - v * c.dz, c.z + u * c.dz + v * c.dx]),
  })));
  const corpos = [...o.solidos, ...doFecho].map((s) => ({ ...s, c: s.contorno.map(([x, z]): XZ => [x - ox, z - oz]) }));
  const anotar = (m: Medida, v: number, limite: number, onde: () => string) => {
    m.pontos++;
    m.pior = Math.max(m.pior, v);
    if (v > limite) m.ruins.push({ v, onde: onde() });
  };

  for (const s of corpos) {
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
        // o chão de onde o carro vem
        const y0 = alt(x + nx * 0.3, z + nz * 0.3);
        const ys = FAIXA.map((h) => y0 + h).filter((y) => y > s.base + 0.01 && y < s.topo - 0.01 && !corpos.some((q) => q !== s && y > q.base && y < q.topo && dentro(q.c, x + nx * 0.02, z + nz * 0.02)));
        if (!ys.length) continue;
        anotar(batida, Math.min(...ys.map((y) => d.falta(x, y, z, nx, nz))), FOLGA, () => `${(x + ox).toFixed(1)}/${(z + oz).toFixed(1)} (lado ${i} de ${s.c.length}, ${l.toFixed(2)} m, de ${(s.base - y0).toFixed(2)} a ${(s.topo - y0).toFixed(2)})`);
      }
    });
  }

  const pisos = o.pisos.map((q) => q.map(([x, y, z]) => [x - ox, y, z - oz] as const));
  /** Um piso, degrau ou monte passa por este ponto: ali a roda sobe, e não atravessa. */
  const pisado = (x: number, y: number, z: number) => pisos.some((q) => [[q[0]!, q[1]!, q[2]!], [q[0]!, q[2]!, q[3]!]].some(([a, b, c]) => {
    const t = [a!, b!, c!].map((v): XZ => [v[0], v[2]]);
    if (!dentro(t, x, z) && !t.some((p0, i) => ateTrecho(x, z, p0, t[(i + 1) % 3]!) < SEM_CORPO)) return false;
    const [[ux, uz], [vx, vz]] = [[b![0] - a![0], b![2] - a![2]], [c![0] - a![0], c![2] - a![2]]] as [XZ, XZ];
    const det = ux * vz - vx * uz;
    if (Math.abs(det) < 1e-6) return Math.abs(a![1] - y) < 0.3;
    const u = ((x - a![0]) * vz - vx * (z - a![2])) / det;
    const v = (ux * (z - a![2]) - (x - a![0]) * uz) / det;
    return Math.abs(a![1] + (b![1] - a![1]) * u + (c![1] - a![1]) * v - y) < 0.2;
  }));
  const vistos = new Set<string>();
  for (const t of d.tris) {
    const [mx, mz] = [(t.t[0] + t.t[3] + t.t[6]) / 3, (t.t[2] + t.t[5] + t.t[8]) / 3];
    const y = alt(mx, mz) + 0.5;
    const s = Desenho.cortar(t, y);
    if (!s) continue;
    const n = Math.max(1, Math.round(Math.hypot(s.b[0] - s.a[0], s.b[1] - s.a[1]) / 0.25));
    for (let k = 0; k < n; k++) {
      const f = (k + 0.5) / n;
      const [x, z] = [s.a[0] + (s.b[0] - s.a[0]) * f, s.a[1] + (s.b[1] - s.a[1]) * f];
      const chave = `${Math.round(x * 5)},${Math.round(z * 5)}`;
      if (vistos.has(chave) || !perto(x, z)) continue;
      vistos.add(chave);
      let longe = 9;
      for (const q of corpos) {
        // em cima de um corpo não se chega sem passar por ele
        if (y < q.base - 0.1 || y > q.topo + 1.2) continue;
        longe = dentro(q.c, x, z) ? 0 : Math.min(longe, ...q.c.map((a, i) => ateTrecho(x, z, a, q.c[(i + 1) % q.c.length]!)));
        if (longe === 0) break;
      }
      if (longe > SEM_CORPO && pisado(x, y, z)) longe = 0;
      anotar(solto, longe, SEM_CORPO, () => `${(x + ox).toFixed(1)}/${(z + oz).toFixed(1)} (${t.de})`);
    }
  }
}

interface Resultado { obras: number; batida: Medida; solto: Medida }

/** Anda pela cidade em ordem salteada até ter conferido o bastante de cada tipo. */
function conferirCidade(): Map<string, Resultado> {
  const nada = (): Medida => ({ pontos: 0, ruins: [], pior: 0 });
  const saida = new Map<string, Resultado>(TIPOS.map((t) => [t, { obras: 0, batida: nada(), solto: nada() }]));
  const { indice, relevo, blocos } = lerCidade({ i0: -999, j0: -999, i1: 999, j1: 999 });
  const nomes = indice.blocos;
  for (let k = 0; k < nomes.length; k++) {
    const { i, j, predios } = blocos.get(nomes[(k * SALTO) % nomes.length]!)!;
    // depois dos primeiros só falta o que é raro, e o raro é barracão grande e silo
    const olhar = k < BLOCOS ? predios : predios.filter((p) => p.uso === 'galpao' && ((p.altura ?? 0) >= 16 || (p.semente % 4 === 0 && areaDe(p.contorno) > 700)));
    if (!olhar.length) continue;
    const vizinhos: Bloco[] = [];
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (blocos.has(`${a}_${b}`)) vizinhos.push(blocos.get(`${a}_${b}`)!);
    const chao = new Chao(relevo.altura, eixosDe(vizinhos), Object.values(indice.lotes ?? {}));
    const viz = new Vizinhanca(vizinhos);
    for (const p of olhar) {
      const o = moradaDe(p, chao, viz) ?? edificioDe(p, chao);
      const r = o && saida.get(o.tipo);
      if (!o || !r || r.obras >= DE_CADA) continue;
      r.obras++;
      conferir(o, p, chao, r.batida, r.solto, o.tipo === 'silos' ? Infinity : ALCANCE);
    }
    if ([...saida.values()].every((r) => r.obras >= DE_CADA)) break;
  }
  return saida;
}

describe('a mira do teste', () => {
  const grade = new Desenho({ desenhar: (m) => portao(m, 0, 3, 0, 2, 0, 'tubos', acabamento('liso', '#333333')) }, 0, 0);

  it('portão de barras é parede em toda a largura, dos dois lados', () => {
    for (let x = 0.03; x < 3; x += 0.05) for (const y of FAIXA) {
      expect(grade.falta(x, y, 0, 0, 1)).toBeLessThan(FOLGA);
      expect(grade.falta(x, y, -0.06, 0, -1)).toBeLessThan(FOLGA);
    }
  });
  it('parede sem desenho continua acusada, mesmo encostada no portão', () => {
    for (const x of [-0.16, 3.16, 3.5]) expect(grade.falta(x, 0.5, 0, 0, 1)).toBe(0.6);
  });
});

describe('o que se vê é onde se bate', () => {
  let feito: Map<string, Resultado>;
  beforeAll(() => {
    feito = conferirCidade();
    const conta = (m: Medida) => `${m.ruins.length} de ${m.pontos}, pior ${(m.pior * 100).toFixed(0)} cm`;
    console.log([...feito].map(([t, r]) => `${t}: ${r.obras} obras; batida longe da parede ${conta(r.batida)}; desenho sem corpo ${conta(r.solto)}`).join('\n'));
  }, 120_000);

  it.each(TIPOS)('%s: a batida é na parede que se vê', (tipo) => {
    const { obras, batida } = feito.get(tipo)!;
    expect(obras).toBeGreaterThan(0);
    expect(batida.pontos).toBeGreaterThan(0);
    const fundos = { ...batida, ruins: batida.ruins.filter((r) => r.v > NAS_JANELAS.fundo) };
    expect(piores(batida.ruins.length > batida.pontos * NAS_JANELAS.parte ? batida : fundos)).toEqual([]);
  });

  it.each(TIPOS)('%s: nada desenhado na altura do carro fica sem corpo', (tipo) => {
    expect(piores(feito.get(tipo)!.solto)).toEqual([]);
  });
});
