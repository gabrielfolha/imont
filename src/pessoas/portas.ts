/**
 * Portas da frente que abrem. A malha do carro vem inteira; aqui as peças soltas dela são agrupadas, a folha da porta é
 * achada pela emenda na lataria e tudo que está preso nela (vidro, forro, maçaneta, espelho) passa para um grupo que gira.
 */
import { BufferAttribute, BufferGeometry, DoubleSide, Group, Mesh, MeshStandardMaterial } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { espelhoDaPorta } from '../carros/comum/espelhos';
import { type Servico, ateOFim } from '../vida/servicos';
import { Divisao } from './corte';
import { Folha, type Peca, acharFolha, deLado, separar } from './folha';

export type LadoCarro = 'E' | 'D';

/** Uma porta da frente. `eixo` é a dobradiça e `ponta` a beira de trás, na altura da maçaneta, no espaço do carro. */
export interface Porta {
  lado: LadoCarro;
  grupo: Group;
  eixo: { x: number; z: number };
  ponta: { x: number; z: number };
  /** Altura da maçaneta e do teto na porta. */
  macaneta: number;
  /** Ângulo de agora, em radianos: 0 fechada. */
  abertura: number;
}
export type Portas = Record<LadoCarro, Porta>;

/** Triângulos olhados entre uma pausa e outra. */
const POR_VEZ = 24;

/** Manda para a porta deste lado o que é dela. */
function* daPorta({ geometry: g, name }: Mesh, pecas: Peca[], k: Folha, s: number, d: Divisao, quais: Set<number>): Generator<void> {
  const p = g.attributes.position!.array;
  const idx = g.index!.array;
  const pintura = name === 'pintura';
  const teto = pintura ? k.lata.y1 + 0.012 : k.topo;
  const dentro = (v: number[]) => k.tem(v[0]! * s, v[1]!, v[2]!, pintura);
  for (const c of pecas) {
    const l = deLado(c, s);
    if (l.x1 < 0.3 || l.y1 < k.y0 || l.y0 > k.topo) continue;
    const y = (l.y0 + l.y1) / 2;
    const f = k.em(y);
    const inteira = () => c.tris.forEach((t) => quais.add(t));
    // a própria lata, por mais que a moldura da janela tombe para dentro do carro
    if (c === k.peca) {
      inteira();
      continue;
    }
    // o que sai para fora da lata naquele trecho é o espelho e a maçaneta
    if (l.x1 > f.x + 0.012 && l.x0 > f.x - 0.09 && y > k.y0 + 0.2 && l.z0 > f.z0 && (l.z0 + l.z1) / 2 < f.z1 + 0.28 && l.z1 - l.z0 < 0.4) {
      inteira();
      continue;
    }
    // vidro não se corta: ou é o desta porta, ou é do carro
    if (name === 'vidro') {
      if (c === k.vidro) inteira();
      continue;
    }
    // painel, bancos e assoalho entram fundo no carro; o fundo escuro atrás da lata vai de ponta a ponta
    if (l.x0 < 0.3 || (f.x - l.x0 > 0.24 && l.z1 - l.z0 < 2.2)) continue;
    // alça do teto fica no teto
    if (y > k.topo - 0.12 && l.z1 - l.z0 < 0.3) continue;
    for (const [n, t] of c.tris.entries()) {
      if (n % POR_VEZ === 0) yield;
      const v = [0, 1, 2].map((q) => [0, 1, 2].map((e) => p[idx[t + q]! * 3 + e]!));
      const [z0, z1] = [Math.min(...v.map((q) => q[2]!)), Math.max(...v.map((q) => q[2]!))];
      const [y0, y1] = [Math.min(...v.map((q) => q[1]!)), Math.max(...v.map((q) => q[1]!))];
      if (y1 < k.y0 - 0.012 || y0 > teto || z1 < k.z0 - 0.006 || z0 > k.z1 + 0.006) continue;
      d.picados.add(t);
      yield* d.picar([idx[t]!, idx[t + 1]!, idx[t + 2]!], dentro, s > 0 ? 'E' : 'D');
    }
  }
}

function comIndice(g: BufferGeometry, idx: ArrayLike<number>, quais: (t: number) => boolean, mais: number[]): BufferGeometry {
  const novo = new BufferGeometry();
  for (const [n, a] of Object.entries(g.attributes)) novo.setAttribute(n, a);
  const lista: number[] = [];
  for (let i = 0; i < idx.length; i += 3) if (quais(i)) lista.push(idx[i]!, idx[i + 1]!, idx[i + 2]!);
  for (const i of mais) lista.push(i);
  novo.setIndex(new BufferAttribute(new Uint32Array(lista), 1));
  return novo;
}

let batente: MeshStandardMaterial | null = null;

/** Grossura da porta e do vão: fecha o espaço entre a lata e o forro, que só aparece com a porta aberta. */
function espessura({ lata: k }: Folha, s: number, folga: number, ate: number): Mesh {
  const v: number[] = [];
  const indices: number[] = [];
  const beirada = (pontos: [x: number, y: number, z: number][]) => {
    const n0 = v.length / 3;
    for (const [x, y, z] of pontos) v.push(s * (x - 0.004), y, z, s * (x - 0.062), y, z);
    for (let i = 0; i + 1 < pontos.length; i++) {
      const a = n0 + i * 2;
      indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
    }
  };
  const emPe = (z: 'z0' | 'z1', x: 'x0' | 'x1', sai: number) => {
    const l: [x: number, y: number, z: number][] = [];
    for (let y = k.y0 + 0.012; ; y = Math.min(ate, y + 0.05)) {
      const f = k.em(y);
      // no alto a beira deita e vira a linha da janela: ali não há vão
      if (y > (k.y0 + ate) / 2 && Math.abs(f[z] + sai - l.at(-1)![2]) > 0.04) break;
      l.push([f[x], y, f[z] + sai]);
      if (y >= ate) break;
    }
    beirada(l);
    return l[0]!;
  };
  const [tras, frente] = [emPe('z0', 'x0', -folga), emPe('z1', 'x1', folga)];
  const y = k.y0 + 0.006 - folga;
  beirada([[tras[0], y, tras[2]], [frente[0], y, frente[2]]]);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(v), 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  batente ??= new MeshStandardMaterial({ color: '#2b2c2f', roughness: 0.55, metalness: 0.2, side: DoubleSide });
  const m = new Mesh(g, batente);
  m.receiveShadow = true;
  return m;
}

const prontas = new WeakMap<ModeloCarro, Portas | null>();

/** Separa as duas portas da frente. Carro sem emenda de porta na lataria devolve nulo: entra-se nele sem abrir nada. */
export const portasDe = (m: ModeloCarro, f: FichaCarro): Portas | null => ateOFim(soltarPortas(m, f));

/** O mesmo que `portasDe`, aos pedaços: quem chama continua quando puder, e o quadro não engasga. */
export function* soltarPortas(m: ModeloCarro, f: FichaCarro): Servico<Portas | null> {
  const antes = prontas.get(m);
  if (antes !== undefined) return antes;
  const malhas = m.grupo.children.filter((o): o is Mesh => o instanceof Mesh && o.name in { pintura: 1, paleta: 1, vidro: 1, setaEsquerda: 1, setaDireita: 1 });
  const pecas = new Map<Mesh, Peca[]>();
  for (const x of malhas) {
    pecas.set(x, separar(x.geometry));
    yield;
  }
  const folhas = { E: acharFolha(m, pecas, 1), D: acharFolha(m, pecas, -1) };
  yield;
  if (!folhas.E || !folhas.D) {
    prontas.set(m, null);
    return null;
  }
  const inteiras = { E: new Map<Mesh, Set<number>>(), D: new Map<Mesh, Set<number>>() };
  const divisoes = new Map(malhas.map((x) => [x, new Divisao(x.geometry)]));
  for (const lado of ['E', 'D'] as const) {
    for (const x of malhas) {
      const quais = new Set<number>();
      yield* daPorta(x, pecas.get(x)!, folhas[lado]!, lado === 'E' ? 1 : -1, divisoes.get(x)!, quais);
      inteiras[lado].set(x, quais);
    }
  }
  const bases = new Map(malhas.map((x) => [x, divisoes.get(x)!.atributos()]));
  const criar = (lado: LadoCarro): Porta => {
    const s = lado === 'E' ? 1 : -1;
    const k = folhas[lado]!;
    const grupo = new Group();
    grupo.name = `porta${lado}`;
    for (const x of malhas) {
      const quais = inteiras[lado].get(x)!;
      const pedacos = divisoes.get(x)!.pedacos[lado];
      if (!quais.size && !pedacos.length) continue;
      const o = new Mesh(comIndice(bases.get(x)!, x.geometry.index!.array, (t) => quais.has(t), pedacos), x.material);
      Object.assign(o, { name: x.name, castShadow: x.castShadow, receiveShadow: x.receiveShadow, renderOrder: x.renderOrder });
      grupo.add(o);
    }
    const cinta = k.em(m.olhoMotorista.y - 0.3);
    const alto = Math.min(k.lata.y1, m.olhoMotorista.y - 0.27);
    const macaneta = Math.min(alto - 0.06, f.altura * 0.56);
    grupo.add(espessura(k, s, -0.004, alto));
    m.grupo.add(espessura(k, s, 0.006, alto));
    grupo.add(espelhoDaPorta(m, lado === 'E' ? 'esquerdo' : 'direito'));
    m.grupo.add(grupo);
    return {
      lado, grupo, abertura: 0, macaneta,
      eixo: { x: s * (cinta.x - 0.03), z: cinta.z1 }, ponta: { x: s * cinta.x, z: k.lata.em(macaneta).z0 },
    };
  };
  yield;
  const portas = { E: criar('E'), D: criar('D') };
  for (const x of malhas) {
    const [a, b, d] = [inteiras.E.get(x)!, inteiras.D.get(x)!, divisoes.get(x)!];
    if (a.size + b.size + d.picados.size) x.geometry = comIndice(bases.get(x)!, x.geometry.index!.array, (t) => !a.has(t) && !b.has(t) && !d.picados.has(t), d.pedacos.corpo);
  }
  prontas.set(m, portas);
  return portas;
}

/** Gira a porta em volta da dobradiça. */
export function abrir(p: Porta, angulo: number): void {
  p.abertura = angulo;
  const r = p.lado === 'E' ? -angulo : angulo;
  const [s, c] = [Math.sin(r), Math.cos(r)];
  p.grupo.rotation.y = r;
  p.grupo.position.set(p.eixo.x - (p.eixo.x * c + p.eixo.z * s), 0, p.eixo.z - (-p.eixo.x * s + p.eixo.z * c));
}
