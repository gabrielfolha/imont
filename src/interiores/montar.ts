import type { BufferAttribute, Material, Mesh, Vector4 } from 'three';
import { ambientar, salaEm } from '../casa/claridade';
import { Desenho, acabar, desenharFolha } from '../casa/desenho';
import type { Andar, Parede, Planta, Vao } from '../casa/formato';
import { type Folha, construir, dimensoes } from '../casa/obra';
import type { Classe } from '../cenario/camadas';
import { acabamento } from '../cenario/camadas';
import { Malha, type MateriaisMalha } from '../cenario/malha';
import { type Quat, type V3, girar } from '../fisica/matematica';
import type { Lugar3D } from '../mapa/pedaco';
import { levar } from '../mapa/pedaco';
import { numeroDaJanela } from '../noite/janelas';
import type { MalhaCrua } from '../real/fachadas';
import type { Unidade } from './casco';
import './moveis';
import { type Feitio, type Interno, type Miolo, planejar } from './planta';

/*
 * Um interior pronto para a tela e para a física, só com números: é feito no obreiro, e a linha principal só o entrega à placa
 * de vídeo. Tudo no quadro da porta, como a planta.
 */

/** As tabelas do material têm tamanho fixo: assim um programa só serve a todos os interiores. */
export const TABELAS = { salas: 48, janelas: 64, pes: 112, furos: 16 } as const;

export interface FolhaPronta {
  folha: Folha;
  malhas: MalhaCrua[];
  /** A da rua: fechada, quem aparece é a porta da fachada. */
  entrada: boolean;
  /** A de vidro da rua: quantos metros ela corre ao abrir, e para que lado. */
  corre: number;
}

export interface LuzPronta {
  salas: Float32Array;
  alturas: Float32Array;
  janelas: Float32Array;
  pes: Float32Array;
  lampadas: { sala: number; nome: string; ar: number; p: V3; comJanela: boolean; /** O número de cada janela do cômodo, de 0 a 1, que diz a que horas a luz dela acende. */ numeros: number[] }[];
}

export interface Montagem {
  id: string;
  nivel: number;
  lugar: Lugar3D;
  feitio: Feitio;
  ramo: string;
  malhas: MalhaCrua[];
  chao: { posicoes: Float32Array; indices: Uint32Array };
  /** Paredes, vidros, móveis e guardas numa malha só. */
  solido: { posicoes: Float32Array; indices: Uint32Array };
  /** As caixas a prumo, em meio e meias medidas: por elas a porta sabe para que lado abre. */
  caixas: Float32Array;
  folhas: FolhaPronta[];
  luz: LuzPronta;
  /** Cômodos na ordem dos números: x0, z0, x1, z1, piso e pé-direito. */
  comodos: { nome: string; area: readonly [number, number, number, number]; y: number; pe: number }[];
  furos: { miolos: Miolo[]; porta: Miolo | null };
  entrada: Interno['entrada'];
  elevador: Interno['elevador'];
  gente: Interno['gente'];
  semente: number;
  /** Do piso ao teto do último andar. */
  alto: number;
}

const ETIQUETAS = new Proxy({} as MateriaisMalha, { get: (_, classe) => ({ name: classe }) as unknown as Material });
/** Estas classes usam um material só debaixo de teto, e viram uma malha só. */
const PAREDE = new Set<Classe>(['grosso', 'miudo', 'chao']);

function crua(m: Malha, como?: Classe): MalhaCrua[] {
  const partes: { classe: Classe; g: { attributes: Record<string, BufferAttribute>; index: BufferAttribute } }[] = [];
  m.montar(ETIQUETAS).traverse((o) => {
    const { isMesh, geometry, material } = o as Mesh;
    if (!isMesh) return;
    const classe = (material as Material).name as Classe;
    partes.push({ classe: como ?? (PAREDE.has(classe) ? 'grosso' : classe), g: geometry as unknown as (typeof partes)[number]['g'] });
  });
  return [...new Set(partes.map((p) => p.classe))].map((classe): MalhaCrua => {
    const dela = partes.filter((p) => p.classe === classe).map((p) => p.g);
    const total = dela.reduce((s, g) => s + g.attributes.position!.count, 0);
    const atributos = Object.entries(dela[0]!.attributes).map(([nome, a]) => {
      const vetor = new (a.array.constructor as new (n: number) => Float32Array)(total * a.itemSize);
      let n = 0;
      for (const g of dela) {
        vetor.set(g.attributes[nome]!.array as Float32Array, n);
        n += g.attributes[nome]!.array.length;
      }
      return { nome, vetor, tamanho: a.itemSize, normalizado: a.normalized };
    });
    const quantos = dela.reduce((s, g) => s + g.index.count, 0);
    const indices = total < 65536 ? new Uint16Array(quantos) : new Uint32Array(quantos);
    let [n, v] = [0, 0];
    for (const g of dela) {
      for (const i of g.index.array) indices[n++] = i + v;
      v += g.attributes.position!.count;
    }
    return { classe, atributos, indices };
  });
}

/** Tudo num pedaço só da malha, por grande que seja o prédio. */
const folhaDePapel = (classe?: Classe): Malha => {
  const m = new Malha(false, 1e6);
  if (classe) m.classe = classe;
  return m;
};

const FACES = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]] as const;

/** Muitas caixas numa malha de triângulos. */
class Caixote {
  private readonly p: number[] = [];
  private readonly i: number[] = [];

  por([cx, cy, cz]: V3, [mx, my, mz]: V3, rot: Quat): void {
    const n = this.p.length / 3;
    for (const x of [-mx, mx]) for (const y of [-my, my]) for (const z of [-mz, mz]) {
      const [a, b, c] = girar(rot, [x, y, z]);
      this.p.push(cx + a, cy + b, cz + c);
    }
    for (const [a, b, c, d] of FACES) this.i.push(n + a, n + b, n + c, n + a, n + c, n + d);
  }

  get malha(): Montagem['solido'] {
    return { posicoes: Float32Array.from(this.p), indices: Uint32Array.from(this.i) };
  }
}

const emX = (w: Parede): boolean => Math.abs(w.linha[1] - w.linha[3]) < 1e-3;

/** O caixilho das janelas visto de dentro, e o vidro das vitrines sem travessa no meio. */
function caixilhos(m: Malha, planta: Planta, vitrines: ReadonlySet<Vao>, n: (x: number, y: number, z: number) => number): void {
  const a = acabar(planta, 'esquadria');
  for (const andar of planta.andares) for (const w of andar.paredes) for (const v of w.vaos ?? []) {
    if (v.tipo !== 'janela' && v.tipo !== 'basculante') continue;
    const x = emX(w);
    const [meio, t] = [(v.de + v.ate) / 2, x ? w.linha[1] : w.linha[0]];
    const [y0, y1, l] = [andar.y + (v.base ?? 0), andar.y + v.topo, (v.ate - v.de) / 2];
    const sala = Math.min(...[-1, 1].map((s) => n(x ? meio : t + s * (w.grossura / 2 + 0.05), y0 + 0.1, x ? t + s * (w.grossura / 2 + 0.05) : meio)));
    m.em(x ? { x: meio, z: t, dx: 1, dz: 0 } : { x: t, z: meio, dx: 0, dz: 1 }, () => m.com({ classe: 'miudo', solo: andar.y, semente: sala }, () => {
      const [e, f] = [0.04, 0.03];
      m.caixa(-l, -l + e, y0, y1, -f, f, a, 'ftd');
      m.caixa(l - e, l, y0, y1, -f, f, a, 'fte');
      m.caixa(-l + e, l - e, y1 - e, y1, -f, f, a, 'ftb');
      m.caixa(-l + e, l - e, y0, y0 + e, -f, f, a, 'ftc');
      const folhas = vitrines.has(v) ? Math.round((2 * l) / 1.6) : v.tipo === 'janela' ? 2 : 1;
      for (let k = 1; k < folhas; k++) m.caixa(-l + (2 * l * k) / folhas - 0.02, -l + (2 * l * k) / folhas + 0.02, y0 + e, y1 - e, -0.02, 0.02, a, 'fted');
      if (v.tipo === 'basculante') for (const k of [1, 2]) m.caixa(-l + e, l - e, y0 + ((y1 - y0) * k) / 3 - 0.01, y0 + ((y1 - y0) * k) / 3 + 0.01, -0.02, 0.02, a, 'ftcb');
    }));
  }
}

/** O batente da porta da rua, da linha da folha até a face de fora, e a soleira de pedra. */
function batente(m: Malha, planta: Planta, { tipo, meia, topo, z, grossura }: Interno['entrada'], rua: number): void {
  const a = acabar(planta, tipo === 'porta' ? 'cedro' : tipo === 'vazio' ? 'fora' : 'esquadria');
  const [z0, z1] = [z, Math.min(-0.004, z + grossura / 2)];
  m.com({ classe: 'miudo', solo: 0, semente: rua }, () => {
    m.caixa(-meia, -meia + 0.035, 0, topo, z0, z1, a, 'fd');
    m.caixa(meia - 0.035, meia, 0, topo, z0, z1, a, 'fe');
    m.caixa(-meia, meia, topo - 0.035, topo, z0, z1, a, 'fb');
    m.caixa(-meia, meia, -0.03, 0.004, z0, 0.02, acabamento('concreto', '#b9b4a8', { sujeira: 0.3 }), 'fc');
  });
}

/** A porta de enrolar da loja, fechada: ripas de aço que sobem para dentro da caixa. A origem fica no pé, no meio do vão. */
function deEnrolar(m: Malha, meia: number, alto: number, [dentro, rua]: readonly [number, number]): void {
  const aco = acabamento('liso', '#aeb2b3', { aspereza: 0.5, sujeira: 0.2 });
  for (const z of [-1, 1] as const) m.com({ semente: z > 0 ? rua : dentro }, () => {
    for (let y = 0; y < alto - 0.02; y += 0.11) m.caixa(-meia, meia, y, Math.min(alto, y + 0.095), -0.018, 0.018, aco, z > 0 ? 'fcb' : 't');
    m.caixa(-meia, meia, 0, 0.07, -0.028, 0.028, aco, z > 0 ? 'fcb' : 't');
    m.caixa(-0.07, 0.07, 0.03, 0.05, z > 0 ? 0.028 : -0.05, z > 0 ? 0.05 : -0.028, acabamento('liso', '#5d6163', { metal: true, aspereza: 0.5 }), 'ftecdb');
  });
}

const vetor = (l: readonly Vector4[], total: number, resto: readonly [number, number, number, number]): Float32Array => {
  const v = new Float32Array(total * 4);
  for (let i = 0; i < total; i++) v.set(l[i]?.toArray() ?? resto, i * 4);
  return v;
};

/** Que janelas dão luz a cada cômodo, e a que horas alguém acende a lâmpada atrás delas. */
function iluminacao(planta: Planta, lampadas: ReturnType<typeof construir>['lampadas'], lugar: Lugar3D): LuzPronta {
  const a = ambientar(planta);
  const de = planta.andares;
  // a conta da casa do personagem só distingue dois andares pela altura; aqui o pé do móvel vai cem metros à frente por metro de piso
  for (const p of a.pes) {
    const n = Math.round(p.y / 100);
    p.y += (de[n]?.y ?? 0) * 100 - n * 100;
  }
  const [salas, janelas] = [a.salas.slice(0, TABELAS.salas), a.janelas.slice(0, TABELAS.janelas)];
  const numeros = new Map<number, number[]>();
  for (let i = 0; i < janelas.length; i += 2) {
    const [j, k] = [janelas[i]!, janelas[i + 1]!];
    // da rua, a parede corre para a direita com o prédio às costas
    const noMapa = (x: number, z: number): readonly [number, number] => {
      const [px, , pz] = levar(lugar, [j.x - k.w * x - k.z * z, 0, j.z + k.z * x - k.w * z]);
      return [px, pz];
    };
    numeros.set(j.w, [...(numeros.get(j.w) ?? []), numeroDaJanela(noMapa, 0, lugar.y + j.y)]);
  }
  return {
    salas: vetor(salas, TABELAS.salas, [-50, -50, 50, 50]), alturas: vetor(a.alturas.slice(0, TABELAS.salas), TABELAS.salas, [-50, 50, -2, 0]),
    janelas: vetor(janelas, TABELAS.janelas, [0, 0, 0, -9]), pes: vetor(a.pes.slice(0, TABELAS.pes), TABELAS.pes, [0, -5e4, 0, 0]),
    lampadas: lampadas.filter((l) => l.sala < TABELAS.salas - 1).map(({ sala, nome, p }) => {
      const ar = a.alturas[sala]!.z;
      return { sala, nome, ar, p, comJanela: numeros.has(ar), numeros: (numeros.get(ar) ?? []).map((n) => n / 251) };
    }),
  };
}

const daPorta = ({ entrada: { meia, topo, z, grossura }, feitio }: Interno, recuo: number): Miolo | null => (topo ? [-meia, -0.04, Math.min(z - grossura / 2, -recuo - 0.12) - 0.05, meia, topo, feitio === 'obra' || feitio === 'nave' ? 0.3 : 0.03] : null);

/** Quanto cada meia porta de vidro corre: para dentro da parede do lado dela ou, com o prédio acabando ali, as duas para o mesmo lado. */
function paraOsLados(planta: Planta, { de, ate }: Vao, z: number): [number, number] {
  const nela = planta.andares[0]!.paredes.filter((w) => emX(w) && Math.abs(w.linha[1] - z) < 0.01);
  const [esquerda, direita] = [de - Math.min(...nela.map((w) => w.linha[0])), Math.max(...nela.map((w) => w.linha[2])) - ate];
  const l = (ate - de) / 2;
  if (Math.min(esquerda, direita) > l) return [0.04 - l, l - 0.04];
  // sem parede dos dois lados, uma se esconde atrás da outra, do lado em que cabe mais
  const vai = Math.max(0, Math.min(l - 0.04, Math.max(esquerda, direita)));
  return esquerda > direita ? [-vai, -l - vai] : [l + vai, vai];
}

/** O interior inteiro, ou a frase de quem ficou trancado. */
export function montarInterior(id: string, k: Unidade, nivel: number): Montagem | string {
  const q = planejar(k, nivel);
  if (typeof q === 'string') return q;
  const { planta, entrada, feitio } = q;
  const comodos = planta.andares.flatMap((a) => a.comodos.map((c) => ({ nome: c.nome, area: [...c.area] as [number, number, number, number], y: a.y, pe: a.pe })));
  if (comodos.length > TABELAS.salas - 1) return 'grande demais';
  // a porta de vidro da entrada é de duas folhas, que se abrem para os lados: na parede fica só o vão
  const deVidro = planta.andares[0]!.paredes.flatMap((w) => w.vaos ?? []).find((v) => v.tipo === 'correr');
  const vazada: Planta = deVidro ? { ...planta, andares: planta.andares.map((a, n) => (n ? a : { ...a, paredes: a.paredes.map((w) => (w.vaos?.includes(deVidro) ? { ...w, vaos: w.vaos.map((v) => (v === deVidro ? { ...v, tipo: 'vazio' as const } : v)) } : w)) })) } : planta;
  const obra = construir(vazada);
  const lidas = [...obra.folhas];
  const correm = new Map<Folha, number>();
  if (deVidro) for (const [n, corre] of paraOsLados(planta, deVidro, entrada.z).entries()) {
    const l = (deVidro.ate - deVidro.de) / 2;
    const folha: Folha = { tipo: 'correr', emX: true, s0: deVidro.de + n * l, s1: deVidro.de + (n + 1) * l, y: 0, alto: deVidro.topo, meio: entrada.z, presa: 0, tinta: 'esquadria' };
    lidas.push(folha);
    correm.set(folha, corre);
  }
  const rua = comodos.length;
  const naSala = (x: number, y: number, z: number) => salaEm(planta, x, y, z);

  // ---- o desenho
  const [dentro, vidro, lixo] = [folhaDePapel(), folhaDePapel('longe'), folhaDePapel()];
  const desenho = new Desenho(vazada, { fora: lixo, abrigo: lixo, foraVidro: lixo, longe: lixo });
  for (const passo of desenho.passos({ perto: lixo, dentro, dentroVidro: vidro })) void passo;
  caixilhos(dentro, planta, q.vitrines, naSala);
  const deEntrar = entrada.topo > 0;
  if (deEntrar) batente(dentro, planta, entrada, rua);

  // ---- as folhas
  const folhas = lidas.map((folha): FolhaPronta => {
    const [m, v] = [folhaDePapel(), folhaDePapel('longe')];
    const s = (folha.s0 + folha.s1) / 2;
    const { emX: x, meio, y } = folha;
    // o z da folha fechada, no quadro da porta: a dobradiça pode ficar de qualquer lado, e a troca é só de luz
    const lado = (d: number) => naSala(x ? s : meio + d, y + 1, x ? meio + d : s);
    desenharFolha(m, v, planta, folha, [lado(0.3), lado(-0.3)]);
    return { folha, malhas: [...crua(m), ...crua(v)], entrada: deEntrar && x && Math.abs(meio - entrada.z) < 0.01 && Math.abs(s) < entrada.meia, corre: correm.get(folha) ?? 0 };
  });
  if (entrada.tipo === 'aco') {
    const m = folhaDePapel();
    const alto = entrada.topo;
    deEnrolar(m, entrada.meia, alto, [naSala(0, 1, entrada.z - entrada.grossura / 2 - 0.3), rua]);
    folhas.push({ folha: { tipo: 'porta', emX: true, s0: -entrada.meia, s1: entrada.meia, y: 0, alto, meio: entrada.z, presa: 0, tinta: 'aco' }, malhas: crua(m), entrada: true, corre: 0 });
  }

  // ---- o que segura
  // o chão liso do lote e o motor do portão são da casa do personagem: aqui não há lote
  const corpos = obra.corpos.slice(0, -1);
  const solido = new Caixote();
  const retas: number[] = [];
  // o armário da parede não atrapalha ninguém, mas a câmera não entra nele
  for (const a of planta.andares) for (const m of a.moveis) if (m.tipo === 'aereo' || m.tipo === 'coifa') {
    const { l, f, a: alto, y } = dimensoes(m);
    const [hx, hz] = (m.giro ?? 0) % 2 ? [f / 2, l / 2] : [l / 2, f / 2];
    solido.por([m.x, a.y + y + alto / 2, m.z], [hx, alto / 2, hz], [0, 0, 0, 1]);
  }
  for (const { forma, pos, rot } of corpos) {
    if (forma.tipo !== 'caixa') continue;
    solido.por(pos, forma.meia, rot);
    if (Math.abs(rot[3]) > 0.999) retas.push(...pos, ...forma.meia);
  }
  const chao = { posicoes: obra.chao.posicoes, indices: obra.chao.indices.slice(36) };

  // ---- o que se tira do prédio visto da rua
  const daVitrine = (andar: Andar, w: Parede, v: Vao): Miolo => {
    const [x, g] = [emX(w), w.grossura / 2 + 0.05];
    const [y0, y1] = [andar.y + (v.base ?? 0) - 0.01, andar.y + v.topo + 0.01];
    return x ? [v.de, y0, w.linha[1] - g, v.ate, y1, w.linha[1] + g] : [w.linha[0] - g, y0, v.de, w.linha[0] + g, y1, v.ate];
  };
  const tamanho = (m: Miolo) => (m[3] - m[0]) * (m[4] - m[1]) * (m[5] - m[2]);
  const vitrines = planta.andares.flatMap((a) => a.paredes.flatMap((w) => (w.vaos ?? []).filter((v) => q.vitrines.has(v)).map((v) => daVitrine(a, w, v)))).sort((a, b) => tamanho(b) - tamanho(a));
  return {
    id, nivel, lugar: k.lugar, feitio, ramo: q.ramo, malhas: [...crua(dentro), ...crua(vidro)], chao, solido: solido.malha, caixas: Float32Array.from(retas), folhas,
    luz: iluminacao(planta, obra.lampadas, k.lugar), comodos, furos: { miolos: [...q.miolos, ...vitrines].slice(0, TABELAS.furos - 1), porta: daPorta(q, k.porta.recuo) },
    entrada, elevador: q.elevador, gente: q.gente, semente: k.semente, alto: Math.max(...planta.andares.map((a) => a.y + a.pe)),
  };
}

/** Os vetores que atravessam sem cópia. */
export const vetoresDe = (m: Montagem): ArrayBufferLike[] => [
  ...[...m.malhas, ...m.folhas.flatMap((f) => f.malhas)].flatMap((x) => [...x.atributos.map((a) => a.vetor.buffer), x.indices.buffer]),
  m.chao.posicoes.buffer, m.chao.indices.buffer, m.solido.posicoes.buffer, m.solido.indices.buffer, m.caixas.buffer, m.luz.salas.buffer, m.luz.alturas.buffer, m.luz.janelas.buffer, m.luz.pes.buffer,
];
