import type { Piso } from '../fisica/pisos';
import { emPisoDeMarco } from '../marcos/bloco';
import { alturaNoCruzamento } from './cruzamentos';
import { type Bloco, type Cruzamento, type Indice, type PecaVia, type Predio, lerBloco } from './formato';
import { SARJETA } from './perfil';
import { Relevo } from './relevo';
import { Chao, eixosDe } from './terreno';
import { Pista } from './vias';

/*
 * COMO PERGUNTAR COISAS À CIDADE (para missões, comércios, pedestres e o que mais precisar)
 *
 *   const cidade = await carregarCidade(new URL('cidade/', document.baseURI).href);   // no navegador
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
 * Tudo aqui é conta pura (sem tela nem física): serve em teste, em worker e no jogo. Só vale dentro dos blocos gravados
 * (`cidade.indice.blocos`); fora deles há só o terreno.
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
  readonly vias: PecaVia[];
  readonly cruzamentos: Cruzamento[];
  readonly predios: Predio[];
  /** Altitude do zero do jogo, em metros acima do mar. */
  readonly altitude0: number;
  private readonly chao: Chao;
  private readonly gradeVias = new Map<string, PecaVia[]>();
  private readonly gradePredios = new Map<string, Predio[]>();
  private readonly pistas = new Map<PecaVia, Pista>();

  constructor(readonly indice: Indice, readonly relevo: Relevo, blocos: Iterable<Bloco>) {
    const lista = [...blocos];
    this.vias = lista.flatMap((b) => b.vias);
    this.cruzamentos = lista.flatMap((b) => b.cruzamentos);
    this.predios = lista.flatMap((b) => b.predios);
    this.altitude0 = relevo.base;
    this.chao = new Chao(relevo.altura, eixosDe(lista), Object.values(indice.lotes ?? {}));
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

/** Baixa o índice, o relevo e todos os blocos gravados (poucas centenas de KB) e devolve a consulta pronta. */
export async function carregarCidade(base: string): Promise<ConsultaCidade> {
  const indice = (await (await fetch(`${base}indice.json`)).json()) as Indice;
  const relevo = new Relevo(indice.relevo, await (await fetch(`${base}relevo.bin`)).arrayBuffer());
  const blocos = await Promise.all(indice.blocos.map(async (k) => lerBloco(await (await fetch(`${base}b_${k}.json`)).json(), indice.lado)));
  return new ConsultaCidade(indice, relevo, blocos);
}
