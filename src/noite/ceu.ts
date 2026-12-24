import { Color, Vector3 } from 'three';

/** Em que minutos do dia o céu do entardecer vira o da noite. */
const [COMECA, ACABA] = [1166, 1236];
/** De 0 a 1, quanto do céu já é o da noite. */
export function fechouEm(minuto: number): number {
  const t = Math.min(1, Math.max(0, (minuto - COMECA) / (ACABA - COMECA)));
  return t * t * (3 - 2 * t);
}

/** O ar de noite, ao longe: escuro, com um resto do clarão da cidade. */
export const AR_DA_NOITE = new Color(0.07, 0.056, 0.06);

/** O que o céu lê: `fechou`, e para que lado fica o centro da cidade (x, z), com a força do clarão dele em z. */
export const doCeuDaNoite = { fechou: { value: 0 }, centro: { value: new Vector3(0, 0, 0) } };

/** Metros do centro em que o clarão dele já está inteiro de um lado só. */
const LONGE_DO_CENTRO = 1800;
/** Quem está no centro vê o clarão em toda a volta; de um bairro, só para o lado dele. */
export function virarParaOCentro(x: number, z: number): void {
  const longe = Math.hypot(x, z);
  doCeuDaNoite.centro.value.set(-x / (longe || 1), -z / (longe || 1), Math.min(1, longe / LONGE_DO_CENTRO));
}

/** O poente fica do mesmo lado o ano inteiro neste jogo: o clarão dele dura depois de o sol sumir. */
export const POENTE = /* glsl */ `
  float paraOPoente = max(dot(normalize(d.xz + 1e-5), vec2(-0.985, 0.174)), 0.0);
  c = mix(c, c * vec3(0.80, 0.72, 0.92), dourado * (1.0 - paraOPoente) * 0.5);
  c += vec3(1.5, 0.50, 0.13) * dourado * paraOPoente * paraOPoente * exp(-y * 5.5) * (1.0 - 0.35 * m);
  c += vec3(0.85, 0.22, 0.22) * dourado * m * paraOPoente * exp(-y * 2.2) * 0.55;`;

/** `vec3 ceuDaNoite(vec3 d, vec3 lua, float nuvem)`: usa o ruído `n` do céu do dia. */
export const CEU_DA_NOITE = /* glsl */ `
uniform float fechou;
uniform vec3 centro;
vec3 sorteio(vec3 p) { return fract(sin(vec3(dot(p, vec3(127.1, 311.7, 74.7)), dot(p, vec3(269.5, 183.3, 246.1)), dot(p, vec3(113.5, 271.9, 124.6)))) * 43758.5453); }
vec3 ceuDaNoite(vec3 d, vec3 lua, float nuvem) {
  float y = max(d.y, 0.0);
  vec3 c = mix(vec3(0.026, 0.033, 0.062), vec3(0.006, 0.009, 0.025), smoothstep(0.0, 0.7, y));
  float lado = mix(1.0, 0.4 + 0.75 * max(dot(normalize(d.xz + 1e-5), centro.xy), -0.3), centro.z);
  // as luzes da cidade no ar: quentes e baixas
  c += vec3(0.125, 0.078, 0.045) * lado * exp(-y * 7.0);
  float r = length(d - lua);
  float claro = exp(-r * 26.0) * 0.05 + exp(-r * 6.0) * 0.014;
  c = mix(c, vec3(0.030, 0.028, 0.036) + vec3(0.075, 0.048, 0.030) * lado * exp(-y * 2.6) + claro * 1.6, nuvem * 0.7);
  c += vec3(0.80, 0.88, 1.0) * claro;
  // poucas estrelas: a cidade apaga as outras
  vec3 cela = floor(d * 150.0), q = sorteio(cela);
  if (q.x > 0.9978) c += mix(vec3(0.7, 0.8, 1.0), vec3(1.0, 0.86, 0.7), q.z) * smoothstep(0.26, 0.0, length(d - normalize(cela + 0.3 + 0.4 * q.yzx)) * 150.0) * (0.12 + 0.75 * q.y * q.y) * smoothstep(0.08, 0.42, d.y) * (1.0 - nuvem);
  c = mix(c, vec3(1.0, 0.95, 0.84) * (0.62 + 0.42 * n(d.xy * 420.0)), smoothstep(0.0118, 0.0106, r) * (1.0 - 0.75 * nuvem));
  return c;
}`;
