// Quanto de céu cada ponto vê: olha o corpo de muitas direções com um mapa de profundidade. O que ninguém vê sai da malha.
export function luzDoCeu(pos, tri, normal, pontos, direcoes = 110, alto = 1400) {
  const ve = new Float32Array(pontos);
  const total = new Float32Array(pontos);
  let vista = 0;
  for (let d = 0; d < direcoes; d++) {
    const y = 1 - (2 * d + 1) / direcoes;
    const a = d * 2.39996;
    const r = Math.sqrt(1 - y * y);
    const f = [Math.cos(a) * r, y, Math.sin(a) * r];
    const u0 = Math.abs(f[1]) > 0.9 ? [1, 0, 0] : [0, 1, 0];
    const lado = [f[1] * u0[2] - f[2] * u0[1], f[2] * u0[0] - f[0] * u0[2], f[0] * u0[1] - f[1] * u0[0]];
    const ln = Math.hypot(...lado);
    lado.forEach((x, k) => { lado[k] = x / ln; });
    const cima = [f[1] * lado[2] - f[2] * lado[1], f[2] * lado[0] - f[0] * lado[2], f[0] * lado[1] - f[1] * lado[0]];
    const n = pos.length / 3;
    const [X, Y, Z] = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
    const e = alto / 19;
    for (let i = 0; i < n; i++) {
      const [x, q, z] = [pos[i * 3], pos[i * 3 + 1] - 0.15, pos[i * 3 + 2]];
      X[i] = (x * lado[0] + q * lado[1] + z * lado[2]) * e + alto / 2;
      Y[i] = (x * cima[0] + q * cima[1] + z * cima[2]) * e + alto / 2;
      Z[i] = x * f[0] + q * f[1] + z * f[2];
    }
    const buf = new Float32Array(alto * alto).fill(-1e9);
    for (let t = 0; t < tri.length; t += 3) {
      const [i, j, k] = [tri[t], tri[t + 1], tri[t + 2]];
      const den = (X[j] - X[i]) * (Y[k] - Y[i]) - (X[k] - X[i]) * (Y[j] - Y[i]);
      if (Math.abs(den) < 1e-9) continue;
      const [x0, x1] = [Math.max(0, Math.ceil(Math.min(X[i], X[j], X[k]) - 0.5)), Math.min(alto - 1, Math.floor(Math.max(X[i], X[j], X[k]) + 0.5))];
      const [y0, y1] = [Math.max(0, Math.ceil(Math.min(Y[i], Y[j], Y[k]) - 0.5)), Math.min(alto - 1, Math.floor(Math.max(Y[i], Y[j], Y[k]) + 0.5))];
      for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) {
        const b = ((px - X[i]) * (Y[k] - Y[i]) - (X[k] - X[i]) * (py - Y[i])) / den;
        const c = ((X[j] - X[i]) * (py - Y[i]) - (px - X[i]) * (Y[j] - Y[i])) / den;
        if (b < -0.01 || c < -0.01 || b + c > 1.01) continue;
        const z = Z[i] + (Z[j] - Z[i]) * b + (Z[k] - Z[i]) * c;
        if (z > buf[py * alto + px]) buf[py * alto + px] = z;
      }
    }
    vista++;
    for (let i = 0; i < pontos; i++) {
      const c = normal[i * 3] * f[0] + normal[i * 3 + 1] * f[1] + normal[i * 3 + 2] * f[2];
      if (c <= 0) continue;
      // o céu clareia mais de cima do que de baixo
      const w = c * (0.65 + 0.35 * f[1]);
      total[i] += w;
      if (Z[i] > buf[Math.round(Y[i]) * alto + Math.round(X[i])] - 0.035) ve[i] += w;
    }
  }
  return ve.map((x, i) => (total[i] ? x / total[i] : 0));
}
