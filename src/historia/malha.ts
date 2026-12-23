import type { ConsultaCidade } from '../real/consulta';
import type { Bloco, Cruzamento, Estacao, PecaVia } from '../real/formato';
import { HoraDaGuia } from '../real/hora-da-guia';
import { INVENTADOS } from '../real/lotes-inventados';
import type { Ruas as Grafo, NoDaRua, PontoDaCidade, ViaDoGrafo } from '../real/ruas';
import { CidadeDaHistoria, type Lotes, type MapaDaHistoria } from './lugares';

/** Uma rua reta ganha uma estação a cada tantos metros, e a quina vira uma curva deste tamanho para cada lado. */
const [PASSO, QUINA] = [25, 2.5];
/** O começo e o fim medidos numa quadra batem com os do grafo até esta diferença, em metros. */
const FOLGA = 1.5;

/** O eixo de boca a boca, com o rumo de cada estação. `s` conta desde o nó, como nas peças medidas. */
function estacoesDe({ pontos, comprimento, boca }: ViaDoGrafo, altura: (x: number, z: number) => number): Estacao[] {
  const [de, ate] = [boca[0], Math.max(boca[0] + 0.5, comprimento - boca[1])];
  const saida: Estacao[] = [];
  const trechos = pontos.slice(1).map(([x, z], k) => {
    const [px, pz] = pontos[k]!;
    return { px, pz, dx: x - px, dz: z - pz, l: Math.hypot(x - px, z - pz), rumo: Math.atan2(x - px, z - pz) };
  }).filter((t) => t.l > 0.01);
  let antes = 0;
  trechos.forEach((t, k) => {
    const seguinte = trechos[k + 1];
    const quina = Math.min(QUINA, t.l / 3);
    const n = Math.max(1, Math.ceil(t.l / PASSO));
    const por = (m: number, rumo = t.rumo) => {
      const s = antes + m;
      if (s < de - 1e-6 || s > ate + 1e-6 || s - (saida.at(-1)?.s ?? -1) < 0.02) return;
      const [x, z] = [t.px + (t.dx * m) / t.l, t.pz + (t.dz * m) / t.l];
      saida.push({ x, z, y: altura(x, z), rumo, s });
    };
    const marcos = [k ? quina : 0, de - antes, ...Array.from({ length: n - 1 }, (_, i) => ((i + 1) * t.l) / n), ate - antes, seguinte ? t.l - quina : t.l];
    for (const m of marcos.filter((v) => v >= 0 && v <= t.l).sort((a, b) => a - b)) por(m);
    // na quina, o rumo do meio do giro
    if (seguinte) por(t.l, t.rumo + Math.atan2(Math.sin(seguinte.rumo - t.rumo), Math.cos(seguinte.rumo - t.rumo)) / 2);
    antes += t.l;
  });
  // uma ruela menor que as duas bocas dela
  const u = saida.at(-1) ?? { x: pontos[0]![0], z: pontos[0]![1], y: altura(...pontos[0]!), rumo: trechos[0]?.rumo ?? 0, s: de };
  return saida.length > 1 ? saida : [u, { ...u, x: u.x + Math.sin(u.rumo) * 0.5, z: u.z + Math.cos(u.rumo) * 0.5, s: u.s + 0.5 }];
}

/** A cidade toda como a história a vê: as ruas do grafo, que vem num arquivo só, e os prédios da janela que anda com quem joga. */
class CidadeInteira implements MapaDaHistoria {
  readonly vias: PecaVia[];
  readonly cruzamentos: Cruzamento[];
  readonly pontos: readonly PontoDaCidade[];
  readonly lotes: Lotes;

  constructor(grafo: Grafo, private readonly consulta: ConsultaCidade) {
    const { altura } = consulta.relevo;
    const naEsquina = (n: NoDaRua) => n.vias.length > 1;
    // o grafo vem do mapa, e não sabe dos lotes que viraram posto e mercado
    this.pontos = [...INVENTADOS.map(({ uso, x, z }) => ({ uso, porRegra: true, x, z })), ...grafo.pontos];
    this.lotes = consulta.lotes;
    this.vias = grafo.vias.map((v): PecaVia => ({
      trecho: v.trecho, tipo: v.tipo, g: v.g, calcada: v.calcada, maoUnica: v.maoUnica, faixas: v.faixas, piso: v.terra ? 'terra' : 'asfalto', nome: v.nome, ...(v.rotatoria && { rotatoria: true as const }),
      estacoes: estacoesDe(v, altura), rebaixos: v.entradas, livres: [], defeitos: [],
      pontas: [v.a, v.b].map((n, k) => ({ cruzamento: naEsquina(grafo.nos[n]!), faixaPedestre: v.faixa[k]!, linhaPare: v.cede[k]! && grafo.nos[n]!.tipo !== 2, cede: v.cede[k]! && grafo.nos[n]!.tipo === 2 })) as PecaVia['pontas'],
    }));
    this.cruzamentos = grafo.nos.flatMap((n, no) => (!naEsquina(n) ? [] : [{
      x: n.x, y: altura(n.x, n.z), z: n.z, semaforo: n.tipo === 1, no, tipo: n.tipo, ...(n.raio && { raio: n.raio, ilha: n.ilha }),
      bracos: n.vias.flatMap((t) => {
        const [g, v] = [grafo.vias[t]!, this.vias[t]!];
        return ([0, 1] as const).filter((p) => (p ? g.b : g.a) === no).map((ponta) => ({ tipo: v.tipo, g: v.g, calcada: v.calcada, maoUnica: v.maoUnica, faixas: v.faixas, piso: v.piso, nome: v.nome, estacao: ponta ? v.estacoes.at(-1)! : v.estacoes[0]!, sai: ponta === 0, rampa: 0, trecho: t, ponta }));
      }),
    }]));
  }

  prediosPerto = (x: number, z: number, raio: number) => this.consulta.prediosPerto(x, z, raio);

  /** Os mesmos da cidade, com quem para ali por causa do prédio da frente: ninguém marca encontro na vaga da missa das sete. */
  parados(via: PecaVia) {
    const [a, m, b] = [via.estacoes[0]!, via.estacoes[via.estacoes.length >> 1]!, via.estacoes.at(-1)!];
    const raio = Math.max(m.s - a.s, b.s - m.s) + via.g + 20;
    return new HoraDaGuia(this.prediosPerto(m.x, m.z, raio)).parados(via);
  }
}

/**
 * Abre a cidade inteira para a história. O grafo é redondo no meio metro: quando os blocos de uma quadra chegam, ela passa
 * a valer pela forma medida, que é a mesma do asfalto e dos carros parados.
 */
export function cidadeInteira(grafo: Grafo, consulta: ConsultaCidade): CidadeDaHistoria {
  const cidade = new CidadeDaHistoria(new CidadeInteira(grafo, consulta));
  const chegando = new Map<number, PecaVia[]>();
  const feitas = new Set<number>();
  const afinar = (blocos: readonly Bloco[]) => {
    const mexidas = new Set<number>();
    for (const via of blocos.flatMap((b) => b.vias)) {
      if (feitas.has(via.trecho)) continue;
      const l = chegando.get(via.trecho);
      if (!l) chegando.set(via.trecho, [via]);
      else if (!l.some((v) => v.estacoes[0]!.s === via.estacoes[0]!.s)) l.push(via);
      mexidas.add(via.trecho);
    }
    for (const t of mexidas) {
      const g = grafo.vias[t];
      const l = chegando.get(t)!.sort((a, b) => a.estacoes[0]!.s - b.estacoes[0]!.s);
      const pontas = l.map(({ estacoes: e }) => [e[0]!.s, e.at(-1)!.s] as const);
      if (!g || pontas[0]![0] > g.boca[0] + FOLGA || pontas.at(-1)![1] < g.comprimento - g.boca[1] - FOLGA || pontas.some(([s], k) => k > 0 && Math.abs(s - pontas[k - 1]![1]) > 0.05)) continue;
      cidade.afinar(t, l);
      feitas.add(t);
      chegando.delete(t);
    }
  };
  afinar(consulta.blocosProntos);
  const { aoTrocarBlocos } = consulta;
  consulta.aoTrocarBlocos = (entrou, saiu) => {
    aoTrocarBlocos(entrou, saiu);
    afinar(entrou);
  };
  return cidade;
}
