/** Escada de alumínio de dois lances, amarrada com corda em duas travessas presas na calha. Peça opcional: fica num grupo próprio. */
import { Group, Matrix4, Mesh } from 'three';
import type { BufferGeometry } from 'three';
import { Malha, faixa, soma } from '../comum/malha';
import type { P2, P3 } from '../comum/malha';
import { T, TOTAL_TINTAS, materiaisComuns } from '../comum/materiais';
import { TOPO, emT, teto } from './forma';

/** Travessas do rack e altura do topo delas. */
const TRAVESSAS = [0.02, -0.98] as const;
const Y_BARRA = 1.487;
/** A escada cabe dentro do comprimento do carro: nada de raspar a ponta em parede. */
const Z_FRENTE = 0.86;
const Z_TRAS = -1.72;

const prontas = new Map<boolean, BufferGeometry>();

/** Grupo `escada`: tirar do carro é só esconder ou remover esse grupo. */
export function criarEscada(leve: boolean): Group {
  let g = prontas.get(leve);
  if (!g) {
    const m = new Malha('paleta', TOTAL_TINTAS, false, leve);
    rack(m);
    // amarrada na pressa: um palmo fora do centro e um tiquinho torta
    m.com(new Matrix4().makeRotationY(0.022).setPosition(0.035, Y_BARRA + 0.0125, -0.43), () => lances(m));
    cordas(m);
    pano(m);
    g = m.geometria();
    prontas.set(leve, g);
  }
  const o = new Mesh(g, materiaisComuns().paleta);
  o.name = 'escadaMalha';
  o.castShadow = o.receiveShadow = true;
  const grupo = new Group();
  grupo.name = 'escada';
  grupo.add(o);
  return grupo;
}

function rack(m: Malha) {
  for (const z of TRAVESSAS) {
    m.tinta(T.acoPreto, 0.9);
    if (m.leve) m.grade([-0.49, 0.49].map((x) => ([[-0.0125, -0.0125], [0.0125, -0.0125], [0.0125, 0.0125], [-0.0125, 0.0125]] as P2[]).map(([a, b]): P3 => [x, Y_BARRA + b, z + a])), { fechaJ: true, fora: 'eixo', limiar: 30 });
    else m.caixa([0, Y_BARRA, z], [0.98, 0.025, 0.025], 0.004);
    for (const l of [-1, 1]) {
      // pé: abraça a calha e sobe até a barra
      const c = emT(z, TOPO);
      const x = l * (c[0] + 0.004);
      m.tinta(T.plastico, 0.9);
      const anel = (y: number, a: number, b: number, dx: number): P3[] => [[-a, -b], [a, -b], [a, b], [-a, b]].map(([u, w]): P3 => [x + l * dx + u!, y, z + w!]);
      m.loft([anel(c[1] - 0.004, 0.015, 0.036, 0), anel(c[1] + 0.022, 0.015, 0.034, -0.002), anel(Y_BARRA - 0.012, 0.02, 0.018, 0), anel(Y_BARRA + 0.0165, 0.02, 0.018, 0)], 30);
      if (m.leve) continue;
      m.tinta(T.aco, 0.8);
      m.caixa([x + l * 0.014, c[1] - 0.012, z], [0.004, 0.05, 0.034], 0.001);
      m.tubo([[x + l * 0.012, c[1] + 0.012, z], [x + l * 0.026, c[1] + 0.012, z]], 0.007, 6, { tampa: true });
    }
  }
}

/** Dois lances encaixados, no referencial da escada: Y para cima, Z ao longo dela. */
function lances(m: Malha) {
  const meio = 0.43;
  const [a, b] = [Z_TRAS + meio, Z_FRENTE + meio];
  const lance = (l: number, y: number, z0: number, z1: number) => {
    // longarina em U virada para fora
    const [h, t, e] = [0.062, 0.024, 0.0032];
    const perfil: P2[] = m.leve ? [[0, 0], [t, 0], [t, h], [0, h]] : [[0, 0], [t, 0], [t, e * 1.6], [e, e * 1.6], [e, h - e * 1.6], [t, h - e * 1.6], [t, h], [0, h]];
    m.tinta(T.calota, m.leve ? 0.6 : 0.85);
    for (const s of [-1, 1]) {
      const secao = (z: number): P3[] => perfil.map(([u, v]) => [s * (l / 2 - t + u), y + v, z]);
      m.grade([secao(z0), secao(z1)], { fechaJ: true, fora: 'eixo', limiar: 20, ao: (_i, j) => (m.leve ? 1 : [1, 1, 0.8, 0.45, 0.45, 0.8, 1, 1][j]!) });
      if (m.leve) continue;
      // ponteiras de borracha
      m.tinta(T.borracha, 0.9);
      for (const z of [z0, z1]) m.caixa([s * (l / 2 - t / 2), y + h / 2, z], [t + 0.008, h + 0.008, 0.045], 0.004);
      m.tinta(T.calota, m.leve ? 0.6 : 0.85);
    }
    const n = Math.floor((z1 - z0 - 0.2) / 0.3);
    const folga = (z1 - z0 - n * 0.3) / 2;
    for (let i = 0; i <= n; i++) {
      const z = z0 + folga + i * 0.3;
      m.tubo([[-(l / 2 - t), y + h / 2, z], [l / 2 - t, y + h / 2, z]], 0.0155, m.leve ? 4 : 7);
    }
  };
  lance(0.43, 0, a, b);
  lance(0.372, 0.068, a + 0.1, b - 0.16);
  if (m.leve) return;
  // ganchos do lance de cima
  m.tinta(T.acoPreto, 0.9);
  for (const s of [-1, 1]) m.caixa([s * 0.178, 0.052, a + 0.42], [0.02, 0.07, 0.034], 0.004);
}

/** Corda branca encardida: passa por cima da escada, desce e abraça a travessa. */
function cordas(m: Malha) {
  if (m.leve) return;
  m.tinta(T.brancoFosco, 0.75);
  const r = 0.0052;
  for (const [z, d] of [[TRAVESSAS[0], 1], [TRAVESSAS[1], -1]] as const) {
    const [y0, y1, y2] = [Y_BARRA - 0.018, Y_BARRA + 0.079, Y_BARRA + 0.148];
    for (const [dz, k] of [[0.02, 1], [-0.022, -1]] as const)
      m.tubo(
        [[-0.25, y0, z + dz * 0.2], [-0.256, y1, z + dz], [-0.186, y2, z + dz * 1.6], [0, y2 + 0.001, z + k * 0.004], [0.235, y2, z - dz * 1.6], [0.306, y1, z - dz], [0.3, y0, z - dz * 0.2]],
        r, 5,
      );
    // laço e ponta solta
    m.tubo([[0.3, y0, z], [0.36, y0 - 0.004, z + d * 0.02], [0.335, Y_BARRA + 0.02, z + d * 0.03], [0.375, Y_BARRA + 0.017, z - d * 0.016], [0.41, Y_BARRA - 0.022, z + d * 0.05], [0.424, teto.p(0.9, 0.5)[1] + 0.012, z + d * 0.1]], r, 5);
  }
}

/** Pano vermelho na ponta de trás, como manda o bom senso. */
function pano(m: Malha) {
  m.tinta(T.vermelhoFosco, 0.95);
  const c: P3 = [0.2, Y_BARRA + 0.03, Z_TRAS + 0.03];
  const us = m.leve ? [0, 1] : faixa(0, 1, 5);
  const vs = m.leve ? [0, 1] : faixa(0, 1, 4);
  const p = (u: number, v: number): P3 => soma(c, [(u - 0.5) * 0.17 * (0.35 + 0.65 * v ** 0.6), -0.2 * v + 0.015 * Math.sin(u * 5) * v, -0.012 - 0.03 * v + 0.016 * Math.sin(u * 9 + v * 2) * v]);
  const pts = us.map((u) => vs.map((v) => p(u, v)));
  m.grade(pts, { fora: [0, 0, -1], limiar: 80 });
  m.grade(pts.map((l) => l.map((q) => soma(q, [0, 0, 0.0015]))), { fora: [0, 0, 1], limiar: 80 });
}
