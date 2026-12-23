// Pano de mentira: um tubo de tecido em volta de um membro, com sobra em alguns lugares. Solto, ele amassa sozinho.
// Devolve quanto cada ponto do pano se afasta da forma lisa: é daí que saem as pregas da roupa.

/** Ruído liso que dá a volta em u, para o pano não amassar igual dos dois lados. */
export function ruido(semente) {
  const t = Array.from({ length: 64 * 64 }, (_, i) => { const x = Math.sin((i + 1) * 12.9898 + semente * 78.233) * 43758.5453; return x - Math.floor(x); });
  return (u, v, nu, nv) => {
    const [x, y] = [u * nu, v * nv];
    const [x0, y0] = [Math.floor(x), Math.floor(y)];
    const s = (a) => a * a * (3 - 2 * a);
    const [fx, fy] = [s(x - x0), s(y - y0)];
    const q = (a, b) => t[(((b % 64) + 64) % 64) * 64 + ((((a % nu) + nu) % nu) % 64)];
    return (q(x0, y0) * (1 - fx) + q(x0 + 1, y0) * fx) * (1 - fy) + (q(x0, y0 + 1) * (1 - fx) + q(x0 + 1, y0 + 1) * fx) * fy;
  };
}

/**
 * `o.raio(v)` é o raio do pano; `o.corpo(v, a)` o do corpo por dentro (a = 0 na frente); `o.longo` o comprimento em metros;
 * `o.sobraV(u, v)` e `o.sobraU(u, v)` quanto pano sobra ao longo e em volta (0,1 é 10%); `o.torce(u, v)` puxa de viés;
 * `o.fim` prende a barra de baixo no raio dado.
 */
export function cair(o) {
  const { N, M, longo } = o;
  const n = N * (M + 1);
  const p = new Float64Array(n * 3);
  const q = new Float64Array(n * 3);
  const id = (i, j) => (((i % N) + N) % N) + j * N;
  const r = ruido(o.semente);
  const eixo = o.eixo ?? (() => 0);
  for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) {
    const [u, v] = [i / N, j / M];
    const a = u * Math.PI * 2;
    const raio = (j === M && o.fim ? o.fim : o.raio(v)) + (j > 0 && j < M ? (r(u, v, 9, 14) - 0.5) * 0.006 : 0);
    const c = id(i, j) * 3;
    p[c] = Math.sin(a) * raio;
    p[c + 1] = -v * longo;
    p[c + 2] = Math.cos(a) * raio + eixo(v);
  }
  q.set(p);
  // molas: ao longo, em volta, na diagonal, e as compridas que não deixam o pano vincar fino demais
  const liga = [];
  const mola = (a, b, l, k) => liga.push(a, b, l, k);
  for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) {
    const [u, v] = [i / N, j / M];
    const du = ((Math.PI * 2 * o.raio(v)) / N) * (1 + (o.sobraU?.(u, v) ?? 0));
    const dv = (longo / M) * (1 + (o.sobraV?.(u, v) ?? 0));
    mola(id(i, j), id(i + 1, j), du, 1);
    if (j < M) {
      mola(id(i, j), id(i, j + 1), dv, 1);
      const vies = (o.torce?.(u, v) ?? 0) * dv;
      mola(id(i, j), id(i + 1, j + 1), Math.hypot(du + vies, dv), 0.25);
      mola(id(i + 1, j), id(i, j + 1), Math.hypot(du - vies, dv), 0.25);
    }
    for (const [w, k] of o.dureza) {
      mola(id(i, j), id(i + w, j), du * w, k);
      if (j + w <= M) mola(id(i, j), id(i, j + w), dv * w, k);
    }
  }
  const L = Float64Array.from(liga);
  const preso = (j) => j === 0 || (j === M && o.fim);
  const solto = new Uint8Array(n);
  for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) solto[id(i, j)] = preso(j) ? 0 : 1;
  const g = (o.peso ?? 9.8) / 3600;
  for (let t = 0; t < o.passos; t++) {
    for (let c = 0; c < n * 3; c += 3) {
      if (!solto[c / 3]) continue;
      for (let k = 0; k < 3; k++) { const x = p[c + k]; p[c + k] += (x - q[c + k]) * 0.93 - (k === 1 ? g : 0); q[c + k] = x; }
      // o atrito com o corpo não deixa o pano escorrer todo para baixo
      p[c + 1] += (-(Math.floor(c / 3 / N) / M) * longo - p[c + 1]) * (o.gruda ?? 0.03);
    }
    for (let volta = 0; volta < 5; volta++) {
      for (let e = 0; e < L.length; e += 4) {
        const [a, b] = [L[e] * 3, L[e + 1] * 3];
        const [x, y, z] = [p[b] - p[a], p[b + 1] - p[a + 1], p[b + 2] - p[a + 2]];
        const d = Math.sqrt(x * x + y * y + z * z) || 1e-9;
        const f = ((d - L[e + 2]) / d) * L[e + 3];
        const [wa, wb] = [solto[L[e]], solto[L[e + 1]]];
        if (!(wa + wb)) continue;
        const s = f / (wa + wb);
        p[a] += x * s * wa; p[a + 1] += y * s * wa; p[a + 2] += z * s * wa;
        p[b] -= x * s * wb; p[b + 1] -= y * s * wb; p[b + 2] -= z * s * wb;
      }
      for (let c = 0; c < n; c++) {
        if (!solto[c]) continue;
        const k = c * 3;
        const v = Math.min(1, Math.max(0, -p[k + 1] / longo));
        const [x, z] = [p[k], p[k + 2] - eixo(v)];
        const d = Math.hypot(x, z) || 1e-6;
        const min = o.corpo(v, Math.atan2(x, z));
        const max = o.raio(v) + 0.03;
        if (d < min || d > max) {
          const s = (d < min ? min : max) / d;
          p[k] = x * s; p[k + 2] = z * s + eixo(v);
          // o corpo segura um pouco o pano que encosta nele
          for (const h of [0, 1, 2]) q[k + h] += (p[k + h] - q[k + h]) * 0.3;
        }
      }
    }
  }
  const h = new Float64Array(n);
  for (let j = 0; j <= M; j++) for (let i = 0; i < N; i++) { const k = id(i, j) * 3; const v = Math.min(1, Math.max(0, -p[k + 1] / longo)); h[id(i, j)] = Math.hypot(p[k], p[k + 2] - eixo(v)); }
  return h;
}

/** Tira do relevo a forma larga (que já é a da roupa) e deixa só as pregas. */
export function soPregas(h, N, M, largoU, largoV) {
  const borra = (a, w, passo, n, outro, volta) => {
    const r = new Float64Array(a.length);
    for (let k = 0; k < outro; k++) for (let i = 0; i < n; i++) {
      let [s, t] = [0, 0];
      for (let d = -w; d <= w; d++) {
        let q = i + d;
        if (volta) q = ((q % n) + n) % n;
        else if (q < 0 || q >= n) continue;
        const f = Math.exp((-3 * d * d) / (w * w));
        s += f * a[passo(q, k)];
        t += f;
      }
      r[passo(i, k)] = s / t;
    }
    return r;
  };
  const deU = (i, k) => k * N + i;
  const deV = (j, k) => j * N + k;
  const liso = borra(borra(h, largoU, deU, N, M + 1, true), largoV, deV, M + 1, N, false);
  return h.map((x, i) => x - liso[i]);
}
