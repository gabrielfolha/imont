// Quais casas são geminadas, pelo que se mede: contornos colados do mesmo tamanho, ou um contorno largo com dois endereços de moradia.
// Só forma e contagem: nada daqui diz onde alguém mora.

const LADO = 30;
/** Até quanto a largura, a fundura e a área de duas metades diferem no desenho dos telhados. */
const [DE_LADO, DE_AREA] = [0.12, 0.15];

function medidas(q) {
  const [a, b] = [q.pts[q.frente], q.pts[(q.frente + 1) % q.pts.length]];
  const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
  const d = [(b[0] - a[0]) / l, (b[1] - a[1]) / l];
  return { q, d, ...caixaEm(q.pts, d), m2: Math.abs(q.pts.reduce((s, p, k) => { const r = q.pts[(k + 1) % q.pts.length]; return s + p[0] * r[1] - r[0] * p[1]; }, 0)) / 2 };
}
function caixaEm(pts, d) {
  const [us, vs] = [pts.map((p) => p[0] * d[0] + p[1] * d[1]), pts.map((p) => p[1] * d[0] - p[0] * d[1])];
  const [u0, u1, v0, v1] = [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)];
  return { u0, u1, v0, v1, larga: u1 - u0, funda: v1 - v0 };
}
const perto = (a, b, k) => Math.abs(a - b) < k * a;

/** Marca em cada casa `gemea`: 1 quando são duas num contorno só, ou o ponto [x, z] que dá a cor e o jeito às coladas iguais. */
export function geminadas(predios) {
  const casas = predios.filter((q) => ['casa', 'sobrado'].includes(q.uso) && !q.regra && !q.saiu).map(medidas);
  const conta = { fileiras: 0, casas: 0, numSo: 0 };
  const grade = new Map();
  for (const c of casas) {
    const k = `${Math.floor(c.q.mx / LADO)},${Math.floor(c.q.mz / LADO)}`;
    (grade.get(k) ?? grade.set(k, []).get(k)).push(c);
  }
  const grupo = new Map(casas.map((c) => [c, [c]]));
  for (const c of casas) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const o of grade.get(`${Math.floor(c.q.mx / LADO) + i},${Math.floor(c.q.mz / LADO) + j}`) ?? []) {
    if (o === c || o.q.andares !== c.q.andares || grupo.get(o) === grupo.get(c) || c.d[0] * o.d[0] + c.d[1] * o.d[1] < 0.985) continue;
    const e = caixaEm(o.q.pts, c.d);
    const colada = Math.abs(Math.max(e.u0 - c.u1, c.u0 - e.u1)) < 0.6 && Math.min(e.v1, c.v1) - Math.max(e.v0, c.v0) > 0.7 * Math.min(c.funda, e.funda);
    if (!colada || !perto(c.larga, e.larga, DE_LADO) || !perto(c.funda, e.funda, DE_LADO) || !perto(c.m2, o.m2, DE_AREA)) continue;
    const juntas = [...grupo.get(c), ...grupo.get(o)];
    for (const k of juntas) grupo.set(k, juntas);
  }
  for (const l of new Set(grupo.values())) {
    if (l.length < 2) continue;
    conta.fileiras++;
    conta.casas += l.length;
    for (const c of l) c.q.gemea = [l[0].q.mx, l[0].q.mz];
  }
  for (const c of casas) {
    if (c.q.gemea || !(c.q.moradias >= 2) || c.larga < 9.6 || c.funda < 6 || c.larga > 22 || c.larga < c.funda * 0.9 || c.m2 < 0.9 * c.larga * c.funda || c.q.andares > 2) continue;
    c.q.gemea = 1;
    conta.numSo++;
  }
  return conta;
}
