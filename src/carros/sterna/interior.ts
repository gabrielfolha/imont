/** Cabine: painel em onda, cinco saídas de ar redondas, tela solta no meio, console em cascata e bancos de concha. */
import { Euler, Matrix4 } from 'three';
import { almofada } from '../comum/cabine';
import type { SecaoAlmofada } from '../comum/cabine';
import { ambos, circulo } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { arredondar, deslocar, faixa, fundo, limitar, linhas, misturar, misturar3, normalDe, normalizar, retArredondado, soma, suave } from '../comum/malha';
import type { Malha, P2, P3 } from '../comum/malha';
import { presoEm } from '../comum/lataria';
import { T } from '../comum/materiais';
import type { PainelVivo } from '../comum/montagem';
import { contorno, pontilhar, vaoTras } from './carroceria';
import { andorinha } from './detalhes';
import { baseVidro, calha, corpo, lado, noLado, parabrisa, teto, vigia } from './forma';
import { criarPainelVivo, JANELAS } from './mostradores';

export const X_MOTORISTA = 0.37;
export const EIXO_VOLANTE: P3 = [X_MOTORISTA, 0.826, 0.3];
export const INCLINACAO_VOLANTE = 0.4;

const sZ = (zs: number[]) => zs.map((z) => lado(z, 0.7)[0]);
const giro = (rx: number, c: P3, ry = 0) => new Matrix4().makeRotationFromEuler(new Euler(rx, ry, 0, 'YXZ')).setPosition(c[0], c[1], c[2]);
const DE_COSTAS = new Matrix4().makeRotationY(Math.PI);
/** Plano virado para o motorista: X local para a direita dele, Z local para ele. */
const virado = (rx: number, c: P3, ry = 0) => giro(rx, c, ry).multiply(DE_COSTAS);

const QUADRO = { onde: virado(0.42, [X_MOTORISTA, 0.806, 0.628]), lado: 0.1, raio: 0.063, l: 0.072, a: 0.096 };
export const painelVivo = (): PainelVivo => criarPainelVivo(QUADRO.onde, QUADRO.lado, QUADRO.raio * 0.96, QUADRO.l, QUADRO.a);

/** Cabine do carro parado: o que se vê de fora, por trás do vidro escuro. */
function cabineLeve(p: Pecas) {
  const m = p.paleta;
  ambos(p, () => {
    forros(m);
    // porta e lateral até o assoalho
    m.tinta(T.plasticoGasto, 0.5);
    m.grade([0.74, 0, -0.7, -1.4].map((z): P3[] => [[0.7, 0.25, z], [Math.min(0.8, noLado(z, 0.92)[0] - 0.05), 0.92, z], fundo(corpo, ...lado(z, baseVidro.em(z) + 0.012), 0.012)]), { fora: [-1, 0, 0], limiar: 70 });
    m.tinta(T.tecidoEscuroLado, 0.7);
    const bloco = (c: P3, l: number, h: number, e: number, inc: number, topo = 0.8) => {
      const anel = (k: number, larg: number, esp: number): P3[] => ([[-1, 0], [-0.8, 1], [0.8, 1], [1, 0], [0.8, -0.6], [-0.8, -0.6]] as P2[]).map(([a, b]) => [c[0] + a * larg * 0.5, c[1] + k * h * Math.cos(inc) + b * esp * Math.sin(inc), c[2] - k * h * Math.sin(inc) + b * esp * Math.cos(inc)]);
      m.loft([anel(0, l, e), anel(0.7, l, e), anel(1, l * topo, e * 0.7)], 50);
    };
    bloco([X_MOTORISTA, 0.38, -0.38], 0.52, 0.6, 0.07, 0.38, 0.62);
    bloco([X_MOTORISTA, 0.92, -0.6], 0.29, 0.24, 0.05, 0.38);
    bloco([0.305, 0.42, -1.06], 0.5, 0.6, 0.06, 0.46, 0.5);
    m.caixa([X_MOTORISTA, 0.38, -0.14], [0.52, 0.15, 0.54], 0);
    m.caixa([0.305, 0.4, -0.88], [0.5, 0.16, 0.42], 0);
    // tampão atrás do banco
    m.tinta(T.carpete, 0.75);
    m.grade([[-1.24, 0.6, 0.915], [-1.6, 0.56, 0.94], [-1.97, 0.4, 0.985]].map(([z, l, y]): P3[] => [[0, y!, z!], [l!, y!, z!]]), { fora: [0, 1, 0] });
  });
  const as = [-1, -0.5, 0, 0.5, 1];
  m.tinta(COR_FORRO, 0.8);
  m.grade([0.015, 0.3, 0.7, 0.985].map((w) => as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.03))), { fora: [0, -1, 0], limiar: 60 });
  m.tinta(T.painelMedio, 0.7);
  m.grade([-PONTA_PAINEL, -0.45, 0, 0.45, PONTA_PAINEL].map((x) => perfilPainel(x).filter((_, i) => i % 4 === 0)), { fora: [0, 0.5, -1], limiar: 40 });
  m.tinta(T.vazio, 0.3);
  m.caixa([0, 0.952, 0.57], [0.219, 0.137, 0.012], 0);
  m.tinta(T.painelMedio, 0.5);
  m.caixa([0, 0.42, 0], [0.21, 0.28, 1.0], 0);
  m.tinta(T.carpete, 0.28);
  m.grade([0.98, -1.3].map((z): P3[] => [[-0.62, 0.226, z], [0.62, 0.226, z]]), { fora: [0, 1, 0] });
}

export function construirInterior(p: Pecas) {
  const m = p.paleta;
  if (m.leve) return cabineLeve(p);
  ambos(p, (l) => {
    forros(m);
    portas(m);
    lateralDeTras(m);
    bancoDianteiro(m);
    bancoDeTras(m);
    paredeDosPes(m);
    if (l === 1) cinto(m);
  });
  tetoInterno(m);
  painel(m);
  assoalho(m);
  console_(p);
  quadro(p);
  miolo(p);
  coluna(m);
  pedais(m);
}

// ------------------------------------------------------------ forros

const FORRO = 0.032;
const COR_FORRO = T.tecidoEscuroLado;
function forros(m: Malha) {
  const S = linhas(sZ([0.65, 0.45, 0.2, -0.1, -0.4, -0.7, -1.0, -1.3, -1.6]));
  const v = contorno(m.leve).vidros;
  const us = m.leve ? S.filter((_, i) => i % 4 === 2) : S;
  const vs = m.leve ? [1.18] : [1.06, 1.14, 1.22, 1.3];
  const vaos = [v.frente, v.tras].map((c) => pontilhar(m, corpo, deslocar(c, 0.006), us, vs).c);
  m.tinta(COR_FORRO, 0.8);
  const alto: P2[] = [
    ...faixa(0.74, -1.36, m.leve ? 4 : 12).map((z) => lado(z, baseVidro.em(z) - 0.006)), lado(-1.55, 1.03), lado(-1.73, 1.02),
    ...faixa(-1.73, 0.74, m.leve ? 6 : 18).map((z) => lado(z, calha.em(z) - 0.006)),
  ];
  m.painel(corpo, alto, { us, vs, prof: FORRO, avesso: true, furos: vaos });
  if (m.leve) return;
  for (const c of vaos) m.beirada(corpo, c, [[0.0145, 0.0055], [0.0125, 0.011], [0.0015, 0.024], [0, FORRO]], { paraDentro: true, escurecer: false });
  // alça no teto
  m.tinta(COR_FORRO, 0.6);
  const q = (z: number, d: number) => fundo(corpo, ...lado(z, calha.em(z) - 0.04), FORRO + d);
  m.tubo([q(-0.3, 0), q(-0.312, 0.024), q(-0.44, 0.024), q(-0.452, 0)], 0.007, 6);
}

const P = 0.05;
const alto = (z: number) => baseVidro.em(z) - 0.02;
function portas(m: Malha) {
  const S = sZ([0.6, 0.4, 0.2, 0, -0.2, -0.4]);
  const VS = [0.45, 0.65, 0.8, 0.88];
  const Z = (l: readonly (readonly number[])[]) => arredondar(l.map(([z, y, r]) => [...lado(z!, y!), r ?? 0.006]), 0, 3);
  m.tinta(T.painelMedio, 0.8);
  // folha de cima em couro preto, folha de baixo com uma onda que sobe para a frente
  const onda: P2[] = [[-0.6, 0.745], [-0.3, 0.75], [0, 0.765], [0.25, 0.79], [0.45, 0.81], [0.7, 0.815]];
  m.painel(corpo, [...onda.map(([z, y]) => lado(z, y)), ...faixa(0.7, -0.6, 6).map((z) => lado(z, alto(z)))], { us: S, vs: VS, prof: P + 0.008, avesso: true });
  m.tinta(T.plasticoGasto, 0.7);
  m.painel(corpo, [lado(-0.6, 0.24), lado(0.72, 0.24), ...[...onda].reverse().map(([z, y]) => lado(z, y + 0.008))], { us: S, vs: VS, prof: P, avesso: true });
  // peitoril arredondado entre o forro e o vidro
  m.tinta(T.painelMedio, 0.85);
  m.grade(
    faixa(0.72, -1.33, 14).map((z) => {
      const y = baseVidro.em(z);
      return ([[P + 0.008, y - 0.024], [P + 0.006, y - 0.004], [P - 0.004, y + 0.007], [P - 0.016, y + 0.011], [0.01, y + 0.0115]] as P2[]).map(([d, t]) => fundo(corpo, ...lado(z, t), d));
    }),
    { fora: [-0.3, 1, 0], limiar: 60 },
  );
  const preso = (z: number, y: number, fazer: () => void, d = P + 0.008) => m.com(presoEm(corpo, ...lado(z, y), d).multiply(new Matrix4().makeScale(1, 1, -1)), fazer);
  // lâmina acetinada: larga na frente, em volta do alto-falante, e afina para trás
  m.tinta(T.calota, 0.8);
  m.painel(corpo, Z([[0.66, 0.9, 0.02], [0.4, 0.912], [0.12, 0.9], [-0.1, 0.873], [-0.22, 0.84, 0.004], [-0.06, 0.826], [0.16, 0.812], [0.38, 0.806], [0.6, 0.812, 0.03], [0.672, 0.85, 0.03]]), { us: S, vs: VS, prof: P + 0.013, avesso: true, borda: [[0, 0], [0.002, -0.0005], [0.003, -0.008]] });
  preso(0.53, 0.858, () => {
    m.tinta(T.ligaDiamante, 0.9);
    m.grade([circulo(0.047, 0.004, 18), circulo(0.046, 0.0105, 18), circulo(0.041, 0.0115, 18), circulo(0.039, 0.007, 18)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    m.tinta(T.plastico, 0.5);
    m.grade([circulo(0.039, 0.007, 18), circulo(0.02, 0.0098, 18), circulo(0.002, 0.0105, 18)], { fechaJ: true, fora: [0, 0, 1], limiar: 60 });
  });
  // comandos do banco na lâmina
  preso(0.3, 0.862, () => {
    m.tinta(T.ligaDiamante, 0.9);
    m.caixa([0, 0.008, 0.009], [0.06, 0.013, 0.008], 0.003);
    m.caixa([-0.05, 0.002, 0.009], [0.012, 0.036, 0.008], 0.003, [0, 0, 0.2]);
  });
  // concha e puxador da porta
  preso(0.2, 0.745, () => {
    m.tinta(T.vazio, 0.35);
    m.caixa([0, 0, 0.002], [0.15, 0.046, 0.006], 0.003);
    m.tinta(T.ligaDiamante, 0.9);
    m.caixa([0.006, 0.004, 0.013], [0.11, 0.015, 0.008], 0.004, [0, -0.08, -0.12]);
  });
  // apoio de braço que nasce da onda
  preso(-0.12, 0.665, () => {
    m.tinta(T.plasticoGasto, 0.85);
    m.caixa([-0.06, 0, 0.026], [0.6, 0.056, 0.07], 0.022, [0, 0, 0.05]);
    m.tinta(T.vazio, 0.25);
    m.caixa([0.02, 0.0305, 0.03], [0.13, 0.004, 0.03], 0.001, [0, 0, 0.05]);
  });
  preso(0.22, 0.688, () => {
    m.tinta(T.pretoBrilho, 0.9);
    m.caixa([0, 0, 0.036], [0.11, 0.012, 0.044], 0.004, [0, 0, 0.05]);
    m.tinta(T.ligaDiamante, 0.9);
    for (const k of [-0.022, 0.022]) m.caixa([k, 0.0075, 0.038], [0.028, 0.005, 0.02], 0.0015, [0, 0, 0.05]);
  });
  // bolsa da porta
  preso(0.05, 0.37, () => {
    m.tinta(T.painelMedio, 0.6);
    m.caixa([0, 0, 0.014], [0.76, 0.13, 0.036], 0.014);
    m.tinta(T.vazio, 0.15);
    m.caixa([0, 0.06, 0.017], [0.7, 0.012, 0.022], 0.003);
  });
}

/** Lateral do banco de trás: fecha da porta até a caixa de roda, com apoio de braço. */
function lateralDeTras(m: Malha) {
  m.tinta(T.plasticoGasto, 0.6);
  const lim = (z: number) => misturar(0.8, 0.575, suave((-0.66 - z) / 0.36));
  m.grade(
    [-0.585, -0.72, -0.85, -1.0, -1.15, -1.36].map((z) =>
      ([[0.24, 0], [0.52, 0], [0.585, 0.035], [0.64, 0.045], [0.655, 0.0], [0.82, -0.01], [0.93, -0.03]] as P2[]).map(([y, d]): P3 => [Math.min(noLado(z, y)[0] - P - 0.004, lim(z) + (y > 0.8 ? 0.06 : 0)) - d * suave((-0.6 - z) / 0.1), y, z]).concat([[noLado(z, baseVidro.em(z) - 0.012)[0] - P - 0.004, baseVidro.em(z) - 0.012, z]]),
    ),
    { fora: [-1, 0.2, 0], limiar: 45 },
  );
}

function cinto(m: Malha) {
  m.tinta(T.plastico, 0.6);
  const topo = fundo(corpo, ...lado(-0.6, 1.13), FORRO + 0.008);
  m.caixa(topo, [0.018, 0.055, 0.036], 0.006);
  m.tinta(T.carpete, 0.9);
  const pe = fundo(corpo, ...lado(-0.6, 0.36), 0.075);
  m.grade([soma(topo, [-0.012, 0, 0]), misturar3(topo, pe, 0.5), pe].map((q) => [soma(q, [-0.006, 0, 0.023]), soma(q, [-0.006, 0, -0.023])]), { fora: [-1, 0, 0] });
}

const inteiro = (metade: P2[]) => [...metade, ...[...metade].reverse().map(([a, v]): P2 => [-a, v])];
function tetoInterno(m: Malha) {
  m.tinta(COR_FORRO, 0.8);
  const as = [-1, -0.92, -0.75, -0.45, 0, 0.45, 0.75, 0.92, 1];
  const ws = [0.015, 0.08, 0.22, 0.42, 0.62, 0.82, 0.985];
  m.grade(
    ws.map((w) => {
      const q = as.map((a) => soma(teto.p(a, w), normalDe(teto, a, w), -0.026));
      const z = limitar(q[0]![2], -1.7, 0.14);
      const b = fundo(corpo, ...lado(z, calha.em(z) - 0.03), FORRO - 0.003);
      return [[-b[0], b[1], q[0]![2]] as P3, ...q, [b[0], b[1], q[0]![2]] as P3];
    }),
    { fora: [0, -1, 0], limiar: 60 },
  );
  const pb = arredondar([[0.001, 0.0], [0.966, 0.02, 0.04], [0.966, 0.5], [0.966, 0.962, 0.05], [0.5, 0.966], [0.001, 0.966]], 0, 4);
  m.beirada(parabrisa, inteiro(pb), [[0, 0.0065], [0.006, 0.013], [0.024, 0.024], [0.055, 0.033], [0.1, 0.028]], { avesso: true, escurecer: false });
  m.beirada(vigia, deslocar(vaoTras(), 0.004), [[0, 0.0065], [0.005, 0.014], [0.02, 0.022], [0.05, 0.028]], { avesso: true, escurecer: false });
  // para-sóis dobrados contra o teto
  m.tinta(COR_FORRO, 1);
  for (const x of [-0.27, 0.27]) {
    const f = teto.p(x / 0.55, 0.07);
    m.caixa([x, f[1] - 0.043, f[2] - 0.02], [0.32, 0.014, 0.12], 0.006, [-0.3, 0, x > 0 ? -0.04 : 0.04]);
  }
  // console do teto com luzes
  const c = teto.p(0, 0.15);
  m.tinta(T.plasticoGasto, 0.8);
  m.caixa([0, c[1] - 0.034, c[2]], [0.16, 0.016, 0.13], 0.006, [-0.16, 0, 0]);
  m.tinta(T.brancoFosco, 0.7);
  for (const x of [-0.045, 0.045]) m.caixa([x, c[1] - 0.042, c[2] - 0.01], [0.036, 0.005, 0.045], 0.002, [-0.16, 0, 0]);
}

// ------------------------------------------------------------ painel

const PONTA_PAINEL = 0.825;
/** Vão do quadro de instrumentos: ali o rosto do painel recua para trás do volante. */
const vaoQuadro = (x: number) => suave((0.19 - Math.abs(x - X_MOTORISTA)) / 0.018);
const ROSTO: P2[] = [[0.8, 0.942], [0.7, 0.937], [0.625, 0.925], [0.578, 0.905], [0.554, 0.876], [0.55, 0.842], [0.562, 0.808], [0.588, 0.783], [0.6, 0.755], [0.612, 0.69], [0.64, 0.6], [0.74, 0.5]];
function perfilPainel(x: number): P3[] {
  const f = limitar(Math.abs(x) / PONTA_PAINEL);
  const w = parabrisa.p(f * 0.98, 0.012);
  const k = vaoQuadro(x);
  const canto = 0.05 * f ** 5;
  return [[w[2] - 0.012, w[1] - 0.012] as P2, ...ROSTO].map(([z, y], i): P3 => {
    const zz = (i < 3 ? z : z + canto) + (i >= 4 && y > 0.77 ? k * Math.max(0, 0.69 - z) : 0);
    const parede = noLado(Math.min(zz, 0.98), Math.min(y, 0.93))[0] - 0.03;
    return [limitar(x, -parede, parede), y, zz];
  });
}
/** Ponto do rosto do painel numa altura, saltado para fora. */
function noRosto(x: number, y: number, salto: number): P3 {
  const l = perfilPainel(x);
  for (let i = 1; i < l.length - 1; i++) {
    const [a, b] = [l[i]!, l[i + 1]!];
    if (y <= a[1] && y >= b[1]) {
      const q = misturar3(a, b, (a[1] - y) / (a[1] - b[1]));
      const d = normalizar([0, b[2] - a[2], b[1] - a[1]]);
      return soma(q, d, salto);
    }
  }
  return l[1]!;
}

function painel(m: Malha) {
  const xs = [-PONTA_PAINEL, -0.79, -0.7, -0.55, -0.35, -0.2, -0.1, 0.02, 0.1, 0.18, 0.189, 0.198, 0.29, 0.45, 0.542, 0.551, 0.56, 0.7, 0.79, PONTA_PAINEL];
  m.tinta(T.painelMedio, 0.8);
  m.grade(xs.map(perfilPainel), { fora: [0, 0.5, -1], limiar: 40, ao: (_i, j) => [0.6, 0.75, 0.85, 0.9, 0.92, 0.9, 0.85, 0.72, 0.5, 0.35, 0.3, 0.18, 0.08][j]! });
  // lâmina acetinada do lado do passageiro
  m.tinta(T.calota, 0.8);
  const lamina: [number, number, number][] = [[-0.12, 0.868, 0.878], [-0.22, 0.861, 0.884], [-0.36, 0.852, 0.889], [-0.5, 0.846, 0.89], [-0.6, 0.846, 0.884], [-0.645, 0.852, 0.872]];
  m.grade(lamina.map(([x, y0, y1]) => [noRosto(x, y1 + 0.001, -0.002), noRosto(x, y1, 0.006), noRosto(x, (y0 + y1) / 2, 0.0085), noRosto(x, y0, 0.006), noRosto(x, y0 - 0.001, -0.002)]), { fora: [0, 0.3, -1], limiar: 40 });
  // porta-luvas
  m.tinta(T.vazio, 0.3);
  m.tubo([[-0.2, 0.758, 0.596], [-0.66, 0.758, 0.612]], 0.0016, 4);
  m.tinta(T.ligaDiamante, 0.8);
  m.caixa([-0.43, 0.735, 0.597], [0.075, 0.012, 0.008], 0.003);
  // joelheira e comando dos faróis
  m.tinta(T.plasticoGasto, 0.55);
  m.caixa([X_MOTORISTA + 0.01, 0.69, 0.608], [0.44, 0.14, 0.03], 0.012, [0.12, 0, 0]);
  // saídas de ar das pontas
  bocal(m, [0.69, 0.846, 0.562], 0.044, 0.2, -0.12);
  bocal(m, [-0.69, 0.846, 0.562], 0.044, 0.2, 0.12);
}

/** Saída de ar redonda: aro cromado, poço escuro, aletas e botão no meio. */
function bocal(m: Malha, c: P3, r: number, rx: number, ry = 0) {
  m.com(virado(rx, c, ry), () => {
    const n = 16;
    m.tinta(T.ligaDiamante, 0.95);
    m.grade([circulo(r * 1.14, -0.016, n), circulo(r * 1.14, 0.007, n), circulo(r * 1.08, 0.0115, n), circulo(r * 0.98, 0.0095, n), circulo(r * 0.94, 0.002, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
    m.tinta(T.vazio, 0.4);
    m.grade([circulo(r * 0.94, 0.002, n), circulo(r * 0.9, -0.02, n)], { fechaJ: true, fora: [0, 0, 1], limiar: 60 });
    m.tinta(T.plastico, 0.95);
    for (const k of [-0.5, 0, 0.5]) {
      const x = r * Math.sqrt(0.86 - k * k);
      m.grade([-x, x].map((q): P3[] => [[q, r * k + 0.0045, -0.012], [q, r * k + 0.0016, 0.003], [q, r * k - 0.0016, 0.003], [q, r * k - 0.0045, -0.012]]), { fora: [0, 0, 1], limiar: 40 });
    }
    m.caixa([0, 0, -0.003], [0.005, r * 1.75, 0.012], 0);
    m.tinta(T.ligaDiamante, 0.95);
    m.caixa([0, 0, 0.0045], [0.017, 0.015, 0.011], 0.004);
  });
}

/** Quadro de instrumentos: capela em arco, dois tubos cromados e a tela entre eles. */
function quadro(p: Pecas) {
  const m = p.paleta;
  const arco = (z: number, l: number, y1: number): P3[] =>
    faixa(0, Math.PI, 14).map((g) => {
      const pot = (v: number, e: number) => Math.sign(v) * Math.abs(v) ** e;
      return [X_MOTORISTA + (l / 2) * pot(Math.cos(g), 0.55), 0.765 + (y1 - 0.765) * pot(Math.sin(g), 0.36), z];
    });
  m.tinta(T.painelMedio, 0.9);
  m.grade([arco(0.83, 0.4, 0.936), arco(0.74, 0.45, 0.943), arco(0.64, 0.468, 0.9405), arco(0.565, 0.47, 0.929), arco(0.53, 0.466, 0.919), arco(0.519, 0.456, 0.911), arco(0.523, 0.444, 0.904)], { fora: [0, 1, 0], limiar: 60 });
  m.tinta(T.plastico, 0.5);
  m.grade([arco(0.523, 0.444, 0.904), arco(0.56, 0.43, 0.9), arco(0.66, 0.41, 0.893)], { fora: [0, -1, 0], limiar: 60 });
  m.com(QUADRO.onde, () => {
    m.tinta(T.pretoBrilho, 0.6);
    m.caixa([0, 0, -0.013], [0.37, 0.19, 0.01], 0);
    for (const l of [-1, 1]) {
      const n = 22;
      const r = QUADRO.raio;
      const anel = (k: number, z: number): P3[] => circulo(r * k, z, n).map(([x, y, q]) => [x + l * QUADRO.lado, y, q]);
      m.tinta(T.ligaDiamante, 0.9);
      m.grade([anel(1.13, -0.008), anel(1.12, 0.016), anel(1.07, 0.021), anel(1.02, 0.017)], { fechaJ: true, fora: [0, 0, 1], limiar: 45 });
      m.tinta(T.plastico, 0.5);
      m.grade([anel(1.02, 0.017), anel(0.99, -0.004)], { fechaJ: true, fora: [l * -1, 0, 0.2], limiar: 90 });
    }
    m.tinta(T.plastico, 0.9);
    m.caixa([0, 0, -0.003], [QUADRO.l + 0.01, QUADRO.a + 0.01, 0.008], 0.002);
  });
  p.placas.com(QUADRO.onde, () => {
    const d = QUADRO.raio * 2;
    p.placas.retangulo([-QUADRO.lado, 0, -0.004], d, d, [0, 0, 0], JANELAS.velocidade);
    p.placas.retangulo([QUADRO.lado, 0, -0.004], d, d, [0, 0, 0], JANELAS.giros);
  });
  // comando dos faróis, à esquerda do volante
  const onde = virado(0.24, [0.665, 0.757, 0.578], -0.1);
  m.com(onde, () => {
    m.tinta(T.ligaDiamante, 0.85);
    m.caixa([0, 0.021, 0], [0.128, 0.034, 0.012], 0.004);
    m.caixa([0, -0.022, 0], [0.1, 0.05, 0.012], 0.006);
    m.tinta(T.pretoBrilho, 0.8);
    m.caixa([0, -0.022, 0.004], [0.09, 0.041, 0.008], 0.004);
    m.tinta(T.ligaDiamante, 0.95);
    const n = 14;
    m.loft([[0.0165, 0.004], [0.016, 0.018], [0.013, 0.0195]].map(([r, z]) => circulo(r!, z!, n).map(([x, y, q]): P3 => [x, y - 0.022, q])), 45);
  });
  p.placas.com(onde, () => p.placas.retangulo([0, 0.021, 0.0066], 0.12, 0.028, [0, 0, 0], JANELAS.farois));
}

// ------------------------------------------------------------ miolo e console

/** Linha do meio da cascata: [z, y, meia largura], do alto do painel ao apoio de braço. */
const CASCATA: readonly (readonly [number, number, number])[] = [
  [0.61, 0.897, 0.156], [0.572, 0.889, 0.16], [0.55, 0.868, 0.162], [0.541, 0.83, 0.16], [0.536, 0.785, 0.154], [0.527, 0.742, 0.147], [0.51, 0.698, 0.139], [0.478, 0.652, 0.131],
  [0.43, 0.614, 0.124], [0.365, 0.583, 0.119], [0.28, 0.561, 0.115], [0.18, 0.55, 0.112], [0.07, 0.545, 0.11], [-0.05, 0.543, 0.108],
];
/** Ponto da cascata: i ao longo (com fração), k de -1 a 1 na largura, h para fora. */
function naCascata(i: number, k: number, h = 0): P3 {
  const a = Math.min(CASCATA.length - 2, Math.floor(i));
  const [p, q] = [CASCATA[a]!, CASCATA[a + 1]!];
  const t = i - a;
  const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
  const n: P2 = [(q[1] - p[1]) / l, -(q[0] - p[0]) / l];
  return [k * misturar(p[2], q[2], t), misturar(p[1], q[1], t) + n[1] * h, misturar(p[0], q[0], t) + n[0] * h];
}

function console_(p: Pecas) {
  const m = p.paleta;
  const is = CASCATA.map((_, i) => i);
  m.tinta(T.pretoBrilho, 0.85);
  m.grade(is.map((i) => [-0.97, -0.5, 0, 0.5, 0.97].map((k) => naCascata(i, k, 0.003 * (1 - k * k)))), { fora: [0, 1, -1], limiar: 60 });
  m.tinta(T.painelMedio, 0.6);
  for (const l of [-1, 1]) m.grade(is.map((i) => [naCascata(i, l * 0.97, 0), naCascata(i, l, -0.006), naCascata(i, l * 1.0, -0.2)]), { fora: [l, 0, 0], limiar: 50, ao: (_i, j) => [1, 0.8, 0.2][j]! });
  // túnel e apoio de braço
  m.tinta(T.painelMedio, 0.4);
  m.caixa([0, 0.38, -0.27], [0.2, 0.3, 0.5], 0.02);
  m.tinta(T.plasticoGasto, 0.85);
  m.caixa([0, 0.543, -0.25], [0.205, 0.075, 0.38], 0.018);
  m.tinta(T.ligaDiamante, 0.95);
  for (const l of [-1, 1]) m.grade(is.slice(4).map((i) => [naCascata(i, l * 1.012, -0.006), naCascata(i, l * 1.008, 0.0012), naCascata(i, l * 0.972, 0.002), naCascata(i, l * 0.962, 0)]), { fora: [0, 1, -0.5], limiar: 40 });
  m.caixa([0, 0.55, -0.056], [0.21, 0.058, 0.012], 0.003);
  m.tinta(T.vazio, 0.3);
  m.caixa([0, 0.581, -0.25], [0.0025, 0.002, 0.36], 0);
}

function miolo(p: Pecas) {
  const m = p.paleta;
  // tela solta em cima do painel
  const tela = virado(0.2, [0, 0.952, 0.566]);
  m.com(tela, () => {
    m.tinta(T.ligaDiamante, 0.9);
    m.caixa([0, 0, -0.005], [0.219, 0.137, 0.01], 0.004);
    m.tinta(T.pretoBrilho, 0.95);
    m.caixa([0, 0, 0.0005], [0.2155, 0.1335, 0.009], 0.003);
    m.caixa([0, -0.06, -0.02], [0.12, 0.05, 0.03], 0.008);
  });
  p.placas.com(tela, () => p.placas.retangulo([0, 0.002, 0.0056], 0.196, 0.1133, [0, 0, 0], JANELAS.tela));
  for (const x of [-0.101, 0, 0.101]) bocal(m, [x, 0.835, 0.5355], 0.039, 0.12);
  const faixaDe = (i: number, l: number, a: number, uv: readonly [number, number, number, number]) => {
    const [c, d] = [naCascata(i - 0.01, 0, 0.006), naCascata(i + 0.01, 0, 0.006)];
    const onde = virado(Math.atan2(c[2] - d[2], c[1] - d[1]), c);
    m.com(onde, () => {
      m.tinta(T.ligaDiamante, 0.9);
      m.caixa([0, 0, -0.004], [l + 0.008, a + 0.007, 0.008], 0.002);
    });
    p.placas.com(onde, () => p.placas.retangulo([0, 0, 0.0008], l, a, [0, 0, 0], uv));
  };
  faixaDe(4.22, 0.27, 0.0232, JANELAS.ar);
  faixaDe(5.3, 0.232, 0.0272, JANELAS.teclas);
  // tampa do porta-objetos, com filete em volta
  m.tinta(T.ligaDiamante, 0.95);
  const volta: P2[] = arredondar([[6.55, -0.78], [6.55, 0.78], [9.75, 0.74], [9.75, -0.74]], 0.28, 2);
  m.tubo(volta.map(([i, k]) => naCascata(i, k, 0.0025)), 0.0019, 5, { fecha: true });
  // comando giratório e o apoio da mão por cima dele
  const c = naCascata(11.1, 0, 0);
  m.com(new Matrix4().makeRotationX(-Math.PI / 2 - 0.05).setPosition(c[0], c[1], c[2]), () => {
    m.tinta(T.ligaDiamante, 0.9);
    m.loft([circulo(0.036, 0.0, 20), circulo(0.036, 0.004, 20), circulo(0.029, 0.005, 20), circulo(0.0285, 0.022, 20), circulo(0.026, 0.0245, 20)], 35);
  });
  const mao = (z: number, l: number, y: number, e: number): P3[] => retArredondado(l, e, e * 0.45, 2).map(([x, h]) => [x, c[1] + y + h, c[2] + z]);
  m.tinta(T.ligaDiamante, 0.9);
  m.loft([mao(0.035, 0.044, 0.036, 0.006), mao(0.02, 0.062, 0.041, 0.009), mao(-0.045, 0.066, 0.038, 0.011), mao(-0.085, 0.06, 0.022, 0.014), mao(-0.105, 0.05, 0.004, 0.012)], 45);
  m.tinta(T.pretoBrilho, 0.95);
  m.loft([mao(0.03, 0.038, 0.041, 0.005), mao(0.018, 0.053, 0.046, 0.005), mao(-0.045, 0.057, 0.0445, 0.005), mao(-0.082, 0.05, 0.03, 0.006)], 45);
  // teclas dos dois lados do comando
  for (const l of [-1, 1])
    for (const i of [10.6, 11.1, 11.6]) {
      m.tinta(i === 11.1 ? T.ligaDiamante : T.plastico, 0.9);
      m.caixa(naCascata(i, l * 0.7, 0.003), [0.03, 0.007, 0.034], 0.002);
    }
}

function pedais(m: Malha) {
  // metal furado: freio largo, acelerador comprido e o apoio do pé esquerdo
  ([[0.43, 0.345, 0.105, 0.06], [0.29, 0.335, 0.05, 0.16], [0.62, 0.32, 0.07, 0.17]] as const).forEach(([x, y, l, a], i) => {
    m.tinta(i === 2 ? T.borracha : T.ligaDiamante, 0.7);
    m.caixa([x, y, 0.78], [l, a, 0.012], 0.004, [0.62, 0, 0]);
    if (i === 2) return;
    m.tinta(T.borracha, 0.5);
    for (const k of [-0.3, 0, 0.3]) m.caixa([x, y + k * a * 0.8, 0.772 + k * a * 0.62], [l * 0.7, 0.008, 0.006], 0, [0.62, 0, 0]);
    m.tinta(T.acoPreto, 0.25);
    m.tubo([[x, y, 0.79], [x, 0.48, 0.84], [x, 0.6, 0.82]], 0.007, 5);
  });
}

function assoalho(m: Malha) {
  m.tinta(T.carpete, 0.28);
  const perfil: P2[] = [[0.99, 0.72], [0.97, 0.5], [0.9, 0.34], [0.74, 0.232], [0.5, 0.224], [-0.62, 0.224], [-0.7, 0.3], [-1.2, 0.33], [-1.3, 0.42]];
  const xs = [-0.84, -0.45, -0.19, -0.13, 0.13, 0.19, 0.45, 0.84];
  m.grade(
    perfil.map(([z, y]) =>
      xs.map((x): P3 => {
        const tunel = 0.17 * suave((0.19 - Math.abs(x)) / 0.05) * suave((0.95 - z) / 0.15);
        const meia = z > 0.93 ? 0.62 : z < -0.9 ? 0.56 : 0.84;
        return [limitar(x, -meia, meia), y + tunel, z];
      }),
    ),
    { fora: [0, 1, -0.2], limiar: 60 },
  );
}

/** Fecho entre o assoalho e a porta, atrás da caixa de roda da frente. */
function paredeDosPes(m: Malha) {
  m.tinta(T.carpete, 0.25);
  m.grade(([[0.86, 0.72], [0.66, 0.94], [0.6, 1.0]] as P2[]).map(([x, z]) => [0.2, 0.5, 0.82].map((y): P3 => [x, y, z])), { fora: [-1, 0, -1], limiar: 60 });
}

// ------------------------------------------------------------ bancos

const COURO = { lado: T.plasticoGasto, miolo: T.tecidoEscuroLado, listra: T.tecidoEscuroLado };

function bancoDianteiro(m: Malha) {
  const x = X_MOTORISTA;
  const cima: P3 = [0, Math.cos(0.16), -Math.sin(0.16)];
  const a = (z: number, y: number, l: number, e: number, aba: number): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  almofada(m, [a(-0.4, 0.352, 0.42, 0.05, 0), a(-0.37, 0.357, 0.49, 0.12, 0.018), a(-0.2, 0.368, 0.53, 0.145, 0.042), a(0.0, 0.386, 0.53, 0.15, 0.036), a(0.1, 0.398, 0.51, 0.135, 0.012), a(0.14, 0.39, 0.46, 0.08, 0)], 0.56, 3, 0.7, COURO, 16);
  const inc = 0.38;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.375, -0.375];
  const e = (h: number, l: number, g: number, aba: number): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  // encosto de concha: o apoio de cabeça nasce do próprio encosto
  almofada(m, [e(0, 0.42, 0.06, 0), e(0.04, 0.49, 0.13, 0.018), e(0.2, 0.53, 0.14, 0.055), e(0.4, 0.52, 0.125, 0.046), e(0.53, 0.47, 0.105, 0.018), e(0.6, 0.36, 0.088, 0.004)], 0.54, 3, 0.75, COURO, 18);
  almofada(m, [e(0.57, 0.33, 0.06, 0), e(0.62, 0.3, 0.085, 0.004), e(0.72, 0.285, 0.1, 0.006), e(0.79, 0.255, 0.085, 0), e(0.815, 0.19, 0.04, 0)], 0.6, 1, 0.8, COURO, 14);
  // costas em concha cinza e trilhos
  m.tinta(T.plastico, 0.5);
  for (const l of [-0.262, 0.262]) m.caixa([x + l, 0.32, -0.16], [0.028, 0.09, 0.42], 0.01);
}

const yTampao = (z: number) => misturar(0.915, 0.985, (-1.24 - z) / 0.73);
const naLateral = (z: number, y: number, d = 0.003) => fundo(corpo, ...lado(z, y), FORRO + d);
function bancoDeTras(m: Malha) {
  const x = 0.305;
  const cima: P3 = normalizar([0, 1, -0.2]);
  const s = (z: number, y: number, l: number, e: number, aba = 0): SecaoAlmofada => ({ c: [x, y, z], frente: cima, l, e, aba });
  almofada(m, [s(-1.1, 0.385, 0.44, 0.06), s(-1.0, 0.388, 0.49, 0.14, 0.016), s(-0.82, 0.405, 0.51, 0.16, 0.024), s(-0.72, 0.42, 0.49, 0.13, 0.006), s(-0.685, 0.41, 0.43, 0.06)], 0.62, 2, 0.55, COURO, 14);
  const inc = 0.46;
  const f: P3 = [0, Math.sin(inc), Math.cos(inc)];
  const sobe: P3 = [0, Math.cos(inc), -Math.sin(inc)];
  const pe: P3 = [x, 0.4, -1.06];
  const e = (h: number, l: number, g: number, aba = 0): SecaoAlmofada => ({ c: soma(pe, sobe, h), frente: f, l, e: g, aba });
  almofada(m, [e(0, 0.42, 0.06), e(0.05, 0.49, 0.12, 0.012), e(0.3, 0.5, 0.12, 0.03), e(0.48, 0.44, 0.1, 0.008), e(0.56, 0.32, 0.085), e(0.62, 0.27, 0.07), e(0.64, 0.2, 0.03)], 0.58, 2, 0.65, COURO, 14);
  // tampão e fundo atrás do encosto
  m.tinta(T.carpete, 0.75);
  const fila = (z: number, y: number, q: P3, f = 0.035): P3[] => [[0, y, z], [q[0] - f, y, z], [q[0] - f / 4, y + Math.max(0, f) * 0.6, z], q];
  m.grade(
    [fila(-1.345, 0.42, [0.66, 0.42, -1.345]), fila(-1.35, yTampao(-1.35), naLateral(-1.35, 1.055, -0.013), -0.03), ...[-1.55, -1.72].map((z) => fila(z, yTampao(z), naLateral(z, 1.042))), [[0, 0.983, -1.97], [0.42, 0.983, -1.97], [0.5, 0.983, -1.97], [0.535, 0.978, -1.958]]],
    { fora: [0, 1, 0], limiar: 40 },
  );
  // forro da coluna: do quadro do vidro de trás até o teto, a lateral e o tampão
  m.tinta(COR_FORRO, 0.75);
  const c = deslocar(vaoTras(), 0.042).filter(([x]) => x > -1e-6);
  const alvos: [P2, P3][] = [
    [[0, -1.9], [0, 0.975, -1.95]],
    [[0.35, -1.85], [0.545, 0.965, -1.965]],
    [[0.452, -1.76], naLateral(-1.71, 1.02, -0.006)],
    [[0.482, -1.62], naLateral(-1.7, calha.em(-1.7) - 0.05, -0.006)],
    [[0.482, -1.43], naLateral(-1.27, calha.em(-1.27) - 0.045, -0.006)],
    [[0.46, -1.4], soma(teto.p(0.96, 0.9), normalDe(teto, 0.96, 0.9), -0.021)],
    [[0, -1.41], soma(teto.p(0, 0.94), normalDe(teto, 0, 0.94), -0.021)],
  ];
  const andado = c.reduce<number[]>((l, q, i) => [...l, i ? l[i - 1]! + Math.hypot(q[0] - c[i - 1]![0], q[1] - c[i - 1]![1]) : 0], []);
  const marcos = alvos.map(([q]) => andado[c.reduce((k, r, i) => (Math.hypot(r[0] - q[0], r[1] - q[1]) < Math.hypot(c[k]![0] - q[0], c[k]![1] - q[1]) ? i : k), 0)]!);
  m.grade(
    c.map((q, i): P3[] => {
      const k = Math.max(1, marcos.findIndex((d) => d >= andado[i]! - 1e-9));
      const f = (andado[i]! - marcos[k - 1]!) / Math.max(1e-6, marcos[k]! - marcos[k - 1]!);
      return [fundo(vigia, ...q, 0.0265), misturar3(alvos[k - 1]![1], alvos[k]![1], limitar(f, 0, 1))];
    }),
    { fora: [0, -1, 0.4], limiar: 40 },
  );
  m.tinta(T.plasticoGasto, 0.6);
  m.caixa([0.02, 0.38, -0.86], [0.075, 0.16, 0.34], 0.015);
}

// ------------------------------------------------------------ volante

const EIXO = giro(INCLINACAO_VOLANTE, EIXO_VOLANTE);

/** Parte que não gira: capa da coluna e alavancas. */
function coluna(m: Malha) {
  m.com(EIXO, () => {
    m.tinta(T.plastico, 0.5);
    const capa = (z: number, l: number, a: number): P3[] => retArredondado(l, a, 0.024, 3).map(([x, y]) => [x, y - 0.012, z]);
    m.loft([capa(0.055, 0.1, 0.09), capa(0.062, 0.12, 0.105), capa(0.16, 0.13, 0.115), capa(0.32, 0.135, 0.12)], 50);
    for (const l of [1, -1]) {
      m.tinta(T.plastico, 0.8);
      m.tubo([[l * 0.05, 0.02, 0.085], [l * 0.12, 0.04, 0.08], [l * 0.152, 0.048, 0.074]], 0.0075, 7, { tampa: true });
      m.tinta(T.ligaDiamante, 0.85);
      m.tubo([[l * 0.152, 0.048, 0.074], [l * 0.176, 0.054, 0.07]], 0.0115, 8, { tampa: true });
    }
  });
}

/** O que gira: aro de base reta, almofada central, teclas e o raio duplo prateado embaixo. */
export function construirVolante(m: Malha) {
  const R = 0.183;
  m.tinta(T.plastico, 0.95);
  const n = m.leve ? 10 : 34;
  const lados = m.leve ? 4 : 7;
  m.grade(
    faixa(0, 1, n).map((k) => {
      const a = k * 2 * Math.PI;
      return faixa(0, 1, lados).slice(0, lados).map((q): P3 => {
        const b = q * 2 * Math.PI;
        const r = R + 0.0155 * Math.cos(b);
        const y = r * Math.sin(a);
        const corta = -0.136 - 0.0155 * Math.cos(b);
        return [r * Math.cos(a), y > corta ? y : corta - 0.016 * (1 - Math.exp((y - corta) / 0.016)), 0.0185 * Math.sin(b)];
      });
    }),
    { fechaJ: true, fora: 'eixo', limiar: 80 },
  );
  const anel = (k: number, z: number): P3[] => {
    const v = m.leve ? 8 : 20;
    return faixa(0, 1, v).slice(0, v).map((q) => {
      const a = q * 2 * Math.PI;
      const e = (w: number) => Math.sign(w) * Math.abs(w) ** 0.74;
      const y = 0.06 * k * e(Math.sin(a));
      return [0.07 * k * e(Math.cos(a)) * (1 + (y > 0 ? 0.12 : -0.05) * Math.abs(y / 0.06)), y - 0.002, z];
    });
  };
  // almofada do centro, estufada
  m.tinta(T.painelMedio, 1);
  m.grade([anel(0.9, 0.04), anel(1, 0.024), anel(1, 0), anel(0.95, -0.011), anel(0.78, -0.0185), anel(0.4, -0.0235), anel(0.02, -0.0245)], { fechaJ: true, fora: [0, 0, -1], limiar: 50 });
  // raios
  for (const l of [1, -1]) {
    m.tinta(T.plastico, 0.9);
    m.loft(([[0.05, 0.03, 0.014, 0.009], [0.11, 0.027, 0.012, 0.009], [0.176, 0.02, 0.003, 0.009]] as const).map(([x, a, z, e]) => retArredondado(2 * e, 2 * a, e * 0.8, 1).map(([u, v]): P3 => [l * x, v + 0.004, z + u])), 60);
    m.tinta(T.ligaDiamante, 0.95);
    const barra = (k: number, x: number, y: number, a: number, z: number): P3[] => retArredondado(a, 0.009, 0.003, 1).map(([u, v]): P3 => [l * (x + u), y, z + v + k * 0]);
    m.loft([barra(0, 0.043, -0.05, 0.026, 0.006), barra(1, 0.036, -0.095, 0.018, 0.004), barra(2, 0.03, -0.142, 0.02, -0.001)], 50);
    if (m.leve) continue;
    m.caixa([l * 0.112, 0.006, 0.0005], [0.082, 0.062, 0.011], 0.005, [0, l * 0.1, 0], ([x, y, z]) => [x, y * (1 - 2.6 * l * x), z]);
    m.tinta(T.pretoBrilho, 0.95);
    m.caixa([l * 0.113, 0.006, -0.0045], [0.066, 0.047, 0.007], 0.003, [0, l * 0.1, 0], ([x, y, z]) => [x, y * (1 - 2.6 * l * x), z]);
    m.tinta(T.calotaEscura, 1);
    for (const i of [-1, 0, 1]) for (const j of [-1, 1]) m.caixa([l * (0.113 + i * 0.02), 0.006 + j * 0.0115 * (1 - i * 0.12), -0.0085 - l * i * l * 0.002], [0.017, 0.0185, 0.004], 0, [0, l * 0.1, 0]);
    // borboletas atrás do aro
    m.tinta(T.ligaDiamante, 0.8);
    m.caixa([l * 0.128, 0.04, 0.034], [0.05, 0.034, 0.005], 0.002, [0, 0, l * 0.5]);
  }
  if (m.leve) return;
  m.tinta(T.ligaDiamante, 0.95);
  m.caixa([0, -0.146, -0.002], [0.05, 0.01, 0.01], 0.002);
  m.com(new Matrix4().makeRotationY(Math.PI).setPosition(0, 0.004, -0.0235), () => {
    m.tinta(T.pretoBrilho, 1);
    m.loft([circulo(0.026, -0.004, 20), circulo(0.026, 0.0015, 20), circulo(0.022, 0.0028, 20)], 45);
  });
  andorinha(m, [0, 0.003, -0.0268], [0, 0, -1], 0.021);
}
