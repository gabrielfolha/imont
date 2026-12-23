import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { altura } from './achar';
import { type Casca, amassar, arredondar, assentar, ehPerna, refazerNormais } from './casca';
import { alturaDoCos, porDentro } from './camisa';
import { curva, degrau, mistura, norma } from './contas';
import { P, cruzar, naPerna, sub } from './molde';
import { type Corte, type Obra, assentado, cortar, costurar, virarBarra } from './obra';
import { type Peca, naFaixa } from './pregas';
import type { Linha } from './recorte';
import { O } from '../esqueleto';

const VOLTA = Math.PI * 2;
/** Comprimento da perna no molde: 0 no cinto, 1 na barra da calça. */
const naPeca = (s: number) => (s + 0.26) / 2.34;
const FIM = { calca: 1.86, bermuda: 0.94, short: 0.4, saia: 0, vestido: 0 } as const;
export const fimDaCalca = (a: Aparencia): number => FIM[a.baixo];
export const temSaia = (a: Aparencia): boolean => a.baixo === 'saia' || a.baixo === 'vestido';
/** Onde acaba o cós. Debaixo do colete ou da camisa solta ele não aparece, e o pano para antes. */
const cos = (a: Aparencia) => (a.colete ? 0.185 : !porDentro(a) ? 0.11 : alturaDoCos(a));
const ehPe = (parte: number) => parte === P.peE || parte === P.peD;
const daPerna = (parte: number) => parte === P.tronco || ehPerna(parte) || ehPe(parte);
const metros = (s: number) => (s < 1 ? s * 0.418 : 0.418 + (s - 1) * 0.436);

export const linhasDeBaixo = (a: Aparencia): Linha[] => [
  ({ p }) => cos(a) - p[1],
  (q) => (ehPerna(q.parte) || ehPe(q.parte) ? metros(fimDaCalca(a)) - metros(q.s) : q.parte === P.tronco ? 0.4 : -0.2),
];

const tecido = (a: Aparencia): Peca => (a.estampaBaixo === 'jeans' ? 'jeans' : 'calca');

export function cascaDeBaixo(o: Obra): Casca {
  const { a, e, m } = o;
  const { mapa } = m;
  const f = a.silhueta === 'f';
  const jeans = tecido(a) === 'jeans';
  const comprida = a.baixo === 'calca';
  const cintura = curva([[0.02, 0.012], [0.1, 0.009], [0.2, 0.0085], [0.25, 0.009]]);
  const c = assentar(m, e, {
    folga(i) {
      const parte = mapa.parte[i]!;
      const y = mapa.p[i * 3 + 1]!;
      if (parte === P.tronco) return y > 0.29 ? null : cintura(y) * (f ? 0.7 : 1);
      // o tornozelo entra só para a canela ter com quem se alinhar
      return ehPerna(parte) || (ehPe(parte) && y > -0.77) ? 0.012 * (f ? 0.7 : 1) : null;
    },
    min: 0.0055,
  });
  const { coxa, canela, pe } = e.juntas;
  const k = e.escala;
  const magra = (f ? 0.86 : 1) * (jeans ? 0.93 : 1);
  const cai = curva([[0.6, 0.082], [1, 0.076], [1.5, 0.071], [2, 0.067]]);
  arredondar(m, c, {
    a: coxa, b: canela, c: pe, partes: [P.pernaE, P.pernaD, P.peE, P.peD], min: 0.006 * k,
    raio: (s, medio) => (comprida ? Math.max(medio + 0.01 * k, cai(s) * magra * k) : medio + (0.012 + 0.012 * degrau(0.2, 0.9, s)) * k),
    quanto: (s) => 0.85 * degrau(0.3, 0.75, s) * degrau(2.15, 2.05, s),
  });
  refazerNormais(m, c);
  const peca = tecido(a);
  amassar(m, c, (i) => {
    const parte = mapa.parte[i]!;
    if (parte !== P.tronco && !ehPerna(parte) && !(ehPe(parte) && mapa.s[i]! < 2.1)) return null;
    if (mapa.p[i * 3 + 1]! > 0.2) return null;
    return [peca, (mapa.perna[i * 2 + 1]! * m.d.lado[i]!) / VOLTA, naPeca(mapa.perna[i * 2]!), peca === 'jeans' ? 0.4 : 0.6];
  });
  refazerNormais(m, c);
  return c;
}

/** Tece calça, bermuda ou short, com barra, cós e cinto. */
export function tecerCalca(o: Obra, c: Casca, cinto: boolean): void {
  const { t, a, e } = o;
  const peca = tecido(a);
  const corte = cortar(o, `baixo-${a.baixo}-${cos(a)}-${peca}`, () => ({
    cabe: daPerna, cortes: linhasDeBaixo(a), barras: a.baixo === 'calca' ? [] : [1], partir: [({ p }) => p[0]],
    // a perna direita não é espelho da esquerda: as pregas caem em lugares diferentes
    pano: (q, lado) => {
      const { s, volta } = naPerna(q.p);
      return [peca, ((lado & 1 ? 1 : -1) * volta) / VOLTA, naPeca(s), peca === 'jeans' ? 0.6 : a.baixo === 'calca' ? 1 : 0.75];
    },
  }));
  const linhaDoJeans = peca === 'jeans' ? '#b98d55' : a.corBaixo;
  t.vestir({ cor: a.corBaixo, estampa: a.estampaBaixo, cor2: a.estampaBaixo === 'refletiva' ? a.corDetalhe : linhaDoJeans }).medir(peca);
  const g = costurar(o, corte, c);
  if (a.baixo === 'calca') barra(o, corte, g, peca);
  else {
    const { coxa, canela } = e.juntas;
    const sobe = norma([coxa[0] - canela[0], coxa[1] - canela[1], coxa[2] - canela[2]]);
    virarBarra(o, corte, g, 1, 0.008, 0.02, ([x]) => [Math.sign(x) * sobe[0], sobe[1], sobe[2]]);
  }
  if (cinto) tecerCinto(o, c);
}

/** Da canela até a barra: o pano desce reto, encosta no peito do sapato na frente e cobre o calcanhar atrás. */
function barra(o: Obra, corte: Corte, g: { pos: V3[]; nor: V3[] }, peca: Peca): void {
  const { t, e, a, nivel } = o;
  const { r } = corte;
  const { canela, pe } = e.juntas;
  const desce = norma([pe[0] - canela[0], pe[1] - canela[1], pe[2] - canela[2]]);
  const k = e.escala;
  const fina = k * (a.silhueta === 'f' ? 0.88 : 1) * (peca === 'jeans' ? 0.96 : 1);
  // o sapato tem calcanhar mais fundo que o pé
  const descalco = a.calcado === 'chinelo';
  const [largo, fundo] = [0.0585 * fina, descalco ? 0.074 * fina : (a.calcado === 'tenis' ? 0.0945 : 0.0795) * k];
  // o peito do pé descalço é mais alto que o do sapato
  const peito = descalco ? 0.072 : 0.045;
  const filas = nivel === 0 ? 3 : nivel === 1 ? 2 : 1;
  const v0 = naPeca(FIM.calca);
  const forca = peca === 'jeans' ? 0.6 : 1;
  for (const b of r.beiras) {
    if (b.linha !== 1) continue;
    const l = Math.sign(r.mapa[b.pontos[0]!]!.p[0]);
    const eixo: V3 = [desce[0] * l, desce[1], desce[2]];
    const pontos = b.pontos.map((i) => {
      const p = g.pos[i]!;
      const d: V3 = [p[0] - pe[0] * l, p[1] - pe[1], p[2] - pe[2]];
      const s = d[0] * eixo[0] + d[1] * eixo[1] + d[2] * eixo[2];
      const fora: V3 = [d[0] - eixo[0] * s, d[1] - eixo[1] * s, d[2] - eixo[2] * s];
      return { i, falta: -s, fora: norma(fora), r: Math.hypot(...fora) };
    });
    // a emenda da volta cai atrás, onde u passa de 0,5 para -0,5
    const n = pontos.length;
    const us = pontos.map(({ i }) => (naPerna(r.mapa[i]!.p).volta * l) / VOLTA);
    let corta = 0;
    for (let q = 0; q < n; q++) if (Math.abs(us[q]! - us[(q + n - 1) % n]!) > 0.5) corta = q;
    const ordem = Array.from({ length: n + 1 }, (_, q) => (corta + q) % n);
    // frente e lado da perna no plano da barra
    const z = norma([-eixo[0] * eixo[2], -eixo[1] * eixo[2], 1 - eixo[2] * eixo[2]]);
    const x: V3 = [eixo[1] * z[2] - eixo[2] * z[1], eixo[2] * z[0] - eixo[0] * z[2], eixo[0] * z[1] - eixo[1] * z[0]];
    const doPe = [O.peE, O.peD, O.pontaE, O.pontaD] as number[];
    const lugar = (q: number, f: number, dentro: boolean): V3 => {
      const { falta, fora, r: r0 } = pontos[q]!;
      const em = (e: V3) => fora[0] * e[0] + fora[1] * e[1] + fora[2] * e[2];
      const [az, ax] = [em(z), em(x)];
      const frente = Math.max(0, az);
      // atrás a barra cobre o calcanhar do sapato; na frente descansa no peito do pé
      const alto = (0.042 + peito * frente ** 1.5 - 0.02 * Math.max(0, -az)) * k;
      const desceu = (falta + e.medidas.tornozelo - alto) * f - (dentro ? 0.018 : 0);
      const w = degrau(0, 1, f);
      const encolhe = dentro ? 0.94 : 1;
      const quebra = Math.sin(f * Math.PI) * 0.005 * frente * k;
      const [cz, cx] = [(mistura(az * r0, az * fundo - 0.012 * k, w) + quebra) * encolhe, mistura(ax * r0, ax * largo, w) * encolhe];
      return [0, 1, 2].map((c) => pe[c]! * (c ? 1 : l) + eixo[c]! * (desceu - falta) + z[c]! * cz + x[c]! * cx) as unknown as V3;
    };
    const fila = (f: number, dentro: boolean) => ordem.map((q, passo) => {
      const { i, fora } = pontos[q]!;
      const antes = r.pesos.subarray(i * 4, i * 4 + 4);
      const noPe = r.ossos.subarray(i * 4, i * 4 + 4).reduce((t, b, c) => t + (doPe.includes(b) ? antes[c]! : 0), 0) / 255;
      // atrás o pano vai com o calcanhar, que sobe quando a pessoa empurra o chão com a ponta do pé
      const atras = Math.max(0, -fora[2]);
      const pesoDoPe = Math.round(255 * mistura(noPe, 0.14 + 0.2 * Math.max(0, fora[2]) + 0.8 * atras, f ** (1 - 0.6 * atras)));
      const s = l > 0 ? 'E' : 'D';
      let u = us[q]!;
      if (passo === n && Math.abs(u - us[ordem[n - 1]!]!) > 0.5) u += Math.sign(us[ordem[n - 1]!]! - u);
      // normal pela própria folha: um passo em volta e um para baixo
      const [a0, a1, b0, b1] = [lugar((q + n - 1) % n, f, false), lugar((q + 1) % n, f, false), lugar(q, Math.max(0, f - 0.12), false), lugar(q, Math.min(1, f + 0.12), false)];
      const folha = norma(cruzar(sub(a1, a0), sub(b1, b0)));
      const vira = folha[0] * fora[0] + folha[1] * fora[1] + folha[2] * fora[2] < 0 ? -1 : 1;
      const n0 = g.nor[i]!;
      const nor = norma([0, 1, 2].map((c) => mistura(n0[c]!, folha[c]! * vira, Math.min(1, f * 1.2))) as unknown as V3);
      const luz = dentro ? 0.3 : 0.5 + 0.5 * r.luz[i]! - 0.1 * f;
      return t.pontoPronto(lugar(q, f, dentro), dentro ? [-nor[0], -nor[1], -nor[2]] : nor, [O[`canela${s}`], O[`pe${s}`]], [255 - pesoDoPe, pesoDoPe], u, naFaixa(peca, mistura(v0, 0.985, f)), luz, dentro ? 0 : forca, dentro ? 1 : (1 - f) * 0.1);
    });
    // a primeira fileira repete a beirada da calça, para a emenda não abrir
    const todas = Array.from({ length: filas + 1 }, (_, f) => fila(f / filas, false));
    for (let f = 0; f < filas; f++) t.coser(todas[f + 1]!, todas[f]!, false);
    if (nivel === 0) t.coser(fila(1, true), todas[filas]!, false);
  }
}

function tecerCinto(o: Obra, c: Casca): void {
  const { t, a, nivel, e } = o;
  const meio = cos(a) - 0.012;
  const corte = cortar(o, `cinto-${cos(a)}`, () => ({ cabe: (p) => p === P.tronco, cortes: [({ p }) => p[1] - meio + 0.0165, ({ p }) => meio + 0.0165 - p[1]], pano: (q) => ['camiseta', Math.atan2(q.p[0], q.p[2]) / VOLTA, 0] }));
  t.vestir({ cor: a.calcado === 'tenis' || a.calcado === 'chinelo' ? '#2b211b' : a.corCalcado, aspereza: 0.45 });
  const g = costurar(o, corte, c, { extra: 0.0035 * e.escala, forca: 0 });
  for (const beira of [0, 1]) virarBarra(o, corte, g, beira, 0.004, 0, () => [0, 1, 0]);
  if (nivel > 1) return;
  // fivela
  const frente = assentado(corte.r, c).pos.filter((p) => p[2] > 0).sort((p, q) => Math.abs(p[0]) - Math.abs(q[0]))[0]!;
  const y = altura(o, meio);
  t.vestir({ cor: '#c9c3b2', aspereza: 0.3 });
  const osso = [['quadril', 0.7], ['cintura', 0.3]] as const;
  const z = frente[2] + 0.0055;
  for (const [x, dy, lx, ly] of [[0, 0.0165, 0.021, 0.0028], [0, -0.0165, 0.021, 0.0028], [0.019, 0, 0.0028, 0.0165], [-0.019, 0, 0.0028, 0.0165], [0.004, 0, 0.015, 0.0016]] as const) t.caixa([x, y + dy, z], [lx, ly, 0.0022], osso);
}
