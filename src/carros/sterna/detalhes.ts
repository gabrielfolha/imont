/** Faróis, grade, entradas de ar, lanternas, difusor, maçanetas, espelhos, limpadores e fundo do carro. */
import { Euler, Matrix4 } from 'three';
import { deslocar, faixa, fundo, misturar, misturar3, normalDe, normalizar, retArredondado, soma } from '../comum/malha';
import type { AoLongo, Malha, Mapa, P2, P3 } from '../comum/malha';
import { braco, caixaDeRoda, macio, presoEm, risco } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { choqueD, contorno, frente, GRADE, LANTERNA, S_LINHAS, saiaTras, suavizar, tf, TOMADA, tras, tt, vaosDaFrente } from './carroceria';
import {
  alturaCapo, corpo, corpoChoqueT, corpoTampa, deFrente, deTras, EIXO_D, EIXO_T, lado, noLado, normalCorpo, parabrisa, S_FIM, teto, vigia, Y_ARCO,
} from './forma';

/** Lente lisa com canaletas deitadas bem finas. */
const uvLente = (_s: number, t: number): P2 => [0.125, t * 55];
const LISO: P2 = [0.125, 0.125];
/** Ponto afundado `prof` na chapa, achado pela vista de frente. */
const atrasDe = (x: number, y: number, prof: number): P3 => fundo(choqueD, ...deFrente(x, y), prof);
const plano: Mapa = { sinal: 1, p: (u, v) => [u, v, 0] };
const noMeio = (s0: number): AoLongo => (a, b) => Math.abs(a[0] - s0) < 1e-6 && Math.abs(b[0] - s0) < 1e-6;

/** De onde até onde vai um contorno (x, y) numa altura. */
function largura(c: readonly P2[], y: number): P2 {
  let [a, b] = [Infinity, -Infinity];
  c.forEach((p, i) => {
    const q = c[(i + 1) % c.length]!;
    if ((p[1] - y) * (q[1] - y) > 0 || p[1] === q[1]) return;
    const x = misturar(p[0], q[0], (y - p[1]) / (q[1] - p[1]));
    a = Math.min(a, x);
    b = Math.max(b, x);
  });
  return [a, b];
}
/** Pedaço do contorno entre duas alturas. */
function fatia(c: readonly P2[], t0: number, t1: number): P2[] {
  const corta = (l: readonly P2[], v: number, acima: boolean) => {
    const r: P2[] = [];
    l.forEach((a, i) => {
      const b = l[(i + 1) % l.length]!;
      const da = acima ? a[1] >= v : a[1] <= v;
      if (da) r.push(a);
      if (da !== (acima ? b[1] >= v : b[1] <= v)) r.push([misturar(a[0], b[0], (v - a[1]) / (b[1] - a[1])), v]);
    });
    return r;
  };
  const l = corta(corta(c, t0, true), t1, false);
  return l.filter((q, i) => {
    const a = l[(i + l.length - 1) % l.length]!;
    return Math.hypot(q[0] - a[0], q[1] - a[1]) > 5e-4;
  });
}

/** Pedaço do contorno entre duas posições ao longo do carro. */
const troca = (l: readonly P2[]) => l.map(([a, b]): P2 => [b, a]);
const pedaco = (c: readonly P2[], s0: number, s1: number) => troca(fatia(troca(c), s0, s1));

export function construirDetalhes(p: Pecas) {
  const m = p.paleta;
  const cheio = !m.leve;
  ambos(p, (l) => {
    farol(p, l);
    grade(m);
    entradas(m);
    lanterna(p, l);
    traseiraBaixa(m);
    macaneta(p);
    const chapa = (z: number, y: number) => noLado(z, Math.max(y, 0.2))[0];
    if (!cheio) {
      for (const eixo of [EIXO_D, EIXO_T]) caixaLeve(m, eixo, chapa);
      return;
    }
    caixaDeRoda(m, { eixo: EIXO_D, y0: Y_ARCO, raio: 0.394, xFora: 0.87, xDentro: 0.45, chapa });
    caixaDeRoda(m, { eixo: EIXO_T, y0: Y_ARCO, raio: 0.39, xFora: 0.87, xDentro: 0.6, chapa });
    miudezas(m);
  });
  insigniaDaGrade(m);
  andorinha(m, corpoTampa.p(S_FIM, tt(0.862)), normalDe(corpoTampa, S_FIM, tt(0.862)), 0.058);
  const zi = 2.035;
  andorinha(m, [0, alturaCapo(0, zi) + 0.001, zi], normalizar([0, 1, 0.45]), 0.03);
  placas(p);
  tampaCombustivel(p);
  limpadores(m);
  luzAlta(p);
  barbatana(p);
  fundoDoCarro(m);
}

/** Caixa de roda do carro parado: só o arco e o fundo. */
function caixaLeve(m: Malha, eixo: number, chapa: (z: number, y: number) => number) {
  const arco = (raio: number, x?: number) => faixa(-20, 200, 8).map((g): P3 => {
    const [y, z] = [Y_ARCO + raio * Math.sin((g * Math.PI) / 180), eixo + raio * Math.cos((g * Math.PI) / 180)];
    return [x ?? chapa(z, y) - 0.014, y, z];
  });
  m.tinta(T.vazio, 0.16);
  m.grade([arco(0.39), arco(0.39, 0.58), arco(0.02, 0.58)], { fora: [0.2, -1, 0], limiar: 40 });
}

// ------------------------------------------------------------ farol

/** Projetor: lente redonda num poço escuro com aro claro. */
function projetor(p: Pecas, x: number, y: number, r: number, prof: number) {
  const m = p.paleta;
  const [s, t] = deFrente(x, y);
  const n = normalizar(soma(normalCorpo(s, t), [0, -0.05, 1], 1.1));
  const b = base(fundo(corpo, s, t, prof), n);
  const seg = m.leve ? 8 : 14;
  if (m.leve) {
    p.farol.com(b, () => p.farol.tampa(circulo(r * 0.8, 0, seg), [0, 0, 1], () => LISO));
    m.tinta(T.ligaDiamante, 0.9);
    m.com(b, () => m.grade([circulo(r * 1.1, 0.002, seg), circulo(r * 0.8, 0, seg)], { fechaJ: true, fora: [0, 0, 1] }));
    return;
  }
  p.farol.com(b, () => p.farol.grade([[0.74, -0.008], [0.4, -0.0065], [0.001, -0.006]].map(([k, z]) => circulo(r * k!, z!, seg)), { fechaJ: true, fora: [0, 0, 1], limiar: 80, uv: () => LISO }));
  // vidro fumê abaulado por cima da lente
  p.vidro.corVertice(0.02, 0.026, 0.034, 0.5);
  p.vidro.com(b, () => p.vidro.grade([[0.94, 0.002], [0.7, 0.0075], [0.36, 0.0105], [0.001, 0.0115]].map(([k, z]) => circulo(r * k!, z!, seg)), { fechaJ: true, fora: [0, 0, 1], limiar: 80 }));
  p.vidro.corVertice(0.01, 0.014, 0.016, 0.42);
  m.com(b, () => {
    m.tinta(T.ligaDiamante, 0.9);
    m.grade([circulo(r * 1.1, -0.02, seg), circulo(r * 1.08, 0.0055, seg), circulo(r * 0.99, 0.0075, seg), circulo(r * 0.94, 0.004, seg)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.pretoBrilho, 0.7);
    m.grade([circulo(r * 0.94, 0.004, seg), circulo(r * 0.72, -0.012, seg)], { fechaJ: true, fora: 'dentro', limiar: 60 });
  });
}

/** Fita em relevo que segue uma linha da vista de frente. Perfil: [através, profundidade]. */
function fita(m: Malha, linha: readonly P2[], perfil: readonly P2[], limiar = 40, comUV = false) {
  const q = frente(linha);
  m.grade(
    q.map((c, i) => {
      const a = q[Math.max(0, i - 1)]!;
      const b = q[Math.min(q.length - 1, i + 1)]!;
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const fim = i === 0 || i === q.length - 1 ? 0.55 : 1;
      return perfil.map(([k, d]) => fundo(corpo, c[0] - ((b[1] - a[1]) / l) * k * fim, c[1] + ((b[0] - a[0]) / l) * k * fim, d));
    }),
    { fora: [0.3, 0.2, 1], limiar, uv: comUV ? () => LISO : undefined },
  );
}

const SOBRANCELHA = suavizar([[0.806, 0.7475], [0.78, 0.7365], [0.745, 0.72], [0.7, 0.699], [0.655, 0.6765], [0.615, 0.6535], [0.578, 0.626], [0.548, 0.598], [0.523, 0.5735]], 16);
const PISCA = suavizar([[0.765, 0.753], [0.72, 0.7385], [0.67, 0.7185], [0.62, 0.695], [0.578, 0.671]], 10);

function farol(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const { farol: c } = contorno(m.leve);
  m.tinta(T.plastico, 0.7);
  if (!m.leve) m.beirada(corpo, c, [[0.001, 0.003], [0.004, 0.004], [0.006, 0.05]], { paraDentro: true, escurecer: false });
  m.tinta(T.vazio, 0.3);
  m.painel(corpo, deslocar(c, m.leve ? 0.004 : -0.004), { us: S_LINHAS, vs: m.leve ? [] : [0.6, 0.65, 0.7].map(tf), prof: 0.046 });
  projetor(p, 0.744, 0.6675, 0.035, 0.024);
  projetor(p, 0.632, 0.6175, 0.035, 0.022);
  if (!m.leve) {
    // moldura escura entre os projetores e a fita de luz
    m.tinta(T.ligaSombra, 0.6);
    fita(m, [[0.7, 0.682], [0.692, 0.65], [0.688, 0.617], [0.69, 0.6]], [[-0.005, 0.04], [-0.002, 0.018], [0.002, 0.018], [0.005, 0.04]], 30);
    fita(m, suavizar([[0.553, 0.577], [0.605, 0.5755], [0.665, 0.5895], [0.72, 0.612], [0.765, 0.639], [0.797, 0.672], [0.809, 0.705]], 12), [[-0.0045, 0.04], [-0.002, 0.016], [0.0012, 0.016], [0.0045, 0.04]], 30);
    m.tinta(T.acoPreto, 0.8);
    fita(m, [[0.79, 0.722], [0.745, 0.7045], [0.7, 0.683], [0.655, 0.66], [0.61, 0.6365]], [[-0.007, 0.04], [-0.005, 0.0205], [0.006, 0.0165]], 30);
    m.tinta(T.pretoBrilho, 0.9);
    fita(m, SOBRANCELHA, [[-0.013, 0.04], [-0.0115, 0.0145], [0.0115, 0.0145], [0.013, 0.04]], 30);
  }
  const passo = <Q,>(q: readonly Q[], k: number) => (m.leve ? q.filter((_, i) => i % k === 0) : q);
  fita(p.farol, passo(SOBRANCELHA, 4), m.leve ? [[-0.007, 0.01], [0.007, 0.01]] : [[-0.0078, 0.0146], [-0.006, 0.0085], [0, 0.0066], [0.006, 0.0085], [0.0078, 0.0146]], 60, true);
  fita(l === 1 ? p.setaEsquerda : p.setaDireita, passo(PISCA, 5), m.leve ? [[-0.0045, 0.0145], [0.0045, 0.0145]] : [[-0.0055, 0.022], [-0.0035, 0.0145], [0.0035, 0.0145], [0.0055, 0.022]], 50, true);
  // lente única, rente à chapa
  p.vidro.corVertice(0.012, 0.014, 0.016, 0.12);
  p.vidro.painel(corpo, deslocar(c, -0.0035), { us: S_LINHAS, vs: m.leve ? [] : [0.6, 0.64, 0.68, 0.72].map(tf), prof: 0.0004, borda: m.leve ? null : [[0, 0], [0.0012, 0.0006], [0.002, 0.004]] });
  p.vidro.corVertice(0.01, 0.014, 0.016, 0.42);
}

// ------------------------------------------------------------ grade

/** Barra que acompanha a frente numa altura, com perfil [profundidade, altura]. */
function barra(m: Malha, xs: number[], y: (x: number) => number, perfil: readonly P2[], limiar = 40, ao?: number[]) {
  m.grade(xs.map((x) => perfil.map(([d, h]) => atrasDe(x, y(x) + h, d))), { fora: [0, 0.2, 1], limiar, ao: ao && ((_i, j) => ao[j]!) });
}
const lamina = (salto: number, h: number, fim = 0.04): P2[] => [[fim, h * 0.5], [salto + 0.002, h * 0.5], [salto, 0], [salto + 0.004, -h * 0.5], [fim, -h * 0.5]];
const SOMBRA_LAMINA = [0.1, 0.75, 1, 0.5, 0.1];

function grade(m: Malha) {
  const c = frente(vaosDaFrente(m.leve).grade);
  const centro = noMeio(0);
  m.tinta(T.ligaSombra, 0.85);
  m.beirada(choqueD, c, [[-0.0035, 0.004], [-0.0005, -0.0004], [0.004, 0.0005], [0.0065, 0.006]], { paraDentro: true, parado: centro, escurecer: false });
  m.tinta(T.plastico, 0.5);
  if (!m.leve) m.beirada(choqueD, c, [[0.0065, 0.006], [0.009, 0.045]], { paraDentro: true, parado: centro, escurecer: false });
  m.tinta(T.vazio, 0.15);
  m.painel(choqueD, deslocar(c, 0.002, centro), { us: S_LINHAS, vs: m.leve ? [] : [0.55, 0.6, 0.65].map(tf), prof: m.leve ? 0.03 : 0.043 });
  // lâminas finas em leque: abrem do emblema para as pontas
  if (m.leve) {
    m.tinta(T.plastico, 0.8);
    for (const y of [0.665, 0.553]) barra(m, faixa(0, largura(GRADE, y)[1] - 0.008, 2), () => y, [[0.03, 0.012], [0.012, 0], [0.03, -0.012]]);
  } else {
    m.tinta(T.pretoBrilho, 0.95);
    for (const y of [0.6955, 0.681, 0.6665, 0.652, 0.6375, 0.5775, 0.563, 0.5485, 0.534, 0.5195, 0.505]) {
      const x1 = largura(GRADE, y)[1] - 0.007;
      barra(m, faixa(0, x1, 4), () => y, lamina(0.012, 0.0062), 40, SOMBRA_LAMINA);
    }
    // travessas curtas inclinadas
    m.tinta(T.ligaSombra, 0.8);
    for (const x of faixa(0.13, 0.43, 6))
      for (const [y0, y1] of [[0.63, 0.704], [0.497, 0.585]] as const) {
        const q = (y: number) => x - (0.61 - y) * -0.25;
        const base0 = Math.max(y0, largura(troca(GRADE), q(y0))[0] + 0.004);
        if (q(y1) > largura(GRADE, y1 - 0.006)[1] - 0.012) continue;
        m.grade([base0, y1].map((y) => ([[-0.0016, 0.03], [-0.0014, 0.0085], [0.0014, 0.0085], [0.0016, 0.03]] as P2[]).map(([d, k]) => atrasDe(q(y) + d, y, k))), { fora: [0, 0, 1], limiar: 30 });
      }
  }
  // lâmina larga de cada lado do emblema: corpo acetinado e filete cromado
  const xs = m.leve ? [0.05, 0.22, 0.38, 0.4535] : [0.05, 0.12, 0.22, 0.32, 0.4, 0.445, 0.4535];
  const k = m.leve ? [1, 1, 0.88, 0.5] : [1, 1, 1, 0.95, 0.86, 0.74, 0.5];
  const perfil = (l: readonly P2[]) => xs.map((x, i) => l.map(([d, h]) => atrasDe(x, 0.6075 + h * k[i]!, d < 0 ? d * k[i]! : d)));
  m.tinta(T.liga);
  m.grade(perfil([[0.02, 0.0185], [-0.006, 0.0165], [-0.0105, 0.012], [-0.012, -0.001]]), { fora: [0, 0.4, 1], limiar: 35 });
  m.tinta(T.cromado);
  m.grade(perfil([[-0.012, -0.001], [-0.0145, -0.004], [-0.0135, -0.0085], [-0.007, -0.0125], [0.02, -0.0145]]), { fora: [0, -0.2, 1], limiar: 35 });
}

/** Andorinha-do-mar de asas abertas: insígnia inventada. */
export function andorinha(m: Malha, c: P3, n: P3, r: number) {
  const asa: P2[] = [[0, 0.24], [0.09, 0.17], [0.2, 0.3], [0.42, 0.42], [0.7, 0.44], [1.04, 0.3], [0.72, 0.31], [0.48, 0.22], [0.28, 0.05], [0.15, -0.14], [0.17, -0.62], [0.055, -0.3], [0, -0.33]];
  const todo = [...asa, ...asa.slice(1, -1).reverse().map(([x, y]): P2 => [-x, y])].map(([x, y]): P2 => [x * r, y * r]);
  const dobrado: Mapa = { sinal: 1, p: (u, v) => [u, v, 0.0045 - 0.05 * Math.abs(u) + (v < 0 ? v * 0.1 : 0)] };
  m.com(base(c, n), () => {
    m.tinta(T.cromado);
    m.painel(dobrado, todo, { us: [0], vs: [], borda: m.leve ? null : [[0, 0], [r * 0.012, 0.0006], [r * 0.02, 0.008]] });
  });
}

function insigniaDaGrade(m: Malha) {
  const c = atrasDe(0, 0.602, 0.008);
  const n = normalizar([0, 0.03, 1]);
  const meio = macio([[0, 0.083], [0.07, 0.083, 0.02], [0.1, 0.052, 0.025], [0.062, -0.066, 0.03], [0, -0.078]], m.leve ? 1 : 4);
  const todo = [...meio, ...[...meio].reverse().filter(([x]) => x > 1e-6).map(([x, y]): P2 => [-x, y])];
  m.com(base(c, n), () => {
    m.tinta(T.pretoBrilho);
    m.painel(plano, deslocar(todo, -0.004), { us: [], vs: [], prof: -0.011 });
    m.tinta(T.cromado);
    m.beirada(plano, todo, [[0, 0.03], [0, -0.013], [0.002, -0.0155], [0.0055, -0.0155], [0.0075, -0.011]], { paraDentro: true, escurecer: false });
  });
  andorinha(m, soma(c, n, 0.0115), n, 0.082);
}

// ------------------------------------------------------------ entradas do para-choque

function entradas(m: Malha) {
  const faz = (contornoF: readonly P2[], ys: number[], centro?: AoLongo, x0?: number) => {
    const c = frente(contornoF);
    m.tinta(T.plastico, 0.75);
    if (!m.leve) m.beirada(choqueD, c, [[-0.001, 0.004], [0.003, 0.007], [0.007, 0.05]], { paraDentro: true, parado: centro, escurecer: false });
    m.tinta(T.vazio, 0.15);
    m.painel(choqueD, deslocar(c, 0.004, centro), { us: S_LINHAS, vs: [], prof: m.leve ? 0.014 : 0.048 });
    m.tinta(T.plastico, 0.9);
    for (const y of ys) {
      const [a, b] = largura(contornoF, y);
      barra(m, faixa(x0 ?? a + 0.006, b - 0.006, m.leve ? 2 : 4), () => y, lamina(0.014, 0.007, 0.045), 40, SOMBRA_LAMINA);
    }
  };
  const poucas = m.leve;
  const vaos = vaosDaFrente(poucas);
  faz(vaos.tomada, poucas ? [] : [0.392, 0.372, 0.352, 0.332, 0.312, 0.292]);
  faz(vaos.boca, poucas ? [] : [0.354, 0.333, 0.312, 0.291, 0.27], noMeio(0), 0);
  if (!poucas) {
    // trama das entradas laterais
    for (const x of faixa(0.6, 0.775, 5)) {
      const [a, b] = largura(troca(TOMADA), x);
      m.grade([a + 0.004, b - 0.004].map((y) => ([[-0.0022, 0.04], [-0.0018, 0.017], [0.0018, 0.017], [0.0022, 0.04]] as P2[]).map(([d, k]) => atrasDe(x + d, y, k))), { fora: [0.3, 0, 1], limiar: 30 });
    }
  }
  // lábio cromado que corre por baixo de tudo
  const s1 = lado(1.868, 0.225)[0];
  const ss = faixa(0, s1, m.leve ? 6 : 14);
  m.tinta(T.cromado, 0.95);
  m.grade(
    ss.map((s, i) => {
      const k = i === ss.length - 1 ? 0.3 : 1;
      const perfil: P2[] = [[0.001, 0.2415], [-0.0045 * k, 0.2385], [-0.0055 * k, 0.228], [-0.003 * k, 0.216], [0.012, 0.2085]];
      return (m.leve ? [perfil[0]!, perfil[2]!, perfil[4]!] : perfil).map(([d, y]) => fundo(choqueD, s, tf(y), d));
    }),
    { fora: [0, 0.1, 1], limiar: 40 },
  );
  if (m.leve) return;
  m.tinta(T.plastico, 0.4);
  m.grade(ss.map((s) => { const q = choqueD.p(s, tf(0.2085)); return [[q[0], q[1], q[2]], [q[0] * 0.98, 0.195, q[2] - 0.03], [q[0] * 0.95, 0.19, Math.min(q[2] - 0.05, 1.86)]] as P3[]; }), { fora: [0, -1, 0], limiar: 60 });
}

// ------------------------------------------------------------ traseira

const CORTE_LANTERNA: P2[] = [[0.604, 0.8935], [0.588, 0.861], [0.568, 0.826], [0.542, 0.784], [0.51, 0.7555]];

function lanterna(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const corte = tras(CORTE_LANTERNA);
  const ralo = (q: readonly P2[]) => (m.leve ? q.filter((_, i) => i % 3 === 0 || i === q.length - 1) : [...q]);
  const daTampa = [...tras(ralo(LANTERNA.dentro)), ...corte.slice(0, -1)];
  const doCanto = [...tras(LANTERNA.cima), ...ralo(LANTERNA.bico).map(([z, y]) => lado(z, y)), ...LANTERNA.ladoBaixo.map(([z, y]) => lado(z, y)), ...tras(LANTERNA.baixo), ...corte.slice(1, -1).reverse()];
  const vs = m.leve ? [] : [0.79, 0.82, 0.85].map(tt);
  for (const [i, bruto] of [daTampa, doCanto].entries()) {
    const c = deslocar(bruto, -0.0028);
    m.tinta(T.pecaVermelha, 0.28);
    m.painel(corpo, c, { us: S_LINHAS, vs, prof: 0.0125 });
    const dentro = deslocar(c, -0.0085);
    const O = (prof: number) => ({ us: S_LINHAS, vs: [], prof, uv: uvLente, borda: m.leve ? null : ([[0, 0], [0.001, 0.0006], [0.0016, 0.007]] as P2[]) });
    // barras vermelhas em cima e embaixo, faixa clara no meio
    const bandas: [number, number, number][] = m.leve ? [[0.815, 0.89, 0.005]] : [[0.8685, 0.89, 0.006], [0.8425, 0.8665, 0.004], [0.8175, 0.8405, 0.006]];
    for (const [a, b, prof] of bandas) p.freio.painel(corpo, fatia(dentro, tt(a), tt(b)), O(prof));
    p.freio.painel(corpo, fatia(dentro, tt(0.75), tt(0.7785)), O(0.005));
    // a faixa clara para antes das pontas; o resto da altura dela é vermelho
    const [y0, y1] = [tt(0.7805), tt(0.8095)];
    const banda = fatia(dentro, y0, y1);
    const s0 = i === 0 ? deTras(0.425, 0.8)[0] : lado(-1.985, 0.8)[0];
    const [clara, resto] = i === 0 ? [pedaco(banda, -1, s0), pedaco(banda, s0, 99)] : [pedaco(banda, s0, 99), pedaco(banda, -1, s0)];
    (i === 0 ? p.re : seta).painel(corpo, deslocar(clara, -0.0008), O(0.007));
    p.freio.painel(corpo, resto, O(0.005));
    // borda grossa e escura em volta das barras
    if (m.leve) continue;
    p.vidro.corVertice(0.13, 0.004, 0.006, 0.8);
    p.vidro.beirada(corpo, c, [[0.0088, -0.0006], [0.001, -0.0004], [0, 0.0012], [-0.0004, 0.013]], { paraDentro: true, escurecer: false });
    p.vidro.corVertice(0.01, 0.014, 0.016, 0.42);
  }
}

function traseiraBaixa(m: Malha) {
  const M = corpoChoqueT;
  const centro = noMeio(S_FIM);
  const cheio = !m.leve;
  // difusor preto por baixo da saia pintada
  const cima = tras(saiaTras().filter((_, i) => cheio || i % 3 === 0));
  const fora = [...cima, ...tras([[0.72, 0.222], [0.6, 0.214], [0.45, 0.214], [0.3, 0.226], [0.15, 0.23], [0, 0.23]])];
  m.tinta(T.plastico, 0.8);
  m.painel(M, deslocar(fora, 0.0045, centro), { us: S_LINHAS, vs: cheio ? [0.25, 0.28, 0.31, 0.34, 0.38].map(tt) : [tt(0.32)], prof: 0.0035 });
  // ponteiras trapezoidais
  const boca = tras(macio([[0.322, 0.334, 0.012], [0.362, 0.373, 0.014], [0.535, 0.371, 0.02], [0.622, 0.318, 0.012], [0.6, 0.297, 0.012], [0.42, 0.296, 0.03]], m.leve ? 1 : 3));
  m.tinta(T.cromado);
  m.beirada(M, boca, [[-0.0065, 0.01], [-0.0065, -0.011], [-0.0035, -0.0145], [0.0025, -0.0145], [0.0055, -0.009], [0.007, 0.012]], { paraDentro: true, escurecer: false });
  m.tinta(T.vazio, 0.1);
  m.painel(M, boca, { us: S_LINHAS, vs: [], prof: 0.002 });
  if (cheio) {
    m.tinta(T.metalEscapamento, 0.35);
    m.com(base(fundo(M, ...deTras(0.47, 0.334), 0), [0, 0, -1]), () => m.grade([circulo(0.03, 0.002, 14), circulo(0.03, 0.006, 14), circulo(0.026, 0.006, 14), circulo(0.024, 0.0005, 14)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 }));
    // aletas do difusor
    m.tinta(T.plastico);
    for (const x of [0.085, 0.235])
      m.grade(faixa(0.335, 0.24, 3).map((y, i) => [[-0.004, 0], [-0.0026, -0.006 - i * 0.006], [0.0026, -0.006 - i * 0.006], [0.004, 0]].map(([d, k]) => fundo(M, ...deTras(x + d!, y), k!))), { fora: [0, 0, -1], limiar: 30 });
    m.tinta(T.ligaSombra, 0.9);
    risco(m, M, tras([[0, 0.3455], [0.15, 0.345], [0.25, 0.341], [0.3, 0.33], [0.33, 0.312], [0.37, 0.283], [0.42, 0.272]]), 0.007, 0.002);
  }
  // refletores finos
  const R = (k: number): P2[] => deslocar(tras(macio([[0.405, 0.5185], [0.43, 0.536, 0.01], [0.655, 0.5455, 0.004], [0.66, 0.5265, 0.006], [0.45, 0.517, 0.02]], 2)), k);
  m.tinta(T.vazio, 0.3);
  m.painel(M, R(0.0035), { us: S_LINHAS, vs: [], prof: -0.0006 });
  m.tinta(T.pecaVermelha, 0.8);
  m.painel(M, R(0), { us: S_LINHAS, vs: [], prof: -0.0016, borda: [[0, 0], [0.001, 0.0008]] });
  // saída de ar em pé na quina, com a chapa virando para dentro
  const corte = tras(macio([[0.748, 0.532], [0.782, 0.514, 0.02], [0.806, 0.462, 0.03], [0.8, 0.398, 0.006], [0.793, 0.402], [0.786, 0.452, 0.03], [0.768, 0.498, 0.02]], 3));
  m.tinta(T.vazio, 0.25);
  m.painel(M, corte, { us: S_LINHAS, vs: m.leve ? [] : [0.43, 0.47, 0.5].map(tt), prof: -0.0014 });
}

/** Sensores, ganchos e emendas que só se veem de perto. */
function miudezas(m: Malha) {
  const sensor = (mapa: Mapa, s: number, t: number) =>
    m.com(presoEm(mapa, s, t), () => {
      m.tinta(T.vazio, 0.4);
      m.grade([circulo(0.0125, 0.0004, 12), circulo(0.0108, 0.0008, 12)], { fechaJ: true, fora: [0, 0, 1] });
      m.tinta(T.calota, 0.9);
      m.tampa(circulo(0.0106, 0.0012, 12), [0, 0, 1]);
    });
  sensor(choqueD, ...deFrente(0.345, 0.462));
  sensor(choqueD, ...deFrente(0.735, 0.487));
  sensor(corpoChoqueT, ...deTras(0.36, 0.462));
  sensor(corpoChoqueT, ...lado(-2.07, 0.56));
  // emenda da soleira com o para-lama de trás
  m.tinta(T.vazio, 0.15);
  risco(m, corpo, faixa(-0.565, -0.985, 7).map((z) => lado(z, 0.437 + (z + 0.565) * 0.064)), 0.0036, 0.0011);
}

function luzAlta(p: Pecas) {
  const xs = faixa(-0.15, 0.15, p.paleta.leve ? 2 : 6);
  p.freio.grade(xs.map((x) => [-1.418, -1.434].map((z) => soma(vigia.p(x, z), normalDe(vigia, x, z), -0.006))), { fora: [0, 0.3, -1], limiar: 80, uv: (i, j) => [i * 1.5, j * 0.3] });
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.006], [0.418, 0.146, 0.012], 0.003));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  const zF = choqueD.p(0, tf(0.45))[2];
  poe([0, 0.41, zF + 0.008], normalizar([0, 0.02, 1]));
  poe(fundo(corpoChoqueT, S_FIM, tt(0.53), -0.005), normalDe(corpoChoqueT, S_FIM, tt(0.53)));
}

/** Bocal do combustível: só no lado direito. */
function tampaCombustivel(p: Pecas) {
  const [s, t] = lado(-1.61, 0.932);
  const quadro = (k: number): P2[] => retArredondado(0.15 + k, 0.118 + k, 0.034, p.paleta.leve ? 1 : 3).map(([a, b]) => [s + a - b * 0.12, t + b]);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, quadro(0.005), [[0, -0.0003], [0.0035, -0.0003]], { paraDentro: true });
  });
  p.pintura.tinta(0);
  if (!p.paleta.leve) p.pintura.com(espelho, () => p.pintura.painel(corpo, quadro(0), { us: [s - 0.04, s, s + 0.04], vs: [t - 0.03, t, t + 0.03], prof: -0.0011, borda: [[0, 0], [0.0014, 0.0004], [0.0024, 0.0016]] }));
}

// ------------------------------------------------------------ lateral

/** Maçaneta de alça na cor do carro, montada no vinco, com a concha dos dedos atrás. */
function macaneta(p: Pecas) {
  const m = p.pintura;
  const b = presoEm(corpo, ...lado(-0.435, 0.853));
  m.com(b, () => {
    m.tinta(0, 0.42);
    const n = m.leve ? 6 : 16;
    const anel = (k: number, d: number): P3[] => faixa(0, 1, n).slice(0, n).map((q) => [0.07 * k * Math.cos(q * 2 * Math.PI) - 0.004, 0.035 * k * Math.sin(q * 2 * Math.PI) - 0.004, d]);
    if (!m.leve) m.grade([anel(1.04, 0.0006), anel(1, 0.0018), anel(0.9, 0.0014), anel(0.02, 0.0012)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [1, 0.9, 0.4, 0.22][i]! });
    m.tinta(0, 1);
    const secao = (x: number, h: number, e: number, d: number): P3[] => retArredondado(1, 1, 0.4, m.leve ? 1 : 2).map(([a, c]) => [x, c * h + 0.002, d + a * e]);
    m.loft(
      [secao(-0.112, 0.012, 0.006, 0.003), secao(-0.108, 0.022, 0.014, 0.008), secao(-0.085, 0.026, 0.018, 0.014), secao(-0.03, 0.025, 0.013, 0.024), secao(0.03, 0.025, 0.013, 0.0245), secao(0.075, 0.026, 0.017, 0.016), secao(0.1, 0.024, 0.016, 0.009), secao(0.106, 0.014, 0.008, 0.003)].filter((_, i) => !m.leve || i === 1 || i === 3 || i === 6),
      50,
    );
  });
  // fio cromado no meio da alça
  if (p.paleta.leve) return;
  p.paleta.tinta(T.cromado);
  p.paleta.com(b, () =>
    p.paleta.grade(
      [[-0.09, 0.0225], [-0.03, 0.0312], [0.03, 0.0317], [0.08, 0.0245]].map(([x, z]) => [[-0.0072, -0.0012], [-0.006, 0.0006], [-0.0035, 0.0006], [-0.0022, -0.0012]].map(([y, d]): P3 => [x!, y!, z! + d!])),
      { fora: [0, 0, 1], limiar: 40 },
    ),
  );
}

// ------------------------------------------------------------ espelhos externos

/** Concha de duas cores: pintada em cima, preta embaixo, presa na porta por um pé fino. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho) {
  const c = pose.centro;
  const pinta = p.pintura;
  const m = p.paleta;
  const seg = m.leve ? 1 : 5;
  const L = pose.largura + 0.024;
  const A = pose.altura + 0.022;
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * k, A * k, pose.raio * 1.2 * k, seg).map(([a, b]) => [a, b, z]);
    m.tinta(T.pretoBrilho);
    m.grade(m.leve ? [anel(0.9, 0), anel(1, 0.005), anel(1, -0.012)] : [anel(0.9, -0.012), anel(0.915, 0.0045), anel(0.96, 0.007), anel(1.0, 0.003), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tampa(anel(0.95, -0.013), [0, 0, 1]);
  });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  // [avanço, largura, altura, desvio x, desvio y]: a ponta de fora é mais baixa e mais recuada
  const cortes: [number, number, number, number, number][] = [[0.003, 1.005, 1.005, 0, 0], [0.014, 1.03, 1.03, 0, 0], [0.05, 1.0, 1.0, -0.003, 0.001], [0.092, 0.88, 0.88, -0.01, 0], [0.13, 0.68, 0.69, -0.02, -0.003], [0.157, 0.42, 0.44, -0.031, -0.007], [0.168, 0.17, 0.18, -0.036, -0.009], [0.171, 0.02, 0.02, -0.038, -0.01]];
  const usados = m.leve ? cortes.filter((_, i) => [0, 2, 4, 6].includes(i)) : cortes;
  const inc = pose.normal[0] * l;
  const nz = Math.abs(pose.normal[2]);
  const n = m.leve ? 9 : 25;
  /** Volta da concha por ângulo, para dividir as duas cores na mesma linha. */
  const volta = (de: number, ate: number, qtd: number) =>
    usados.map(([dz, kl, ka, dx, dy]) =>
      faixa(de, ate, qtd).map((g): P3 => {
        const e = 0.62;
        const [co, si] = [Math.cos(g), Math.sin(g)];
        const a = Math.sign(co) * Math.abs(co) ** e * 0.5 * L * kl;
        const b = Math.sign(si) * Math.abs(si) ** e * 0.5 * A * ka;
        const queda = 0.09 * a * (b > 0 ? 1 : 0.2);
        return [x + a + dx, c[1] + b + dy - queda, c[2] + dz + (b * pose.normal[1] + a * inc) / nz];
      }),
    );
  const LINHA = 0.42;
  pinta.tinta(0);
  pinta.com(espelho, () => pinta.grade(volta(-LINHA, Math.PI + LINHA, Math.round(n * 0.68)), { fora: 'eixo', limiar: 60 }));
  m.com(espelho, () => {
    m.tinta(T.pretoBrilho, 0.9);
    m.grade(volta(Math.PI + LINHA, 2 * Math.PI - LINHA, Math.round(n * 0.36)), { fora: [0, -1, 0], limiar: 60 });
  });
  // pisca no canto de fora da concha
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const v = volta(-LINHA, -LINHA + 0.001, 1).slice(m.leve ? 0 : 1, m.leve ? 3 : 5).map((q) => q[0]!);
  seta.com(espelho, () => seta.grade(v.map((q) => [[q[0] + 0.001, q[1] + 0.007, q[2] + 0.002], [q[0] + 0.0035, q[1] + 0.002, q[2] + 0.003], [q[0] + 0.001, q[1] - 0.003, q[2] + 0.002]] as P3[]), { fora: [1, 0, 0.3], limiar: 60, uv: (i, j) => [i * 0.5, j * 0.2] }));
  // pé: nasce na porta, abaixo da cintura, e entra por baixo da concha
  m.tinta(T.pretoBrilho);
  m.com(espelho, () => {
    const pe = noLado(c[2] + 0.12, 0.932);
    const topo: P3 = [x - 0.045, c[1] - A * 0.36, c[2] + 0.055];
    m.loft(
      ([[-0.02, 0.12, 0.05], [0.25, 0.1, 0.045], [0.6, 0.075, 0.042], [1, 0.07, 0.045]] as const).map(([k, d, e]) => {
        const q = misturar3(pe, topo, k);
        const g = misturar(0.25, 1.1, Math.max(0, k));
        return retArredondado(d, e, 0.018, m.leve ? 1 : 3).map(([a, b]): P3 => [q[0] - b * Math.sin(g), q[1] + b * Math.cos(g) - 0.012 * (1 - k), q[2] + a]);
      }),
      50,
      false,
    );
  });
}

/** Retrovisor de dentro: concha fina e pé colado no para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const L = pose.largura + 0.01;
  const A = pose.altura + 0.01;
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L * misturar(1, k, 0.25), A * k, 0.028 * k, 4).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.9);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.026, v[2] - 0.02], [0, v[1] - 0.006, v[2] - 0.01]], 0.009, 8);
  // caixa dos sensores, colada no vidro atrás do espelho
  const n = normalDe(parabrisa, 0, 0.9);
  m.com(base(soma(v, n, -0.016), n), () => m.caixa([0, 0, 0], [0.13, 0.12, 0.026], 0.01));
}

// ------------------------------------------------------------ limpadores e barbatana

function limpadores(m: Malha) {
  const sobre = (a: number, v: number): P3 => soma(parabrisa.p(a, v), normalDe(parabrisa, a, v), 0.003);
  for (const [a0, larg] of [[0.93, 0.9], [-0.05, 0.72]] as const) {
    const ae = a0 - larg;
    const linha = faixa(0, 1, m.leve ? 2 : 6).map((k) => sobre(a0 - larg * k * 0.9, 0.004 + 0.018 * k));
    if (m.leve) {
      m.tinta(T.acoPreto);
      m.tubo(linha.map((q) => soma(q, [0, 1, 0.5], 0.006)), 0.006, 6);
      continue;
    }
    const e = parabrisa.p(ae, -0.006);
    braco(m, [e[0], e[1] - 0.006, e[2] + 0.012], linha, normalDe(parabrisa, ae, 0.02));
  }
}

/** Antena em barbatana, na cor do carro. */
function barbatana(p: Pecas) {
  const m = p.pintura;
  const b = teto.p(0, 0.885);
  const n = normalDe(teto, 0, 0.885);
  m.tinta(0);
  m.com(base(b, n), () =>
    m.loft(
      ([[-0.003, 0.072, 0.024, 0], [0.004, 0.07, 0.022, 0], [0.018, 0.052, 0.014, -0.014], [0.034, 0.034, 0.008, -0.03], [0.043, 0.02, 0.0045, -0.044], [0.0455, 0.006, 0.002, -0.052]] as const).filter((_, i) => !m.leve || i % 2 === 0).map(([h, c, e, d]) => {
        const k = m.leve ? 6 : 14;
        // o eixo Y desta base aponta para a frente do carro
        return faixa(0, 1, k).slice(0, k).map((q): P3 => { const g = q * 2 * Math.PI; return [e * Math.cos(g) * (Math.sin(g) * SINAL_FRENTE > 0 ? 1 - 0.55 * Math.abs(Math.sin(g)) : 1), (c * Math.sin(g) + d) * SINAL_FRENTE, h]; });
      }),
      60,
    ),
  );
}
const SINAL_FRENTE = -1;

// ------------------------------------------------------------ fundo

function fundoDoCarro(m: Malha) {
  const cx = (c: P3, t: P3, r = 0, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.205, -0.02], [1.5, 0.03, 1.9]);
  if (m.leve) {
    cx([0, 0.3, 0], [0.86, 0.12, 4.0]);
  } else {
    cx([0, 0.27, -1.45], [1.1, 0.03, 0.9]);
    cx([0, 0.222, 1.5], [0.86, 0.03, 1.0]);
    for (const x of [-0.79, 0.79]) cx([x, 0.2, 0], [0.12, 0.03, 1.72]);
    m.tinta(T.acoPreto, 0.4);
    cx([0, 0.205, 1.42], [0.7, 0.05, 0.2]);
    cx([0, 0.225, 1.05], [0.34, 0.08, 0.6], 0.03);
    m.tubo([[0, 0.24, 0.8], [0, 0.25, -1.3]], 0.03, 8);
    cx([0, 0.27, -1.4], [0.3, 0.15, 0.3], 0.05);
    for (const x of [-1, 1]) {
      cx([x * 0.5, 0.235, 1.4], [0.36, 0.028, 0.08], 0, [0, 0, x * -0.08]);
      m.tubo([[x * 0.12, 0.29, -1.42], [x * 0.66, 0.331, -1.42]], 0.016, 7);
      cx([x * 0.46, 0.24, -1.42], [0.5, 0.03, 0.09]);
      m.tinta(T.metalEscapamento, 0.5);
      m.tubo([[x * 0.08, 0.215, 0.6], [x * 0.1, 0.2, -0.9], [x * 0.2, 0.25, -1.15], [x * 0.3, 0.3, -1.75]], 0.026, 8);
      m.com(new Matrix4().makeRotationFromEuler(new Euler(0, 0, 0)).setPosition(x * 0.42, 0.33, -1.95), () => m.caixa([0, 0, 0], [0.36, 0.14, 0.42], 0.05));
      m.tinta(T.acoPreto, 0.4);
    }
  }
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.46, 2.02], [0.86, 0.5, 0.04]);
  for (const x of [-1, 1]) cx([x * 0.6, 0.42, 1.87], [0.42, 0.42, 0.04], 0, [0, x * 0.62, 0]);
  cx([0, 0.5, -2.2], [1.0, 0.36, 0.04]);
}
