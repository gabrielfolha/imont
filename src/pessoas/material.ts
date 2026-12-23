import { DataTexture, LinearFilter, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping } from 'three';
import { ALTO, INCLINA, LARGO, PECAS, mapaDePregas } from './corpo/pregas';

/** Estampas desenhadas pela conta, em metros do pano, sem textura. A ordem é a de ESTAMPAS. */
const PANO = /* glsl */ `
  float linhaMacia(float x, float corte) { float w = fwidth(x) * 0.75 + 0.001; return smoothstep(corte - w, corte + w, abs(fract(x) - 0.5) * 2.0); }
  float dentroDe(float d) { float w = fwidth(d) * 0.75 + 0.0002; return smoothstep(w, -w, d); }
  float quadro(vec2 p, vec2 c, vec2 meia) { vec2 d = abs(p - c) - meia; return max(d.x, d.y); }
  /** Algarismo de sete riscos, com 10 por 20 cm. */
  float numero(vec2 p, int riscos) {
    float d = 9.0;
    if ((riscos & 1) != 0) d = min(d, quadro(p, vec2(0.0, -0.09), vec2(0.05, 0.0145)));
    if ((riscos & 2) != 0) d = min(d, quadro(p, vec2(0.0355, -0.045), vec2(0.0145, 0.0595)));
    if ((riscos & 4) != 0) d = min(d, quadro(p, vec2(0.0355, 0.045), vec2(0.0145, 0.0595)));
    if ((riscos & 8) != 0) d = min(d, quadro(p, vec2(0.0, 0.09), vec2(0.05, 0.0145)));
    if ((riscos & 16) != 0) d = min(d, quadro(p, vec2(-0.0355, 0.045), vec2(0.0145, 0.0595)));
    if ((riscos & 32) != 0) d = min(d, quadro(p, vec2(-0.0355, -0.045), vec2(0.0145, 0.0595)));
    if ((riscos & 64) != 0) d = min(d, quadro(p, vec2(0.0), vec2(0.05, 0.0145)));
    return dentroDe(d);
  }
  /** Desenho pequeno no peito, sem marca: lua com estrelas, serra, a palavra OLA ou um losango do lado esquerdo. */
  float noPeito(vec2 p, int qual) {
    vec2 c = p - vec2(0.0, 0.2);
    if (qual == 0) return max(dentroDe(max(length(c) - 0.05, 0.043 - length(c - vec2(0.021, -0.011)))), max(dentroDe(length(c - vec2(0.018, -0.016)) - 0.0065), dentroDe(length(c - vec2(0.036, 0.008)) - 0.004)));
    if (qual == 1) {
      float serra = max(min(abs(c.x + 0.022) * 1.15 - c.y - 0.036, abs(c.x - 0.03) * 1.3 - c.y - 0.012), c.y - 0.028);
      return max(dentroDe(max(serra, abs(c.x) - 0.075)), dentroDe(abs(length(c + vec2(-0.045, 0.034)) - 0.0115) - 0.002)) * (1.0 - dentroDe(abs(c.y - 0.016) - 0.0016));
    }
    if (qual == 2) {
      vec2 l = c * 2.7;
      return max(max(numero(l + vec2(0.13, 0.0), 63), numero(l, 56)), numero(l - vec2(0.13, 0.0), 119));
    }
    return dentroDe(abs(p.x - 0.088) + abs(p.y - 0.165) - 0.0125);
  }
  vec3 estampar(vec3 base, vec3 outra, vec3 q, bool manga) {
    float tipo = floor(q.x + 0.5);
    int qual = int(floor((q.x - tipo) * 10.0 + 0.5));
    vec2 p = q.yz;
    float longe = clamp(1.0 - fwidth(p.y) * 14.0, 0.0, 1.0);
    if (tipo == 1.0) return mix(base, outra, linhaMacia(p.y / 0.056, 0.55) * 0.9);
    if (tipo == 2.0) {
      // catorze quadros na volta do corpo, com um fio escuro no meio de cada um
      vec2 g = p * 14.0 / 1.04;
      float faixas = linhaMacia(g.x, 0.5) + linhaMacia(g.y, 0.5), fio = max(linhaMacia(g.x + 0.5, 0.9), linhaMacia(g.y + 0.5, 0.9));
      return mix(base, outra, faixas * 0.42 * mix(0.6, 1.0, longe)) * (1.0 - 0.4 * fio * longe);
    }
    if (tipo == 3.0) {
      vec2 g = p / 0.062; float fila = floor(g.y); g.x += mod(fila, 2.0) * 0.5;
      vec2 c = fract(g) - 0.5; float r = length(c); float a = atan(c.y, c.x) + fila;
      float petala = smoothstep(0.03, -0.03, r - 0.24 - 0.075 * cos(a * 5.0));
      vec3 flor = mix(outra, vec3(0.95, 0.72, 0.16), smoothstep(0.1, 0.07, r));
      return mix(base, flor, petala * mix(0.55, 1.0, longe));
    }
    if (tipo == 4.0) {
      // a sarja some antes de cada fio ficar menor que um ponto da tela, senão vira desenho de onda na calça
      float s = (p.x + p.y) * 1700.0;
      return base * (1.0 + sin(s) * 0.14 * clamp(1.5 - fwidth(s) * 0.9, 0.0, 1.0) + sin(p.x * 31.0) * sin(p.y * 17.0) * 0.04);
    }
    if (tipo == 5.0) return mix(base, outra, smoothstep(0.004, 0.0, abs(abs(p.y - 0.29) - 0.018) - 0.012));
    // duas faixas no peito e na manga, e duas na canela
    if (tipo == 6.0) { float y = p.y > 0.5 ? p.y - 0.47 : p.y; return mix(base, outra * 1.25, smoothstep(0.003, 0.0, abs(abs(y - 0.24) - 0.085) - 0.024)); }
    if (tipo == 9.0) return manga ? base : mix(base, outra, noPeito(p, qual) * 0.92);
    // camisa de time de bairro: o corte de cor muda, o número vai nas costas e pequeno na frente
    if (tipo == 10.0) {
      if (manga) return mix(base, outra, qual == 1 ? 1.0 : smoothstep(0.128, 0.131, p.y));
      float cor = qual == 0 ? dentroDe(p.y - 0.115 + 0.12 * min(abs(p.x), abs(0.52 - abs(p.x)))) : qual == 1 ? dentroDe(abs(abs(abs(p.x) - 0.26)) - 0.022) : qual == 2 ? dentroDe(abs(p.y - 0.2) - 0.034) : linhaMacia(p.x / 0.0743, 0.86);
      int riscos = qual == 0 ? 7 : qual == 1 ? 127 : qual == 2 ? 109 : 79;
      vec2 costas = vec2(p.x > 0.0 ? p.x - 0.52 : p.x + 0.52, p.y - 0.27);
      float fundo = qual > 1 ? max(numero(costas * 0.86, 127), dentroDe(quadro(costas, vec2(0.0), vec2(0.075, 0.125)))) : 0.0;
      vec3 c = mix(mix(base, outra, cor), base, fundo);
      return mix(c, outra, max(numero(costas, riscos), max(numero((p - vec2(-0.075, qual == 2 ? 0.128 : 0.185)) * 3.2, riscos), dentroDe(length(p - vec2(0.082, qual == 2 ? 0.128 : 0.17)) - 0.0145) * (1.0 - cor))));
    }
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
  // fio de cabelo acaba em fio, não em linha; a beirada de cada fio cobre só parte do pixel, senão vira degrau.
  // no cheio do cabelo o vão entre os fios é escuro, não é furo: por ele se veria o céu
  float sobra = vDobra.z * 1.02 + 0.0001 - prega.a;
  float cobre = ehFio ? clamp(sobra / max(fwidth(sobra), 0.0001) + 0.5 + smoothstep(0.9, 0.99, vDobra.z), 0.0, 1.0) : 1.0;
  if (cobre <= 0.0) discard;
  diffuseColor.a = cobre;
  float tomDoPano = vDobra.z > 0.0 ? prega.b * 2.0 : 1.0;
  vec3 cor = ehPele || ehFio ? vColor.rgb : estampar(vColor.rgb, vCor2, vPano.xyz, vDobra.y * ${PECAS.length.toFixed(1)} < 1.0);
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
  diffuseColor.rgb = tipo == 8.0 ? mix(vColor.rgb, vCor2, min(1.0, vDobra.z * 0.55)) : tipo == 7.0 ? vColor.rgb : estampar(vColor.rgb, vCor2, vPano.xyz, vDobra.y * ${PECAS.length.toFixed(1)} < 1.0);`;
const NORMAL_DE_PERTO = /* glsl */ `
  float forcaDaPrega = ehPele ? 0.6 : ehFio ? 1.0 : vDobra.z;
  if (forcaDaPrega > 0.0) normal = enrugar(normal, -vViewPosition, vDobra.xy, (prega.rg * 2.0 - 1.0) * ${INCLINA.toFixed(2)} * forcaDaPrega);`;
/** Quem está colada na câmera some em pontinhos, cada vez mais ralos. */
const SUMIR = /* glsl */ `
  if (vSumida > 0.001) {
    float ponto = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
    float fica = min(1.0, (1.0 - vSumida * 1.2 - ponto) * 5.0 + 1.0);
    if (fica <= 0.0) discard;
    diffuseColor.a *= fica;
  }`;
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
  m.alphaToCoverage = perto;
  m.onBeforeCompile = (s) => {
    if (perto) s.uniforms.pregas = { value: texturaDePregas() };
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 cor2; attribute vec4 pano; attribute vec4 dobra; varying vec3 vCor2; varying vec4 vPano; varying vec4 vDobra; varying float vSumida;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvCor2 = cor2; vPano = pano; vDobra = dobra; vSumida = 0.0;\n#ifdef USE_SKINNING\nvSumida = texelFetch(boneTexture, ivec2(0), 0).w;\n#endif');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying vec3 vCor2; varying vec4 vPano; varying vec4 vDobra; varying float vSumida;\n${PANO}\n${perto ? PREGAS : ''}`)
      .replace('#include <color_fragment>', perto ? COR_DE_PERTO + SUMIR : COR_DE_LONGE)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(vPano.w, 0.05, 1.0);')
      .replace('#include <normal_fragment_maps>', perto ? NORMAL_DE_PERTO : '')
      .replace('#include <opaque_fragment>', CONTORNO);
  };
  m.customProgramCacheKey = () => (perto ? 'pessoa-perto-7' : 'pessoa-longe-5');
  return m;
}
