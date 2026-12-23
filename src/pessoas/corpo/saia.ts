import type { V3 } from '../../fisica/matematica';
import { altura, fita, pontosDe } from './achar';
import type { Casca } from './casca';
import { ehPerna } from './casca';
import { degrau, mistura } from './contas';
import { P } from './molde';
import type { Obra } from './obra';
import { naFaixa } from './pregas';
import type { Pesos } from './tecelao';

const VOLTA = Math.PI * 2;

/** Pano que cai do quadril: no alto acompanha a bacia, embaixo é levado pelas coxas. */
export function pesarSaia(o: Obra): (p: V3) => Pesos {
  const { yCoxa, escala: k } = o.e;
  return ([x, y]) => {
    const s = degrau(yCoxa + 0.06 * k, yCoxa - 0.22 * k, y) * 0.92;
    const l = degrau(-0.1 * k, 0.1 * k, x);
    const c = degrau(yCoxa + 0.06 * k, yCoxa + 0.18 * k, y) * 0.8;
    return [['quadril', (1 - s) * (1 - c)], ['cintura', c], ['coxaE', s * l], ['coxaD', s * (1 - l)]];
  };
}

/** Saia, ou a parte de baixo do vestido: solta em volta das duas pernas, com pregas que abrem para a barra. */
export function tecerSaia(o: Obra, camisa: Casca): void {
  const { t, a, e, m, nivel } = o;
  const k = e.escala;
  const vestido = a.baixo === 'vestido';
  const [topo, barra] = [0.243, vestido ? -0.34 : -0.255];
  const [filas, n] = [[11, 44], [6, 22], [3, 10]][nivel] as [number, number];
  const corpo = [...pontosDe(o, m, (parte, y) => (parte === P.tronco && y < 0.3) || ehPerna(parte)), ...pontosDe(o, camisa, (parte, y) => parte === P.tronco && y > 0.2 && y < 0.3)];
  const raio = new Float64Array(n + 1);
  const semente = [...a.corBaixo].reduce((s, c) => s + c.charCodeAt(0), 0);
  const [gomos, abre] = vestido ? [8, 0.075] : [7, 0.04];
  const linhas = Array.from({ length: filas + 1 }, (_, f) => {
    // fileiras mais juntas no quadril, onde o corpo muda de forma
    const q = (f / filas) ** 1.15;
    const y = altura(o, mistura(topo, barra, q));
    const r = fita(corpo, y, 0.02 * k);
    return Array.from({ length: n + 1 }, (_, c): V3 => {
      const ang = (c / n) * VOLTA - Math.PI;
      const aqui = r(ang) + mistura(0.0055, 0.014, q) * k;
      raio[c] = Math.max(raio[c]!, Number.isFinite(aqui) ? aqui : 0);
      const solto = raio[c]! + abre * k * degrau(0.12, 1.1, q) * q;
      const prega = Math.sin(ang * gomos + semente + Math.sin(ang * 3 + semente) * 0.8) * 0.017 * k * degrau(0.25, 1, q) * (vestido ? 1.15 : 0.8);
      return [Math.sin(ang) * (solto + prega), y + Math.sin(ang * gomos + semente) * 0.003 * q, Math.cos(ang) * (solto + prega)];
    });
  });
  const pesar = pesarSaia(o);
  const comprido = (topo - barra) * k;
  t.vestir({ cor: a.corBaixo, cor2: a.corDetalhe, estampa: a.estampaBaixo });
  const pontos = linhas.map((l, f) => l.map((p, c) => t.ponto(p, pesar, (c / n) * 1.15, ((f / filas) ** 1.15) * comprido, [c / n, naFaixa('saia', (f / filas) ** 1.15), degrau(0, 0.2, f / filas), (1 - (f / filas) ** 1.15) * comprido])));
  for (const l of pontos) t.emendar(l[0]!, l[n]!);
  for (let f = 0; f < filas; f++) t.coser(pontos[f + 1]!, pontos[f]!, false);
  if (nivel > 1) return;
  // avesso da barra: por baixo se vê o lado de dentro
  t.vestir({ cor: a.corBaixo, aspereza: 0.95 });
  t.sombra = () => 0.4;
  const dentro = [linhas[filas]!, linhas[filas - 1]!, linhas[Math.floor(filas * 0.6)]!].map((l) => l.map(([x, y, z]) => t.ponto([x * 0.975, y + 0.002, z * 0.975], pesar)));
  t.sombra = () => 1;
  t.coser(dentro[1]!, dentro[0]!, false);
  t.coser(dentro[2]!, dentro[1]!, false);
}

/** Avental: peito, saia curta na frente e as tiras que amarram atrás. */
export function tecerAvental(o: Obra, camisa: Casca, calca: Casca | null): void {
  const { t, a, e, m, nivel } = o;
  if (!a.avental) return;
  const k = e.escala;
  const baixo = calca ?? m;
  const pontos = [...pontosDe(o, baixo, (parte, y) => (parte === P.tronco && y < 0.24) || ehPerna(parte)), ...pontosDe(o, camisa, (parte, y) => parte === P.tronco && y > 0.06)];
  const n = [16, 8, 5][nivel]!;
  const pesar = pesarSaia(o);
  const noPeito = (p: V3): Pesos => {
    const s = degrau(altura(o, 0.2), altura(o, 0.42), p[1]);
    return s > 0 ? [['peito', s], ['cintura', (1 - s) * 0.8], ['quadril', (1 - s) * 0.2]] : pesar(p);
  };
  t.vestir({ cor: a.avental, aspereza: 0.88 }).medir('saia');
  // altura, meia largura em ângulo, folga
  const perfil = ([[-0.2, 1.05, 0.022], [-0.1, 1.12, 0.02], [0, 1.2, 0.014], [0.1, 1.28, 0.011], [0.185, 1.3, 0.008], [0.225, 1.22, 0.008], [0.235, 0.74, 0.009], [0.34, 0.66, 0.009], [0.44, 0.58, 0.009], [0.515, 0.5, 0.008]] as const).filter((_, i, l) => nivel === 0 || i % 2 === 0 || i === l.length - 1);
  const linha = (y: number, largo: number, folga: number, dentro = 0) => {
    const r = fita(pontos, altura(o, y), 0.016 * k);
    return Array.from({ length: n + 1 }, (_, c) => {
      const ang = mistura(-largo, largo, c / n);
      const f = r(ang) + (folga - dentro) * k;
      return t.ponto([Math.sin(ang) * f, altura(o, y), Math.cos(ang) * f], noPeito, ang * 0.15, y, [ang / VOLTA, naFaixa('saia', 0.75 - y), y < 0.2 ? 0.8 : 0.3, Math.min(0.1, largo * (1 - Math.abs((c / n) * 2 - 1)) * 0.15)]);
    });
  };
  const filas = perfil.map(([y, largo, folga]) => linha(y, largo, folga));
  for (let f = 0; f + 1 < filas.length; f++) t.coser(filas[f]!, filas[f + 1]!, false);
  if (nivel > 0) return;
  // tira em volta da cintura e laço atrás
  const r = fita(pontos, altura(o, 0.215), 0.016 * k);
  const y = altura(o, 0.215);
  const volta = Array.from({ length: 13 }, (_, c): V3 => {
    const ang = mistura(1.2, VOLTA - 1.2, c / 12);
    const f = r(ang) + 0.004 * k;
    return [Math.sin(ang) * f, y, Math.cos(ang) * f];
  });
  t.correia(volta, 0.022 * k, 0.003 * k, noPeito, ([x, , z]) => [x, 0, z]);
  const z = Math.cos(Math.PI) * (r(Math.PI) + 0.008 * k);
  for (const s of [1, -1]) {
    t.correia([[0, y, z], [s * 0.03 * k, y + 0.018 * k, z - 0.012 * k], [s * 0.055 * k, y + 0.004 * k, z - 0.012 * k], [s * 0.03 * k, y - 0.012 * k, z - 0.008 * k], [0, y, z]], 0.018 * k, 0.002 * k, noPeito, () => [0, 0.6, -1]);
    t.correia([[0, y, z - 0.003], [s * 0.02 * k, y - 0.06 * k, z - 0.012 * k], [s * 0.028 * k, y - 0.13 * k, z - 0.02 * k]], 0.018 * k, 0.002 * k, pesar, () => [0, 0, -1]);
  }
}
