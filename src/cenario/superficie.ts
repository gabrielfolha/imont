import { MeshStandardMaterial } from 'three';
import { LADRILHOS } from './camadas';
import type { Texturas } from './texturas';

/** Troca trechos do shader padrão; falha alto se a versão do Three mudar o nome de algum. */
export function trocar(fonte: string, trocas: Record<string, string>): string {
  let s = fonte;
  for (const [de, para] of Object.entries(trocas)) {
    if (!s.includes(de)) throw new Error(`shader sem ${de}`);
    s = s.replace(de, para);
  }
  return s;
}

const VERTICE_PARS = /* glsl */ `
attribute vec4 camada;
attribute vec4 cor;
attribute vec4 gasto;
flat varying vec4 vCamada;
varying vec4 vCor;
varying vec4 vGasto;
varying vec2 vPeca;
varying vec3 vNormalMapa;
`;
const VERTICE = /* glsl */ `
#include <begin_vertex>
vCamada = camada;
vCor = vec4(pow(cor.rgb, vec3(2.2)), cor.a);
vGasto = gasto;
vPeca = uv;
vNormalMapa = mat3(modelMatrix) * normal;
`;
const FRAGMENTO_PARS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray cores;
uniform sampler2DArray relevos;
uniform sampler2D manchas;
flat varying vec4 vCamada;
varying vec4 vCor;
varying vec4 vGasto;
varying vec2 vPeca;
varying vec3 vNormalMapa;
const float LADRILHO[${LADRILHOS.length}] = float[](${LADRILHOS.map((l) => l.toFixed(2)).join(', ')});
`;

/** Cor, aspereza e relevo saem juntos daqui, com a chuva e o tempo por cima. */
const COR = /* glsl */ `
int qualA = int(vCamada.x + 0.5);
int bits = int(vCamada.w + 0.5);
bool girada = (bits & 64) != 0;
float metal = (bits & 128) != 0 ? 1.0 : 0.0;
float ladrilhoA = LADRILHO[qualA];
vec3 pa = vec3(vPeca / ladrilhoA, vCamada.x);
vec2 gx = dFdx(vPeca), gy = dFdy(vPeca);
// de longe o relevo é menor que um ponto da tela: não vale a leitura
float ponto = max(dot(gx, gx), dot(gy, gy));
bool perto = ponto < 0.0016;
vec4 nuvemPerto = texture(manchas, vPeca * vec2(0.13, 0.26) + vGasto.w);
vec4 nuvemLonge = texture(manchas, vPeca.yx * vec2(0.031, 0.047) + vGasto.w * 3.1);
vec3 peca = texture(cores, pa).rgb * vCor.rgb;
vec3 nr = vec3(0.5, 0.5, 0.85);
if (perto) nr = textureGrad(relevos, pa, gx / ladrilhoA, gy / ladrilhoA).rgb;
float aspereza = nr.b * float(bits & 63) / 32.0;
vec2 relevo = nr.rg * 2.0 - 1.0;
float falha = vCamada.z / 255.0;
if (falha > 0.0) {
  // onde a tinta caiu ou o piso cedeu aparece a camada de baixo, com um degrau na beira
  int qualB = int(vCamada.y + 0.5);
  float l = LADRILHO[qualB];
  vec3 pb = vec3(vPeca / l, vCamada.y);
  float ruido = nuvemPerto.b * 0.62 + nuvemLonge.b * 0.38 + (nr.b - 0.5) * 0.1;
  // mofo e líquen vão entrando aos poucos; tinta solta e piso quebrado têm beira
  bool mofo = qualB == 2;
  bool mato = qualB == 19 || qualB == 20;
  if (mato) ruido += (textureGrad(manchas, vPeca * vec2(1.1, 2.2), gx, gy).b - 0.5) * 0.16 + (peca.g - 0.12) * 0.5;
  float t = smoothstep(0.80 - falha * 0.62, (mofo ? 1.02 : mato ? 0.93 : 0.845) - falha * 0.62, ruido) * (mofo ? 0.6 : 1.0);
  if (t > 0.0) {
    vec3 nb = vec3(0.5, 0.5, 0.9);
    if (perto) nb = textureGrad(relevos, pb, gx / l, gy / l).rgb;
    peca = mix(peca, textureGrad(cores, pb, gx / l, gy / l).rgb, t);
    relevo = mix(relevo, nb.rg * 2.0 - 1.0, t);
    aspereza = mix(aspereza, nb.b, t);
    if (!mofo && !mato) peca *= 1.0 - 1.2 * t * (1.0 - t);
  }
}
// placas grandes de claro e escuro: nenhum pedaço de rua repete o outro
peca *= 0.80 + 0.40 * mix(nuvemLonge.b, nuvemPerto.b, 0.45);
float suja = vGasto.z;
if (suja > 0.0) {
  float desce = 0.0, sobe = 0.0;
  if (vGasto.y < 2.0) desce = textureGrad(manchas, vec2(vPeca.x * 0.31 + vGasto.w, 1.0 - max(vGasto.y, 0.0) * 0.5), gx * 0.4, gy * 0.4).r * smoothstep(2.0, 0.5, vGasto.y);
  if (vGasto.x < 1.1) sobe = textureGrad(manchas, vec2(vPeca.x * 0.27 + vGasto.w, max(vGasto.x, 0.0) * 0.9), gx * 0.4, gy * 0.4).g * smoothstep(1.1, 0.3, vGasto.x);
  peca *= 1.0 - suja * (0.5 * desce + 0.42 * sobe);
  // respingo da terra vermelha no pé da parede
  float barro = smoothstep(0.5, 0.0, vGasto.x + (nuvemPerto.b - 0.5) * 0.45) * suja;
  peca = mix(peca, vec3(0.165, 0.068, 0.036) * (0.7 + peca.g), 0.62 * barro);
  aspereza = mix(aspereza, 0.95, 0.6 * suja * max(desce, max(sobe, barro)));
}
diffuseColor.rgb = peca;
// quinas de baixo: perto do chão e debaixo do beiral chega menos céu
float oclusao = vCor.a * (0.62 + 0.38 * smoothstep(-0.05, 0.75, vGasto.x)) * (0.72 + 0.28 * smoothstep(0.0, 0.7, vGasto.y));
`;
const NORMAL = /* glsl */ `
{
  vec3 n = normalize(vNormalMapa);
  float plano = length(n.xz);
  vec3 tan = plano < 0.24 ? normalize(vec3(1.0, 0.0, 0.0) - n * n.x) : vec3(n.z, 0.0, -n.x) / plano;
  vec3 bin = cross(n, tan);
  vec2 r = girada ? vec2(-relevo.y, relevo.x) : relevo;
  float z = sqrt(max(0.05, 1.0 - dot(r, r)));
  normal = normalize((viewMatrix * vec4(tan * r.x + bin * r.y + n * z, 0.0)).xyz);
}
`;
const OCLUSAO = /* glsl */ `
reflectedLight.indirectDiffuse *= oclusao;
reflectedLight.indirectSpecular *= oclusao * oclusao;
`;


/** O material da rua inteira: paredes, telhados, muros e chão. O que muda de uma face para outra vem nos vértices. */
export function criarMestre(t: Texturas): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cores: { value: t.cores }, relevos: { value: t.normais }, manchas: { value: t.manchas } });
    s.vertexShader = trocar(s.vertexShader, { '#include <common>': `#include <common>\n${VERTICE_PARS}`, '#include <begin_vertex>': VERTICE });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': `#include <common>\n${FRAGMENTO_PARS}`,
      '#include <map_fragment>': COR,
      '#include <roughnessmap_fragment>': 'float roughnessFactor = clamp(aspereza, 0.06, 1.0);',
      '#include <metalnessmap_fragment>': 'float metalnessFactor = metal;',
      '#include <normal_fragment_maps>': NORMAL,
      '#include <aomap_fragment>': OCLUSAO,
    });
  };
  m.customProgramCacheKey = () => 'mestre';
  return m;
}

/** Vidro com um cômodo atrás: cortina, parede do fundo e penumbra andam com o olhar, sem geometria nenhuma. */
export function criarVidro(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.06, metalness: 0, envMapIntensity: 1.25 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': `#include <common>\n${VERTICE_PARS}\nvarying vec3 vOlhar;`,
      '#include <begin_vertex>': `${VERTICE}
      vec3 tanM = normalize(vec3(normal.z, 0.0, -normal.x) + vec3(1e-5, 0.0, 0.0));
      vec3 olharM = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;
      vOlhar = vec3(dot(olharM, tanM), olharM.y, -dot(olharM, normal));`,
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': /* glsl */ `#include <common>
      flat varying vec4 vCamada; varying vec4 vCor; varying vec4 vGasto; varying vec2 vPeca; varying vec3 vNormalMapa; varying vec3 vOlhar;
      float sorte(float n) { return fract(sin(n * 91.345) * 47453.5453); }`,
      // vGasto: largura, altura, semente da janela, quanto a cortina fecha
      '#include <map_fragment>': /* glsl */ `
      vec2 vao = vGasto.xy;
      float sem = floor(vGasto.z * 997.0);
      vec3 dir = vOlhar / max(vOlhar.z, 0.08);
      vec2 cort = vPeca * vao + dir.xy * 0.14;
      float meia = vao.x * 0.5;
      float fecha = vGasto.w;
      float dobra = 0.5 + 0.5 * sin(cort.x * 34.0 + sorte(sem) * 9.0 + 0.8 * sin(cort.x * 11.0));
      float noLado = step(abs(cort.x - meia), meia) * step(meia * (1.0 - fecha), abs(cort.x - meia) + 0.02 * dobra) * step(0.001, fecha);
      vec3 tecido = mix(vec3(0.50, 0.47, 0.41), mix(vec3(0.42, 0.30, 0.22), vec3(0.32, 0.38, 0.40), sorte(sem + 2.0)), step(0.6, sorte(sem + 1.0)));
      tecido *= 0.34 + 0.30 * dobra;
      // caixa do cômodo: 2,8 m de fundo, teto um palmo acima da janela
      vec3 sala = vec3(vao.x + 1.6, 0.0, 2.8);
      vec2 p0 = vPeca * vao + vec2(0.8, 1.0);
      vec3 inv = 1.0 / vec3(abs(dir.x) < 1e-3 ? 1e-3 : dir.x, abs(dir.y) < 1e-3 ? 1e-3 : dir.y, 1.0);
      float tx = ((dir.x > 0.0 ? sala.x : 0.0) - p0.x) * inv.x;
      float ty = ((dir.y > 0.0 ? 2.7 : 0.0) - p0.y) * inv.y;
      float t = min(min(tx, ty), sala.z);
      vec3 parede = t == sala.z ? vec3(0.20, 0.17, 0.13) : (t == tx ? vec3(0.17, 0.145, 0.11) : (dir.y > 0.0 ? vec3(0.22, 0.20, 0.17) : vec3(0.085, 0.06, 0.042)));
      float fundo = exp(-t * 0.95) * 0.55 + 0.05;
      vec3 quarto = parede * fundo * vCor.rgb;
      diffuseColor.rgb = mix(quarto, tecido * vCor.rgb, noLado);`,
      '#include <lights_physical_fragment>': `#include <lights_physical_fragment>
      material.specularColor = vec3(0.085); material.specularColorBlended = vec3(0.085); material.specularF90 = 1.0;`,
      '#include <aomap_fragment>': 'reflectedLight.indirectSpecular *= mix(0.25, 1.0, vCor.a);',
    });
  };
  m.customProgramCacheKey = () => 'vidro';
  return m;
}

