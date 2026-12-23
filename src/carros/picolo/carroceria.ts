/** Chapas, vidros e borrachas de fora. Desenhado no lado esquerdo e espelhado. */
import { deslocar, faixa, fundo, linhas, misturar, normalDe, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { Curva, Linha2, raiz } from '../comum/curva';
import { contornar, linhaArco, macio, risco } from '../comum/lataria';
import type { Arco } from '../comum/lataria';
import { T } from '../comum/materiais';
import { ambos } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import {
  ANEL_ARCO, EIXO_D, EIXO_T, RAIO_ARCO, S_FIM, S_TAMPA, X_CAPO, Y_ARCO, Z_BICO, Z_COLA_BASE, Z_COLA_TOPO, Z_FIM_CALHA, Z_PONTA_FAROL,
  alturaCapo, arcoVidro, baseVidro, beiraParabrisa, beiraTeto, calha, capo, corpo, corpoCom, deFrente, deTras, lado, noLado, parabrisa, peVidro, teto, tf, topoPorta, tt, yDeT,
  xVinco, yEmendaCapo, yPrateleira, zCapo, zFundoCapo,
} from './forma';
import { chapaDe, densa, enxugar } from './recorte';
import type { Contorno } from './recorte';

export const ARCO_D: Arco = { mapa: corpo, achar: lado, eixo: EIXO_D, y0: Y_ARCO, raio: RAIO_ARCO, anel: ANEL_ARCO, salto: -0.013, de: -8, ate: 193 };
export const ARCO_T: Arco = { ...ARCO_D, eixo: EIXO_T, de: -13, ate: 187 };
const arco = (a: Arco, de: number, ate: number, n: number) => linhaArco(a, a.raio + a.anel, de, ate, n);
/** Ângulos do arco em que o para-lama encontra o para-choque e a soleira. */
const CORTE_D = 47;
const CORTE_T = 104;
const SOLEIRA = 180;

const suavizar = (pts: P2[], n: number) => {
  const l = new Linha2(pts);
  return faixa(0, l.fim, n).map((q) => l.p(q));
};
/** Contorno do farol: ponta baixa junto da grade, abre e sobe pelo para-lama até o canto do capô. */
export const FAROL = {
  baixo: suavizar([[0.4, 0.617], [0.47, 0.616], [0.55, 0.621], [0.62, 0.636], [0.672, 0.66]], 7),
  lado: suavizar([[1.715, 0.683], [1.65, 0.716], [1.6, 0.755], [1.55, 0.801], [1.5, 0.853], [Z_PONTA_FAROL, yEmendaCapo.em(Z_PONTA_FAROL)]], 9).slice(0, -1),
  cima: suavizar([[X_CAPO, yEmendaCapo.em(Z_PONTA_FAROL)], [0.664, 0.878], [0.634, 0.862], [0.57, 0.835], [0.507, 0.806]], 8).slice(1),
  dentro: suavizar([[0.49, 0.788], [0.455, 0.728], [0.42, 0.665], [0.4, 0.628]], 5),
};
/** Emenda da frente do capô, do centro até o canto do farol. */
const FRENTE_CAPO: P2[] = [[0, 0.856], [0.12, 0.855], [0.24, 0.851], [0.35, 0.844], [0.42, 0.834], [0.465, 0.821], [0.495, 0.808]];

/** Meia lanterna traseira: quadrilátero alto, com a ponta de fora comprida pela lateral. */
function contornoLanterna() {
  const cima: P2[] = macio([[S_TAMPA, tt(0.976)], [...deTras(0.6, 0.992), 0.02], [...lado(-1.6, 0.992), 0.05], [...lado(-1.51, 0.983), 0.02], [...lado(-1.442, 0.868), 0.01], lado(-1.462, 0.8595)]);
  // embaixo acompanha a prateleira do para-choque e se afasta dela até a tampa
  const s0 = cima[cima.length - 1]![0];
  const folga = new Curva([[0, 0.013], [0.35, 0.015], [0.5, 0.019], [0.6, 0.026], [0.72, 0.035], [0.86, 0.045], [1, 0.0505]]);
  const baixo = faixa(0, 1, 14).map((k): P2 => [misturar(s0, S_TAMPA, k), tt(yPrateleira(misturar(s0, S_TAMPA, k)) + folga.em(k))]);
  return { cima, baixo };
}
const S_BICO_LANTERNA = lado(-1.437, 0.848)[0];

const PLACA_TRAS = (r = 0.022): P2[] => densa(macio([[S_FIM, tt(0.604)], [...deTras(0.3, 0.604), r], [...deTras(0.372, 0.412), r], [S_FIM, tt(0.412)]]));
const PUXADOR = (): P2[] => macio([[S_FIM, tt(0.759)], [...deTras(0.0635, 0.759), 0.01], [...deTras(0.0635, 0.84), 0.01], [S_FIM, tt(0.84)]]);
/** Grades: fenda fina em cima, escudo com bico embaixo. Do centro para fora e de volta ao centro. */
export const GRADE_CIMA = (d = 0): P2[] => densa(macio([[0, tf(0.797 + d)], deFrente(0.2, 0.7965 + d), [...deFrente(0.409 + d, 0.793 + d), 0.008], [...deFrente(0.394 + d, 0.7255 - d), 0.008], deFrente(0.2, 0.7255 - d), [0, tf(0.7255 - d)]], 3));
export const GRADE_BAIXO = (d = 0): P2[] => densa(macio([[0, tf(0.6785 + d)], deFrente(0.2, 0.6785 + d), [...deFrente(0.377 + d * 1.2, 0.6785 + d), 0.009], [...deFrente(0.334 + d, 0.571 - d * 0.6), 0.03], deFrente(0.17, 0.533 - d), [0, tf(0.514 - d)]], 3));
export const BOCA = (d = 0): P2[] => densa(macio([[0, tf(0.436 + d)], deFrente(0.3, 0.436 + d), deFrente(0.55, 0.44 + d), [...deFrente(0.69 + d, 0.446 + d), 0.014], [...deFrente(0.682 + d, 0.326 - d), 0.018], deFrente(0.5, 0.324 - d), deFrente(0.25, 0.324 - d), [0, tf(0.324 - d)]], 3));

// portas, de baixo para cima
const FRENTE_PORTA: P2[] = suavizar([[0.81, 0.303], [0.825, 0.4], [0.838, 0.5], [0.845, 0.6], [0.846, 0.7], [0.842, 0.8], [0.832, 0.9], [0.815, 0.98], [0.79, 1.04], [0.756, 1.083]], 13);
const COLUNA_B: P2[] = [[-0.185, 0.303], [-0.172, 0.5], [-0.164, 0.65], [-0.165, 0.8], [-0.172, 0.9], [-0.19, 0.985]];
const TRAS_PORTA: P2[] = suavizar([[-0.705, 0.303], [-0.755, 0.368], [-0.82, 0.46], [-0.9, 0.565], [-1.0, 0.685], [-1.1, 0.805], [-1.15, 0.88], [-1.179, 0.935], [-1.187, 0.985], [-1.184, 1.03]], 15);
/** Fim da moldura pintada da porta de trás, onde ela morre no preto. */
const Z_FIM_MOLDURA = -1.085;
const topoSuave = new Curva([[-1.085, 1.2445], [-1.05, 1.274], [-1.0, 1.299], [-0.95, 1.317], [-0.85, 1.344], [-0.7, 1.375]]);
const topo = (z: number) => (z < -0.7 ? topoSuave.em(z) : topoPorta.em(z));

function contornos(leve: boolean) {
  const L = (l: readonly (readonly number[])[]) => l.map(([z, y]): P2 => lado(z!, y!));
  const F = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deFrente(x!, y!));
  const R = (l: readonly (readonly number[])[]) => l.map(([x, y]): P2 => deTras(x!, y!));
  const c0 = (y: number): P2 => [0, tf(y)];
  const c1 = (y: number): P2 => [S_FIM, tt(y)];
  const zs = (de: number, ate: number, n: number, y: (z: number) => number) => faixa(de, ate, n).map((z) => lado(z, y(z)));

  const emendaCapo = zs(Z_COLA_BASE, Z_PONTA_FAROL, 9, (z) => yEmendaCapo.em(z));
  // a emenda do para-choque sai do meio da beirada de fora do farol e vai até a caixa de roda
  const quina = FAROL.lado.findIndex(([z]) => z < 1.67);
  const corteD = [lado(1.633, 0.676), lado(1.604, 0.65)];
  const corteT = [lado(-1.427, 0.821), lado(-1.4, 0.771)];
  const farol: P2[] = [...F(FAROL.baixo), ...L(FAROL.lado), emendaCapo[emendaCapo.length - 1]!, ...F(FAROL.cima), ...F(FAROL.dentro)];

  const paralama = contornar(
    { fixo: arco(ARCO_D, CORTE_D, SOLEIRA, 24) },
    [lado(0.8285, 0.303), ...L(FRENTE_PORTA), lado(0.79, calha.em(0.79))],
    { fixo: zs(0.79, Z_COLA_BASE, 5, (z) => calha.em(z)) },
    [...emendaCapo, ...L(FAROL.lado.slice(quina).reverse()), ...corteD],
  );
  const portaD = contornar([
    ...L(FRENTE_PORTA), ...zs(0.72, -0.245, 16, topo), lado(-0.2425, arcoVidro.em(-0.2425)), ...zs(-0.2, 0.66, 14, (z) => arcoVidro.em(z)), lado(0.72, arcoVidro.em(0.72)), lado(Z_BICO, 0.9855),
    ...zs(0.68, -0.19, 8, (z) => baseVidro.em(z)), ...L([...COLUNA_B].reverse()),
  ]);
  const portaT = contornar([...L(COLUNA_B), ...zs(-0.2, -1.18, 8, (z) => baseVidro.em(z)), ...L([...TRAS_PORTA].reverse())]);
  const molduraT = contornar([...zs(-0.2495, Z_FIM_MOLDURA, 14, topo), ...zs(Z_FIM_MOLDURA + 0.004, -0.2495, 13, (z) => arcoVidro.em(z))]);

  const lanterna = contornoLanterna();
  const cumeChoque = faixa(S_BICO_LANTERNA, S_TAMPA, 14).map((s): P2 => [s, tt(yPrateleira(s))]);
  const quarto = contornar(
    { fixo: arco(ARCO_D, 193, SOLEIRA, 2) },
    [lado(0.8285, 0.299), ...L([[0.81, 0.299], [-0.185, 0.299]]), ...L(TRAS_PORTA), ...zs(-1.186, -1.6, 5, (z) => baseVidro.em(z)), [S_TAMPA, tt(1.061)], ...lanterna.cima.slice(0, -1), cumeChoque[0]!, ...corteT],
    { fixo: arco(ARCO_T, CORTE_T, -13, 24) },
    [lado(-0.7, 0.198), lado(0.7, 0.198)],
  );
  const arcada = contornar(
    [lado(0.79, calha.em(0.79)), ...zs(0.756, Z_FIM_MOLDURA, 26, topo), ...zs(-1.12, -1.6, 9, (z) => arcoVidro.em(z)), [S_TAMPA, tt(1.098)]],
    [[S_TAMPA, tt(1.098)], [S_TAMPA, tt(1.3)]],
    { fixo: [[S_TAMPA, tt(1.3)], [S_TAMPA, tt(1.355)], ...[-1.37, -1.34, -1.31].map((z) => lado(z, calha.em(z)))] },
    { fixo: zs(Z_FIM_CALHA, 0.79, 26, (z) => calha.em(z)) },
  );
  const cunha = contornar([...lanterna.baixo, ...[...cumeChoque].reverse()]);

  const choqueD = contornar(
    [c0(0.226), ...F([[0.2, 0.225], [0.4, 0.224], [0.56, 0.226], [0.655, 0.232]])],
    { fixo: arco(ARCO_D, -8, CORTE_D, 10) },
    [...[...corteD].reverse(), ...L(FAROL.lado.slice(0, quina + 1).reverse()), ...F([...FAROL.baixo].reverse()), ...F([...FAROL.dentro].reverse()), ...F([...FRENTE_CAPO].reverse())],
    { fixo: [c0(0.856), c0(0.797)] },
    GRADE_CIMA(),
    { fixo: [c0(0.7255), c0(0.6785)] },
    GRADE_BAIXO(),
    { fixo: [c0(0.514), c0(0.436)] },
    BOCA(),
    { fixo: [c0(0.324), c0(0.226)] },
  );
  const choqueT = contornar(
    { fixo: arco(ARCO_T, 187, CORTE_T, 10) },
    [...[...corteT].reverse(), ...cumeChoque, c1(0.6835)],
    { fixo: [c1(0.6835), c1(0.604)] },
    PLACA_TRAS(),
    { fixo: [c1(0.412), c1(0.262)] },
    R([[0.2, 0.262], [0.34, 0.26], [0.48, 0.254]]),
  );
  const V = (k: number) => misturar(1.046, 1.074, k ** 1.3);
  const vidro = faixa(1, 0, 6).map((k): P2 => [S_FIM - (S_FIM - S_TAMPA) * k, tt(V(k))]);
  const tampa = contornar(
    [c1(0.6885), ...faixa(0.2, 1, 4).map((k): P2 => [S_FIM - (S_FIM - S_TAMPA) * k, tt(misturar(0.6885, 0.7015, k ** 1.4))])],
    [[S_TAMPA, tt(0.75)], [S_TAMPA, tt(0.87)], [S_TAMPA, tt(0.98)], ...vidro],
    { fixo: [c1(1.046), c1(0.84)] },
    [...PUXADOR()].reverse(),
    { fixo: [c1(0.759), c1(0.6885)] },
  );
  return { farol, paralama, portaD, portaT, molduraT, quarto, arcada, cunha, lanterna, cumeChoque, choqueD, choqueT, tampa, vidro, emendaCapo, vidrosLaterais: vaosLaterais(leve) };
}

/** Altura do vão do vidro logo abaixo do arco, com a moldura medida na perpendicular. */
const sobArco = (z: number, folga: number) => {
  const incl = (arcoVidro.em(z + 0.01) - arcoVidro.em(z - 0.01)) / 0.02;
  return arcoVidro.em(z) - folga * Math.hypot(1, incl);
};
function vaosLaterais(leve: boolean) {
  const m = 0.016;
  const b = 0.014;
  const P = (z: number, y: number, r?: number) => [...lado(z, y), r];
  const cima = (de: number, ate: number, n: number) => faixa(de, ate, n).map((z) => P(z, sobArco(z, m)));
  const canto = (z: number, r: number) => P(z, sobArco(z, m), r);
  const pe = (z: number, r: number) => P(z, baseVidro.em(z) + b, r);
  const fecha = (l: (number | undefined)[][]) => enxugar({ c: macio([...l, l[0]!.slice(0, 2)], leve ? 1 : 3).slice(0, -1), fixo: () => false }, corpo, leve ? 0.003 : 0.0007).c;
  return {
    frente: fecha([P(0.3, baseVidro.em(0.3) + b), pe(-0.112, 0.012), canto(-0.17, 0.016), ...cima(-0.04, 0.57, leve ? 3 : 6), canto(0.655, 0.03), pe(0.672, 0.012)]),
    tras: fecha([P(-0.6, baseVidro.em(-0.6) + b), pe(-0.838, 0.008), canto(-0.838, 0.008), ...(leve ? cima(-0.58, -0.58, 1).slice(1) : cima(-0.72, -0.44, 2)), canto(-0.317, 0.016), pe(-0.303, 0.012)]),
    vigia: fecha([P(-0.95, baseVidro.em(-0.95) + b), pe(-1.105, 0.016), P(-1.052, 1.226, 0.03), ...cima(-0.99, -0.92, 2), canto(-0.868, 0.008), pe(-0.868, 0.008)]),
  };
}

const memo: Partial<Record<'leve' | 'cheio', ReturnType<typeof contornos>>> = {};
export const contorno = (leve = false) => (memo[leve ? 'leve' : 'cheio'] ??= contornos(leve));

// ------------------------------------------------------------ linhas da malha

const sZ = (z: number) => lado(z, 0.6)[0];
export const S_LINHAS = linhas(
  faixa(0, deFrente(0.42, 0.6)[0], 5),
  faixa(deFrente(0.42, 0.6)[0], sZ(1.72), 6),
  faixa(sZ(1.72), sZ(0.88), 9),
  faixa(sZ(0.88), sZ(0.5), 3),
  faixa(sZ(0.5), sZ(-0.5), 3),
  faixa(sZ(-0.5), sZ(-0.88), 3),
  faixa(sZ(-0.88), S_TAMPA, 12),
  faixa(S_TAMPA, S_FIM, 5),
);
/** Menos linhas para o carro parado, que só é visto de longe. */
const S_LEVE = linhas(
  faixa(0, deFrente(0.42, 0.6)[0], 2), faixa(deFrente(0.42, 0.6)[0], sZ(1.72), 3), faixa(sZ(1.72), sZ(0.88), 4), [sZ(0)], faixa(sZ(-0.88), S_TAMPA - 0.45, 3), faixa(S_TAMPA - 0.45, S_TAMPA, 4), faixa(S_TAMPA, S_FIM, 2),
).flatMap((s, i, l) => (i + 1 < l.length ? [s, (s + l[i + 1]!) / 2] : [s]));
/** A malha leve pula uma linha sim, outra não: a lista já vem com os meios que ela joga fora. */
export const linhasS = (m: Malha) => (m.leve ? S_LEVE : S_LINHAS);
const T_LEVE = [0.25, 0.28, 0.31, 0.4, 0.5, 0.58, 0.67, 0.72, 0.8, 0.85, 0.9, 0.95, 1.0, 1.06, 1.12, 1.18, 1.25];
/** Contorno enxugado só na versão leve. */
export const enxuto = (m: Malha, c: P2[], tol = 0.0035) => (m.leve ? enxugar({ c, fixo: () => false }, corpo, tol).c : c);
export const T_LINHAS = [0.202, 0.214, 0.286, 0.3, 0.316, 0.39, 0.47, 0.55, 0.63, 0.71, 0.78, 0.84, 0.888, 0.912, 0.936, 0.98, 1.0, 1.022, 1.09, 1.16, 1.23, 1.3, 1.36, 1.42];

const degrau = (x: number, l: number) => suave(x / l + 0.5);
/** Dobra que corre da caixa de roda até o nicho da placa: embaixo dela a chapa salta. */
const relevoT = (_s: number, _t: number, p: P3) => (p[2] > -1.55 ? 0 : 0.007 * degrau(0.458 - p[1], 0.009) * suave((-1.55 - p[2]) / 0.14));
export const choqueT = corpoCom(relevoT);
/** O para-choque de trás com a altura contada a partir da prateleira: a quina dela fica numa linha só da malha. */
const altoReto = (s: number, y: number) => y - (yPrateleira(s) - yPrateleira(S_FIM)) * suave((y - 0.45) / 0.24);
const choqueReto: Mapa = { sinal: 1, p: (s, v) => choqueT.p(s, tt(raiz((y) => altoReto(s, y) - v, v - 0.001, v + 0.16))) };
const endireitar = (l: readonly P2[]) => l.map(([s, t]): P2 => [s, altoReto(s, yDeT(t, -1.1))]);

const LADOS = [0, 0.18, 0.36, 0.54, 0.7, 0.83, 0.93, 1];

export function construirCarroceria(p: Pecas, completo: boolean) {
  const { pintura: m, paleta, vidro } = p;
  const c = contorno(p.paleta.leve);
  m.tinta(0);
  vidro.corVertice(0.01, 0.014, 0.014, 0.38);
  const inteira = (k: Contorno, mapa: Mapa = corpo, vs = m.leve ? T_LEVE : T_LINHAS, us = linhasS(m)) => chapaDe(m, mapa, k, us, vs);
  ambos(p, () => {
    inteira(c.paralama);
    inteira(c.portaD);
    inteira(c.portaT);
    inteira(c.molduraT);
    inteira(c.quarto);
    inteira(c.arcada, corpo, m.leve ? T_LEVE : linhas(T_LINHAS, [1.33, 1.39, 1.44]));
    chapaDe(m, corpo, c.cunha, linhasS(m), [0.78]);
    const vD = linhas([0.21, 0.24, 0.262, 0.3, 0.36, 0.42, 0.46, 0.5, 0.54, 0.58], faixa(0.62, 0.84, 9));
    inteira(c.choqueD, corpo, vD);
    inteira({ c: endireitar(c.choqueT.c), fixo: c.choqueT.fixo }, choqueReto, [0.24, 0.29, 0.38, 0.448, 0.4535, 0.4625, 0.468, 0.53, 0.59, 0.625, 0.645, 0.66, 0.672, 0.682]);
    inteira(c.tampa, corpo, [0.72, 0.75, 0.78, 0.81, 0.84, 0.87, 0.9, 0.925, 0.95, 0.975, 1.0, 1.03].map(tt));
    arcoVivo(m, ARCO_D);
    arcoVivo(m, ARCO_T);
    construirCapo(m);
    construirTeto(m);
    construirAerofolio(m);
    nichos(m);
    m.tinta(0);
    canaleta(paleta);
    molduraLateral(p);
    fundoDasFrestas(paleta);
    churrasqueira(paleta, completo);
    // emenda do para-choque atravessa a dobra do arco
    paleta.tinta(T.vazio, 0.05);
    for (const [a, g] of [[ARCO_D, CORTE_D], [ARCO_T, CORTE_T]] as const) {
      const q = (r: number, d: number) => fundo(corpo, ...linhaArco(a, r, g, g, 1)[0]!, d);
      const t = (r: number, d: number): P3[] => [soma(q(r, d), [0, 0.0014, 0.0014]), soma(q(r, d), [0, -0.0014, -0.0014])];
      paleta.grade([t(RAIO_ARCO + ANEL_ARCO, 0.0002), t(RAIO_ARCO + 0.002, 0.0116)], { fora: [1, 0, 0] });
    }
  });
  const direita = (l: readonly P2[]) => [...l].reverse().map(([a, v]): P2 => [-a, v]);
  vidroCom(p, parabrisa, [...vaoParabrisa, ...direita(vaoParabrisa)].filter((_, i) => completo || i % 2 === 0), linhas(LADOS, LADOS.map((a) => -a)), faixa(0, 1, 7), { largura: 0.01, prof: 0.004 });
  vidroTraseiro(p);
}

/** Vidro com a borracha em volta: igual ao comum, com a borracha em duas faces. */
function vidroCom(p: Pecas, mapa: Mapa, vao: readonly P2[], us: number[], vs: number[], o: { largura: number; prof: number }) {
  p.paleta.tinta(T.borracha);
  p.paleta.beirada(mapa, vao, [[-0.004, 0.0005], [0, -0.0018], [o.largura, o.prof + 0.002]], { paraDentro: true, escurecer: false });
  p.vidro.painel(mapa, deslocar(vao, -(o.largura - 0.002)), { us, vs, prof: o.prof });
}

/** Para-lama de aba chanfrada: um vinco redondo em volta da roda e dali a chapa entra reta até a beirada. */
function arcoVivo(m: Malha, a: Arco) {
  const fora = a.raio + a.anel;
  const n = m.leve ? 11 : 30;
  const perfil: P2[] = m.leve
    ? [[fora + 0.002, 0.0004], [fora - 0.002, 0], [a.raio, 0.0136]]
    : [[fora + 0.002, 0.0004], [fora - 0.0015, -0.0004], [fora - 0.0045, 0.0004], [a.raio + 0.004, 0.0124], [a.raio, 0.0138]];
  const linha = perfil.map(([r, d]) => linhaArco(a, r, a.de, a.ate, n).map(([s, t]) => fundo(a.mapa, s, t, d)));
  const borda = linha[linha.length - 1]!;
  const vira = (dx: number, dr: number) =>
    borda.map((p): P3 => {
      const d = Math.hypot(p[2] - a.eixo, p[1] - a.y0);
      return [p[0] - dx, p[1] + ((p[1] - a.y0) / d) * dr, p[2] + ((p[2] - a.eixo) / d) * dr];
    });
  const dobra = linha.length;
  linha.push(...(m.leve ? [vira(0.03, 0.002)] : [vira(0.0035, -0.0016), vira(0.028, 0.004)]));
  const inicio = linhaArco(a, fora, a.de, a.ate, n);
  m.grade(linha, {
    fora: [1, 0, 0],
    limiar: 26,
    normal: (i, j) => (i === 0 ? normalDe(a.mapa, ...inicio[j]!) : undefined),
    ao: (i) => (i > dobra ? 0.15 : i === dobra ? 0.6 : 1),
  });
}

// O vão vai de x > 0 para x < 0: a metade começa embaixo no centro e termina em cima no centro.
export const vaoParabrisa: P2[] = macio([...[0, 0.3, 0.5, 0.66, 0.8, 0.9].map((a) => [a, peVidro(a)]), [0.988, peVidro(0.988), 0.02], [0.988, 0.5], [0.988, 0.988, 0.03], [0.5, 0.988], [0, 0.988]], 5).filter(([a]) => a > 1e-6);

// ------------------------------------------------------------ capô

const Z_CAPO = [1.08, 1.15, 1.22, 1.29, 1.36, 1.42, 1.47, 1.51, 1.55, 1.59, 1.63, 1.68, 1.73, 1.77];

function construirCapo(m: Malha) {
  // o vinco anda na diagonal: a coordenada lateral relativa a ele mantém a linha limpa
  const k = 0.5;
  const relativo: Mapa = {
    sinal: -1,
    p(a, z) {
      const x = (a * xVinco(z)) / k;
      return [x, alturaCapo(x, z), z];
    },
  };
  const aDe = (x: number, z: number): P2 => [(x * k) / xVinco(z), z];
  const frente = FRENTE_CAPO.map(([x, y]): P2 => aDe(x, zCapo(x, y)));
  const sobreFarol = [...FAROL.cima].reverse().map(([x, y]) => aDe(x, zCapo(x, y)));
  const beira = faixa(Z_PONTA_FAROL, Z_COLA_BASE, 9).map((z) => aDe(X_CAPO, z));
  const tras = faixa(X_CAPO, 0, 9).map((x) => aDe(x, zFundoCapo.em(x)));
  const { c, fixo } = contornar([...frente, ...sobreFarol, ...beira, ...tras], { fixo: [tras[tras.length - 1]!, frente[0]!] });
  chapaDe(m, relativo, { c, fixo }, [0, 0.12, 0.24, 0.35, 0.44, k - 0.011, k, k + 0.011, 0.56, 0.63, 0.7, 0.78, 0.86], Z_CAPO);
}

/** Plástico preto entre o capô e o para-brisa. */
function churrasqueira(m: Malha, completo: boolean) {
  m.tinta(T.plastico, 0.7);
  const X = X_CAPO - 0.006;
  const xs = faixa(0, X, completo ? 12 : 5);
  m.grade(
    xs.map((x): P3[] => {
      const a = x / X;
      const w = parabrisa.p(a, peVidro(a) + 0.002);
      const w0 = parabrisa.p(a, peVidro(a) - 0.012);
      const zc = zFundoCapo.em(x);
      const yc = alturaCapo(x, zc);
      return [[x, yc - 0.03, zc + 0.012], [x, yc - 0.009, zc + 0.002], [x, yc - 0.007, zc - 0.01], [x, misturar(yc, w0[1], 0.6) - 0.008, misturar(zc, w0[2], 0.6)], [Math.min(x, w[0]), w[1] + 0.001, w[2] + 0.001]];
    }),
    { fora: [0, 1, 0.3], limiar: 40 },
  );
}

// ------------------------------------------------------------ teto e aerofólio

function construirTeto(m: Malha) {
  const ws = m.leve ? [0, 0.05, 0.25, 0.5, 0.75, 0.93, 1] : [0, 0.02, 0.05, 0.09, ...faixa(0.16, 0.93, 9), 1];
  const as = m.leve ? [0, 0.36, 0.7, 0.93, 1] : LADOS;
  m.grade(ws.map((w) => as.map((a) => teto.p(a, w))), { fora: [0, 1, 0], limiar: 180, normal: (i, j) => normalDe(teto, as[j]!, Math.min(0.999, ws[i]!)) });
  const frente = as.map((a) => teto.p(a, 0));
  m.grade([frente, frente.map((q) => soma(q, [0, -0.004, 0.003])), frente.map((q) => soma(q, [0, -0.014, 0.001]))], { fora: [0, 0.2, 1], limiar: 60 });
  const tras = as.map((a) => teto.p(a, 1));
  m.grade([tras, tras.map((q) => soma(q, [0, -0.003, -0.002])), tras.map((q) => soma(q, [0, -0.014, -0.002]))], { fora: [0, 0.2, -1], limiar: 60, ao: (i) => [1, 0.7, 0.05][i]! });
}

/** Ponta do aerofólio, da ponta do centro (0) à lateral (1). */
export const pontaAerofolio = (a: number): P3 => [a * 0.54, 1.3835 - 0.016 * a * a, -1.499 + 0.058 * a ** 2.4];
/** Aerofólio na largura toda: prateleira lisa que dobra para baixo dos lados, abraçando o vidro. */
function construirAerofolio(m: Malha) {
  const as = m.leve ? [0, 0.4, 0.76, 0.94] : [0, 0.2, 0.4, 0.6, 0.76, 0.87, 0.94, 0.98];
  /** Pontos do perfil que ficam na versão leve. */
  const poucos = (l: P3[]) => (m.leve ? l.filter((_, i) => [1, 3, 6, 8, 10].includes(i)) : l);
  const desce = (a: number) => 0.018 + 0.016 * a * a + 0.054 * a ** 8;
  const secao = (a: number): P3[] => {
    const r = soma(teto.p(a, 1), [0, -0.0008, -0.0062]);
    const q = pontaAerofolio(a);
    const meio = (k: number, sobe: number): P3 => [misturar(r[0], q[0], k), misturar(r[1], q[1], k) + sobe, misturar(r[2], q[2], k)];
    const h = desce(a);
    // a face de trás acompanha a inclinação do vidro
    const baixo: P3 = [q[0] + 0.004 * a, q[1] - h, q[2] - 0.35 * (h - 0.016) + 0.004];
    return [soma(r, [0, -0.014, 0.001]), soma(r, [0, -0.003, 0]), soma(r, [0, 0, -0.003]), meio(0.35, 0.004), meio(0.72, 0.005), soma(q, [0, 0.0012, 0.009]), q, soma(q, [0, -0.0055, 0.0005]), baixo, soma(baixo, [-0.002, 0.0005, 0.018]), [q[0] * 0.985, Math.min(1.352, baixo[1] + 0.03), q[2] + 0.055]];
  };
  // a ponta de fora encosta na coluna
  const col = (z: number, y: number, d: number) => fundo(corpo, ...lado(z, y), d);
  const b = secao(1);
  const fim: P3[] = [
    [b[0]![0] + 0.006, b[0]![1] - 0.01, b[0]![2]], [b[1]![0] + 0.007, b[1]![1] - 0.004, b[1]![2]], [b[2]![0] + 0.009, b[2]![1] - 0.004, b[2]![2]],
    ...[3, 4].map((i): P3 => [b[i]![0] + 0.012, b[i]![1] - 0.01, b[i]![2]]), soma(b[5]!, [0.012, -0.013, 0.004]), soma(b[6]!, [0.011, -0.014, 0.004]), soma(b[7]!, [0.012, -0.014, 0.004]), soma(b[8]!, [0.006, 0.001, 0.006]), soma(b[9]!, [0.004, 0, 0.004]), soma(b[10]!, [0.002, 0, 0]),
  ];
  m.grade([...as.map(secao), fim].map(poucos), { fora: [0, 0.4, -1], limiar: 45, ao: (_i, j) => (m.leve ? [0.7, 1, 1, 0.75, 0.2] : [0.05, 0.7, 1, 1, 1, 1, 1, 0.95, 0.75, 0.4, 0.2])[j]! });
  // lateral: fecha entre a prateleira e a coluna
  const pes: P3[] = [col(-1.27, 1.375, 0.002), col(-1.27, 1.37, 0.002), col(-1.275, 1.365, 0.001), col(-1.32, 1.345, 0.001), col(-1.37, 1.325, 0.001), col(-1.41, 1.305, 0.001), col(-1.42, 1.3, 0.001), col(-1.425, 1.297, 0.001), soma(fim[8]!, [0.001, -0.001, 0.02])];
  m.grade([fim.slice(0, 9), pes].map(poucos), { fora: [1, 0.1, 0], limiar: 60, ao: (i) => (i ? 0.8 : 1) });
}

/** Borracha que corre do pé do para-brisa até o aerofólio, entre a lateral e o vidro ou o teto. */
function canaleta(m: Malha) {
  const zs = [...faixa(Z_COLA_BASE + 0.004, Z_COLA_TOPO, m.leve ? 4 : 7), ...faixa(Z_COLA_TOPO - 0.05, Z_FIM_CALHA, m.leve ? 5 : 9)];
  m.tinta(T.borracha);
  m.grade(
    zs.map((z): P3[] => {
      const a = noLado(z, calha.em(z));
      const n = normalDe(corpo, ...lado(z, calha.em(z)));
      const b = z > Z_COLA_TOPO + 1e-6 ? beiraParabrisa(raiz((v) => z - beiraParabrisa(v)[2], -0.05, 1)) : beiraTeto(z);
      const fim = z > Z_COLA_TOPO + 1e-6 ? 1.5 : 1.1;
      const d = (k: number, h: number): P3 => soma([misturar(a[0], b[0], k), misturar(a[1], b[1], k), misturar(a[2], b[2], k)], n, h);
      if (m.leve) return [d(-0.05, -0.002), d(0.2, 0.002), d(0.85, 0.002), d(fim + 0.08, -0.004)];
      return [d(-0.05, -0.006), d(-0.05, 0.001), d(0.15, 0.002), d(0.5, 0.0004), d(0.85, 0.002), d(fim, 0.0014), d(fim + 0.08, -0.006)];
    }),
    { fora: [1, 1, 0], limiar: 50, ao: (_i, j) => (m.leve ? [0.5, 0.9, 0.9, 0.5] : [0.2, 0.9, 1, 0.45, 1, 0.9, 0.2])[j]! },
  );
}

// ------------------------------------------------------------ vidros laterais

/** Preto dos vidros: vai do pé do retrovisor até a tampa de trás, passando pela coluna. */
function molduraLateral(p: Pecas) {
  const m = p.paleta;
  const v = contorno(m.leve).vidrosLaterais;
  const zs = (de: number, ate: number, n: number, y: (z: number) => number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  const fora = [lado(Z_BICO, 0.9855), lado(0.72, arcoVidro.em(0.72)), ...zs(0.66, -1.6, 34, (z) => arcoVidro.em(z)), [S_TAMPA, tt(1.098)] as P2, [S_TAMPA, tt(1.061)] as P2, ...zs(-1.6, 0.68, 14, (z) => baseVidro.em(z))];
  const c = deslocar(enxugar({ c: fora, fixo: () => false }, corpo, m.leve ? 0.003 : 0.0005).c, -0.0012);
  m.tinta(T.pretoBrilho);
  const US = m.leve ? S_LEVE : S_LINHAS.filter((_, i) => i % 2 === 0);
  const VS = m.leve ? [1.18] : faixa(1.04, 1.34, 2);
  m.painel(corpo, c, { us: US, vs: VS, prof: 0.0012, furos: [v.frente, v.tras, v.vigia], borda: m.leve ? null : [[0, 0], [0.001, 0.001], [0.0012, 0.008]] });
  for (const vao of [v.frente, v.tras, v.vigia]) vidroCom(p, corpo, vao, US, VS, { largura: 0.007, prof: 0.0055 });
  // pestana, emendas das portas no preto e a barra do vidro fixo
  m.tinta(T.borracha);
  risco(m, corpo, faixa(0.7, -1.17, m.leve ? 5 : 14).map((z) => lado(z, baseVidro.em(z) + 0.005)), 0.01, 0.0012);
  m.tinta(T.vazio, 0.05);
  const linha = (pts: P2[]) => pts.map(([z, y]) => lado(z, y));
  risco(m, corpo, linha([[-0.193, 1.013], [-0.215, 1.13], [-0.235, 1.28], [-0.243, 1.376]]), 0.0045, -0.0002);
  risco(m, corpo, linha([[-1.184, 1.06], [-1.172, 1.1], [-1.145, 1.155], [-1.11, 1.212], [-1.088, 1.241]]), 0.0045, -0.0002);
}

const espelhar = (l: P2[]) => [...l, ...[...l].reverse().map(([s, t]): P2 => [2 * S_FIM - s, t])];
/** Parte transparente do vidro de trás; em volta dela o vidro é pintado de preto. */
export const vaoTras = () => {
  const R = (x: number, y: number, r?: number) => [...deTras(x, y), r];
  return espelhar(macio([R(0.0004, 1.1), R(0.25, 1.105), R(0.45, 1.115, 0.06), R(0.42, 1.24), R(0.4, 1.315, 0.05), R(0.2, 1.322), R(0.0004, 1.322)]));
};
function vidroTraseiro(p: Pecas) {
  const { vidro } = contorno(p.paleta.leve);
  const topo = (y: number): P2 => [S_TAMPA, tt(y)];
  const fora = espelhar([...[...vidro].reverse().map(([s, t], i): P2 => [i === 0 ? S_FIM - 1e-4 : s, t]), topo(1.15), topo(1.25), topo(1.345), [S_FIM - 1e-4, tt(1.352)]]);
  const leve = p.paleta.leve;
  const vao = enxuto(p.paleta, vaoTras());
  const us = faixa(S_TAMPA, 2 * S_FIM - S_TAMPA, leve ? 8 : 10);
  const vs = leve ? [tt(1.2)] : [1.075, 1.12, 1.17, 1.22, 1.27, 1.32].map(tt);
  p.paleta.tinta(T.pretoBrilho);
  p.paleta.painel(corpo, deslocar(enxuto(p.paleta, fora), -0.0025), { us, vs, furos: [vao], borda: leve ? null : [[0, 0], [0.0014, 0.0006], [0.002, 0.008]] });
  p.vidro.painel(corpo, vao, { us, vs, prof: 0.0008 });
}

// ------------------------------------------------------------ nichos da traseira, na cor do carro

function nichos(m: Malha) {
  const centro = (a: P2, b: P2) => a[0] > S_FIM - 1e-6 && b[0] > S_FIM - 1e-6;
  // cavado da placa
  m.tinta(0, 0.92);
  const placa = enxuto(m, PLACA_TRAS());
  m.beirada(choqueT, placa, [[-0.0022, 0.0015], [0.003, 0.006], [0.012, 0.02], [0.018, 0.0225]], { paraDentro: true, parado: centro, escurecer: false });
  m.tinta(0, 0.8);
  m.painel(corpo, deslocar(placa, -0.016, centro), { us: linhasS(m), vs: [0.46, 0.51, 0.56].map(tt), prof: 0.0225 });
  // concha do puxador
  m.tinta(0, 0.8);
  const pux = enxuto(m, PUXADOR());
  m.beirada(corpo, pux, [[-0.0022, 0.0015], [0.002, 0.004], [0.004, 0.011]], { paraDentro: true, parado: centro, escurecer: false });
  m.painel(corpo, deslocar(pux, -0.003, centro), { us: [], vs: [], prof: 0.011 });
}

// ------------------------------------------------------------ o que aparece no fundo das frestas

function fundoDasFrestas(m: Malha) {
  m.tinta(T.vazio, 0.02);
  const c = contorno(m.leve);
  const us = m.leve ? S_LEVE : S_LINHAS.filter((_, i) => i % 3 === 0);
  const vs = m.leve ? [0.55, 0.6, 0.85] : [0.303, 0.33, 0.5, 0.7, 0.8, 0.9];
  const zs = (de: number, ate: number, y: (z: number) => number, n: number) => faixa(de, ate, n).map((z) => lado(z, y(z)));
  const P = (d: number, mapa: Mapa, l: P2[], u = us, v = vs) => m.painel(mapa, enxugar({ c: l, fixo: () => false }, mapa, m.leve ? 0.006 : 0.0015).c, { us: u, vs: v, prof: d });
  P(0.021, corpo, [
    lado(1.66, 0.69), lado(1.55, 0.78), ...zs(1.4, 1.02, (z) => yEmendaCapo.em(z) - 0.02, 8), ...zs(0.86, -1.38, (z) => baseVidro.em(Math.min(z, 0.76)) - 0.004, 13), lado(-1.42, 0.84),
    ...arco({ ...ARCO_T, anel: ARCO_T.anel + 0.012 }, 108, -3, 13), ...arco({ ...ARCO_D, anel: ARCO_D.anel + 0.012 }, 183, 45, 13),
  ]);
  // moldura de cima das portas e pé da coluna
  P(0.01, corpo, [...zs(0.86, 0.7, (z) => Math.min(calha.em(z) - 0.004, topo(Math.min(z, 0.755)) + 0.016), 4), ...zs(0.6, -1.05, (z) => topo(z) + 0.012, 16), ...zs(-1.09, 0.6, (z) => arcoVidro.em(z) + 0.004, 16), lado(0.7, 1.04), lado(0.8, 0.96), lado(0.87, 0.96)], us, [1.05, 1.15, 1.25, 1.35]);
  const yb = (z: number) => baseVidro.em(z);
  P(0.0085, corpo, [...zs(0.75, -1.62, (z) => yb(z) - 0.012, 10), ...zs(-1.62, 0.75, (z) => yb(z) + 0.009, 10)], us, []);
  // sob o capô
  P(0.018, capo, [[0, 1.22], ...faixa(0.1, 0.68, 5).map((x): P2 => [x, zFundoCapo.em(x) + 0.03]), [0.705, 1.03], [0.705, 1.4], [0.68, 1.43], [0.62, 1.54], [0.54, 1.64], [0.47, 1.72], [0.42, 1.8], [0.3, 1.84], [0, 1.86]], faixa(0, 0.7, 5), faixa(1.2, 1.8, 7));
  // em volta da tampa, da lanterna e da cunha
  P(0.013, corpo, [[S_TAMPA - 0.05, tt(0.7)], [S_TAMPA + 0.04, tt(0.7)], [S_TAMPA + 0.04, tt(1.34)], [S_TAMPA - 0.05, tt(1.34)]], linhasS(m), [0.8, 0.9, 1.0, 1.1, 1.2]);
  P(0.012, corpo, [...c.cumeChoque.map(([s, t]): P2 => [s, t - 0.012]), ...[...c.cumeChoque].reverse().map(([s, t]): P2 => [s, t + 0.012])], linhasS(m), []);
  // prateleira entre a tampa e o para-choque
  m.grade(
    faixa(S_TAMPA - 0.03, S_FIM, m.leve ? 3 : 6).map((s): P3[] => {
      const q = corpo.p(s, tt(0.72));
      const n = normalDe(corpo, s, tt(0.72));
      return [[0.715, 0.012], [0.69, 0.012], [0.665, 0.02]].map(([y, d]): P3 => [q[0] - n[0] * d!, y!, q[2] - n[2] * d!]);
    }),
    { fora: [0, 0, -1], limiar: 60 },
  );
}


