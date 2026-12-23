import type { Cor } from '../cenario/camadas';
import type { Malha } from '../cenario/malha';
import { carta } from '../cenario/plantas/folhagem';
import { MARCOS } from '../marcos';
import { cobertura, onda, sorte, terraVermelha } from './cobertura';
import type { LoteReservado, Predio } from './formato';
import type { Chao } from './terreno';

/*
 * As touceiras de capim na beira da rua, do acostamento e do lote vago. O gramado é uma foto no chão: é a touceira em pé
 * que tira dele a cara de feltro. Só perto da rua, que é de onde se olha, e só na versão de perto do bloco.
 */

/** Um lugar de touceira a cada tantos metros, para cada lado. */
const PASSO = 1.2;
/** Até onde, a partir da beira da rua. */
const FAIXA = 9;
/** Tufos por bloco, no máximo. */
const POR_BLOCO = 2000;
/** Em volta de casa o chão é quintal, calçado ou cuidado: folga em metros. */
const DA_CASA = 5;
const DO_CENTRO = 800;

const VERDE: Cor = [0.92, 0.88, 1];
const SECO: Cor = [1, 0.91, 1];

/** Um pé de capim: dois ou três tufos encostados, cada um de um tamanho. */
function touceira(m: Malha, x: number, y: number, z: number, alto: number, seco: number, s: (c: number) => number): number {
  const tufos = 2 + Math.floor(s(20) * 2.4);
  for (let q = 0; q < tufos; q++) {
    const r = (c: number) => s(c + q * 40);
    const a = (q * 2.4 + r(21)) * 1.7;
    const longe = q ? alto * (0.5 + 0.7 * r(22)) : 0;
    const h = alto * (q ? 0.5 + 0.5 * r(23) : 1);
    const claro = 0.84 + 0.16 * r(24);
    const tom = VERDE.map((v, k) => (v + (SECO[k]! - v) * Math.min(1, seco + 0.3 * r(25))) * claro) as unknown as Cor;
    const [px, pz] = [x + Math.cos(a) * longe, z + Math.sin(a) * longe];
    for (let k = 0; k < 2; k++) {
      const g = a + (k * Math.PI) / 2 + (r(26 + k) - 0.5) * 0.5;
      const largo = h * (0.42 + 0.22 * r(28 + k));
      carta(m, 'capim', { pe: [px, y - 0.03, pz], eixo: [(r(30) - 0.5) * 0.35 * h, h, (r(31) - 0.5) * 0.35 * h], lado: [Math.cos(g) * largo, 0, Math.sin(g) * largo], normal: [0, 1, 0], tom, luz: 0.8, vento: 0.03 });
    }
  }
  return tufos;
}

/** `livre`: diz se dá para nascer mato ali (nem casa, nem quintal, nem piso de ponto conhecido). */
function livreDe(predios: readonly Predio[], lotes: readonly LoteReservado[], x0: number, z0: number, lado: number): (x: number, z: number) => boolean {
  const casas = predios.map((p) => {
    const n = p.contorno.length;
    const [x, z] = [0, 1].map((k) => p.contorno.reduce((t, q) => t + q[k]!, 0) / n) as [number, number];
    return { x, z, raio: Math.max(...p.contorno.map((q) => Math.hypot(q[0] - x, q[1] - z))) + DA_CASA };
  }).filter((c) => c.x > x0 - 60 && c.x < x0 + lado + 60 && c.z > z0 - 60 && c.z < z0 + lado + 60);
  const marcos = MARCOS.filter((k) => Math.hypot(k.centro[0] - x0 - lado / 2, k.centro[1] - z0 - lado / 2) < k.raio + lado);
  return (x, z) => !casas.some((c) => (c.x - x) ** 2 + (c.z - z) ** 2 < c.raio ** 2)
    && !marcos.some((k) => Math.hypot(x - k.centro[0], z - k.centro[1]) < k.raio)
    && !lotes.some((l) => Math.hypot(x - l.x, z - l.z) < Math.hypot(l.frente / 2, l.fundo) + 2);
}

export function semearCapim(m: Malha, i: number, j: number, lado: number, predios: readonly Predio[], chao: Pick<Chao, 'medir' | 'ladeira'>, lotes: readonly LoteReservado[]): void {
  const [x0, z0] = [i * lado, j * lado];
  const livre = livreDe(predios, lotes, x0, z0, lado);
  const n = Math.round(lado / PASSO);
  let quantas = 0;
  m.com({ classe: 'mato' }, () => {
    // salteado: se passar da conta, falta um pouco no bloco inteiro, e não a última ponta dele
    for (let q = 0; q < n * n && quantas < POR_BLOCO; q++) {
      const k = (q * 7919) % (n * n);
      const [a, b] = [i * n + (k % n), j * n + Math.floor(k / n)];
      const s = (c: number) => sorte(a, b, c);
      const [x, z] = [(a + s(11)) * (lado / n), (b + s(12)) * (lado / n)];
      // nasce em mancha, não por igual
      const mancha = onda(x / 7 + 40, z / 7 + 40);
      if (s(13) > 0.05 + 1.1 * mancha ** 3 || Math.hypot(x, z) < DO_CENTRO) continue;
      const { y, borda, fundo } = chao.medir(x, z);
      if (fundo || borda < 0.18 || borda > FAIXA || s(14) > 1 - 0.7 * (borda / FAIXA) || !livre(x, z)) continue;
      const vermelha = terraVermelha(x, z);
      if (s(15) < vermelha * 0.75) continue;
      const tipo = cobertura(x, z, chao.ladeira(x, z));
      const seco = Math.min(1, (tipo === 'palha' ? 0.75 : tipo === 'pasto' ? 0.35 : 0.12) + 0.45 * vermelha + 0.4 * s(16) * s(16));
      // a roçadeira passa rente à guia; dali para dentro o mato sobe
      const alto = (0.10 + 0.14 * s(17) + 0.28 * s(18) ** 4) * (borda < 0.7 ? 0.7 : 1 + 0.5 * mancha);
      quantas += touceira(m, x, y, z, alto, seco, s);
    }
  });
}
