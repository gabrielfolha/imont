import { ShapeUtils, Vector2 } from 'three';
import { type Acabamento, acabamento, cor } from '../camadas';
import type { Malha, OpcoesFace, P3 } from '../malha';
import { FIBROCIMENTO } from './paleta';
import { type Ponto, crescer } from './paredes';

/** O telhado que o satélite vê: de barro, cinza (fibrocimento, telha de concreto, zinco ou laje) ou de chapa pintada. `claro` vai de 0, quase preto, a 1, branco. */
export interface TelhadoVisto { cor: 'barro' | 'cinza' | 'pintado'; claro: number }

/** Quanta luz o telhado devolve, de 0 a 1, na mesma conta em que o asfalto velho da rua devolve 0,15. */
export const luzDe = (v: TelhadoVisto): number => 0.06 + v.claro * 0.6;
const tinta = (luz: number, daFoto: number): number => Math.min(1, (luz / daFoto) ** (1 / 2.2));

/** Chapa no claro que se vê de cima: até o meio da escala é fibrocimento, escuro e manchado quando velho; dali para cima é telha metálica. */
export function chapaVista(v: TelhadoVisto | undefined, sem: Acabamento = FIBROCIMENTO): Acabamento {
  if (!v) return sem;
  if (v.cor === 'pintado') {
    const t = tinta(luzDe(v), 0.42);
    const base = cor(v.claro > 0.4 ? '#a9d3ea' : '#86c2ac');
    return acabamento('enrolar', [base[0] * t, base[1] * t, base[2] * t], { aspereza: 0.8, sujeira: 0.3, baixo: 'fibrocimento', falha: 0.1 });
  }
  if (v.claro < 0.5) {
    const t = tinta(luzDe(v), 0.36);
    return acabamento('fibrocimento', [t, t * 0.985, t * 0.955], { baixo: 'mofo', falha: v.claro < 0.3 ? 0.4 : 0.25 });
  }
  const t = tinta(luzDe(v), 0.52);
  return acabamento('enrolar', [t, t, t * 0.985], { aspereza: 0.75, sujeira: 0.25, baixo: 'fibrocimento', falha: v.claro < 0.7 ? 0.16 : 0.04 });
}

/** Telha de cimento: o mesmo desenho da de barro. A tinta que puxa para o azul diz ao desenho da superfície que o barro sai da cor (`TOM_DA_TELHA`). */
export function telhaDeCimento(luz: number, falha: number): Acabamento {
  const t = tinta(luz, 0.4);
  return acabamento('telha', [t * 0.98, t * 0.985, t], { baixo: 'mofo', falha });
}

/** A onda da chapa corre no sentido em que a água desce, `z` ou `x` na base local. Nas outras telhas a textura se encaixa sozinha. */
export function ondaDaChapa(a: Acabamento, pts: readonly P3[], agua: 'x' | 'z' = 'z'): OpcoesFace {
  const chapa = a.camada === 'enrolar';
  if (!chapa && a.camada !== 'fibrocimento') return {};
  return { uvs: pts.map((p) => (chapa === (agua === 'z') ? [p[2], p[0]] : [p[0], p[2]])) };
}

export interface Telhado {
  telha: Acabamento;
  /** Tábua ou reboco da beirada e do forro. */
  beirada: Acabamento;
  forro: Acabamento;
  /** Quantos metros sobe a cada metro andado. */
  caimento: number;
  beiral: number;
  calha?: Acabamento;
  /** Só a beira virada para a rua ganha as pontas de telha desenhadas uma a uma. */
  soFrente?: boolean;
}

/** Lados em que o telhado acaba rente à parede, porque ali é divisa com o vizinho. */
export type Rente = Partial<Record<'frente' | 'fundo' | 'esquerda' | 'direita', boolean>>;

const TESTEIRA = 0.15;
const comprimento = (a: P3, b: P3) => Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);

/** Fileira de telha-capa por cima do encontro de duas águas. */
function capa(m: Malha, a: P3, b: P3, t: Acabamento): void {
  if (m.simples || comprimento(a, b) < 0.25) return;
  const sobe = (p: P3): P3 => [p[0], p[1] - 0.03, p[2]];
  const barro = t.tinta[2] <= t.tinta[0];
  m.tubo(sobe(a), sobe(b), 0.105, { ...t, tinta: [t.tinta[0] * 0.92, t.tinta[1] * (barro ? 0.9 : 0.92), t.tinta[2] * (barro ? 0.88 : 0.92)] }, 7);
}

/** Pontas arredondadas das telhas na beira, vistas de baixo. Base local do lado, z no plano da testeira. */
function bocas(m: Malha, l: number, y: number, t: Acabamento): void {
  const n = Math.max(1, Math.round(l / 0.23));
  const p = l / n;
  m.com({ classe: 'miudo' }, () => {
    for (let i = 0; i < n; i++) {
      const x = i * p;
      m.face([[x + p * 0.06, y - 0.012, 0.035], [x + p * 0.94, y - 0.012, 0.035], [x + p * 0.8, y + 0.045, 0.035], [x + p * 0.5, y + 0.066, 0.035], [x + p * 0.2, y + 0.045, 0.035]], t, { uvs: [[0.1, 0.2], [0.3, 0.2], [0.3, 0.3], [0.2, 0.3], [0.1, 0.3]] });
    }
  });
}

/** Testeira, forro e, se tiver, calha de um lado do beiral. Rente à parede fica só a testeira. */
function beira(m: Malha, de: Ponto, ate: Ponto, y: number, t: Telhado, rente = false): void {
  const frente = ate[0] - de[0] > Math.abs(ate[1] - de[1]) * 3;
  m.entre(de, ate, (l) => {
    m.placa(0, l, y - 0.03, y + TESTEIRA, 0, t.beirada, { topo: y + TESTEIRA });
    if (m.simples || rente) return;
    if (t.calha) {
      const c = t.calha;
      m.com({ classe: 'miudo' }, () => m.caixa(-0.02, l + 0.02, y + 0.04, y + TESTEIRA - 0.01, 0, 0.1, c, 'fedcb'));
      m.com({ classe: 'miudo' }, () => m.placa(0, l, y + TESTEIRA - 0.02, y + TESTEIRA + 0.012, 0.102, c));
    } else if (t.telha.camada === 'telha' && (frente || !t.soFrente)) bocas(m, l, y + TESTEIRA, t.telha);
  });
}

/** Uma água por lado, qualquer contorno com todas as quinas para fora. Devolve a altura da cumeeira. */
export function quatroAguas(m: Malha, contorno: readonly Ponto[], y: number, t: Telhado): number {
  const c = crescer(contorno, t.beiral);
  const n = c.length;
  const base = y + TESTEIRA;
  const lados = c.map((a, i) => {
    const b = c[(i + 1) % n]!;
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    // distância para dentro
    const [nx, nz] = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l];
    return (p: Ponto) => (p[0] - a[0]) * nx + (p[1] - a[1]) * nz;
  });
  const feitas = new Set<string>();
  const chave = (p: P3) => `${Math.round(p[0] * 50)},${Math.round(p[2] * 50)}`;
  let cume = base;
  lados.forEach((d, i) => {
    let pol: Ponto[] = [...c];
    lados.forEach((e, j) => {
      if (j === i) return;
      const saida: Ponto[] = [];
      pol.forEach((p, k) => {
        const q = pol[(k + 1) % pol.length]!;
        const [fp, fq] = [e(p) - d(p), e(q) - d(q)];
        if (fp >= -1e-6) saida.push(p);
        if (fp * fq < -1e-12) {
          const s = fp / (fp - fq);
          saida.push([p[0] + (q[0] - p[0]) * s, p[1] + (q[1] - p[1]) * s]);
        }
      });
      pol = saida;
    });
    const face = pol.map((p): P3 => [p[0], base + Math.max(0, d(p)) * t.caimento, p[1]]).filter((p, k, v) => comprimento(p, v[(k + 1) % v.length]!) > 0.01);
    if (face.length < 3) return;
    // a água corre da beirada para a cumeeira: de frente para os lados do retângulo que olham para z, ou de lado nos outros dois
    const [p0, p1] = [c[i]!, c[(i + 1) % n]!];
    m.face(face, t.telha, ondaDaChapa(t.telha, face, Math.abs(p1[0] - p0[0]) > Math.abs(p1[1] - p0[1]) ? 'z' : 'x'));
    face.forEach((p, k) => {
      const q = face[(k + 1) % face.length]!;
      cume = Math.max(cume, p[1]);
      if (p[1] < base + 0.01 && q[1] < base + 0.01) return;
      const id = [chave(p), chave(q)].sort().join('|');
      if (feitas.has(id)) return;
      feitas.add(id);
      capa(m, p, q, t.telha);
    });
  });
  c.forEach((p, i) => {
    const q = c[(i + 1) % n]!;
    beira(m, p, q, y, t);
    if (m.simples) return;
    // forro só na aba, para não cruzar com o que houver dentro
    const [a, b] = [contorno[i]!, contorno[(i + 1) % n]!];
    m.com({ luz: m.luz * 0.62 }, () => m.face([[a[0], y - 0.02, a[1]], [b[0], y - 0.02, b[1]], [q[0], y - 0.02, q[1]], [p[0], y - 0.02, p[1]]], t.forro));
  });
  return cume;
}

/** Duas águas num retângulo, com a cumeeira ao longo de x (`deitada`) ou de z, e os triângulos de parede nas pontas. */
export function duasAguas(m: Malha, x0: number, x1: number, z0: number, z1: number, y: number, t: Telhado, cumeeira: 'x' | 'z', oitao: Acabamento, rente: Rente = {}): number {
  if (cumeeira === 'z') {
    // gira a base um quarto de volta e desenha igual
    let cume = 0;
    m.em({ x: 0, z: 0, dx: 0, dz: -1 }, () => { cume = duasAguas(m, -z1, -z0, x0, x1, y, t, 'x', oitao, { esquerda: rente.frente, direita: rente.fundo, fundo: rente.esquerda, frente: rente.direita } as Rente); });
    return cume;
  }
  const [zm, meia] = [(z0 + z1) / 2, (z1 - z0) / 2];
  const base = y + TESTEIRA;
  const aba = Math.min(0.45, t.beiral);
  const [a, b] = [x0 - (rente.esquerda ? 0 : aba), x1 + (rente.direita ? 0 : aba)];
  const [f, r] = [z1 + (rente.frente ? 0 : t.beiral), z0 - (rente.fundo ? 0 : t.beiral)];
  const alto = base + (meia + t.beiral) * t.caimento;
  const naParede = base + t.beiral * t.caimento;
  // onde não há aba, a água já começa na altura da parede
  const [bf, br] = [rente.frente ? naParede : base, rente.fundo ? naParede : base];
  for (const agua of [[[a, bf, f], [b, bf, f], [b, alto, zm], [a, alto, zm]], [[b, br, r], [a, br, r], [a, alto, zm], [b, alto, zm]]] as P3[][]) m.face(agua, t.telha, ondaDaChapa(t.telha, agua));
  // por baixo da telha
  if (!m.simples) m.com({ luz: m.luz * 0.5 }, () => {
    const h = 0.09;
    m.face([[b, bf - h, f], [a, bf - h, f], [a, alto - h, zm], [b, alto - h, zm]], t.forro);
    m.face([[a, br - h, r], [b, br - h, r], [b, alto - h, zm], [a, alto - h, zm]], t.forro);
  });
  capa(m, [a, alto, zm], [b, alto, zm], t.telha);
  // as duas beiras retas e as quatro tábuas inclinadas das pontas
  beira(m, [a, f], [b, f], bf - TESTEIRA, t, rente.frente);
  beira(m, [b, r], [a, r], br - TESTEIRA, t, rente.fundo);
  for (const [x, s] of [[a - (rente.esquerda ? 0.01 : 0), -1], [b + (rente.direita ? 0.01 : 0), 1]] as const) {
    for (const [de, ate] of [[f, zm], [zm, r]] as const) {
      const [y0, y1] = de === f ? [bf, alto] : [alto, br];
      const h = 0.17;
      const pts: P3[] = [[x, y0 - h, de], [x, y1 - h, ate], [x, y1 + 0.02, ate], [x, y0 + 0.02, de]];
      m.face(s > 0 ? pts : pts.reverse(), t.beirada);
    }
  }
  const p: P3[] = [[x1, y, z1], [x1, y, z0], [x1, naParede - 0.06, z0], [x1, alto - 0.09, zm], [x1, naParede - 0.06, z1]];
  m.face(p, oitao, { topo: alto });
  m.face(p.map(([, h, z]): P3 => [x0, h, z]).reverse(), oitao, { topo: alto });
  return alto;
}

/** Telhado baixo escondido atrás da platibanda, ou laje simples, em qualquer contorno. */
export function cobertura(m: Malha, contorno: readonly Ponto[], y: number, a: Acabamento, caimento = 0.06): void {
  const zs = contorno.map((p) => p[1]);
  const fundo = Math.min(...zs);
  const pts = contorno.map((p) => new Vector2(p[0], p[1]));
  const alto = (p: Ponto) => y + (p[1] - fundo) * caimento;
  for (const [i, j, k] of ShapeUtils.triangulateShape(pts, []) as [number, number, number][]) {
    const t = [contorno[i]!, contorno[j]!, contorno[k]!].map((p): P3 => [p[0], alto(p), p[1]]);
    const cima = (t[1]![2] - t[0]![2]) * (t[2]![0] - t[0]![0]) - (t[1]![0] - t[0]![0]) * (t[2]![2] - t[0]![2]);
    // a onda da telha corre no sentido em que a água desce, para o fundo do terreno
    const face = cima > 0 ? t : t.reverse();
    m.face(face, a, ondaDaChapa(a, face));
  }
}

/** Mureta em volta da laje, com o arremate que segura a água. Recebe o topo da parede. */
export function platibanda(m: Malha, contorno: readonly Ponto[], y: number, altura: number, a: Acabamento, rufo: Acabamento, rentes?: ReadonlySet<number>): void {
  const [fora, dentro] = [crescer(contorno, 0.04), crescer(contorno, -0.16)];
  for (const i of rentes ?? []) {
    // na divisa a pingadeira volta para a linha da parede
    const [p, q] = [contorno[i]!, contorno[(i + 1) % contorno.length]!];
    const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const [nx, nz] = [-(q[1] - p[1]) / l, (q[0] - p[0]) / l];
    for (const k of [i, (i + 1) % contorno.length]) {
      const [x, z] = fora[k]!;
      const d = (x - p[0]) * nx + (z - p[1]) * nz;
      fora[k] = [x - nx * d, z - nz * d];
    }
  }
  contorno.forEach((_, i) => {
    const j = (i + 1) % contorno.length;
    m.entre(dentro[j]!, dentro[i]!, (l) => m.placa(0, l, y, y + altura, 0, a, { topo: y + altura }));
    const [p, q, s, t] = [fora[i]!, fora[j]!, dentro[j]!, dentro[i]!];
    const h = y + altura;
    m.face([[p[0], h + 0.035, p[1]], [q[0], h + 0.035, q[1]], [s[0], h + 0.035, s[1]], [t[0], h + 0.035, t[1]]], rufo);
    m.entre(p, q, (l) => m.placa(0, l, h - 0.03, h + 0.035, 0, rufo));
    m.face([[contorno[i]![0], h - 0.03, contorno[i]![1]], [contorno[j]![0], h - 0.03, contorno[j]![1]], [q[0], h - 0.03, q[1]], [p[0], h - 0.03, p[1]]], rufo);
  });
}

export const FORRO = acabamento('madeira', '#b8b2a4', { aspereza: 1 });
