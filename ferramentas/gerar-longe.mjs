/**
 * Gera as versões de longe de cada carro a partir dos modelos de verdade.
 * Uso: node ferramentas/gerar-longe.mjs [id,id] [--so=longe|meio] [--ver]
 *
 * O carro pronto é visto de cinco lados (esquerdo, cima, baixo, frente e trás) em mapas de profundidade;
 * o que nenhum deles escava é o casco, com caçamba, caixa de roda e degraus no lugar. O casco vira malha,
 * cada pedaço ganha o material que se vê ali, e a malha é enxugada até o alvo.
 * Sai em src/carros/longe/dados-*.ts. Rode de novo quando a forma de um carro mudar.
 * --ver desenha o resultado ao lado do modelo em ferramentas/saida/longe-<id>.ppm, sem navegador.
 */
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as THREE from 'three';
import { createServer } from 'vite';

const raiz = join(dirname(fileURLToPath(import.meta.url)), '..');
const saida = join(raiz, 'ferramentas/saida');
mkdirSync(saida, { recursive: true });
const op = Object.fromEntries(process.argv.slice(2).filter((a) => a.startsWith('--')).map((a) => { const [k, v] = a.slice(2).split('='); return [k, v ?? '1']; }));
const pedidos = process.argv.slice(2).find((a) => !a.startsWith('--'))?.split(',');

/** `passo`: lado do cubinho do casco. `alvo`: triângulos de meia carroceria. `mancha` e `luz`: menor área que sobrevive, em m². */
const NIVEIS = {
  longe: { passo: 0.028, alvo: 131, mancha: 0.08, luz: 0.013, simples: true },
  meio: { passo: 0.025, alvo: 800, mancha: 0.01, luz: 0.004, simples: false },
};

/** Do que é feito cada pedaço. A ordem é a do vetor CORES de src/carros/longe/index.ts. */
const M = { pintura: 0, vidro: 1, preto: 2, vermelho: 3, clara: 4, metal: 5, branco: 6, ambar: 7, placa: 8 };
const LUZES = new Set([M.vermelho, M.clara, M.ambar, M.placa]);
const NADA = 255;

const vite = await createServer({ root: raiz, configFile: false, logLevel: 'error', appType: 'custom', cacheDir: join(saida, '.vite-longe'), server: { middlewareMode: true, hmr: false, ws: false, watch: null } });
const { hatch91, lumiar4, criarHatch91, criarLumiar4 } = await vite.ssrLoadModule('/src/carros/index.ts');
const modelos = { lumiar4: () => ({ ficha: lumiar4, criar: criarLumiar4 }), hatch91: () => ({ ficha: hatch91, criar: criarHatch91 }) };
for (const d of readdirSync(join(raiz, 'src/carros'), { withFileTypes: true })) {
  if (!d.isDirectory() || !readdirSync(join(raiz, 'src/carros', d.name)).includes('ficha.ts')) continue;
  modelos[d.name] = async () => vite.ssrLoadModule(`/src/carros/${d.name}/index.ts`);
}

const lim = (x, a, b) => Math.min(b, Math.max(a, x));
const suave = (a, b, x) => { const t = lim((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

/** O desenho da pintura do ônibus sai de contas com a posição (src/carros/onibus/materiais.ts). */
function pinturaDoOnibus([, y, z], x, zona) {
  if (zona < 0.3) return M.branco;
  if (zona > 0.7) return M.pintura;
  const pe = 1.36 + (1.1 - 1.36) * suave(3.7, 5.5, z);
  const topo = 2.755 + 0.195 * suave(3.7, 4.5, z);
  if (y > pe && y < topo && z > -6.14) return M.preto;
  if (z < -6.5 && y > 1.7 && y < 2.84 && Math.abs(x) < 1.02) return M.preto;
  const onda = suave(0.9, 5.7, -z);
  const alto = 0.985 + 2.9 * onda * onda + 0.13 * suave(4.4, 5.7, z);
  const baixo = 0.7 - 0.5 * suave(-0.2, 3.6, -z) - 0.01 * suave(4.6, 6, z);
  return y < alto && y > baixo ? M.pintura : M.branco;
}

// ------------------------------------------------------------ o modelo de verdade, em triângulos soltos

function sopa(id, carro, ficha) {
  carro.grupo.updateMatrixWorld(true);
  const rodas = new Set();
  for (const r of Object.values(carro.rodas)) r.traverse((o) => rodas.add(o));
  const espelhos = ['esquerdo', 'direito'].map((k) => carro.retrovisores[k].getWorldPosition(new THREE.Vector3()));
  const alto = id === 'onibus' ? [0.2, 0.36, 0.4] : [0.14, 0.15, 0.2];
  const pos = [];
  const tipo = [];
  const zona = [];
  const casca = new Float64Array(16);
  const v = new THREE.Vector3();
  const cor = (mat, u) => {
    const { image: { data, width } } = mat.map;
    const k = lim(Math.floor(u * width), 0, width - 1) * 4;
    return [data[k], data[k + 1], data[k + 2]];
  };
  carro.grupo.traverse((o) => {
    if (!o.isMesh || !o.visible || rodas.has(o) || o.parent?.name === 'escada' || o.name.startsWith('retrovisor') || o.name === 'painel') return;
    const { position, uv } = o.geometry.attributes;
    const idx = o.geometry.index;
    for (let t = 0; t < idx.count; t += 3) {
      const p = [0, 1, 2].map((k) => v.fromBufferAttribute(position, idx.getX(t + k)).applyMatrix4(o.matrixWorld).toArray());
      const e = espelhos.find((m) => p.every((q) => Math.abs(q[0]) > Math.abs(m.x) - alto[0] && Math.sign(q[0]) === Math.sign(m.x) && Math.abs(q[1] - m.y) < alto[1] && Math.abs(q[2] - m.z) < alto[2]));
      let m = M.preto;
      const i0 = idx.getX(t);
      if (o.name === 'pintura') m = M.pintura;
      else if (o.name === 'vidro') m = M.vidro;
      else if (o.name === 'freio') m = M.vermelho;
      else if (o.name === 'farol' || o.name === 're') m = M.clara;
      else if (o.name.startsWith('seta')) m = o.material.color.r > 2.2 * o.material.color.b ? M.ambar : M.clara;
      else if (o.name === 'placas') m = M.placa;
      else if (o.material.map?.image?.data) {
        const [r, g, b] = cor(o.material, uv.getX(i0));
        const l = 0.3 * r + 0.59 * g + 0.11 * b;
        if (r > 110 && r > 2.2 * g) m = M.vermelho;
        else if (l > 165) m = o.material.name === 'paletaOnibus' ? M.branco : M.metal;
        else if (l > 95) m = M.metal;
      }
      if (e) { casca[m] += Math.hypot(...normal(...p)); continue; }
      for (const q of p) pos.push(...q);
      tipo.push(m);
      zona.push(id === 'onibus' && o.name === 'pintura' ? uv.getY(i0) : -1);
    }
  });
  const g = carro.retrovisores.esquerdo.geometry;
  g.computeBoundingBox();
  const t = g.boundingBox.getSize(new THREE.Vector3());
  const espelho = [...espelhos[0].toArray(), t.x, t.y, casca[M.pintura] > casca[M.preto] ? M.pintura : M.preto];
  return { pos: Float64Array.from(pos), tipo, zona, espelho, id, ficha, carro };
}

// ------------------------------------------------------------ mapas de profundidade

/**
 * Vista reta do carro: `u` e `v` correm no papel, `w` vem para quem olha (`sentido` 1 ou -1).
 * Guarda em cada ponto a profundidade e o material de quem está na frente.
 */
function vista(s, [u, v, w], sentido, cx, cel, serve) {
  const [u0, v0] = [cx.min[u] - 4 * cel, cx.min[v] - 4 * cel];
  const [nu, nv] = [Math.ceil((cx.max[u] - u0) / cel) + 4, Math.ceil((cx.max[v] - v0) / cel) + 4];
  const D = new Float32Array(nu * nv).fill(-Infinity);
  const I = new Uint8Array(nu * nv).fill(NADA);
  const luz = new Float32Array(nu * nv).fill(-Infinity);
  const IL = new Uint8Array(nu * nv).fill(NADA);
  const { pos, tipo, zona } = s;
  for (let t = 0; t < tipo.length; t++) {
    const k = t * 9;
    const [ax, ay, az, bx, by, bz, dx, dy, dz] = [pos[k + u], pos[k + v], pos[k + w], pos[k + 3 + u], pos[k + 3 + v], pos[k + 3 + w], pos[k + 6 + u], pos[k + 6 + v], pos[k + 6 + w]];
    const det = (bx - ax) * (dy - ay) - (dx - ax) * (by - ay);
    if (Math.abs(det) < 1e-12) continue;
    const eLuz = LUZES.has(tipo[t]) && tipo[t] !== M.placa;
    const [i0, i1] = [Math.max(0, Math.ceil((Math.min(ax, bx, dx) - u0) / cel)), Math.min(nu - 1, Math.floor((Math.max(ax, bx, dx) - u0) / cel))];
    const [j0, j1] = [Math.max(0, Math.ceil((Math.min(ay, by, dy) - v0) / cel)), Math.min(nv - 1, Math.floor((Math.max(ay, by, dy) - v0) / cel))];
    for (let i = i0; i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const [px, py] = [u0 + i * cel - ax, v0 + j * cel - ay];
        const b = (px * (dy - ay) - (dx - ax) * py) / det;
        const c = ((bx - ax) * py - px * (by - ay)) / det;
        if (b < -1e-6 || c < -1e-6 || b + c > 1 + 1e-6) continue;
        const p = az + b * (bz - az) + c * (dz - az);
        const f = p * sentido;
        const q = i * nv + j;
        if (f <= D[q] && !(eLuz && f > luz[q])) continue;
        if (!serve(u0 + i * cel, v0 + j * cel, p)) continue;
        if (eLuz && f > luz[q]) { luz[q] = f; IL[q] = tipo[t]; }
        if (f <= D[q]) continue;
        D[q] = f;
        if (zona[t] >= 0) {
          const P = [0, 0, 0];
          [P[u], P[v], P[w]] = [px + ax, py + ay, p];
          I[q] = pinturaDoOnibus([Math.abs(P[0]), P[1], P[2]], P[0], zona[t]);
        } else I[q] = tipo[t];
      }
  }
  // farol e lanterna ficam atrás de uma lente de vidro: quem se vê é a luz
  for (let q = 0; q < D.length; q++) if (I[q] === M.vidro && luz[q] > D[q] - 0.16) I[q] = IL[q];
  return { D, I, nu, nv, u0, v0, cel, sentido };
}

/** Vão de cada roda visto de lado: até onde vai o escuro (caixa e moldura) e quanto a lataria salta em volta. E o aro: raio e cor média. */
function medirRodas(s, carro) {
  const { ficha: f } = s;
  const cel = 0.01;
  const [frente, meia] = [f.entreEixos / 2 + f.balancoDianteiro, f.largura / 2];
  const cx = { min: [-meia, 0, frente - f.comprimento], max: [meia, f.altura, frente] };
  const L = vista(s, [2, 1, 0], 1, cx, cel, (z, y, x) => Math.abs(x) < meia + 0.015);
  s.vaos = [f.entreEixos / 2, -f.entreEixos / 2].map((z0) => {
    const raios = [];
    for (let g = 20; g <= 160; g += 5) {
      const [c, t] = [Math.cos((g * Math.PI) / 180), Math.sin((g * Math.PI) / 180)];
      let r = f.raioRoda + 0.01;
      for (; r < f.raioRoda + 0.15; r += 0.005) {
        const m = L.I[Math.round((z0 + r * c - L.u0) / cel) * L.nv + Math.round((f.raioRoda + r * t - L.v0) / cel)];
        if (m === M.pintura || m === M.branco) break;
      }
      raios.push(r);
    }
    raios.sort((a, b) => a - b);
    const raio = raios[Math.floor(raios.length * 0.4)];
    let fora = 0;
    for (let a = -raio; a <= raio; a += cel) for (let b = -0.5 * f.raioRoda; b <= raio; b += cel) if (Math.hypot(a, b) < raio) fora = Math.max(fora, L.D[Math.round((z0 + a - L.u0) / cel) * L.nv + Math.round((f.raioRoda + b - L.v0) / cel)]);
    return { raio, fora: Math.min(fora, meia + 0.015) };
  });
  const v = new THREE.Vector3();
  const [soma, n] = [[0, 0, 0], new Float64Array(200)];
  const cor = new Map();
  carro.rodas.de.traverse((o) => {
    if (!o.isMesh) return;
    const { position: p, uv, normal: nm } = o.geometry.attributes;
    const { image: { data, width } } = o.material.map;
    const idx = o.geometry.index;
    const Z = new Map();
    for (let t = 0; t < idx.count; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => v.fromBufferAttribute(p, idx.getX(t + k)).toArray());
      const det = (b[2] - a[2]) * (c[1] - a[1]) - (c[2] - a[2]) * (b[1] - a[1]);
      if (Math.abs(det) < 1e-12 || nm.getX(idx.getX(t)) < -0.9) continue;
      const k = lim(Math.floor(uv.getX(idx.getX(t)) * width), 0, width - 1) * 4;
      const e = 0.006;
      for (let i = Math.ceil(Math.min(a[2], b[2], c[2]) / e); i <= Math.max(a[2], b[2], c[2]) / e; i++)
        for (let j = Math.ceil(Math.min(a[1], b[1], c[1]) / e); j <= Math.max(a[1], b[1], c[1]) / e; j++) {
          const [px, py] = [i * e - a[2], j * e - a[1]];
          const u = (px * (c[1] - a[1]) - (c[2] - a[2]) * py) / det;
          const w = ((b[2] - a[2]) * py - px * (b[1] - a[1])) / det;
          if (u < 0 || w < 0 || u + w > 1) continue;
          const x = a[0] + u * (b[0] - a[0]) + w * (c[0] - a[0]);
          const q = i * 1000 + j;
          if (Z.has(q) && Z.get(q)[0] >= x) continue;
          Z.set(q, [x, Math.hypot(i * e, j * e), data[k], data[k + 1], data[k + 2]]);
        }
    }
    for (const z of Z.values()) cor.set(cor.size, z);
  });
  // pneu é quase preto e sem cor: o aro acaba onde só sobra ele
  const claro = [...cor.values()].filter((c) => !(Math.abs(c[2] - 23) < 2 && Math.abs(c[4] - 26) < 2) && !(Math.abs(c[2] - 31) < 2 && Math.abs(c[4] - 34) < 2)).map((c) => c[1]).sort((a, b) => a - b);
  s.aro = claro.length > 50 ? claro[Math.floor(claro.length * 0.985)] : 0.62 * f.raioRoda;
  let m = 0;
  for (const c of cor.values()) if (c[1] < s.aro) { for (let k = 0; k < 3; k++) soma[k] += c[2 + k] ** 2.2; m++; }
  s.corAro = soma.map((x) => Math.round((x / Math.max(1, m)) ** (1 / 2.2)));
}

/** Máximo (ou mínimo) na janela de lado 2r+1, primeiro numa direção e depois na outra. */
function janela(m, r, pior) {
  const { nu, nv } = m;
  const T = new Float32Array(m.D.length);
  const melhor = pior ? Math.min : Math.max;
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { let x = m.D[i * nv + j]; for (let a = Math.max(0, j - r); a <= Math.min(nv - 1, j + r); a++) x = melhor(x, m.D[i * nv + a]); T[i * nv + j] = x; }
  const D = new Float32Array(T.length);
  for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) { let x = T[i * nv + j]; for (let a = Math.max(0, i - r); a <= Math.min(nu - 1, i + r); a++) x = melhor(x, T[a * nv + j]); D[i * nv + j] = x; }
  m.D = D;
}
/** Fecha fresta e furo fino, depois tira antena, limpador e friso. */
function alisar(m, fecha, abre) {
  janela(m, fecha, false); janela(m, fecha, true);
  janela(m, abre, true); janela(m, abre, false);
}
/** Profundidade entre os pontos do mapa. Na beira da silhueta vale o lado que tem carro. */
function ler(m, a, b) {
  const [x, y] = [(a - m.u0) / m.cel, (b - m.v0) / m.cel];
  const [i, j] = [Math.floor(x), Math.floor(y)];
  if (i < 0 || j < 0 || i >= m.nu - 1 || j >= m.nv - 1) return -Infinity;
  const [s, t] = [x - i, y - j];
  const k = i * m.nv + j;
  const c = [m.D[k], m.D[k + m.nv], m.D[k + 1], m.D[k + m.nv + 1]];
  const w = [(1 - s) * (1 - t), s * (1 - t), (1 - s) * t, s * t];
  let [soma, peso] = [0, 0];
  for (let q = 0; q < 4; q++) if (c[q] > -1e9) { soma += c[q] * w[q]; peso += w[q]; }
  return peso < 0.5 ? -Infinity : soma / peso;
}

// ------------------------------------------------------------ o casco

function casco(s, nivel) {
  const { ficha: f, id } = s;
  const bus = id === 'onibus';
  const cel = bus ? 0.02 : 0.01;
  const h = nivel.passo * (bus ? 2 : 1);
  const frente = f.entreEixos / 2 + f.balancoDianteiro;
  const tras = frente - f.comprimento;
  const meia = f.largura / 2;
  const cx = { min: [-meia, 0, tras], max: [meia, f.altura, frente] };
  const cabe = (x, y, z) => Math.abs(x) < meia + 0.015 && y < f.altura + 0.015 && z < frente + 0.015 && z > tras - 0.015;
  const L = vista(s, [2, 1, 0], 1, cx, cel, (z, y, x) => cabe(x, y, z));
  const C = vista(s, [0, 2, 1], 1, cx, cel, (x, z, y) => cabe(x, y, z));
  const F = vista(s, [0, 1, 2], 1, cx, cel, (x, y, z) => cabe(x, y, z));
  const A = vista(s, [0, 1, 2], -1, cx, cel, (x, y, z) => cabe(x, y, z));
  for (const m of [L, C, F, A]) alisar(m, 2, 1);

  // embaixo da lataria o mapa de lado vê o chassi: o carro acaba onde a chapa acaba
  const eixos = [f.entreEixos / 2, -f.entreEixos / 2];
  const arco = new Uint8Array(L.D.length);
  const y0 = 0.42 * f.altura;
  const jv = Math.ceil((f.vaoLivre - L.v0) / cel);
  const fim = [];
  const ultima = [];
  for (let i = 0; i < L.nu; i++) {
    const z = L.u0 + i * cel;
    let ref = -Infinity;
    let j = Math.floor((y0 - L.v0) / cel);
    for (; j >= 0; j--) {
      const q = i * L.nv + j;
      const y = L.v0 + j * cel;
      const d = L.D[q];
      const e = eixos.findIndex((c) => Math.hypot(z - c, Math.max(0, y - f.raioRoda)) < f.raioRoda + (bus ? 0.2 : 0.13));
      const fundo = !(d > ref - 0.06);
      if (ref > 0 && e >= 0 && j >= jv && (y > 0.9 * f.raioRoda || (nivel.simples && Math.abs(z - eixos[e]) < 0.88 * f.raioRoda)) && (fundo || (nivel.simples && Math.hypot(z - eixos[e], y - f.raioRoda) < s.vaos[e].raio + 0.02))) { arco[q] = 1; L.D[q] = nivel.simples ? ref : fundo ? ref - 0.2 : d; }
      else if (ref > 0 && !(d > ref - 0.13)) break;
      else ref = Math.max(ref - 0.004, d);
    }
    fim.push(ref > 0 ? j + 1 : Infinity);
    ultima.push(ref);
  }
  // a beirada de baixo sai lisa: um cano ou um suporte não a puxa para o chão. De longe são três retas: frente, meio e traseira
  const r = Math.round(0.05 / cel);
  const mediana = (l) => l.filter((x) => x < Infinity).sort((a, b) => a - b)[l.filter((x) => x < Infinity).length >> 1];
  const trecho = (z) => (z > eixos[0] ? 0 : z < eixos[1] ? 2 : 1);
  const retas = [0, 1, 2].map((t) => mediana(fim.filter((_, i) => { const z = L.u0 + i * cel; return trecho(z) === t && eixos.every((e) => Math.abs(z - e) > f.raioRoda + 0.12); })));
  for (let i = 0; i < L.nu; i++) {
    if (fim[i] === Infinity) continue;
    const novo = nivel.simples ? retas[trecho(L.u0 + i * cel)] : mediana(fim.slice(Math.max(0, i - r), i + r + 1));
    for (let j = fim[i] - 1; j >= novo; j--) L.D[i * L.nv + j] = ultima[i];
    for (let j = novo - 1; j >= 0; j--) L.D[i * L.nv + j] = -Infinity;
    fim[i] = novo;
  }
  const chapaAcaba = (z) => { const j = fim[lim(Math.round((z - L.u0) / cel), 0, L.nu - 1)]; return j === Infinity ? 0 : L.v0 + j * cel; };
  // na frente e atrás, a mesma coisa: abaixo do para-choque vale a última chapa
  for (const m of [F, A])
    for (let i = 0; i < m.nu; i++) {
      let ref = -Infinity;
      let cor = NADA;
      for (let j = Math.floor((y0 - m.v0) / cel); j >= 0; j--) {
        const q = i * m.nv + j;
        if (ref > -1e9 && !(m.D[q] > ref - 0.13)) { m.D[q] = ref; m.I[q] = cor; }
        else { ref = Math.max(ref - 0.004, m.D[q]); cor = m.I[q]; }
      }
    }

  const campo = (x, y, z) => {
    const l = ler(L, z, y);
    if (l < -1e9) return h;
    const a = Math.abs(x);
    const c = ler(C, a, z);
    if (c < -1e9) return h;
    const fr = ler(F, a, y);
    const tr = ler(A, a, y);
    return Math.min(h, Math.max(a - l, y - c, fr < -1e9 ? h : z - fr, tr < -1e9 ? h : -z - tr));
  };
  const nx = Math.ceil(meia / h) + 3;
  const ny = Math.ceil(f.altura / h) + 3;
  const nz = Math.ceil(f.comprimento / h) + 5;
  const X = (i) => (i - 0.5) * h;
  const Y = (j) => (j + 0.3) * h;
  const Z = (k) => tras - 2 * h + k * h;
  const G = new Float32Array(nx * ny * nz);
  const g = (i, j, k) => (i * ny + j) * nz + k;
  for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (let k = 0; k < nz; k++) G[g(i, j, k)] = campo(X(i), Y(j), Z(k)) || 1e-6;

  // um vértice por cubinho que a superfície corta, puxado para cima dela
  const no = new Int32Array(G.length).fill(-1);
  const V = [];
  const passo = 0.004;
  for (let i = 0; i < nx - 1; i++)
    for (let j = 0; j < ny - 1; j++)
      for (let k = 0; k < nz - 1; k++) {
        const p = [0, 0, 0];
        let n = 0;
        const corta = (a, b) => {
          const [ga, gb] = [G[g(i + a[0], j + a[1], k + a[2])], G[g(i + b[0], j + b[1], k + b[2])]];
          if (ga < 0 === gb < 0) return;
          const t = ga / (ga - gb);
          for (let e = 0; e < 3; e++) p[e] += a[e] + t * (b[e] - a[e]);
          n++;
        };
        for (let e = 0; e < 3; e++)
          for (const [q, r] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
            const a = [0, 0, 0];
            a[(e + 1) % 3] = q;
            a[(e + 2) % 3] = r;
            const b = [...a];
            b[e] = 1;
            corta(a, b);
          }
        if (!n) continue;
        let v = [X(i) + (p[0] / n) * h, Y(j) + (p[1] / n) * h, Z(k) + (p[2] / n) * h];
        const c = [...v];
        for (let volta = 0; volta < 4; volta++) {
          const e = campo(...v);
          const d = [0, 1, 2].map((q) => { const [a, b] = [[...v], [...v]]; a[q] += passo; b[q] -= passo; return (campo(...a) - campo(...b)) / (2 * passo); });
          const l = d[0] ** 2 + d[1] ** 2 + d[2] ** 2;
          if (l < 0.05 || l > 9) break;
          v = v.map((x, q) => lim(x - (0.8 * e * d[q]) / l, c[q] - 0.5 * h, c[q] + 0.5 * h));
        }
        if (i === 0) v[0] = 0;
        no[g(i, j, k)] = V.length;
        V.push(v);
      }
  const Fs = [];
  const quad = (a, b, c, d, dentro) => {
    if ([a, b, c, d].some((q) => q < 0)) return;
    const l = dentro ? [a, b, c, d] : [d, c, b, a];
    const m = [0, 1, 2].map((e) => l.reduce((x, q) => x + V[q][e], 0) / 4);
    const n = normal(V[l[0]], V[l[1]], V[l[2]]).map((x, e) => x + normal(V[l[0]], V[l[2]], V[l[3]])[e]);
    const nl = Math.hypot(...n) || 1;
    // o carro é aberto embaixo: ninguém vê
    if (n[1] / nl < -0.7 && m[1] < chapaAcaba(m[2]) + 0.7 * h) return;
    const tipo = material(m, n.map((x) => x / nl));
    const curto = (p, q) => Math.hypot(...V[p].map((x, e) => x - V[q][e]));
    const t = curto(l[0], l[2]) <= curto(l[1], l[3]) ? [[l[0], l[1], l[2]], [l[0], l[2], l[3]]] : [[l[0], l[1], l[3]], [l[1], l[2], l[3]]];
    for (const v of t) if (new Set(v).size === 3) Fs.push({ v, m: tipo });
  };
  /** O que se vê ali, no mapa que olha a face mais de frente. */
  const material = (p, n) => {
    const a = n.map(Math.abs);
    const vistas = [[L, p[2], p[1], p[0], n[0] * 1.15], [C, p[0], p[2], p[1], n[1]], [F, p[0], p[1], p[2], n[2]], [A, p[0], p[1], -p[2], -n[2]]].filter((x) => x[4] > 0.12).sort((x, y) => y[4] - x[4]);
    // vale a vista que enxerga mesmo a face; o que nenhuma vê é forro de caçamba ou fundo de caixa de roda
    const boa = vistas.find(([m, u, v, w]) => Math.abs(ler(m, u, v) - w) < 0.6 * h + 0.015);
    if (!boa) return !nivel.simples || p[1] > 0.45 * f.altura || n[0] < -0.5 ? M.preto : M.pintura;
    const [m, u, v] = boa;
    const [i, j] = [Math.round((u - m.u0) / cel), Math.round((v - m.v0) / cel)];
    const r = Math.max(1, Math.round((0.45 * h) / cel));
    const votos = new Float32Array(16);
    for (let x = i - r; x <= i + r; x++)
      for (let y = j - r; y <= j + r; y++) {
        if (x < 0 || y < 0 || x >= m.nu || y >= m.nv) continue;
        const q = x * m.nv + y;
        if (m === L && arco[q]) { votos[nivel.simples ? M.pintura : M.preto] += 1; continue; }
        const t = m.I[q];
        if (t !== NADA && !(nivel.simples && t === M.placa)) votos[t] += LUZES.has(t) ? 1.5 : 1;
      }
    let melhor = M.pintura;
    for (let t = 0; t < 16; t++) if (votos[t] > votos[melhor]) melhor = t;
    // de longe, coluna preta, borracha e vidro são uma faixa escura só
    if (nivel.simples && melhor === M.preto && p[1] > (bus ? 0.42 : 0.66) * f.altura && n[1] < 0.93) return M.vidro;
    if (melhor === M.metal && p[1] < 0.2 * f.altura) return M.preto;
    return melhor;
  };
  for (let i = 1; i < nx - 1; i++)
    for (let j = 0; j < ny - 1; j++)
      for (let k = 0; k < nz - 1; k++) {
        const a = G[g(i, j, k)] < 0;
        const N = (x, y, z) => (y < 0 || z < 0 ? -1 : no[g(x, y, z)]);
        if (a !== G[g(i + 1, j, k)] < 0) quad(N(i, j - 1, k - 1), N(i, j, k - 1), N(i, j, k), N(i, j - 1, k), a);
        if (a !== G[g(i, j + 1, k)] < 0) quad(N(i - 1, j, k - 1), N(i - 1, j, k), N(i, j, k), N(i, j, k - 1), a);
        if (a !== G[g(i, j, k + 1)] < 0) quad(N(i - 1, j - 1, k), N(i, j - 1, k), N(i, j, k), N(i - 1, j, k), a);
      }
  return { V, F: Fs };
}

const normal = (a, b, c) => {
  const [u, w] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]];
  return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
};

/** Limpa o desenho: cada triângulo vota com os vizinhos, mancha pequena vira o que está em volta e ilha solta some. */
function limpar({ V, F }, nivel) {
  const lados = new Map();
  F.forEach((f, i) => { for (let k = 0; k < 3; k++) { const [a, b] = [f.v[k], f.v[(k + 1) % 3]]; const c = a < b ? a * 1e6 + b : b * 1e6 + a; if (!lados.has(c)) lados.set(c, []); lados.get(c).push(i); } });
  const viz = F.map(() => []);
  for (const l of lados.values()) for (const a of l) for (const b of l) if (a !== b) viz[a].push(b);
  const area = F.map((f) => Math.hypot(...normal(...f.v.map((v) => V[v]))) / 2);
  const ilhas = (igual) => {
    const dono = new Int32Array(F.length).fill(-1);
    const l = [];
    for (let q = 0; q < F.length; q++) {
      if (dono[q] >= 0) continue;
      const m = { tipo: F[q].m, area: 0, volta: 0, faces: [], borda: new Map() };
      const fila = [q];
      dono[q] = l.length;
      while (fila.length) {
        const c = fila.pop();
        m.faces.push(c);
        m.area += area[c];
        for (const d of viz[c]) {
          if (igual && F[d].m !== m.tipo) { m.borda.set(F[d].m, (m.borda.get(F[d].m) ?? 0) + 1); m.volta += Math.sqrt(area[c]); }
          else if (dono[d] < 0) { dono[d] = l.length; fila.push(d); }
        }
      }
      l.push(m);
    }
    return l;
  };
  for (let volta = 0; volta < 6; volta++) {
    const novo = F.map((f, i) => {
      const votos = new Map([[f.m, 1.2]]);
      const perto = new Set(viz[i].flatMap((d) => [d, ...viz[d]]));
      perto.delete(i);
      for (const d of perto) votos.set(F[d].m, (votos.get(F[d].m) ?? 0) + 0.5);
      return [...votos].sort((a, b) => b[1] - a[1])[0][0];
    });
    novo.forEach((m, i) => { F[i].m = m; });
  }
  for (let volta = 0; volta < 400; volta++) {
    const m = ilhas(true).sort((a, b) => a.area - b.area).find((x) => {
      if (!x.borda.size) return false;
      // a mancha encostada no meio do carro continua do outro lado
      if (nivel.simples && (x.tipo === M.preto || x.tipo === M.metal) && x.area < 0.036 * x.volta) return true;
      const noMeio = x.faces.some((c) => F[c].v.some((v) => V[v][0] === 0));
      return x.area < (LUZES.has(x.tipo) || (x.tipo === M.metal && !nivel.simples) ? nivel.luz : nivel.mancha) / (noMeio ? 2 : 1);
    });
    if (!m) break;
    const vizinho = [...m.borda].sort((a, b) => b[1] - a[1])[0][0];
    for (const c of m.faces) F[c].m = vizinho;
  }
  const partes = ilhas(false).sort((a, b) => b.area - a.area);
  const fica = new Set(partes.filter((p, i) => i === 0 || p.area > (nivel.simples ? 0.12 : 0.06)).flatMap((p) => p.faces));
  return { V, F: F.filter((_, i) => fica.has(i)) };
}

// ------------------------------------------------------------ enxugar

/** Junta vértices pela quádrica de erro. A divisa entre dois materiais e as beiradas pesam como parede. */
function enxugar({ V, F }, alvo) {
  const X = V.map((p) => [...p]);
  let faces = F.map((f) => ({ v: [...f.v], m: f.m, vivo: true }));
  const vizinhas = X.map(() => new Set());
  faces.forEach((f, i) => f.v.forEach((v) => vizinhas[v].add(i)));
  const Q = X.map(() => new Float64Array(10));
  const nf = (v) => {
    const [a, b, c] = v.map((i) => X[i]);
    const [u, w] = [[b[0] - a[0], b[1] - a[1], b[2] - a[2]], [c[0] - a[0], c[1] - a[1], c[2] - a[2]]];
    return [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
  };
  const plano = (i, n, p, w) => {
    const d = -(n[0] * p[0] + n[1] * p[1] + n[2] * p[2]);
    const t = [n[0], n[1], n[2], d];
    let k = 0;
    for (let a = 0; a < 4; a++) for (let b = a; b < 4; b++) Q[i][k++] += t[a] * t[b] * w;
  };
  const arestas = new Map();
  for (const f of faces) {
    const n = nf(f.v);
    const l = Math.hypot(...n) || 1e-12;
    for (const v of f.v) plano(v, n.map((x) => x / l), X[f.v[0]], l / 2);
    for (let k = 0; k < 3; k++) {
      const [a, b] = [f.v[k], f.v[(k + 1) % 3]];
      const c = a < b ? `${a},${b}` : `${b},${a}`;
      if (!arestas.has(c)) arestas.set(c, { a, b, faces: [] });
      arestas.get(c).faces.push([f, n.map((x) => x / l)]);
    }
  }
  const meio = new Uint8Array(X.length);
  const beirada = new Uint8Array(X.length);
  for (const { a, b, faces: l } of arestas.values()) {
    const beira = l.length === 1;
    if (!beira && l[0][0].m === l[1][0].m) continue;
    const e = X[b].map((x, k) => x - X[a][k]);
    const c = Math.hypot(...e) || 1e-9;
    if (beira && Math.abs(X[a][0]) < 1e-6 && Math.abs(X[b][0]) < 1e-6) meio[a] = meio[b] = 1;
    if (beira) beirada[a] = beirada[b] = 1;
    const com = (m) => !beira && l.some(([q]) => q.m === m);
    const w = beira ? 2 : com(M.vidro) ? 2.4 : com(M.preto) || com(M.metal) ? 0.9 : 1.6;
    for (const [, n] of l) {
      const p = [e[1] * n[2] - e[2] * n[1], e[2] * n[0] - e[0] * n[2], e[0] * n[1] - e[1] * n[0]].map((x) => x / c);
      for (const v of [a, b]) plano(v, p, X[a], w * c * Math.max(c, 0.05));
    }
  }
  const erro = (q, [x, y, z]) => q[0] * x * x + 2 * q[1] * x * y + 2 * q[2] * x * z + 2 * q[3] * x + q[4] * y * y + 2 * q[5] * y * z + 2 * q[6] * y + q[7] * z * z + 2 * q[8] * z + q[9];
  const otimo = (q, a, b, soMeio) => {
    const op = [X[a], X[b], X[a].map((x, k) => (x + X[b][k]) / 2)];
    const [A, B, C, D, E, F, G, H, I] = q;
    const det = A * (E * H - F * F) - B * (B * H - F * C) + C * (B * F - E * C);
    if (Math.abs(det) > 1e-12) {
      const r = [-(D * (E * H - F * F) - B * (G * H - F * I) + C * (G * F - E * I)) / det, -(A * (G * H - I * F) - D * (B * H - F * C) + C * (B * I - G * C)) / det, -(A * (E * I - F * G) - B * (B * I - G * C) + D * (B * F - E * C)) / det];
      const l = Math.hypot(...X[a].map((x, k) => x - X[b][k]));
      if (Math.hypot(...r.map((x, k) => x - op[2][k])) < 1.5 * l + 0.02) op.push(r);
    }
    let m = null;
    for (const p of op) { const u = soMeio ? [0, p[1], p[2]] : [Math.max(0, p[0]), p[1], p[2]]; const e = erro(q, u); if (!m || e < m.e) m = { e, p: u }; }
    return m;
  };
  const versao = new Int32Array(X.length);
  const morto = new Uint8Array(X.length);
  const fila = [];
  const poe = (e) => { let i = fila.push(e) - 1; while (i) { const p = (i - 1) >> 1; if (fila[p].e <= e.e) break; fila[i] = fila[p]; i = p; } fila[i] = e; };
  const tira = () => {
    const t = fila[0];
    const e = fila.pop();
    if (fila.length) {
      let i = 0;
      for (;;) { let c = 2 * i + 1; if (c >= fila.length) break; if (c + 1 < fila.length && fila[c + 1].e < fila[c].e) c++; if (fila[c].e >= e.e) break; fila[i] = fila[c]; i = c; }
      fila[i] = e;
    }
    return t;
  };
  const propor = (a, b) => {
    const q = Q[a].map((x, k) => x + Q[b][k]);
    const m = otimo(q, a, b, meio[a] || meio[b]);
    const l = Math.hypot(...X[a].map((x, k) => x - X[b][k]));
    poe({ e: Math.max(0, m.e) + l * l * 1e-7, p: m.p, a, b, va: versao[a], vb: versao[b] });
  };
  for (const { a, b } of arestas.values()) propor(a, b);
  let total = faces.length;
  let divisas = true;
  let adiado = [];
  const [BEIRA, COR] = [1, 2];
  const divisa = (v) => {
    let [m, d] = [-1, meio[v] || beirada[v] ? BEIRA : 0];
    for (const f of vizinhas[v]) { if (m >= 0 && faces[f].m !== m) return d | COR; m = faces[f].m; }
    return d;
  };
  while (total > alvo) {
    if (!fila.length) {
      if (!divisas) break;
      divisas = false;
      console.log('   divisas soltas com', total);
      for (let i = 0; i < adiado.length; i += 2) if (!morto[adiado[i]] && !morto[adiado[i + 1]]) propor(adiado[i], adiado[i + 1]);
      adiado = [];
      continue;
    }
    const { p, a, b, va, vb } = tira();
    if (morto[a] || morto[b] || versao[a] !== va || versao[b] !== vb) continue;
    // sem virar triângulo do avesso nem criar agulha, e sem encostar duas divisas que não são a mesma
    const comum = [...vizinhas[a]].filter((f) => vizinhas[b].has(f));
    const [va1, vb1] = [a, b].map((v) => new Set([...vizinhas[v]].flatMap((f) => faces[f].v)));
    if ([...va1].filter((v) => vb1.has(v) && v !== a && v !== b).length !== comum.length) continue;
    if (divisas) {
      const [ta, tb] = [divisa(a), divisa(b)];
      const e = (comum.length === 1 ? BEIRA : 0) | (comum.length === 2 && faces[comum[0]].m !== faces[comum[1]].m ? COR : 0);
      if (ta && tb && (!e || (ta & tb & ~e))) { adiado.push(a, b); continue; }
    }
    let ok = true;
    const guarda = [X[a], X[b]];
    for (const [v, i] of [[a, 0], [b, 1]])
      for (const f of vizinhas[v]) {
        if (comum.includes(f)) continue;
        const antes = nf(faces[f].v);
        X[v] = p;
        const depois = nf(faces[f].v);
        X[v] = guarda[i];
        const [l0, l1] = [Math.hypot(...antes), Math.hypot(...depois)];
        if (l1 < 1e-7 || (l0 > 1e-7 && antes[0] * depois[0] + antes[1] * depois[1] + antes[2] * depois[2] < 0.3 * l0 * l1)) { ok = false; break; }
      }
    if (!ok) continue;
    X[a] = p;
    meio[a] |= meio[b];
    beirada[a] |= beirada[b];
    for (let k = 0; k < 10; k++) Q[a][k] += Q[b][k];
    morto[b] = 1;
    versao[a]++;
    for (const f of comum) { faces[f].vivo = false; for (const v of faces[f].v) vizinhas[v].delete(f); total--; }
    for (const f of vizinhas[b]) { faces[f].v = faces[f].v.map((v) => (v === b ? a : v)); vizinhas[a].add(f); }
    const viz = new Set([...vizinhas[a]].flatMap((f) => faces[f].v));
    viz.delete(a);
    for (const v of viz) propor(a, v);
  }
  faces = faces.filter((f) => f.vivo);
  const novo = new Map();
  for (const f of faces) for (const v of f.v) if (!novo.has(v)) novo.set(v, novo.size);
  return { V: [...novo.keys()].map((v) => X[v]), F: faces.map((f) => ({ v: f.v.map((v) => novo.get(v)), m: f.m })) };
}

// ------------------------------------------------------------ guardar

function embrulhar(malha, caixa) {
  const { V, F } = malha;
  // a ponta do carro fica exatamente onde estava antes de enxugar
  const lado = (k) => [Math.min(...V.map((v) => v[k])), Math.max(...V.map((v) => v[k]))];
  const [, xm] = lado(0);
  const [, ym] = lado(1);
  const [z0, z1] = lado(2);
  const W = V.map(([x, y, z]) => [(x * caixa.x) / xm, y > 0.6 * ym ? y + ((y - 0.6 * ym) / (0.4 * ym)) * (caixa.y - ym) : y, caixa.z0 + ((z - z0) / (z1 - z0)) * (caixa.z1 - caixa.z0)]);
  F.sort((a, b) => a.m - b.m);
  const curto = W.length < 256;
  const b = Buffer.alloc(4 + W.length * 6 + F.length * (curto ? 3 : 6) + F.length);
  let o = b.writeUInt16LE(W.length, 0);
  o = b.writeUInt16LE(F.length, o);
  for (const v of W) for (const x of v) o = b.writeInt16LE(Math.round(x * 1000), o);
  for (const f of F) for (const v of f.v) o = curto ? b.writeUInt8(v, o) : b.writeUInt16LE(v, o);
  for (const f of F) o = b.writeUInt8(f.m, o);
  return { texto: b.toString('base64'), W, F };
}

const cab = (o) => `/** ${o} Gerado por ferramentas/gerar-longe.mjs: não edite à mão. */\n`;
const m3 = (x) => +x.toFixed(3);
const ids = Object.keys(modelos);
const tudo = { longe: {}, meio: {} };
const medidas = {};
const sopas = {};
for (const id of pedidos ?? ids) {
  const t0 = performance.now();
  const { ficha, criar } = await modelos[id]();
  const s = sopa(id, criar(ficha), ficha);
  const f = ficha;
  medirRodas(s, s.carro);
  medidas[id] = {
    roda: [f.raioRoda, f.larguraPneu, f.entreEixos / 2, s.aro].map(m3),
    // meia bitola, raio do escuro em volta da roda e meia largura da lataria ali: na frente e atrás
    eixos: [...s.vaos.flatMap((v, i) => [(i ? f.bitolaTraseira : f.bitolaDianteira) / 2, v.raio, v.fora]), f.largura / 2].map(m3),
    aro: s.corAro,
    espelho: s.espelho.map(m3),
  };
  const nota = [];
  for (const [nome, nivel] of Object.entries(NIVEIS)) {
    if (op.so && op.so !== nome) continue;
    const c = limpar(casco(s, nivel), nivel);
    const caixa = { x: f.largura / 2, y: f.altura, z0: f.entreEixos / 2 + f.balancoDianteiro - f.comprimento, z1: f.entreEixos / 2 + f.balancoDianteiro };
    const ext = [0, 1, 2].map((k) => c.V.reduce((a, v) => [Math.min(a[0], v[k]), Math.max(a[1], v[k])], [9, -9]));
    const e = embrulhar(enxugar(c, nivel.alvo), caixa);
    tudo[nome][id] = e;
    nota.push(`${nome}: ${e.F.length * 2} tri, ${e.texto.length} letras, casco ${c.F.length} tri, ${(ext[2][1] - ext[2][0]).toFixed(3)} x ${(ext[0][1] * 2).toFixed(3)} x ${ext[1][1].toFixed(3)}`);
  }
  console.log(id, `ficha ${f.comprimento} x ${f.largura} x ${f.altura} |`, nota.join(' | '), `| ${((performance.now() - t0) / 1000).toFixed(1)} s`);
  sopas[id] = s;
}
if (!pedidos) {
  const pasta = join(raiz, 'src/carros/longe');
  mkdirSync(pasta, { recursive: true });
  const lista = (o) => `{\n${Object.entries(o).map(([k, v]) => `  '${k}': ${v},`).join('\n')}\n}`;
  if (op.so !== 'meio') {
    writeFileSync(join(pasta, 'dados-longe.ts'), `${cab('Meia carroceria de cada carro, para mais de 60 m.')}export const LONGE: Readonly<Record<string, string>> = ${lista(Object.fromEntries(ids.map((i) => [i, `'${tudo.longe[i].texto}'`])))};\n`);
  }
  writeFileSync(join(pasta, 'medidas.ts'), `${cab('Roda, aro e retrovisor de cada carro, para as versões de longe.')}export interface Medidas {\n  /** Raio, largura do pneu, meio entre-eixos e raio do aro. */
  roda: readonly number[];\n  /** Na frente e atrás: meia bitola, raio do escuro em volta da roda e meia largura da lataria ali. No fim, meia largura do carro. */
  eixos: readonly number[];\n  /** Cor média do aro. */
  aro: readonly number[];\n  /** Retrovisor esquerdo: centro, largura e altura do vidro e material da casca. */
  espelho: readonly number[];\n}\n\nexport const MEDIDAS: Readonly<Record<string, Medidas>> = ${lista(Object.fromEntries(ids.map((i) => [i, JSON.stringify(medidas[i]).replace(/"(\w+)":/g, ' $1: ').replace(/,(?=\S)/g, ', ').replace(/}$/, ' }')])))};\n`);
  if (op.so !== 'longe') writeFileSync(join(pasta, 'dados-meio.ts'), `${cab('Meia carroceria de cada carro, de 25 a 60 m.')}export const MEIO: Readonly<Record<string, string>> = ${lista(Object.fromEntries(ids.map((i) => [i, `'${tudo.meio[i].texto}'`])))};\n`);
}
if (op.ver) {
  const m = await vite.ssrLoadModule('/src/carros/longe/index.ts');
  await m.carregarMeio();
  for (const id of pedidos ?? ids) ver(id, sopas[id], [m.geometriaDeLonge(id), m.geometriaDoMeio(id)]);
}
await vite.close();
process.exit(0);

// ------------------------------------------------------------ conferir sem navegador

/** Desenha modelo e versões de lado, de frente, de trás e de cima, um por linha. */
function ver(id, s, prontas) {
  const CORES = [[176, 60, 50], [40, 52, 64], [24, 25, 27], [220, 20, 20], [225, 235, 245], [170, 174, 178], [235, 238, 235], [240, 150, 20], [200, 200, 190]];
  const esc = id === 'onibus' ? 55 : 120;
  const quadros = [['lado', 5.8], ['frente', 2.4], ['tras', 2.4], ['cima', 5.8], ['tresq', 5.4]];
  const larg = quadros.reduce((a, [, l]) => a + l * (id === 'onibus' ? 2.4 : 1), 0);
  const alt = id === 'onibus' ? 3.8 : 2.3;
  const linhas = [{ tri: (fn) => { for (let t = 0; t < s.tipo.length; t++) fn([0, 1, 2].map((k) => [...s.pos.slice(t * 9 + k * 3, t * 9 + k * 3 + 3)]), s.zona[t] >= 0 ? null : s.tipo[t], t); } }];
  for (const g of prontas) {
    const { position: p, color: c } = g.attributes;
    linhas.push({ tri: (fn) => {
      for (let t = 0; t < g.index.count; t += 3) {
        const v = [0, 1, 2].map((k) => g.index.getX(t + k));
        const cor = [c.getX(v[0]), c.getY(v[0]), c.getZ(v[0])].map((x) => 255 * x ** (1 / 2.2));
        fn(v.map((k) => [p.getX(k), p.getY(k), p.getZ(k)]), 0, t, c.getW(v[0]) === 1 ? CORES[0] : cor);
      }
    } });
  }
  const [W, H] = [Math.ceil(larg * esc), Math.ceil(alt * esc) * linhas.length];
  const img = Buffer.alloc(W * H * 3, 205);
  const prof = new Float32Array(W * H).fill(-1e9);
  linhas.forEach((ln, li) => {
    let x0 = 0;
    for (const [q, l0] of quadros) {
      const l = l0 * (id === 'onibus' ? 2.4 : 1);
      const [cx, cy] = [(x0 + l / 2) * esc, (li + 1) * alt * esc - 0.12 * esc];
      const gira = ([x, y, z]) => {
        if (q === 'lado') return [-z, y, x];
        if (q === 'frente') return [x, y, z];
        if (q === 'tras') return [-x, y, -z];
        if (q === 'cima') return [-z, x + alt / 2 - 0.12, y];
        const a = 0.65;
        const [u, v] = [x * Math.cos(a) - z * Math.sin(a), x * Math.sin(a) + z * Math.cos(a)];
        return [u, y * 0.95 - v * 0.3 + 0.45, v * 0.95 + y * 0.3];
      };
      ln.tri((p, m, t, rgb) => {
        const g = p.map(gira);
        const n = [(p[1][1] - p[0][1]) * (p[2][2] - p[0][2]) - (p[1][2] - p[0][2]) * (p[2][1] - p[0][1]), (p[1][2] - p[0][2]) * (p[2][0] - p[0][0]) - (p[1][0] - p[0][0]) * (p[2][2] - p[0][2]), (p[1][0] - p[0][0]) * (p[2][1] - p[0][1]) - (p[1][1] - p[0][1]) * (p[2][0] - p[0][0])];
        const nl = Math.hypot(...n) || 1;
        const luz = 0.55 + 0.45 * Math.abs((n[0] * 0.45 + n[1] * 0.8 + n[2] * 0.4) / nl);
        const [A, B, C] = g.map(([x, y, z]) => [cx + x * esc, cy - y * esc, z]);
        const det = (B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1]);
        if (Math.abs(det) < 1e-6) return;
        for (let y = Math.max(0, Math.floor(Math.min(A[1], B[1], C[1]))); y <= Math.min(H - 1, Math.max(A[1], B[1], C[1])); y++)
          for (let x = Math.max(0, Math.floor(Math.min(A[0], B[0], C[0]))); x <= Math.min(W - 1, Math.max(A[0], B[0], C[0])); x++) {
            const [px, py] = [x + 0.5, y + 0.5];
            const b = ((px - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (py - A[1])) / det;
            const c = ((B[0] - A[0]) * (py - A[1]) - (px - A[0]) * (B[1] - A[1])) / det;
            if (b < 0 || c < 0 || b + c > 1) continue;
            const z = A[2] + b * (B[2] - A[2]) + c * (C[2] - A[2]);
            const k = y * W + x;
            if (z <= prof[k]) continue;
            prof[k] = z;
            const w = p[0].map((v, i) => v + b * (p[1][i] - v) + c * (p[2][i] - v));
            const tipo = m ?? pinturaDoOnibus([0, w[1], w[2]], w[0], s.zona[t]);
            (rgb ?? CORES[tipo]).forEach((v, i) => { img[k * 3 + i] = v * luz; });
          }
      });
      x0 += l;
    }
  });
  writeFileSync(join(saida, `longe-${id}.ppm`), Buffer.concat([Buffer.from(`P6\n${W} ${H}\n255\n`), img]));
}
