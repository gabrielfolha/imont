/// <reference types="node" />
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { type Bloco, type Indice, lerBloco } from '../src/real/formato';
import { type BlocoGerado, gerarBloco } from '../src/real/gerar';
import { Relevo } from '../src/real/relevo';

const pasta = fileURLToPath(new URL('../public/cidade/', import.meta.url));

/** A cidade gravada, lida do disco como o jogo lê pela rede. */
export function lerCidade(): { indice: Indice; relevo: Relevo; blocos: Map<string, Bloco> } {
  const indice = JSON.parse(readFileSync(`${pasta}indice.json`, 'utf8')) as Indice;
  const bin = readFileSync(`${pasta}relevo.bin`);
  const relevo = new Relevo(indice.relevo, bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.byteLength) as ArrayBuffer);
  const blocos = new Map<string, Bloco>();
  for (const k of indice.blocos) blocos.set(k, lerBloco(JSON.parse(readFileSync(`${pasta}b_${k}.json`, 'utf8')), indice.lado));
  return { indice, relevo, blocos };
}

/** Gera um bloco com os vizinhos que existem, como o jogo faz. */
export function gerar(c: ReturnType<typeof lerCidade>, i: number, j: number): BlocoGerado {
  const vizinhos: Bloco[] = [];
  for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) if (c.blocos.has(`${a}_${b}`)) vizinhos.push(c.blocos.get(`${a}_${b}`)!);
  return gerarBloco(i, j, c.indice.lado, vizinhos, c.relevo.altura, Object.values(c.indice.lotes ?? {}));
}
