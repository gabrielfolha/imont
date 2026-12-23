import type { FichaCarro } from '../carros';
import type { V3 } from './matematica';
import type { Jolt, JoltModulo } from './jolt';

/** Meia largura da carroceria (fração) por distância da ponta, em metros: cantos arredondados. */
const CANTO: [recuo: number, fracao: number][] = [
  [0, 0.8],
  [0.035, 0.9],
  [0.1, 0.965],
  [0.28, 1],
];

export interface Medidas {
  frente: number;
  traseira: number;
}

/** Pontas da carroceria no eixo Z do modelo (origem no meio do entre-eixos). */
export function pontas(f: FichaCarro): Medidas {
  const frente = f.entreEixos / 2 + f.balancoDianteiro;
  return { frente, traseira: frente - f.comprimento };
}

/** Contorno da carroceria visto de cima, em sentido horário, com `folga` para fora. */
export function contorno(f: FichaCarro, folga = 0): [x: number, z: number][] {
  const { frente, traseira } = pontas(f);
  const m = f.largura / 2;
  const lado: [number, number][] = [
    ...CANTO.map(([r, k]): [number, number] => [m * k + folga, frente - r + folga]),
    ...CANTO.map(([r, k]): [number, number] => [m * k + folga, traseira + r - folga]).reverse(),
  ];
  return [...lado, ...lado.map(([x, z]): [number, number] => [-x, z]).reverse()];
}

/** Pontos dos cascos convexos: carroceria de baixo e cabine. */
function cascos(f: FichaCarro): V3[][] {
  const cintura = f.altura * 0.62;
  const baixo: V3[] = [];
  for (const [x, z] of contorno(f)) {
    // laterais levemente fechadas embaixo e no alto; o ponto mais largo fica na altura do para-choque
    baixo.push([x * 0.94, f.vaoLivre + 0.03, z * 0.985], [x, 0.36, z], [x, 0.58, z], [x * 0.95, cintura, z * 0.96]);
  }
  const { frente, traseira } = pontas(f);
  const m = f.largura / 2;
  const cabine: V3[] = [];
  for (const s of [-1, 1]) {
    cabine.push(
      [s * m * 0.93, cintura - 0.02, frente - 1.05],
      [s * m * 0.93, cintura - 0.02, traseira + 0.06],
      [s * m * 0.74, f.altura, frente - 1.72],
      [s * m * 0.74, f.altura, traseira + 0.32],
    );
  }
  return [baixo, cabine];
}

function casco(J: Jolt, pontos: V3[]): JoltModulo.ConvexHullShapeSettings {
  const s = new J.ConvexHullShapeSettings();
  s.mMaxConvexRadius = 0.01;
  for (const p of pontos) {
    const v = new J.Vec3(...p);
    s.mPoints.push_back(v);
    J.destroy(v);
  }
  return s;
}

/**
 * Carroceria como dois cascos convexos mais os dois retrovisores.
 * `retrovisores` são os centros dos espelhos no espaço do modelo.
 */
export function formaCarro(J: Jolt, f: FichaCarro, retrovisores: V3[] = retrovisoresPadrao(f)): JoltModulo.Shape {
  const s = new J.StaticCompoundShapeSettings();
  const zero = new J.Vec3(0, 0, 0);
  const id = new J.Quat(0, 0, 0, 1);
  for (const c of cascos(f)) s.AddShapeShapeSettings(zero, id, casco(J, c), 0);
  for (const r of retrovisores) {
    // caixa menor que o espelho: raspão de 1 cm no plástico não conta
    const meia = new J.Vec3(0.07, 0.05, 0.045);
    const p = new J.Vec3(r[0], r[1], r[2] + 0.03);
    s.AddShapeShapeSettings(p, id, new J.BoxShapeSettings(meia, 0.01), 0);
    J.destroy(meia);
    J.destroy(p);
  }
  const forma = s.Create().Get();
  forma.AddRef();
  J.destroy(zero);
  J.destroy(id);
  return forma;
}

export function retrovisoresPadrao(f: FichaCarro): V3[] {
  const x = f.largura / 2 + 0.09;
  return [
    [x, 0.95, f.entreEixos / 2 - 0.56],
    [-x, 0.95, f.entreEixos / 2 - 0.56],
  ];
}
