// Do mapa de alturas para prédio: acha as torres e os telhados que nenhuma fonte de contorno desenhou, e dá a eles uma forma de
// prédio (retângulo, com até dois cantos recortados), na direção da quadra. Só contas de imagem: nada aqui sabe de rua nem de cadastro.

/** A cidade em casas de 1 m, na régua do jogo: altura (décimos de 4 m, como vem) e presença (0 a 255). */
export function chapa(medidas, x0, z0, w, h) {
  const alt = new Uint8Array(w * h);
  const pre = new Uint8Array(w * h);
  const T = 100;
  for (let j = 0; j < h; j += T) for (let i = 0; i < w; i += T) {
    const ler = medidas.emVolta(x0 + i + T / 2, z0 + j + T / 2, true);
    for (let b = j; b < Math.min(h, j + T); b++) for (let a = i; a < Math.min(w, i + T); a++) {
      const k = ler(x0 + a + 0.5, z0 + b + 0.5);
      if (k < 0) continue;
      alt[b * w + a] = medidas.malha[k];
      pre[b * w + a] = medidas.malha[medidas.n + k];
    }
  }
  return { alt, pre, x0, z0, w, h, passo: medidas.passo };
}

/**
 * As torres: manchas que passam de `minimo` metros. Vai-se da mais alta para a mais baixa; cada uma leva o que está em volta do
 * topo dela acima de 60% da altura, e a encosta borrada (a malha vê com uns 4 m de nitidez) não vira prédio de novo.
 * `dono` diz de quem é cada casa da chapa: o número da torre, ou o negativo dele na encosta.
 */
export function torres(c, minimo = 11.5) {
  const { alt, w, h, passo } = c;
  const lim = Math.ceil(minimo / passo);
  const altos = [];
  const liso = new Float32Array(w * h);
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const k = j * w + i;
    if (alt[k] < lim) continue;
    let s = 0;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) s += alt[k + v * w + u];
    liso[k] = (s / 9) * passo;
    if (liso[k] >= minimo) altos.push(k);
  }
  altos.sort((a, b) => liso[b] - liso[a]);
  const dono = new Int32Array(w * h);
  const lista = [];
  for (const k of altos) {
    if (dono[k]) continue;
    const topo = liso[k];
    const corte = Math.max(minimo * 0.8, topo * 0.62);
    const eu = lista.length + 1;
    const casas = [k];
    dono[k] = eu;
    for (let q = 0; q < casas.length; q++) {
      const a = casas[q];
      for (const b of [a - 1, a + 1, a - w, a + w]) if (!dono[b] && alt[b] * passo >= corte) { dono[b] = eu; casas.push(b); }
    }
    // a encosta: quem desce sem parar a partir daqui, por até 4 m, é a borda borrada desta
    let borda = casas;
    for (let volta = 0; volta < 4; volta++) {
      const nova = [];
      for (const a of borda) for (const b of [a - 1, a + 1, a - w, a + w]) if (!dono[b] && alt[b] <= alt[a] && alt[b] * passo > 4) { dono[b] = -eu; nova.push(b); }
      borda = nova;
    }
    const alturas = casas.map((a) => alt[a] * passo).sort((a, b) => a - b);
    lista.push({ casas, topo, p50: alturas[alturas.length >> 1], p80: alturas[Math.floor(alturas.length * 0.8)], x: c.x0 + (k % w) + 0.5, z: c.z0 + Math.floor(k / w) + 0.5 });
  }
  return { lista, dono };
}

/** Soma de uma tabela dentro de um retângulo, em tempo fixo. */
const somas = (m, w, h) => {
  const s = new Int32Array((w + 1) * (h + 1));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) s[(j + 1) * (w + 1) + i + 1] = m[j * w + i] + s[j * (w + 1) + i + 1] + s[(j + 1) * (w + 1) + i] - s[j * (w + 1) + i];
  return (i0, j0, i1, j1) => s[j1 * (w + 1) + i1] - s[j0 * (w + 1) + i1] - s[j1 * (w + 1) + i0] + s[j0 * (w + 1) + i0];
};

/** A forma de prédio que melhor cobre uma mancha de pontos [x, z], virada em `giro` radianos: retângulo ou retângulo sem um ou dois cantos. */
function formaNoGiro(pontos, giro) {
  const [c, s] = [Math.cos(giro), Math.sin(giro)];
  const us = pontos.map(([x, z]) => x * c + z * s);
  const vs = pontos.map(([x, z]) => -x * s + z * c);
  const [u0, v0] = [Math.floor(Math.min(...us)) - 1, Math.floor(Math.min(...vs)) - 1];
  const [w, h] = [Math.ceil(Math.max(...us)) - u0 + 1, Math.ceil(Math.max(...vs)) - v0 + 1];
  const m = new Uint8Array(w * h);
  const ha = new Set(pontos.map(([x, z]) => `${Math.floor(x)},${Math.floor(z)}`));
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const [u, v] = [u0 + i + 0.5, v0 + j + 0.5];
    m[j * w + i] = ha.has(`${Math.floor(u * c - v * s)},${Math.floor(u * s + v * c)}`) ? 1 : 0;
  }
  const soma = somas(m, w, h);
  const total = pontos.length;
  const nota = (dentroDela, m2) => dentroDela / (total + m2 - dentroDela);
  let r = null;
  // cada lado anda para dentro enquanto melhora
  let [i0, j0, i1, j1] = [0, 0, w, h];
  const valor = () => nota(soma(i0, j0, i1, j1), (i1 - i0) * (j1 - j0));
  let atual = valor();
  for (let mexeu = true; mexeu; ) {
    mexeu = false;
    for (const lado of [0, 1, 2, 3]) for (const passo of [1, 2, 3, -1]) {
      const guarda = [i0, j0, i1, j1];
      if (lado === 0) i0 += passo; else if (lado === 1) j0 += passo; else if (lado === 2) i1 -= passo; else j1 -= passo;
      if (i0 < 0 || j0 < 0 || i1 > w || j1 > h || i1 - i0 < 3 || j1 - j0 < 3) { [i0, j0, i1, j1] = guarda; continue; }
      const n = valor();
      if (n > atual + 1e-9) { atual = n; mexeu = true; } else [i0, j0, i1, j1] = guarda;
    }
  }
  r = { i0, j0, i1, j1, nota: atual, cortes: [] };
  // cantos recortados: só quando melhora de verdade
  for (let vez = 0; vez < 2; vez++) {
    const m2 = (i1 - i0) * (j1 - j0) - r.cortes.reduce((t, k) => t + k.a * k.b, 0);
    const tem = soma(i0, j0, i1, j1) - r.cortes.reduce((t, k) => t + k.tem, 0);
    let melhor = null;
    for (let canto = 0; canto < 4; canto++) {
      if (r.cortes.some((k) => k.canto === canto)) continue;
      for (let a = 3; a < i1 - i0 - 3; a++) for (let b = 3; b < j1 - j0 - 3; b++) {
        const [a0, a1] = canto % 2 ? [i1 - a, i1] : [i0, i0 + a];
        const [b0, b1] = canto > 1 ? [j1 - b, j1] : [j0, j0 + b];
        if (r.cortes.some((k) => a + k.a >= i1 - i0 - 3 || b + k.b >= j1 - j0 - 3)) continue;
        const t = soma(a0, b0, a1, b1);
        const n = nota(tem - t, m2 - a * b);
        if (n > r.nota + 0.05 && (!melhor || n > melhor.nota)) melhor = { canto, a, b, tem: t, nota: n };
      }
    }
    if (!melhor) break;
    r.cortes.push(melhor);
    r.nota = melhor.nota;
  }
  const cantos = [[i0, j0, 0], [i1, j0, 1], [i1, j1, 3], [i0, j1, 2]].flatMap(([i, j, canto]) => {
    const k = r.cortes.find((q) => q.canto === canto);
    if (!k) return [[i, j]];
    const [di, dj] = [canto % 2 ? -k.a : k.a, canto > 1 ? -k.b : k.b];
    // a volta passa pelo canto: entra por um lado e sai pelo outro
    return canto === 0 || canto === 3 ? [[i, j + dj], [i + di, j + dj], [i + di, j]] : [[i + di, j], [i + di, j + dj], [i, j + dj]];
  });
  return { nota: r.nota, pts: cantos.map(([i, j]) => [u0 + i, v0 + j]).map(([u, v]) => [u * c - v * s, u * s + v * c]) };
}

/** A forma de uma mancha. `giros`: direções a tentar primeiro (as da quadra); sem uma boa, procura em todas. */
export function forma(pontos, giros = []) {
  let melhor = null;
  const tentar = (g, bonus) => { const f = formaNoGiro(pontos, g); if (!melhor || f.nota + bonus > melhor.valor) melhor = { ...f, giro: g, valor: f.nota + bonus }; };
  for (const g of giros) tentar(g, 0.06);
  for (let g = 0; g < 90; g += 6) tentar((g * Math.PI) / 180, 0);
  const g0 = melhor.giro;
  for (const d of [-3, 3]) tentar(g0 + (d * Math.PI) / 180, melhor.valor - melhor.nota);
  return melhor;
}

/** Pinta na chapa o que estes contornos ocupam, com `folga` casas em volta. */
export function pintar(c, contornos, folga = 1) {
  const { w, h } = c;
  const m = new Uint8Array(w * h);
  for (const pts of contornos) {
    const [xs, zs] = [pts.map((p) => p[0] - c.x0), pts.map((p) => p[1] - c.z0)];
    for (let j = Math.max(0, Math.floor(Math.min(...zs))); j <= Math.min(h - 1, Math.max(...zs)); j++) {
      // onde a linha do meio da casa cruza os lados do contorno
      const cruza = [];
      for (let i = 0, k = pts.length - 1; i < pts.length; k = i++) if (zs[i] > j + 0.5 !== zs[k] > j + 0.5) cruza.push(xs[i] + ((j + 0.5 - zs[i]) * (xs[k] - xs[i])) / (zs[k] - zs[i]));
      cruza.sort((a, b) => a - b);
      for (let q = 0; q + 1 < cruza.length; q += 2) for (let i = Math.max(0, Math.round(cruza[q])); i < Math.min(w, Math.round(cruza[q + 1])); i++) m[j * w + i] = 1;
    }
  }
  for (let vez = 0; vez < folga; vez++) {
    const antes = m.slice();
    for (let k = w; k < m.length - w; k++) if (antes[k]) m[k - 1] = m[k + 1] = m[k - w] = m[k + w] = 1;
  }
  return m;
}

/** O maior retângulo só de casas cheias, com os dois lados de pelo menos `minimo` casas. */
function maiorRetangulo(m, w, h, minimo) {
  const alto = new Int32Array(w + 1);
  let melhor = null;
  for (let j = 0; j < h; j++) {
    for (let i = 0; i < w; i++) alto[i] = m[j * w + i] ? alto[i] + 1 : 0;
    const pilha = [];
    for (let i = 0; i <= w; i++) {
      const a = i < w ? alto[i] : 0;
      let ini = i;
      while (pilha.length && pilha.at(-1)[1] >= a) {
        const [i0, v] = pilha.pop();
        if (v >= minimo && i - i0 >= minimo && (!melhor || v * (i - i0) > melhor.m2)) melhor = { i0, i1: i, j0: j - v + 1, j1: j + 1, m2: v * (i - i0) };
        ini = i0;
      }
      if (a) pilha.push([ini, a]);
    }
  }
  return melhor;
}

/**
 * Os telhados que estão em pé em 2023 e nenhuma fonte desenhou. `tomado` é o que já tem dono; `giroEm(x, z)` dá a direção da rua.
 * Cada mancha vira retângulos na direção da quadra, do maior para o menor, juntando só o que tem altura parecida.
 */
export function restos(c, tomado, giroEm, { minimo = 45, presenca = 0.5 } = {}) {
  const { alt, pre, w, h, passo } = c;
  const livre = new Uint8Array(w * h);
  for (let k = 0; k < livre.length; k++) livre[k] = !tomado[k] && pre[k] >= presenca * 255 && alt[k] * passo >= 3.4 ? 1 : 0;
  const saida = [];
  for (let k0 = w; k0 < livre.length - w; k0++) {
    if (!livre[k0]) continue;
    const casas = [k0];
    livre[k0] = 0;
    for (let q = 0; q < casas.length; q++) for (const b of [casas[q] - 1, casas[q] + 1, casas[q] - w, casas[q] + w]) if (livre[b]) { livre[b] = 0; casas.push(b); }
    if (casas.length < minimo) continue;
    const daqui = new Map(casas.map((k) => [k, alt[k] * passo]));
    const [mx, mz] = [casas.reduce((s, k) => s + (k % w), 0) / casas.length + c.x0, casas.reduce((s, k) => s + Math.floor(k / w), 0) / casas.length + c.z0];
    const giro = giroEm(mx, mz);
    const [co, se] = [Math.cos(giro), Math.sin(giro)];
    const us = casas.map((k) => (k % w) * co + Math.floor(k / w) * se);
    const vs = casas.map((k) => -(k % w) * se + Math.floor(k / w) * co);
    const [u0, v0] = [Math.floor(Math.min(...us)) - 1, Math.floor(Math.min(...vs)) - 1];
    const [lw, lh] = [Math.ceil(Math.max(...us)) - u0 + 2, Math.ceil(Math.max(...vs)) - v0 + 2];
    const local = new Float32Array(lw * lh);
    for (let j = 0; j < lh; j++) for (let i = 0; i < lw; i++) {
      const [u, v] = [u0 + i + 0.5, v0 + j + 0.5];
      local[j * lw + i] = daqui.get(Math.round(u * se + v * co) * w + Math.round(u * co - v * se)) ?? 0;
    }
    for (let vez = 0; vez < 14; vez++) {
      let melhor = null;
      for (const de of [3.4, 5, 7, 9.5, 13]) {
        const m = new Uint8Array(lw * lh);
        for (let q = 0; q < m.length; q++) m[q] = local[q] >= de && local[q] <= de * 1.7 ? 1 : 0;
        const r = maiorRetangulo(m, lw, lh, 5);
        if (r && (!melhor || r.m2 > melhor.m2)) melhor = r;
      }
      if (!melhor || melhor.m2 < minimo) break;
      const { i0, i1, j0, j1 } = melhor;
      for (let j = Math.max(0, j0 - 1); j < Math.min(lh, j1 + 1); j++) for (let i = Math.max(0, i0 - 1); i < Math.min(lw, i1 + 1); i++) local[j * lw + i] = 0;
      saida.push({ pts: [[i0, j0], [i1, j0], [i1, j1], [i0, j1]].map(([i, j]) => { const [u, v] = [u0 + i, v0 + j]; return [u * co - v * se + c.x0 + 0.5, u * se + v * co + c.z0 + 0.5]; }), m2: melhor.m2 });
    }
  }
  return saida;
}
