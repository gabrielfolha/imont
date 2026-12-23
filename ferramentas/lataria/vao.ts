/** Mede, malha com malha, o ar que se vê entre dois carros. */

/** Um carro no chão: meio do entre-eixos e para onde aponta. */
export interface Pose {
  x: number;
  z: number;
  rumo: number;
}

/** Lado da casa do mapa de triângulos: vão maior que isto não interessa. */
const CASA = 0.04;
/** Distância entre um ponto medido e outro em cima de um triângulo. */
const MIUDO = 0.006;

type Caixa = [x0: number, y0: number, z0: number, x1: number, y1: number, z1: number];

const caixaDe = (t: Float32Array, i: number, n = 9): Caixa => {
  const c: Caixa = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let k = i; k < i + n; k++) {
    const e = (k - i) % 3;
    c[e] = Math.min(c[e]!, t[k]!);
    c[e + 3] = Math.max(c[e + 3]!, t[k]!);
  }
  return c;
};
const separadas = (a: Caixa, b: Caixa, folga: number) => [0, 1, 2].some((e) => a[e]! > b[e + 3]! + folga || a[e + 3]! < b[e]! - folga);

/** Os triângulos que passam por dentro da caixa. */
function dentro(t: Float32Array, caixa: Caixa, folga: number): Float32Array {
  const s: number[] = [];
  for (let i = 0; i < t.length; i += 9) if (!separadas(caixaDe(t, i), caixa, folga)) for (let k = 0; k < 9; k++) s.push(t[i + k]!);
  return new Float32Array(s);
}

const chave = (i: number, j: number, k: number) => ((i + 512) * 1024 + (k + 512)) * 256 + j + 64;

/** Quadrado da distância de um ponto a um triângulo. */
function atePonto(t: Float32Array, i: number, px: number, py: number, pz: number): number {
  const [ax, ay, az] = [t[i]!, t[i + 1]!, t[i + 2]!];
  const [ux, uy, uz] = [t[i + 3]! - ax, t[i + 4]! - ay, t[i + 5]! - az];
  const [vx, vy, vz] = [t[i + 6]! - ax, t[i + 7]! - ay, t[i + 8]! - az];
  const [wx, wy, wz] = [px - ax, py - ay, pz - az];
  const [uu, uv, vv] = [ux * ux + uy * uy + uz * uz, ux * vx + uy * vy + uz * vz, vx * vx + vy * vy + vz * vz];
  const [wu, wv] = [wx * ux + wy * uy + wz * uz, wx * vx + wy * vy + wz * vz];
  const d = uu * vv - uv * uv;
  let [s, r] = d > 1e-14 ? [(wu * vv - wv * uv) / d, (wv * uu - wu * uv) / d] : [-1, -1];
  if (s < 0 || r < 0 || s + r > 1) {
    // fora do miolo: o mais perto está num dos três lados
    let menor = Infinity;
    const lado = (s0: number, r0: number, ds: number, dr: number) => {
      const [ex, ey, ez] = [ux * ds + vx * dr, uy * ds + vy * dr, uz * ds + vz * dr];
      const [qx, qy, qz] = [wx - ux * s0 - vx * r0, wy - uy * s0 - vy * r0, wz - uz * s0 - vz * r0];
      const k = Math.min(1, Math.max(0, (qx * ex + qy * ey + qz * ez) / (ex * ex + ey * ey + ez * ez || 1)));
      menor = Math.min(menor, (qx - ex * k) ** 2 + (qy - ey * k) ** 2 + (qz - ez * k) ** 2);
    };
    lado(0, 0, 1, 0);
    lado(0, 0, 0, 1);
    lado(1, 0, -1, 1);
    return menor;
  }
  return (wx - ux * s - vx * r) ** 2 + (wy - uy * s - vy * r) ** 2 + (wz - uz * s - vz * r) ** 2;
}

/** O menor vão entre a malha `a`, parada na origem, e a `b` nesta pose, em metros; acima de `CASA`, infinito. */
export function vaoEntre(a: Float32Array, b: Float32Array, { x, z, rumo }: Pose): { vao: number; onde: [number, number, number] } {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const la = new Float32Array(b.length);
  for (let i = 0; i < b.length; i += 3) {
    la[i] = x + b[i]! * c + b[i + 2]! * s;
    la[i + 1] = b[i + 1]!;
    la[i + 2] = z - b[i]! * s + b[i + 2]! * c;
  }
  const perto = dentro(la, caixaDe(a, 0, a.length), CASA);
  if (!perto.length) return { vao: Infinity, onde: [0, 0, 0] };
  const alvo = dentro(a, caixaDe(perto, 0, perto.length), CASA);
  const casas = new Map<number, number[]>();
  const casa = (v: number) => Math.floor(v / CASA);
  for (let i = 0; i < alvo.length; i += 9) {
    const q = caixaDe(alvo, i).map(casa) as Caixa;
    for (let m = q[0]; m <= q[3]; m++) for (let n = q[1]; n <= q[4]; n++) for (let o = q[2]; o <= q[5]; o++) {
      const k = chave(m, n, o);
      const l = casas.get(k);
      if (l) l.push(i);
      else casas.set(k, [i]);
    }
  }
  let menor = CASA * CASA;
  let onde: [number, number, number] | null = null;
  const vistos = new Set<number>();
  const medir = (px: number, py: number, pz: number) => {
    const r = Math.sqrt(menor);
    for (let m = casa(px - r); m <= casa(px + r); m++) for (let n = casa(py - r); n <= casa(py + r); n++) for (let o = casa(pz - r); o <= casa(pz + r); o++) {
      const l = casas.get(chave(m, n, o));
      if (l) for (const i of l) {
        const d = atePonto(alvo, i, px, py, pz);
        if (d < menor) [menor, onde] = [d, [px, py, pz]];
      }
    }
  };
  for (let i = 0; i < perto.length; i += 9) {
    const p = perto.subarray(i, i + 9);
    const lado = (u: number, v: number) => Math.hypot(p[u]! - p[v]!, p[u + 1]! - p[v + 1]!, p[u + 2]! - p[v + 2]!);
    const n = Math.max(1, Math.ceil(Math.max(lado(0, 3), lado(3, 6), lado(6, 0)) / MIUDO));
    for (let e = 0; e <= n; e++) for (let f = 0; f <= n - e; f++) {
      const [u, v] = [e / n, f / n];
      const w = 1 - u - v;
      const [px, py, pz] = [p[0]! * w + p[3]! * u + p[6]! * v, p[1]! * w + p[4]! * u + p[7]! * v, p[2]! * w + p[5]! * u + p[8]! * v];
      // muito triângulo cai na mesma casinha: um ponto por milímetro e meio basta
      const k = (Math.round(px / 0.0015) + 1e4) * 4e8 + (Math.round(pz / 0.0015) + 1e4) * 2e4 + Math.round(py / 0.0015);
      if (vistos.has(k)) continue;
      vistos.add(k);
      medir(px, py, pz);
    }
  }
  return onde ? { vao: Math.sqrt(menor), onde } : { vao: Infinity, onde: [0, 0, 0] };
}
