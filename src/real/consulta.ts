import type { Piso } from '../fisica/pisos';
import { emPisoDeMarco } from '../marcos/bloco';
import { alturaNoCruzamento } from './cruzamentos';
import { type Bloco, type Cruzamento, type Indice, type PecaVia, type Predio, chaveBloco, lerBloco } from './formato';
import { SARJETA } from './perfil';
import { Relevo } from './relevo';
import { Chao, eixosDe } from './terreno';
import { Pista } from './vias';

/*
 * COMO PERGUNTAR COISAS À CIDADE (para missões, comércios, pedestres e o que mais precisar)
 *
 *   const cidade = await carregarCidade(new URL('cidade/', document.baseURI).href, { x, z });   // no navegador
 *   cidade.seguir(x, z)        de tempos em tempos, com o lugar de quem joga: a janela anda junto (veja abaixo)
 *   const cidade = new ConsultaCidade(indice, relevo, blocos);                          // em teste: veja testes/apoio-real.ts
 *
 *   cidade.altura(x, z)        altura do chão em metros (asfalto com buraco e lombada, calçada ou terreno); some `cidade.altitude0` para ter metros acima do mar
 *   cidade.piso(x, z)          nome do piso para a física (src/fisica/pisos.ts)
 *   cidade.ruaPerto(x, z)      a rua mais perto: nome, tipo, distância ao eixo, lado, rumo do eixo, se é mão única e a peça inteira
 *   cidade.sentidoEm(x, z)     o rumo em que se deve andar ali: o da mão única ou, em mão dupla, o da pista da direita
 *   cidade.prediosPerto(x, z, raio)   contornos de prédio com uso, andares, frente e altura do chão na frente
 *   cidade.lotes               os lotes reservados por regra (restaurante, casa): pose do meio da frente e medidas
 *   cidade.portao(predio)      onde fica o portão de um prédio (meio da frente), para chegar a pé
 *   cidade.cruzamentos         todos os cruzamentos (com semáforo ou não) e os braços de cada um
 *   cidade.vias                todas as peças de rua; `trecho` junta as peças de um mesmo quarteirão
 *
 * Convenção: metros, Y para cima, leste = +X, norte = -Z; rumo 0 olha para +Z e cresce para +X (a esquerda de quem dirige).
 * Tudo aqui é conta pura (sem tela nem física): serve em teste, em worker e no jogo.
 *
 * A CIDADE INTEIRA NÃO CABE NA MEMÓRIA DE UMA VEZ: a consulta guarda só uma JANELA de blocos em volta de um ponto.
 *   cidade.seguir(x, z)             baixa os blocos a menos de `cidade.raio` metros (500 por padrão) e solta os que ficaram longe
 *   cidade.aoTrocarBlocos = (entrou, saiu) => ...   avisa quando a janela muda, com os blocos já lidos
 *   cidade.blocosProntos            os blocos da janela agora
 *   await cidade.garantir(x, z, raio)   baixa os blocos de outro lugar (um destino de missão) e os segura na janela
 * `altura` responde em qualquer lugar (fora da janela, só o relevo); `ruaPerto`, `prediosPerto`, `vias`, `cruzamentos` e
 * `predios` valem dentro da janela e MUDAM quando ela anda: não guarde essas listas, peça de novo.
 * Para a cidade toda de uma vez (rota, mapa, escolher um lugar longe) use o grafo de ruas: src/real/ruas.ts.
 */

export interface RuaPerto {
  via: PecaVia;
  nome: string;
  /** Distância ao eixo, em metros. */
  distancia: number;
  /** 1: o ponto está à esquerda de quem segue as estações; -1: à direita. */
  lado: 1 | -1;
  /** Rumo do eixo ali, no sentido das estações (o da mão única). */
  rumo: number;
  /** Distância percorrida no trecho e ponto do eixo mais perto. */
  s: number;
  x: number;
  y: number;
  z: number;
  /** Em cima do asfalto, da calçada ou fora da rua. */
  onde: 'pista' | 'calcada' | 'fora';
}

const CELULA = 50;
const PISO_DA_VIA = { asfalto: 'asfaltoGasto', paralelepipedo: 'paralelepipedo', bloquete: 'paralelepipedo', terra: 'terra' } as const satisfies Record<string, Piso>;

export class ConsultaCidade {
  /** As peças de rua, os cruzamentos e os prédios da janela. Mudam quando ela anda. */
  vias: PecaVia[] = [];
  cruzamentos: Cruzamento[] = [];
  predios: Predio[] = [];
  /** Altitude do zero do jogo, em metros acima do mar. */
  readonly altitude0: number;
  /** Raio da janela que `seguir` mantém, em metros. */
  raio = 500;
  /** Chamado quando a janela muda, com os blocos que entraram e os que saíram, já lidos. */
  aoTrocarBlocos: (entrou: Bloco[], saiu: Bloco[]) => void = () => undefined;
  private chao!: Chao;
  private gradeVias = new Map<string, PecaVia[]>();
  private gradePredios = new Map<string, Predio[]>();
  private pistas = new Map<PecaVia, Pista>();
  private readonly janela = new Map<string, Bloco>();
  private readonly gravados: Set<string>;
  /** Blocos que alguém pediu com `garantir`: ficam mesmo longe de quem joga (os últimos, para a memória não crescer). */
  private presos: string[] = [];
  private pedindo = '';
  /** De onde baixar os blocos; sem isto (em teste) a janela é a que foi dada e não anda. */
  base: string | null = null;

  constructor(readonly indice: Indice, readonly relevo: Relevo, blocos: Iterable<Bloco> = []) {
    this.altitude0 = relevo.base;
    this.gravados = new Set(indice.blocos);
    for (const b of blocos) this.janela.set(chaveBloco(b.i, b.j), b);
    this.refazer();
  }

  get blocosProntos(): Bloco[] {
    return [...this.janela.values()];
  }

  /** Refaz as listas e as grades de busca com os blocos da janela. */
  private refazer(): void {
    const lista = [...this.janela.values()];
    this.vias = lista.flatMap((b) => b.vias);
    this.cruzamentos = lista.flatMap((b) => b.cruzamentos);
    this.predios = lista.flatMap((b) => b.predios);
    this.chao = new Chao(this.relevo.altura, eixosDe(lista), Object.values(this.indice.lotes ?? {}));
    this.gradeVias = new Map();
    this.gradePredios = new Map();
    this.pistas = new Map();
    const por = <T>(grade: Map<string, T[]>, item: T, xs: number[], zs: number[], folga: number) => {
      for (let j = Math.floor((Math.min(...zs) - folga) / CELULA); j <= Math.floor((Math.max(...zs) + folga) / CELULA); j++) {
        for (let i = Math.floor((Math.min(...xs) - folga) / CELULA); i <= Math.floor((Math.max(...xs) + folga) / CELULA); i++) {
          const k = `${i},${j}`;
          const l = grade.get(k);
          if (l) l.push(item);
          else grade.set(k, [item]);
        }
      }
    };
    for (const v of this.vias) por(this.gradeVias, v, v.estacoes.map((e) => e.x), v.estacoes.map((e) => e.z), 40);
    for (const p of this.predios) por(this.gradePredios, p, p.contorno.map((c) => c[0]), p.contorno.map((c) => c[1]), 0);
  }

  /** Chaves dos blocos gravados que tocam o círculo. */
  private emVolta(x: number, z: number, raio: number): string[] {
    const L = this.indice.lado;
    const saida: string[] = [];
    for (let j = Math.floor((z - raio) / L); j <= Math.floor((z + raio) / L); j++) {
      for (let i = Math.floor((x - raio) / L); i <= Math.floor((x + raio) / L); i++) {
        const longe = Math.hypot(Math.max(i * L - x, 0, x - (i + 1) * L), Math.max(j * L - z, 0, z - (j + 1) * L));
        if (longe <= raio && this.gravados.has(chaveBloco(i, j))) saida.push(chaveBloco(i, j));
      }
    }
    return saida;
  }

  private async baixar(chaves: readonly string[]): Promise<Bloco[]> {
    const lado = this.indice.lado;
    return Promise.all(chaves.map(async (k) => lerBloco(await (await fetch(`${this.base}b_${k}.json`)).json(), lado)));
  }

  /** Põe e tira blocos da janela e avisa quem escuta. */
  trocar(entrou: Bloco[], saiu: Bloco[]): void {
    for (const b of saiu) this.janela.delete(chaveBloco(b.i, b.j));
    for (const b of entrou) this.janela.set(chaveBloco(b.i, b.j), b);
    if (entrou.length + saiu.length === 0) return;
    this.refazer();
    this.aoTrocarBlocos(entrou, saiu);
  }

  /**
   * A janela acompanha quem joga: chame de tempos em tempos (pode ser a cada quadro, só trabalha quando muda de bloco).
   * Os blocos novos chegam um instante depois, todos juntos, e os que ficaram a mais de um bloco além do raio saem.
   */
  seguir(x: number, z: number): void {
    if (this.base === null) return;
    const L = this.indice.lado;
    const aqui = chaveBloco(Math.floor(x / L), Math.floor(z / L));
    if (aqui === this.pedindo) return;
    this.pedindo = aqui;
    void this.janelaEm(x, z, this.raio).then(() => {
      if (this.pedindo !== aqui) return;
      const fica = new Set([...this.emVolta(x, z, this.raio + L), ...this.presos]);
      this.trocar([], [...this.janela].filter(([k]) => !fica.has(k)).map(([, b]) => b));
    });
  }

  /** Baixa o que falta em volta de um ponto, sem soltar nada. Devolve as chaves dos blocos dali. */
  async janelaEm(x: number, z: number, raio: number): Promise<string[]> {
    const chaves = this.emVolta(x, z, raio);
    if (this.base === null) return chaves;
    const novos = await this.baixar(chaves.filter((k) => !this.janela.has(k)));
    this.trocar(novos.filter((b) => !this.janela.has(chaveBloco(b.i, b.j))), []);
    return chaves;
  }

  /** Baixa os blocos em volta de outro lugar (o destino de uma missão) e os segura na janela, mesmo longe de quem joga. */
  async garantir(x: number, z: number, raio = 150): Promise<void> {
    const chaves = await this.janelaEm(x, z, raio);
    this.presos = [...this.presos.filter((k) => !chaves.includes(k)), ...chaves].slice(-48);
  }

  /** A rua mais perto, até 40 m. `filtro` escolhe quais vias valem (por exemplo, só as que não são de serviço). */
  ruaPerto(x: number, z: number, filtro: (v: PecaVia) => boolean = () => true): RuaPerto | null {
    let melhor: RuaPerto | null = null;
    for (const via of this.gradeVias.get(`${Math.floor(x / CELULA)},${Math.floor(z / CELULA)}`) ?? []) {
      if (!filtro(via)) continue;
      const e = via.estacoes;
      for (let k = 1; k < e.length; k++) {
        const [a, b] = [e[k - 1]!, e[k]!];
        const [dx, dz] = [b.x - a.x, b.z - a.z];
        const f = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
        const [px, pz] = [a.x + dx * f, a.z + dz * f];
        const distancia = Math.hypot(x - px, z - pz);
        if (distancia > 40 || (melhor && distancia >= melhor.distancia)) continue;
        const lado = (x - px) * dz - (z - pz) * dx >= 0 ? 1 : -1;
        const calcada = via.calcada[lado > 0 ? 0 : 1];
        melhor = {
          via, nome: via.nome, distancia, lado, rumo: Math.atan2(dx, dz), s: a.s + (b.s - a.s) * f, x: px, y: a.y + (b.y - a.y) * f, z: pz,
          onde: distancia <= via.g ? 'pista' : distancia <= via.g + calcada ? 'calcada' : 'fora',
        };
      }
    }
    return melhor;
  }

  /** Rumo em que o trânsito anda neste ponto: mão única segue as estações; mão dupla anda pela direita. Nulo longe de rua. */
  sentidoEm(x: number, z: number): number | null {
    const r = this.ruaPerto(x, z);
    if (!r || r.onde === 'fora') return null;
    return r.via.maoUnica || r.lado < 0 ? r.rumo : r.rumo + Math.PI;
  }

  /** Altura do chão: o asfalto com os defeitos dele, a calçada, ou o terreno fora da rua. Nos cruzamentos vale a altura do eixo. */
  altura(x: number, z: number): number {
    const r = this.ruaPerto(x, z);
    // vale também em cima da estação da ponta: ali duas peças respondem igual
    const naPeca = r !== null && (r.distancia > r.via.g - SARJETA || (r.s >= r.via.estacoes[0]!.s && r.s <= r.via.estacoes.at(-1)!.s));
    if (r && naPeca && r.distancia <= r.via.g - SARJETA) {
      return r.y + this.pista(r.via).alto(r.s, r.distancia * r.lado);
    }
    if (r && naPeca && r.onde === 'pista') return r.y + 0.01;
    if (r && naPeca && r.onde === 'calcada') return r.y + this.pista(r.via).altoNaCalcada(r.s, r.lado, r.distancia);
    const t = this.chao.medir(x, z);
    if (t.borda >= 0) return t.y;
    // dentro de um cruzamento: a altura do asfalto dele, com erro de poucos centímetros
    if (this.cruzamentos.length === 0) return t.y;
    const c = this.cruzamentos.reduce((m, q) => (Math.hypot(q.x - x, q.z - z) < Math.hypot(m.x - x, m.z - z) ? q : m));
    return alturaNoCruzamento(c, x, z);
  }

  private pista(via: PecaVia): Pista {
    let p = this.pistas.get(via);
    if (!p) this.pistas.set(via, (p = new Pista(via)));
    return p;
  }

  piso(x: number, z: number): Piso {
    const r = this.ruaPerto(x, z);
    if (r?.onde === 'pista') return PISO_DA_VIA[r.via.piso];
    if (r?.onde === 'calcada') return 'calcada';
    if (this.chao.medir(x, z).borda < 0) return 'asfaltoGasto';
    return emPisoDeMarco(x, z) ? 'calcada' : 'grama';
  }

  /**
   * Os lotes inventados que o preparo reservou (restaurante e casa do personagem), com a pose do meio da frente:
   * +Z entra no lote, +X corre no sentido do trânsito, `y` é o piso. São lugares por regra, nunca um prédio de verdade.
   */
  get lotes(): NonNullable<Indice['lotes']> {
    return this.indice.lotes ?? {};
  }

  /** O portão de um prédio: o meio da frente dele, um passo para fora, olhando para a rua. Não depende de bloco carregado. */
  portao(p: Predio): { x: number; z: number; rumo: number } {
    const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const [nx, nz] = [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
    return { x: (a[0] + b[0]) / 2 + nx * 0.6, z: (a[1] + b[1]) / 2 + nz * 0.6, rumo: Math.atan2(nx, nz) };
  }

  /** Prédios com algum canto a menos de `raio` metros do ponto, ou que o contêm. */
  prediosPerto(x: number, z: number, raio: number): Predio[] {
    const saida = new Set<Predio>();
    for (let j = Math.floor((z - raio) / CELULA); j <= Math.floor((z + raio) / CELULA); j++) {
      for (let i = Math.floor((x - raio) / CELULA); i <= Math.floor((x + raio) / CELULA); i++) {
        for (const p of this.gradePredios.get(`${i},${j}`) ?? []) if (p.contorno.some((c) => Math.hypot(c[0] - x, c[1] - z) < raio) || dentroDoContorno(x, z, p.contorno)) saida.add(p);
      }
    }
    return [...saida];
  }
}

export function dentroDoContorno(x: number, z: number, c: readonly (readonly [number, number])[]): boolean {
  let sim = false;
  for (let i = 0, j = c.length - 1; i < c.length; j = i++) {
    const [a, b] = [c[i]!, c[j]!];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) sim = !sim;
  }
  return sim;
}

/**
 * Baixa o índice e o relevo e devolve a consulta com a janela de blocos em volta de `onde` (ou do ponto de partida).
 * Depois é `cidade.seguir(x, z)` para a janela andar. A abertura não cresce com o tamanho da cidade.
 */
export async function carregarCidade(base: string, onde?: { x: number; z: number; raio?: number }, lido?: { indice: Indice; relevo: Promise<ArrayBuffer> }): Promise<ConsultaCidade> {
  const indice = lido?.indice ?? ((await (await fetch(`${base}indice.json`)).json()) as Indice);
  const relevo = new Relevo(indice.relevo, await (lido?.relevo ?? (await fetch(`${base}relevo.bin`)).arrayBuffer()));
  const cidade = new ConsultaCidade(indice, relevo);
  cidade.base = base;
  if (onde?.raio) cidade.raio = onde.raio;
  const { x, z } = onde ?? indice.partida;
  await cidade.janelaEm(x, z, cidade.raio);
  return cidade;
}
