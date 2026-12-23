import type { Pose } from '../mapa/vaga';
import { Monte } from './monte';
import type { Planta } from './planta';
import { type Trecho, andar, comprimento, contarManobras, inverter, juntarTrechos, percorrer } from './plano';
import { reedsShepp } from './reedsShepp';

export interface Pedido {
  planta: Planta;
  /** Poses do meio do eixo traseiro. */
  inicio: Pose;
  fim: Pose;
  raio: number;
  /** Espaço que tem de sobrar em volta do carro. */
  folga: number;
  /** Quantos estados examinar antes de desistir. */
  limite?: number;
}

/** Metros que valem a pena andar a mais para evitar uma troca de sentido e uma troca de volante. */
const CUSTO_SENTIDO = 5;
const CUSTO_VOLANTE = 0.5;
const PASSO = 0.36;
const CELULA = 0.24;
const SETORES = 72;
const CONFERIR = 0.18;

export const custo = (t: readonly Trecho[]): number => {
  let n = 0;
  for (let i = 1; i < t.length; i++) if (Math.abs(t[i]!.curva - t[i - 1]!.curva) > 1e-6) n++;
  return comprimento(t) + CUSTO_SENTIDO * contarManobras(t) + CUSTO_VOLANTE * n;
};

const livreAoLongo = (planta: Planta, de: Pose, t: readonly Trecho[], folga: number): boolean => percorrer(de, t, CONFERIR).every((p) => planta.livre(p, folga));

/** Distância até `alvo` desviando do que não dá para passar, numa grade grossa. Guia a busca pelo corredor certo. */
function distancias(planta: Planta, alvo: Pose, longe: Pose): (p: Pose) => number {
  const lado = 0.6;
  const margem = 14;
  const x0 = Math.min(alvo.x, longe.x) - margem;
  const z0 = Math.min(alvo.z, longe.z) - margem;
  const nx = Math.ceil((Math.abs(alvo.x - longe.x) + 2 * margem) / lado);
  const nz = Math.ceil((Math.abs(alvo.z - longe.z) + 2 * margem) / lado);
  const d = new Float32Array(nx * nz).fill(Infinity);
  const raio = planta.ficha.largura / 2 - 0.12;
  const livre = new Int8Array(nx * nz).fill(-1);
  const passa = (i: number) => {
    if (livre[i]! < 0) livre[i] = planta.discoLivre(x0 + ((i % nx) + 0.5) * lado, z0 + (Math.floor(i / nx) + 0.5) * lado, raio) ? 1 : 0;
    return livre[i] === 1;
  };
  const celula = (p: Pose) => {
    const [i, j] = [Math.floor((p.x - x0) / lado), Math.floor((p.z - z0) / lado)];
    return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i;
  };
  const m = new Monte();
  const inicio = celula(alvo);
  d[inicio] = 0;
  m.por(inicio, 0);
  while (!m.vazio) {
    const [i, w] = m.tirar();
    if (w > d[i]! + 1e-4) continue;
    const cx = i % nx;
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        const v = i + a + b * nx;
        if ((!a && !b) || cx + a < 0 || cx + a >= nx || v < 0 || v >= nx * nz || !passa(v)) continue;
        const c = w + lado * (a && b ? Math.SQRT2 : 1);
        if (c < d[v]! - 1e-4) {
          d[v] = c;
          m.por(v, c);
        }
      }
    }
  }
  return (p) => {
    const i = celula(p);
    const reta = Math.hypot(p.x - alvo.x, p.z - alvo.z);
    return i < 0 ? reta + 40 : Math.max(reta, d[i] === Infinity ? reta + 6 : d[i]! * 0.92);
  };
}

interface Achado {
  custo: number;
  trechos: Trecho[];
}

/**
 * Hybrid A* de trás para a frente: sai da vaga (onde o aperto está) até poder ligar com o início
 * por uma curva de Reeds-Shepp. Um carro volta pelo mesmo caminho por onde veio, então basta inverter.
 */
class Busca {
  private readonly poses: Pose[];
  private readonly pai: number[] = [-1];
  private readonly passos: (Trecho | null)[] = [null];
  private readonly ate: number[] = [0];
  private readonly melhores = new Map<number, number>();
  private readonly fila = new Monte();
  private readonly falta: (p: Pose) => number;
  private achado: Achado | null = null;

  constructor(private readonly p: Pedido) {
    this.poses = [p.fim];
    this.falta = distancias(p.planta, p.inicio, p.fim);
    this.fila.por(0, this.falta(p.fim));
  }

  rodar(limite: number): Trecho[] | null {
    for (let vistos = 1; !this.fila.vazio && vistos <= limite; vistos++) {
      const [i, f] = this.fila.tirar();
      if (this.achado && f >= this.achado.custo) break;
      const h = this.falta(this.poses[i]!);
      if (vistos === 1 || vistos % Math.max(1, Math.min(24, Math.round(h * 0.8))) === 0) this.ligar(i);
      this.abrir(i);
    }
    return this.achado?.trechos ?? null;
  }

  private abrir(i: number): void {
    const { planta, raio, folga } = this.p;
    const de = this.poses[i]!;
    const antes = this.passos[i];
    for (const sentido of [1, -1]) {
      for (const curva of [0, 1 / raio, -1 / raio]) {
        let g = this.ate[i]! + PASSO;
        if (antes && Math.sign(antes.metros) !== sentido) g += CUSTO_SENTIDO;
        if (antes && Math.abs(antes.curva - curva) > 1e-6) g += CUSTO_VOLANTE;
        const n = andar(de, curva, sentido * PASSO);
        const c = this.chave(n, sentido);
        if (g >= (this.melhores.get(c) ?? Infinity) - 1e-6) continue;
        if (!planta.livre(n, folga) || !planta.livre(andar(de, curva, (sentido * PASSO) / 2), folga)) continue;
        this.melhores.set(c, g);
        this.poses.push(n);
        this.pai.push(i);
        this.passos.push({ curva, metros: sentido * PASSO });
        this.ate.push(g);
        this.fila.por(this.poses.length - 1, g + this.falta(n));
      }
    }
  }

  private chave(p: Pose, sentido: number): number {
    const a = ((Math.round((p.rumo / (2 * Math.PI)) * SETORES) % SETORES) + SETORES) % SETORES;
    return ((Math.round(p.x / CELULA) + 4096) * 8192 + Math.round(p.z / CELULA) + 4096) * SETORES * 2 + a * 2 + (sentido > 0 ? 1 : 0);
  }

  private ligar(i: number): void {
    const { planta, inicio, raio, folga } = this.p;
    const de = this.poses[i]!;
    const opcoes = reedsShepp(de, inicio, raio).map((t) => ({ t, c: custo(t) + this.ate[i]! })).sort((a, b) => a.c - b.c);
    for (const { t, c } of opcoes.slice(0, 10)) {
      if (this.achado && c >= this.achado.custo) return;
      if (!livreAoLongo(planta, de, t, folga)) continue;
      const trechos = juntarTrechos([...this.ateAqui(i), ...t]);
      const real = custo(trechos);
      if (!this.achado || real < this.achado.custo) this.achado = { custo: real, trechos };
      return;
    }
  }

  private ateAqui(i: number): Trecho[] {
    const l: Trecho[] = [];
    for (let n = i; this.pai[n]! >= 0; n = this.pai[n]!) l.push(this.passos[n]!);
    return l.reverse();
  }
}

export function buscar(p: Pedido): Trecho[] | null {
  if (!p.planta.livre(p.fim, p.folga) || !p.planta.livre(p.inicio, p.folga)) return null;
  const t = new Busca(p).rodar(p.limite ?? 60_000);
  return t && encurtar(p, inverter(t));
}

/** Troca pedaços do caminho por ligações diretas mais baratas, até não melhorar mais. */
function encurtar({ planta, inicio, raio, folga }: Pedido, trechos: Trecho[]): Trecho[] {
  let atual = juntarTrechos(trechos);
  for (let volta = 0; volta < 6; volta++) {
    const melhor = encurtarUmaVez(planta, inicio, atual, raio, folga);
    if (!melhor) break;
    atual = melhor;
  }
  return atual;
}

function encurtarUmaVez(planta: Planta, inicio: Pose, atual: Trecho[], raio: number, folga: number): Trecho[] | null {
  const pontos = percorrer(inicio, atual, 0.7);
  const pedaco = (a: number, b: number): Trecho[] => {
    const saida: Trecho[] = [];
    for (let i = a + 1; i <= b; i++) {
      const [q, p] = [pontos[i - 1]!, pontos[i]!];
      const t = atual[p.trecho]!;
      saida.push({ curva: t.curva, metros: Math.sign(t.metros) * (p.andado - (q.trecho === p.trecho ? q.andado : 0)) });
    }
    return juntarTrechos(saida);
  };
  let melhor: Achado | null = null;
  const total = custo(atual) - 0.2;
  for (let vao = pontos.length - 1; vao >= 3 && !melhor; vao = Math.floor(vao * 0.75)) {
    for (let a = 0; a + vao < pontos.length; a += Math.max(1, Math.floor(vao / 6))) {
      const b = a + vao;
      const velho = custo(pedaco(a, b));
      for (const t of reedsShepp(pontos[a]!, pontos[b]!, raio)) {
        if (custo(t) > velho - 0.2) continue;
        const novo = juntarTrechos([...pedaco(0, a), ...t, ...pedaco(b, pontos.length - 1)]);
        const c = custo(novo);
        if (c < (melhor?.custo ?? total) && livreAoLongo(planta, pontos[a]!, t, folga)) melhor = { trechos: novo, custo: c };
      }
    }
  }
  return melhor?.trechos ?? null;
}
