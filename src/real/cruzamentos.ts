import type { Braco, Cruzamento } from './formato';
import type { NomeMalha, P3, Tecelao } from './malha';
import { altoDe, coroa, foraDe, noQuadro, quadroDe } from './perfil';

/** Um braço visto de dentro do cruzamento: direção para fora e as linhas do corte dos dois lados. */
interface Chegada {
  braco: Braco;
  /** Direção para fora do cruzamento. */
  dx: number;
  dz: number;
  rumo: number;
  /** Pontos das linhas 0 a 8 à esquerda e à direita de quem olha para fora. */
  esquerda: P3[];
  direita: P3[];
  guiaEsquerda: boolean;
  guiaDireita: boolean;
}

function chegada(b: Braco): Chegada {
  const q = quadroDe(b.estacao);
  const sinal = b.sai ? 1 : -1;
  const [dx, dz] = [Math.sin(b.estacao.rumo) * sinal, Math.cos(b.estacao.rumo) * sinal];
  // a esquerda de quem olha para fora é a esquerda das estações quando a peça sai, e a direita quando ela chega
  const lado = (esquerdaDeFora: boolean): P3[] => {
    const daEstacao = esquerdaDeFora === b.sai ? 1 : -1;
    const calcada = b.calcada[daEstacao > 0 ? 0 : 1];
    const fora = foraDe(b.g, calcada);
    const alto = altoDe(b.g, calcada, 0);
    return fora.map((f, k) => noQuadro(q, daEstacao * f, alto[k]!));
  };
  const c = (esquerdaDeFora: boolean) => b.calcada[(esquerdaDeFora === b.sai ? 1 : -1) > 0 ? 0 : 1] > 0;
  return { braco: b, dx, dz, rumo: Math.atan2(dx, dz), esquerda: lado(true), direita: lado(false), guiaEsquerda: c(true), guiaDireita: c(false) };
}

const PASSOS = 6;

/**
 * A curva de uma linha do corte entre dois braços vizinhos: sai de `a` na direção do braço, dobra no ponto em que
 * as duas bordas se encontrariam e chega em `b`. Devolve nulo se as bordas não se encontram do lado do cruzamento.
 */
function quina(a: P3, da: readonly [number, number], b: P3, db: readonly [number, number]): [number, number] | null {
  const det = da[0] * db[1] - da[1] * db[0];
  if (Math.abs(det) < 0.05) return null;
  const u = ((b[0] - a[0]) * db[1] - (b[2] - a[2]) * db[0]) / det;
  const v = ((b[0] - a[0]) * da[1] - (b[2] - a[2]) * da[0]) / det;
  if (u > 0.02 || v > 0.02) return null;
  return [a[0] + da[0] * u, a[2] + da[1] * u];
}

/** Asfalto do miolo e as esquinas (sarjeta, guia, calçada) de um cruzamento, casados ponto a ponto com as peças de rua. */
export function tecerCruzamento(t: Tecelao, c: Cruzamento): void {
  const bs = c.bracos.map(chegada).sort((p, q) => p.rumo - q.rumo);
  if (bs.length === 0) return;
  const piso = (bs.find((b) => b.braco.tipo !== 'servico') ?? bs[0]!).braco.piso;
  const meio: P3 = [c.x, c.y + bs.reduce((s, b) => s + coroa(b.braco.g), 0) / bs.length, c.z];
  /** Contorno do asfalto, em volta, para a esquerda. */
  const contorno: P3[] = [];

  bs.forEach((bi, i) => {
    const bj = bs[(i + 1) % bs.length]!;
    contorno.push(bi.direita[1]!, bi.direita[0]!, bi.esquerda[1]!);
    // a esquina entre a esquerda deste braço e a direita do seguinte; um braço só dá a volta em si mesmo (rua sem saída)
    const [A, B] = [bi.esquerda, bj.direita];
    const pontas = [1, 2, 3, 4, 5, 6, 7].map((k) => quina(A[k]!, [bi.dx, bi.dz], B[k]!, [bj.dx, bj.dz]));
    const dobra = pontas.every((q) => q !== null);
    const curvas: P3[][] = [];
    for (let k = 1; k <= 8; k++) {
      const [a, b] = [A[k]!, B[k]!];
      let q: [number, number];
      if (dobra) q = pontas[Math.min(k, 7) - 1]!;
      else if (bi === bj) {
        const meia = Math.hypot(b[0] - a[0], b[2] - a[2]) / 2;
        q = [(a[0] + b[0]) / 2 - bi.dx * meia * 1.6, (a[2] + b[2]) / 2 - bi.dz * meia * 1.6];
      } else q = [(a[0] + b[0]) / 2, (a[2] + b[2]) / 2];
      const curva: P3[] = [];
      for (let n = 0; n <= PASSOS; n++) {
        const f = n / PASSOS;
        const [wa, wq, wb] = [(1 - f) * (1 - f), 2 * f * (1 - f), f * f];
        curva.push(n === 0 ? a : n === PASSOS ? b : [wa * a[0] + wq * q[0] + wb * b[0], a[1] + (b[1] - a[1]) * f, wa * a[2] + wq * q[1] + wb * b[2]]);
      }
      curvas.push(curva);
    }
    const comGuia = bi.guiaEsquerda || bj.guiaDireita;
    const nomes: NomeMalha[] = comGuia ? ['sarjeta', 'guia', 'guia', 'guia', 'calcada', 'calcada'] : [piso, 'terra', 'terra', 'terra', 'terra', 'terra'];
    for (let k = 0; k < 6; k++) t.fita(nomes[k]!, curvas[k]!, curvas[k + 1]!);
    const m = curvas[6]![PASSOS >> 1]!;
    t.fita('saia', curvas[6]!, curvas[7]!, [m[0] - c.x, 0, m[2] - c.z]);
    contorno.push(...curvas[0]!.slice(1, -1));
  });

  const centro = t.ponto(piso, meio);
  const ids = contorno.map((p) => t.ponto(piso, p));
  ids.forEach((id, k) => t.tri(piso, centro, id, ids[(k + 1) % ids.length]!));
}
