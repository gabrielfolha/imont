/** Desembrulha a meia carroceria, espelha e junta rodas, retrovisores e a escada do Quadradinho. */
import { BufferAttribute, BufferGeometry, Color } from 'three';
import { METAL, PECA, PINTURA, PNEU, PRETO, TINTAS, VIDRO } from './material';
import { MEDIDAS } from './medidas';
import type { Medidas } from './medidas';

type P3 = readonly [number, number, number];
interface Face {
  p: readonly [P3, P3, P3];
  tinta: number;
  /** Cor que não está nas tintas (aro). */
  cor?: Color;
  /** Faces de grupos diferentes nunca dividem a normal: a roda não amacia a lataria. */
  grupo: number;
}

const bytes = (t: string) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));

/** Vértices em milímetros (3 x int16), índices (1 ou 2 bytes) e o material de cada triângulo. */
function carroceria(texto: string): Face[] {
  const b = bytes(texto);
  const d = new DataView(b.buffer);
  const [nv, nf] = [d.getUint16(0, true), d.getUint16(2, true)];
  const v = Array.from({ length: nv }, (_, i): P3 => [d.getInt16(4 + i * 6, true) / 1000, d.getInt16(6 + i * 6, true) / 1000, d.getInt16(8 + i * 6, true) / 1000]);
  const o = 4 + nv * 6;
  const l = nv < 256 ? 1 : 2;
  const indice = (k: number) => v[l === 1 ? d.getUint8(o + k) : d.getUint16(o + k * 2, true)]!;
  const faces: Face[] = [];
  for (let f = 0; f < nf; f++) {
    const [p0, p1, p2] = [indice(f * 3), indice(f * 3 + 1), indice(f * 3 + 2)];
    const tinta = d.getUint8(o + nf * 3 * l + f);
    const outro = ([x, y, z]: P3): P3 => [-x, y, z];
    faces.push({ p: [p0, p1, p2], tinta, grupo: 0 }, { p: [outro(p0), outro(p2), outro(p1)], tinta, grupo: 0 });
  }
  return faces;
}

/** Quadrilátero em ordem anti-horária para quem olha de fora. */
const quad = (faces: Face[], a: P3, b: P3, c: P3, d: P3, resto: Omit<Face, 'p'>) => faces.push({ p: [a, b, c], ...resto }, { p: [a, c, d], ...resto });

function rodas(faces: Face[], m: Medidas, perto: boolean) {
  const [r, largura, ze, aro] = m.roda as [number, number, number, number];
  const cor = new Color(m.aro[0]! / 255, m.aro[1]! / 255, m.aro[2]! / 255).convertSRGBToLinear();
  const [claro, escuro] = [cor.clone().multiplyScalar(1.35), cor.clone().multiplyScalar(0.3)];
  let grupo = 10;
  for (const [i, z0] of [ze, -ze].entries()) {
    const [bitola, vao, lataria] = m.eixos.slice(i * 3, i * 3 + 3) as [number, number, number];
    for (const s of [1, -1]) {
      grupo += 4;
      const n = perto ? 15 : 8;
      // de perto o pneu está no lugar dele, dentro do vão; de longe é um disco por cima da lataria que já faz o escuro do vão
      const x = perto ? bitola + largura / 2 : Math.min(Math.max(lataria, bitola + largura / 2), m.eixos[6]! + 0.003);
      const dentro = bitola - largura / 2;
      const ponto = (k: number, raio: number, px: number): P3 => {
        const a = (s * (k + 0.5) * 2 * Math.PI) / n;
        return [s * px, r - raio * Math.cos(a), z0 - raio * Math.sin(a)];
      };
      const fora = (k: number) => {
        const y = Math.cos(((k + 0.5) * 2 * Math.PI) / n);
        return perto ? r / Math.cos(Math.PI / n) : y > 0.9 ? r / Math.cos(Math.PI / n) : y > 0 ? r * 1.04 : vao;
      };
      const fatia = (centro: P3, raio: number, px: number, k: number, resto: Omit<Face, 'p'>) => faces.push({ p: [centro, ponto(k, raio, px), ponto(k + 1, raio, px)], ...resto });
      if (perto) {
        for (let k = 0; k < n; k++) {
          const raio = fora(k);
          quad(faces, ponto(k, raio, x - 0.02), ponto(k, raio, dentro), ponto(k + 1, raio, dentro), ponto(k + 1, raio, x - 0.02), { tinta: PNEU, grupo });
          quad(faces, ponto(k, raio, x - 0.02), ponto(k + 1, raio, x - 0.02), ponto(k + 1, aro, x), ponto(k, aro, x), { tinta: PNEU, grupo: grupo + 1 });
          quad(faces, ponto(k, aro, x), ponto(k + 1, aro, x), ponto(k + 1, aro * 0.86, x - 0.015), ponto(k, aro * 0.86, x - 0.015), { tinta: METAL, cor, grupo: grupo + 2 });
          fatia([s * (x - 0.03), r, z0], aro * 0.86, x - 0.015, k, { tinta: METAL, cor: k % 3 ? claro : escuro, grupo: grupo + 3 });
        }
        continue;
      }
      const disco = Array.from({ length: n }, (_, k) => ponto(k, fora(k), x));
      for (let k = 1; k < n - 1; k++) faces.push({ p: [disco[0]!, disco[k]!, disco[k + 1]!], tinta: PNEU, grupo });
      const hexa = Array.from({ length: 6 }, (_, k): P3 => [s * (x + 0.006), r - aro * 1.03 * Math.cos((s * k * Math.PI) / 3), z0 - aro * 1.03 * Math.sin((s * k * Math.PI) / 3)]);
      for (let k = 1; k < 5; k++) faces.push({ p: [hexa[0]!, hexa[k]!, hexa[k + 1]!], tinta: METAL, cor, grupo: grupo + 1 });
      // a banda de rodagem, do chão até a altura do eixo: é o que se vê de frente e de trás
      const banda = [-90, -30, 30, 90].map((g) => [r - r * 1.06 * Math.cos((g * Math.PI) / 180), z0 - s * r * 1.03 * Math.sin((g * Math.PI) / 180)] as const);
      for (let k = 0; k < 3; k++) {
        const [[ya, za], [yb, zb]] = [banda[k]!, banda[k + 1]!];
        quad(faces, [s * x, ya, za], [s * dentro, ya, za], [s * dentro, yb, zb], [s * x, yb, zb], { tinta: PNEU, grupo: grupo + 2 });
      }
    }
  }
}

/** Caixa que afina para a frente, sem o lado que encosta no carro. */
function retrovisores(faces: Face[], m: Medidas, perto: boolean) {
  const [centro, cy, cz, largura, a, tinta] = m.espelho as [number, number, number, number, number, number];
  // a casca vai até a porta; a do ônibus fica pendurada na frente
  const meia = m.eixos[6]!;
  const [fora, dentro] = [centro + largura / 2, Math.min(centro - largura / 2, meia > 1.1 ? 9 : 0.88 * meia)];
  const [cx, l] = [(fora + dentro) / 2, fora - dentro];
  for (const s of [1, -1]) {
    const c = (u: number, v: number, w: number): P3 => {
      const k = w ? 0.72 : 1;
      return [s * (cx + (u * k * (l + 0.03)) / 2 - (w ? 0.02 : 0)), cy + (v * k * (a + 0.03)) / 2, cz + (w ? 0.1 : -0.012)];
    };
    const face = (p: [P3, P3, P3, P3], t: number, g: number) => {
      const q = s > 0 ? p : ([p[3], p[2], p[1], p[0]] as const);
      quad(faces, q[0], q[1], q[2], q[3], { tinta: t, grupo: g });
    };
    const g = 60 + (s > 0 ? 0 : 5);
    face([c(1, -1, 0), c(-1, -1, 0), c(-1, 1, 0), c(1, 1, 0)], VIDRO, g);
    face([c(-1, -1, 1), c(1, -1, 1), c(1, 1, 1), c(-1, 1, 1)], tinta, g + 1);
    face([c(1, -1, 1), c(1, -1, 0), c(1, 1, 0), c(1, 1, 1)], tinta, g + 1);
    face([c(-1, 1, 1), c(1, 1, 1), c(1, 1, 0), c(-1, 1, 0)], tinta, g + 1);
    if (!perto) continue;
    face([c(-1, -1, 0), c(1, -1, 0), c(1, -1, 1), c(-1, -1, 1)], tinta, g + 1);
    face([c(-1, -1, 0), c(-1, -1, 1), c(-1, 1, 1), c(-1, 1, 0)], tinta, g + 1);
  }
}

/** Escada de dois lances em duas travessas (src/carros/quadradinho/escada.ts). */
function escada(faces: Face[], perto: boolean) {
  const [y, z0, z1] = [1.5, -1.72, 0.86];
  let g = 80;
  // lados: y em cima, x os dois lados (e só o esquerdo, d só o direito), z as pontas
  const caixa = (a: P3, b: P3, tinta: number, lados: string) => {
    g++;
    const p = (i: number, j: number, k: number): P3 => [i ? b[0] : a[0], j ? b[1] : a[1], k ? b[2] : a[2]];
    if (lados.includes('y')) quad(faces, p(0, 1, 1), p(1, 1, 1), p(1, 1, 0), p(0, 1, 0), { tinta, grupo: g });
    if (/[xe]/.test(lados)) quad(faces, p(1, 0, 1), p(1, 0, 0), p(1, 1, 0), p(1, 1, 1), { tinta, grupo: g });
    if (/[xd]/.test(lados)) quad(faces, p(0, 0, 0), p(0, 0, 1), p(0, 1, 1), p(0, 1, 0), { tinta, grupo: g });
    if (lados.includes('z')) {
      quad(faces, p(0, 0, 1), p(1, 0, 1), p(1, 1, 1), p(0, 1, 1), { tinta, grupo: g });
      quad(faces, p(1, 0, 0), p(0, 0, 0), p(0, 1, 0), p(1, 1, 0), { tinta, grupo: g });
    }
  };
  for (const s of [-1, 1]) caixa([0.035 + s * 0.2 - 0.02, y, z0], [0.035 + s * 0.2 + 0.02, y + 0.13, z1], METAL, perto ? 'xyz' : s > 0 ? 'ye' : 'yd');
  if (!perto) return;
  for (let z = z0 + 0.14; z < z1; z += 0.3) caixa([-0.145, y + 0.03, z - 0.014], [0.215, y + 0.1, z + 0.014], METAL, 'yz');
  for (const z of [0.02, -0.98]) {
    caixa([-0.49, y - 0.025, z - 0.0125], [0.49, y, z + 0.0125], PRETO, 'xyz');
    for (const s of [-1, 1]) caixa([s * 0.49 - 0.02, y - 0.1, z - 0.02], [s * 0.49 + 0.02, y, z + 0.02], PRETO, 'xz');
  }
}

/** Quina com mais que isto entre as faces fica viva. */
const QUINA = Math.cos((38 * Math.PI) / 180);

/** Junta tudo numa geometria: normal macia dentro de cada pedaço, viva nas quinas, e a cor de cada peça no vértice. */
function costurar(faces: readonly Face[]): BufferGeometry {
  const chave = ([x, y, z]: P3, g: number) => `${Math.round(x * 2000)},${Math.round(y * 2000)},${Math.round(z * 2000)},${g}`;
  const normais = faces.map(({ p: [a, b, c] }) => {
    const [ux, uy, uz, vx, vy, vz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2], c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const;
    const area = Math.hypot(...n);
    return { n: n.map((x) => x / (area || 1)) as unknown as P3, area };
  });
  const emVolta = new Map<string, number[]>();
  faces.forEach((f, i) => f.p.forEach((p) => { const k = chave(p, f.grupo); (emVolta.get(k) ?? emVolta.set(k, []).get(k)!).push(i); }));
  const [pos, nor, cor, bri, idx]: number[][] = [[], [], [], [], []];
  const feitos = new Map<string, number>();
  const c = new Color();
  faces.forEach((f, i) => {
    const { n, area } = normais[i]!;
    if (area < 1e-9) return;
    const [hex, aspereza, metal] = TINTAS[f.tinta]!;
    if (f.cor) c.copy(f.cor);
    else c.set(hex);
    const peca = f.tinta === PINTURA ? PECA.pintura : f.tinta === PNEU ? PECA.pneu : f.cor ? PECA.aro : PECA.resto;
    for (const p of f.p) {
      const s = [0, 0, 0];
      for (const j of emVolta.get(chave(p, f.grupo))!) {
        const o = normais[j]!;
        if (o.n[0] * n[0] + o.n[1] * n[1] + o.n[2] * n[2] > QUINA) for (let k = 0; k < 3; k++) s[k]! += o.n[k]! * o.area;
      }
      const l = Math.hypot(...s) || 1;
      const m = s.map((x) => x / l);
      const k = `${chave(p, f.grupo)},${m.map((x) => Math.round(x * 100)).join()},${f.tinta},${c.getHex()}`;
      let v = feitos.get(k);
      if (v === undefined) {
        feitos.set(k, (v = pos!.length / 3));
        // perto do chão a chapa vê menos céu
        const sombra = f.tinta === PINTURA ? 0.62 + 0.38 * Math.min(1, Math.max(0, (p[1] - 0.12) / 0.45)) : 1;
        pos!.push(...p);
        nor!.push(...m);
        cor!.push(c.r * sombra, c.g * sombra, c.b * sombra, peca);
        bri!.push(aspereza, metal);
      }
      idx!.push(v);
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(pos!), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(nor!), 3));
  g.setAttribute('color', new BufferAttribute(new Float32Array(cor!), 4));
  g.setAttribute('brilho', new BufferAttribute(new Float32Array(bri!), 2));
  g.setIndex(idx!);
  g.computeBoundingBox();
  g.computeBoundingSphere();
  return g;
}

export function montar(id: string, texto: string, perto: boolean): BufferGeometry {
  const m = MEDIDAS[id]!;
  const faces = carroceria(texto);
  rodas(faces, m, perto);
  retrovisores(faces, m, perto);
  if (id === 'quadradinho') escada(faces, perto);
  const g = costurar(faces);
  g.name = `${id}-${perto ? 'meio' : 'longe'}`;
  return g;
}
