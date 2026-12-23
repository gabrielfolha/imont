/*
 * OS NÚMEROS DE VERDADE DAS RUAS (public/cidade/numeros.json), feitos por ferramentas/cidade/numeros.mjs a partir do Cadastro
 * Nacional de Endereços do IBGE. Aqui não há endereço nenhum: só quanto a numeração marca, de 10 em 10, no começo e no fim
 * de cada trecho reto de rua. O que está no meio é conta.
 *
 *   ruas["Rua Tal"]   os fios dela: [trocado, x, z, n, dx, dz, dn, dx, dz, dn...]
 *     trocado         1 se os pares ficam à esquerda de quem segue a numeração crescendo; o comum é à direita
 *     x, z            metros da cidade; n, o número dividido por 10. Do segundo ponto em diante, a diferença para o anterior
 *
 * Os fios valem pelo lugar, e não pelo índice da rua: se o mapa for gerado de novo, eles continuam servindo.
 */

interface PontoDoFio {
  x: number;
  z: number;
  n: number;
}

interface Fio {
  trocado: boolean;
  pontos: readonly PontoDoFio[];
}

export interface NumerosDaQuadra {
  /** O número no começo e no fim dela. */
  n0: number;
  n1: number;
  trocado: boolean;
}

/** Uma ponta de quadra a mais que isto (m) do fio não é dele. */
const DELE = 18;

/** O número do ponto do fio mais perto deste. */
function noFio({ pontos }: Fio, { x, z }: { x: number; z: number }): { n: number; longe: number } {
  let melhor = { n: 0, longe: Infinity };
  for (let k = 1; k < pontos.length; k++) {
    const [a, b] = [pontos[k - 1]!, pontos[k]!];
    const [dx, dz] = [b.x - a.x, b.z - a.z];
    const f = Math.min(1, Math.max(0, ((x - a.x) * dx + (z - a.z) * dz) / (dx * dx + dz * dz || 1)));
    const longe = Math.hypot(x - a.x - dx * f, z - a.z - dz * f);
    if (longe < melhor.longe) melhor = { n: a.n + (b.n - a.n) * f, longe };
  }
  return melhor;
}

export class Numeros {
  constructor(private readonly ruas: ReadonlyMap<string, readonly Fio[]>) {}

  tem(nome: string): boolean {
    return this.ruas.has(nome);
  }

  /** Os números de uma quadra que vai de `a` a `b`; nulo se o cadastro não passou por ela. */
  da(nome: string, a: { x: number; z: number }, b: { x: number; z: number }): NumerosDaQuadra | null {
    let melhor: NumerosDaQuadra | null = null;
    let menor = DELE;
    for (const fio of this.ruas.get(nome) ?? []) {
      const [p, q] = [noFio(fio, a), noFio(fio, b)];
      const longe = Math.max(p.longe, q.longe);
      if (longe >= menor || p.n === q.n) continue;
      menor = longe;
      melhor = { n0: p.n, n1: q.n, trocado: fio.trocado };
    }
    return melhor;
  }
}

export function lerNumeros(cru: unknown): Numeros {
  const { ruas } = cru as { ruas: Record<string, number[][]> };
  return new Numeros(new Map(Object.entries(ruas).map(([nome, fios]) => [nome, fios.map(([trocado, ...l]): Fio => {
    let [x, z, n] = [0, 0, 0];
    const pontos: PontoDoFio[] = [];
    for (let k = 0; k < l.length; k += 3) {
      [x, z, n] = [x + l[k]!, z + l[k + 1]!, n + l[k + 2]!];
      pontos.push({ x, z, n: n * 10 });
    }
    return { trocado: trocado === 1, pontos };
  })])));
}

export async function carregarNumeros(base: string): Promise<Numeros> {
  return lerNumeros(await (await fetch(`${base}numeros.json`)).json());
}
