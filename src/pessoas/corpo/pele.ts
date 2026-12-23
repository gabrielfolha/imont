import { Color } from 'three';
import type { V3 } from '../../fisica/matematica';
import type { Aparencia } from '../aparencia';
import { curta, linhasDeCima } from './camisa';
import { linhasDeBaixo, temSaia } from './calca';
import { ehBraco, ehPerna } from './casca';
import { cortado, porBaixo, raizDoCabelo, raspado } from './cabelo';
import { degrau } from './contas';
import { M, P, cruzar, esc, normaisDe, sub, unir } from './molde';
import { type Obra, cortar, costurar } from './obra';
import type { Linha, PontoDoMapa, Recorte } from './recorte';

const VOLTA = Math.PI * 2;
const morro = (d: number, w: number) => Math.exp(-((d / w) ** 2));
/** Vai e volta entre 0 e 1. */
const vaivem = (x: number) => Math.abs((((x % 2) + 2) % 2) - 1);

/** Lugar da pele na textura: o rosto tem a sua parte, o resto usa a mesma pele em vaivém. */
export const naPele = ({ p, parte, s, volta }: PontoDoMapa): readonly ['pele', number, number] => {
  if (parte === P.cabeca || (parte === P.tronco && p[1] > 0.6)) return ['pele', Math.atan2(p[0], p[2] - 0.03) / VOLTA, (0.93 - p[1]) / 0.33];
  return ['pele', volta / VOLTA, 0.1 + 0.8 * vaivem(parte === P.tronco ? p[1] / 0.27 : s)];
};

/** Metros de roupa por cima do ponto: a pele escondida não é desenhada. */
function coberta(a: Aparencia, nivel: number): (q: PontoDoMapa) => number {
  const [cima, baixo] = [linhasDeCima(a, nivel), linhasDeBaixo(a)];
  const saia = temSaia(a);
  const calcado = a.calcado !== 'chinelo';
  return (q) => {
    const { parte, p, s } = q;
    let c = -1;
    if (parte === P.tronco || ehBraco(parte)) c = Math.min(...cima.map((f) => f(q)));
    // dentro da manga curta, da bermuda e da calça com chinelo se vê a pele
    if (ehBraco(parte) && curta(a)) c -= 0.1;
    if (saia) c = Math.max(c, parte === P.tronco ? 0.235 - p[1] : ehPerna(parte) ? (0.5 - s) * 0.4 : -1);
    else if (parte === P.tronco || ehPerna(parte)) c = Math.max(c, calcado && a.baixo === 'calca' && s > 1 ? 0.1 : Math.min(...baixo.map((f) => f(q))) - (!ehPerna(parte) ? 0 : a.baixo === 'calca' ? 0.09 : 0.05));
    if (calcado && a.baixo === 'calca' && (parte === P.peE || parte === P.peD)) return 0.1;
    // dentro do sapato só fica o tornozelo
    if (calcado && (parte === P.peE || parte === P.peD)) c = Math.max(c, p[2] > 0.065 || p[1] < -0.775 ? 0.1 : p[1] < -0.755 ? 0.0125 : -1);
    return c;
  };
}

interface Marcas {
  corado: Float32Array;
  labio: Float32Array;
  barba: Float32Array;
  bigode: Float32Array;
  /** Couro cabeludo: metros para dentro da raiz do cabelo. */
  couro: Float32Array;
  palma: Float32Array;
  olheira: Float32Array;
  /** Beirada da pálpebra de cima, onde ficam os cílios. */
  cilio: Float32Array;
  meia: Uint8Array;
}
const marcadas = new WeakMap<Recorte, Marcas>();

/** Onde a pele muda de cor, no mapa do corpo. Igual para todo mundo, então só se calcula uma vez. */
function marcas(r: Recorte, rente: boolean): Marcas {
  let m = marcadas.get(r);
  if (m) return m;
  const n = r.n;
  const f = () => new Float32Array(n);
  m = { corado: f(), labio: f(), barba: f(), bigode: f(), couro: f(), palma: f(), olheira: f(), cilio: f(), meia: new Uint8Array(n) };
  m.couro.fill(-1);
  const pos = new Float32Array(r.mapa.flatMap((q) => [...q.p]));
  const nor = normaisDe(pos, r.faces);
  const daPalma = unir(cruzar(sub(M.dedos, M.mao), sub(M.indicador, M.mindinho)));
  const dedo = unir(sub(M.dedos, M.mao));
  for (let i = 0; i < n; i++) {
    const { p, parte, s } = r.mapa[i]!;
    const e: V3 = [Math.abs(p[0]), p[1], p[2]];
    const [x, y, z] = e;
    const lado = Math.sign(p[0]) || 1;
    if (parte === P.cabeca || (parte === P.tronco && y > 0.6)) {
      const frente = degrau(0.05, 0.1, z);
      const nariz = morro(Math.hypot(x / 1.1, y - 0.767), 0.014) * degrau(0.125, 0.15, z);
      const orelha = degrau(0.0745, 0.081, x) * degrau(0.745, 0.755, y) * degrau(0.822, 0.812, y);
      const bochecha = morro(Math.hypot(x - 0.043, (y - 0.768) * 1.2), 0.022) * frente;
      m.corado[i] = Math.min(1, nariz * 0.8 + orelha * 0.75 + bochecha * 0.5 + 0.35 * morro(Math.hypot(x, y - 0.705), 0.013) * frente);
      const g = Math.min(1, x / 0.0255);
      const [alto, baixo] = [0.7388 - 0.0075 * g * g - 0.0012 * morro(x, 0.0035), 0.7198 + 0.0085 * g * g];
      m.labio[i] = z > 0.09 ? degrau(-0.0012, 0.0012, Math.min(alto - y, y - baixo)) * degrau(0.0262, 0.0235, x) : 0;
      // barba: da costeleta ao queixo, por baixo do canto da boca, descendo no pescoço
      const topo = x > 0.03 ? 0.7345 + 0.042 * degrau(0.034, 0.066, x) : 0.7185 + 0.013 * degrau(0.016, 0.03, x);
      const fundo = 0.672 + 0.03 * degrau(0.03, 0.065, x);
      const atras = degrau(0.045, 0.058, z);
      m.barba[i] = degrau(-0.004, 0.006, topo - y) * degrau(-0.01, 0.012, y - fundo) * atras * (1 - degrau(0.0725, 0.0755, x) * degrau(0.738, 0.746, y));
      m.bigode[i] = z > 0.09 ? degrau(-0.002, 0.002, Math.min(y - alto + 0.0006, 0.7545 - y, 0.034 - x + Math.max(0, 0.748 - y) * 0.2)) : 0;
      m.couro[i] = raizDoCabelo(p, rente);
      const olho = Math.hypot(x - M.globo[0], (y - M.globo[1]) * 1.35, z - M.globo[2]);
      m.olheira[i] = morro(Math.hypot(x - 0.026, (y - 0.7925) * 1.8), 0.013) * frente;
      m.cilio[i] = degrau(0.0158, 0.0148, olho) * degrau(M.globo[1] - 0.002, M.globo[1] + 0.001, y);
    } else if (parte === P.maoE || parte === P.maoD) {
      const v: V3 = [nor[i * 3]! * lado, nor[i * 3 + 1]!, nor[i * 3 + 2]!];
      const dentro = esc(v, daPalma);
      m.palma[i] = degrau(0.05, 0.45, dentro) * degrau(2.0, 2.12, s);
      const ao = esc(sub(e, M.dedos), dedo);
      // nós dos dedos, do lado de fora
      m.corado[i] = degrau(0.2, -0.3, dentro) * (0.7 * morro(ao, 0.011) + 0.55 * morro(ao - 0.034, 0.008) + 0.45 * degrau(0.055, 0.075, ao)) + 0.25 * m.palma[i]!;
    } else if (ehBraco(parte)) m.corado[i] = 0.4 * morro(s - 1, 0.09) * degrau(0, -0.02, z - M.antebraco[2]);
    else if (parte !== P.tronco) {
      m.corado[i] = ehPerna(parte) ? 0.35 * morro(s - 1.02, 0.09) * degrau(0, 0.03, z) : 0.35 * degrau(0.12, 0.17, z) + 0.4 * degrau(-0.03, -0.05, z);
      m.meia[i] = s > 1.55 ? 1 : 0;
    }
  }
  marcadas.set(r, m);
  return m;
}

const misturada = (c: Color, para: Color, q: number) => c.lerp(para, Math.min(1, Math.max(0, q)));

/** Pele à mostra, com a cor de cada lugar do corpo. */
export function tecerPele(o: Obra): void {
  const { t, a, m } = o;
  // no corte de máquina o cabelo começa mais acima, e a pele tem de entrar por baixo dele
  const rente = cortado(a) === 'rente';
  const nome = `pele-${a.cima}-${a.baixo}-${a.silhueta}-${a.calcado === 'chinelo'}-${a.cabelo === 'careca' || a.cabelo === 'raspado'}-${rente}`;
  const puxado = a.cabelo === 'longo' || a.cabelo === 'rabo' || a.cabelo === 'coque' || a.cabelo === 'chanel';
  const escondida = coberta(a, o.nivel);
  const comVolume = a.cabelo !== 'careca' && a.cabelo !== 'raspado';
  const corte = cortar(o, nome, () => ({
    cabe: () => true,
    cortes: [(q) => 0.012 - escondida(q), ...(comVolume ? [(q: PontoDoMapa) => (q.parte === P.cabeca ? porBaixo(q.p) + (rente ? raspado(q.p) : 0) - raizDoCabelo(q.p, rente) : 1)] : [])],
    pano: (q) => naPele(q),
  }));
  const g = marcas(corte.r, rente);
  const homem = a.silhueta === 'm';
  const pele = new Color(a.pele);
  const claro = pele.r * 0.3 + pele.g * 0.59 + pele.b * 0.11;
  const corada = new Color(pele.r * 1.1, pele.g * 0.78, pele.b * 0.72);
  const labio = new Color(pele.r * 0.86, pele.g * 0.55, pele.b * 0.52).lerp(new Color(homem ? '#8a4a44' : '#a63a3e'), homem ? 0.25 : 0.36);
  const palma = pele.clone().lerp(new Color('#d9a184'), 0.65 * degrau(0.32, 0.05, claro) + 0.12);
  const olheira = new Color(pele.r * 0.78, pele.g * 0.68, pele.b * 0.7);
  const cabelo = new Color(a.corCabelo);
  const cilio = new Color(pele.r * 0.12, pele.g * 0.09, pele.b * 0.08);
  const meia = new Color(a.calcado === 'tenis' ? '#d9d6cf' : '#1c1d21');
  const comMeia = a.calcado !== 'chinelo' && (a.calcado === 'bota' || a.baixo === 'calca');
  const c = new Color();
  const barba = { nenhuma: 0.13, rala: 0.85, cheia: 2, bigode: 0.2 }[a.barba];
  const bigode = a.barba === 'nenhuma' ? 0.13 : a.barba === 'rala' ? 0.8 : 1.6;
  const couro = a.cabelo === 'raspado' ? 1 : a.cabelo === 'careca' ? 0.22 : 0.8;
  t.vestir({ cor: a.pele, cor2: a.corCabelo, estampa: 'pele', aspereza: 0.58 }).medir('pele');
  costurar(o, corte, m, {
    beira: 1,
    luz: (_i, luz) => 0.42 + 0.58 * luz,
    tinta(i) {
      c.copy(pele);
      if (comMeia && g.meia[i]) {
        t.tingir(meia, meia);
        return;
      }
      misturada(c, corada, g.corado[i]! * (0.35 + 0.65 * claro + 0.2));
      misturada(c, palma, g.palma[i]!);
      misturada(c, olheira, g.olheira[i]! * (a.idade === 'idoso' ? 0.6 : 0.3));
      misturada(c, labio, g.labio[i]!);
      misturada(c, cilio, g.cilio[i]! * 0.85);
      t.tingir(c, cabelo);
    },
    quanto(i) {
      const fios = homem ? Math.max(g.barba[i]! * barba, g.bigode[i]! * bigode) : 0;
      // no corte de máquina a pele aparece mais perto da raiz e some onde o cabelo ganha volume
      if (rente) return Math.max(fios, 2.2 * degrau(-0.004, 0.009 + 0.95 * raspado(corte.r.mapa[i]!.p), g.couro[i]!) ** 1.6);
      // debaixo do cabelo puxado o couro escurece aos poucos, para não aparecer pele entre os fios
      if (puxado) return 2.4 * degrau(-0.004, 0.02, g.couro[i]!);
      return Math.max(fios, couro * degrau(a.cabelo === 'careca' ? 0.045 : -0.004, a.cabelo === 'careca' ? 0.02 : 0.006, g.couro[i]!) * (a.cabelo === 'careca' ? degrau(0, 0.008, g.couro[i]!) * degrau(0.87, 0.85, corte.r.mapa[i]!.p[1]) : 1));
    },
  });
}

/** Queixo e bochecha; e o bigode, do nariz ao lábio. Metros para dentro da barba. */
const BARBA: readonly Linha[] = [
  ({ p: [px, y, z], parte }) => {
    if (parte !== P.cabeca && y < 0.6) return -1;
    const x = Math.abs(px);
    const topo = x > 0.03 ? 0.7345 + 0.042 * degrau(0.034, 0.066, x) : 0.7185 + 0.013 * degrau(0.016, 0.03, x);
    // o lóbulo da orelha fica de fora
    return Math.min(topo - y, y - 0.674 - 0.03 * degrau(0.03, 0.065, x), (z - 0.05) * 0.8, Math.max(0.0745 - x, 0.742 - y));
  },
  ({ p: [px, y, z], parte }) => {
    if (parte !== P.cabeca || z < 0.08) return -1;
    const x = Math.abs(px);
    const g = Math.min(1, x / 0.0255);
    return Math.min(y - 0.7388 + 0.0075 * g * g + 0.0005, 0.7535 - y - 0.1 * x, 0.036 - x + Math.max(0, 0.748 - y) * 0.2);
  },
];

/** Barba cheia e bigode têm volume: fios por cima da pele pintada. */
export function tecerBarba(o: Obra): void {
  const { t, a, m, nivel, e } = o;
  if (nivel > 1 || a.silhueta === 'f') return;
  t.vestir({ cor: a.corCabelo, estampa: 'fios', aspereza: 0.8 }).medir('fios');
  BARBA.forEach((linha, q) => {
    if (q === 0 ? a.barba !== 'cheia' : a.barba !== 'cheia' && a.barba !== 'bigode') return;
    const corte = cortar(o, `barba-${q}`, () => ({ cabe: (p) => p === P.cabeca || p === P.tronco, cortes: [linha], fino: q, pano: ({ p }) => ['fios', Math.atan2(p[0], p[2] - 0.03) * 0.55, 0.1 + (0.78 - p[1]) * 4] }));
    const ate = corte.r.ate[0]!;
    const alto = q === 0 ? (i: number) => 0.0005 + 0.0045 * degrau(0, 0.018, ate[i]!) * (1 + 0.25 * Math.sin(corte.r.mapa[i]!.p[0] * 420)) : (i: number) => 0.0005 + 0.0026 * degrau(0, 0.006, ate[i]!);
    costurar(o, corte, m, { extra: (i) => alto(i) * e.escala, quanto: (i) => 0.12 + 0.9 * degrau(0, q === 0 ? 0.0065 : 0.0035, ate[i]!), luz: (_i, luz) => 0.5 + 0.5 * luz, beira: 1 });
  });
}
