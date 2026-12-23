import { tipoDoPredio } from '../marcos/bloco';
import { CENTRO, MIOLO } from './centro';
import type { Bloco, Predio } from './formato';
import { sorteio } from './predios';
import { semente } from './trechos';

/*
 * O vazio que o preparo da cidade murou na beira das ruas do centro. No miolo comercial terreno parado é exceção: quem não é
 * estacionamento nem propaganda tem loja baixa, às vezes recuada com um pátio na frente. Fora dele, metade continua murada.
 */

/** Largura de uma loja de rua. */
const LOJA = 8.5;
/** Mais raso que isto não cabe loja nenhuma. */
const RASO = 5.5;
/** Quanto a loja recuada deixa de pátio: menos que uma vaga, para ninguém estacionar em cima da calçada. */
const PATIO = [2.6, 3.6] as const;

export function comMiolo(b: Bloco): Bloco {
  if (b.predios.some((p) => p.uso === 'terreno')) b.predios = b.predios.flatMap(aproveitar);
  return b;
}

function aproveitar(p: Predio): Predio[] {
  const [a, b, d, c] = p.contorno;
  if (p.uso !== 'terreno' || p.contorno.length !== 4 || p.frente !== 0 || !a || !b || !c || !d) return [p];
  const longe = Math.hypot((a[0] + b[0]) / 2, (a[1] + b[1]) / 2);
  const [largura, fundo] = [Math.hypot(b[0] - a[0], b[1] - a[1]), Math.min(Math.hypot(c[0] - a[0], c[1] - a[1]), Math.hypot(d[0] - b[0], d[1] - b[1]))];
  if (longe > CENTRO || largura < 5 || fundo < RASO || tipoDoPredio(p)) return [p];
  const r = sorteio(semente(p.semente, Math.round(a[0]), Math.round(a[1])));
  // no miolo, muro comprido nenhum fica inteiro
  if (r() > (longe >= MIOLO ? 0.5 : largura > 12 ? 1 : 0.88)) return [p];
  const n = Math.max(1, Math.round(largura / LOJA));
  const entre = (q: readonly [number, number], s: readonly [number, number], k: number): [number, number] => [q[0] + (s[0] - q[0]) * k, q[1] + (s[1] - q[1]) * k];
  return Array.from({ length: n }, (_, i): Predio => {
    const sorte = r();
    const patio = PATIO[0] + (PATIO[1] - PATIO[0]) * r();
    const recuo = sorte > 0.72 && fundo > 9 ? patio / fundo : 0;
    const altos = r();
    const [f0, f1, t0, t1] = [entre(a, b, i / n), entre(a, b, (i + 1) / n), entre(c, d, i / n), entre(c, d, (i + 1) / n)];
    const quadra = { ...p, semente: semente(p.semente, i, 7) % 65536 };
    // de vez em quando sobra um lote murado entre as lojas
    if (n > 1 && sorte < 0.08) return { ...quadra, contorno: [f0, f1, t1, t0] };
    return { ...quadra, uso: 'loja', andares: altos < 0.22 ? 2 : 1, contorno: [entre(f0, t0, recuo), entre(f1, t1, recuo), t1, t0] };
  });
}
