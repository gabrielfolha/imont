import { dentroDe } from './arredores';
import type { Ponto } from './via';

/** Tabuleiro em volta do carro: tamanho da casa e quantas casas para cada lado, em metros e casas. */
const CASA = 0.15;
const MEIO = 60;
const LADO = MEIO * 2 + 1;
/** Pedaço de rua menor que isto (m²) não conta como caminho. */
const MINIMO = 8;

export type Passagem = 'livre' | 'apertada' | 'fechada';

/** Largura que sobra para outro carro passar com calma e no limite, em metros. */
const FOLGADA = 3;
const NO_LIMITE = 2.35;
/** Largura para quem anda a pé, carrinho de bebê e cadeira de rodas. */
const PEDESTRE = 0.9;

/** Distância ao quadrado, em casas, até a casa ocupada mais perto (transformada exata, uma dimensão por vez). */
function distancias(ocupada: Uint8Array): Float32Array {
  const d = Float32Array.from(ocupada, (o) => (o ? 0 : 1e6));
  const linha = new Float32Array(LADO);
  const passar = (inicio: number, passo: number) => {
    for (let i = 0; i < LADO; i++) linha[i] = d[inicio + i * passo]!;
    for (let i = 0; i < LADO; i++) {
      let menor = linha[i]!;
      for (let k = 1; k * k < menor && (i - k >= 0 || i + k < LADO); k++) {
        menor = Math.min(menor, (i - k >= 0 ? linha[i - k]! : 1e6) + k * k, (i + k < LADO ? linha[i + k]! : 1e6) + k * k);
      }
      d[inicio + i * passo] = menor;
    }
  };
  for (let i = 0; i < LADO; i++) passar(i * LADO, 1);
  for (let i = 0; i < LADO; i++) passar(i, LADO);
  return d;
}

/** Numera os pedaços ligados por onde cabe algo da largura pedida. 0 é onde não cabe. */
function pedacos(d: Float32Array, largura: number): { rotulo: Int16Array; areas: number[] } {
  // meia casa a mais: a distância é até o centro da casa ocupada, não até a beira
  const raio = (largura / 2 / CASA + 0.5) ** 2;
  const rotulo = new Int16Array(d.length);
  const areas = [0];
  const fila: number[] = [];
  for (let i = 0; i < d.length; i++) {
    if (rotulo[i] || d[i]! < raio) continue;
    const n = areas.length;
    let casas = 0;
    fila.push(i);
    rotulo[i] = n;
    while (fila.length) {
      const c = fila.pop()!;
      casas++;
      const x = c % LADO;
      for (const v of [x > 0 ? c - 1 : -1, x < LADO - 1 ? c + 1 : -1, c - LADO, c + LADO]) {
        if (v < 0 || v >= d.length || rotulo[v] || d[v]! < raio) continue;
        rotulo[v] = n;
        fila.push(v);
      }
    }
    areas.push(casas * CASA * CASA);
  }
  return { rotulo, areas };
}

/** Com o carro ali, algum caminho por onde se passava ficou cortado em dois? */
function corta(antes: Float32Array, depois: Float32Array, largura: number, minimo: number): boolean {
  const [a, b] = [pedacos(antes, largura), pedacos(depois, largura)];
  const partes = new Map<number, Set<number>>();
  for (let i = 0; i < antes.length; i++) {
    const [de, para] = [a.rotulo[i]!, b.rotulo[i]!];
    if (!de || !para || b.areas[para]! < minimo) continue;
    if (!partes.has(de)) partes.set(de, new Set());
    partes.get(de)!.add(para);
  }
  return [...partes.values()].some((p) => p.size > 1);
}

/** Onde se anda, de carro e a pé. Vem do mapa. */
export interface Pisos {
  pista(x: number, z: number): boolean;
  calcada(x: number, z: number): boolean;
}

/**
 * O carro parado atrapalha alguém? Olha o chão em volta, com o que já está nele, e vê se o carro corta em dois
 * o caminho dos outros. Não sabe de regra de trânsito nem de direção da rua: serve a rua, garagem e pátio.
 */
export function medirPassagem(carro: readonly Ponto[], obstaculos: readonly (readonly Ponto[])[], pisos: Pisos): { carros: Passagem; pedestres: boolean } {
  const cx = carro.reduce((s, p) => s + p[0], 0) / carro.length;
  const cz = carro.reduce((s, p) => s + p[1], 0) / carro.length;
  const alcance = MEIO * CASA;
  const perto = obstaculos.filter((o) => {
    const [xs, zs] = [o.map((p) => p[0]), o.map((p) => p[1])];
    return Math.min(...xs) < cx + alcance && Math.max(...xs) > cx - alcance && Math.min(...zs) < cz + alcance && Math.max(...zs) > cz - alcance;
  });
  const casas = { pista: new Uint8Array(LADO * LADO), calcada: new Uint8Array(LADO * LADO), carro: new Uint8Array(LADO * LADO) };
  for (let i = 0; i < LADO * LADO; i++) {
    const p: Ponto = [cx + ((i % LADO) - MEIO) * CASA, cz + (Math.floor(i / LADO) - MEIO) * CASA];
    const tomada = perto.some((o) => dentroDe(p, o));
    casas.pista[i] = Number(tomada || !pisos.pista(...p));
    casas.calcada[i] = Number(tomada || !pisos.calcada(...p));
    casas.carro[i] = Number(dentroDe(p, carro));
  }
  const comCarro = (base: Uint8Array) => base.map((o, i) => o | casas.carro[i]!);
  const [antes, depois] = [distancias(casas.pista), distancias(comCarro(casas.pista))];
  const carros = corta(antes, depois, NO_LIMITE, MINIMO) ? 'fechada' : corta(antes, depois, FOLGADA, MINIMO) ? 'apertada' : 'livre';
  return { carros, pedestres: !corta(distancias(casas.calcada), distancias(comCarro(casas.calcada)), PEDESTRE, 1.5) };
}
