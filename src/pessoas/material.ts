import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping } from 'three';
import { ALTO, INCLINA, LARGO, PECAS, mapaDePregas } from './corpo/pregas';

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
    // duas faixas no peito e na manga, e duas na canela
    if (tipo == 6.0) { float y = p.y > 0.5 ? p.y - 0.47 : p.y; return mix(base, outra * 1.25, smoothstep(0.003, 0.0, abs(abs(y - 0.24) - 0.085) - 0.024)); }
    return base;
  }`;

/**
 * De perto: pregas, costura e trama do pano, poros e barba, fios de cabelo. Tudo vem de uma textura só (corpo/pregas.ts), que traz a
 * inclinação em volta e ao longo do pano, o tom e uma máscara. `vDobra` é o lugar nela, a força e os metros até a barra.
 */
const PREGAS = /* glsl */ `
  uniform sampler2D pregas;
  vec3 enrugar(vec3 n, vec3 olho, vec2 lugar, vec2 inclina) {
    vec3 px = dFdx(olho), py = dFdy(olho);
    vec2 a = dFdx(lugar), b = dFdy(lugar);
    vec3 r = cross(py, n), s = cross(n, px);
    vec3 volta = r * a.x + s * b.x, longo = r * a.y + s * b.y;
    float tv = dot(volta, volta), tl = dot(longo, longo);
    if (tv == 0.0 || tl == 0.0) return n;
    return normalize(n - volta * inversesqrt(tv) * inclina.x - longo * inversesqrt(tl) * inclina.y);
  }`;

const COR_DE_PERTO = /* glsl */ `
  float tipo = floor(vPano.x + 0.5);
  vec4 prega = texture2D(pregas, vDobra.xy);
  bool ehPele = tipo == 8.0, ehFio = tipo == 7.0;
  // fio de cabelo acaba em fio, não em linha
  if (ehFio && prega.a > vDobra.z * 1.02 + 0.0001) discard;
  float tomDoPano = vDobra.z > 0.0 ? prega.b * 2.0 : 1.0;
  vec3 cor = ehPele || ehFio ? vColor.rgb : estampar(vColor.rgb, vCor2, vPano.xyz);
  float segunda = ehPele ? min(1.0, vDobra.z * (0.25 + 0.75 * prega.a)) : ehFio ? 0.0 : vDobra.z > 0.0 ? prega.a : 0.0;
  if (!ehPele && !ehFio) {
    float fino = max(0.0016, fwidth(vDobra.w));
    tomDoPano *= 1.0 - 0.3 * max(0.0, 1.0 - abs(vDobra.w - 0.017) / fino) * 0.0016 / fino - 0.25 * max(0.0, 1.0 - vDobra.w / 0.003);
    // trama: só a um palmo do olho
    vec2 t = vPano.yz * 3600.0;
    tomDoPano *= 1.0 + 0.09 * sin(t.x) * sin(t.y) * clamp(1.0 - fwidth(t.y) * 0.5, 0.0, 1.0);
  }
  diffuseColor.rgb = mix(cor, vCor2, segunda) * tomDoPano;`;
const COR_DE_LONGE = /* glsl */ `
  float tipo = floor(vPano.x + 0.5);
  diffuseColor.rgb = tipo == 8.0 ? mix(vColor.rgb, vCor2, min(1.0, vDobra.z * 0.55)) : tipo == 7.0 ? vColor.rgb : estampar(vColor.rgb, vCor2, vPano.xyz);`;
const NORMAL_DE_PERTO = /* glsl */ `
  float forcaDaPrega = ehPele ? 0.6 : ehFio ? 1.0 : vDobra.z;
  if (forcaDaPrega > 0.0) normal = enrugar(normal, -vViewPosition, vDobra.xy, (prega.rg * 2.0 - 1.0) * ${INCLINA.toFixed(2)} * forcaDaPrega);`;
/** Contorno claro de luz do céu, que destaca a pessoa do fundo; na pele ele é quente, da luz que passa por dentro dela. */
const CONTORNO = /* glsl */ `
  outgoingLight += diffuseColor.rgb * (tipo == 8.0 ? vec3(0.95, 0.5, 0.42) : vec3(0.55, 0.62, 0.75)) * 0.3 * pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
  #include <opaque_fragment>`;

let textura: DataTexture | null = null;
/** Só é chamada quando já há malha para desenhar, com as pregas pintadas. */
function texturaDePregas(): DataTexture {
  if (textura) return textura;
  textura = new DataTexture(mapaDePregas(), LARGO, ALTO * PECAS.length);
  textura.wrapS = RepeatWrapping;
  textura.magFilter = LinearFilter;
  textura.minFilter = LinearMipmapLinearFilter;
  textura.generateMipmaps = true;
  textura.anisotropy = 4;
  textura.needsUpdate = true;
  return textura;
}

/** Dois materiais para todo mundo: o de perto, com pregas e fios, e o de longe, que não lê textura nenhuma. */
export function criarMaterialPessoa(perto: boolean): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 });
  m.name = perto ? 'pessoa' : 'pessoa-longe';
  m.onBeforeCompile = (s) => {
    if (perto) s.uniforms.pregas = { value: texturaDePregas() };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 cor2; attribute vec4 pano; attribute vec4 dobra; varying vec3 vCor2; varying vec4 vPano; varying vec4 vDobra;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCor2 = cor2; vPano = pano; vDobra = dobra;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCor2; varying vec4 vPano; varying vec4 vDobra;\n${PANO}\n${perto ? PREGAS : ''}`)
      .replace('#include <color_fragment>', perto ? COR_DE_PERTO : COR_DE_LONGE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPano.w, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', perto ? NORMAL_DE_PERTO : '')
      .replace('#include <opaque_fragment>', CONTORNO);
  };
  m.customProgramCacheKey = () => (perto ? 'pessoa-perto-2' : 'pessoa-longe-2');
  return m;
}
