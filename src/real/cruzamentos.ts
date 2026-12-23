import type { Braco, Cruzamento } from './formato';
import type { NomeMalha, P3, Tecelao } from './malha';
import { altoDe, calcadaDe, foraDe, noQuadro, quadroDe } from './perfil';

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

const PASSOS_DA_ESQUINA = 6;
const VOLTAS = 6;

/** Ponto a uma fração `f` do caminho do meio até um ponto da beira, numa curva suave de altura (Hermite). */
function noRaio(meio: P3, plano: readonly [number, number, number], beira: P3, rampa: number | null, f: number): P3 {
  const [dx, dz] = [beira[0] - meio[0], beira[2] - meio[2]];
  const sobeNoMeio = plano[1] * dx + plano[2] * dz;
  const reto = beira[1] - meio[1];
  // nos pontos de esquina não há rua que continue: chega na inclinação da reta
  const sobeNaBeira = rampa === null ? reto : rampa * Math.hypot(dx, dz);
  const [f2, f3] = [f * f, f * f * f];
  const y = meio[1] + (f3 - 2 * f2 + f) * sobeNoMeio + (-2 * f3 + 3 * f2) * reto + (f3 - f2) * sobeNaBeira;
  return [meio[0] + dx * f, y, meio[2] + dz * f];
}

/** Altura aproximada do asfalto dentro do cruzamento (sem a coroa de cada rua): serve para pousar coisas, com erro de poucos centímetros. */
export function alturaNoCruzamento(c: Cruzamento, x: number, z: number): number {
  const eixos = c.bracos.map((b): P3 => [b.estacao.x, b.estacao.y, b.estacao.z]);
  const plano = planoDoMeio(c.x, c.z, eixos);
  const meio: P3 = [c.x, plano[0], c.z];
  // segue o raio do braço mais virado para o ponto
  let melhor = 0;
  let nota = -Infinity;
  eixos.forEach((e, k) => {
    const n = ((e[0] - c.x) * (x - c.x) + (e[2] - c.z) * (z - c.z)) / (Math.hypot(e[0] - c.x, e[2] - c.z) || 1);
    if (n > nota) [melhor, nota] = [k, n];
  });
  const e = eixos[melhor]!;
  const f = Math.min(1, Math.max(0, nota / (Math.hypot(e[0] - c.x, e[2] - c.z) || 1)));
  return noRaio(meio, plano, e, c.bracos[melhor]!.rampa, f)[1];
}

/**
 * O plano que melhor passa pelos eixos dos braços, em volta do meio do cruzamento: y = a + b dx + c dz.
 * Com dois braços vira a reta entre eles e com um só, a altura dele.
 */
function planoDoMeio(x: number, z: number, eixos: readonly P3[]): [a: number, b: number, c: number] {
  // mínimos quadrados de y = a + b dx + c dz, com um freio em b e c para os casos em que os pontos não definem um plano
  const m = [[0, 0, 0], [0, 0, 0], [0, 0, 0]] as [number[], number[], number[]];
  const v = [0, 0, 0];
  let alcance = 0;
  for (const p of eixos) {
    const l = [1, p[0] - x, p[2] - z];
    alcance += l[1]! * l[1]! + l[2]! * l[2]!;
    for (let i = 0; i < 3; i++) {
      v[i] = v[i]! + l[i]! * p[1];
      for (let j = 0; j < 3; j++) m[i]![j] = m[i]![j]! + l[i]! * l[j]!;
    }
  }
  m[1]![1] = m[1]![1]! + alcance * 0.02 + 1e-9;
  m[2]![2] = m[2]![2]! + alcance * 0.02 + 1e-9;
  const det = (q: number[][]) => q[0]![0]! * (q[1]![1]! * q[2]![2]! - q[1]![2]! * q[2]![1]!) - q[0]![1]! * (q[1]![0]! * q[2]![2]! - q[1]![2]! * q[2]![0]!) + q[0]![2]! * (q[1]![0]! * q[2]![1]! - q[1]![1]! * q[2]![0]!);
  const d = det(m);
  if (Math.abs(d) < 1e-12) return [eixos.reduce((s, p) => s + p[1], 0) / eixos.length, 0, 0];
  // regra de Cramer
  const troca = (k: number) => det(m.map((linha, i) => linha.map((q, j) => (j === k ? v[i]! : q)))) / d;
  return [troca(0), troca(1), troca(2)];
}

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
  // na rotatória as ruas chegam de lado: a ordem em volta é a da posição da boca, não a da direção
  const redonda = c.tipo === 2 && c.raio !== undefined;
  const volta = (b: Chegada) => Math.atan2(b.braco.estacao.x - c.x, b.braco.estacao.z - c.z);
  const bs = c.bracos.map(chegada).sort((p, q) => (redonda ? volta(p) - volta(q) : p.rumo - q.rumo));
  if (bs.length === 0) return;
  const piso = (bs.find((b) => b.braco.tipo !== 'servico') ?? bs[0]!).braco.piso;
  const plano = planoDoMeio(c.x, c.z, bs.map((b) => b.esquerda[0]!));
  const meio: P3 = [c.x, plano[0], c.z];
  /** Contorno do asfalto, em volta, para a esquerda; nos pontos de um braço, a rampa com que a rua continua. */
  const contorno: P3[] = [];
  const rampas: (number | null)[] = [];

  bs.forEach((bi, i) => {
    const bj = bs[(i + 1) % bs.length]!;
    contorno.push(bi.direita[1]!, bi.direita[0]!, bi.esquerda[1]!);
    rampas.push(bi.braco.rampa, bi.braco.rampa, bi.braco.rampa);
    // a esquina entre a esquerda deste braço e a direita do seguinte; um braço só dá a volta em si mesmo (rua sem saída)
    const [A, B] = [bi.esquerda, bj.direita];
    const pontas = [1, 2, 3, 4, 5, 6, 7].map((k) => quina(A[k]!, [bi.dx, bi.dz], B[k]!, [bj.dx, bj.dz]));
    const dobra = pontas.every((q) => q !== null);
    const curvas: P3[][] = [];
    // rotatória: entre duas ruas a guia acompanha o círculo da praça; entre a entrada e a saída da mesma rua (a ilha
    // divisora, que quase não abre) fica a esquina comum
    const angulo = (p: P3) => Math.atan2(p[0] - c.x, p[2] - c.z);
    let abre = angulo(B[2]!) - angulo(A[2]!);
    while (abre <= 0) abre += Math.PI * 2;
    const arco = redonda && (bi === bj || abre > 0.3) && abre < Math.PI * 1.95;
    const PASSOS = arco ? Math.max(6, Math.ceil(abre / 0.17)) : PASSOS_DA_ESQUINA;
    for (let k = 1; k <= 8 && arco; k++) {
      const [a, b] = [A[k]!, B[k]!];
      const [ra, rb] = [Math.hypot(a[0] - c.x, a[2] - c.z), Math.hypot(b[0] - c.x, b[2] - c.z)];
      // a linha 2 (pé da guia) roda no raio da praça; as outras, à mesma distância dela que têm na rua
      const fora = (lado: P3[]) => Math.hypot(lado[k]![0] - lado[2]![0], lado[k]![2] - lado[2]![2]) * (k < 2 ? -1 : 1);
      const [ta, tb] = [angulo(a), angulo(a) + (((angulo(b) - angulo(a)) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)];
      const curva: P3[] = [];
      for (let n = 0; n <= PASSOS; n++) {
        const f = n / PASSOS;
        const alvo = c.raio! + fora(A) + (fora(B) - fora(A)) * f;
        const reto = ra + (rb - ra) * f;
        // entra no círculo logo depois de sair da boca e fica nele até a outra
        const w = Math.min(1, Math.sin(Math.PI * f) * 2.2);
        const [r, ang] = [reto + (alvo - reto) * w, ta + (tb - ta) * f];
        curva.push(n === 0 ? a : n === PASSOS ? b : [c.x + Math.sin(ang) * r, a[1] + (b[1] - a[1]) * f, c.z + Math.cos(ang) * r]);
      }
      curvas.push(curva);
    }
    for (let k = 1; k <= 8 && !arco; k++) {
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
    // a esquina veste a calçada do braço mais importante dos dois
    const dono = (bi.guiaEsquerda && bi.braco.g >= bj.braco.g) || !bj.guiaDireita ? bi.braco : bj.braco;
    const [, resto] = calcadaDe(dono.tipo, dono.nome, c.x, c.z);
    const nomes: NomeMalha[] = comGuia ? ['sarjeta', 'guia', 'guia', 'guia', resto, resto] : [piso, 'terra', 'terra', 'terra', 'terra', 'terra'];
    for (let k = 0; k < 6; k++) t.fita(nomes[k]!, curvas[k]!, curvas[k + 1]!);
    const m = curvas[6]![PASSOS >> 1]!;
    t.fita('saia', curvas[6]!, curvas[7]!, [m[0] - c.x, 0, m[2] - c.z]);
    contorno.push(...curvas[0]!.slice(1, -1));
    for (let k = 1; k < PASSOS; k++) rampas.push(null);
  });

  // do meio para a beira em voltas: sai do meio na inclinação do plano e chega em cada braço na inclinação da rua.
  // Sem isso o asfalto teria bicos, e quem atravessa em frente levaria um tranco.
  const centro = t.ponto(piso, meio);
  const voltas = Array.from({ length: VOLTAS }, (_, v) => contorno.map((p, k) => {
    if (v === VOLTAS - 1) return t.ponto(piso, p);
    return t.ponto(piso, noRaio(meio, plano, p, rampas[k]!, (v + 1) / VOLTAS));
  }));
  const n = contorno.length;
  if (redonda && c.ilha !== undefined) {
    // a ilha: guia em volta e grama abaulada por cima, assentada no asfalto da praça
    const ilha = c.ilha;
    const roda = (raio: number, alto: number): P3[] => [...contorno, contorno[0]!].map((p, k) => {
      const longe = Math.hypot(p[0] - c.x, p[2] - c.z) || 1;
      const q = noRaio(meio, plano, p, rampas[k % n]!, Math.min(1, raio / longe));
      return [q[0], q[1] + alto, q[2]];
    });
    const [pe, face, topo, dentro] = [roda(ilha, -0.03), roda(ilha - 0.02, 0.15), roda(ilha - 0.16, 0.16), roda(ilha * 0.55, 0.34)];
    t.fita('guia', pe, face, [0, 1, 0]);
    t.fita('guia', face, topo);
    t.fita('canteiro', topo, dentro);
    const cume = t.ponto('canteiro', [c.x, meio[1] + 0.42, c.z]);
    const ids = dentro.map((p) => t.ponto('canteiro', p));
    for (let k = 0; k + 1 < ids.length; k++) t.tri('canteiro', cume, ids[k]!, ids[k + 1]!);
  }
  for (let k = 0; k < n; k++) {
    const q = (k + 1) % n;
    t.tri(piso, centro, voltas[0]![k]!, voltas[0]![q]!);
    for (let v = 0; v + 1 < voltas.length; v++) {
      t.tri(piso, voltas[v]![k]!, voltas[v + 1]![k]!, voltas[v]![q]!);
      t.tri(piso, voltas[v]![q]!, voltas[v + 1]![k]!, voltas[v + 1]![q]!);
    }
  }
}
