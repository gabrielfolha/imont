import type { Pose } from '../../mapa/vaga';
import type { Sitio } from './sitio';

/** Por onde o cliente vem ou vai: uma linha reta ao longo da guia, nas coordenadas do restaurante. */
export interface Trajeto {
  de: Pose;
  ate: Pose;
}

/** De quanto em quanto se olha a rua, e a meia largura do que precisa estar livre, em metros. */
const PASSO = 0.5;
const MEIA = 0.95;
/** De quão longe ele vem e até onde vai. */
const VEM = 26;
const VAI = 60;
/** Um carro parado mais perto que isto (m) da linha está nela. */
const NA_LINHA = 2.1;
const FILA = 5.4;
/** Quem vai embora se afasta da guia até um destes (m): o primeiro em que a rua está livre ou, com carro parado em todos, o que vai mais longe. */
const NO_MEIO = [1.5, 2.6, 3.4] as const;
/** Mais torto que isto (rad), não sai de frente pela rua. */
const TORTO = 0.6;

const seguinte = (p: Pose, d: number): Pose => ({ ...p, x: p.x + Math.sin(p.rumo) * d, z: p.z + Math.cos(p.rumo) * d });

/** Quantos metros de rua lisa há a partir de `p`, no rumo dele ou de ré, até `maximo`. */
function lisa(s: Sitio, p: Pose, sentido: 1 | -1, maximo: number, para: (q: Pose) => boolean = () => false): number {
  const [cx, cz] = [Math.cos(p.rumo) * MEIA, -Math.sin(p.rumo) * MEIA];
  for (let d = PASSO; d <= maximo; d += PASSO) {
    // para-choque incluído
    const q = seguinte(p, sentido * (d + 2.4));
    if (!s.rodavel(q.x + cx, q.z + cz) || !s.rodavel(q.x - cx, q.z - cz) || para(seguinte(p, sentido * d))) return d - PASSO;
  }
  return maximo;
}

const naFila = (outros: readonly Pose[], q: Pose): boolean => outros.some((o) => (o.y ?? 0) < 1.6 && Math.abs(o.z - q.z) < NA_LINHA && Math.abs(o.x - q.x) < FILA);

/** O cliente vem pela rua até parar aqui. Com outro carro no caminho, aparece logo depois dele. */
export function daRuaAte(s: Sitio, ate: Pose, outros: readonly Pose[]): Trajeto {
  return { de: seguinte(ate, -lisa(s, ate, -1, VEM, (q) => naFila(outros, q))), ate };
}

/** Daqui até o fim da rua, no meio da pista; nulo se o carro está virado para outro lado. */
export function ruaAfora(s: Sitio, de: Pose, outros: readonly Pose[] = []): Pose | null {
  const torto = Math.atan2(Math.sin(de.rumo - Math.PI / 2), Math.cos(de.rumo - Math.PI / 2));
  if (Math.abs(torto) > TORTO) return null;
  const linhas = NO_MEIO.map((m) => {
    const pista: Pose = { x: de.x, z: Math.min(de.z, -s.frente.guia - m), rumo: Math.PI / 2 };
    // o que está do lado, ainda na vaga, ele contorna na saída
    return { pista, d: lisa(s, pista, 1, VAI, (q) => q.x > de.x + FILA && naFila(outros, q)) };
  });
  const maior = Math.max(...linhas.map((l) => l.d));
  if (maior < 8) return null;
  const { pista, d } = linhas.find((l) => l.d === maior)!;
  return seguinte(pista, d);
}
