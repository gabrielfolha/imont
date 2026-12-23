import { soltarPecas } from '../marcos/bloco';
import { type Bloco, type Indice, chaveBloco, lerBloco } from './formato';
import type { MalhaCrua } from './fachadas';
import { detalharBloco, gerarBloco } from './gerar';
import type { Detalhe, Pedido, Resposta } from './gerador';
import { plantaDe } from './planta';
import { Relevo } from './relevo';

let indice: Indice;
let base = '';
let relevo: Promise<Relevo>;
const blocos = new Map<string, Promise<Bloco | null>>();
let gravados = new Set<string>();
/** Quantos blocos lidos ficam guardados: os mais antigos saem, a memória não cresce com o passeio. */
const GUARDADOS = 120;

/** Lê um bloco uma vez só; quem não tem arquivo é campo. */
function bloco(i: number, j: number): Promise<Bloco | null> {
  const k = chaveBloco(i, j);
  let p = blocos.get(k);
  // quem foi pedido agora vai para o fim da fila
  if (p) blocos.delete(k);
  if (!p) {
    p = gravados.has(k) ? fetch(`${base}b_${k}.json`).then((r) => r.json()).then((cru) => lerBloco(cru, indice.lado)) : Promise.resolve(null);
  }
  blocos.set(k, p);
  for (const velho of blocos.keys()) {
    if (blocos.size <= GUARDADOS) break;
    blocos.delete(velho);
  }
  return p;
}

/** Dentro do obreiro, `self` é ele mesmo; o tipo da página não sabe disso. */
const eu = self as unknown as { onmessage: (e: MessageEvent<Pedido>) => void; postMessage(m: (Resposta | Detalhe) & { senha: number }, soltar: ArrayBuffer[]): void };
const soltarCruas = (malhas: readonly MalhaCrua[]) => malhas.flatMap((x) => [...x.atributos.map((a) => a.vetor.buffer), x.indices.buffer]);

eu.onmessage = async (e) => {
  const m = e.data;
  if (m.tipo === 'abrir') {
    ({ indice, base } = m);
    gravados = new Set(indice.blocos);
    relevo = fetch(`${base}relevo.bin`).then((r) => r.arrayBuffer()).then((b) => new Relevo(indice.relevo, b));
    return;
  }
  const antes = performance.now();
  const lotes = Object.values(indice.lotes ?? {});
  const pedidos: Promise<Bloco | null>[] = [];
  for (let b = m.j - 1; b <= m.j + 1; b++) for (let a = m.i - 1; a <= m.i + 1; a++) pedidos.push(bloco(a, b));
  const vizinhos = (await Promise.all(pedidos)).filter((b): b is Bloco => b !== null);
  if (m.tipo === 'detalhar') {
    const d = detalharBloco(m.i, m.j, indice.lado, vizinhos, (await relevo).altura, lotes);
    eu.postMessage({ ...d, ms: performance.now() - antes, senha: m.senha }, [...soltarCruas(d.malhas), ...soltarPecas(d.comercio)] as ArrayBuffer[]);
    return;
  }
  let gerado: ReturnType<typeof gerarBloco>;
  try {
    gerado = gerarBloco(m.i, m.j, indice.lado, vizinhos, (await relevo).altura, lotes);
  } catch (e) {
    // nem assim o bloco some: sai só com as ruas dele, sem olhar os vizinhos
    gerado = gerarBloco(m.i, m.j, indice.lado, vizinhos.filter((b) => b.i === m.i && b.j === m.j), (await relevo).altura, []);
    gerado.avisos.push(`bloco ${m.i}_${m.j} inteiro: ${e instanceof Error ? e.message : String(e)}`);
  }
  const meu = vizinhos.find((b) => b.i === m.i && b.j === m.j);
  const resposta: Resposta = { ...gerado, planta: meu ? plantaDe(meu) : null, ms: performance.now() - antes };
  const soltar = gerado.malhas.flatMap((x) => [x.posicoes.buffer, x.normais.buffer, x.uvs.buffer, x.indices.buffer, ...(x.cores ? [x.cores.buffer] : [])]).concat(soltarCruas(gerado.predios), soltarPecas(gerado.comercio));
  eu.postMessage({ ...resposta, senha: m.senha }, soltar as ArrayBuffer[]);
};
