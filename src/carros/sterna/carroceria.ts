/** Chapas, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, normalizar, ponto, soma, suave } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { Linha2, raiz } from '../comum/curva';
import { anelArco, contornar, linhaArco, macio, RECUO, risco, vidroCom } from '../comum/lataria';
import type { Arco } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  ANEL_ARCO, CIMA_FAROL, CONTORNO_VIGIA, EIXO_D, EIXO_T, FRENTE_CAPO, RAIO_ARCO, S_FIM, T_CINTURA, T_VINCO, X_LABIO, Y_ARCO, Z_BICO, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_CALHA,
  alturaCapo, arcoVidro, baseVidro, beiraParabrisa, beiraTeto, calha, capo, corpo, corpoChoqueT, corpoCom, corpoTampa, deFrente, deTras, emendaCapo, emendaTampa, lado, naFrente, naTras, parabrisa, tDeY, tampa, teto,
  vigia, xVincoCapo, yLabio, zFimTeto, zFundoCapo, zLabio,
} from './forma';

export const ARCO_D: Arco = { mapa: corpo, achar: lado, eixo: EIXO_D, y0: Y_ARCO, raio: RAIO_ARCO.d, anel: ANEL_ARCO, salto: 0.005, de: -17, ate: 197 };
export const ARCO_T: Arco = { ...ARCO_D, eixo: EIXO_T, raio: RAIO_ARCO.t };
const arco = (a: Arco, de: number, ate: number, n: number) => linhaArco(a, a.raio + a.anel, de, ate, n);
/** Ângulos do arco em que o para-lama encontra o para-choque e a soleira. */
const CORTE_D = 47;
const CORTE_T = 128;
const SOLEIRA = 189.5;

/** Altura nominal na frente e atrás, no meio do carro. */
export const tf = (y: number) => tDeY(y, 0);
export const tt = (y: number) => tDeY(y, S_FIM);
export const frente = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
export const tras = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deTras(x!, y!));
export const deLado = (l: readonly (readonly number[])[]) => l.map(([z, y]): P2 => lado(z!, y!));

export const suavizar = (pts: readonly P2[], n: number) => {
  const l = new Linha2(pts);
  return faixa(0, l.fim, n).map((q) => l.p(q));
};

export const FAROL = {
  baixo: suavizar([[0.487, 0.556], [0.54, 0.5535], [0.6, 0.557], [0.66, 0.5705], [0.72, 0.5965], [0.775, 0.633]], 10),
  lado: [[1.772, 0.655], [1.734, 0.679], [1.709, 0.705], [1.697, 0.73], [1.694, 0.75], [1.704, 0.7635]] as P2[],
  dentro: [[0.527, 0.642], [0.513, 0.612], [0.499, 0.583]] as P2[],
};
export const LANTERNA = {
  /** Da emenda da tampa para fora, por cima, até o bico, e volta por baixo. */
  cima: [[0.604, 0.8935], [0.66, 0.893], [0.72, 0.8905]] as P2[],
  bico: suavizar([[-2.03, 0.888], [-1.98, 0.8825], [-1.94, 0.871], [-1.914, 0.856], [-1.908, 0.843], [-1.921, 0.8265], [-1.955, 0.8055]], 10),
  ladoBaixo: [[-1.99, 0.793], [-2.03, 0.7815], [-2.09, 0.7685]] as P2[],
  baixo: [[0.68, 0.7605], [0.6, 0.755], [0.51, 0.7555]] as P2[],
  /** Ponta que entra na tampa. */
  dentro: suavizar([[0.51, 0.7555], [0.45, 0.763], [0.405, 0.7765], [0.38, 0.7915], [0.3725, 0.806], [0.381, 0.825], [0.402, 0.85], [0.424, 0.874], [0.446, 0.8895], [0.475, 0.894], [0.54, 0.8938]], 14),
};

/** Vão da grade da frente, na vista de frente. */
const PTS_GRADE = [[0, 0.713], [0.2, 0.7125], [0.447, 0.705, 0.035], [0.479, 0.665, 0.02], [0.462, 0.598, 0.03], [0.405, 0.535, 0.05], [0.25, 0.503, 0.08], [0.1, 0.4885, 0.06], [0, 0.4865]];
export const GRADE = macio(PTS_GRADE);
/** Entrada de baixo, atrás da placa. */
const PTS_BOCA = [[0, 0.372], [0.27, 0.372, 0.02], [0.33, 0.352, 0.03], [0.474, 0.262, 0.02], [0.44, 0.247, 0.008], [0, 0.247]];
export const BOCA = macio(PTS_BOCA);
/** Entradas laterais: canto vivo por dentro, larga por fora. */
const PTS_TOMADA = [[0.522, 0.4, 0.006], [0.66, 0.4135], [0.762, 0.4115, 0.03], [0.803, 0.393, 0.02], [0.808, 0.335, 0.03], [0.782, 0.286, 0.03], [0.715, 0.27], [0.645, 0.284, 0.03], [0.578, 0.337, 0.03]];
export const TOMADA = macio(PTS_TOMADA, 3);
/** Os três vãos da frente, com cantos retos na versão parada. */
export const vaosDaFrente = (leve: boolean) => (leve ? { grade: macio(PTS_GRADE, 1), boca: macio(PTS_BOCA, 1), tomada: PTS_TOMADA.map(([x, y]): P2 => [x!, y!]) } : { grade: GRADE, boca: BOCA, tomada: TOMADA });
/** Barra de baixo do para-choque de trás pintado: some para os lados e desce na quina. */
const SAIA_TRAS: P2[] = suavizar([[0, 0.44], [0.2, 0.4395], [0.38, 0.435], [0.5, 0.418], [0.6, 0.383], [0.67, 0.335], [0.715, 0.283], [0.74, 0.247]], 12);
export const saiaTras = () => SAIA_TRAS;

const F_PORTA: P2[] = [[0.757, 0.258], [0.76, 0.34], [0.767, 0.45], [0.774, 0.56], [0.778, 0.68], [0.776, 0.77], [0.764, 0.838], [0.738, 0.893], [0.7, 0.93], [0.68, 0.9405]];
const T_PORTA: P2[] = [[-0.37, 0.2905], [-0.44, 0.297], [-0.497, 0.32], [-0.535, 0.363], [-0.562, 0.43], [-0.585, 0.52], [-0.606, 0.62], [-0.622, 0.73], [-0.625, 0.82], [-0.612, 0.9], [-0.585, 0.965], [-0.566, 0.999]];
const Y_PORTA = (z: number) => 0.258 + (0.0325 * (0.757 - z)) / 1.127;

/** Pontos do lábio da tampa: apertados onde ele dobra para a lanterna. A tampa, a face e a dobra usam os mesmos. */
const xsLabio = (leve: boolean) => (leve ? [X_LABIO, 0.54, 0.48, 0.36, 0.2, 0] : [X_LABIO, 0.57, 0.54, 0.51, 0.48, 0.45, 0.42, 0.39, 0.36, 0.3, 0.2, 0.1, 0]);

function contornos(leve: boolean) {
  const n = (k: number) => (leve ? Math.max(1, Math.round(k * 0.4)) : k);
  const ralo = <Q,>(l: readonly Q[]) => (leve ? l.filter((_, i) => i % 3 === 0 || i === l.length - 1) : [...l]);
  const vaos = vaosDaFrente(leve);
  const topoPorta = (de: number, ate: number, k: number) => faixa(de, ate, n(k)).map((z): P2 => lado(z, baseVidro.em(z) - 0.004));
  const emenda = emendaCapo.map(([, y, z]) => lado(z, y));
  const farolLado = deLado(FAROL.lado);
  const pontaCapo = deFrente(0.772, 0.7715);
  const farol: P2[] = [...frente(ralo(FAROL.baixo)), ...farolLado, ...frente([...CIMA_FAROL].reverse()), ...frente(ralo(FAROL.dentro))];

  const paralama = contornar(
    { fixo: arco(ARCO_D, CORTE_D, SOLEIRA, n(22)) },
    [...deLado(ralo(F_PORTA)), lado(0.668, 0.9475), lado(0.664, 0.958), lado(0.69, 0.9635), lado(0.74, 0.965), ...ralo([...emenda].reverse()), pontaCapo, ...[...farolLado].reverse().slice(0, 4), lado(1.7, 0.678)],
  );
  const portaD = contornar([...deLado(ralo([...F_PORTA].reverse())), ...faixa(0.6, -0.25, n(5)).map((z) => lado(z, Y_PORTA(z))), ...deLado(ralo(T_PORTA)), ...topoPorta(-0.5, 0.62, 9)]);

  const bico = deLado(ralo(LANTERNA.bico));
  const lateral = contornar(
    { fixo: arco(ARCO_D, 197, SOLEIRA, 1) },
    [...faixa(0.757, -0.25, n(6)).map((z) => lado(z, Y_PORTA(z) - 0.002)), ...deLado(ralo(T_PORTA)), ...faixa(-0.62, Z_BICO + 0.03, n(9)).map((z) => lado(z, baseVidro.em(z) - 0.002)), lado(Z_BICO, 1.064)],
    faixa(Z_BICO + 0.02, 0.66, n(20)).map((z) => lado(z, arcoVidro.em(z))),
    { fixo: faixa(Z_COLA_BASE, Z_FIM_CALHA, n(26)).map((z) => lado(z, calha.em(z))) },
    [...emendaTampa.map(([, y, z]) => lado(z, y)), ...tras(LANTERNA.cima), ...bico, lado(-1.915, 0.777), lado(-1.84, 0.727), lado(-1.765, 0.695), lado(-1.71, 0.68)],
    { fixo: arco(ARCO_T, CORTE_T, -17, n(24)) },
    [lado(-0.8, 0.181), lado(0.8, 0.181)],
  );

  const grade = frente(vaos.grade);
  const choqueD = contornar(
    [...frente([[0, 0.212], [0.2, 0.211], [0.4, 0.207], [0.55, 0.2], [0.68, 0.197], [0.77, 0.2]]), lado(1.86, 0.205)],
    { fixo: arco(ARCO_D, -17, CORTE_D, n(9)) },
    [lado(1.7, 0.678), ...[...farolLado].reverse().slice(3), ...frente(ralo([...FAROL.baixo].reverse())), ...frente([...FAROL.dentro].reverse()), ...frente([...FRENTE_CAPO].reverse())],
    { fixo: [[0, tf(0.7845)], [0, tf(0.713)]] },
    grade,
    { fixo: [[0, tf(0.4865)], [0, tf(0.372)]] },
    frente(vaos.boca),
    { fixo: [[0, tf(0.247)], [0, tf(0.212)]] },
  );
  const tampaCorte: P2[] = [[0.51, 0.7555], [0.483, 0.734], [0.448, 0.7155], [0.4, 0.706], [0.3, 0.7025], [0.15, 0.701], [0, 0.7005]];
  const choqueT = contornar(
    { fixo: arco(ARCO_T, 197, CORTE_T, n(9)) },
    [lado(-1.71, 0.68), lado(-1.765, 0.695), lado(-1.84, 0.727), lado(-1.915, 0.777), bico[bico.length - 1]!, ...deLado(LANTERNA.ladoBaixo), ...tras(LANTERNA.baixo.slice(0, -1)), ...tras(tampaCorte)],
    { fixo: [[S_FIM, tt(0.7005)], [S_FIM, tt(0.44)]] },
    [...tras(SAIA_TRAS), lado(-2.07, 0.236), lado(-1.94, 0.2325), lado(-1.83, 0.23)],
  );
  const labio = xsLabio(leve).map((x) => deTras(x, yLabio.em(x) - 0.007));
  const face = contornar(
    { fixo: [[S_FIM, tt(yLabio.em(0) - 0.007)], [S_FIM, tt(0.7005)]] },
    [...tras([...tampaCorte].reverse()), ...tras(ralo(LANTERNA.dentro)), deTras(0.604, 0.8935), deTras(0.607, 0.915), labio[0]!],
    { fixo: labio },
  );
  return { farol, paralama, portaD, lateral, choqueD, choqueT, face, vidros: vaosLaterais(n) };
}

/** Altura do vão do vidro logo abaixo do arco, com a folga medida na perpendicular. */
const sobArco = (z: number, folga: number) => {
  const incl = (arcoVidro.em(z + 0.01) - arcoVidro.em(z - 0.01)) / 0.02;
  return arcoVidro.em(z) - folga * Math.hypot(1, incl);
};
/** Emenda entre o vidro da porta e o de trás: sem moldura, só a borracha inclinada. */
const zColuna = (y: number) => -0.566 - (y - 1.0) * 0.235;
function vaosLaterais(n: (k: number) => number) {
  const m = 0.016;
  const b = 0.013;
  const P = (z: number, y: number, r?: number) => [...lado(z, y), r];
  const cima = (de: number, ate: number, k: number) => faixa(de, ate, n(k)).map((z) => P(z, sobArco(z, m)));
  const pe = (z: number, r?: number) => P(z, baseVidro.em(z) + b, r);
  const fecha = (l: (number | undefined)[][]) => macio([...l, l[0]!.slice(0, 2)], n(3)).slice(0, -1);
  const [zd, zt] = [zColuna(1.265) + 0.019, zColuna(1.26) - 0.019];
  return {
    frente: fecha([pe(0.3), pe(-0.1), pe(-0.35), pe(zColuna(1.012) + 0.019, 0.008), P(zd, sobArco(zd, m), 0.014), ...cima(-0.5, 0.5, 11), P(0.57, sobArco(0.57, m), 0.006), pe(0.575, 0.006)]),
    tras: fecha([pe(-0.9), pe(-1.1), pe(-1.22), P(-1.325, 1.066, 0.01), ...cima(-1.25, -0.74, 6), P(zt, sobArco(zt, m), 0.012), pe(zColuna(1.012) - 0.019, 0.008)]),
  };
}

const memo = new Map<boolean, ReturnType<typeof contornos>>();
export const contorno = (leve = false) => {
  let c = memo.get(leve);
  if (!c) memo.set(leve, (c = contornos(leve)));
  return c;
};

// ------------------------------------------------------------ linhas da malha

const sZ = (z: number) => lado(z, 0.55)[0];
const S_GRADE = deFrente(0.46, 0.6)[0];
const S_QUINA = sZ(-1.86);
export const S_LINHAS = linhas(
  faixa(0, S_GRADE, 4),
  faixa(S_GRADE, sZ(1.78), 9),
  faixa(sZ(1.78), sZ(0.95), 6),
  faixa(sZ(0.95), sZ(-0.95), 6),
  faixa(sZ(-0.95), S_QUINA, 7),
  faixa(S_QUINA, deTras(0.44, 0.6)[0], 9),
  faixa(deTras(0.44, 0.6)[0], S_FIM, 4),
);
const tY = (y: number) => tDeY(y, sZ(0));
/** Linhas de altura: apertadas onde a chapa dobra. */
export const T_LINHAS = linhas(
  [0.19, 0.215, 0.2535, 0.285].map(tY),
  [0.36, 0.41, 0.45, 0.5, 0.57, 0.65, 0.74, 0.81],
  [T_VINCO - 0.022, T_VINCO - 0.008, T_VINCO, T_VINCO + 0.01, T_VINCO + 0.03, 0.925, 0.96, 0.985, T_CINTURA, 1.015],
  [1.07, 1.15, 1.23, 1.3, 1.345],
);
/** Marca no contorno os cruzamentos com as linhas da malha: sem isso a dobra corta reto e abre um risco de luz. */
export function pontilhar(m: Malha, mapa: Mapa, c: readonly P2[], us: readonly number[], vs: readonly number[], fixo?: AoLongo): { c: P2[]; fixo: AoLongo } {
  // a versão parada usa só metade das linhas
  const usadas = (l: readonly number[]) => (m.leve ? l.filter((_, i) => i % 2 === 0 || i === l.length - 1) : l);
  const [lu, lv] = [usadas(us), usadas(vs)];
  const r: P2[] = [];
  const f: boolean[] = [];
  c.forEach((a, i) => {
    const b = c[(i + 1) % c.length]!;
    const ks = [0];
    for (const [l, e] of [[lu, 0], [lv, 1]] as const) for (const q of l) if ((a[e] - q) * (b[e] - q) < 0) ks.push((q - a[e]) / (b[e] - a[e]));
    const parada = fixo?.(a, b, i) ?? false;
    const comp = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const [pa, pb] = [mapa.p(...a), mapa.p(...b)];
    ks.sort((x, y) => x - y).forEach((k, n) => {
      const q: P2 = k ? [misturar(a[0], b[0], k), misturar(a[1], b[1], k)] : a;
      if (n) {
        // só onde a corda se afasta da superfície o bastante para aparecer
        const [p, reta] = [mapa.p(...q), misturar3(pa, pb, k)];
        if ((k - ks[n - 1]!) * comp < 2e-4 || (1 - k) * comp < 2e-4 || Math.hypot(p[0] - reta[0], p[1] - reta[1], p[2] - reta[2]) < 2.5e-4) return;
      }
      r.push(q);
      f.push(parada);
    });
  });
  return { c: r, fixo: (_a, _b, i) => f[i] ?? false };
}

const VIRADA: P2[] = [[0, 0], [0.0016, 0.0009], [0.0024, 0.013]];
/** Chapa com fresta e dobra na beirada. Na versão parada a dobra é uma virada só. */
const chapa = (m: Malha, mapa: Mapa, contorno: readonly P2[], us: number[], vs: number[], parado?: AoLongo, furos?: P2[][]) => {
  const q = pontilhar(m, mapa, deslocar(contorno, -RECUO, parado), us, vs, parado);
  m.painel(mapa, q.c, { us, vs, parado: q.fixo, borda: m.leve ? [VIRADA[0]!, VIRADA[2]!] : VIRADA, furos: furos?.map((f) => pontilhar(m, mapa, deslocar(f, 0.0024), us, vs).c) });
};

const degrau = (x: number, l: number) => suave(x / l + 0.5);
/** Relevo do para-choque da frente: aba que nasce entre as entradas e corre por baixo delas. */
const relevoD = (_s: number, _t: number, p: P3) => {
  if (p[1] > 0.5 || p[2] < 1.75) return 0;
  const a = Math.abs(p[0]);
  // quilha entre a boca e a entrada lateral, e a aba de baixo saltada
  const eixo = misturar(0.4, 0.56, suave((0.42 - p[1]) / 0.16));
  const quilha = 0.012 * Math.exp(-(((a - eixo) / 0.05) ** 2)) * suave((0.47 - p[1]) / 0.08) * suave((p[1] - 0.2) / 0.03);
  const aba = 0.012 * degrau(0.246 - p[1], 0.012);
  return quilha + aba;
};
export const choqueD = corpoCom(relevoD);

const LADOS = [0, 0.18, 0.36, 0.54, 0.7, 0.83, 0.93, 1];

export function construirCarroceria(p: Pecas) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno(m.leve);
  m.tinta(0);
  vidro.corVertice(0.01, 0.014, 0.016, 0.42);
  const inteira = (k: { c: P2[]; fixo: AoLongo }, mapa: Mapa = corpo, vs = T_LINHAS, us = S_LINHAS, furos?: P2[][]) => chapa(m, mapa, k.c, us, vs, k.fixo, furos);
  ambos(p, () => {
    inteira(c.paralama);
    inteira(c.portaD);
    inteira(c.lateral);
    const vD = linhas([0.222, 0.2395, 0.2525, 0.28, 0.33, 0.38, 0.42, 0.455, 0.49, 0.54, 0.6, 0.66, 0.72, 0.755].map(tf));
    inteira(c.choqueD, choqueD, vD, S_LINHAS, [frente(vaosDaFrente(m.leve).tomada)]);
    inteira(c.choqueT, corpoChoqueT, linhas([0.26, 0.295, 0.33, 0.38, 0.44, 0.52, 0.6, 0.64, 0.665, 0.685, 0.705, 0.73, 0.77].map(tt)));
    inteira(c.face, corpoTampa, linhas([0.73, 0.77, 0.83, 0.89, 0.93, 0.965].map(tt)), linhas([0.1, 0.2, 0.36, 0.48].map((x) => deTras(x, yLabio.em(x) - 0.007)[0]), [0.42, 0.45].map((x) => deTras(x, 0.82)[0])));
    for (const a of [ARCO_D, ARCO_T]) (m.leve ? anelLeve : anelArco)(m, { ...a, n: 20 });
    construirCapo(m);
    construirTeto(m, paleta);
    construirTampa(m);
    m.tinta(0);
    frisoTeto(paleta);
    molduraLateral(p);
    if (!m.leve) fundoDasFrestas(paleta);
    sombraDasFrestas(paleta);
    churrasqueira(paleta);
    paleta.tinta(T.vazio, 0.05);
    for (const [a, g] of [[ARCO_D, CORTE_D], [ARCO_T, CORTE_T]] as const) risco(paleta, corpo, [linhaArco(a, a.raio + 0.002, g, g, 1)[0]!, linhaArco(a, a.raio + a.anel + 0.006, g, g, 1)[0]!], 0.004, 0.0058);
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  const as = m.leve ? [0, 0.45, 0.85] : LADOS;
  vidroCom(p, parabrisa, [...vaoParabrisa(m.leve), ...direita(vaoParabrisa(m.leve))], linhas(as, as.map((a) => -a)), faixa(0, 1, m.leve ? 2 : 7), { largura: 0.02, prof: 0.004 });
  vidroTraseiro(p);
  if (!m.leve) tetoDeVidro(p);
}

/** Beirada do para-lama em três voltas, para o carro parado. */
function anelLeve(m: Malha, a: Arco) {
  const n = 10;
  const volta = (k: number, prof: number) => linhaArco(a, a.raio + a.anel * k, a.de, a.ate, n).map((q) => fundo(a.mapa, ...q, prof));
  m.grade([volta(1.16, -0.0008), volta(0.3, -a.salto), volta(0, -a.salto), volta(0, 0.02)], { fora: [1, 0, 0], limiar: 50, ao: (i) => (i === 3 ? 0.2 : 1) });
}

// O vão vai de x > 0 para x < 0: a metade começa embaixo no centro e termina em cima no centro.
export const vaoParabrisa = (leve = false): P2[] => macio([[0, 0.01], [0.5, 0.01], [0.988, 0.01, 0.04], [0.988, 0.5], [0.988, 0.988, 0.03], [0.5, 0.988], [0, 0.988]], leve ? 1 : 5).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ capô

const Z_CAPO = [0.92, 1.08, 1.24, 1.4, 1.55, 1.68, 1.78, 1.87, 1.94, 2.0, 2.045];
const K_CAPO = 0.5;
/** No capô a coordenada lateral é relativa ao vinco: a malha acompanha a linha. */
const capoRelativo: Mapa = {
  sinal: -1,
  p(a, z) {
    const x = (a * xVincoCapo(z)) / K_CAPO;
    return [x, alturaCapo(x, z), z];
  },
};
const noCapo = (x: number, z: number): P2 => [(x * K_CAPO) / xVincoCapo(z), z];

function construirCapo(m: Malha) {
  const F = (l: readonly P2[]) => l.map(([x, y]) => { const q = naFrente(x, y); return noCapo(q[0], q[2]); });
  const beira = emendaCapo.map(([x, , z]) => noCapo(x, z)).filter((_, i) => i > 0 && (!m.leve || i % 2 === 1 || i === emendaCapo.length - 1));
  const fundoC = faixa(0.7, 0, m.leve ? 4 : 8).map((x) => noCapo(x, zFundoCapo.em(x)));
  const linhaF = F(FRENTE_CAPO);
  const { c, fixo } = contornar([...linhaF, ...F(CIMA_FAROL.slice(1)), ...beira, ...fundoC], { fixo: [fundoC[fundoC.length - 1]!, linhaF[0]!] });
  chapa(m, capoRelativo, c, m.leve ? [0, 0.12, 0.25, 0.38, 0.5, 0.52, 0.54] : [0, 0.12, 0.25, 0.38, 0.46, 0.49, 0.5, 0.51, 0.54, 0.61], Z_CAPO, fixo);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const xs = faixa(0, 0.725, m.leve ? 4 : 12);
  m.grade(
    xs.map((x): P3[] => {
      const w = parabrisa.p(x / 0.725, 0.012);
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      return [[x, yc - 0.03, zc + 0.012], [x, yc - 0.012, zc + 0.002], [x, yc - 0.014, zc - 0.006], [x, w[1] - 0.006, misturar(zc, w[2], 0.8)], [x, w[1] + 0.001, w[2] + 0.001]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
}

// ------------------------------------------------------------ teto

/** Onde acaba o vidro escuro do teto. */
const W_VIDRO = 0.66;
function construirTeto(m: Malha, preta: Malha) {
  const pedaco = (alvo: Malha, ws: number[], as: number[]) => alvo.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)) });
  if (m.leve) {
    preta.tinta(T.pretoBrilho);
    pedaco(preta, [0, 0.12, 0.38, W_VIDRO], [0, 0.4, 0.8, 1]);
    pedaco(m, [W_VIDRO, 0.83, 1], [0, 0.4, 0.8, 1]);
    return;
  }
  pedaco(m, [0, 0.02, 0.05, 0.09, ...faixa(0.17, 0.9, 8), 0.96, 1], LADOS);
  const ponta = (w: number, dz: number) => {
    const l = LADOS.map((a) => teto.p(a, w));
    m.grade([l, l.map((q) => soma(q, [0, -0.004, 0.003 * dz])), l.map((q) => soma(q, [0, -0.014, 0.001 * dz]))], { fora: [0, 0.2, dz], limiar: 60, ao: (i) => [1, 0.7, 0.1][i]! });
  };
  ponta(0, 1);
  ponta(1, -1);
}

/** Teto panorâmico: chapa preta de brilho por cima da frente do teto. */
function tetoDeVidro(p: Pecas) {
  const m = p.paleta;
  m.tinta(T.pretoBrilho);
  const b = 0.985;
  const meia: P2[] = macio([[0, 0.006], [0.5, 0.006], [b, 0.006, 0.02], [b, 0.3], [b, W_VIDRO, 0.03], [0.5, W_VIDRO + 0.004], [0, W_VIDRO + 0.006]], 3).filter(([a]) => a > 1e-6);
  const todo = [...meia, ...[...meia].reverse().map(([a, w]): P2 => [-a, w])];
  m.painel(teto, todo, { us: linhas(LADOS, LADOS.map((a) => -a)), vs: [0.02, 0.05, 0.09, 0.17, 0.26, 0.35, 0.45, 0.55], prof: -0.0022, borda: [[0, 0], [0.002, 0.0008], [0.003, 0.0026]] });
  // emenda escura entre o vidro e a chapa de trás
  const w = (a: number) => (a > b - 0.02 ? W_VIDRO : W_VIDRO + 0.004) + 0.002;
  risco(m, teto, linhas(LADOS.slice(0, -1), LADOS.slice(0, -1).map((a) => -a)).map((a): P2 => [a, w(Math.abs(a))]), 0.006, 0.0012);
}

/** Friso escuro que corre do pé do para-brisa até a tampa, entre a coluna e o vidro ou o teto. */
function frisoTeto(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE - 0.002, Z_COLA_TOPO, m.leve ? 3 : 10), ...faixa(Z_COLA_TOPO - 0.05, Z_FIM_CALHA, m.leve ? 5 : 16)];
  m.tinta(T.borracha);
  m.grade(
    zs.map((z): P3[] => {
      const st = lado(z, calha.em(z));
      const a = corpo.p(...st);
      const n = normalDe(corpo, ...st);
      const x = a[0] - 0.012;
      const b = z > Z_COLA_TOPO + 1e-6 ? beiraParabrisa(raiz((v) => z - beiraParabrisa(v)[2], -0.05, 1.05)) : z > zFimTeto(1) ? beiraTeto(z) : vigia.p(x, z);
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      if (m.leve) return [d(-0.1, -0.004), d(0.2, 0.0016), d(1, 0.0016), d(1.25, -0.006)];
      return [d(-0.05, -0.006), d(-0.05, 0.0008), d(0.2, 0.0014), d(0.5, 0.0002), d(0.8, 0.0014), d(1.15, 0.0012), d(1.25, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50, ao: (_i, j) => (m.leve ? 0.8 : [0.2, 0.9, 1, 0.45, 1, 0.9, 0.2][j]!) },
  );
}

// ------------------------------------------------------------ vidros laterais

export const contornoVidros = (leve = false) => [
  ...faixa(Z_PONTA(), Z_BICO + 0.004, leve ? 9 : 24).map((z) => lado(z, arcoVidro.em(z))),
  ...faixa(Z_BICO + 0.004, 0.655, leve ? 6 : 17).map((z) => lado(z, baseVidro.em(z))),
];
function Z_PONTA() {
  return 0.65;
}

function molduraLateral(p: Pecas) {
  const m = p.paleta;
  const v = contorno(m.leve).vidros;
  const c = deslocar(contornoVidros(m.leve), -0.0008);
  m.tinta(T.pretoBrilho);
  const VS = m.leve ? [1.18] : [1.06, 1.12, 1.18, 1.24, 1.3];
  m.painel(corpo, c, { us: S_LINHAS, vs: VS, prof: 0.0014, furos: [v.frente, v.tras], borda: m.leve ? null : [[0, 0], [0.001, 0.001], [0.0012, 0.008]] });
  for (const vao of [v.frente, v.tras])
    if (m.leve) p.vidro.painel(corpo, vao, { us: S_LINHAS, vs: VS, prof: 0.0016 });
    else vidroCom(p, corpo, vao, S_LINHAS, VS, { largura: 0.006, prof: 0.0045 });
  // friso cromado em volta de toda a área dos vidros
  m.tinta(T.cromado, 0.95);
  const n = m.leve ? 7 : 21;
  const perfil: P2[] = m.leve ? [[0, 0.003], [0.009, 0.003]] : [[-0.0005, 0.001], [0.0015, 0.0035], [0.0065, 0.0035], [0.0095, 0.0005]];
  const fio = (zs: number[], y: (z: number, d: number) => number, fora: P3) =>
    m.grade(zs.map((z) => perfil.map(([d, h]) => fundo(corpo, ...lado(z, y(z, d)), -h))), { fora, limiar: 40 });
  fio(faixa(0.652, Z_BICO + 0.002, n), (z, d) => sobArco(z, d), [1, 0.3, 0]);
  fio(faixa(0.652, Z_BICO + 0.002, n), (z, d) => Math.min(baseVidro.em(z) + d, sobArco(z, 0.001)), [1, 0.3, 0]);
}

/** Parte transparente do vidro de trás; em volta dela o vidro é pintado de preto. */
const inteiroVigia = (l: readonly P2[]): P2[] => [...l, ...[...l].reverse().filter(([x]) => x > 1e-6).map(([x, z]): P2 => [-x, z])];
export const vaoTras = (leve = false): P2[] =>
  inteiroVigia(macio([[0, -1.9], [0.2, -1.887], [0.35, -1.85, 0.05], [0.452, -1.76, 0.08], [0.482, -1.62, 0.05], [0.482, -1.4, 0.03], [0.25, -1.408], [0, -1.41]], leve ? 1 : 4).filter(([x]) => x >= 0));
function vidroTraseiro(p: Pecas) {
  const m = p.paleta;
  const topo = [0.526, 0.4, 0.2, 0].map((x): P2 => [x, zFimTeto(x / 0.526) - 0.005]);
  const fora = inteiroVigia([...CONTORNO_VIGIA, [0.5305, -1.68], [0.53, -1.5], [0.525, -1.4], ...topo]);
  const vao = vaoTras(m.leve);
  const us = linhas(...[1, -1].map((l) => (m.leve ? [0, 0.3, 0.47] : [0, 0.13, 0.26, 0.37, 0.45, 0.5]).map((x) => x * l)));
  const vs = m.leve ? [-1.8, -1.6] : [-1.88, -1.8, -1.7, -1.6, -1.5, -1.42];
  m.tinta(T.pretoBrilho);
  m.painel(vigia, deslocar(fora, -0.002), { us, vs, prof: -0.0006, furos: [vao], borda: m.leve ? null : [[0, 0], [0.0014, 0.0006], [0.002, 0.01]] });
  p.vidro.painel(vigia, vao, { us, vs, prof: 0.0002 });
}

// ------------------------------------------------------------ tampa traseira

function construirTampa(m: Malha) {
  const vidro = CONTORNO_VIGIA.map(([x, z]): P2 => [x, z - 0.003]);
  const corte = emendaTampa.map(([x, , z]): P2 => [x, z]);
  const labio = xsLabio(m.leve).map((x): P2 => [x, zLabio.em(x) + 0.009]);
  const { c, fixo } = contornar([...vidro, [0.5255, -1.75] as P2, ...corte, [0.6045, -2.142] as P2], { fixo: [[0.6045, -2.142], ...labio] }, { fixo: [labio[labio.length - 1]!, vidro[0]!] });
  chapa(m, tampa, c, [0.1, 0.2, 0.36, 0.48, 0.54], [-1.8, -1.87, -1.94, -2.0, -2.06, -2.12, -2.17, -2.21, -2.25, -2.28, -2.305, -2.322], fixo);
  // lábio: dobra curta entre a tampa e a face de trás
  const cima = labio.map(([x, z]) => tampa.p(x, z));
  const meio = labio.map(([x]): P3 => naTras(x, yLabio.em(x) + 0.0015));
  const baixo = labio.map(([x]) => naTras(x, yLabio.em(x) - 0.007));
  m.tinta(0);
  m.filete(cima, meio, baixo, 3, [0, 0.6, -1], (i) => normalDe(tampa, labio[i]![0], labio[i]![1]), (i) => normalDe(corpo, ...deTras(labio[i]![0], yLabio.em(labio[i]![0]) - 0.007)));
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

/** Fio escuro logo abaixo da chapa: sem ele a fresta some na pintura clara. */
function sombraDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const fio = (l: readonly P2[], mapa: Mapa = corpo) => {
    risco(m, mapa, l, 0.0068, -0.0014);
    // na versão parada o fundo da fresta é outra tira, mais larga e mais funda
    if (m.leve) risco(m, mapa, l, 0.024, -0.012);
  };
  const noArco = (a: Arco, g: number) => linhaArco(a, a.raio + a.anel, g, g, 1)[0]!;
  fio(deLado(F_PORTA));
  fio(deLado(T_PORTA));
  fio(faixa(0.757, -0.37, 6).map((z) => lado(z, Y_PORTA(z) - 0.001)));
  fio(frente(FRENTE_CAPO));
  fio([...deLado([[1.7, 0.725], [1.709, 0.705], [1.7, 0.678]]), noArco(ARCO_D, CORTE_D)]);
  fio([...deLado([[-1.955, 0.8055], [-1.915, 0.777], [-1.84, 0.727], [-1.765, 0.695], [-1.71, 0.68]]), noArco(ARCO_T, CORTE_T)]);
  fio(tras([[0.607, 0.922], [0.604, 0.8935]]));
  fioDuplo(m, emendaCapo, capo);
  fioDuplo(m, emendaTampa, tampa, 0.0004);
}

/** O mesmo fio onde duas superfícies se encontram em quina: a da lateral e a de cima, dada por (x, z). */
function fioDuplo(m: Malha, l: readonly P3[], cima: Mapa, fundura = 0.0014) {
  const lados = (meia: number, prof: number) =>
    m.grade(
      l.map((p, i) => {
        const [a, b] = [l[Math.max(0, i - 1)]!, l[Math.min(l.length - 1, i + 1)]!];
        const c = Math.hypot(b[0] - a[0], b[2] - a[2]);
        const fora: P3 = [Math.abs(b[2] - a[2]) / c, 0, (b[0] - a[0]) / c];
        const [nl, nc] = [normalDe(corpo, ...lado(p[2], p[1])), normalDe(cima, p[0], p[2])];
        const ao = (n: P3, k: number) => soma(soma(p, normalizar(soma(fora, n, -ponto(fora, n))), k), n, -prof);
        return [ao(nl, meia), soma(p, normalizar(soma(nl, nc)), -prof), ao(nc, -meia)];
      }),
      { fora: [0.3, 1, 0], limiar: 80 },
    );
  lados(0.0034, fundura);
  if (m.leve) lados(0.016, 0.012);
}

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const us = S_LINHAS.filter((_, i) => i % 3 === 0);
  const vs = [0.3, 0.45, 0.63, 0.8, T_VINCO];
  const A = (a: Arco, de: number, ate: number) => arco({ ...a, anel: a.anel + 0.012 }, de, ate, m.leve ? 7 : 14);
  m.painel(
    corpo,
    [
      ...emendaCapo.filter((_, i) => i % 2 === 0).map(([, y, z]) => lado(z, y - 0.012)), lado(0.7, 0.93), ...faixa(0.5, -1.25, 8).map((z) => lado(z, baseVidro.em(z) - 0.006)), lado(-1.6, 0.98), lado(-1.9, 0.94), lado(-1.95, 0.82),
      lado(-1.84, 0.71), ...A(ARCO_T, 120, -14), lado(-0.8, 0.2), lado(0.8, 0.2), ...A(ARCO_D, 194, 50),
    ],
    { us, vs, prof: 0.0145 },
  );
  // pé da coluna, em volta do farol, sob o capô e sob a tampa
  m.painel(corpo, [lado(0.86, 0.935), lado(0.69, 0.92), lado(0.62, 0.95), lado(0.7, 0.975), lado(0.8, 0.967)], { us, vs, prof: 0.01 });
  m.painel(capo, [...faixa(0, 0.68, 5).map((x): P2 => [x, zFundoCapo.em(x) + 0.04]), [0.757, 1.0], [0.76, 1.3], [0.75, 1.68], [0.7, 1.79], [0.6, 1.94], [0.5, 2.01], [0.3, 2.055], [0, 2.065]], { us: faixa(0, 0.7, 5), vs: faixa(1, 2, 7), prof: 0.013 });
  m.painel(tampa, [[0, -1.93], [0.3, -1.88], [0.46, -1.78], [0.5, -1.74], [0.56, -1.77], [0.625, -1.86], [0.655, -1.94], [0.655, -2.02], [0.63, -2.12], [0.4, -2.2], [0, -2.25]], { us: faixa(0, 0.6, 4), vs: [-1.85, -1.95, -2.05, -2.15], prof: 0.014 });
  const beira: P2[] = [[0, 0.7], [0.3, 0.702], [0.4, 0.706], [0.45, 0.717], [0.49, 0.74], [0.53, 0.77], [0.56, 0.8], [0.59, 0.85], [0.607, 0.9], [0.61, 0.93]];
  risco(m, corpo, tras(beira), 0.05, -0.013);
  // atrás do contorno do farol
  risco(m, corpo, frente([[0, 0.7845], ...FRENTE_CAPO.slice(2)]), 0.04, -0.014);
  risco(m, corpo, frente(CIMA_FAROL), 0.017, -0.016);
}
