import { type Acabamento, type Cor, acabamento, cor } from '../../cenario/camadas';
import type { Ponto } from '../../cenario/construcao/paredes';
import { cobertura } from '../../cenario/construcao/telhados';
import type { P3 } from '../../cenario/malha';
import { carta } from '../../cenario/plantas/folhagem';
import { sorteio } from '../../cenario/ruido';
import { CHEIO, LUZ } from '../pecas';
import { araucaria } from '../plantas';
import { GRAMA, forrar } from './chaos';
import { type Marco, type Obrado, lugarDeGente, solido } from './marco';
import { banco, lixeira } from './mobilia';
import { aoLado, curva, faixaDe, trilha } from './trilha';
import { COPUDA, type Feitio, arvore, palmeira } from './verde';

/*
 * Parque do Alvorecer: dois lagos em degrau com chafariz, muro de pedra na margem, pista de asfalto de beirada branca,
 * renque de manacá florido com as borboletas de ferro, decks de tora, araucárias. Lagos, caminhos, decks, chafarizes e
 * araucárias, um a um, do OpenStreetMap; o jeito da pista, do muro, do renque e do guarda-corpo, de fotos de licença
 * livre. A entrada fica em portico.ts. O pato prateado é obra de autor e não tem foto livre: fica só o lugar dele.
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
const ARAUCARIAS: readonly Ponto[] = [[-1011, -2834.8], [-894.8, -2908.1], [-1032.6, -2987.4], [-1017.5, -3035.7], [-1002.7, -3039.6], [-1008.3, -3008.5], [-1054.4, -2985.5], [-858.4, -2955.4], [-932.8, -2956.6], [-927.7, -2961.3], [-923.3, -2966], [-946.3, -3029.3], [-893, -3017.1], [-1046.2, -3043.1], [-1048.5, -2967.1]];
const MATAS: readonly (readonly Ponto[])[] = [
  [[-968.3, -2875.1], [-951.6, -2881.7], [-947.3, -2870.7], [-943.1, -2872.3], [-941.1, -2880], [-920.2, -2895.9], [-914.6, -2914.6], [-916.7, -2924.2], [-939.4, -2935.5], [-984, -2896.3]],
  [[-949.5, -2830.4], [-963.4, -2829.7], [-968.7, -2819.2], [-944.1, -2787.9], [-933.5, -2766.1], [-904.5, -2772.4], [-901, -2791.2], [-919.4, -2796.7]],
  [[-972, -3000.5], [-1041.2, -3030.6], [-1053.8, -3031.7], [-1066.1, -3015.2], [-1065.6, -2999.4], [-1033.8, -2976.4], [-1023.9, -2980.7], [-1014.5, -2975.6], [-1012.4, -2930.3], [-990.5, -2934.6], [-974.2, -2973.2], [-957.5, -2963.7]],
];
/** Onde a margem é mata até a água, sem pista. */
const MATA_NA_AGUA = [
  ([x, z]: Ponto) => { const [a, b] = x < -1000 ? [[-1058, -2901], [-1000, -2915]] as const : [[-1000, -2915], [-943, -2951]] as const; return z < a[1] + ((b[1] - a[1]) * (x - a[0])) / (b[0] - a[0]); },
  ([x, z]: Ponto) => z < -2879 || x < -957 || (z < -2858 && x < -900),
] as const;
/** Largura da grama entre a água e a pista: abre para contornar a araucária da ponta sul. */
const GRAMADO = [
  ([x, z]: Ponto) => { const t = Math.max(0, 1 - Math.hypot(x + 1011, z + 2837.9) / 15); return 1 + 3.9 * t * t * (3 - 2 * t); },
  () => 1.5,
] as const;
const LARGO = [3.8, 3] as const;
/** Chão de bloquete em volta da escultura, e o canteiro redondo da palmeira. */
const LARGO_DO_PATO: readonly Ponto[] = [[-1062.3, -2931.5], [-1053.3, -2926.6], [-1055.2, -2921.2], [-1062.6, -2925.2]];
const CUNHAS: readonly (readonly Ponto[])[] = [
  [[-1070, -2908], [-1058.5, -2908], [-1058.5, -2888], [-1070, -2888]],
  [[-948, -2966], [-931, -2966], [-931, -2942], [-941.5, -2942], [-941.5, -2953], [-948, -2959]],
  [[-966, -2839], [-958, -2837], [-948, -2830], [-948, -2824], [-966, -2826]],
  [[-880.5, -2890], [-868, -2890], [-868, -2866], [-878.5, -2866]],
];
const PALMA: Ponto = [-1024.5, -2968.7];

const AGUA = acabamento('liso', '#3d5648', { aspereza: 0.09 });
const PISTA = acabamento('asfaltoVelho', '#7d7d80', { sujeira: 0.15 });
const LAJE = acabamento('pedra', '#b9b3a6', { sujeira: 0.35 });
const BLOQUETE = acabamento('bloquete', '#c9c4ba', { sujeira: 0.4 });
const MURO = acabamento('pedra', '#77736a', { sujeira: 0.6, baixo: 'mofo' });
const RIPA = acabamento('madeira', '#8a6242', { sujeira: 0.4 });
const TORA = acabamento('madeira', '#a98a5e', { sujeira: 0.35 });
const ESPUMA = acabamento('liso', '#e3ecee', { aspereza: 0.4 });
const CANO = acabamento('liso', '#e8e8e4', { aspereza: 0.5, sujeira: 0.25 });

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
/** Onde o morro volta à altura do mapa: perto da rodovia a barranceira é curta. */
const encosta = (x: number, z: number): number => 16 + 14 * Math.min(1, Math.max(0, (x + 1050) / 35, (-2893 - z) / 14));

/** Contorno afastado para fora, vértice a vértice; a distância pode mudar de lugar para lugar. */
function afastar(p: readonly Ponto[], quanto: number | ((q: Ponto) => number)): Ponto[] {
  return p.map((b, i) => {
    const [a, c] = [p[(i + p.length - 1) % p.length]!, p[(i + 1) % p.length]!];
    const d = typeof quanto === 'number' ? quanto : quanto(b);
    const n = (q: Ponto, r: Ponto): Ponto => { const l = Math.hypot(r[0] - q[0], r[1] - q[1]); return [-(r[1] - q[1]) / l, (r[0] - q[0]) / l]; };
    const [n1, n2] = [n(a, b), n(b, c)];
    const k = d / Math.max(0.55, 1 + n1[0] * n2[0] + n1[1] * n2[1]);
    return [b[0] + (n1[0] + n2[0]) * k, b[1] + (n1[1] + n2[1]) * k];
  });
}

/** Meio da pista de cada lago, de uma ponta à outra, para os outros caminhos emendarem sem degrau. */
const PONTAS = ([0, 1] as const).map((k) => {
  const { pol } = LAGOS[k];
  const n = pol.length;
  const meio = afastar(pol, (q) => GRAMADO[k](q) + LARGO[k] / 2);
  const tem = pol.map((a, i) => !MATA_NA_AGUA[k]([(a[0] + pol[(i + 1) % n]![0]) / 2, (a[1] + pol[(i + 1) % n]![1]) / 2]));
  const [de, ate] = [tem.findIndex((t, i) => t && !tem[(i + n - 1) % n]), tem.findIndex((t, i) => t && !tem[(i + 1) % n])];
  return { de: [meio[de]!, meio[(de + 1) % n]!] as const, ate: [meio[(ate + 1) % n]!, meio[ate]!] as const };
});
/** Os outros caminhos, pelo eixo: o que vem da entrada, o de trás, o que liga os lagos, o acesso do sul e os de laje. */
const ENTRADA = curva([[-1068, -2992], [-1063, -2978], [-1060.5, -2962], [-1061, -2940], [-1062.4, -2920], [-1061.6, -2907], ...PONTAS[0]!.de]);
const DE_TRAS = curva([[-952, -2991.5], [-944.5, -2984], [-940, -2974], [-938.3, -2962], [-938.6, -2951], [-935.4, -2941], [-928, -2934.2], [-914.5, -2927.2], [-900.5, -2920.8], [-890.5, -2913.6], [-885.8, -2904.5], [-882.3, -2893], ...PONTAS[1]!.ate]);
const PONTE = curva([PONTAS[0]!.ate[1], PONTAS[0]!.ate[0], [-939.4, -2952.6], [-938.4, -2959]], 2);
const DO_MEIO = curva([[-1015.5, -2829.6], [-1005.5, -2824.2], [-994.5, -2821.2], [-986.5, -2822.3], [-977.5, -2828], [-969.5, -2832.8], [-962, -2834.6], ...PONTAS[1]!.de]);
const DO_SUL = curva([[-1008.5, -2827], [-1005.6, -2815], [-1000, -2801.2], [-990, -2787.6], [-978, -2775], [-965.4, -2757.6]], 5);
const LAJES = [curva([[-1061, -2954], [-1050, -2957], [-1040, -2957.6], [-1033, -2955], [-1028, -2949], [-1023, -2940], [-1017.4, -2929]]), curva([[-990.8, -2896.4], [-980, -2884.6], [-969.8, -2872.8]])] as const;

/** Meia largura de cada um, na mesma ordem. */
const MEIAS = [1.9, 1.7, 1.5, 2.3, 1.9, 1.4] as const;

/** Até onde vai a faixa que o parque pinta em volta de cada lago. */
const fora = (i: number, q: Ponto): number => Math.max(i ? 5.6 : 7, GRAMADO[i as 0 | 1](q) + LARGO[i as 0 | 1] + 1.2);

export const parque: Marco = {
  id: 'parque',
  nome: 'Parque do Alvorecer',
  centro: [-985, -2915],
  raio: 185,
  ocupa: [],
  pisos: [
    ...LAGOS.map((l, i) => afastar(l.pol, (q) => fora(i, q))),
    ...[ENTRADA, DE_TRAS, DO_MEIO, DO_SUL, ...LAJES].map((e, i) => faixaDe(e, MEIAS[i]!)),
    LARGO_DO_PATO,
  ],
  paredes: [],
  // o relevo do mapa não conhece os lagos: abre a margem plana e deixa o morro começar logo depois da pista
  relevo(x, z, h) {
    if (x < -1105 || x > -835 || z < -3020 || z > -2755) return h;
    let [peso, soma, maior] = [0, 0, 0];
    for (const l of LAGOS) {
      const d = ateMargem(l.pol, x, z);
      const t = Math.min(1, Math.max(0, (d - PLANO) / (encosta(x, z) - PLANO)));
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
  o.m.com({ solo: -99, semente: 0.23 }, () => {
    lago(o, 0);
    lago(o, 1);
    for (const d of DECKS) deck(o, d);
    caminhos(o);
    vertedouro(o);
    renque(o);
    postes(o);
    verde(o);
  });
}

function lago(o: Obrado, qual: 0 | 1): void {
  const { m, chao } = o;
  const { pol, agua, jato: [jx, jz] } = LAGOS[qual];
  m.marcar('lago');
  const grama = GRAMADO[qual];
  const l = LARGO[qual];
  m.com({ classe: 'chao' }, () => {
    cobertura(m, afastar(pol, 0.1), agua, AGUA, 0);
    const linhas = [0, 0.3, grama, (q: Ponto) => grama(q) + l, (q: Ponto) => fora(qual, q)].map((d) => afastar(pol, d));
    pol.forEach((a, i) => {
      const j = (i + 1) % pol.length;
      const b = pol[j]!;
      const comPista = !MATA_NA_AGUA[qual]([(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]);
      const n = m.simples ? 1 : Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 9));
      const no = (k: number, t: number, alto: number): P3 => {
        const [p, q] = [linhas[k]![i]!, linhas[k]![j]!];
        const [x, z] = [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
        // junto do muro o terreno desce para a água: o gramado fica no nível dele
        return [x, (k && k < 4 ? Math.max(chao(x, z), agua + MARGEM) : chao(x, z)) + alto, z];
      };
      for (let k = 0; k < n; k++) {
        const [t, u] = [k / n, (k + 1) / n];
        const tira = (de: number, ate: number, acab: Acabamento, alto: number) => m.face([no(ate, t, alto), no(ate, u, alto), no(de, u, alto), no(de, t, alto)], acab);
        // muro de pedra na água e a fiada de cima
        const [p, q, r, s] = [no(0, t, 0), no(0, u, 0), no(1, t, 0), no(1, u, 0)];
        const [e, f] = [r[1] + 0.06, s[1] + 0.06];
        m.face([[p[0], e, p[2]], [q[0], f, q[2]], [q[0], agua - 0.4, q[2]], [p[0], agua - 0.4, p[2]]], MURO);
        m.face([[r[0], e, r[2]], [s[0], f, s[2]], [q[0], f, q[2]], [p[0], e, p[2]]], MURO);
        if (comPista) { tira(1, 2, GRAMA, 0.03); tira(2, 3, PISTA, 0.05); tira(3, 4, GRAMA, 0.03); } else tira(1, 4, GRAMA, 0.03);
      }
    });
    // beirada branca de concreto dos dois lados da pista
    if (!m.simples) for (const d of [0, l - 0.16]) {
      const [p, q] = [afastar(pol, (a) => grama(a) + d), afastar(pol, (a) => grama(a) + d + 0.16)];
      pol.forEach((a, i) => {
        const j = (i + 1) % pol.length;
        if (MATA_NA_AGUA[qual]([(a[0] + pol[j]![0]) / 2, (a[1] + pol[j]![1]) / 2])) return;
        const no = ([x, z]: Ponto): P3 => [x, chao(x, z) + 0.075, z];
        m.face([no(q[i]!), no(q[j]!), no(p[j]!), no(p[i]!)], CANO);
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
      for (let k = 0; k < 4; k++) m.tubo(no(k / 4), no((k + 1) / 4), 0.04 + k * 0.015, ESPUMA, 4, 0.055 + k * 0.015);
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
    // tora roliça em pé e deitada, com cabo de aço no meio
    if (m.simples) m.caixa(0, l, y + 1, y + 1.1, -0.15, -0.05, TORA, 'ftc');
    else {
      for (let k = 0; k <= n; k++) m.tubo([(l * k) / n, y - 0.1, -0.1], [(l * k) / n, y + 1.02, -0.1], 0.07, TORA, 6, 0.065);
      m.tubo([-0.12, y + 1.06, -0.1], [l + 0.12, y + 1.06, -0.1], 0.07, TORA, 6);
      m.com({ classe: 'miudo' }, () => { for (const h of [0.2, 0.42, 0.64, 0.86]) m.caixa(0, l, y + h, y + h + 0.012, -0.106, -0.094, CANO, 'ftc'); });
      for (let k = 1; k < n; k += 3) lugarDeGente(o, 'ficar', (l * k) / n + 0.6, y, -0.6);
    }
    solido(o, 0, l, y, y + 1.1, -0.18, -0.02);
  }));
}

function caminhos(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('caminhos');
  // nas emendas sobra uma cunha entre os caminhos: grama por baixo
  for (const c of CUNHAS) forrar(o, c, GRAMA, 0.02);
  trilha(o, DE_TRAS, 1.7, PISTA, 0.16);
  trilha(o, DO_SUL, 2.3, BLOQUETE);
  trilha(o, DO_MEIO, 1.5, PISTA, 0.16);
  trilha(o, PONTE, 1.9, PISTA, 0.16);
  trilha(o, ENTRADA, 1.9, PISTA, 0.16);
  LAJES.forEach((l, i) => trilha(o, l, i ? 1.4 : 1.9, LAJE));
  forrar(o, LARGO_DO_PATO, BLOQUETE, 0.06);
  if (m.simples) return;
  for (const [x, z, g] of [[-1056.6, -2928.9, 2.2], [-1059.8, -2923, -0.6]] as const) banco(o, x, z, g);
  lixeira(o, -1053.6, -2929.4, 0.6);
  // marcos baixos, brancos de ponta vermelha, na beira da pista
  const rubro = acabamento('liso', '#c8452f', { aspereza: 0.6, sujeira: 0.3 });
  m.com({ classe: 'miudo' }, () => { for (const [x, z] of [[-1064.4, -2917], [-994.6, -2831.6], [-936.2, -2951], [-925.6, -2796.4]] as const) { const y = chao(x, z); m.caixa(x - 0.05, x + 0.05, y - 0.2, y + 0.9, z - 0.05, z + 0.05, CANO, 'fedc'); m.caixa(x - 0.11, x + 0.11, y + 0.62, y + 0.9, z - 0.07, z + 0.07, rubro, 'ftedcb'); } });
}

/** Canal de pedra em que a água do lago de cima desce para o de baixo. */
function vertedouro(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('vertedouro');
  m.com({ classe: 'chao' }, () => m.entre([-984.2, -2850], [-969.5, -2853.4], (l) => {
    const n = m.simples ? 2 : 7;
    const y = (x: number) => chao(...m.noMapa(x, 0)) + 0.1;
    for (let k = 0; k < n; k++) {
      const [a, b] = [(l * k) / n, (l * (k + 1)) / n];
      const [h, g] = [y(a), y(b)];
      m.piso(a, b, h, -2.3, 2.3, AGUA);
      m.com({ classe: 'tinta' }, () => m.piso(a, a + 0.35, h + 0.01, -2.3, 2.3, ESPUMA));
      m.face([[b, g - 0.02, 2.3], [b, g - 0.02, -2.3], [b, h, -2.3], [b, h, 2.3]], ESPUMA);
      for (const [z0, z1] of [[-2.75, -2.3], [2.3, 2.75]] as const) m.caixa(a, b, g - 0.8, h + 0.4, z0, z1, MURO, 'ftedc');
    }
    solido(o, 0, l, y(l) - 0.5, y(0) + 0.4, 2.3, 2.75);
    solido(o, 0, l, y(l) - 0.5, y(0) + 0.4, -2.75, -2.3);
  }));
}

/** Beira de fora da pista de cima, do canto da esplanada até a ponta sul. */
const DO_RENQUE = curva(afastar(LAGOS[0].pol, (q) => GRAMADO[0](q) + LARGO[0] + 1.1).filter((q) => q[0] < -1021 && q[1] > -2899).sort((a, b) => a[1] - b[1]), 2.7);
const ROXOS: readonly Cor[] = [[0.62, 1, 1], [0.54, 0.95, 1], [0.76, 1, 1], [0.48, 0.85, 1]];

/** Renque de manacá-da-serra florido na beira da pista, com a cerca-viva alta e escura atrás e as borboletas nos postes. */
function renque(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('renque');
  const r = sorteio(411);
  const pol = LAGOS[0].pol;
  const lado = ateMargem(pol, ...aoLado(DO_RENQUE, 2)[4]!) > ateMargem(pol, ...DO_RENQUE[4]!) ? 1 : -1;
  const fundo = aoLado(DO_RENQUE, 2.3 * lado);
  const verdes = ['#a9b59c', '#8e9d84', '#bcc6a8'].map(cor);
  const casca = acabamento('casca', '#a59582');
  DO_RENQUE.forEach(([x, z], i) => {
    if (m.simples && i % 3) return;
    const y = chao(x, z);
    const alto = 2.7 + r() * 1.5;
    m.tubo([x, y - 0.2, z], [x + (r() - 0.5) * 0.3, y + alto * 0.6, z], 0.05, casca, m.simples ? 3 : 4, 0.03);
    const n = m.simples ? 4 : 13;
    for (let k = 0; k < n; k++) {
      const a = k * 2.4 + r();
      const t = (k + 0.5) / n;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const raio = (1.15 - Math.abs(t - 0.45) * 1.1) * (m.simples ? 1.6 : 1);
      const l = (m.simples ? 2.2 : 1.15) * (0.85 + r() * 0.3);
      const flor = r() < 0.74;
      carta(m, flor ? 'primavera' : 'miuda', { pe: [x + c * raio * 0.45, y + 0.9 + t * (alto - 1.2), z + s * raio * 0.45], eixo: [c * l * 0.55, l * 0.8, s * l * 0.55], lado: [-s * l * 0.6, 0, c * l * 0.6], normal: [c * 0.8, 0.6, s * 0.8], tom: flor ? ROXOS[Math.floor(r() * 4)]! : [0.7, 0.8, 0.7], luz: 0.6 + t * 0.4, vento: 0.04 });
    }
    const [fx, fz] = fundo[i]!;
    const [fy, h] = [chao(fx, fz), 4.6 + r() * 1.6];
    for (let k = 0; k < (m.simples ? 2 : 7); k++) {
      const a = k * 2.4 + r();
      const t = k / 7;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const l = (m.simples ? 3.4 : 2.1) * (1.1 - t * 0.5);
      carta(m, 'araucaria', { pe: [fx + c * 0.3, fy + t * (h - 1.4), fz + s * 0.3], eixo: [c * 0.7, l, s * 0.7], lado: [-s * l * 0.7, 0, c * l * 0.7], normal: [c * 0.8, 0.5, s * 0.8], tom: verdes[k % 3]!, luz: 0.45 + t * 0.5, vento: 0.02 });
    }
    if (i % 6 !== 3 || m.simples) return;
    const q = DO_RENQUE[Math.min(DO_RENQUE.length - 1, i + 1)]!;
    borboleta(o, (x + q[0]) / 2 - (fx - x) * 0.3, (z + q[1]) / 2 - (fz - z) * 0.3, Math.atan2(q[1] - z, q[0] - x), i);
  });
}

/** Borboleta de cano branco no alto de um poste fino, com uma asa pintada. */
function borboleta(o: Obrado, x: number, z: number, giro: number, i: number): void {
  const { m } = o;
  const y = o.chao(x, z);
  const tom = acabamento('liso', ['#4a5fc0', '#6fb58a', '#8a5cc0'][i % 3]!, { aspereza: 0.5 });
  const cima = [[0, 3.5], [0.35, 3.95], [0.85, 4.35], [1.05, 4.2], [0.8, 3.7], [0, 3.5]] as const;
  const baixo = [[0, 3.5], [0.62, 3.6], [0.75, 3.25], [0.42, 2.98], [0, 3.5]] as const;
  m.em({ x, z, dx: Math.cos(giro), dz: Math.sin(giro) }, () => {
    m.tubo([0, y - 0.2, 0], [0, y + 3.9, 0], 0.045, CANO, 6, 0.035);
    m.com({ classe: 'miudo' }, () => {
      for (const s of [-1, 1]) for (const asa of [cima, baixo]) {
        const p = asa.map(([a, b]): P3 => [a * s, y + b, 0.12 * a]);
        for (let j = 0; j < p.length - 1; j++) m.tubo(p[j]!, p[j + 1]!, 0.018, CANO, 3);
        if (asa === cima) continue;
        m.face(p.slice(0, 4), tom);
        m.face(p.slice(0, 4).reverse(), tom);
      }
    });
  });
}

/** Quarenta postes em volta dos lagos, na beira de fora da pista. */
function postes(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('postes');
  const lugares: { x: number; z: number; a: number }[] = [];
  for (const k of [0, 1] as const) {
    const { pol } = LAGOS[k];
    const beira = afastar(pol, (q) => GRAMADO[k](q) + LARGO[k] + 0.45);
    let falta = 5;
    beira.forEach((a, i) => {
      const j = (i + 1) % beira.length;
      const b = beira[j]!;
      if (MATA_NA_AGUA[k]([(pol[i]![0] + pol[j]![0]) / 2, (pol[i]![1] + pol[j]![1]) / 2])) return;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      for (; falta < l; falta += k ? 9.6 : 10.4) lugares.push({ x: a[0] + ((b[0] - a[0]) * falta) / l, z: a[1] + ((b[1] - a[1]) * falta) / l, a: Math.atan2(b[1] - a[1], b[0] - a[0]) });
      falta -= l;
    });
  }
  const chumbo = acabamento('liso', '#565b5c', { aspereza: 0.5, sujeira: 0.25 });
  for (const { x, z, a } of lugares.slice(0, 40)) m.em({ x, z, dx: Math.cos(a), dz: Math.sin(a) }, () => {
    const y = chao(x, z);
    m.tubo([0, y - 0.2, 0], [0, y + 4.6, 0], 0.065, chumbo, m.simples ? 3 : 4, 0.045);
    if (m.simples) return;
    // braço curto para o lado da água
    m.caixa(-0.04, 0.04, y + 4.52, y + 4.6, 0, 0.75, chumbo, 'fedtb');
    m.caixa(-0.13, 0.13, y + 4.5, y + 4.58, 0.4, 0.95, chumbo, 'fedtc');
    o.x.letraEm(m, CHEIO, [[-0.1, y + 4.495, 0.44], [0.1, y + 4.495, 0.44], [0.1, y + 4.495, 0.92], [-0.1, y + 4.495, 0.92]], cor(LUZ), 1.3);
    solido(o, -0.08, 0.08, y - 0.1, y + 4.5, -0.08, 0.08);
  });
}

/** Árvore de mata, vista sempre de longe: tronco, poucos galhos e copa larga. */
export const NATIVA: Feitio = { ...COPUDA, alto: 10.5, copa: 4.3, gomo: 6.2, pe: 0.24, forquilha: 3, pernadas: 3, cartas: 52, ramo: 2.35, raizes: 0, tons: ['#b9c7a4', '#a4b48e', '#cdd6b6', '#8f9f7e'].map(cor) };

function verde(o: Obrado): void {
  const { m, chao } = o;
  m.marcar('verde');
  for (const [i, [x, z]] of ARAUCARIAS.entries()) {
    araucaria(o, x, chao(x, z), z, i === 0 ? 10 : 14 + ((i * 7) % 5) * 0.7, 40 + i, true);
    solido(o, x - 0.35, x + 0.35, chao(x, z), chao(x, z) + 8, z - 0.35, z + 0.35);
  }
  // mata nos lugares em que o mapa marca mata
  const r = sorteio(77);
  const pes: Ponto[] = [];
  const linhas = [ENTRADA, DE_TRAS, DO_MEIO, DO_SUL, ...LAJES];
  MATAS.forEach((mata, k) => {
    const [xs, zs] = [mata.map((p) => p[0]), mata.map((p) => p[1])];
    let n = 0;
    for (let t = 0; t < 400 && n < [7, 5, 7][k]!; t++) {
      const [x, z] = [Math.min(...xs) + r() * (Math.max(...xs) - Math.min(...xs)), Math.min(...zs) + r() * (Math.max(...zs) - Math.min(...zs))];
      if (!dentro(mata, x, z) || pes.some(([a, b]) => Math.hypot(a - x, b - z) < 8) || LAGOS.some((l) => ateMargem(l.pol, x, z) < 7) || DECKS.some((d) => ateMargem(d, x, z) < 3) || linhas.some((l) => l.some(([a, b]) => Math.hypot(a - x, b - z) < 5))) continue;
      pes.push([x, z]);
      arvore(o, x, z, NATIVA, 900 + pes.length, 0.85 + r() * 0.35);
      n++;
    }
  });
  palmeira(o, PALMA[0], PALMA[1], 3.4, 71);
  if (m.simples) return;
  // bancos de costas para o morro, olhando a água, e lixeiras
  for (const [qual, lista] of [[0, [3, 9, 44, 52, 60, 98, 106]], [1, [16, 26, 38]]] as const) {
    const { pol } = LAGOS[qual];
    const linha = afastar(pol, (q) => GRAMADO[qual](q) + LARGO[qual] + 0.75);
    for (const i of lista) {
      const [k, j] = [i % pol.length, (i + 1) % pol.length];
      if (MATA_NA_AGUA[qual]([(pol[k]![0] + pol[j]![0]) / 2, (pol[k]![1] + pol[j]![1]) / 2])) continue;
      const [a, b] = [linha[k]!, linha[j]!];
      const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const g = Math.atan2(a[1] - b[1], a[0] - b[0]);
      const certo = ateMargem(pol, x - Math.sin(g), z + Math.cos(g)) < ateMargem(pol, x, z) ? g : g + Math.PI;
      banco(o, x, z, certo);
      lixeira(o, x + Math.cos(certo) * 2.1, z + Math.sin(certo) * 2.1, certo);
    }
  }
}
