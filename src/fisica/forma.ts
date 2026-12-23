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

/** Ângulos de entrada e de saída de um carro de passeio, para ficha que não diz os seus. */
const ANGULOS: readonly [number, number] = [15, 19];

/**
 * Por onde passa o fundo embaixo de uma ponta do carro: reto até `reto` metros depois do eixo e daí
 * subindo até a altura `ponta` no para-choque, para o carro raspar na rampa do ângulo da ficha.
 */
function fundoDaPonta(f: FichaCarro, balanco: number, graus: number): { reto: number; ponta: number } {
  const a = (graus * Math.PI) / 180;
  const fundo = f.vaoLivre + 0.03;
  // altura, a `d` metros do eixo, da rampa que encosta no pneu
  const rampa = (d: number) => f.raioRoda + d * Math.tan(a) - f.raioRoda / Math.cos(a);
  const reto = (fundo - rampa(0)) / Math.tan(a);
  return reto >= balanco ? { reto: balanco, ponta: fundo } : { reto, ponta: rampa(balanco) };
}

/** Pontos dos cascos convexos: carroceria de baixo e cabine. */
function cascos(f: FichaCarro): V3[][] {
  const cintura = f.altura * 0.62;
  const baixo: V3[] = [];
  const eixo = f.entreEixos / 2;
  const [entrada, saida] = f.angulos ?? ANGULOS;
  const naFrente = fundoDaPonta(f, pontas(f).frente * 0.985 - eixo, entrada);
  const atras = fundoDaPonta(f, -pontas(f).traseira * 0.985 - eixo, saida);
  for (const [x, z] of contorno(f)) {
    const { reto, ponta } = z > 0 ? naFrente : atras;
    const sinal = Math.sign(z);
    // laterais levemente fechadas embaixo e no alto; o ponto mais largo fica na altura do para-choque
    baixo.push(
      [x * 0.94, f.vaoLivre + 0.03, sinal * Math.min(Math.abs(z * 0.985), eixo + reto)], [x * 0.94, ponta, z * 0.985],
      [x, Math.max(0.36, ponta + 0.04), z], [x, 0.58, z], [x * 0.95, cintura, z * 0.96],
    );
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
 * Carroceria como dois cascos convexos mais os dois retrovisores, que levam 1 (esquerdo) e 2 (direito) como marca:
 * o mundo sabe por ela que o espelho encostou, e ele dobra em vez de segurar o carro.
 * `retrovisores` são os centros dos espelhos no espaço do modelo.
 */
export function formaCarro(J: Jolt, f: FichaCarro, retrovisores: V3[] = retrovisoresDe(f)): JoltModulo.Shape {
  const s = new J.StaticCompoundShapeSettings();
  const zero = new J.Vec3(0, 0, 0);
  const id = new J.Quat(0, 0, 0, 1);
  for (const c of cascos(f)) s.AddShapeShapeSettings(zero, id, casco(J, c), 0);
  for (const [i, r] of retrovisores.entries()) {
    // caixa menor que o espelho: raspão de 1 cm no plástico não conta
    const meia = new J.Vec3(0.07, 0.05, 0.045);
    const p = new J.Vec3(r[0], r[1], r[2] + 0.03);
    const caixa = new J.BoxShapeSettings(meia, 0.01);
    caixa.mUserData = i + 1;
    s.AddShapeShapeSettings(p, id, caixa, 0);
    J.destroy(meia);
    J.destroy(p);
  }
  const forma = s.Create().Get();
  forma.AddRef();
  J.destroy(zero);
  J.destroy(id);
  return forma;
}

/** Onde ficam os vidros dos dois retrovisores de fora: esquerdo e direito. */
export function retrovisoresDe(f: FichaCarro): V3[] {
  if (!f.espelho) return retrovisoresPadrao(f);
  const [x, y, z] = f.espelho;
  return [[x, y, z], [-x, y, z]];
}

/** Um lugar um pouco mais para fora e para a frente que o de qualquer carro: é a folga de quem planeja uma manobra. */
export function retrovisoresPadrao(f: FichaCarro): V3[] {
  const x = f.largura / 2 + 0.09;
  return [
    [x, 0.95, f.entreEixos / 2 - 0.56],
    [-x, 0.95, f.entreEixos / 2 - 0.56],
  ];
}
