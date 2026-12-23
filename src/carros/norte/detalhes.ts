/** Faróis, grade, boca, lanternas, tampa, maçanetas, espelhos, racks, escapes, caixas de roda e fundo. */
import { Matrix4 } from 'three';
import { arredondar, deslocar, faixa, fundo, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, Mapa, P2, P3 } from '../comum/malha';
import { braco, macio, presoEm } from '../comum/lataria';
import type { PoseEspelho } from '../comum/montagem';
import { JANELA, T } from '../comum/materiais';
import { ambos, base, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { BOCA, F, Fr, GRADE, L, R, Rr, S_LINHAS, T_LADO, contorno, linhasS, pontaAerofolio, ralear, vaoDaPlaca } from './carroceria';
import { CAIXA_D, CAIXA_T, S_FIM, alturaTeto, corpo, deFrente, deTras, lado, naCaixa, noLado, normalCorpo, parabrisa, teto, yBorda } from './forma';
import type { Caixa } from './forma';

const uvLente = (s: number, t: number): P2 => [s * 30, t * 30];
/** Ponto afundado `prof` na chapa, achado pela vista de frente ou de trás. */
const naFrente = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deFrente(x, y), prof);
const naTraseira = (x: number, y: number, prof: number): P3 => fundo(corpo, ...deTras(x, y), prof);
const noMeio = (a: P2, b: P2) => (Math.abs(a[0]) < 1e-6 && Math.abs(b[0]) < 1e-6) || (Math.abs(a[0] - S_FIM) < 1e-6 && Math.abs(b[0] - S_FIM) < 1e-6);
const LENTE: P2[] = [[0, 0], [0.0012, 0.0007], [0.002, 0.003], [0.002, 0.012]];

export function construirDetalhes(p: Pecas) {
  const m = p.paleta;
  ambos(p, (l) => {
    farol(p, l);
    grade(m);
    fendaDeCima(p);
    boca(m);
    lanterna(p, l);
    rebaixoDaTampa(p.pintura);
    refletores(m);
    macaneta(p, -0.01, 1.02);
    macaneta(p, -0.965, 1.064);
    rack(m);
    caixaDeRoda(m, CAIXA_D, 0.46);
    caixaDeRoda(m, CAIXA_T, 0.55);
  });
  laminaDoQueixo(m);
  aplique(m);
  emblema(m, naFrente(0, 0.872, 0.004), normalizar([0, 0.18, 1]), 0.05);
  emblema(m, naTraseira(0, 1.158, 0), normalCorpo(...deTras(0, 1.158)), 0.026);
  puxadorDaTampa(p);
  placas(p);
  portinhola(p);
  limpadores(m);
  luzAlta(p);
  antena(m);
  fundoDoCarro(m);
}

// ------------------------------------------------------------ farol

/** Refletor do farol: copa espelhada inclinada, com a régua de led no fundo. */
function refletor(p: Pecas, x: number, y: number, prof: number) {
  const [s, t] = deFrente(x, y);
  const b = base(fundo(corpo, s, t, prof), normalizar(soma(normalCorpo(s, t), [0.1, 0, 1], 1.4)));
  const copa = (k: number, z: number): P3[] => retArredondado(0.056 * k, 0.074 * k, 0.02 * k, 2).map(([a, c]) => [a + c * 0.3, c, z]);
  p.farol.com(b, () => p.farol.grade([copa(0.98, 0), copa(0.88, -0.014), copa(0.62, -0.027), copa(0.2, -0.033)], { fechaJ: true, fora: 'dentro', limiar: 60, uv: (i, j) => [j / 4, i * 0.5] }));
  p.paleta.com(b, () => {
    p.paleta.tinta(T.cromado, 0.75);
    p.paleta.grade([copa(1.09, -0.01), copa(1.06, 0.002), copa(0.98, -0.001)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    p.paleta.tinta(T.pretoBrilho, 0.9);
    p.paleta.caixa([0, 0, -0.018], [0.0085, 0.046, 0.022], 0.003, [0, 0, -0.29]);
  });
}

function farol(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const c = contorno(m.leve).farol;
  const us = linhasS(m);
  const alto = (x: number, d: number) => deFrente(x, yBorda.em(x) - d);
  // carcaça preta e fundo escuro
  m.tinta(T.pretoBrilho, 0.8);
  if (!m.leve) m.beirada(corpo, c, [[0.0005, 0.003], [0.004, 0.0035], [0.0055, 0.045]], { paraDentro: true, escurecer: false });
  m.tinta(T.plastico, 0.55);
  m.painel(corpo, m.leve ? c : deslocar(c, -0.003), { us, vs: m.leve ? [] : [0.88, 0.94], prof: m.leve ? 0.006 : 0.044 });
  // barra de luz: corre por todo o alto e desce no canto de dentro
  const barra: P2[] = [
    ...[0.562, 0.62, 0.68, 0.735].map((x) => alto(x, 0.008)), ...L([[1.79, 0.9635], [1.72, 0.9625], [1.685, 0.958]]),
    ...L([[1.7, 0.945], [1.79, 0.944]]), ...F([[0.735, 0.946], [0.68, 0.944], [0.63, 0.94], [0.592, 0.936], [0.573, 0.9], [0.557, 0.899]]),
  ];
  p.farol.painel(corpo, barra, { us, vs: [], prof: m.leve ? 0.004 : 0.012, uv: uvLente, borda: p.farol.leve ? null : [[0, 0], [0.002, 0.003], [0.002, 0.016]] });
  if (!m.leve) {
    // bloco claro de dentro e seta na ponta de fora
    m.tinta(T.consolePrata, 0.7);
    m.painel(corpo, arredondar(Fr([[0.598, 0.898], [0.61, 0.926], [0.642, 0.929], [0.647, 0.908], [0.634, 0.893]]), 0.006, 2), { us: [], vs: [], prof: 0.026, borda: [[0, 0], [0.002, 0.003], [0.004, 0.018]] });
    refletor(p, 0.692, 0.8925, 0.024);
    refletor(p, 0.76, 0.8955, 0.026);
  }
  else {
    // parada: três manchas claras no lugar dos refletores
    m.tinta(T.consolePrata, 0.8);
    for (const x of [0.622, 0.692, 0.76]) m.painel(corpo, F([[x - 0.026, 0.862], [x + 0.012, 0.862], [x + 0.028, 0.925], [x - 0.012, 0.925]]), { us: [], vs: [], prof: 0.004 });
  }
  const seta = l === 1 ? p.setaEsquerda : p.setaDireita;
  const ponta = L([[1.768, 0.882], [1.735, 0.904], [1.71, 0.926], [1.704, 0.938], [1.745, 0.9385], [1.762, 0.915]]);
  seta.painel(corpo, m.leve ? ponta : arredondar(ponta, 0.005, 2), { us: m.leve ? [] : S_LINHAS, vs: [], prof: m.leve ? 0.003 : 0.016, uv: uvLente, borda: m.leve ? null : [[0, 0], [0.002, 0.004], [0.002, 0.026]] });
  // lente única, rente à chapa
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.1);
  p.vidro.painel(corpo, m.leve ? c : deslocar(c, -0.003), { us, vs: m.leve ? [0.91] : [0.87, 0.91, 0.95], prof: 0.0006, borda: m.leve ? null : [[0, 0], [0.0012, 0.0006], [0.002, 0.004]] });
  p.vidro.corVertice(0.008, 0.01, 0.011, 0.5);
}

// ------------------------------------------------------------ grade

/** Tela de colmeia feita de zigue-zagues, recortada na largura que `dentro(y)` devolve. */
function colmeia(m: Malha, y0: number, y1: number, filas: number, passo: number, dentro: (y: number) => P2, prof: number, e = 0.0017) {
  if (m.leve) return;
  const h = (y1 - y0) / filas;
  const a = h * 0.17;
  for (let j = 0; j < filas; j++) {
    const y = y0 + h * (j + 0.5);
    const [x0, x1] = dentro(y);
    const n = Math.max(2, Math.round((x1 - x0) / passo));
    const xs = faixa(x0, x1, n);
    const alt = (i: number) => y + ((i + j) % 2 ? a : -a);
    m.grade(xs.map((x, i) => [naFrente(x, alt(i) + e, prof), naFrente(x, alt(i) - e, prof)]), { fora: [0, 0, 1], limiar: 180 });
    if (j === filas - 1) continue;
    const [w0, w1] = dentro(y + h);
    xs.forEach((x, i) => {
      if ((i + j) % 2 && x > w0 && x < w1) m.grade([[naFrente(x - e, alt(i), prof), naFrente(x + e, alt(i), prof)], [naFrente(x - e, y + h - a, prof), naFrente(x + e, y + h - a, prof)]], { fora: [0, 0, 1], limiar: 180 });
    });
  }
}

/** Moldura preta com dois vãos inclinados de cada lado da insígnia, cada um com aro cromado e tela. */
function grade(m: Malha) {
  const topo = faixa(0.546, 0, 6).map((x) => deFrente(x, yBorda.em(x) - 0.002));
  const borda = [...F([[0, GRADE.baixo + 0.001], [0.2, GRADE.baixo + 0.001], [0.36, GRADE.baixo + 0.001]]), ...F([...GRADE.lado].reverse()), ...topo];
  const vaos: P2[][] = [
    [[0.096, 0.812], [0.262, 0.812], [0.296, 0.93], [0.13, 0.93]],
    [[0.303, 0.812], [0.478, 0.812], [0.511, 0.842], [0.515, 0.93], [0.337, 0.93]],
  ];
  const furos = vaos.map((v) => arredondar(Fr(v), 0.017, m.leve ? 1 : 3));
  const us = linhasS(m);
  m.tinta(T.vazio, 0.1);
  m.painel(corpo, borda, { us, vs: [], prof: m.leve ? 0.02 : 0.05 });
  m.tinta(T.pretoBrilho);
  m.painel(corpo, borda, { us, vs: m.leve ? [] : [0.87], prof: 0.007, furos });
  vaos.forEach((v, k) => {
    m.tinta(T.cromado);
    m.beirada(corpo, furos[k]!, [[-0.0085, 0.0075], [-0.0075, 0.001], [-0.003, -0.001], [0.0005, 0.0015], [0.002, 0.03]], { paraDentro: true, escurecer: false });
    m.tinta(T.plastico);
    const [a, b, c, d] = [v[0]!, v[1]!, v[v.length - 2]!, v[v.length - 1]!];
    colmeia(m, 0.814, 0.928, 5, 0.0145, (y) => {
      const q = (y - 0.812) / 0.118;
      return [misturar(a[0], d[0], q), k ? Math.min(0.515, misturar(0.482, 0.545, q)) : misturar(b[0], c[0], q)];
    }, 0.024);
  });
}

/** Insígnia inventada: escudo de seis lados, largo, com dois morros vazados. */
function emblema(m: Malha, c: P3, n: P3, r: number) {
  const hex = (k: number, z: number): P3[] => ([[-1.3, 0.1], [-0.95, 0.86], [0.95, 0.86], [1.3, 0.1], [0.62, -0.86], [-0.62, -0.86]] as P2[]).map(([x, y]) => [x * r * k, y * r * k, z]);
  m.com(base(c, n), () => {
    if (m.leve) {
      m.tinta(T.cromado);
      m.grade([hex(1, -0.01), hex(1, 0.004), hex(0.8, 0.004)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
      m.tinta(T.pretoBrilho);
      m.tampa(hex(0.8, 0.0035), [0, 0, 1]);
      return;
    }
    m.tinta(T.pretoBrilho);
    m.loft([hex(0.96, -0.012), hex(0.96, 0.0008), hex(0.88, 0.0016)], 20);
    m.tinta(T.cromado);
    m.grade([hex(1, -0.01), hex(1, 0.004), hex(0.94, 0.0068), hex(0.83, 0.0068), hex(0.78, 0.0012)], { fechaJ: true, fora: [0, 0, 1], limiar: 20 });
    for (const [x, y, k] of [[-0.24, -0.02, 1], [0.38, -0.12, 0.74]] as const)
      for (const l of [-1, 1]) m.caixa([(x + l * 0.23 * k) * r, y * r, 0.003], [0.13 * r, 0.78 * r * k, 0.006], 0.0012, [0, 0, l * 0.66]);
  });
}

// ------------------------------------------------------------ para-choque da frente

/** Fenda larga de cima: régua, telas e farol de neblina nas pontas caídas. */
function fendaDeCima(p: Pecas) {
  const m = p.paleta;
  const c = contorno(m.leve).fenda;
  if (!m.leve) {
    m.tinta(T.pretoBrilho, 0.9);
    m.beirada(corpo, c, [[-0.0035, 0.0022], [0.0015, 0.0002], [0.006, 0.004], [0.012, 0.05]], { paraDentro: true, parado: noMeio, escurecer: false });
  }
  m.tinta(T.vazio, 0.15);
  m.painel(corpo, m.leve ? c : deslocar(c, -0.004, noMeio), { us: linhasS(m), vs: [], prof: m.leve ? 0.006 : 0.048 });
  // régua preta que segue reta e divide a ponta em dois andares
  m.tinta(T.pretoBrilho);
  const regua = (xs: number[], y: number, h: number, d: number) =>
    m.leve
      ? m.grade(xs.filter((_, i) => i % 2 === 0).map((x) => [h, -h].map((e) => naFrente(x, y + e, 0.002))), { fora: [0, 0, 1] })
      : m.grade(xs.map((x) => ([[0.045, h], [d + 0.004, h], [d, h * 0.55], [d, -h * 0.55], [d + 0.004, -h], [0.045, -h]] as P2[]).map(([q, e]) => naFrente(x, y + e, q))), { fora: [0, 0, 1], limiar: 35 });
  regua([0.51, 0.58, 0.65, 0.72, 0.778], 0.642, 0.008, 0.006);
  regua([0, 0.15, 0.3, 0.45, 0.58], 0.697, 0.0045, 0.02);
  if (!m.leve) {
    m.tinta(T.plastico);
    for (const x of [0.09, 0.27, 0.42]) m.grade([0.66, 0.735].map((y) => [[x - 0.003, 0.03], [x, 0.022], [x + 0.003, 0.03]].map(([a, d]) => naFrente(a!, y, d!))), { fora: [0, 0, 1], limiar: 60 });
    colmeia(m, 0.568, 0.63, 3, 0.0145, (y) => [misturar(0.61, 0.555, (y - 0.568) / 0.062), 0.772], 0.03);
  }
  // neblina de led
  if (m.leve) {
    m.tinta(T.consolePrata, 0.8);
    m.painel(corpo, F([[0.672, 0.671], [0.734, 0.671], [0.734, 0.71], [0.672, 0.71]]), { us: [], vs: [], prof: 0.002 });
    return;
  }
  const b = presoEm(corpo, ...deFrente(0.703, 0.69), 0.022);
  m.com(b, () => {
    const anel = (k: number, z: number): P3[] => retArredondado(0.07 * k, 0.05 * k, 0.014 * k, 3).map(([x, y]) => [x, y, z]);
    m.tinta(T.plastico, 0.9);
    m.grade([anel(1.06, -0.02), anel(1.06, 0.006), anel(0.94, 0.008), anel(0.88, 0.002)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.cromado, 0.85);
    m.grade([anel(0.88, 0.002), anel(0.62, -0.012), anel(0.05, -0.015)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 });
    m.tinta(T.aco);
    for (const x of [-0.013, 0.013]) m.loft([[0.0085, -0.014], [0.0085, -0.003], [0.004, 0.001]].map(([r, z]) => circulo(r!, z!, 8).map(([a, c, d]): P3 => [a + x, c, d])), 50);
  });
  p.vidro.corVertice(0.02, 0.022, 0.024, 0.12);
  p.vidro.com(b, () => p.vidro.tampa(retArredondado(0.064, 0.045, 0.012, 3).map(([x, y]): P3 => [x, y, 0.004]), [0, 0, 1]));
  p.vidro.corVertice(0.008, 0.01, 0.011, 0.5);
}

/** Boca de baixo com colmeia, caixa do sensor e a base da placa. */
function boca(m: Malha) {
  const c = ralear(macio([...Fr(BOCA).slice(0, -1), [...deFrente(0.571, 0.385), 0.012], ...Fr([[0.45, 0.372], [0.2, 0.372], [0, 0.372]])]), m.leve ? 0.003 : 0.0003);
  if (!m.leve) {
    m.tinta(T.plastico, 0.8);
    m.beirada(corpo, c, [[-0.003, 0.003], [0.002, 0.004], [0.012, 0.06]], { paraDentro: true, parado: noMeio, escurecer: false });
  }
  m.tinta(T.vazio, 0.15);
  m.painel(corpo, m.leve ? c : deslocar(c, -0.004, noMeio), { us: linhasS(m), vs: [], prof: m.leve ? 0.006 : 0.058 });
  if (m.leve) return;
  m.tinta(T.plastico);
  colmeia(m, 0.376, 0.51, 5, 0.0175, (y) => [0.1, misturar(0.555, 0.515, suave((y - 0.42) / 0.09))], 0.03, 0.0021);
  // travessa por trás da placa e tampa do sensor
  m.tinta(T.plastico, 0.7);
  m.grade([0, 0.2, 0.38, 0.5].map((x) => ([[0.05, 0.03], [0.024, 0.028], [0.02, -0.022], [0.05, -0.028]] as P2[]).map(([d, h]) => naFrente(x, 0.54 + h, d))), { fora: [0, 0, 1], limiar: 35 });
  m.grade([0, 0.075, 0.088, 0.1].map((x, i) => [0.376, 0.39, 0.455, 0.47].map((y, j) => naFrente(x, y, (i === 3 ? 0.05 : 0.02) + (j === 3 ? 0.012 : 0)))), { fora: [0, 0, 1], limiar: 35 });
}

/** Lâmina prateada do queixo, de fora a fora. */
function laminaDoQueixo(m: Malha) {
  m.tinta(T.liga);
  const xs = linhas(m.leve ? [0, 0.3, 0.54, 0.652] : [0, 0.12, 0.24, 0.36, 0.46, 0.54, 0.6, 0.652]).flatMap((x) => (x ? [-x, x] : [0])).sort((a, b) => a - b);
  m.grade(
    xs.map((x) => {
      const a = Math.abs(x);
      const k = 1 - suave((a - 0.54) / 0.115);
      const y0 = misturar(0.349, 0.31, k);
      const y1 = 0.3625;
      return ([[-0.004, y1 + 0.002], [0.007, y1], [0.0125, y1 - 0.005], [0.012, misturar(y0, y1, 0.42)], [0.0125, misturar(y0, y1, 0.36)], [0.009, y0 + 0.004], [-0.003, y0]] as P2[]).filter((_, i) => !m.leve || [0, 2, 4, 6].includes(i)).map(([h, y]): P3 => {
        const q = naFrente(a, y, -h * misturar(0.1, 1, k));
        return [x < 0 ? -q[0] : q[0], q[1], q[2]];
      });
    }),
    { fora: [0, 0, 1], limiar: 32 },
  );
}

// ------------------------------------------------------------ traseira

function lanterna(p: Pecas, l: 1 | -1) {
  const m = p.paleta;
  const us = linhasS(m);
  // dois blocos escuros, o do para-lama e o da tampa, com a lente vermelha em C por cima
  const quarto: P2[] = [
    ...L([[-1.772, 1.0], [-1.72, 1.058], [-1.69, 1.098], [-1.687, 1.112], [-1.715, 1.135], [-1.79, 1.148], [-1.88, 1.152]]), ...R([[0.7, 1.154], [0.655, 1.155], [0.619, 1.1553], [0.619, 1.0275], [0.65, 1.004], [0.71, 0.985], [0.756, 0.9745]]), ...L([[-1.865, 0.9705], [-1.82, 0.9775]]),
  ];
  const tampa: P2[] = R([[0.6135, 1.1555], [0.56, 1.156], [0.47, 1.154], [0.415, 1.146], [0.391, 1.132], [0.408, 1.1], [0.447, 1.048], [0.48, 1.031], [0.6135, 1.028]]);
  const vs = m.leve ? [] : [1.0, 1.05, 1.1, 1.13].map((y) => deTras(0.72, y)[1]);
  m.tinta(T.vazio, 0.3);
  if (!m.leve) for (const b of [quarto, tampa]) m.beirada(corpo, b, [[0.0025, 0.0], [0.0035, 0.004], [-0.001, 0.02]], {});
  m.tinta(T.pretoBrilho);
  for (const b of [quarto, tampa]) m.painel(corpo, m.leve ? b : deslocar(b, -0.0035), { us, vs, prof: -0.001, borda: m.leve ? null : LENTE });
  const lente = (alvo: Malha, pol: P2[], prof: number) => alvo.painel(corpo, pol, { us, vs, prof, uv: uvLente, borda: m.leve ? null : [[0, 0], [0.0008, 0.0006], [0.001, 0.0016]] });
  // vermelho aceso: faixa que atravessa os dois blocos e sobe na ponta de fora e na de dentro
  lente(p.freio, [...R([[0.624, 1.036], [0.624, 1.064], [0.7, 1.063], [0.765, 1.061]]), ...L([[-1.86, 1.063], [-1.812, 1.073], [-1.795, 1.09], [-1.792, 1.132], [-1.738, 1.126], [-1.725, 1.1], [-1.745, 1.066], [-1.785, 1.038], [-1.86, 1.028]]), ...R([[0.765, 1.029], [0.7, 1.033]])], -0.0028);
  lente(p.freio, R([[0.609, 1.036], [0.609, 1.062], [0.505, 1.0625], [0.484, 1.07], [0.448, 1.132], [0.41, 1.132], [0.416, 1.108], [0.452, 1.057], [0.484, 1.038]]), -0.0028);
  // miolo vermelho apagado, ré clara e seta
  m.tinta(T.pecaVermelha, 0.5);
  m.painel(corpo, [...R([[0.628, 1.072], [0.628, 1.128], [0.7, 1.127], [0.76, 1.125]]), ...L([[-1.86, 1.127], [-1.81, 1.125], [-1.812, 1.092], [-1.828, 1.076], [-1.87, 1.0705]]), ...R([[0.76, 1.07], [0.7, 1.071]])], { us, vs, prof: -0.0024 });
  lente(p.re, arredondar(Rr([[0.607, 1.072], [0.607, 1.126], [0.472, 1.126], [0.499, 1.078], [0.512, 1.072]]), m.leve ? 0 : 0.006, 2), -0.0028);
  lente(l === 1 ? p.setaEsquerda : p.setaDireita, [...R([[0.628, 1.1345], [0.628, 1.1465], [0.7, 1.146], [0.76, 1.1445]]), ...L([[-1.86, 1.1425], [-1.8, 1.139], [-1.815, 1.1315], [-1.87, 1.1325]]), ...R([[0.76, 1.1335], [0.7, 1.134]])], -0.0028);
  if (m.leve) return;
  // lente fumê por cima do bloco do para-lama
  p.vidro.corVertice(0.012, 0.01, 0.01, 0.42);
  p.vidro.painel(corpo, deslocar(quarto, -0.004), { us, vs, prof: -0.0042, borda: [[0, 0], [0.0008, 0.0008], [0.001, 0.003]] });
  p.vidro.corVertice(0.008, 0.01, 0.011, 0.5);
}

/** Fundo do rebaixo: entra de uma vez embaixo do beiço e sai devagar até a chapa. */
function rebaixoDaTampa(m: Malha) {
  const c = ralear(vaoDaPlaca(), m.leve ? 0.004 : 0.0004);
  const cheio = deTras(0, 1.1)[1];
  const raso = deTras(0, 0.94)[1];
  const prof = (t: number) => 0.004 + 0.026 * suave((t - raso) / (cheio - raso) + 0.02);
  const n = c.length;
  const anel = (d: number, k: number) => {
    const e = deslocar(c, d, noMeio);
    return e.map((q, i) => ({ q, p: fundo(corpo, q[0], q[1], prof(c[i]![1]) * k) }));
  };
  const linhasDoAnel = m.leve ? [anel(0, 0), anel(-0.006, 1)] : [anel(0, 0), anel(-0.002, 0.12), anel(-0.006, 0.7), anel(-0.013, 1)];
  // a emenda do meio fica aberta: o outro lado do carro completa
  const inicio = c.findIndex((q, i) => Math.abs(q[0] - S_FIM) < 1e-6 && Math.abs(c[(i + 1) % n]![0] - S_FIM) < 1e-6);
  const ordem = Array.from({ length: n }, (_, i) => (inicio + 1 + i) % n);
  m.tinta(0);
  m.grade(linhasDoAnel.map((a) => ordem.map((i) => a[i]!.p)), { fora: normalCorpo(S_FIM, cheio), limiar: 55, ao: (i) => [1, 0.95, 0.8, 0.85][i]! });
  const mapa: Mapa = { sinal: corpo.sinal, p: (s, t) => fundo(corpo, s, t, prof(t)) };
  m.painel(mapa, linhasDoAnel[linhasDoAnel.length - 1]!.map((a) => a.q), { us: linhasS(m), vs: faixa(raso, cheio, m.leve ? 2 : 6).slice(1, -1) });
}

/** Refletores vermelhos do para-choque. */
function refletores(m: Malha) {
  const c = arredondar(Rr([[0.448, 0.637], [0.57, 0.636], [0.628, 0.612], [0.668, 0.57], [0.52, 0.57], [0.478, 0.596]]), m.leve ? 0 : 0.007, 2);
  if (!m.leve) {
    m.tinta(T.vazio, 0.3);
    m.beirada(corpo, c, [[0.003, -0.0002], [0, 0.0008], [-0.002, 0.004]], {});
  }
  m.tinta(T.pecaVermelha);
  m.painel(corpo, deslocar(c, -0.001), { us: linhasS(m), vs: [], prof: -0.0022, borda: m.leve ? null : [[0, 0], [0.001, 0.0008], [0.001, 0.004]] });
  if (m.leve) return;
  // sensores de ré
  m.tinta(T.plastico, 0.8);
  for (const [x, y] of [[0.235, 0.672], [0.655, 0.5]] as const) m.com(presoEm(corpo, ...deTras(x, y), -0.001), () => m.tampa(circulo(0.0105, y < Y_CLADDING ? 0.006 : 0.0004, 10), [0, 0, 1]));
}
const Y_CLADDING = 0.56;

/** Aplique prateado de baixo, com a saída dupla do escape do lado direito. */
function aplique(m: Malha) {
  const xs = m.leve ? [-0.6, -0.42, 0, 0.42, 0.6] : [-0.6, -0.5, -0.36, -0.18, 0, 0.18, 0.36, 0.5, 0.6];
  const ponto = (x: number, y: number, h: number): P3 => {
    const q = naTraseira(Math.abs(x), y, -h);
    return [x < 0 ? -q[0] : q[0], q[1], q[2]];
  };
  m.tinta(T.ligaSombra);
  const topo = (x: number) => misturar(0.36, 0.446, 1 - suave((Math.abs(x) - 0.42) / 0.2));
  m.grade(xs.map((x) => [ponto(x, topo(x) + 0.002, 0.003), ponto(x, topo(x), 0.0105), ponto(x, topo(x) - 0.012, 0.0125), ponto(x, 0.352, 0.0125), ponto(x, 0.342, 0.004)]), { fora: [0, 0, -1], limiar: 35 });
  if (m.leve) {
    m.tinta(T.cromado, 0.9);
    const z = naTraseira(0.45, 0.39, 0)[2];
    for (const x of [-0.41, -0.49]) m.com(base([x, 0.388, z], [0, -0.05, -1]), () => { m.tubo([[0, 0, -0.05], [0, 0, 0.012]], 0.036, 9); m.tinta(T.vazio, 0.2); m.tampa(circulo(0.031, 0.013, 6), [0, 0, 1]); m.tinta(T.cromado, 0.9); });
    return;
  }
  // moldura do meio
  m.tinta(T.plasticoGasto);
  m.grade([-0.22, -0.2, 0, 0.2, 0.22].map((x, i) => [ponto(x, i % 4 ? 0.418 : 0.4, 0.0118), ponto(x, i % 4 ? 0.414 : 0.4, 0.0165), ponto(x, 0.356, 0.0165), ponto(x, 0.348, 0.008)]), { fora: [0, 0, -1], limiar: 35 });
  // bocal preto e duas ponteiras cromadas
  const [zc, yc] = [naTraseira(0.45, 0.39, 0)[2], 0.388];
  m.tinta(T.pretoBrilho, 0.7);
  m.com(base([-0.45, yc, zc - 0.005], [0, 0, -1]), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(0.2 * k, 0.1 * k, 0.045 * k, 3).map(([x, y]) => [x, y, z]);
    m.grade([anel(1, -0.012), anel(1, 0.01), anel(0.95, 0.012), anel(0.9, 0.004), anel(0.85, -0.05), anel(0.05, -0.055)], { fechaJ: true, fora: [0, 0, 1], limiar: 40, ao: (i) => [0.6, 1, 1, 0.6, 0.15, 0.1][i]! });
  });
  for (const x of [-0.41, -0.49]) {
    m.com(base([x, yc, zc], [0, -0.05, -1]), () => {
      const n = 16;
      m.tinta(T.cromado, 0.9);
      m.grade([circulo(0.036, -0.06, n), circulo(0.0365, 0.012, n), circulo(0.035, 0.0145, n), circulo(0.0325, 0.013, n), circulo(0.031, -0.01, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
      m.tinta(T.vazio, 0.2);
      m.tampa(circulo(0.0312, -0.012, n), [0, 0, 1]);
    });
  }
}

/** Puxador da tampa: nicho preto com aba na cor do carro. */
function puxadorDaTampa(p: Pecas) {
  const m = p.paleta;
  const [s, t] = deTras(0, 0.795);
  const cunha = (l0: number, l1: number, h: number, z: number, dy = 0): P3[] => arredondar([[-l0, h, 0.012], [l0, h, 0.012], [l1, -h, 0.012], [-l1, -h, 0.012]], 0, m.leve ? 1 : 3).map(([x, y]) => [x, y + dy, z]);
  const b = presoEm(corpo, s, t);
  if (m.leve) {
    m.tinta(T.vazio, 0.4);
    m.com(b, () => m.tampa(cunha(0.1, 0.077, 0.026, 0.002), [0, 0, 1]));
    return;
  }
  p.pintura.tinta(0);
  p.pintura.com(b, () => p.pintura.grade([cunha(0.116, 0.09, 0.037, -0.002), cunha(0.114, 0.088, 0.0355, 0.005), cunha(0.108, 0.082, 0.031, 0.0065), cunha(0.1, 0.077, 0.026, 0.0035), cunha(0.099, 0.0765, 0.0255, -0.004)], { fechaJ: true, fora: [0, 0, 1], limiar: 40 }));
  m.com(b, () => {
    m.tinta(T.vazio, 0.4);
    m.tampa(cunha(0.1, 0.077, 0.026, 0.001), [0, 0, 1]);
    m.tinta(T.plastico);
    m.caixa([0, 0.009, 0.003], [0.15, 0.022, 0.007], 0.003);
  });
}

function luzAlta(p: Pecas) {
  const xs = p.paleta.leve ? [-0.17, 0, 0.17] : [-0.17, -0.12, -0.06, 0, 0.06, 0.12, 0.17];
  p.freio.grade(
    xs.map((x) => {
      const q = pontaAerofolio(Math.abs(x) / 0.6);
      return [[-0.0145, 0.0062], [-0.0165, 0.0035], [-0.0245, 0.011], [-0.026, 0.017]].map(([dy, dz]): P3 => [x, q[1] + dy!, q[2] + dz!]);
    }),
    { fora: [0, 0, -1], limiar: 80, uv: (i, j) => [i * 1.5, j * 0.3] },
  );
}

function placas(p: Pecas) {
  const m = p.paleta;
  const poe = (c: P3, n: P3) => {
    const b = base(c, n);
    m.tinta(T.plastico);
    m.com(b, () => m.caixa([0, 0, -0.004], [0.408, 0.138, 0.007], 0.002));
    p.placas.com(b, () => p.placas.retangulo([0, 0, 0.0008], 0.4, 0.13, [0, 0, 0], JANELA.placa));
  };
  poe([0, 0.572, 2.2245], [0, 0.03, 1]);
  m.tinta(T.plastico, 0.6);
  m.caixa([0, 0.565, 2.195], [0.34, 0.1, 0.05], 0.008);
  const n = normalCorpo(...deTras(0, 1.02));
  poe(naTraseira(0, 1.02, 0.007), n);
  if (m.leve) return;
  // luz de placa e lente da câmera embaixo do beiço
  m.tinta(T.vazio, 0.4);
  const q = naTraseira(0, 1.108, 0.014);
  m.caixa(q, [0.05, 0.014, 0.022], 0.005);
}

/** Portinhola do combustível: só no lado direito. */
function portinhola(p: Pecas) {
  const [s, t] = lado(-1.5, 1.015);
  const c = arredondar([[s - 0.075, t - 0.068], [s + 0.075, t - 0.068], [s + 0.08, t + 0.072], [s - 0.07, t + 0.072]].map((q) => [...q, 0.035]), 0, p.paleta.leve ? 2 : 4);
  const espelho = new Matrix4().makeScale(-1, 1, 1);
  p.paleta.com(espelho, () => {
    p.paleta.tinta(T.vazio, 0.1);
    p.paleta.beirada(corpo, c, [[0.0005, -0.0003], [-0.003, -0.0003]], {});
  });
  p.pintura.tinta(0);
  p.pintura.com(espelho, () => p.pintura.painel(corpo, deslocar(c, -0.0025), { us: [s - 0.04, s, s + 0.04], vs: T_LADO, prof: -0.0011, borda: p.paleta.leve ? null : [[0, 0], [0.0014, 0.0004], [0.0024, 0.0016]] }));
}

// ------------------------------------------------------------ lateral

/** Maçaneta de alça na cor do carro, com a concha dos dedos atrás. */
function macaneta(p: Pecas, z: number, y: number) {
  const m = p.pintura;
  const [s, t] = lado(z, y);
  m.com(presoEm(corpo, s, t, 0.002), () => {
    const seg = 12;
    m.tinta(0, 0.4);
    const anel = (k: number, d: number): P3[] => faixa(0, 1, seg).slice(0, seg).map((q) => [0.07 * k * Math.cos(q * 2 * Math.PI) + 0.004, 0.031 * k * Math.sin(q * 2 * Math.PI) - 0.004, d]);
    if (!m.leve) m.grade([anel(1.04, 0.0025), anel(1, 0.0035), anel(0.9, 0.0032), anel(0.02, 0.003)], { fechaJ: true, fora: [0, 0, 1], limiar: 80, ao: (i) => [1, 0.9, 0.4, 0.25][i]! });
    m.tinta(0, 1);
    // alça que sobe um pouco para trás, como a linha da cintura
    const secao = (x: number, h: number, e: number, d: number): P3[] => retArredondado(1, 1, m.leve ? 0 : 0.4, 2).map(([a, c]) => [x, c * h + 0.002 - x * 0.05, d + a * e]);
    const l = [secao(-0.134, 0.018, 0.009, 0.006), secao(-0.1, 0.029, 0.019, 0.014), secao(-0.035, 0.028, 0.014, 0.024), secao(0.04, 0.028, 0.014, 0.0245), secao(0.092, 0.029, 0.019, 0.016), secao(0.124, 0.027, 0.017, 0.009), secao(0.131, 0.015, 0.008, 0.004)];
    m.loft(m.leve ? [l[0]!, l[1]!, l[4]!, l[6]!] : l, 50);
  });
}

/** Barra longitudinal do teto, presa em dois pés. */
function rack(m: Malha) {
  const zs = m.leve ? [0.21, 0.12, -0.1, -0.5, -0.95, -1.34, -1.43] : [0.215, 0.19, 0.13, 0.0, -0.25, -0.5, -0.75, -1.0, -1.2, -1.34, -1.41, -1.435];
  m.tinta(T.pretoBrilho);
  const e = (z: number): P3 => {
    const w = (0.302 - z) / (0.302 + 1.49);
    return teto.p(0.945, Math.max(0.02, Math.min(1, w)));
  };
  m.loft(
    zs.map((z) => {
      const q = e(z);
      const k = suave((0.215 - z) / 0.14 + 0.05) * suave((z + 1.435) / 0.13 + 0.05);
      const h = 0.004 + 0.034 * k;
      return ([[-0.011, -0.012], [0.011, -0.014], [0.0125, h * 0.55], [0.0085, h - 0.001], [-0.0045, h], [-0.0105, h * 0.7]] as P2[]).map(([x, y]): P3 => [q[0] + x, q[1] + y, z]);
    }),
    45,
  );
}

// ------------------------------------------------------------ espelhos externos

/** Concha preta e larga, com repetidor e pé na base da coluna. */
export function espelhoExterno(p: Pecas, l: 1 | -1, pose: PoseEspelho) {
  const c = pose.centro;
  const m = p.paleta;
  const LL = pose.largura + 0.022;
  const A = pose.altura + 0.022;
  const seg = m.leve ? 1 : 4;
  m.com(base(c, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(LL * k, A * k, pose.raio * 1.16 * k, seg).map(([a, b]) => [a, b, z]);
    m.tinta(T.plastico);
    m.grade([anel(0.9, -0.012), anel(0.92, 0.0045), anel(0.965, 0.006), anel(1.0, 0.002), anel(1.0, -0.012)], { fechaJ: true, fora: [0, 0, 1], limiar: 50 });
    m.tampa(anel(0.95, -0.013), [0, 0, 1]);
  });
  const x = Math.abs(c[0]);
  const espelho = new Matrix4().makeScale(l, 1, 1);
  const secao = (dz: number, kl: number, ka: number, dx: number, dy: number, r: number): P3[] => {
    const inc = pose.normal[0] * l;
    const nz = Math.abs(pose.normal[2]);
    return retArredondado(LL * kl, A * ka, r, seg + 1).map(([a, b]) => [x - a + dx, c[1] + b + dy, c[2] + dz + (b * pose.normal[1] - a * inc) / nz]);
  };
  m.com(espelho, () => {
    m.tinta(T.pretoBrilho);
    const s = [secao(0.002, 1.005, 1.005, 0, 0, 0.048), secao(0.012, 1.035, 1.035, 0, 0, 0.05), secao(0.05, 1.02, 1.02, -0.003, 0.0, 0.052), secao(0.09, 0.93, 0.92, -0.009, -0.002, 0.05), secao(0.12, 0.76, 0.72, -0.017, -0.006, 0.042), secao(0.141, 0.5, 0.46, -0.025, -0.01, 0.028), secao(0.149, 0.2, 0.18, -0.03, -0.012, 0.011), secao(0.151, 0.02, 0.02, -0.031, -0.0125, 0.001)];
    m.loft(m.leve ? [s[1]!, s[3]!, s[5]!, s[7]!] : s, 60);
    // pé: nasce na porta, na base da coluna, e entra na concha por baixo
    const pe = noLado(0.665, 1.085);
    const topo: P3 = [x - 0.05, c[1] - A * 0.42, c[2] + 0.075];
    m.loft(
      ([[-0.08, 0.15, 0.05], [0.25, 0.125, 0.045], [0.65, 0.1, 0.04], [1, 0.09, 0.04]] as const).map(([k, d, e]) => {
        const q = misturar3(pe, topo, k);
        const g = misturar(0.5, 1.2, Math.max(0, k));
        return retArredondado(d, e, 0.018, m.leve ? 1 : 3).map(([a, b]): P3 => [q[0] - b * Math.sin(g), q[1] + b * Math.cos(g), q[2] + a]);
      }),
      50,
      false,
    );
  });
}

/** Retrovisor de dentro: concha fina, pé e a caixa da câmera no alto do para-brisa. */
export function conchaInterna(m: Malha, pose: PoseEspelho) {
  m.tinta(T.plastico, 0.7);
  const L0 = pose.largura + 0.012;
  const A = pose.altura + 0.012;
  const seg = m.leve ? 1 : 4;
  m.com(base(pose.centro, pose.normal), () => {
    const anel = (k: number, z: number): P3[] => retArredondado(L0 * misturar(1, k, 0.25), A * k, 0.024 * k, seg).map(([a, b]) => [a, b, z]);
    m.grade([anel(0.86, -0.0008), anel(0.9, 0.003), anel(1, 0.001), anel(1, -0.01), anel(0.85, -0.021), anel(0.4, -0.027), anel(0.03, -0.028)], { fechaJ: true, fora: [0, 0, -1], limiar: 55 });
  });
  const c = pose.centro;
  const v = parabrisa.p(0, 0.9);
  m.tubo([[c[0], c[1] + 0.005, c[2] + 0.024], [0, v[1] - 0.045, v[2] - 0.03], [0, v[1] - 0.016, v[2] - 0.02]], 0.01, 8);
  if (!m.leve) m.caixa([0, v[1] - 0.01, v[2] - 0.022], [0.1, 0.035, 0.09], 0.012, [0.52, 0, 0]);
}

// ------------------------------------------------------------ limpadores e antena

function limpadores(m: Malha) {
  const sobre = (mapa: Mapa, a: number, v: number): P3 => soma(mapa.p(a, v), normalDe(mapa, a, v), 0.003);
  if (!m.leve) {
    for (const [a0, larg] of [[0.9, 0.88], [-0.04, 0.72]] as const) {
      const linha = faixa(0, 1, 6).map((k) => sobre(parabrisa, a0 - larg * k * 0.92, 0.034));
      const e = parabrisa.p(a0 - larg, 0.004);
      braco(m, [e[0], e[1] - 0.004, e[2] + 0.01], linha, normalDe(parabrisa, a0 - larg, 0.02));
    }
  }
  const y = (k: number) => misturar(1.262, 1.292, k);
  const linha = faixa(0, 1, m.leve ? 2 : 5).map((k): P3 => soma(corpo.p(2 * S_FIM - deTras(misturar(0.0, 0.36, k), y(k))[0], y(k)), normalCorpo(S_FIM, y(k)), 0.004));
  if (m.leve) {
    m.tinta(T.acoPreto);
    m.tubo(linha, 0.006, 4);
  } else braco(m, naTraseira(0, 1.235, 0), linha, normalCorpo(...deTras(0, 1.24)));
}

/** Haste curta no fim do teto. */
function antena(m: Malha) {
  const z = -1.42;
  const b: P3 = [0, alturaTeto(z), z];
  m.tinta(T.plastico);
  if (!m.leve) m.com(base(b, [0, 1, -0.12]), () => m.loft([[0.026, -0.004, 0.0], [0.023, 0.004, 0.0], [0.014, 0.014, -0.006], [0.006, 0.022, -0.012]].map(([r, h, d]) => circulo(r!, h!, 12).map(([x, y, q]): P3 => [x * 0.6, y + d!, q])), 60));
  m.tubo([soma(b, [0, 0.012, -0.01]), soma(b, [0, 0.1, -0.065]), soma(b, [0, 0.185, -0.12])], (i) => [0.0045, 0.0036, 0.003][i]!, m.leve ? 4 : 6, { tampa: true });
}

// ------------------------------------------------------------ caixas de roda e fundo

/** Caixa de roda que segue o vão, que aqui não é redondo. */
function caixaDeRoda(m: Malha, c: Caixa, xDentro: number) {
  const gs = faixa(-14, c === CAIXA_D ? 190 : 186, m.leve ? 11 : 14);
  const secao = (x: number, mais: number) =>
    gs.map((g): P3 => {
      const [z, y] = naCaixa(c, c.vao, g, mais);
      return [Math.min(x, noLado(z, y)[0] - 0.012), y, z];
    });
  m.tinta(T.vazio, 0.16);
  const fecho = gs.map((): P3 => [xDentro - 0.001, 0.36, c.eixo]);
  m.grade(m.leve ? [secao(0.9, 0.013), secao(xDentro, 0.013), fecho] : [secao(0.9, 0.013), secao(0.78, 0.016), secao(xDentro + 0.02, 0.016), secao(xDentro, -0.004), fecho], { fora: [0.2, -1, 0], limiar: 40 });
}

function fundoDoCarro(m: Malha) {
  const cx = (c: P3, t: P3, r = 0, rot?: [number, number, number]) => m.caixa(c, t, r, rot);
  m.tinta(T.vazio, 0.25);
  cx([0, 0.25, -0.02], [1.6, 0.03, 1.66]);
  cx([0, 0.3, -1.45], [1.06, 0.03, 0.96]);
  cx([0, 0.262, 1.5], [0.88, 0.03, 1.34]);
  // fecho escuro atrás dos para-choques
  m.tinta(T.vazio, 0.1);
  cx([0, 0.55, 2.02], [1.0, 0.6, 0.04]);
  cx([0, 0.5, -1.94], [1.1, 0.4, 0.04]);
  if (m.leve) return;
  for (const x of [-1, 1]) cx([x * 0.63, 0.55, 1.9], [0.32, 0.56, 0.03], 0, [0, x * 0.75, 0]);
  m.tinta(T.vazio, 0.25);
  for (const x of [-0.5, 0.5]) cx([x, 0.23, 0], [0.09, 0.04, 1.6]);
  m.tinta(T.acoPreto, 0.4);
  cx([0, 0.245, 1.32], [0.74, 0.06, 0.16]);
  cx([0, 0.27, 1.12], [0.42, 0.1, 0.42], 0.04);
  for (const x of [-1, 1]) {
    cx([x * 0.52, 0.27, 1.31], [0.4, 0.03, 0.08], 0, [0, 0, x * -0.08]);
    m.tubo([[x * 0.2, 0.34, 1.318], [x * 0.66, 0.347, 1.318]], 0.014, 6);
    cx([x * 0.5, 0.3, -1.3], [0.44, 0.04, 0.07], 0, [0, 0, x * 0.06]);
    m.tubo([[x * 0.56, 0.33, -1.36], [x * 0.54, 0.62, -1.36]], 0.03, 8);
  }
  cx([0, 0.3, -1.25], [0.72, 0.08, 0.34], 0.03);
  cx([0.1, 0.262, -0.86], [0.92, 0.1, 0.34], 0.03);
  // escapamento: cano e silencioso atravessado
  m.tinta(T.metalEscapamento, 0.5);
  m.tubo([[-0.1, 0.24, 1.05], [-0.14, 0.225, 0.6], [-0.14, 0.225, -0.7], [-0.3, 0.24, -1.0], [-0.32, 0.28, -1.5], [-0.3, 0.3, -1.72]], 0.022, 7);
  cx([-0.1, 0.32, -1.78], [0.62, 0.13, 0.2], 0.05);
  m.tubo([[-0.38, 0.33, -1.82], [-0.45, 0.37, -1.96], [-0.45, 0.386, -2.06]], 0.024, 8);
}

