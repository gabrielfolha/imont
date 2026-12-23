/**
 * A forma de um carro num lugar só: física, sensor, nota da vaga, planejador e desenho no mapa usam a mesma.
 * Ela vem medida da malha (`FichaCarro.lataria`); ficha sem medida leva uma caixa de cantos arredondados.
 */

import type { FichaCarro } from '../carros';
import type { V3 } from './matematica';
import type { Jolt, JoltModulo } from './jolt';

type P2 = [x: number, z: number];

/** Meia largura da carroceria (fração) por distância da ponta, em metros: os cantos da caixa. */
const CANTO: [recuo: number, fracao: number][] = [
  [0, 0.8],
  [0.035, 0.9],
  [0.1, 0.965],
  [0.28, 1],
];

const MM = 0.001;

export interface Medidas {
  frente: number;
  traseira: number;
}

/** Pontas da carroceria no eixo Z do modelo (origem no meio do entre-eixos). */
export function pontas(f: FichaCarro): Medidas {
  if (f.lataria) {
    const c = f.lataria.contorno;
    return { frente: c[1]! * MM, traseira: c.at(-1)! * MM };
  }
  const frente = f.entreEixos / 2 + f.balancoDianteiro;
  return { frente, traseira: frente - f.comprimento };
}

/** Lado esquerdo do contorno, da frente para trás. */
function meioContorno(f: FichaCarro): P2[] {
  if (f.lataria) return pares(f.lataria.contorno);
  const { frente, traseira } = pontas(f);
  const m = f.largura / 2;
  return [
    ...CANTO.map(([r, k]): P2 => [m * k, frente - r]),
    ...CANTO.map(([r, k]): P2 => [m * k, traseira + r]).reverse(),
  ];
}

const pares = (v: readonly number[]): P2[] => Array.from({ length: v.length / 2 }, (_, i) => [v[i * 2]! * MM, v[i * 2 + 1]! * MM]);

/** Põe o lado direito, que é o espelho do esquerdo. */
const inteiro = (lado: readonly P2[]): P2[] => [...lado, ...lado.filter(([x]) => x > 0).map(([x, z]): P2 => [-x, z]).reverse()];

/** Contorno convexo da carroceria visto de cima, em sentido horário, com cada lado `folga` para fora. */
export function contorno(f: FichaCarro, folga = 0): P2[] {
  const c = inteiro(meioContorno(f));
  if (!folga) return c;
  const normais = c.map(([x, z], i): P2 => {
    const [u, v] = c[(i + 1) % c.length]!;
    const t = Math.hypot(u - x, v - z);
    return [(z - v) / t, (u - x) / t];
  });
  return c.map(([x, z], i): P2 => {
    const [[a, b], [u, v]] = [normais[(i || c.length) - 1]!, normais[i]!];
    const k = folga / (1 + a * u + b * v);
    return [x + (a + u) * k, z + (b + v) * k];
  });
}

/** Meia largura da carroceria nesta altura do comprimento. */
export function meiaLargura(f: FichaCarro, z: number): number {
  const lado = meioContorno(f);
  const i = lado.findIndex((p) => p[1] <= z);
  if (i <= 0) return (i ? lado.at(-1)! : lado[0]!)[0];
  const [[x0, z0], [x1, z1]] = [lado[i - 1]!, lado[i]!];
  return x0 + ((x1 - x0) * (z0 - z)) / (z0 - z1);
}

/** Metros de um ponto, visto de cima no espaço do carro, até a lataria; 0 para quem está dentro dela. */
export function ateLataria(f: FichaCarro, x: number, z: number): number {
  const c = contorno(f);
  let [menor, dentro] = [Infinity, true];
  c.forEach(([ax, az], i) => {
    const [bx, bz] = c[(i + 1) % c.length]!;
    const [dx, dz] = [bx - ax, bz - az];
    if ((x - ax) * -dz + (z - az) * dx > 0) dentro = false;
    const t = Math.min(1, Math.max(0, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz)));
    menor = Math.min(menor, Math.hypot(ax + dx * t - x, az + dz * t - z));
  });
  return dentro ? 0 : menor;
}

/** Ângulos de entrada e de saída de um carro de passeio, para ficha que não diz os seus. */
const ANGULOS: readonly [number, number] = [15, 19];

/**
 * Por onde passa o fundo embaixo de uma ponta do carro: reto até `reto` metros depois do eixo e daí
 * subindo como a rampa mais íngreme que ele encara sem raspar, a do ângulo da ficha.
 */
function fundoDaPonta(f: FichaCarro, balanco: number, graus: number): { reto: number; altura: (depois: number) => number } {
  const a = (graus * Math.PI) / 180;
  const fundo = f.vaoLivre + 0.03;
  // altura, a `d` metros do eixo, da rampa que encosta no pneu
  const rampa = (d: number) => f.raioRoda + d * Math.tan(a) - f.raioRoda / Math.cos(a);
  return { reto: Math.min(balanco, (fundo - rampa(0)) / Math.tan(a)), altura: (d) => Math.max(fundo, rampa(d)) };
}

/** Pontos dos cascos convexos da carroceria: os medidos e o assoalho, ou a caixa de baixo e a cabine. */
export function cascos(f: FichaCarro): V3[][] {
  const eixo = f.entreEixos / 2;
  const { frente, traseira } = pontas(f);
  const [entrada, saida] = f.angulos ?? ANGULOS;
  const naFrente = fundoDaPonta(f, frente * 0.985 - eixo, entrada);
  const atras = fundoDaPonta(f, -traseira * 0.985 - eixo, saida);
  const fundo = (z: number) => (z > 0 ? naFrente : atras).altura(Math.abs(z) - eixo);
  if (f.lataria) {
    // o fundo da malha tem lábio, chapa e escapamento mais baixos: quem diz onde o carro raspa é a ficha
    const medidos = f.lataria.cascos.map((c) => Array.from({ length: c.length / 3 }, (_, i): V3 => {
      const z = c[i * 3 + 2]! * MM;
      return [c[i * 3]! * MM, Math.max(c[i * 3 + 1]! * MM, fundo(z)), z];
    }));
    const baixo = pares(f.lataria.baixo);
    const quinas = [eixo + naFrente.reto, -eixo - atras.reto].map((z): V3 => [meiaLargura(f, z) * 0.9, fundo(z), z]);
    const assoalho = [...quinas, ...baixo.flatMap(([x, z]): V3[] => [[x * 0.94, fundo(z * 0.985), z * 0.985], [x * 0.97, fundo(z) + 0.06, z * 0.985]])];
    return [...medidos, assoalho].map((c) => c.flatMap(([x, y, z]): V3[] => (x > 0 ? [[x, y, z], [-x, y, z]] : [[0, y, z]])));
  }
  const cintura = f.altura * 0.62;
  const baixo: V3[] = [];
  for (const [x, z] of contorno(f)) {
    const sinal = Math.sign(z);
    const ponta = fundo((z > 0 ? frente : traseira) * 0.985);
    // laterais levemente fechadas embaixo e no alto; o ponto mais largo fica na altura do para-choque
    baixo.push(
      [x * 0.94, f.vaoLivre + 0.03, sinal * Math.min(Math.abs(z * 0.985), eixo + (z > 0 ? naFrente : atras).reto)], [x * 0.94, ponta, z * 0.985],
      [x, Math.max(0.36, ponta + 0.04), z], [x, 0.58, z], [x * 0.95, cintura, z * 0.96],
    );
  }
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
 * Carroceria como cascos convexos mais os dois retrovisores, que levam 1 (esquerdo) e 2 (direito) como marca:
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
  J.destroy(s);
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
