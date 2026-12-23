import { Color, MeshStandardMaterial } from 'three';
import { CAMADA, LADRILHOS } from '../cenario/camadas';
import { olhar, trocar } from '../cenario/superficie';
import type { Texturas } from '../cenario/texturas';
import { RELEVO_DO_CHAO } from './material-asfalto';
import { NA_SAIA, SARJETA } from './perfil';
import { TONS_DO_SOLO } from './material-terreno';

/*
 * Guia, sarjeta e saia da calçada. A textura delas vem no metro da rua e na dobra do concreto (DOBRADO, em perfil.ts), e
 * é isso que põe cada coisa no lugar: a junta de peça a peça, a linha d'água com a terra e a folha que a chuva deixou, a
 * marca de pneu na face da guia, o mato na fresta e o asfalto que passou da beira.
 */

const linear = (h: string) => {
  const c = new Color(h);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const METROS = LADRILHOS[CAMADA.concreto]!.toFixed(2);

const COR = /* glsl */ `
vec2 gx = dFdx(vDobra), gy = dFdy(vDobra);
float s = vDobra.x, d = vDobra.y;
float ponto = max(dot(gx, gx), dot(gy, gy));
float passo = sqrt(ponto);
bool perto = ponto < 0.0012 && detalhe > 0.5;
bool meio = ponto < 0.06 && detalhe > 0.5;
bool barranco = d > ${(NA_SAIA * 1.5).toFixed(1)}, saia = d > ${(NA_SAIA * 0.5).toFixed(1)}, sarjeta = d < 0.0;
float larga = texture(manchas, vec2(s * 0.037, 0.21 + vMapa.x * 0.0013)).b;
float media = texture(manchas, vec2(s * 0.29, d * 0.55 + vMapa.y * 0.0017)).b;
vec3 cor = vCor * ${linear('#9a958c')} * (0.80 + 0.36 * larga);
vec3 terra = ${linear(TONS_DO_SOLO.terra)};
// no centro a varredeira passa; no bairro a terra fica
float varrida = smoothstep(1300.0, 500.0, length(vMapa));
if (barranco) cor = mix(terra, ${linear(TONS_DO_SOLO.vico)}, smoothstep(0.30, 0.62, media + 0.12)) * (0.80 + 0.2 * larga);
vec2 relevo = vec2(0.0);
if (meio) {
  // no barranco a foto é a do gramado, para ele não aparecer como uma tira lisa entre um chão e outro
  float metros = barranco ? ${LADRILHOS[CAMADA.grama]!.toFixed(2)} : ${METROS};
  vec3 onde = vec3(vDobra / metros, barranco ? ${CAMADA.grama.toFixed(1)} : ${CAMADA.concreto.toFixed(1)});
  float grao = claro(textureGrad(cores, onde, gx / metros, gy / metros).rgb) / max(0.01, claro(textureLod(cores, onde, 4.0).rgb));
  grao = mix(mix(1.0, clamp(grao, 0.3, 1.9), barranco ? 1.0 : 0.55), 1.0, smoothstep(0.03, 0.15, passo));
  float junta = 0.0, fresta = 0.0;
  if (!saia) {
    // a peça da guia tem um metro; a sarjeta é batida no lugar e racha de três em três
    float cada = sarjeta ? 3.0 : 1.0;
    float x = abs(fract(s / cada + 0.5) - 0.5) * cada + (grao - 1.0) * 0.004;
    fresta = 1.0 - smoothstep(0.0, 0.07, x);
    junta = (1.0 - smoothstep(0.003, 0.010 + passo, x)) * 0.012 / (0.012 + passo * 0.5);
    // cada peça saiu de uma fornada
    cor *= sarjeta ? 1.0 : 0.90 + 0.18 * fract(sin(floor(s + 0.5) * 12.99) * 437.5);
  }
  if (sarjeta) {
    float agua = smoothstep(-0.34, -0.03, d + (media - 0.5) * 0.22);
    cor *= 1.0 - 0.30 * agua;
    // terra e areia encalhadas, em trechos
    float lama = smoothstep(0.50, 0.78, larga * 0.55 + media * 0.45 + agua * 0.10 - varrida * 0.14) * (0.35 + 0.65 * agua);
    cor = mix(cor, mix(terra, cor, 0.35) * (0.8 + 0.4 * grao), lama * (0.60 - 0.25 * varrida));
    vec2 cisco = textureGrad(marcas, vec2(s, d) * 0.55, gx * 0.55, gy * 0.55).bb;
    cor = mix(cor, ${linear('#5d4628')} * grao, smoothstep(0.35, 0.8, cisco.x) * agua * 0.7);
    // o asfalto da rua transborda um pouco por cima do concreto
    float passou = smoothstep(0.02, -0.02, d + ${SARJETA.toFixed(2)} - 0.02 - 0.16 * smoothstep(0.45, 0.8, media) - (grao - 1.0) * 0.02);
    cor = mix(cor, ${linear('#66645f')} * grao, passou);
  } else if (!saia) {
    // respingo de terra no pé, raspão de pneu na face e quina lascada
    cor = mix(cor, mix(terra * 1.1, cor, 0.3), (1.0 - smoothstep(0.0, 0.10, d + (media - 0.5) * 0.08)) * smoothstep(0.30, 0.70, larga) * (0.60 - 0.4 * varrida));
    float face = smoothstep(0.02, 0.05, d) * smoothstep(0.13, 0.10, d);
    cor *= 1.0 - 0.38 * face * smoothstep(0.50, 0.72, media * 0.7 + larga * 0.3);
    cor *= 1.0 - 0.28 * smoothstep(0.018, 0.0, abs(d - 0.125) - 0.012 * (grao - 1.0)) * smoothstep(0.45, 0.6, media);
    cor *= 0.93 + 0.12 * smoothstep(0.12, 0.14, d);
  } else if (!barranco) cor *= 0.75 + 0.2 * media;
  cor *= grao;
  cor *= 1.0 - 0.62 * junta;
  // o mato que nasce na fresta, sempre no pé da guia
  float verde = fresta * smoothstep(0.10, 0.0, abs(d)) * smoothstep(0.52, 0.66, media) * smoothstep(0.7, 1.2, grao + 0.2);
  cor = mix(cor, ${linear('#4a5b32')} * grao, verde * 0.8);
  if (perto) relevo = (textureGrad(relevos, onde, gx / metros, gy / metros).rg * 2.0 - 1.0) * 0.7;
}
diffuseColor.rgb = cor;
`;

export function criarGuia(t: Texturas): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.94, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cores: { value: t.cores }, relevos: { value: t.normais }, manchas: { value: t.manchas }, marcas: { value: t.marcas }, detalhe: olhar.detalhe });
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec3 color;\nvarying vec3 vCor;\nvarying vec2 vDobra;\nvarying vec2 vMapa;',
      // a textura chega em repetições da foto (chao-junto.ts); aqui volta a metros
      '#include <begin_vertex>': `#include <begin_vertex>\nvCor = color;\nvDobra = uv * ${METROS};\nvMapa = (modelMatrix * vec4(position, 1.0)).xz;`,
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': /* glsl */ `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray cores;
uniform sampler2DArray relevos;
uniform sampler2D manchas;
uniform sampler2D marcas;
uniform float detalhe;
varying vec3 vCor;
varying vec2 vDobra;
varying vec2 vMapa;
float claro(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }`,
      '#include <map_fragment>': COR,
      // o barranco é um degrau de grama e terra, não uma parede: pega a mesma luz do chão em volta
      '#include <normal_fragment_maps>': `if (barranco) normal = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);\n${RELEVO_DO_CHAO}`,
    });
  };
  m.customProgramCacheKey = () => 'guia';
  return m;
}
