// Contas de recortar contorno de prédio: cortar por uma reta, tirar um pedaço ocupado, separar o que sobra dos dois lados de uma rua.
// Pontos em metros [x, z]. Nada aqui sabe de cidade, de rua nem de cadastro.

export const area = (p) => Math.abs(p.reduce((s, a, i) => { const b = p[(i + 1) % p.length]; return s + a[0] * b[1] - b[0] * a[1]; }, 0)) / 2;

export function dentro(x, z, p) {
  let sim = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [a, b] = [p[i], p[j]];
    if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) sim = !sim;
  }
  return sim;
}

/** Tira ponto repetido, ponto no meio de uma reta e a ida e volta pela mesma linha. */
export function limpar(p) {
  const l = [...p];
  for (let i = 0; i < l.length && l.length > 3; ) {
    const [a, b, c] = [l[(i + l.length - 1) % l.length], l[i], l[(i + 1) % l.length]];
    const [ux, uz, vx, vz] = [b[0] - a[0], b[1] - a[1], c[0] - b[0], c[1] - b[1]];
    const [n, m] = [Math.hypot(ux, uz), Math.hypot(vx, vz)];
    if (n < 0.08 || m < 0.08 || Math.abs(ux * vz - uz * vx) < 0.004 * n * m) { l.splice(i, 1); i = Math.max(0, i - 2); } else i++;
  }
  return l;
}

/**
 * Corta um contorno por uma reta e devolve os pedaços do lado em que (p - o)·n >= 0. Contorno com reentrância pode sair em mais
 * de um: cada um vem inteiro, sem a costura que um corte simples deixaria em cima da reta.
 */
export function cortarEm(p, ox, oz, nx, nz) {
  const d = p.map((a) => { const v = (a[0] - ox) * nx + (a[1] - oz) * nz; return Math.abs(v) < 1e-9 ? 1e-9 : v; });
  if (d.every((v) => v > 0)) return [p];
  if (d.every((v) => v < 0)) return [];
  const correntes = [];
  const inicio = d.findIndex((v, i) => v > 0 && d[(i + p.length - 1) % p.length] < 0);
  const cruza = (i) => {
    const j = (i + 1) % p.length;
    const f = d[i] / (d[i] - d[j]);
    return [p[i][0] + (p[j][0] - p[i][0]) * f, p[i][1] + (p[j][1] - p[i][1]) * f];
  };
  let atual = null;
  for (let k = 0; k < p.length; k++) {
    const i = (inicio + k) % p.length;
    const antes = (i + p.length - 1) % p.length;
    if (d[i] < 0) continue;
    if (d[antes] < 0) atual = [cruza(antes)];
    atual.push(p[i]);
    if (d[(i + 1) % p.length] < 0) { atual.push(cruza(i)); correntes.push(atual); }
  }
  // na reta, os cruzamentos se alternam: dentro entre o 1º e o 2º, fora entre o 2º e o 3º
  const ao = (q) => (q[0] - ox) * -nz + (q[1] - oz) * nx;
  const marcas = correntes.flatMap((c, i) => [{ i, entra: true, u: ao(c[0]) }, { i, entra: false, u: ao(c.at(-1)) }]).sort((a, b) => a.u - b.u);
  const seguinte = new Map();
  for (let k = 0; k + 1 < marcas.length; k += 2) {
    const [a, b] = [marcas[k], marcas[k + 1]];
    if (a.entra === b.entra) return [correntes.flat()];
    seguinte.set(a.entra ? b.i : a.i, a.entra ? a.i : b.i);
  }
  const feitas = new Set();
  const pedacos = [];
  for (let i = 0; i < correntes.length; i++) {
    const volta = [];
    for (let k = i; !feitas.has(k); k = seguinte.get(k)) { feitas.add(k); volta.push(...correntes[k]); }
    if (volta.length > 2) pedacos.push(volta);
  }
  return pedacos;
}

/** O maior pedaço do corte, limpo; vazio se não sobrou nada. */
export function cortar(p, ox, oz, nx, nz) {
  const maior = cortarEm(p, ox, oz, nx, nz).reduce((m, q) => (!m || area(q) > area(m) ? q : m), null);
  return maior ? maior.filter((a, i) => { const b = maior[(i + 1) % maior.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.08; }) : [];
}

/** A menor caixa em volta de um contorno, na direção de um dos lados dele: centro `o`, direção `u` e os limites. */
export function caixaDe(p) {
  let melhor = null;
  p.forEach((a, i) => {
    const b = p[(i + 1) % p.length];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (l < 0.5) return;
    const u = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
    const [us, vs] = [p.map((q) => q[0] * u[0] + q[1] * u[1]), p.map((q) => -q[0] * u[1] + q[1] * u[0])];
    const c = { u, u0: Math.min(...us), u1: Math.max(...us), v0: Math.min(...vs), v1: Math.max(...vs) };
    c.area = (c.u1 - c.u0) * (c.v1 - c.v0);
    if (!melhor || c.area < melhor.area) melhor = c;
  });
  return melhor;
}
/** O lado menor da caixa: contorno mais fino que isto não é prédio, é a beirada de um. */
export const finura = (p) => { const c = caixaDe(p); return c ? area(p) / Math.max(c.u1 - c.u0, c.v1 - c.v0) : 0; };

/** Tira de um contorno a caixa de outro prédio, com `folga` em volta: sobram até quatro lados. */
export function tirarCaixa(p, c, folga) {
  const [ux, uz] = c.u;
  // reta v = k (ou u = k) com o lado que fica
  const u = (l, k, s) => l.flatMap((q) => cortarEm(q, ux * k, uz * k, ux * s, uz * s));
  const v = (l, k, s) => l.flatMap((q) => cortarEm(q, -uz * k, ux * k, -uz * s, ux * s));
  const [u0, u1, v0, v1] = [c.u0 - folga, c.u1 + folga, c.v0 - folga, c.v1 + folga];
  const faixa = u(u([p], u0, 1), u1, -1);
  // caixa que não encosta no contorno não corta nada
  if (!v(v(faixa, v0, 1), v1, -1).some((q) => area(q) > 0.5)) return [p];
  return [...u([p], u0, -1), ...u([p], u1, 1), ...v(faixa, v0, -1), ...v(faixa, v1, 1)].map(limpar).filter((q) => q.length > 2);
}

/** O contorno que abraça estes pontos, no sentido em que os prédios da cidade são desenhados. */
export function casco(pts) {
  const l = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const vira = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const meia = (v) => {
    const r = [];
    for (const p of v) {
      while (r.length > 1 && vira(r.at(-2), r.at(-1), p) <= 0) r.pop();
      r.push(p);
    }
    return r.slice(0, -1);
  };
  return [...meia(l), ...meia(l.reverse())].reverse();
}
