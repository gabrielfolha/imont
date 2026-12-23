import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { tecerCapuz } from './capuz';
import { type Casca, amassar, arredondar, assentar, ehBraco, ehPerna, pender, refazerNormais, segurar } from './casca';
import { curva, degrau, mistura } from './contas';
import { P, cava, naManga } from './molde';
import { type Obra, type Pano, type Receita, cortar, costurar, virarBarra } from './obra';
import type { Linha, PontoDoMapa } from './recorte';

const VOLTA = Math.PI * 2;
export const noTronco = ([x, y, z]: V3): readonly [number, number] => [Math.atan2(x, z - 0.012) / VOLTA, (0.65 - y) / 0.55];
const ehMao = (parte: number) => parte === P.maoE || parte === P.maoD;
const doTronco = (parte: number) => parte === P.tronco || ehBraco(parte) || ehMao(parte);
export const curta = (a: Aparencia): boolean => a.cima === 'camiseta' || a.cima === 'polo';
/** Camisa para dentro da calça: aí o cinto aparece. */
export const porDentro = (a: Aparencia): boolean => a.cima === 'social' || a.baixo === 'saia' || a.baixo === 'vestido';

/** Altura do cós da calça que aparece: um pouco mais alto nas mulheres. */
export const alturaDoCos = (a: Aparencia): number => (a.silhueta === 'f' ? 0.235 : 0.212);

export const temGola = (a: Aparencia): boolean => a.cima === 'social' || a.cima === 'polo';

/** Até onde vai a manga, em `s`. */
export const fimDaManga = (a: Aparencia): number => (a.cima === 'regata' ? 0 : curta(a) ? (a.silhueta === 'm' ? 0.64 : 0.48) : 1.94);
const metrosDaManga = (s: number) => (s < 1 ? s * 0.255 : 0.255 + (s - 1) * 0.268);

/** Linhas da peça de cima, positivas onde há pano. */
export const LINHAS = {
  colarinho: ({ p }: PontoDoMapa) => 0.652 - 0.51 * p[2] - p[1],
  cavada: (alca: number): Linha => ({ p }) => Math.min(mistura(0.3, alca, degrau(0.43, 0.53, p[1])) - Math.abs(p[0]), 0.006 - cava(p)),
  barra: (y: number): Linha => ({ p, parte }) => (ehBraco(parte) || ehMao(parte) ? 0.3 : p[1] - y),
  punho: (s: number): Linha => (q) => (ehBraco(q.parte) || ehMao(q.parte) ? metrosDaManga(s) - metrosDaManga(q.s) : 0.3),
} as const;

/** Alça da regata, do lado de dentro e de fora. */
const alcas = (a: Aparencia) => (a.silhueta === 'm' ? { largo: 0.088, frente: 0.13, atras: 0.085, alca: 0.146 } : { largo: 0.095, frente: 0.135, atras: 0.1, alca: 0.13 });

/** As linhas que tiram pano da peça de cima desta pessoa: gola, barra e mangas. */
export function linhasDeCima(a: Aparencia, nivel = 0): Linha[] {
  // de longe a saia tem poucos lados e a camisa por baixo dela escaparia
  const saia = a.baixo === 'saia' || a.baixo === 'vestido';
  const barra = LINHAS.barra(saia ? (nivel > 0 ? 0.234 : 0.19) : a.cima === 'social' ? alturaDoCos(a) - 0.005 : 0.068);
  if (a.cima === 'regata') {
    const q = alcas(a);
    return [decote(q), barra, LINHAS.cavada(q.alca)];
  }
  return [temGola(a) ? LINHAS.colarinho : decote(a.silhueta === 'm' ? { largo: 0.074, frente: 0.06, atras: 0.022 } : { largo: 0.083, frente: 0.075, atras: 0.024 }), barra, LINHAS.punho(fimDaManga(a))];
}

/** Decote em elipse: funda na frente, rasa atrás. */
const decote = (o: { largo: number; frente: number; atras: number }): Linha => ({ p }) => {
  const fundo = mistura(o.atras, o.frente, degrau(-0.02, 0.05, p[2]));
  // daí para cima já é pescoço
  return Math.min((Math.hypot(p[0] / o.largo, (p[1] - 0.665) / fundo) - 1) * Math.min(o.largo, fundo), 0.675 - p[1]);
};

const TRONCO_DE = { social: 'camisa', polo: 'camiseta', camiseta: 'camiseta', regata: 'camiseta', 'manga-longa': 'camiseta', moletom: 'moletom' } as const;

/** `longa` leva a prega até o punho; `botao` é o punho da camisa social. */
const panoDeCima = (tronco: 'camisa' | 'camiseta' | 'moletom', longa: boolean, botao: boolean): Pano => (q, lado) => {
  if (lado & 1) {
    const { s, volta } = naManga(q.p);
    // a manga curta usa a parte de cima da manga, com menos prega
    return ['manga', volta / VOLTA, Math.min(botao ? 1 : 0.86, s / 2), longa ? degrau(0, 0.16, s) : 0.7 * degrau(0, 0.2, s)];
  }
  const [u, v] = noTronco(q.p);
  return [tronco, u, v, 1];
};

/** A casca da peça de cima: folga de cada tipo, mangas redondas e pregas. */
export function cascaDeCima(o: Obra, embaixo: Casca | null): Casca {
  const { a, e, m } = o;
  const { mapa } = m;
  const dentro = porDentro(a);
  const justa = a.silhueta === 'f' ? 0.72 : 1;
  const tronco = a.baixo === 'vestido'
    ? curva([[0.2, 0.004], [0.32, 0.005], [0.5, 0.006], [0.62, 0.004]])
    : a.baixo === 'saia'
      ? curva([[0.19, 0.003], [0.228, 0.003], [0.258, 0.02], [0.32, 0.016], [0.42, 0.013], [0.55, 0.01], [0.66, 0.006]])
      : dentro
      ? curva([[0.19, 0.0145], [0.217, 0.015], [0.25, 0.024], [0.3, 0.019], [0.42, 0.014], [0.55, 0.011], [0.66, 0.006]])
      : a.cima === 'moletom'
        // pano grosso, que junta na barra canelada
        ? curva([[0.05, 0.018], [0.09, 0.02], [0.13, 0.031], [0.3, 0.028], [0.45, 0.021], [0.6, 0.014], [0.66, 0.009]])
        : curva([[0.05, 0.02], [0.2, 0.021], [0.3, 0.02], [0.45, 0.014], [0.6, 0.009], [0.66, 0.005]]);
  const fim = fimDaManga(a);
  const c = assentar(m, e, {
    folga(i) {
      const parte = mapa.parte[i]!;
      const y = mapa.p[i * 3 + 1]!;
      // a barra passa do quadril e pega o alto da coxa
      if (parte === P.tronco || ehPerna(parte)) return y < 0.015 ? null : tronco(y) * justa + (embaixo ? 0.004 * degrau(0.25, 0.2, y) : 0);
      if (parte === P.cabeca) return y < 0.7 ? 0.003 : null;
      // a mão entra só para o punho ter com quem se alinhar
      if (!ehBraco(parte) && !(ehMao(parte) && mapa.s[i]! < 2.2)) return null;
      const s = mapa.s[i]!;
      return s > fim + 0.25 ? null : (0.011 + 0.003 * degrau(0.2, 0.8, s) + (a.cima === 'moletom' ? 0.004 : 0)) * justa;
    },
    min: 0.0035, estica: dentro ? 1.5 : 2.5,
    ...(embaixo && !dentro ? { sobre: embaixo } : {}),
  });
  if (!dentro) pender(m, c, a.silhueta === 'f' ? 0.38 : 0.9);
  if (a.cima !== 'regata') {
    const { braco, antebraco, mao } = e.juntas;
    const k = e.escala * (a.silhueta === 'f' ? 0.86 : 1);
    const larga = curva([[0, 0.012], [0.5, 0.013], [1, 0.011], [1.6, 0.0125], [1.82, 0.0135], [1.87, 0.006], [2, 0.005]]);
    const solta = curva([[0, 0.012], [0.35, 0.014], [0.7, 0.019]]);
    arredondar(m, c, {
      a: braco, b: antebraco, c: mao, partes: [P.bracoE, P.bracoD, P.maoE, P.maoD], min: 0.0035 * k,
      raio: (s, medio) => medio + (curta(a) ? solta(s) : larga(s) * (a.cima === 'moletom' ? 1.35 : 1)) * k,
      quanto: (s) => 0.75 * degrau(0.15, 0.45, s) * degrau(2.2, 2.1, s),
    });
  }
  refazerNormais(m, c);
  const pecaDoTronco = TRONCO_DE[a.cima];
  amassar(m, c, (i) => {
    const parte = mapa.parte[i]!;
    if (parte === P.tronco) {
      const [u, v] = noTronco([mapa.p[i * 3]!, mapa.p[i * 3 + 1]!, mapa.p[i * 3 + 2]!]);
      return [pecaDoTronco, u, v, (a.baixo === 'vestido' ? 0.25 : a.colete ? 0.5 : 0.9) * (dentro ? degrau(0.215, 0.25, mapa.p[i * 3 + 1]!) : 1)];
    }
    if (!ehBraco(parte) || a.cima === 'regata') return null;
    const s = mapa.s[i]!;
    return ['manga', mapa.volta[i]! / VOLTA, s / 2, (curta(a) ? 0.5 : 0.95) * degrau(0, 0.2, s)];
  });
  const noTorso = (i: number) => (mapa.parte[i] === P.tronco || ehPerna(mapa.parte[i]!)) && mapa.p[i * 3 + 1]! > 0.015;
  segurar(m, c, noTorso, m.pos, 0.003 * e.escala);
  if (embaixo && !dentro) segurar(m, c, (i) => noTorso(i) && mapa.p[i * 3 + 1]! < 0.29, embaixo.pos, 0.005 * e.escala);
  refazerNormais(m, c);
  return c;
}

/** Tece a camisa. Debaixo do colete só fica o que aparece. */
export function tecerCamisa(o: Obra, c: Casca): void {
  const { t, a } = o;
  const linhas = linhasDeCima(a, o.nivel);
  const nome = `cima-${a.cima}-${a.silhueta}-${porDentro(a)}-${a.baixo === 'vestido'}-${Boolean(a.colete)}`;
  const longa = !curta(a);
  const receita = (): Receita => ({
    // a nuca já é da cabeça: quem corta ali é a linha da gola
    cabe: (p) => p === P.cabeca || doTronco(p) || ehPerna(p),
    cortes: a.colete ? [...linhas, foraDoColete] : linhas,
    // na regata a malha é larga demais para o pesponto da cava e do decote
    barras: a.cima === 'social' || a.cima === 'regata' ? [1] : a.cima === 'polo' ? [1, 2] : longa ? [0, 1] : [0, 1, 2],
    partir: [({ p }) => cava(p)], solto: true,
    pano: panoDeCima(TRONCO_DE[a.cima], longa && a.cima !== 'regata', a.cima === 'social'),
  });
  const corte = cortar(o, nome, receita);
  t.vestir({ cor: a.corCima, cor2: a.corDetalhe, estampa: a.estampa, desenho: a.desenho }).medir('camisa');
  const g = costurar(o, corte, c, {
    forca: a.baixo === 'vestido' ? 0.35 : 1, alisar: 3,
    // a gola faz sombra em volta dela
    luz: (i, luz) => (0.5 + 0.5 * luz) * (temGola(a) ? mistura(0.6, 1, degrau(0.004, 0.05, corte.r.ate[0]![i]!)) : 1),
  });
  const cima = (): V3 => [0, 1, 0];
  if (!porDentro(a) || a.cima === 'social') virarBarra(o, corte, g, 1, 0.005, 0.012, cima);
  if (a.cima === 'regata') {
    virarBarra(o, corte, g, 0, 0.004, -0.006, cima);
    virarBarra(o, corte, g, 2, 0.004, 0, cima);
    return;
  }
  if (a.cima === 'moletom') tecerCapuz(o, corte, g, c);
  else if (!temGola(a)) virarBarra(o, corte, g, 0, 0.004, -0.006, cima);
  virarBarra(o, corte, g, 2, longa ? 0.004 : 0.007, 0.012, paraOOmbro(o));
}

/** Para cima ao longo do braço, na pele aberta. */
const paraOOmbro = (o: Obra) => ([x]: V3): V3 => {
  const { mao, antebraco, braco } = o.e.juntas;
  const [p, q] = fimDaManga(o.a) > 1 ? [mao, antebraco] : [antebraco, braco];
  const l = Math.hypot(q[0] - p[0], q[1] - p[1], q[2] - p[2]);
  return [(Math.sign(x) * (q[0] - p[0])) / l, (q[1] - p[1]) / l, (q[2] - p[2]) / l];
};

/** Bordas do colete: V na frente, gola atrás, cava e barra com duas pontas. Positivas onde há colete. */
export const COLETE: readonly Linha[] = [
  ({ p: [x, y, z] }) => Math.min((Math.abs(x) - (y - 0.392) * 0.315) * 0.95 + Math.max(0, 0.03 - z) * 3, 0.634 - 0.42 * z - y + Math.max(0, z - 0.03) * 3),
  ({ p }) => Math.min(-cava(p) - 0.012, mistura(0.3, 0.14, degrau(0.47, 0.54, p[1])) - Math.abs(p[0])),
  ({ p: [x, y, z] }) => {
    const g = Math.abs(x);
    const frente = degrau(0, 0.06, z);
    return y - 0.148 + frente * (0.034 * Math.exp(-(((g - 0.052) / 0.032) ** 2)) - 0.03 * Math.exp(-((g / 0.014) ** 2)));
  },
];
/** A camisa some a dois dedos da borda do colete. */
const foraDoColete: Linha = (q) => 0.022 - Math.min(...COLETE.map((f) => f(q)));

export function tecerColete(o: Obra, camisa: Casca, calca: Casca | null): Casca {
  const { t, a, m, e } = o;
  // o colete segura o bufante da camisa e desce reto por cima do cinto
  const embaixo: Casca = { pos: camisa.pos.slice(), nor: camisa.nor };
  if (calca) for (let i = 0; i < m.d.pontos; i++) if (m.mapa.p[i * 3 + 1]! < 0.235) embaixo.pos.set(calca.pos.subarray(i * 3, i * 3 + 3), i * 3);
  const folga = curva([[0.03, 0.024], [0.13, 0.024], [0.22, 0.022], [0.32, 0.018], [0.45, 0.016], [0.6, 0.014], [0.66, 0.01]]);
  const c = assentar(m, e, {
    folga(i) {
      const [parte, y] = [m.mapa.parte[i]!, m.mapa.p[i * 3 + 1]!];
      return (parte === P.tronco && y > 0.05) || (parte === P.cabeca && y < 0.7) ? folga(y) : null;
    },
    min: 0.0055, sobre: embaixo,
  });
  amassar(m, c, (i) => (m.mapa.parte[i] === P.tronco ? ['colete', ...noTronco([m.mapa.p[i * 3]!, m.mapa.p[i * 3 + 1]!, m.mapa.p[i * 3 + 2]!]), 0.8] : null));
  segurar(m, c, (i) => m.mapa.parte[i] === P.tronco && m.mapa.p[i * 3 + 1]! > 0.05, embaixo.pos, 0.0045 * e.escala);
  refazerNormais(m, c);
  const corte = cortar(o, 'colete', () => ({ cabe: (p) => p === P.tronco || p === P.cabeca, cortes: COLETE, solto: true, pano: (q) => ['colete', ...noTronco(q.p), 1] }));
  t.vestir({ cor: a.colete!, cor2: a.corDetalhe, aspereza: 0.86 }).medir('colete');
  const g = costurar(o, corte, c, { alisar: 8 });
  virarBarra(o, corte, g, 0, 0.006, 0, () => [0, 1, 0]);
  virarBarra(o, corte, g, 1, 0.006, 0, () => [0, 1, 0]);
  virarBarra(o, corte, g, 2, 0.006, 0.01, () => [0, 1, 0]);
  return c;
}
