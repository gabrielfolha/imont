import { type BufferAttribute, BufferGeometry, BufferAttribute as Atributo, Group, LOD, Material, Mesh, type Object3D } from 'three';
import type { Classe } from '../cenario/camadas';
import { areaDe } from '../cenario/construcao/paredes';
import { Malha, type MateriaisMalha } from '../cenario/malha';
import { MIOLO, noCentro } from '../real/centro';
import type { Predio } from '../real/formato';
import { ALTO, pinturaDe } from '../real/vistos';
import { Colados, type MateriaisColados } from './colados';
import type { Chao, Marco, PontoDeGente } from './conhecidos/marco';
import { MARCOS, erguerComercio } from './index';
import type { Erguido, Lugar, Ponto, Solido, TipoComercio } from './tipos';

/*
 * Os pontos conhecidos e os comércios para quem gera a cidade por blocos. Tudo aqui roda no obreiro, menos `pendurar`,
 * que é a parte da tela. Na ordem: `acertoDosMarcos` no terreno, `naVagaDeMarco` tira prédio, `emPisoDeMarco` tira grama e
 * calçada, `erguerMarcos` e `erguerComercios` devolvem as peças prontas para atravessar.
 */

export type ClassePeca = Classe | 'letras' | 'vitrine' | 'janelas' | 'folhagem';

/** Uma malha em vetores soltos, com posições relativas ao canto do bloco. */
export interface PecaCrua {
  classe: ClassePeca;
  atributos: { nome: string; vetor: Float32Array | Int8Array | Uint8Array; tamanho: number; normalizado: boolean }[];
  indices: Uint16Array | Uint32Array;
  sombra: readonly [faz: boolean, recebe: boolean];
  ordem: number;
  /** Metros até onde a peça aparece; 0 é sempre. */
  alcance: number;
}

/** Chão que o marco põe por cima do terreno, para a roda: a malha de triângulos da física, relativa ao canto do bloco. */
export interface ChaoFisico {
  posicoes: Float32Array;
  indices: Uint32Array;
}

/** Volume em que não se entra. */
export interface Prisma {
  contorno: readonly Ponto[];
  base: number;
  topo: number;
}

const dentro = (c: readonly Ponto[], x: number, z: number): boolean => {
  let d = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [a, b] = [c[i]!, c[j]!];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) d = !d;
  }
  return d;
};
const lado = (a: Ponto, b: Ponto, p: Ponto) => (b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]);
const cruzam = (a: Ponto, b: Ponto, c: Ponto, d: Ponto) => lado(a, b, c) * lado(a, b, d) < 0 && lado(c, d, a) * lado(c, d, b) < 0;
const encostam = (p: readonly Ponto[], q: readonly Ponto[]) =>
  p.some(([x, z]) => dentro(q, x, z)) || q.some(([x, z]) => dentro(p, x, z)) || p.some((a, i) => q.some((c, k) => cruzam(a, p[(i + 1) % p.length]!, c, q[(k + 1) % q.length]!)));

/** Encolhe para o meio: vizinho de parede não conta como prédio em cima. */
const encolher = (c: readonly Ponto[], k: number): Ponto[] => {
  const [mx, mz] = meioDe(c);
  return c.map(([x, z]): Ponto => [mx + (x - mx) * k, mz + (z - mz) * k]);
};
const meioDe = (c: readonly Ponto[]): Ponto => [c.reduce((s, p) => s + p[0], 0) / c.length, c.reduce((s, p) => s + p[1], 0) / c.length];

/** Verdadeiro para o prédio que fica no lugar de um marco: esse não se ergue nem vira obstáculo. */
export function naVagaDeMarco(p: Pick<Predio, 'contorno' | 'porRegra'>): boolean {
  const [mx, mz] = meioDe(p.contorno);
  return MARCOS.some((k) => {
    if (Math.hypot(mx - k.centro[0], mz - k.centro[1]) > k.raio + 60) return false;
    // o que foi medido só sai com o meio dentro; o que foi posto por regra sai se tocar
    return [...k.ocupa, ...(p.porRegra ? [...k.pisos, ...k.paredes] : [])].some((o) => dentro(o, mx, mz) || (p.porRegra && encostam(encolher(p.contorno, 0.92), o)));
  });
}

/** Ali o marco traz o próprio piso: a cidade não desenha terreno, árvore nem calçada. O terreno da física pode ficar. */
export const emPisoDeMarco = (x: number, z: number): boolean => MARCOS.some((k) => Math.hypot(x - k.centro[0], z - k.centro[1]) < k.raio && k.pisos.some((p) => dentro(p, x, z)));

const doBloco = (i: number, j: number, tamanho: number): Marco[] => MARCOS.filter((k) => Math.floor(k.centro[0] / tamanho) === i && Math.floor(k.centro[1] / tamanho) === j);

/** Materiais de mentira, só para saber de que classe é cada malha montada. */
const etiqueta = (nome: ClassePeca) => Object.assign(new Material(), { name: nome });
const ETIQUETAS = new Proxy({} as MateriaisMalha, { get: (feitas, c: Classe) => (feitas[c] ??= etiqueta(c)) });
const ETIQUETAS_COLADOS: MateriaisColados = { letras: etiqueta('letras'), vitrine: etiqueta('vitrine'), folha: etiqueta('folhagem'), janelas: etiqueta('janelas') };

function colher(m: Malha, x: Colados, x0: number, z0: number, simples: boolean): PecaCrua[] {
  const pecas: PecaCrua[] = [];
  const olhar = (o: Object3D): void => {
    if (!(o instanceof Mesh)) return;
    const g = o.geometry as BufferGeometry;
    const p = g.attributes['position']!.array;
    for (let i = 0; i < p.length; i += 3) {
      p[i]! -= x0;
      p[i + 2]! -= z0;
    }
    pecas.push({
      classe: (o.material as Material).name as ClassePeca,
      atributos: Object.entries(g.attributes).map(([nome, a]) => ({ nome, vetor: (a as BufferAttribute).array as Float32Array, tamanho: a.itemSize, normalizado: a.normalized })),
      indices: g.index!.array as Uint16Array,
      sombra: [o.castShadow, o.receiveShadow],
      ordem: o.renderOrder,
      alcance: o.parent instanceof LOD ? o.parent.levels[1]!.distance : 0,
    });
  };
  m.montar(ETIQUETAS).traverse(olhar);
  x.montar(ETIQUETAS_COLADOS).traverse(olhar);
  // a versão de longe cabe inteira na vista ou some inteira: não ganha nada em ser cortada em trechos
  return juntar(pecas, simples ? Infinity : QUADRA);
}

/** Trecho em que as peças da mesma classe viram uma só: cada peça é uma chamada à placa de vídeo, e triângulo sobra. */
const QUADRA = 100;
/** O miúdo some de longe pedaço a pedaço: o trecho dele é menor. */
const QUADRINHA = 50;

/** Junta as peças de mesma classe por trecho de `quadra` metros. */
function juntar(pecas: readonly PecaCrua[], quadra: number): PecaCrua[] {
  const grupos = new Map<string, PecaCrua[]>();
  for (const p of pecas) {
    const v = p.atributos.find((a) => a.nome === 'position')!.vetor;
    let [x0, x1, z0, z1] = [Infinity, -Infinity, Infinity, -Infinity];
    for (let k = 0; k < v.length; k += 3) {
      [x0, x1] = [Math.min(x0, v[k]!), Math.max(x1, v[k]!)];
      [z0, z1] = [Math.min(z0, v[k + 2]!), Math.max(z1, v[k + 2]!)];
    }
    const l = p.alcance ? QUADRINHA : quadra;
    const chave = [p.classe, p.sombra, p.ordem, Math.floor((x0 + x1) / 2 / l), Math.floor((z0 + z1) / 2 / l), p.atributos.map((a) => a.nome)].join();
    (grupos.get(chave) ?? grupos.set(chave, []).get(chave)!).push(p);
  }
  return [...grupos.values()].map((g): PecaCrua => {
    const [um] = g as [PecaCrua, ...PecaCrua[]];
    if (g.length === 1) return um;
    const vertices = g.map((p) => p.atributos[0]!.vetor.length / p.atributos[0]!.tamanho);
    const total = vertices.reduce((s, n) => s + n, 0);
    const atributos = um.atributos.map((a, i) => {
      const vetor = new (a.vetor.constructor as Float32ArrayConstructor)(total * a.tamanho);
      let k = 0;
      for (const p of g) {
        vetor.set(p.atributos[i]!.vetor, k);
        k += p.atributos[i]!.vetor.length;
      }
      return { ...a, vetor };
    });
    const indices = new (total > 65535 ? Uint32Array : Uint16Array)(g.reduce((s, p) => s + p.indices.length, 0));
    let [k, base] = [0, 0];
    g.forEach((p, q) => {
      for (const i of p.indices) indices[k++] = i + base;
      base += vertices[q]!;
    });
    // o alcance é medido do meio do trecho: um trecho maior precisa de mais, para a beirada dele não sumir perto do carro
    const alcance = um.alcance && Math.max(...g.map((p) => p.alcance - raioDe(p.atributos[0]!.vetor))) + raioDe(atributos[0]!.vetor);
    return { ...um, atributos, indices, alcance };
  });
}

/** Metade da diagonal do que a peça ocupa. */
function raioDe(posicoes: ArrayLike<number>): number {
  const [min, max] = [[Infinity, Infinity, Infinity], [-Infinity, -Infinity, -Infinity]];
  for (let i = 0; i < posicoes.length; i++) {
    min[i % 3] = Math.min(min[i % 3]!, posicoes[i]!);
    max[i % 3] = Math.max(max[i % 3]!, posicoes[i]!);
  }
  return Math.hypot(...max.map((v, k) => v - min[k]!)) / 2;
}

/** Os vetores que podem ser soltos ao atravessar, sem cópia. */
export const soltarPecas = (pecas: readonly PecaCrua[]): ArrayBuffer[] => pecas.flatMap((p) => [...p.atributos.map((a) => a.vetor.buffer as ArrayBuffer), p.indices.buffer as ArrayBuffer]);

/** Do lado da tela: as peças de volta em malhas. O grupo vai na posição do canto do bloco. */
export function pendurar(pecas: readonly PecaCrua[], malha: MateriaisMalha, colados: MateriaisColados): Group {
  const grupo = new Group();
  for (const p of pecas) {
    const g = new BufferGeometry();
    for (const a of p.atributos) g.setAttribute(a.nome, new Atributo(a.vetor, a.tamanho, a.normalizado));
    g.setIndex(new Atributo(p.indices, 1));
    const material = p.classe === 'letras' || p.classe === 'vitrine' || p.classe === 'janelas' ? colados[p.classe] : p.classe === 'folhagem' ? colados.folha : malha[p.classe];
    const o = new Mesh(g, material);
    [o.castShadow, o.receiveShadow] = p.sombra;
    o.renderOrder = p.ordem;
    if (!p.alcance) {
      grupo.add(o);
      continue;
    }
    g.computeBoundingSphere();
    const lod = new LOD();
    lod.position.copy(g.boundingSphere!.center);
    o.position.copy(lod.position).negate();
    grupo.add(lod.addLevel(o, 0).addLevel(new Group(), p.alcance));
  }
  return grupo;
}

export function chaoDasPecas(pecas: readonly PecaCrua[]): ChaoFisico {
  const chaos = pecas.filter((p) => p.classe === 'chao');
  const posicoes = new Float32Array(chaos.reduce((n, p) => n + p.atributos[0]!.vetor.length, 0));
  const indices = new Uint32Array(chaos.reduce((n, p) => n + p.indices.length, 0));
  let [v, k] = [0, 0];
  for (const p of chaos) {
    posicoes.set(p.atributos[0]!.vetor, v * 3);
    for (const i of p.indices) indices[k++] = i + v;
    v += p.atributos[0]!.vetor.length / 3;
  }
  return { posicoes, indices };
}

export interface MarcosDoBloco {
  pecas: PecaCrua[];
  /** Caixas e paredes nas coordenadas da cidade. */
  solidos: Solido[];
  paredes: Prisma[];
  /** Só na versão de perto: some ao chão da física. */
  chao: ChaoFisico;
  /** Bancos, degraus e cantos em que cabe gente, nas coordenadas da cidade. Só na versão de perto. */
  gente: PontoDeGente[];
}

const ALTURA_PAREDE = 9;

/**
 * Os pontos conhecidos com o centro no bloco (i, j). `chao` é a altura do terreno da cidade já com `acertoDosMarcos`,
 * nas coordenadas da cidade. Um marco passa da divisa: até 185 m do centro dele.
 */
export function erguerMarcos(i: number, j: number, tamanho: number, chao: Chao, simples: boolean): MarcosDoBloco {
  const [m, x] = [new Malha(), new Colados()];
  m.simples = simples;
  const solidos: Solido[] = [];
  const paredes: Prisma[] = [];
  const gente: PontoDeGente[] = [];
  const visto = chaoVisto(chao);
  for (const k of doBloco(i, j, tamanho)) {
    k.erguer({ m, x, chao: visto, solidos, gente, terra: (a, b) => !k.pisos.some((p) => dentro(p, a, b)) });
    for (const contorno of k.paredes) {
      const alturas = contorno.map(([a, b]) => chao(a, b));
      paredes.push({ contorno, base: Math.min(...alturas) - 0.5, topo: Math.max(...alturas) + ALTURA_PAREDE });
    }
  }
  const pecas = colher(m, x, i * tamanho, j * tamanho, simples);
  return { pecas, solidos, paredes, gente, chao: simples ? { posicoes: new Float32Array(), indices: new Uint32Array() } : chaoDasPecas(pecas) };
}

/** Sempre a mesma escolha para a mesma semente; os pesos imitam uma rua de comércio de cidade do interior. */
const sortear = (semente: number, lista: readonly (readonly [TipoComercio, number])[]): TipoComercio => {
  let r = ((Math.imul(semente ^ (semente >>> 7), 2654435761) >>> 0) / 4294967296) * lista.reduce((s, l) => s + l[1], 0);
  for (const [t, p] of lista) if ((r -= p) < 0) return t;
  return lista[0]![0];
};

const TERREAS = [['roupa', 5], ['lanchonete', 3], ['moveis', 3], ['padaria', 2], ['restaurante', 2], ['clinica', 2], ['farmacia', 1.5], ['banco', 0.7],
  ['salao', 2.5], ['celulares', 2], ['papelaria', 1.2], ['otica', 1.2], ['bar', 1.5], ['materiais', 1.5], ['petshop', 1.2], ['agropecuaria', 1.2], ['loterica', 0.8], ['academia', 0.8]] as const;
const LARGAS = [['oficina', 2.5], ['borracharia', 1.2], ['concessionaria', 1]] as const;

/** Frente e área (m, m²) a partir das quais o que ocupa muito chão fica com a cara dele, e o que se põe no lugar quando não cabe. */
const PEDE: Partial<Record<TipoComercio, readonly [frente: number, area: number, senao: TipoComercio]>> = {
  posto: [14, 200, 'oficina'], mercado: [12, 260, 'mercearia'], escola: [14, 220, 'escritorio'], hospital: [16, 450, 'clinica'], ginasio: [12, 300, 'academia'],
  concessionaria: [9, 120, 'loja'], oficina: [5, 60, 'loja'], estacionamento: [8, 70, 'loja'], igreja: [5, 50, 'loja'],
};

/** O ramo que o cadastro dá, se couber no contorno. Com três andares ou mais o que não é prédio vira a loja do térreo dele. */
function tipoConhecido(c: NonNullable<Predio['comercio']>, andares: number, largura: number, area: number): TipoComercio | null {
  if (c === 'galpao') return null;
  if (['apartamentos', 'escritorios', 'galeria', 'hotel'].includes(c)) return andares >= 3 ? c : 'galeria';
  const [frente, minima, senao] = PEDE[c] ?? [0, 0, c];
  return largura >= frente && area >= minima ? c : senao;
}

/** Que comércio erguer para um prédio do mapa; nulo deixa com as casas do cenário. */
export function tipoDoPredio(p: Pick<Predio, 'uso' | 'andares' | 'semente' | 'contorno' | 'frente' | 'comercio'>): TipoComercio | null {
  const area = areaDe(p.contorno);
  const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
  const largura = Math.hypot(b[0] - a[0], b[1] - a[1]);
  // estreito ou raso demais para uma frente de loja
  if (largura < 4 || area < 25) return null;
  if (p.comercio) return tipoConhecido(p.comercio, p.andares, largura, area);
  // lote vazio murado, que a cidade marca com um uso próprio: uma parte vira estacionamento, outra ganha propaganda
  if ((p.uso as string) === 'terreno') {
    const sorte = (Math.imul(p.semente ^ (p.semente >>> 9), 2246822519) >>> 0) / 4294967296;
    const funda = area / largura > 8.6;
    // no miolo o terreno rende mais como estacionamento por hora
    const miolo = Math.hypot(a[0], a[1]) < MIOLO;
    return sorte < (miolo ? 0.45 : 0.3) && largura > 9.5 && funda ? 'estacionamento' : sorte > (miolo ? 0.9 : 0.84) ? 'outdoor' : null;
  }
  const alto = p.andares >= 3;
  const lojas = () => sortear(p.semente, largura >= 9 && area >= 90 && p.andares === 1 ? [...TERREAS, ...LARGAS] : TERREAS);
  switch (p.uso) {
    case 'posto': return largura >= 14 && area >= 200 ? 'posto' : 'oficina';
    case 'mercado': return area >= 260 && largura >= 12 ? 'mercado' : alto ? 'galeria' : 'padaria';
    case 'farmacia': case 'restaurante': case 'banco': return alto ? 'galeria' : p.uso;
    case 'loja': case 'comercio': return alto ? 'galeria' : lojas();
    case 'predio': return alto ? sortear(p.semente, [['apartamentos', p.andares > 5 ? 5 : 2], ['galeria', p.andares > 8 ? 1 : 4], ['escritorios', 2.5]]) : p.andares === 2 ? 'galeria' : lojas();
    case 'hotel': return alto ? 'hotel' : 'galeria';
    case 'escritorio': return alto ? 'escritorios' : 'clinica';
    case 'saude': return area > 650 ? 'hospital' : alto ? 'escritorios' : 'clinica';
    case 'escola': return area > 220 && largura >= 14 ? 'escola' : 'clinica';
    case 'igreja': return 'igreja';
    case 'obra': return 'obra';
    case 'esporte': return area > 350 ? 'ginasio' : null;
    case 'galpao': return largura >= 8 && area < 900 ? 'oficina' : null;
    default: return null;
  }
}

/** Quantos andares tem o lote que cobre um ponto, que não seja `menos`: 0 é terreno vazio e -1 é não haver nenhum. */
export type AndaresDoVizinho = (x: number, z: number, menos: Predio) => number;

/** O que toda calçada do centro tem de largura. Só o primeiro metro, junto da parede, é das lojas. */
const CALCADA = 2;

/**
 * O lugar de um prédio do mapa. `borda` dá a distância até a beira de fora da calçada (`Chao.medir(x, z).borda`):
 * é dela que sai o espaço livre na frente, onde cabem pátio e vagas.
 */
export function lugarDoPredio(p: Predio, tipo: TipoComercio, chao: Chao, borda?: Chao, vizinho?: AndaresDoVizinho): Lugar {
  const c = p.contorno;
  const [a, b] = [c[p.frente]!, c[(p.frente + 1) % c.length]!];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const [ux, uz] = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  const livre = borda ? Math.min(...[0, 0.5, 1].map((k) => borda(a[0] + ux * l * k, a[1] + uz * l * k))) : 0;
  const recuo = Number.isFinite(livre) ? Math.min(14, Math.max(0, livre - 0.1)) : 0;
  // daqui para a rua o terreno mergulha por baixo da calçada: a altura vale até um palmo antes dela
  const limite = recuo - 0.25;
  return {
    tipo, contorno: c, frente: [a, b], andares: p.andares, semente: p.semente, recuo, calcada: CALCADA,
    // do prédio conhecido se sabe se há loja embaixo; dos outros, no centro, supõe-se que sim
    centro: !p.comercio && noCentro(a[0], a[1]), ...(p.nome !== undefined && { nome: p.nome }), ...(p.terreo && { terreo: p.terreo }), ...(p.divisas && { divisas: p.divisas }), ...(p.telhado && { telhado: p.telhado }), ...(p.andares >= ALTO && { pintura: pinturaDe(p) }),
    ...(borda && { borda: (s: number, d = 0) => borda(a[0] + ux * s - uz * d, a[1] + uz * s + ux * d) }),
    ...(vizinho && { vizinho: (s: number, d = 0) => vizinho(a[0] + ux * s - uz * d, a[1] + uz * s + ux * d, p) }),
    chao: (s, d = 0) => {
      const f = Math.min(d, limite);
      return chao(a[0] + ux * s - uz * f, a[1] + uz * s + ux * f) + 0.04;
    },
  };
}

/** Lado do quadradinho do terreno da cidade (`PASSO_TERRENO` em src/real/gerar.ts). */
const GRADE = 2;

/**
 * O terreno que se vê é uma malha de quadrados cortados ao meio, e na baixada ela passa por cima da altura exata.
 * Devolve a mais alta das duas, para nenhum pátio ficar com terra atravessando o piso.
 */
export function chaoVisto(chao: Chao): Chao {
  const nos = new Map<number, number>();
  const no = (i: number, j: number): number => {
    const k = (i + 50000) * 100003 + j;
    let h = nos.get(k);
    if (h === undefined) nos.set(k, (h = chao(i * GRADE, j * GRADE)));
    return h;
  };
  return (x, z) => {
    const [i, j] = [Math.floor(x / GRADE), Math.floor(z / GRADE)];
    const [u, v] = [x / GRADE - i, z / GRADE - j];
    const [b, c] = [no(i + 1, j), no(i, j + 1)];
    const malha = u + v <= 1 ? no(i, j) * (1 - u - v) + b * u + c * v : no(i + 1, j + 1) * (u + v - 1) + c * (1 - u) + b * (1 - v);
    return Math.max(chao(x, z), malha);
  };
}

export interface ComerciosDoBloco {
  pecas: PecaCrua[];
  /** Um por comércio erguido, nas coordenadas da cidade: nome, porta, vagas, paradas do posto e sólidos soltos. */
  feitos: (Erguido & { predio: Predio })[];
  /** O que fica para as casas do cenário. */
  resto: Predio[];
}

/** Só o raio X do comércio de um prédio; nulo se ele não vira comércio. */
export function radiografarComercio(m: Malha, p: Predio, chao: Chao, borda: Chao | undefined, vizinho?: AndaresDoVizinho): TipoComercio | null {
  const tipo = tipoDoPredio(p);
  if (tipo) erguerComercio(m, new Colados(), lugarDoPredio(p, tipo, chao, borda, vizinho));
  return tipo;
}

/** Os comércios de um bloco. Já deixa de fora o que está no lugar de um marco. */
export function erguerComercios(predios: readonly Predio[], x0: number, z0: number, chao: Chao, borda: Chao | undefined, simples: boolean, vizinho?: AndaresDoVizinho): ComerciosDoBloco {
  const [m, x] = [new Malha(), new Colados()];
  m.simples = simples;
  const visto = chaoVisto(chao);
  const feitos: ComerciosDoBloco['feitos'] = [];
  const resto: Predio[] = [];
  for (const p of predios) {
    if (naVagaDeMarco(p)) continue;
    const tipo = tipoDoPredio(p);
    if (tipo) feitos.push({ ...erguerComercio(m, x, lugarDoPredio(p, tipo, visto, borda, vizinho)), predio: p });
    else resto.push(p);
  }
  return { pecas: colher(m, x, x0, z0, simples), feitos, resto };
}
