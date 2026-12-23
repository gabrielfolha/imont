/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Bloco, type Indice, lerBloco } from '../src/real/formato';
import { type BlocoGerado, gerarBloco } from '../src/real/gerar';
import { Relevo } from '../src/real/relevo';

const pasta = fileURLToPath(new URL('../public/cidade/', import.meta.url));

/** O recorte do centro em que os testes medem: a cidade inteira tem mais de mil blocos. */
export const CENTRO = { i0: -2, j0: -1, i1: 0, j1: 1 };

/** Os nove blocos em volta de um ponto. */
export function emVolta({ x, z }: { x: number; z: number }): typeof CENTRO {
  const { lado } = JSON.parse(readFileSync(`${pasta}indice.json`, 'utf8')) as Indice;
  const [i, j] = [Math.floor(x / lado), Math.floor(z / lado)];
  return { i0: i - 1, j0: j - 1, i1: i + 1, j1: j + 1 };
}

/** A cidade gravada, lida do disco como o jogo lê pela rede: só os blocos do recorte (o índice sai só com eles). */
export function lerCidade(recorte = CENTRO): { indice: Indice; relevo: Relevo; blocos: Map<string, Bloco> } {
  const indice = JSON.parse(readFileSync(`${pasta}indice.json`, 'utf8')) as Indice;
  indice.blocos = indice.blocos.filter((k) => {
    const [i, j] = k.split('_').map(Number) as [number, number];
    return i >= recorte.i0 && i <= recorte.i1 && j >= recorte.j0 && j <= recorte.j1;
  });
  const bin = readFileSync(`${pasta}relevo.bin`);
  const relevo = new Relevo(indice.relevo, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer);
  const blocos = new Map<string, Bloco>();
  for (const k of indice.blocos) blocos.set(k, lerBloco(JSON.parse(readFileSync(`${pasta}b_${k}.json`, 'utf8')), indice.lado));
  return { indice, relevo, blocos };
}

/** A cidade toda, com cada bloco lido só quando alguém passa perto dele. */
export function cidadeSobPedido(): ReturnType<typeof lerCidade> & { emVoltaDe(i: number, j: number): void } {
  const c = lerCidade({ i0: 0, j0: 0, i1: -1, j1: -1 });
  const { blocos } = JSON.parse(readFileSync(`${pasta}indice.json`, 'utf8')) as Indice;
  const existe = new Set(blocos);
  return { ...c, emVoltaDe(i, j) {
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const k = `${a}_${b}`;
      if (existe.has(k) && !c.blocos.has(k)) c.blocos.set(k, lerBloco(JSON.parse(readFileSync(`${pasta}b_${k}.json`, 'utf8')), c.indice.lado));
    }
  } };
}

/** Gera um bloco com os vizinhos que existem, como o jogo faz. */
export function gerar(c: ReturnType<typeof lerCidade>, i: number, j: number): BlocoGerado {
  const vizinhos: Bloco[] = [];
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (c.blocos.has(`${a}_${b}`)) vizinhos.push(c.blocos.get(`${a}_${b}`)!);
  return gerarBloco(i, j, c.indice.lado, vizinhos, c.relevo.altura, Object.values(c.indice.lotes ?? {}));
}
