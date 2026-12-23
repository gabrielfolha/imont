import { Matrix4, Mesh, type Object3D, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { limitar } from '../fisica/matematica';
import { anguloEm } from './lente-re';

/** Onde a câmera de ré fica neste carro. */
export interface OlhoDaRe {
  /** No espaço do carro. */
  onde: Vector3;
  /** Quanto olha para baixo, em radianos. */
  inclinacao: number;
  /** A quantos metros do para-choque o chão começa a aparecer por cima dele. */
  comeca: number;
}

/** Alturas (m) em que a traseira é medida, de 5 em 5 cm. */
const ALTURAS = Array.from({ length: 18 }, (_, i) => 0.3 + i * 0.05);
/** Até aqui é para-choque; daqui para cima, a tampa onde a câmera mora. */
const [PARA_CHOQUE, TAMPA] = [0.72, 0.74];
/** Altura que se procura para a câmera, quanto ela sai da lataria e o ângulo em que a beirada do para-choque aparece bem. */
const [BOA, FORA, BEIRADA] = [0.95, 0.03, (66 * Math.PI) / 180];
/** Altura da imagem em que se quer a beirada, de -1 a 1, e quanto a câmera pode se inclinar. */
const [PE, INCLINA] = [0.84, [0.42, 0.66]] as const;
/** Um dedo ao lado do meio, para não passar rente às emendas do modelo. */
const MEIO = 0.013;

/**
 * Corta o modelo ao meio, no comprimento, e devolve onde a traseira começa em cada altura. Uma passada só pelos
 * triângulos: um raio por altura custaria dez vezes mais.
 */
function perfil(grupo: Object3D): number[] {
  const z = ALTURAS.map(() => Infinity);
  const volta = grupo.matrixWorld.clone().invert();
  const m = new Matrix4();
  const v = new Vector3();
  grupo.traverse((o) => {
    if (!(o instanceof Mesh) || !o.visible) return;
    m.multiplyMatrices(volta, o.matrixWorld);
    const { position: p } = o.geometry.attributes;
    const indice = o.geometry.index;
    if (!p) return;
    const pontos = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(pontos, i * 3);
    const n = indice ? indice.count : p.count;
    const canto = (q: number) => 3 * (indice ? indice.getX(q) : q);
    const lado = (i: number) => pontos[i]! > MEIO;
    /** Onde a aresta entre dois cantos passa pelo meio do carro. */
    const passa = (i: number, j: number): [y: number, z: number] => {
      const k = (MEIO - pontos[i]!) / (pontos[j]! - pontos[i]!);
      return [pontos[i + 1]! + (pontos[j + 1]! - pontos[i + 1]!) * k, pontos[i + 2]! + (pontos[j + 2]! - pontos[i + 2]!) * k];
    };
    for (let t = 0; t < n; t += 3) {
      const [a, b, c] = [canto(t), canto(t + 1), canto(t + 2)];
      if (lado(a) === lado(b) && lado(b) === lado(c)) continue;
      // o canto sozinho de um lado tem as duas arestas que cruzam o corte
      const [so, e, d] = lado(a) === lado(b) ? [c, a, b] : lado(b) === lado(c) ? [a, b, c] : [b, a, c];
      const [[y0, z0], [y1, z1]] = [passa(so, e), passa(so, d)];
      ALTURAS.forEach((y, i) => {
        if (y > y0 === y > y1) return;
        z[i] = Math.min(z[i]!, z0 + ((z1 - z0) * (y - y0)) / (y1 - y0));
      });
    }
  });
  return z;
}

const medidos = new WeakMap<ModeloCarro, OlhoDaRe>();

/**
 * Põe a câmera na tampa de trás, na altura em que o para-choque sai o bastante para a beirada dele aparecer embaixo da
 * imagem, e a inclina para isso. Mede o modelo uma vez só.
 */
export function olhoDaRe(modelo: ModeloCarro, ficha: Pick<FichaCarro, 'entreEixos' | 'balancoDianteiro' | 'comprimento'>): OlhoDaRe {
  const pronto = medidos.get(modelo);
  if (pronto) return pronto;
  modelo.grupo.updateMatrixWorld(true);
  const z = perfil(modelo.grupo);
  const traseira = ficha.entreEixos / 2 + ficha.balancoDianteiro - ficha.comprimento;
  const ponta = Math.min(traseira + 0.3, ...z.filter((_, i) => ALTURAS[i]! < PARA_CHOQUE));
  const beirada = ALTURAS.filter((y, i) => y < PARA_CHOQUE && z[i]! < ponta + 0.04).at(-1) ?? 0.5;
  const lugares = ALTURAS.flatMap((y, i) => {
    if (y < TAMPA || y < beirada + 0.15 || z[i]! > ponta + 0.9) return [];
    const recuo = z[i]! - FORA - ponta;
    const desce = Math.atan2(y - beirada, recuo);
    return [{ y, recuo, desce, custo: Math.abs(y - BOA) + 3 * Math.max(0, desce - BEIRADA) }];
  });
  const { y, recuo, desce } = lugares.sort((a, b) => a.custo - b.custo)[0] ?? { y: BOA, recuo: -FORA, desce: Math.PI / 2 };
  const inclinacao = limitar(desce - anguloEm(PE), ...INCLINA);
  const primeiro = Math.min(desce, inclinacao + anguloEm(1));
  const olho = { onde: new Vector3(0, y, ponta + recuo), inclinacao, comeca: limitar(y / Math.tan(primeiro) - recuo, 0, 0.35) };
  medidos.set(modelo, olho);
  return olho;
}
