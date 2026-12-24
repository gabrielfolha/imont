import { Matrix4, type MeshStandardMaterial } from 'three';
import { SALAO } from '../lugares/restaurante/medidas';
import type { Lugar3D } from '../mapa/pedaco';

/** O minuto do dia em que o salão do restaurante fecha e apaga: dez para a meia-noite. */
export const SALAO_APAGA = 1430;

/** Da cidade para o lote do restaurante. */
const noLote = { value: new Matrix4() };

/** Diz onde o restaurante fica: as malhas dele são montadas já nas coordenadas da cidade. */
export function assentarSalao({ x, y, z, rumo }: Lugar3D): void {
  noLote.value.makeRotationY(rumo).setPosition(x, y, z).invert();
}

const f = (n: number) => n.toFixed(3);

/**
 * O salão visto pelo vidro: parede do fundo com lambri e quadros, forro com lustres, mesas, e gente sentada perto da janela.
 * Nada disso tem geometria: cada ponto do vidro segue o olhar até a parede em que ele bate, e a sala fica no lugar quando se anda.
 */
const DENTRO = /* glsl */ `
float sorteDaMesa(float n) { return fract(sin(n * 91.7) * 4375.5); }
vec3 salaoPorDentro(vec3 p, vec3 olhar, vec3 n) {
  const vec3 a = vec3(${f(SALAO.x0)}, -0.1, ${f(SALAO.z0)}), b = vec3(${f(SALAO.x1)}, 3.3, ${f(SALAO.z1)});
  // o vidro da guarita usa o mesmo material: lá, só uma luz lisa
  if (any(lessThan(p, a - 0.3)) || any(greaterThan(p, b + 0.3))) return vec3(0.55, 0.42, 0.28);
  vec3 q = clamp(p, a + 0.01, b - 0.01), r = normalize(olhar);
  vec3 ate = (mix(a, b, step(0.0, r)) - q) / (sign(r) * max(abs(r), 1e-4));
  float t = min(ate.x, min(ate.y, ate.z));
  vec3 h = q + r * t;
  vec3 c;
  if (t == ate.y) {
    // lustres no forro, e o clarão deles no piso
    vec2 m = fract(h.xz / vec2(2.6, 2.4)) - 0.5;
    float perto = exp(-dot(m, m) * (r.y > 0.0 ? 26.0 : 9.0));
    c = r.y > 0.0 ? vec3(0.62, 0.46, 0.30) + vec3(1.6, 1.15, 0.7) * perto : vec3(0.20, 0.11, 0.06) + vec3(0.22, 0.13, 0.07) * perto;
  } else {
    float ao = t == ate.x ? h.z : h.x;
    c = h.y < 1.05 ? vec3(0.20, 0.10, 0.05) : vec3(0.74, 0.47, 0.25);
    // a luz desce em leque de cada arandela, e entre elas há um quadro
    vec2 m = vec2(fract(ao / 2.2) - 0.5, h.y - 2.35);
    c *= 0.62 + 0.75 * exp(-m.x * m.x * 18.0 - m.y * m.y * 1.6);
    vec2 k = abs(vec2(fract(ao / 2.2 + 0.5) - 0.5, h.y - 1.85));
    if (k.x < 0.17 && k.y < 0.28) c = k.x < 0.14 && k.y < 0.23 ? vec3(0.34, 0.30, 0.20) : vec3(0.12, 0.07, 0.04);
  }
  // duas fileiras de gente à mesa, com o lustre baixo de cada uma
  for (int i = 1; i >= 0; i--) {
    float fundo = 1.0 + 2.3 * float(i);
    float u = fundo / max(-dot(r, n), 0.05);
    if (u > t) continue;
    vec3 g = q + r * u;
    float ao = abs(n.x) > 0.5 ? g.z : g.x, mesa = ao / 1.5 + 0.37 * float(i), e = (fract(mesa) - 0.5) * 1.5, qual = floor(mesa) + 40.0 * float(i);
    float lustre = length(vec2(e, (g.y - 2.02) * 1.5));
    c += vec3(1.5, 0.95, 0.45) * exp(-lustre * lustre * 34.0) + vec3(0.10, 0.06, 0.03) * exp(-lustre * 2.6);
    float lado = abs(e) - 0.42;
    float corpo = min(length(vec2(lado, g.y - 1.22)) - 0.105, max(abs(lado) - 0.2 + 0.35 * max(g.y - 0.92, 0.0), g.y - 1.08));
    bool cheia = sorteDaMesa(qual + step(0.0, e) * 0.5) < 0.72;
    if (cheia && corpo < 0.0) c = mix(vec3(0.17, 0.09, 0.05), vec3(0.30, 0.13, 0.09), sorteDaMesa(qual + 3.0 + step(0.0, e))) * (g.y > 1.1 ? vec3(1.5, 1.2, 1.0) : vec3(1.0));
    else if (abs(e) < 0.36 && g.y < 0.80) c = vec3(0.46, 0.35, 0.25) * smoothstep(0.35, 0.8, g.y);
  }
  return c;
}`;

/** Põe o salão atrás do vidro de `m`, na luz própria dele: apagada, a conta nem roda. */
export function comSalao<M extends MeshStandardMaterial>(m: M): M {
  m.onBeforeCompile = (s) => {
    s.uniforms.noLote = noLote;
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nuniform mat4 noLote;\nvarying vec3 vNoLote;\nvarying vec3 vOlharNoLote;\nvarying vec3 vParaFora;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvec3 naCidade = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvNoLote = (noLote * vec4(naCidade, 1.0)).xyz;\nvOlharNoLote = mat3(noLote) * (naCidade - cameraPosition);\nvParaFora = mat3(noLote) * (mat3(modelMatrix) * normal);');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vNoLote;\nvarying vec3 vOlharNoLote;\nvarying vec3 vParaFora;\n${DENTRO}`)
      .replace('#include <emissivemap_fragment>', 'if (emissive.r > 0.0) totalEmissiveRadiance *= salaoPorDentro(vNoLote, vOlharNoLote, vParaFora);');
  };
  m.customProgramCacheKey = () => 'salao';
  return m;
}
