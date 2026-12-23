import type { MalhaFaixa } from '../mapa/malha';
import { type V3, limitar, ponto, soma, somaVezes, sub, tamanho, unitario, vezes, cruz } from './matematica';

/** Um ponto em que o pneu toca o chão. A normal aponta do chão para o pneu. */
export interface ContatoPneu {
  normal: V3;
  onde: V3;
  profundidade: number;
  /** Só na lateral do pneu: até que altura, contada do pé da roda, a parede vai dentro dela. */
  parede?: number;
}

export interface MedidaPneu {
  raio: number;
  meiaLargura: number;
  /**
   * Seno do maior ângulo entre a roda e uma parede em que ela só encosta a lateral. Acima dele quem
   * chega é a banda, que rola por cima do que for baixo, como a guia.
   */
  raspa?: number;
}

/** A banda de rodagem é lida em três fatias; as de fora ficam para dentro do ombro do pneu. */
const FATIAS = [-0.6, 0, 0.6] as const;
/** Chão mais em pé que isto (altura da normal) é parede. */
const EM_PE = 0.5;
/** Uns 12 graus. */
export const RASPA = 0.21;

/** Triângulos de um mesmo tamanho, guardados pela célula do mapa em que caem. */
interface Nivel {
  lado: number;
  celulas: Map<number, number[]>;
}

const MENOR_CELULA = 0.25;
const chave = (i: number, k: number): number => (i + 4194304) * 8388608 + (k + 4194304);

/**
 * O chão como os pneus o sentem. A consulta de formas do Jolt foi testada antes: em malha fina ela
 * empurrava o pneu de lado para fora de um triângulo pequeno, em vez de para cima, e a roda afundava
 * ou dava um coice de várias toneladas. Aqui cada fatia do pneu é um círculo contra o corte da malha.
 */
export class ChaoDosPneus {
  private readonly vertices: Float64Array;
  private readonly normais: Float64Array;
  private readonly niveis: Nivel[] = [];
  private readonly visto: Uint32Array;
  private vez = 0;

  constructor(terreno: readonly MalhaFaixa[]) {
    const total = terreno.reduce((s, f) => s + f.indices.length / 3, 0);
    this.vertices = new Float64Array(total * 9);
    this.normais = new Float64Array(total * 3);
    this.visto = new Uint32Array(total);
    let t = 0;
    for (const f of terreno) {
      for (let i = 0; i < f.indices.length; i += 3) {
        const [a, b, c] = [0, 1, 2].map((k): V3 => {
          const n = f.indices[i + k]! * 3;
          return [f.posicoes[n]!, f.posicoes[n + 1]!, f.posicoes[n + 2]!];
        }) as [V3, V3, V3];
        const n = cruz(sub(b, a), sub(c, a));
        if (tamanho(n) < 1e-12) continue;
        this.vertices.set([...a, ...b, ...c], t * 9);
        this.normais.set(unitario(n), t * 3);
        this.guardar(t++, a, b, c);
      }
    }
  }

  private guardar(t: number, a: V3, b: V3, c: V3): void {
    const x = [Math.min(a[0], b[0], c[0]), Math.max(a[0], b[0], c[0])] as const;
    const z = [Math.min(a[2], b[2], c[2]), Math.max(a[2], b[2], c[2])] as const;
    // células que quadruplicam de lado: o triângulo de 100 m e o de 5 cm caem em poucas cada um
    const n = Math.max(0, Math.ceil(Math.log(Math.max(x[1] - x[0], z[1] - z[0]) / MENOR_CELULA) / Math.log(4)));
    const nivel = (this.niveis[n] ??= { lado: MENOR_CELULA * 4 ** n, celulas: new Map() });
    for (let i = Math.floor(x[0] / nivel.lado); i <= Math.floor(x[1] / nivel.lado); i++) {
      for (let k = Math.floor(z[0] / nivel.lado); k <= Math.floor(z[1] / nivel.lado); k++) {
        const lista = nivel.celulas.get(chave(i, k));
        if (lista) lista.push(t);
        else nivel.celulas.set(chave(i, k), [t]);
      }
    }
  }

  /** Todo ponto em que o pneu entra no chão. `eixo` é a direção em que a roda gira, com tamanho 1. */
  contatos(pneu: MedidaPneu, centro: V3, eixo: V3): ContatoPneu[] {
    const saida: ContatoPneu[] = [];
    const v = this.vertices;
    // caixa em volta da roda, justa: de lado o pneu é bem mais fino que de comprido
    const [ax, ay, az] = eixo.map((c) => pneu.raio * Math.sqrt(Math.max(0, 1 - c * c)) + pneu.meiaLargura * Math.abs(c)) as [number, number, number];
    this.vez++;
    // `niveis` tem buracos onde não há triângulo daquele tamanho
    this.niveis.forEach(({ lado, celulas }) => {
      for (let i = Math.floor((centro[0] - ax) / lado); i <= Math.floor((centro[0] + ax) / lado); i++) {
        for (let k = Math.floor((centro[2] - az) / lado); k <= Math.floor((centro[2] + az) / lado); k++) {
          for (const t of celulas.get(chave(i, k)) ?? []) {
            if (this.visto[t] === this.vez) continue;
            this.visto[t] = this.vez;
            const n = t * 9;
            if (longe(v[n]!, v[n + 3]!, v[n + 6]!, centro[0], ax)) continue;
            if (longe(v[n + 2]!, v[n + 5]!, v[n + 8]!, centro[2], az)) continue;
            if (longe(v[n + 1]!, v[n + 4]!, v[n + 7]!, centro[1], ay)) continue;
            this.tocar(t, pneu, centro, eixo, saida);
          }
        }
      }
    });
    return saida;
  }

  private tocar(t: number, pneu: MedidaPneu, centro: V3, eixo: V3, saida: ContatoPneu[]): void {
    const v = this.vertices;
    const canto = (k: number): V3 => sub([v[t * 9 + k]!, v[t * 9 + k + 1]!, v[t * 9 + k + 2]!], centro);
    // tudo em relação ao centro da roda
    const cantos = [canto(0), canto(3), canto(6)] as const;
    const normal: V3 = [this.normais[t * 3]!, this.normais[t * 3 + 1]!, this.normais[t * 3 + 2]!];
    const deLado = ponto(normal, eixo);
    // o ângulo entre a roda e a parede, vistas de cima
    const deitada = normal[0] ** 2 + normal[2] ** 2;
    const lateral = Math.abs(normal[1]) < EM_PE && deLado * deLado > (1 - (pneu.raspa ?? RASPA) ** 2) * deitada;
    (lateral ? naLateral : naBanda)(cantos, normal, deLado, pneu, eixo, (n, p, profundidade, parede) => {
      if (profundidade > 0) saida.push({ normal: n, onde: soma(centro, p), profundidade, ...(parede !== undefined && { parede }) });
    });
  }
}

type Anotar = (normal: V3, onde: V3, profundidade: number, parede?: number) => void;
type Cantos = readonly [V3, V3, V3];

const longe = (a: number, b: number, c: number, centro: number, alcance: number): boolean =>
  Math.min(a, b, c) > centro + alcance || Math.max(a, b, c) < centro - alcance;

/** Cada fatia do pneu é um círculo; o triângulo cortado por ela é um traço. */
function naBanda(cantos: Cantos, normal: V3, deLado: number, { raio, meiaLargura }: MedidaPneu, eixo: V3, anotar: Anotar): void {
  const lados = cantos.map((c) => ponto(c, eixo));
  for (const f of FATIAS) {
    const s = f * meiaLargura;
    const centro = vezes(eixo, s);
    const altura = ponto(sub(centro, cantos[0]), normal);
    if (altura <= 0) continue;
    const traco: V3[] = [];
    for (let i = 0; i < 3; i++) {
      const j = (i + 1) % 3;
      const [a, b] = [lados[i]! - s, lados[j]! - s];
      if (a >= 0 !== b >= 0) traco.push(somaVezes(cantos[i]!, sub(cantos[j]!, cantos[i]!), a / (a - b)));
    }
    if (traco.length < 2) continue;
    const ao = sub(traco[1]!, traco[0]!);
    const t = limitar(ponto(sub(centro, traco[0]!), ao) / Math.max(ponto(ao, ao), 1e-12), 0, 1);
    const perto = somaVezes(traco[0]!, ao, t);
    const raioAte = sub(centro, perto);
    const d = tamanho(raioAte);
    if (d >= raio || d < 1e-6) continue;
    // o apoio fica no meio da largura do pneu, senão ele pularia de um lado para o outro
    const onde = sub(perto, centro);
    if (t > 0 && t < 1) anotar(normal, onde, raio * Math.sqrt(1 - deLado * deLado) - altura);
    else anotar(vezes(raioAte, 1 / d), onde, raio - d);
  }
}

/** A lateral do pneu contra uma parede: acha o ponto da parede que mais entra no disco da roda. */
function naLateral(cantos: Cantos, normal: V3, deLado: number, { raio, meiaLargura }: MedidaPneu, eixo: V3, anotar: Anotar): void {
  if (-ponto(cantos[0], normal) <= 0) return;
  const sinal = Math.sign(deLado);
  let fundo = 0;
  let topo = -Infinity;
  let onde: V3 | undefined;
  const testar = (p: V3) => {
    topo = Math.max(topo, p[1]);
    const entra = meiaLargura + sinal * ponto(p, eixo);
    if (entra > fundo) [fundo, onde] = [entra, p];
  };
  const noDisco = (p: V3) => somaVezes(p, eixo, -ponto(p, eixo));
  for (let i = 0; i < 3; i++) {
    const a = cantos[i]!;
    const ao = sub(cantos[(i + 1) % 3]!, a);
    const [a2, ao2] = [noDisco(a), noDisco(ao)];
    if (tamanho(a2) < raio) testar(a);
    // onde a beirada do triângulo cruza a borda do pneu
    const [q, m, c] = [ponto(ao2, ao2), ponto(a2, ao2), ponto(a2, a2) - raio * raio];
    const delta = m * m - q * c;
    if (q < 1e-12 || delta <= 0) continue;
    for (const s of [-1, 1]) {
      const t = (-m + s * Math.sqrt(delta)) / q;
      if (t > 0 && t < 1) testar(somaVezes(a, ao, t));
    }
  }
  // o ponto da borda do pneu mais enfiado na parede, quando ele cai dentro do triângulo
  const rampa = noDisco(normal);
  const borda = tamanho(rampa) > 1e-6 ? vezes(unitario(rampa), -raio) : ([0, 0, 0] as V3);
  const naParede = somaVezes(borda, eixo, ponto(sub(cantos[0], borda), normal) / deLado);
  if (dentro(cantos, normal, naParede)) testar(naParede);
  if (onde && fundo < 2 * meiaLargura) anotar(normal, onde, fundo * Math.abs(deLado), topo + raio);
}

const dentro = (cantos: Cantos, normal: V3, p: V3): boolean =>
  cantos.every((c, i) => ponto(cruz(sub(cantos[(i + 1) % 3]!, c), sub(p, c)), normal) >= 0);

/** Parede mais baixa que isto, contada do pé da roda já amassada, não segura a lateral: o pneu passa por cima. */
const DEGRAU = 0.07;

/**
 * A roda raspando numa guia fica na rua: some o topo da guia, que a jogaria para cima de uma vez só. A
 * roda que já está em cima e sai pela beirada é o contrário: some a parede.
 */
export function encostar(contatos: ContatoPneu[], pe: number): ContatoPneu[] {
  const topo = contatos.reduce((m, c) => Math.max(m, c.parede ?? -Infinity), -Infinity);
  if (topo === -Infinity) return contatos;
  if (topo < DEGRAU) return contatos.filter((c) => c.parede === undefined);
  const limite = Math.max(DEGRAU - 0.025, topo - 0.05);
  return contatos.filter((c) => c.parede !== undefined || c.onde[1] - pe < limite);
}

/** A banda está na quina de um degrau, com a roda ainda embaixo dele. */
export const subindo = (contatos: readonly ContatoPneu[], pe: number): boolean =>
  contatos.some((c) => c.parede === undefined && c.normal[1] < 0.95 && c.onde[1] - pe > DEGRAU);

/**
 * Troca a profundidade de cada contato pela parte que cabe a ele no menor empurrão que tira o pneu de
 * todos. Sem isso, dois triângulos quase no mesmo plano segurariam o peso duas vezes e o carro pularia
 * em cada emenda da malha.
 */
export function repartir(contatos: ContatoPneu[]): void {
  if (contatos.length < 2) return;
  contatos.sort((a, b) => b.profundidade - a.profundidade);
  const partes = contatos.map(() => 0);
  let u: V3 = [0, 0, 0];
  for (let volta = 0; volta < 16; volta++) {
    let mudou = 0;
    contatos.forEach((c, i) => {
      const nova = Math.min(1.5 * c.profundidade, Math.max(0, partes[i]! + c.profundidade - ponto(c.normal, u)));
      u = somaVezes(u, c.normal, nova - partes[i]!);
      mudou = Math.max(mudou, Math.abs(nova - partes[i]!));
      partes[i] = nova;
    });
    if (mudou < 1e-7) break;
  }
  contatos.forEach((c, i) => (c.profundidade = partes[i]!));
}
