import { CanvasTexture, LinearFilter, LinearMipmapLinearFilter, SRGBColorSpace } from 'three';
import { type Cor, acabamento, cor, misturarCor } from '../cenario/camadas';
import { type Sorte, entre } from '../cenario/construcao/paleta';
import type { P3 } from '../cenario/malha';
import { sorteio } from '../cenario/ruido';
import type { Obra } from './pecas';

/** Quadros: 0 folha larga, 1 folhinha miúda (sibipiruna), 2 grimpa de pinheiro e cipreste, 3 flor. */
export function pintarPlantas(): CanvasTexture {
  const tela = document.createElement('canvas');
  tela.width = tela.height = 1024;
  const g = tela.getContext('2d')!;
  const r = sorteio(77);
  const tom = (base: number, vario: number) => { const v = Math.round(base + (r() - 0.5) * vario); return `rgb(${Math.round(v * 0.94)},${v},${Math.round(v * 0.86)})`; };
  for (let q = 0; q < 4; q++) {
    g.save();
    g.beginPath();
    g.rect((q % 2) * 512, Math.floor(q / 2) * 512, 512, 512);
    g.clip();
    g.translate((q % 2) * 512 + 256, Math.floor(q / 2) * 512 + 256);
    const n = [230, 74, 34, 260][q]!;
    for (let i = 0; i < n; i++) {
      const [a, d] = [r() * Math.PI * 2, Math.sqrt(r()) * [205, 178, 120, 200][q]!];
      g.save();
      g.translate(Math.cos(a) * d, Math.sin(a) * d);
      g.rotate(q === 2 ? a + (r() - 0.5) : r() * Math.PI * 2);
      if (q === 0 || q === 3) {
        g.fillStyle = tom(150 + (i / n) * 60, 50);
        g.beginPath();
        if (q === 0) g.ellipse(0, 0, 22 + r() * 13, 9 + r() * 6, 0, 0, Math.PI * 2);
        else g.ellipse(0, 0, 15 + r() * 9, 11 + r() * 8, 0, 0, Math.PI * 2);
        g.fill();
      } else if (q === 1) {
        // raminho torto com folhas soltas, mais abertas na ponta
        const l = 80 + r() * 60;
        const curva = (r() - 0.5) * 0.9;
        g.strokeStyle = tom(105, 30);
        g.lineWidth = 3;
        g.beginPath(); g.moveTo(-l / 2, 0); g.quadraticCurveTo(0, curva * 30, l / 2, curva * 50); g.stroke();
        for (let k = -l / 2; k < l / 2 + 8; k += 13) for (const s of [-1, 1]) {
          const t = k / l + 0.5;
          g.fillStyle = tom(128 + (i / n) * 78, 60);
          g.beginPath(); g.ellipse(k + 7, curva * 50 * t * t + s * 11, 13 + r() * 4, 5.5 + r() * 2, s * (0.7 + r() * 0.5), 0, Math.PI * 2); g.fill();
        }
      } else {
        // ramo com agulhas
        const l = 120 + r() * 70;
        for (let k = 0; k < l; k += 5) for (const s of [-1, 1]) {
          g.strokeStyle = tom(130 + (i / n) * 70, 50);
          g.lineWidth = 4;
          g.beginPath(); g.moveTo(k, 0); g.lineTo(k + 13, s * 17 * (1 - (k / l) * 0.5)); g.stroke();
        }
      }
      g.restore();
    }
    g.restore();
  }
  // tira o preto das beiras: o miolo transparente leva a cor média das folhas
  const d = g.getImageData(0, 0, 1024, 1024);
  for (let i = 0; i < d.data.length; i += 4) if (d.data[i + 3]! < 40) [d.data[i], d.data[i + 1], d.data[i + 2]] = [142, 152, 130];
  g.putImageData(d, 0, 0);
  const t = new CanvasTexture(tela);
  t.colorSpace = SRGBColorSpace;
  t.minFilter = LinearMipmapLinearFilter;
  t.magFilter = LinearFilter;
  t.anisotropy = 4;
  return t;
}

type Planteiro = Pick<Obra, 'm' | 'x'>;
const CASCA = acabamento('casca', '#8a7a66');
const VERDES = { copa: ['#4a6a2c', '#5b7c35', '#3c5a26', '#6a8a3e'], escura: ['#2c4a26', '#3a5a2c', '#26401f'], pinho: ['#2b4a2c', '#365a34', '#22402a'], cerca: ['#3f6a2c', '#527e36', '#365c26'] } as const;

/** Quadrado solto no espaço, com giro qualquer. */
function tufo(o: Planteiro, c: P3, lado: number, r: Sorte, quadro: 0 | 1 | 2 | 3, tom: Cor, n: P3): void {
  const [a, b, g] = [r() * 6.283, (r() - 0.5) * 2.2, r() * 6.283];
  const [ca, sa, cb, sb, cg, sg] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(g), Math.sin(g)];
  // dois eixos no plano do tufo
  const u: P3 = [ca * cg - sa * sb * sg, cb * sg, -sa * cg - ca * sb * sg];
  const v: P3 = [-ca * sg - sa * sb * cg, cb * cg, sa * sg - ca * sb * cg];
  const k = lado / 2;
  const p = (s: number, t: number): P3 => [c[0] + (u[0] * s + v[0] * t) * k, c[1] + (u[1] * s + v[1] * t) * k, c[2] + (u[2] * s + v[2] * t) * k];
  o.x.tufo(o.m, [p(-1, -1), p(1, -1), p(1, 1), p(-1, 1)], quadro, tom, n);
}

/** Casca de bola achatada cheia de tufos. */
function copa(o: Planteiro, c: P3, rx: number, ry: number, n: number, lado: number, r: Sorte, quadro: 0 | 1 | 2 | 3, tons: readonly string[]): void {
  for (let i = 0; i < n; i++) {
    const y = 1 - 1.75 * r();
    const a = r() * Math.PI * 2;
    const s = Math.sqrt(Math.max(0, 1 - y * y));
    const d = 0.7 + r() * 0.34;
    const p: P3 = [c[0] + Math.cos(a) * s * rx * d, c[1] + y * ry * d, c[2] + Math.sin(a) * s * rx * d];
    // embaixo e dentro chega menos luz
    const luz = 0.62 + 0.38 * Math.min(1, Math.max(0, (y + 0.7) / 1.3)) * (0.7 + 0.3 * d);
    const t = misturarCor([0, 0, 0], cor(tons[Math.floor(r() * tons.length)]!), luz);
    tufo(o, p, lado * (0.8 + r() * 0.45), r, quadro, t, [Math.cos(a) * s, y * 0.8 + 0.35, Math.sin(a) * s]);
  }
}

/** Árvore de praça, de copa larga e rala, com o tronco que abre em galhos. */
export function arvoreLarga(o: Planteiro, x: number, y: number, z: number, porte: number, semente: number, escura = false): void {
  const { m } = o;
  const r = sorteio(semente);
  const simples = m.simples;
  const h = 2.6 * porte;
  m.tubo([x, y - 0.3, z], [x + 0.1 * porte, y + h, z], 0.21 * porte, CASCA, simples ? 5 : 8, 0.15 * porte);
  const galhos = simples ? 0 : 6;
  for (let i = 0; i < galhos; i++) {
    const a = (i / galhos) * 6.283 + r();
    const [l, s] = [entre(r, 1.8, 2.7) * porte, entre(r, 1.2, 2.2) * porte];
    const meio: P3 = [x + Math.cos(a) * l * 0.5, y + h + s * 0.62, z + Math.sin(a) * l * 0.5];
    m.tubo([x + 0.1 * porte, y + h - 0.15, z], meio, 0.1 * porte, CASCA, 5, 0.065 * porte);
    m.tubo(meio, [x + Math.cos(a) * l, y + h + s, z + Math.sin(a) * l], 0.065 * porte, CASCA, 4, 0.03 * porte);
  }
  const tons = escura ? VERDES.escura : VERDES.copa;
  const q = escura ? 0 : 1;
  if (simples) return copa(o, [x, y + h + 1.9 * porte, z], 3.4 * porte, 1.9 * porte, 26, 2.6 * porte, r, 0, tons);
  copa(o, [x, y + h + 2.1 * porte, z], 2.3 * porte, 1.5 * porte, 44, 1.75 * porte, r, q, tons);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * 6.283 + r();
    copa(o, [x + Math.cos(a) * 2 * porte, y + h + entre(r, 1.1, 1.8) * porte, z + Math.sin(a) * 2 * porte], 1.45 * porte, 0.95 * porte, 14, 1.6 * porte, r, q, tons);
  }
}

/** Cipreste: coluna fechada que afina para cima. */
export function cipreste(o: Planteiro, x: number, y: number, z: number, altura: number, semente: number): void {
  const r = sorteio(semente);
  o.m.tubo([x, y - 0.2, z], [x, y + 1.1, z], 0.16, CASCA, 6, 0.12);
  const n = o.m.simples ? 14 : 52;
  for (let i = 0; i < n; i++) {
    const t = (i + r()) / n;
    const raio = 0.11 * altura * (1 - t) ** 0.8 * Math.min(1, 0.45 + t * 4) + 0.08;
    const a = i * 2.4;
    const tom = misturarCor([0, 0, 0], cor(VERDES.pinho[Math.floor(r() * 3)]!), 0.75 + 0.25 * t);
    tufo(o, [x + Math.cos(a) * raio * 0.75, y + 0.7 + t * (altura - 0.9), z + Math.sin(a) * raio * 0.75], (o.m.simples ? 3 : 1.5) * (0.5 + raio * 0.75), r, 2, tom, [Math.cos(a), 0.4, Math.sin(a)]);
  }
}

/** Araucária: tronco reto e comprido com a taça de galhos lá em cima. */
export function araucaria(o: Planteiro, x: number, y: number, z: number, altura: number, semente: number, leve = false): void {
  const { m } = o;
  const r = sorteio(semente);
  m.tubo([x, y - 0.3, z], [x, y + altura * 0.96, z], 0.024 * altura + 0.05, acabamento('casca', '#77695a'), m.simples ? 4 : leve ? 6 : 9, 0.09);
  const andares = m.simples ? 2 : 3;
  for (let k = 0; k < andares; k++) {
    const h = altura * (0.68 + k * (0.24 / Math.max(1, andares - 1)));
    const n = m.simples ? 5 : leve ? 6 - k : 9 - k;
    const alcance = altura * (0.27 - 0.045 * k);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * 6.283 + k * 0.4 + r() * 0.3;
      const l = alcance * entre(r, 0.85, 1.1);
      const sobe = alcance * entre(r, 0.28, 0.45);
      const [c, s] = [Math.cos(a), Math.sin(a)];
      const joelho: P3 = [x + c * l * 0.6, y + h + sobe * 0.18, z + s * l * 0.6];
      const ponta: P3 = [x + c * l, y + h + sobe, z + s * l];
      const lados = m.simples || leve ? 3 : 4;
      m.tubo([x, y + h, z], joelho, 0.05 + altura * 0.002, CASCA, lados, 0.05);
      if (!m.simples) m.tubo(joelho, ponta, 0.05, CASCA, lados, 0.03);
      const tufos = m.simples ? 1 : leve ? 3 : 4;
      for (let q = 0; q < tufos; q++) {
        const tom = misturarCor([0, 0, 0], cor(VERDES.pinho[Math.floor(r() * 3)]!), 0.8 + 0.2 * r());
        tufo(o, [ponta[0] + (r() - 0.5) * 0.8, ponta[1] + (r() - 0.2) * 0.5, ponta[2] + (r() - 0.5) * 0.8], altura * (m.simples ? 0.2 : leve ? 0.15 : 0.125), r, 2, tom, [c * 0.5, 0.9, s * 0.5]);
      }
    }
  }
}

/** Moita solta ou cerca viva aparada entre dois pontos. */
export function cercaViva(o: Planteiro, a: readonly [number, number], b: readonly [number, number], chao: (x: number, z: number) => number, h: number, larg: number, semente: number, flor = 0): void {
  const { m } = o;
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
  const r = sorteio(semente);
  const grama = acabamento('grama', '#7f9a55');
  const n = Math.max(1, Math.round(l / 3));
  for (let i = 0; i < n; i++) {
    const no = (t: number): readonly [number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const [p, q] = [no(i / n), no((i + 1) / n)];
    const y = chao((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
    m.entre(p, q, (c) => {
      m.caixa(0, c, y - 0.2, y + h * 0.92, -larg / 2, larg / 2, grama, m.simples ? 'fedtc' : 'ed');
      if (m.simples) return;
      // aparada na tesoura: um pano de folhas em cada lado, um pouco para fora do miolo
      const tom = () => misturarCor(cor(VERDES.cerca[0]), cor(VERDES.cerca[Math.floor(r() * 3)]!), 0.35);
      const [f, t, meio] = [larg / 2, y + h, Math.max(1, Math.round(c / 1.5))];
      for (let k = 0; k < meio; k++) {
        const [a0, a1] = [(c * k) / meio, (c * (k + 1)) / meio];
        const pano: readonly [number, number] = [0.62, Math.min(0.62, (0.62 * h * meio) / c)];
        o.x.tufo(m, [[a0, y - 0.1, f + 0.03], [a1, y - 0.1, f + 0.03], [a1, t, f], [a0, t, f]], 0, tom(), [0, 0.25, 1], pano);
        o.x.tufo(m, [[a1, y - 0.1, -f - 0.03], [a0, y - 0.1, -f - 0.03], [a0, t, -f], [a1, t, -f]], 0, tom(), [0, 0.25, -1], pano);
        o.x.tufo(m, [[a0, t - 0.02, f], [a1, t - 0.02, f], [a1, t - 0.02, -f], [a0, t - 0.02, -f]], 0, tom(), [0, 1, 0], [0.62, Math.min(0.62, (0.62 * larg * meio) / c)]);
      }
      m.caixa(0, c, y - 0.2, t - 0.05, -f + 0.03, f - 0.03, grama, 'ftc');
    });
  }
  if (m.simples) return;
  const k = Math.round(l * 1.1);
  for (let i = 0; i < k; i++) {
    const t = r();
    const [px, pz] = [a[0] + (b[0] - a[0]) * t + (r() - 0.5) * larg, a[1] + (b[1] - a[1]) * t + (r() - 0.5) * larg];
    const florida = r() < flor;
    tufo(o, [px, chao(px, pz) + h * entre(r, 0.7, 1), pz], entre(r, 0.35, 0.6), r, florida ? 3 : 0, cor(florida ? ['#c58ac9', '#e6dbe8', '#a86bb8'][Math.floor(r() * 3)]! : VERDES.cerca[Math.floor(r() * 3)]!), [0, 1, 0]);
  }
}

/** Moita redonda; com `folhas` compridas vira cica ou agave. */
export function moita(o: Planteiro, x: number, y: number, z: number, raio: number, semente: number, cica = false): void {
  const r = sorteio(semente);
  if (!cica) return copa(o, [x, y + raio * 0.6, z], raio, raio * 0.85, o.m.simples ? 6 : 16, raio * 1.15, r, 0, VERDES.cerca);
  const verde = acabamento('liso', '#3c5c2c', { aspereza: 0.8 });
  o.m.tubo([x, y - 0.1, z], [x, y + raio * 0.45, z], raio * 0.16, CASCA, 6);
  const n = 18;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.283 + r() * 0.2;
    const sobe = entre(r, 0.5, 1.1);
    const [c, s] = [Math.cos(a), Math.sin(a)];
    const b: P3 = [x, y + raio * 0.45, z];
    const j: P3 = [x + c * raio * 0.6, y + raio * (0.5 + sobe * 0.6), z + s * raio * 0.6];
    const p: P3 = [x + c * raio * 1.15, y + raio * (0.35 + sobe * 0.35), z + s * raio * 1.15];
    const w = raio * 0.09;
    for (const [q0, q1] of [[b, j], [j, p]] as const) {
      const f: P3[] = [[q0[0] - s * w, q0[1], q0[2] + c * w], [q0[0] + s * w, q0[1], q0[2] - c * w], [q1[0] + s * w, q1[1], q1[2] - c * w], [q1[0] - s * w, q1[1], q1[2] + c * w]];
      o.m.face(f, verde);
      o.m.face([...f].reverse(), verde);
    }
  }
}
