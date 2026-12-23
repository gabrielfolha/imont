import { type IUniform, MeshStandardMaterial } from 'three';

/** Estampas desenhadas pela conta, em metros do pano, sem textura. A ordem é a de ESTAMPAS. */
const PANO = /* glsl */ `
  float linhaMacia(float x, float corte) { float w = fwidth(x) * 0.75 + 0.001; return smoothstep(corte - w, corte + w, abs(fract(x) - 0.5) * 2.0); }
  vec3 estampar(vec3 base, vec3 outra, vec3 q) {
    float tipo = floor(q.x + 0.5);
    vec2 p = q.yz;
    float longe = clamp(1.0 - fwidth(p.y) * 14.0, 0.0, 1.0);
    if (tipo == 1.0) return mix(base, outra, linhaMacia(p.y / 0.056, 0.55) * 0.9);
    if (tipo == 2.0) {
      float a = linhaMacia(p.x / 0.05, 0.5), b = linhaMacia(p.y / 0.05, 0.5);
      return mix(base, outra, (a * 0.38 + b * 0.38) * mix(0.6, 1.0, longe));
    }
    if (tipo == 3.0) {
      vec2 g = p / 0.062; float fila = floor(g.y); g.x += mod(fila, 2.0) * 0.5;
      vec2 c = fract(g) - 0.5; float r = length(c); float a = atan(c.y, c.x) + fila;
      float petala = smoothstep(0.03, -0.03, r - 0.24 - 0.075 * cos(a * 5.0));
      vec3 flor = mix(outra, vec3(0.95, 0.72, 0.16), smoothstep(0.1, 0.07, r));
      return mix(base, flor, petala * mix(0.55, 1.0, longe));
    }
    if (tipo == 4.0) {
      float t = sin((p.x + p.y) * 1700.0) * 0.5 + 0.5; float m = sin(p.x * 31.0) * sin(p.y * 17.0);
      return base * (1.0 + (t - 0.5) * 0.28 * longe + m * 0.07);
    }
    if (tipo == 5.0) return mix(base, outra, smoothstep(0.004, 0.0, abs(abs(p.y - 0.29) - 0.018) - 0.012));
    if (tipo == 6.0) { float f = smoothstep(0.003, 0.0, abs(abs(p.y - 0.24) - 0.085) - 0.024); return mix(base, outra * 1.25, f); }
    if (tipo == 7.0) {
      float f = sin(p.x * 610.0 + sin(p.y * 31.0 + p.x * 90.0) * 2.6) * 0.45 + sin(p.x * 1370.0 + p.y * 47.0) * 0.35 + sin(p.x * 173.0 - p.y * 21.0) * 0.4;
      return mix(base, outra, clamp(0.4 + f * 0.42 * longe, 0.0, 1.0));
    }
    return base;
  }`;

/** Dobras largas e trama fina do pano: mexem só na normal, e somem de longe. */
const DOBRA = /* glsl */ `
  float relevoPano(vec2 p) {
    float a = sin(p.y * 46.0 + sin(p.x * 21.0) * 1.7) * sin(p.x * 17.0 + p.y * 13.0);
    float b = sin(p.x * 39.0 - p.y * 57.0 + a * 1.4);
    return a * 0.0019 + b * 0.0011;
  }
  vec3 amassar(vec3 n, vec3 olho, vec2 p, float quanto) {
    vec3 dx = dFdx(olho), dy = dFdy(olho);
    float h = relevoPano(p);
    vec2 d = vec2(dFdx(h), dFdy(h)) * quanto;
    vec3 r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1);
    vec3 g = sign(det) * (d.x * r1 + d.y * r2);
    return normalize(abs(det) * n - g);
  }`;

const uniformes: Record<string, IUniform> = {};

/** Um material só para todo mundo: cor no ponto, estampa e aspereza no atributo `pano`. */
export function criarMaterialPessoa(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.name = 'pessoa';
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniformes);
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 cor2; attribute vec4 pano; varying vec3 vCor2; varying vec4 vPano;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCor2 = cor2; vPano = pano;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCor2; varying vec4 vPano;\n${PANO}\n${DOBRA}`)
      .replace('#include <color_fragment>', 'diffuseColor.rgb = estampar(vColor.rgb, vCor2, vPano.xyz);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPano.w, 0.05, 1.0);')
      // pano tem aspereza de 0,84 para cima; pele, cabelo e plástico ficam lisos
      .replace('#include <normal_fragment_maps>', 'if (vPano.w > 0.84) normal = amassar(normal, -vViewPosition, vPano.yz, clamp(1.0 - vViewPosition.z / 16.0, 0.0, 1.0));')
      // contorno claro de luz do céu: destaca a pessoa do fundo sem mudar a cor
      .replace('#include <opaque_fragment>', 'outgoingLight += diffuseColor.rgb * vec3(0.55, 0.62, 0.75) * 0.32 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'pessoa-1';
  return m;
}
