/** Chão e casas de mentira para ensaiar o trânsito: só o bastante para ver ruas, calçadas, faixas e esquinas em qualquer ângulo. */
import { BufferAttribute, BufferGeometry, Group, PlaneGeometry } from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { type Acabamento, acabamento } from '../src/cenario/camadas';
import type { MateriaisMalha } from '../src/cenario/malha';
import type { Materiais } from '../src/cenario/materiais';
import { Montador, caixaEmMetros } from '../src/cenario/montador';
import { sorteio } from '../src/cenario/ruido';
import type { V3 } from '../src/fisica/matematica';
import type { No, Rua } from '../src/transito/bairro';
import { Linha, type P2 } from '../src/transito/linha';
import type { Bairro } from '../src/transito/rede';

const GUIA = 0.14;

/** Fita deitada ao longo dos pontos, com as quinas esticadas; `saia` desce a beira até o asfalto. */
function fita(pontos: readonly P2[], largura: number, y: number, ladrilho: number, saia = 0): BufferGeometry {
  const pos: number[] = [];
  const uv: number[] = [];
  const idx: number[] = [];
  const n = pontos.length;
  const rumo = (i: number) => Math.atan2(pontos[i + 1]![0] - pontos[i]![0], pontos[i + 1]![1] - pontos[i]![1]);
  let s = 0;
  const colunas = saia ? 4 : 2;
  pontos.forEach(([x, z], i) => {
    if (i) s += Math.hypot(x - pontos[i - 1]![0], z - pontos[i - 1]![1]);
    const [a, b] = [rumo(Math.max(0, i - 1)), rumo(Math.min(n - 2, i))];
    const meio = Math.atan2(Math.sin(a) + Math.sin(b), Math.cos(a) + Math.cos(b));
    const l = largura / 2 / Math.max(0.35, Math.cos((Math.atan2(Math.sin(b - a), Math.cos(b - a))) / 2));
    for (const k of saia ? [-1, -1, 1, 1] : [-1, 1]) {
      pos.push(x + Math.cos(meio) * l * k, y, z - Math.sin(meio) * l * k);
      uv.push(((k * largura) / 2) / ladrilho, s / ladrilho);
    }
    if (saia) {
      pos[pos.length - 12 + 1] = y - saia;
      pos[pos.length - 3 + 1] = y - saia;
    }
    if (i) for (let c = 0; c + 1 < colunas; c++) idx.push((i - 1) * colunas + c, i * colunas + c, (i - 1) * colunas + c + 1, i * colunas + c, i * colunas + c + 1, (i - 1) * colunas + c + 1);
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(uv), 2));
  g.setIndex(idx);
  const plana = g.toNonIndexed();
  plana.computeVertexNormals();
  return plana;
}

/** As duas calçadas da rua de teste são iguais. */
const naCalcada = (r: Rua): number => (typeof r.calcada === 'number' ? r.calcada : r.calcada[0]);

const plano = (p: readonly V3[]): P2[] => p.map(([x, , z]) => [x, z]);

/** Altura do chão num mapa de quadradinhos: calçada mais alta que a pista. */
export function alturaDoBairro(b: Bairro): (x: number, z: number) => number {
  const [X0, Z0, L, P] = [-70, -72, 1040, 0.2];
  const alto = new Uint8Array(L * L);
  for (const q of b.aPe.passeios) {
    const l = new Linha(plano(q.pontos));
    const meia = (q.largura + 0.5) / 2;
    for (let s = -0.6; s <= l.total + 0.6; s += P * 0.7) {
      for (let k = -meia; k <= meia; k += P * 0.7) {
        const p = l.em(s, k);
        const [i, j] = [Math.floor((p.x - X0) / P), Math.floor((p.z - Z0) / P)];
        if (i >= 0 && j >= 0 && i < L && j < L) alto[j * L + i] = 1;
      }
    }
  }
  return (x, z) => {
    const [i, j] = [Math.floor((x - X0) / P), Math.floor((z - Z0) / P)];
    return i >= 0 && j >= 0 && i < L && j < L && alto[j * L + i] ? GUIA : 0;
  };
}

export function desenharBairro(b: Bairro, nos: readonly No[], ruas: readonly Rua[], m: Materiais, unicos: MateriaisMalha): Group {
  const grupo = new Group();
  const chao = new Montador();
  const por = (g: BufferGeometry[], a: Acabamento) => {
    if (g.length) chao.malha.com({ classe: a.classe ?? 'chao' }, () => chao.malha.geometria(mergeGeometries(g), a));
  };
  const asfalto = new PlaneGeometry(260, 260).rotateX(-Math.PI / 2).translate(35, 0, 30);
  const uv = asfalto.attributes.uv!;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 65, uv.getY(i) * 65);
  por([asfalto], acabamento('asfalto', '#ffffff', { baixo: 'asfaltoVelho', falha: 0.2 }));
  por(b.aPe.passeios.map((p, i) => fita(plano(p.pontos), p.largura + 0.5, GUIA + (p.id.startsWith('esquina') ? 0.004 : 0) + (i % 3) * 0.001, 2.4, GUIA)), acabamento('petitPave'));

  const no = new Map(nos.map((n) => [n.id, n]));
  const eixos = ruas.map((r) => ({ r, l: new Linha([[no.get(r.de)!.x, no.get(r.de)!.z], ...(r.meio ?? []), [no.get(r.ate)!.x, no.get(r.ate)!.z]]) }));
  const tracos: BufferGeometry[] = [];
  const terra: BufferGeometry[] = [];
  const casas = new Montador();
  const sorte = sorteio(5);
  const CORES = ['#d9b98c', '#c9764f', '#e4d7bd', '#8fa39a', '#d8a13f', '#b7c3c9', '#caa0a0', '#efe6d2'];
  for (const { r, l } of eixos) {
    if (!r.maoUnica) {
      for (let s = 11; s < l.total - 12; s += 5) {
        const [a, c] = [l.em(s), l.em(s + 2.4)];
        tracos.push(fita([[a.x, a.z], [c.x, c.z]], 0.11, 0.004, 1));
      }
    }
    for (const lado of [1, -1]) {
      const fora = r.pista / 2 + naCalcada(r);
      const beira = Array.from({ length: Math.ceil(l.total / 4) - 3 }, (_, i): P2 => {
        const p = l.em(8 + i * 4, lado * (fora + 5));
        return [p.x, p.z];
      });
      terra.push(fita(beira, 10, GUIA - 0.012, 3));
      for (let s = 13; s < l.total - 12; s += 8.4) {
        const p = l.em(s, lado * (fora + 3.6));
        // não constrói em cima de outra rua
        if (eixos.some((o) => o.r !== r && o.l.achar(p.x, p.z).longe < o.r.pista / 2 + naCalcada(o.r) + 5.4)) continue;
        const alto = 3 + Math.floor(sorte() * 3) * 1.5 + (sorte() < 0.15 ? 9 : 0);
        const g = caixaEmMetros(8, alto, 7, 3).rotateY(p.rumo + Math.PI / 2);
        casas.por(m.parede(CORES[Math.floor(sorte() * CORES.length)]!), g, p.x, alto / 2 + GUIA, p.z);
        casas.por(m.cimento, caixaEmMetros(8.3, 0.22, 7.3, 3).rotateY(p.rumo + Math.PI / 2), p.x, alto + GUIA + 0.1, p.z);
        // porta e janela, viradas para a rua
        for (const [k, w, h, y] of [[-2.2, 1, 2.1, 1.05], [1.3, 1.7, 1.2, 1.7], ...(alto > 5 ? [[-2, 1.7, 1.2, 4.6], [1.5, 1.7, 1.2, 4.6]] : [])] as const) {
          const [sen, cos] = [Math.sin(p.rumo), Math.cos(p.rumo)];
          casas.por(m.vidro, caixaEmMetros(w, h, 0.1, 3).rotateY(p.rumo + Math.PI / 2), p.x + sen * k - cos * lado * 3.5, y + GUIA, p.z + cos * k + sen * lado * 3.5);
        }
      }
    }
  }
  por(terra, m.cimento);
  por(tracos, m.tinta('#d9a521'));

  const zebra: BufferGeometry[] = [];
  for (const t of b.aPe.travessias) {
    const l = new Linha(plano(t.pontos));
    for (let s = 0.85; s < l.total - 0.8; s += 0.86) {
      const [a, c] = [l.em(s, -t.largura / 2), l.em(s, t.largura / 2)];
      zebra.push(fita([[a.x, a.z], [c.x, c.z]], 0.42, 0.004, 1));
    }
  }
  for (const v of b.vias.values()) {
    const f = v.faixas.find((q) => q.s > v.linha.total / 2);
    if (!f) continue;
    const [a, c] = [v.linha.em(f.s + 0.2, -v.largura / 2 + 0.15), v.linha.em(f.s + 0.2, v.largura / 2 - 0.1)];
    zebra.push(fita([[a.x, a.z], [c.x, c.z]], 0.34, 0.004, 1));
  }
  por(zebra, m.tinta('#dcdcd6'));
  grupo.add(chao.montar(unicos), casas.montar(unicos));
  return grupo;
}
