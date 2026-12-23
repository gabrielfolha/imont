/**
 * Portas de duas folhas. Cada folha corre pelo vão com a ponta no plano da lateral e
 * termina em pé, para dentro, encostada no batente. As seis folhas são um desenho só.
 */
import { InstancedMesh, Matrix4, Mesh, Object3D } from 'three';
import type { BufferGeometry, Material } from 'three';
import { Malha, arredondar, faixa, limitar } from '../comum/malha';
import type { Mapa, P3 } from '../comum/malha';
import type { Pecas } from '../comum/pecas';
import { largura } from './forma';
import { PORTAS, PORTA_V } from './carroceria';
import { B, TOTAL } from './materiais';

const X_MAX = largura(1);
const ENCAIXE = 0.012;
const FOLHA = (PORTAS[0]![1] - PORTAS[0]![0]) / 2 - 0.012;
const [Y0, Y1] = [PORTA_V[0] + 0.012, PORTA_V[1] - 0.012];

/** Folha no lado direito: -X é a rua, Z vai de batente a batente e a curva da lateral vai junto. */
const chapa = (fora: number): Mapa => ({ sinal: 1, p: (z, y) => [-(largura(y) - X_MAX) - fora, y, z] });

function folha(m: Malha, v: Malha) {
  const h = FOLHA / 2;
  const leve = m.leve;
  const vaos = [[1.44, Y1 - 0.1], [0.66, 1.37]].map(([a, b]) => arredondar([[-h + 0.065, a!], [h - 0.065, a!], [h - 0.065, b!], [-h + 0.065, b!]], 0.02, leve ? 1 : 3));
  const contorno = [[-h, Y0], [h, Y0], [h, Y1], [-h, Y1]] as const;
  const vs = leve ? [1.4] : faixa(1, 2.4, 4);
  m.tinta(B.pretoBrilho, 0.95);
  const rua = chapa(0.002);
  const dentro = chapa(-0.032);
  m.painel(rua, contorno, { us: [], vs, furos: vaos, borda: [[0, 0], [0.002, 0.034]] });
  m.tinta(B.plastico, 0.8);
  m.painel(dentro, contorno, { us: [], vs, furos: vaos, avesso: true });
  v.corVertice(0.007, 0.01, 0.0105, 0.52);
  for (const f of vaos) v.painel(rua, f, { us: [], vs, prof: 0.012 });
  if (leve) return;
  // borracha das pontas, régua amarela embaixo e pega por dentro
  m.tinta(B.borracha);
  for (const l of [1, -1]) m.grade(faixa(Y0, Y1, 3).map((y) => [0.008, -0.004, -0.018].map((d, i): P3 => [rua.p(0, y)[0] + 0.01 - d, y, l * (h + (i === 1 ? 0.01 : 0))])), { fora: [0, 0, l], limiar: 70 });
  m.tinta(B.balaustre);
  const x = dentro.p(0, 1.4)[0] + 0.045;
  m.tubo([[x - 0.04, 1.0, 0], [x, 1.02, 0], [x, 1.68, 0], [x - 0.04, 1.7, 0]], 0.013, 6);
  m.tinta(B.brancoFosco);
  m.caixa([rua.p(0, 0.55)[0] - 0.001, 0.55, 0], [0.003, 0.05, FOLHA - 0.16], 0);
}

/** Onde fica cada folha: batente em Z e o sentido do batente para o meio do vão. */
const LUGARES = PORTAS.flatMap(([a, b]) => [[b - 0.006, -1], [a + 0.006, 1]] as const);

function pose(o: Object3D, i: number, fracao: number) {
  const [batente, dir] = LUGARES[i]!;
  const a = (limitar(fracao) * Math.PI * 0.48);
  const meio = FOLHA / 2;
  o.position.set(-X_MAX + ENCAIXE + meio * Math.sin(a), 0, batente + dir * meio * Math.cos(a));
  o.rotation.set(0, -dir * a, 0);
  o.updateMatrix();
}

let geometrias: { quadro: BufferGeometry; vidro: BufferGeometry } | null = null;

export interface Portas {
  malhas: Mesh[];
  /** 0 fechadas, 1 abertas. */
  abrir(fracao: number): void;
}

export function criarPortas(paleta: Material, vidro: Material): Portas {
  if (!geometrias) {
    const [q, v] = [new Malha('paleta', TOTAL), new Malha('uv', 1, true)];
    folha(q, v);
    geometrias = { quadro: q.geometria(), vidro: v.geometria() };
  }
  const n = LUGARES.length;
  const quadro = new InstancedMesh(geometrias.quadro, paleta, n);
  const vidros = new InstancedMesh(geometrias.vidro, vidro, n);
  quadro.name = 'portas';
  vidros.name = 'vidro';
  quadro.castShadow = quadro.receiveShadow = true;
  vidros.renderOrder = 2;
  const o = new Object3D();
  const abrir = (fracao: number) => {
    for (let i = 0; i < n; i++) {
      pose(o, i, fracao);
      quadro.setMatrixAt(i, o.matrix);
      vidros.setMatrixAt(i, o.matrix);
    }
    for (const m of [quadro, vidros]) {
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingBox();
      m.computeBoundingSphere();
    }
  };
  abrir(0);
  return { malhas: [quadro, vidros], abrir };
}

/** Portas fechadas assadas na malha do carro parado. */
export function portasFechadas(p: Pecas) {
  const o = new Object3D();
  LUGARES.forEach((_, i) => {
    pose(o, i, 0);
    const m: Matrix4 = o.matrix.clone();
    p.paleta.com(m, () => p.vidro.com(m, () => folha(p.paleta, p.vidro)));
  });
}
