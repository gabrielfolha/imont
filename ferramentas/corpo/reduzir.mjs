// Reduz a malha juntando pontos: um some e o vizinho fica onde está. Assim a malha de longe usa os mesmos pontos da de perto.

/** Soma dos quadrados das distâncias aos planos dos triângulos: 10 números por ponto e por forma. */
function somarPlano(Q, i, n, d, w) {
  const [a, b, c] = n;
  const o = i * 10;
  Q[o] += w * a * a; Q[o + 1] += w * a * b; Q[o + 2] += w * a * c; Q[o + 3] += w * a * d;
  Q[o + 4] += w * b * b; Q[o + 5] += w * b * c; Q[o + 6] += w * b * d;
  Q[o + 7] += w * c * c; Q[o + 8] += w * c * d; Q[o + 9] += w * d * d;
}
const erro = (Q, i, x, y, z) => {
  const o = i * 10;
  return Q[o] * x * x + 2 * Q[o + 1] * x * y + 2 * Q[o + 2] * x * z + 2 * Q[o + 3] * x + Q[o + 4] * y * y + 2 * Q[o + 5] * y * z + 2 * Q[o + 6] * y + Q[o + 7] * z * z + 2 * Q[o + 8] * z + Q[o + 9];
};

/**
 * `formas`: posições em várias pessoas (o corte tem de servir a todas). `regiao`: de cada triângulo.
 * `metas`: por nível, quantos triângulos cada região pode ter. Devolve os triângulos de cada nível.
 */
export function reduzir({ formas, tri, regiao, noMeio, fino, metas, regular }) {
  const n = formas[0].length / 3;
  const faces = Array.from({ length: tri.length / 3 }, (_, t) => [tri[t * 3], tri[t * 3 + 1], tri[t * 3 + 2]]);
  const viva = new Uint8Array(faces.length).fill(1);
  const de = Array.from({ length: n }, () => new Set());
  faces.forEach((f, t) => f.forEach((i) => de[i].add(t)));
  const Qs = formas.map(() => new Float64Array(n * 10));
  const normal = (p, [a, b, c]) => {
    const [ux, uy, uz, vx, vy, vz] = [p[b * 3] - p[a * 3], p[b * 3 + 1] - p[a * 3 + 1], p[b * 3 + 2] - p[a * 3 + 2], p[c * 3] - p[a * 3], p[c * 3 + 1] - p[a * 3 + 1], p[c * 3 + 2] - p[a * 3 + 2]];
    const v = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
    const l = Math.hypot(...v);
    return { v: l > 1e-12 ? v.map((x) => x / l) : [0, 0, 0], area: l / 2 };
  };
  const chaveDe = (a, b) => (a < b ? a * n + b : b * n + a);
  const lados = new Map();
  faces.forEach((f) => { for (let k = 0; k < 3; k++) { const c = chaveDe(f[k], f[(k + 1) % 3]); lados.set(c, (lados.get(c) ?? 0) + 1); } });
  formas.forEach((p, s) => faces.forEach((f) => {
    const { v, area } = normal(p, f);
    const w = area * (fino[f[0]] + fino[f[1]] + fino[f[2]]) / 3;
    const d = -(v[0] * p[f[0] * 3] + v[1] * p[f[0] * 3 + 1] + v[2] * p[f[0] * 3 + 2]);
    for (const i of f) somarPlano(Qs[s], i, v, d, w);
    // beira aberta: um plano em pé segura o contorno
    for (let k = 0; k < 3; k++) {
      const [i, j] = [f[k], f[(k + 1) % 3]];
      if (lados.get(chaveDe(i, j)) !== 1) continue;
      const e = [0, 1, 2].map((q) => p[j * 3 + q] - p[i * 3 + q]);
      const m = [e[1] * v[2] - e[2] * v[1], e[2] * v[0] - e[0] * v[2], e[0] * v[1] - e[1] * v[0]];
      const l = Math.hypot(...m) || 1;
      const u = m.map((x) => x / l);
      const du = -(u[0] * p[i * 3] + u[1] * p[i * 3 + 1] + u[2] * p[i * 3 + 2]);
      for (const q of [i, j]) somarPlano(Qs[s], q, u, du, l * l * 2);
    }
  }));
  const regioesDe = (i) => new Set([...de[i]].map((t) => regiao[t]));
  const vizinhos = (i) => { const s = new Set(); for (const t of de[i]) for (const j of faces[t]) if (j !== i) s.add(j); return s; };
  const naBeira = (i, j) => { let c = 0; for (const t of de[i]) if (faces[t].includes(j)) c++; return c === 1; };
  const beira = (i) => { for (const j of vizinhos(i)) if (naBeira(i, j)) return true; return false; };

  const custo = (u, v) => {
    if (noMeio[u] && !noMeio[v]) return Infinity;
    const bu = beira(u);
    if (bu && !naBeira(u, v)) return Infinity;
    const [ru, rv] = [regioesDe(u), regioesDe(v)];
    for (const r of ru) if (!rv.has(r)) return Infinity;
    // liga só o que não fecha buraco nem dobra a malha
    const [vu, vv] = [vizinhos(u), vizinhos(v)];
    let comuns = 0;
    for (const x of vu) if (vv.has(x)) comuns++;
    if (comuns !== (naBeira(u, v) ? 1 : 2)) return Infinity;
    let c = 0;
    formas.forEach((p, s) => { const [x, y, z] = [p[v * 3], p[v * 3 + 1], p[v * 3 + 2]]; c += erro(Qs[s], u, x, y, z) + erro(Qs[s], v, x, y, z); });
    for (const p of formas.slice(0, 2)) for (const t of de[u]) {
      const f = faces[t];
      if (f.includes(v)) continue;
      const g = f.map((x) => (x === u ? v : x));
      const [a, b] = [normal(p, f), normal(p, g)];
      if (b.area < 1e-9 || a.v[0] * b.v[0] + a.v[1] * b.v[1] + a.v[2] * b.v[2] < 0.35) return Infinity;
      // triângulo muito fino estraga a dobra do pano
      const l = Math.max(...[0, 1, 2].map((k) => Math.hypot(...[0, 1, 2].map((q) => p[g[k] * 3 + q] - p[g[(k + 1) % 3] * 3 + q]))));
      if ((2 * b.area) / (l * l) < 0.09) return Infinity;
    }
    const p = formas[0];
    const l2 = [0, 1, 2].reduce((t, q) => t + (p[u * 3 + q] - p[v * 3 + q]) ** 2, 0);
    return Math.abs(c) + regular * l2 * l2 * fino[u];
  };

  // fila de prioridade com cópias velhas: cada ponto tem uma versão
  const versao = new Uint32Array(n);
  const fila = [];
  const menor = (a, b) => a[0] < b[0];
  const por = (x) => { let i = fila.push(x) - 1; while (i > 0) { const q = (i - 1) >> 1; if (!menor(fila[i], fila[q])) break; [fila[i], fila[q]] = [fila[q], fila[i]]; i = q; } };
  const tirar = () => {
    const r = fila[0];
    const f = fila.pop();
    if (fila.length) { fila[0] = f; let i = 0; for (;;) { let m = i; for (const c of [i * 2 + 1, i * 2 + 2]) if (c < fila.length && menor(fila[c], fila[m])) m = c; if (m === i) break; [fila[i], fila[m]] = [fila[m], fila[i]]; i = m; } }
    return r;
  };
  const tentar = (u) => { let [m, q] = [Infinity, -1]; for (const v of vizinhos(u)) { const c = custo(u, v); if (c < m) [m, q] = [c, v]; } if (q >= 0) por([m, u, q, versao[u]]); };

  const quantos = {};
  regiao.forEach((r) => { quantos[r] = (quantos[r] ?? 0) + 1; });
  const niveis = [];
  for (const meta of metas) {
    fila.length = 0;
    for (let i = 0; i < n; i++) if (de[i].size) tentar(i);
    while (fila.length) {
      const [, u, v, q] = tirar();
      if (q !== versao[u] || !de[u].size) continue;
      const rs = [...regioesDe(u)];
      if (rs.every((r) => quantos[r] <= meta[r])) continue;
      const some = [...de[u]].filter((t) => faces[t].includes(v));
      const tocados = vizinhos(u);
      for (const t of some) { viva[t] = 0; quantos[regiao[t]]--; for (const x of faces[t]) de[x].delete(t); }
      for (const t of [...de[u]]) { faces[t] = faces[t].map((x) => (x === u ? v : x)); de[v].add(t); }
      de[u].clear();
      Qs.forEach((Q) => { for (let k = 0; k < 10; k++) Q[v * 10 + k] += Q[u * 10 + k]; });
      tocados.add(v);
      for (const x of vizinhos(v)) tocados.add(x);
      for (const x of tocados) { versao[x]++; if (de[x].size) tentar(x); }
    }
    niveis.push(faces.filter((_, t) => viva[t]).map((f) => [...f]));
  }
  return { niveis, quantos };
}
