import { O, type Osso } from '../esqueleto';
import type { Campo } from './juntas';
import { pintarAosPoucos, porPregas } from './pregas';

/**
 * A pele de uma pessoa, preparada por ferramentas/corpo/preparar.mjs. Corpo base: MakeHuman, CC0.
 * Os pontos vêm em ordem: os do nível de longe, os que o do meio soma e os que o de perto soma.
 */
export interface DadosDoCorpo {
  /** Quantos pontos cada nível usa, do de perto para o de longe, já com os dois lados. */
  niveis: readonly NivelDaPele[];
  /** Posição (homem) e diferença de cada variação, em metros, só do lado esquerdo. */
  campos: Record<Campo, Float32Array>;
  /** Pontos do lado esquerdo e do meio. */
  metade: number;
  /** Para cada ponto da pele inteira, o ponto guardado de onde ele sai, e o lado (1 esquerdo, -1 direito). */
  de: Uint16Array;
  lado: Int8Array;
  /** Quatro ossos e pesos (somam 255) por ponto. */
  ossos: Uint8Array;
  pesos: Uint8Array;
  /** Quanto de céu o ponto vê, de 0 a 1. */
  luz: Float32Array;
  pontos: number;
}

export interface NivelDaPele {
  faces: Uint16Array;
}

interface Cabecalho {
  campos: Campo[];
  ossos: Osso[];
  passo: number;
  pontos: number[];
  triangulos: number[];
  meio: number[];
}

const volta = (z: number) => (z & 1 ? -((z + 1) >> 1) : z >> 1);

/** Desfaz a gravação: campos em diferenças, metade da malha espelhada para o outro lado. */
export function lerDados(b: Uint8Array): DadosDoCorpo {
  const tamanho = new DataView(b.buffer, b.byteOffset).getUint32(0, true);
  const c = JSON.parse(new TextDecoder().decode(b.subarray(4, 4 + tamanho))) as Cabecalho;
  let o = 4 + tamanho;
  const pega = (n: number) => b.subarray(o, (o += n));
  const n = c.pontos.at(-1)!;
  const total = c.campos.length * 3 * n;
  const [baixo, alto, quem, quanto, brilho] = [pega(total), pega(total), pega(n * 4), pega(n * 4), pega(n)];
  const campos = {} as Record<Campo, Float32Array>;
  let q = 0;
  for (const nome of c.campos) {
    const f = (campos[nome] = new Float32Array(n * 3));
    for (let k = 0; k < 3; k++) for (let i = 0, soma = 0; i < n; i++, q++) f[i * 3 + k] = (soma += volta(baixo[q]! | (alto[q]! << 8))) * c.passo;
  }
  // o outro lado: tudo que não está na linha do meio ganha um gêmeo
  const noMeio = new Set(c.meio);
  const gemeo = new Uint16Array(n);
  let pontos = n;
  for (let i = 0; i < n; i++) gemeo[i] = noMeio.has(i) ? i : pontos++;
  const de = new Uint16Array(pontos);
  const lado = new Int8Array(pontos);
  const [ossos, pesos, luz] = [new Uint8Array(pontos * 4), new Uint8Array(pontos * 4), new Float32Array(pontos)];
  const id = c.ossos.map((x) => O[x]);
  const outro = c.ossos.map((x) => O[(x.endsWith('E') ? `${x.slice(0, -1)}D` : x.endsWith('D') ? `${x.slice(0, -1)}E` : x) as Osso]);
  for (let i = 0; i < n; i++) for (const [j, s] of [[i, 1], [gemeo[i]!, -1]] as const) {
    if (s < 0 && j === i) continue;
    de[j] = i;
    lado[j] = s;
    luz[j] = brilho[i]! / 255;
    for (let k = 0; k < 4; k++) {
      ossos[j * 4 + k] = (s > 0 ? id : outro)[quem[k * n + i]!]!;
      pesos[j * 4 + k] = quanto[k * n + i]!;
    }
  }
  const soma = c.triangulos.reduce((a, x) => a + x, 0) * 3;
  const [ib, ia] = [pega(soma), pega(soma)];
  q = 0;
  const niveis = c.triangulos.map((t) => {
    const faces = new Uint16Array(t * 6);
    for (let f = 0, ant = 0; f < t; f++, q += 3) {
      const le = (k: number) => volta(ib[q + k]! | (ia[q + k]! << 8));
      const [d0, d1, d2] = [le(0), le(1), le(2)];
      const a = (ant += d0);
      const tri = [a, a + d1, a + d2] as const;
      faces.set(tri, f * 6);
      faces.set([gemeo[tri[0]]!, gemeo[tri[2]]!, gemeo[tri[1]]!], f * 6 + 3);
    }
    return { faces };
  });
  return { niveis, campos, metade: n, de, lado, ossos, pesos, luz, pontos };
}

let dados: DadosDoCorpo | null = null;
const esperando: (() => void)[] = [];

export const dadosDoCorpo = (): DadosDoCorpo | null => dados;

/** Entrega os dados já lidos (o teste em Node lê do disco). */
export function porDados(b: Uint8Array): void {
  dados = lerDados(b);
  for (const f of esperando.splice(0)) f();
}

/** Chama agora, se o corpo já chegou, ou quando chegar. */
export function quandoHouverCorpo(f: () => void): void {
  if (dados) f();
  else esperando.push(f);
}

let pedido: Promise<void> | null = null;
/** Busca o corpo e as pregas da roupa uma vez só. Quem foi criado antes aparece quando eles chegarem. */
export function carregarCorpo(base: string): Promise<void> {
  const ler = async (nome: string) => {
    const r = await fetch(`${base}pessoas/${nome}`);
    if (!r.ok || !r.body) throw new Error(`${nome}: ${r.status}`);
    return new Uint8Array(await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  };
  return (pedido ??= (async () => {
    const [corpo, pregas] = await Promise.all([ler('corpo.bin'), ler('pregas.bin')]);
    porPregas(pregas);
    await pintarAosPoucos();
    dados = lerDados(corpo);
    // são dezenas de malhas à espera: tecidas de uma vez, travam a rua
    for (const f of esperando.splice(0)) {
      f();
      await new Promise((r) => setTimeout(r));
    }
  })());
}
