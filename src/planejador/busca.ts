import type { Pose } from '../mapa/vaga';
import { Monte } from './monte';
import type { Colisao } from './colisao';
import { type Trecho, andar, comprimento, contarManobras, inverter, juntarTrechos, percorrer } from './plano';
import { reedsShepp } from './reedsShepp';

export interface Pedido {
  planta: Colisao;
  /** Poses do meio do eixo traseiro. */
  inicio: Pose;
  fim: Pose;
  raio: number;
  /** Espaço que tem de sobrar em volta do carro. */
  folga: number;
  /** Quantos estados examinar antes de desistir. */
  limite?: number;
  /** Acima de 1, prefere chegar logo a achar o caminho mais curto. */
  pressa?: number;
  /** Para respirar a cada tantos estados examinados, em `buscarAosPoucos`. */
  porVez?: number;
}

/** Uma conta comprida feita aos pedaços: cada `next` é um deles, e o fim traz a resposta. */
export type AosPoucos<T> = Generator<void, T, void>;
/** A conta inteira, de uma vez. */
export function deUmaVez<T>(conta: AosPoucos<T>): T {
  for (;;) {
    const { done, value } = conta.next();
    if (done) return value;
  }
}

/** Metros que valem a pena andar a mais para evitar uma troca de sentido e uma troca de volante. */
const CUSTO_SENTIDO = 5;
const CUSTO_VOLANTE = 0.5;
const PASSO = 0.36;
const CELULA = 0.24;
const SETORES = 72;
const CONFERIR = 0.18;
/** De quantos em quantos pontos se olha primeiro uma ligação direta. */
const SALTO = 4;
/** Com pressa, depois do primeiro caminho achado só examina mais estes estados atrás de um melhor. */
const MAIS_UM_POUCO = 2500;
/** Altura que separa o térreo do andar de cima. */
const MEIO_ANDAR = 1.5;

export const custo = (t: readonly Trecho[]): number => {
  let n = 0;
  for (let i = 1; i < t.length; i++) if (Math.abs(t[i]!.curva - t[i - 1]!.curva) > 1e-6) n++;
  return comprimento(t) + CUSTO_SENTIDO * contarManobras(t) + CUSTO_VOLANTE * n;
};

/** Dá para seguir estes trechos sem encostar em nada? Quase toda ligação bate em alguma coisa: olha-se primeiro um ponto em cada tantos, sem calcular o resto do caminho, e só depois os do meio. */
export function livreAoLongo(planta: Colisao, de: Pose, t: readonly Trecho[], folga: number): boolean {
  let p = planta.pousar(de, de.y);
  if (!planta.livre(p, folga)) return false;
  const faltam: Pose[] = [];
  let [inicio, vistos] = [de, 0];
  for (const { curva, metros } of t) {
    const n = Math.max(1, Math.ceil(Math.abs(metros) / CONFERIR));
    for (let k = 1; k <= n; k++) {
      p = planta.pousar(andar(inicio, curva, (metros * k) / n), p.y);
      if (++vistos % SALTO) faltam.push(p);
      else if (!planta.livre(p, folga)) return false;
    }
    inicio = andar(inicio, curva, metros);
  }
  return faltam.every((q) => planta.livre(q, folga));
}

/** Seguindo os trechos, chega-se mesmo ao andar da pose `ate`? */
function mesmoAndar(planta: Colisao, de: Pose, t: readonly Trecho[], ate: Pose): boolean {
  if (!planta.andares) return true;
  const y = planta.pousarTodos(de, percorrer(de, t, CONFERIR)).at(-1)!.y!;
  return Math.abs(y - (ate.y ?? planta.piso.altura(ate.x, ate.z))) < 0.5;
}

/** Caminho mais curto até `alvo` desviando do que não dá para passar, numa grade grossa; infinito onde não se chega. */
export const caminhos = (planta: Colisao, alvo: Pose, longe: Pose, raio?: number): ((p: Pose) => number) => deUmaVez(caminhosAosPoucos(planta, alvo, longe, raio));

function* caminhosAosPoucos(planta: Colisao, alvo: Pose, longe: Pose, raio = planta.ficha.largura / 2 - 0.12): AosPoucos<(p: Pose) => number> {
  const lado = 0.6;
  const margem = 14;
  const x0 = Math.min(alvo.x, longe.x) - margem;
  const z0 = Math.min(alvo.z, longe.z) - margem;
  const nx = Math.ceil((Math.abs(alvo.x - longe.x) + 2 * margem) / lado);
  const nz = Math.ceil((Math.abs(alvo.z - longe.z) + 2 * margem) / lado);
  // um lençol por andar: a rampa é que passa de um para o outro
  const total = nx * nz * (planta.andares ? 2 : 1);
  const d = new Float32Array(total).fill(Infinity);
  const alturas = new Float32Array(total);
  const livre = new Int8Array(total).fill(-1);
  const centro = (i: number): [number, number] => [x0 + ((i % nx) + 0.5) * lado, z0 + (Math.floor(i / nx) + 0.5) * lado];
  const celula = (x: number, z: number, y: number) => {
    const [i, j] = [Math.floor((x - x0) / lado), Math.floor((z - z0) / lado)];
    return i < 0 || j < 0 || i >= nx || j >= nz ? -1 : j * nx + i + (planta.andares && y > MEIO_ANDAR ? nx * nz : 0);
  };
  const altura = (p: Pose) => (planta.andares ? (p.y ?? planta.piso.altura(p.x, p.z)) : 0);
  const m = new Monte();
  const inicio = celula(alvo.x, alvo.z, altura(alvo));
  d[inicio] = 0;
  alturas[inicio] = altura(alvo);
  m.por(inicio, 0);
  for (let n = 1; !m.vazio; n++) {
    if (n % 64 === 0) yield;
    const [i, w] = m.tirar();
    if (w > d[i]! + 1e-4) continue;
    const [cx, cz] = centro(i % (nx * nz));
    for (let a = -1; a <= 1; a++) {
      for (let b = -1; b <= 1; b++) {
        if (!a && !b) continue;
        const [x, z] = [cx + a * lado, cz + b * lado];
        const y = planta.andares ? planta.piso.altura(x, z, alturas[i]!) : 0;
        const v = celula(x, z, y);
        if (v < 0) continue;
        if (livre[v]! < 0) livre[v] = planta.discoLivre(x, z, raio, planta.andares ? y : undefined) ? 1 : 0;
        const c = w + lado * (a && b ? Math.SQRT2 : 1);
        if (livre[v] !== 1 || c >= d[v]! - 1e-4) continue;
        d[v] = c;
        alturas[v] = y;
        m.por(v, c);
      }
    }
  }
  return (p) => {
    const i = celula(p.x, p.z, altura(p));
    return i < 0 ? NaN : d[i]!;
  };
}

/** Guia a busca pelo corredor certo: nunca promete menos que a reta nem desiste de onde a grade grossa não chega. */
function* distancias({ planta, inicio: alvo, fim: longe }: Pedido): AosPoucos<(p: Pose) => number> {
  const ate = yield* caminhosAosPoucos(planta, alvo, longe);
  return (p) => {
    const d = ate(p);
    const reta = Math.hypot(p.x - alvo.x, p.z - alvo.z);
    return Number.isNaN(d) ? reta + 40 : Math.max(reta, d === Infinity ? reta + 6 : d * 0.92);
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
  private achado: Achado | null = null;

  constructor(private readonly p: Pedido, private readonly falta: (p: Pose) => number) {
    this.poses = [p.planta.pousar(p.fim, p.fim.y)];
    this.fila.por(0, 0);
  }

  *rodar(limite: number, porVez = Infinity): AosPoucos<Trecho[] | null> {
    let ultimo = limite;
    for (let vistos = 1; !this.fila.vazio && vistos <= ultimo; vistos++) {
      if (vistos % porVez === 0) yield;
      const [i, f] = this.fila.tirar();
      if (this.achado && f >= this.achado.custo) break;
      const h = this.falta(this.poses[i]!);
      if (vistos === 1 || vistos % Math.max(1, Math.min(24, Math.round(h * 0.8))) === 0) this.ligar(i);
      if (this.achado && ultimo === limite && (this.p.pressa ?? 1) > 1) ultimo = Math.min(limite - 1, vistos + MAIS_UM_POUCO);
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
        const n = planta.pousar(andar(de, curva, sentido * PASSO), de.y);
        const c = this.chave(n, sentido);
        if (g >= (this.melhores.get(c) ?? Infinity) - 1e-6) continue;
        if (!planta.livre(n, folga) || !planta.livre(planta.pousar(andar(de, curva, (sentido * PASSO) / 2), de.y), folga)) continue;
        this.melhores.set(c, g);
        this.poses.push(n);
        this.pai.push(i);
        this.passos.push({ curva, metros: sentido * PASSO });
        this.ate.push(g);
        this.fila.por(this.poses.length - 1, g + (this.p.pressa ?? 1) * this.falta(n));
      }
    }
  }

  private chave(p: Pose, sentido: number): number {
    const a = ((Math.round((p.rumo / (2 * Math.PI)) * SETORES) % SETORES) + SETORES) % SETORES;
    const alto = p.y !== undefined && p.y > MEIO_ANDAR ? 1 : 0;
    return (((Math.round(p.x / CELULA) + 4096) * 8192 + Math.round(p.z / CELULA) + 4096) * SETORES * 2 + a * 2 + (sentido > 0 ? 1 : 0)) * 2 + alto;
  }

  private ligar(i: number): void {
    const { planta, inicio, raio, folga } = this.p;
    const de = this.poses[i]!;
    const opcoes = reedsShepp(de, inicio, raio).map((t) => ({ t, c: custo(t) + this.ate[i]! })).sort((a, b) => a.c - b.c);
    for (const { t, c } of opcoes.slice(0, 10)) {
      if (this.achado && c >= this.achado.custo) return;
      if (!livreAoLongo(planta, de, t, folga) || !mesmoAndar(planta, de, t, inicio)) continue;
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

export const buscar = (p: Pedido): Trecho[] | null => deUmaVez(buscarAosPoucos(p));

export function* buscarAosPoucos(p: Pedido): AosPoucos<Trecho[] | null> {
  if (!p.planta.livre(p.fim, p.folga) || !p.planta.livre(p.inicio, p.folga)) return null;
  const t = yield* new Busca(p, yield* distancias(p)).rodar(p.limite ?? 60_000, p.porVez);
  return t && (yield* encurtar(p, inverter(t)));
}

/** Troca pedaços do caminho por ligações diretas mais baratas, até não melhorar mais. */
function* encurtar({ planta, inicio, raio, folga }: Pedido, trechos: Trecho[]): AosPoucos<Trecho[]> {
  let atual = juntarTrechos(trechos);
  for (let volta = 0; volta < 6; volta++) {
    const melhor = yield* encurtarUmaVez(planta, inicio, atual, raio, folga);
    if (!melhor) break;
    atual = melhor;
  }
  return atual;
}

function* encurtarUmaVez(planta: Colisao, inicio: Pose, atual: Trecho[], raio: number, folga: number): AosPoucos<Trecho[] | null> {
  const pontos = planta.pousarTodos(inicio, percorrer(inicio, atual, 0.7));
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
      yield;
      const b = a + vao;
      const velho = custo(pedaco(a, b));
      for (const t of reedsShepp(pontos[a]!, pontos[b]!, raio)) {
        if (custo(t) > velho - 0.2) continue;
        const novo = juntarTrechos([...pedaco(0, a), ...t, ...pedaco(b, pontos.length - 1)]);
        const c = custo(novo);
        if (c < (melhor?.custo ?? total) && livreAoLongo(planta, pontos[a]!, t, folga) && mesmoAndar(planta, pontos[a]!, t, pontos[b]!)) melhor = { trechos: novo, custo: c };
      }
    }
  }
  return melhor?.trechos ?? null;
}
