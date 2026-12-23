import type { FichaCarro } from '../carros';
import { geometriaDirecao } from '../fisica/direcao';
import { contorno } from '../fisica/forma';
import { noMapa } from './arredores';
import type { Pisos } from './passagem';
import type { Ponto } from './via';

/** Um carro no chão: meio do entre-eixos e para onde aponta. */
export interface Parado {
  ficha: FichaCarro;
  x: number;
  z: number;
  rumo: number;
}

/** Chegou a esta distância (m) de onde estava: saiu. */
const SAIU = 3.2;
/** Um motorista comum desiste depois de trocar de sentido tantas vezes. */
const TROCAS = 6;
const PASSO = 0.3;
/** Um dedo de cada lado para não raspar, em metros. */
const DEDO = 0.03;
/** Casas em que duas posições contam como a mesma: metros e radianos. */
const [CASA, GIRO] = [0.28, 0.16];
const MAXIMO = 4000;

/** Dois contornos convexos se tocam? */
export function tocam(a: readonly Ponto[], b: readonly Ponto[]): boolean {
  for (const [p, q] of [[a, b], [b, a]] as const) {
    for (let i = 0; i < p.length; i++) {
      const [u, v] = [p[i]!, p[(i + 1) % p.length]!];
      const [nx, nz] = [v[1] - u[1], u[0] - v[0]];
      let [p0, p1, q0, q1] = [Infinity, -Infinity, Infinity, -Infinity];
      for (const [x, z] of p) [p0, p1] = [Math.min(p0, x * nx + z * nz), Math.max(p1, x * nx + z * nz)];
      for (const [x, z] of q) [q0, q1] = [Math.min(q0, x * nx + z * nz), Math.max(q1, x * nx + z * nz)];
      if (p1 <= q0 || q1 <= p0) return false;
    }
  }
  return true;
}

export const rodasNoChao = ({ ficha: f, x, z, rumo }: Parado): Ponto[] => {
  const [d, t, e] = [f.bitolaDianteira / 2, f.bitolaTraseira / 2, f.entreEixos / 2];
  return noMapa([[d, e], [-d, e], [t, -e], [-t, -e]], x, z, rumo);
};

/**
 * Este carro consegue sair de onde está, com algumas idas e vindas? Experimenta volante todo para um lado, reto e
 * todo para o outro, para a frente e de ré, sem encostar em nada e sem subir na calçada mais do que já está.
 */
export function consegueSair(carro: Parado, emVolta: readonly (readonly Ponto[])[], pisos: Pisos): boolean {
  const { ficha } = carro;
  const corpo = contorno(ficha).map(([x, z]): Ponto => [x + Math.sign(x) * DEDO, z + Math.sign(z) * DEDO]);
  const tamanho = Math.max(...corpo.map(([x, z]) => Math.hypot(x, z)));
  const perto = emVolta.filter((o) => o.some(([x, z]) => Math.hypot(x - carro.x, z - carro.z) < SAIU + tamanho + 6));
  const caixas = perto.map((pontos) => {
    const x = pontos.reduce((s, p) => s + p[0], 0) / pontos.length;
    const z = pontos.reduce((s, p) => s + p[1], 0) / pontos.length;
    return { pontos, x, z, raio: Math.max(...pontos.map((p) => Math.hypot(p[0] - x, p[1] - z))) };
  });
  const fora = (p: Parado) => rodasNoChao(p).filter(([x, z]) => !pisos.pista(x, z)).length;
  const jaFora = fora(carro);
  const cabe = (p: Parado) => {
    const meu = noMapa(corpo, p.x, p.z, p.rumo);
    return fora(p) <= jaFora && !caixas.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.raio + tamanho && tocam(meu, o.pontos));
  };
  const curva = Math.tan(geometriaDirecao(ficha).estercoMaximo) / ficha.entreEixos;
  const vistos = new Set<string>();
  // em ondas: primeiro tudo que se alcança sem trocar de sentido, depois com uma troca, e assim por diante
  let onda: { p: Parado; sentido: 1 | -1 }[] = [{ p: carro, sentido: 1 }, { p: carro, sentido: -1 }];
  for (let trocas = 0, total = 0; trocas <= TROCAS && onda.length; trocas++) {
    const proxima: typeof onda = [];
    while (onda.length) {
      const { p, sentido } = onda.pop()!;
      const chave = `${Math.round((p.x - carro.x) / CASA)},${Math.round((p.z - carro.z) / CASA)},${Math.round((p.rumo - carro.rumo) / GIRO)},${sentido}`;
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      if (++total > MAXIMO) return false;
      if (p !== carro) proxima.push({ p, sentido: sentido === 1 ? -1 : 1 });
      for (const k of [curva, 0, -curva]) {
        const q = andar(p, sentido * PASSO, k);
        if (!cabe(q)) continue;
        if (Math.hypot(q.x - carro.x, q.z - carro.z) > SAIU) return true;
        onda.push({ p: q, sentido });
      }
    }
    onda = proxima;
  }
  return false;
}

/** Anda `d` metros com a curva `k` (1/raio), que vale para o eixo de trás. */
function andar({ ficha, x, z, rumo }: Parado, d: number, k: number): Parado {
  const e = ficha.entreEixos / 2;
  const meio = rumo + (d * k) / 2;
  const novo = rumo + d * k;
  return {
    ficha, rumo: novo,
    x: x - Math.sin(rumo) * e + Math.sin(meio) * d + Math.sin(novo) * e,
    z: z - Math.cos(rumo) * e + Math.cos(meio) * d + Math.cos(novo) * e,
  };
}
