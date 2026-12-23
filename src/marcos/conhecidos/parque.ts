import { acabamento } from '../../cenario/camadas';
import { CONCRETO } from '../../cenario/construcao/paleta';
import type { Ponto } from '../../cenario/construcao/paredes';
import { cobertura } from '../../cenario/construcao/telhados';
import type { P3 } from '../../cenario/malha';
import { sorteio } from '../../cenario/ruido';
import { ACM, ALUMINIO, BRANCO, escrever } from '../pecas';
import { araucaria, arvoreLarga, cercaViva } from '../plantas';
import { type Marco, type Obrado, solido } from './marco';
import { banco, lixeira } from './mobilia';

/*
 * Parque do Alvorecer: dois lagos em degrau com chafariz, pista de caminhada na margem, decks de madeira, cerca de
 * manacá florido, araucárias e o pórtico azul da entrada. Contornos, araucárias e chafarizes do OpenStreetMap; o
 * jeito das coisas foi olhado em fotos de licença livre. A escultura do pato fica de fora: não há foto livre dela.
 */
const CIMA: readonly Ponto[] = [[-969.9, -2973.8], [-972.4, -2974], [-974.2, -2973.2], [-980.9, -2961.3], [-990.5, -2934.6], [-994.7, -2928.9], [-999.7, -2925.8], [-1021.7, -2916.8], [-1053.9, -2905.3], [-1056.1, -2902.8], [-1057, -2899.1], [-1056.7, -2894.3], [-1051.9, -2880.1], [-1039.7, -2856], [-1033.8, -2847.6], [-1028.6, -2841.4], [-1023.6, -2838.5], [-1014.3, -2838.2], [-1004.1, -2836.6], [-999.5, -2836.9], [-993, -2838.7], [-989.4, -2842.3], [-987.1, -2846.6], [-988.5, -2851.9], [-1009.1, -2873.3], [-1009.8, -2875.9], [-1009.3, -2880.2], [-1004, -2888.8], [-996.6, -2897.2], [-960.6, -2928.7], [-943.8, -2946], [-942.4, -2949.3], [-943, -2952.2], [-950.7, -2958.7]];
const BAIXO: readonly Ponto[] = [[-969, -2844.9], [-964.5, -2843.7], [-941.3, -2829.2], [-937.1, -2825.3], [-917.2, -2800.4], [-909.4, -2796.7], [-903.5, -2795.6], [-897.4, -2795.7], [-893.6, -2796.7], [-891.6, -2797.8], [-887, -2808.4], [-882.8, -2827.5], [-879.7, -2849.2], [-880.4, -2871.3], [-883.6, -2890.3], [-885.5, -2892.6], [-887.9, -2894.3], [-893.4, -2895.8], [-905.6, -2894.3], [-910.5, -2892.2], [-912.5, -2890.4], [-914.7, -2879.6], [-918.9, -2879], [-923.5, -2879.9], [-973.2, -2860.6]];
/** Tira a quina do contorno: a margem e a pista fazem curva, não esquina. */
const amaciar = (p: readonly Ponto[], corte: number): Ponto[] => p.flatMap((a, i) => {
  const b = p[(i + 1) % p.length]!;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const t = Math.min(0.28, corte / l);
  return [t, 1 - t].map((k): Ponto => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]);
});
/** Contorno e nível da água, em metros do relevo do mapa. */
const LAGOS = [{ pol: amaciar(amaciar(CIMA, 6), 2), agua: 52.7, jato: [-1020.8, -2897.6] }, { pol: amaciar(amaciar(BAIXO, 6), 2), agua: 46.7, jato: [-921.5, -2844.6] }] as const;
const MARGEM = 0.42;
const DECKS: readonly (readonly Ponto[])[] = [
  [[-973.2, -2873.2], [-968.7, -2861.8], [-947.1, -2870.3], [-951.6, -2881.7]],
  [[-1021.7, -2916.8], [-1003.8, -2924.3], [-1007.2, -2932.5], [-1025.2, -2925]],
  [[-951.8, -2968.5], [-957.1, -2966.5], [-957.9, -2960.9], [-953.4, -2957.5], [-948.4, -2959.6], [-947.6, -2965]],
  [[-949.3, -2959.3], [-940.8, -2952.6], [-940.2, -2956.4], [-948, -2962.4], [-948.4, -2959.6]],
];
const ARAUCARIAS: readonly Ponto[] = [[-1011, -2834.8], [-894.8, -2908.1], [-1032.6, -2987.4], [-1017.5, -3035.7], [-1002.7, -3039.6], [-1008.3, -3008.5], [-1085.2, -2966.1], [-1054.4, -2985.5], [-858.4, -2955.4], [-932.8, -2956.6], [-927.7, -2961.3], [-923.3, -2966], [-946.3, -3029.3], [-893, -3017.1], [-1046.2, -3043.1], [-1048.5, -2967.1]];
const MATAS: readonly (readonly Ponto[])[] = [
  [[-968.3, -2875.1], [-951.6, -2881.7], [-947.3, -2870.7], [-943.1, -2872.3], [-941.1, -2880], [-920.2, -2895.9], [-914.6, -2914.6], [-916.7, -2924.2], [-939.4, -2935.5], [-984, -2896.3]],
  [[-949.5, -2830.4], [-963.4, -2829.7], [-968.7, -2819.2], [-944.1, -2787.9], [-933.5, -2766.1], [-904.5, -2772.4], [-901, -2791.2], [-919.4, -2796.7]],
  [[-972, -3000.5], [-1041.2, -3030.6], [-1053.8, -3031.7], [-1066.1, -3015.2], [-1065.6, -2999.4], [-1033.8, -2976.4], [-1023.9, -2980.7], [-1014.5, -2975.6], [-1012.4, -2930.3], [-990.5, -2934.6], [-974.2, -2973.2], [-957.5, -2963.7]],
];
/** Pórtico: ponta esquerda da frente e direção de quem lê da rodovia. */
const P0: Ponto = [-1113.07, -3000.97];
const PD = { dx: 0.5709, dz: 0.821 };

const AGUA = acabamento('liso', '#3d5648', { aspereza: 0.09 });
const GRAMA = acabamento('grama', '#ffffff');
const PISTA = acabamento('asfaltoVelho', '#8f8f90', { sujeira: 0.2 });
const RIPA = acabamento('madeira', '#8a6242', { sujeira: 0.4 });
const ESPUMA = acabamento('liso', '#e3ecee', { aspereza: 0.4 });

const dentro = (p: readonly Ponto[], x: number, z: number) => {
  let d = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = [p[i]!, p[j]!];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) d = !d;
  }
  return d;
};

/** Distância até a margem: negativa dentro da água. */
function ateMargem(p: readonly Ponto[], x: number, z: number): number {
  let menor = Infinity;
  for (let i = 0; i < p.length; i++) {
    const [a, b] = [p[i]!, p[(i + 1) % p.length]!];
    const [ux, uz] = [b[0] - a[0], b[1] - a[1]];
    const t = Math.min(1, Math.max(0, ((x - a[0]) * ux + (z - a[1]) * uz) / (ux * ux + uz * uz)));
    menor = Math.min(menor, Math.hypot(x - a[0] - ux * t, z - a[1] - uz * t));
  }
  return dentro(p, x, z) ? -menor : menor;
}

const PLANO = 6.5;
const ENCOSTA = 30;

/** Contorno afastado `d` metros para fora, vértice a vértice. */
function afastar(p: readonly Ponto[], d: number): Ponto[] {
  return p.map((b, i) => {
    const [a, c] = [p[(i + p.length - 1) % p.length]!, p[(i + 1) % p.length]!];
    const n = (q: Ponto, r: Ponto): Ponto => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]); return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l]; };
    const [n1, n2] = [n(a, b), n(b, c)];
    const k = d / Math.max(0.55, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k];
  });
}

export const parque: Marco = {
  id: 'parque',
  nome: 'Parque do Alvorecer',
  centro: [-985, -2915],
  raio: 185,
  ocupa: [[[-1113.1, -3001], [-1104.1, -3007], [-1086.4, -2981.8], [-1095.3, -2975.3]]],
  pisos: LAGOS.map((l) => afastar(l.pol, 8)),
  paredes: [],
  // o relevo do mapa não conhece os lagos: abre a margem plana e deixa o morro começar logo depois da pista
  relevo(x, z, h) {
    if (x < -1105 || x > -835 || z < -3020 || z > -2755) return h;
    let [peso, soma, maior] = [0, 0, 0];
    for (const l of LAGOS) {
      const d = ateMargem(l.pol, x, z);
      const t = Math.min(1, Math.max(0, (d - PLANO) / (ENCOSTA - PLANO)));
      const w = 1 - t * t * (3 - 2 * t);
      if (w <= 0) continue;
      const alvo = d < 0 ? l.agua + MARGEM - Math.min(1.8, 0.2 - d * 0.5) : l.agua + MARGEM;
      peso += w; soma += w * alvo; maior = Math.max(maior, w);
    }
    return peso > 0 ? h + (soma / peso - h) * maior : h;
  },
  erguer,
};

function erguer(o: Obrado): void {
  const { m } = o;
  m.com({ solo: -99, semente: 0.23 }, () => {
    for (const l of LAGOS) lago(o, l.pol, l.agua, l.jato);
    for (const d of DECKS) deck(o, d);
    verde(o);
    m.em({ x: P0[0], z: P0[1], dx: PD.dx, dz: PD.dz }, () => portico(o));
  });
}

function lago(o: Obrado, pol: readonly Ponto[], agua: number, [jx, jz]: readonly [number, number]): void {
  const { m, chao } = o;
  m.marcar('lago');
  m.com({ classe: 'chao' }, () => {
    cobertura(m, afastar(pol, 0.8), agua, AGUA, 0);
    // margem de grama, pista com beira branca e a faixa de grama de fora
    const aneis = [[-0.2, 2.3, GRAMA], [2.3, 2.42, BRANCO], [2.42, 5, PISTA], [5, 5.12, BRANCO], [5.12, 8.2, GRAMA]] as const;
    for (const [d0, d1, a] of aneis) {
      if (m.simples && a === BRANCO) continue;
      const [p, q] = [afastar(pol, d0), afastar(pol, d1)];
      pol.forEach((_, i) => {
        const j = (i + 1) % pol.length;
        const n = m.simples ? 1 : Math.max(1, Math.round(Math.hypot(pol[j]![0] - pol[i]![0], pol[j]![1] - pol[i]![1]) / 9));
        for (let k = 0; k < n; k++) {
          const no = (b: readonly Ponto[], t: number, borda: number): P3 => {
            const [x, z] = [b[i]![0] + (b[j]![0] - b[i]![0]) * t, b[i]![1] + (b[j]![1] - b[i]![1]) * t];
            return [x, borda < 0 ? agua - 0.12 : chao(x, z) + (a === GRAMA ? 0.02 : 0.05), z];
          };
          m.face([no(q, k / n, d1), no(q, (k + 1) / n, d1), no(p, (k + 1) / n, d0), no(p, k / n, d0)], a);
        }
      });
    }
  });
  // chafariz: jato alto no meio e uma coroa em volta
  const n = m.simples ? 0 : 10;
  m.tubo([jx, agua - 0.1, jz], [jx, agua + 7, jz], 0.16, ESPUMA, 6, 0.03);
  m.com({ classe: 'miudo' }, () => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.2832;
      const no = (t: number): P3 => [jx + Math.cos(a) * 3.2 * t, agua + 14 * t * (1 - t), jz + Math.sin(a) * 3.2 * t];
      for (let k = 0; k < 5; k++) m.tubo(no(k / 5), no((k + 1) / 5), 0.04 + k * 0.012, ESPUMA, 4, 0.052 + k * 0.012);
    }
  });
}

/** Tablado de madeira com guarda-corpo onde dá para cair. */
function deck(o: Obrado, pol: readonly Ponto[]): void {
  const { m, chao } = o;
  m.marcar('deck');
  const y = Math.max(...pol.map(([x, z]) => chao(x, z))) + 0.18;
  cobertura(m, pol, y, RIPA, 0);
  pol.forEach((a, i) => m.entre(a, pol[(i + 1) % pol.length]!, (l) => {
    m.placa(0, l, y - 0.28, y, 0, RIPA);
    const [mx, mz] = m.noMapa(l / 2, 1.2);
    const n = Math.max(1, Math.round(l / 2.1));
    for (let k = 0; k <= n; k += m.simples ? n : 2) {
      const [px, pz] = m.noMapa((l * k) / n, -0.15);
      const pe = Math.min(chao(px, pz), y - 0.3) - 0.5;
      m.caixa((l * k) / n - 0.08, (l * k) / n + 0.08, pe, y - 0.2, -0.23, -0.07, RIPA, 'ftde');
    }
    if (y - chao(mx, mz) < 0.5) return;
    for (let k = 0; k <= n; k++) m.caixa((l * k) / n - 0.05, (l * k) / n + 0.05, y, y + 1.05, -0.15, -0.05, RIPA, 'ftedc');
    m.caixa(0, l, y + 1.05, y + 1.11, -0.18, -0.02, RIPA);
    if (!m.simples) m.com({ classe: 'miudo' }, () => { for (const h of [0.3, 0.55, 0.8]) m.caixa(0, l, y + h, y + h + 0.05, -0.12, -0.08, RIPA, 'ftc'); });
    solido(o, 0, l, y, y + 1.1, -0.18, -0.02);
  }));
}

function verde(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('verde');
  for (const [i, [x, z]] of ARAUCARIAS.entries()) {
    const h = i === 0 ? 10 : 14 + ((i * 7) % 5) * 0.7;
    araucaria(o, x, chao(x, z), z, h, 40 + i, true);
    solido(o, x - 0.35, x + 0.35, chao(x, z), chao(x, z) + 8, z - 0.35, z + 0.35);
  }
  // mata rala nos lugares em que o mapa marca árvore
  const r = sorteio(77);
  const pes: Ponto[] = [];
  MATAS.forEach((mata, k) => {
    const [xs, zs] = [mata.map((p) => p[0]), mata.map((p) => p[1])];
    let n = 0;
    for (let t = 0; t < 400 && n < [9, 8, 13][k]!; t++) {
      const [x, z] = [Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs))];
      if (!dentro(mata, x, z) || pes.some(([a, b]) => Math.hypot(a - x, b - z) < 8) || LAGOS.some((l) => ateMargem(l.pol, x, z) < 7) || DECKS.some((d) => ateMargem(d, x, z) < 3)) continue;
      pes.push([x, z]);
      // de longe e de perto a mesma árvore leve: é fundo de paisagem
      m.com({ simples: true }, () => arvoreLarga(o, x, chao(x, z), z, 1.2 + r() * 0.7, 900 + pes.length, n % 3 === 0));
      n++;
    }
  });
  // cerca de manacá entre a pista e o morro, do lado da rodovia
  const beira = afastar(CIMA, 6.6);
  for (let i = 8; i < 15; i++) cercaViva(o, beira[i]!, beira[i + 1]!, chao, 1.1, 0.9, 60 + i, 0.45);
  // bancos olhando a água e lixeiras
  if (m.simples) return;
  const fora = afastar(CIMA, 5.7);
  for (const i of [7, 9, 12, 16, 24, 29, 31]) {
    const [a, b] = [fora[i]!, fora[(i + 1) % fora.length]!];
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    banco(o, x, z, Math.atan2(a[1] - b[1], a[0] - b[0]));
    lixeira(o, x + (b[0] - a[0]) * 0.18, z + (b[1] - a[1]) * 0.18, 0.4);
  }
}

/** Entrada: viga azul comprida com o nome, pilar branco inclinado, bloco branco e espelho d'água. */
function portico(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('portico');
  const azul = ACM('#1f56a5', 0.2);
  const branco = acabamento('reboco', '#eceae2', { sujeira: 0.3 });
  const c = (x: number, z: number) => chao(...m.noMapa(x, z));
  const y = Math.max(c(4, 0), c(16, 0), c(28, 0));
  const [L, W] = [31.2, 4.8];
  const [v0, v1] = [y + 4.6, y + 6.1];
  m.caixa(0, L, v0, v1, -W + 0.6, -0.6, azul, 'ftedcb', { topo: v1 });
  escrever(o, 'Parque do Alvorecer', 6, 20, v0 + 0.15, v1 - 0.12, -0.59, '#f5f4ee', { relevo: 0.06, brilho: 0.6 });
  // pilar branco que atravessa a viga, deitado para trás, com o rasgo no meio
  const pil = (x0: number, x1: number, h0: number, h1: number) => {
    const s = 0.22;
    const pt = (x: number, h: number, z: number): P3 => [x + (h - y) * s, h, z];
    for (const [z, f] of [[0.1, 1], [-W - 0.1, -1]] as const) {
      const q: P3[] = [pt(x0, h0, z), pt(x1, h0, z), pt(x1, h1, z), pt(x0, h1, z)];
      m.face(f > 0 ? q : q.reverse(), branco, { topo: h1 });
    }
    m.face([pt(x0, h0, -W - 0.1), pt(x0, h0, 0.1), pt(x0, h1, 0.1), pt(x0, h1, -W - 0.1)], branco, { topo: h1 });
    m.face([pt(x1, h0, 0.1), pt(x1, h0, -W - 0.1), pt(x1, h1, -W - 0.1), pt(x1, h1, 0.1)], branco, { topo: h1 });
    m.face([pt(x0, h1, 0.1), pt(x1, h1, 0.1), pt(x1, h1, -W - 0.1), pt(x0, h1, -W - 0.1)], CONCRETO);
  };
  pil(1.2, 2.1, y - 1, y + 9.2);
  pil(3, 3.9, y - 1, y + 9.2);
  pil(2.1, 3, y - 1, y + 1.6);
  pil(2.1, 3, y + 8, y + 9.2);
  solido(o, 1.2, 4.2, y - 1, y + 5, -W - 0.1, 0.1);
  // bloco branco na outra ponta: banheiros e portaria
  const [b0, b1] = [21.7, L];
  const base = Math.min(c(b0, 0), c(b1, 0), c(b0, -W - 6), c(b1, -W - 6)) - 0.5;
  m.caixa(b0, b1, base, v0, -W - 6, -1.1, branco, 'ftedb', { topo: v0 });
  solido(o, b0, b1, base, v0, -W - 6, -1.1);
  const porta = ACM('#4a6d8c');
  for (const x of [23.2, 27.6]) {
    m.caixa(x, x + 1, y, y + 2.2, -1.1, -1.06, porta, 'fedc');
    m.caixa(x + 1.5, x + 2.9, y + 1.9, y + 2.4, -1.1, -1.05, ALUMINIO, 'fedcb');
  }
  // espelho d'água com esguichos na frente
  const pedra = acabamento('pastilha', '#5f9fc4', { sujeira: 0.2 });
  const [q0, q1, f0, f1] = [6, 19.5, 1.4, 4.6];
  const yp = Math.max(c(q0, f1), c(q1, f1), c(q0, f0), c(q1, f0)) + 0.4;
  m.caixa(q0, q1, yp - 1.6, yp, f0, f1, pedra, 'ftde', { topo: yp });
  for (const [a, b, d, e] of [[q0, q1, f1 - 0.3, f1], [q0, q1, f0, f0 + 0.3], [q0, q0 + 0.3, f0 + 0.3, f1 - 0.3], [q1 - 0.3, q1, f0 + 0.3, f1 - 0.3]] as const) m.piso(a, b, yp, d, e, BRANCO);
  m.piso(q0 + 0.3, q1 - 0.3, yp - 0.12, f0 + 0.3, f1 - 0.3, acabamento('liso', '#2f7fa8', { aspereza: 0.1 }));
  solido(o, q0, q1, yp - 1.6, yp, f0, f1);
  if (m.simples) return;
  m.com({ classe: 'miudo' }, () => {
    for (let i = 0; i < 9; i++) {
      const x = q0 + 1.2 + (i * (q1 - q0 - 2.4)) / 8;
      m.tubo([x, yp - 0.12, (f0 + f1) / 2], [x, yp + 1.2, (f0 + f1) / 2], 0.05, ESPUMA, 5, 0.015);
    }
  });
}
