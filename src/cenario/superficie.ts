import { MeshStandardMaterial, type Scene, ShaderChunk, type WebGLRenderer } from 'three';
import { JANELAS, JANELA_ACESA } from '../noite/janelas';
import { relogio } from '../noite/relogio';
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
uniform float detalhe;
flat varying vec4 vCamada;
varying vec4 vCor;
varying vec4 vGasto;
varying vec2 vPeca;
varying vec3 vNormalMapa;
const float LADRILHO[${LADRILHOS.length}] = float[](${LADRILHOS.map((l) => l.toFixed(2)).join(', ')});
`;

/**
 * Cor, aspereza e relevo saem juntos daqui, com a chuva e o tempo por cima. O que custa mais só roda onde aparece:
 * relevo e desgaste de perto, escorrido a meia distância, e nos espelhos só a cor.
 */
const COR = /* glsl */ `
int qualA = int(vCamada.x + 0.5);
int bits = int(vCamada.w + 0.5);
bool girada = (bits & 64) != 0;
float metal = (bits & 128) != 0 ? 1.0 : 0.0;
float ladrilhoA = LADRILHO[qualA];
vec3 pa = vec3(vPeca / ladrilhoA, vCamada.x);
vec2 gx = dFdx(vPeca), gy = dFdy(vPeca);
// tamanho de um ponto da tela na face, em metros ao quadrado
float ponto = max(dot(gx, gx), dot(gy, gy));
bool perto = ponto < 0.0012 && detalhe > 0.5;
bool meio = ponto < 0.03 && detalhe > 0.5;
vec3 peca = texture(cores, pa).rgb * vCor.rgb;
vec4 nuvemLonge = texture(manchas, vPeca.yx * vec2(0.031, 0.047) + vGasto.w * 3.1);
vec4 nuvemPerto = nuvemLonge;
vec3 nr = vec3(0.5, 0.5, 0.85);
if (meio) nuvemPerto = textureGrad(manchas, vPeca * vec2(0.13, 0.26) + vGasto.w, gx * 0.2, gy * 0.2);
if (perto) nr = textureGrad(relevos, pa, gx / ladrilhoA, gy / ladrilhoA).rgb;
float aspereza = nr.b * float(bits & 63) / 32.0;
vec2 relevo = nr.rg * 2.0 - 1.0;
float falha = vCamada.z / 255.0;
if (falha > 0.0 && detalhe > 0.5) {
  // no chão, um trecho está bom e o seguinte está ruim
  if (vGasto.x > 50.0) falha *= smoothstep(0.40, 0.66, textureLod(manchas, vPeca * vec2(0.011, 0.017) + vGasto.w + 0.37, 0.0).b);
  // onde a tinta caiu ou o piso cedeu aparece a camada de baixo, com um degrau na beira
  int qualB = int(vCamada.y + 0.5);
  float l = LADRILHO[qualB];
  float ruido = nuvemPerto.b * 0.62 + nuvemLonge.b * 0.38 + (nr.b - 0.5) * 0.1;
  // mofo e líquen vão entrando aos poucos; tinta solta e piso quebrado têm beira
  bool mofo = qualB == 2;
  bool mato = qualB == 19 || qualB == 20;
  if (mato && meio) ruido += (textureGrad(manchas, vPeca * vec2(1.1, 2.2), gx, gy).b - 0.5) * 0.16 + (peca.g - 0.12) * 0.5;
  float t = smoothstep(0.80 - falha * 0.62, (mofo ? 1.02 : mato ? 0.93 : 0.845) - falha * 0.62, ruido) * (mofo ? 0.6 : 1.0);
  if (t > 0.0) {
    vec3 pb = vec3(vPeca / l, vCamada.y);
    peca = mix(peca, textureGrad(cores, pb, gx / l, gy / l).rgb, t);
    if (perto) {
      vec3 nb = textureGrad(relevos, pb, gx / l, gy / l).rgb;
      relevo = mix(relevo, nb.rg * 2.0 - 1.0, t);
      aspereza = mix(aspereza, nb.b, t);
    }
    if (!mofo && !mato) peca *= 1.0 - 1.2 * t * (1.0 - t);
  }
}
// placas grandes de claro e escuro: nenhum pedaço de rua repete o outro
peca *= 0.80 + 0.40 * mix(nuvemLonge.b, nuvemPerto.b, 0.45);
float suja = vGasto.z;
if (suja > 0.0 && meio) {
  float desce = 0.0, sobe = 0.0;
  if (vGasto.y < 2.0) desce = textureGrad(manchas, vec2(vPeca.x * 0.31 + vGasto.w, 1.0 - max(vGasto.y, 0.0) * 0.5), gx * 0.4, gy * 0.4).r * smoothstep(2.0, 0.5, vGasto.y);
  if (vGasto.x < 1.1) sobe = textureGrad(manchas, vec2(vPeca.x * 0.27 + vGasto.w, max(vGasto.x, 0.0) * 0.9), gx * 0.4, gy * 0.4).g * smoothstep(1.1, 0.3, vGasto.x);
  peca *= 1.0 - suja * (0.5 * desce + 0.42 * sobe);
  // respingo da terra vermelha no pé da parede
  float barro = smoothstep(0.5, 0.0, vGasto.x + (nuvemPerto.b - 0.5) * 0.45) * suja;
  peca = mix(peca, vec3(0.135, 0.066, 0.04) * (0.7 + peca.g), 0.62 * barro);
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
/** Quem está de costas para o sol nem consulta a sombra. */
const luzDoSol = (): string => trocar(ShaderChunk.lights_fragment_begin, {
  'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow(': 'directLight.color *= ( receiveShadow && dot( geometryNormal, directLight.direction ) > 0.0 ) ? getShadow(',
});
const OCLUSAO = /* glsl */ `
reflectedLight.indirectDiffuse *= oclusao;
reflectedLight.indirectSpecular *= oclusao * oclusao;
`;

/** O que muda de uma passada para outra. `detalhe` é 0 nos espelhos, que são pequenos e não pedem relevo nem mancha; `tempo`, em segundos, move o vento. */
export const olhar = { detalhe: { value: 1 }, tempo: { value: 0 } };

/** Põe `olhar` em dia a cada desenho da cena. Os espelhos desenham num quadro à parte: é assim que se sabe que é um deles. */
export function acompanhar(cena: Scene): void {
  cena.onBeforeRender = (quem) => {
    olhar.detalhe.value = (quem as WebGLRenderer).getRenderTarget() ? 0 : 1;
    olhar.tempo.value = (performance.now() / 1000) % 3600;
  };
}

/** O material da rua inteira: paredes, telhados, muros e chão. O que muda de uma face para outra vem nos vértices. */
export function criarMestre(t: Texturas): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cores: { value: t.cores }, relevos: { value: t.normais }, manchas: { value: t.manchas }, detalhe: olhar.detalhe });
    s.vertexShader = trocar(s.vertexShader, { '#include <common>': `#include <common>\n${VERTICE_PARS}`, '#include <begin_vertex>': VERTICE });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': `#include <common>\n${FRAGMENTO_PARS}`,
      '#include <map_fragment>': COR,
      '#include <roughnessmap_fragment>': 'float roughnessFactor = clamp(aspereza, 0.06, 1.0);',
      '#include <metalnessmap_fragment>': 'float metalnessFactor = metal;',
      '#include <normal_fragment_maps>': NORMAL,
      '#include <lights_fragment_begin>': luzDoSol(),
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
    Object.assign(s.uniforms, { minuto: relogio.minuto, noite: relogio.noite });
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
      uniform float minuto, noite;
      ${JANELA_ACESA}
      float sorte(float n) { return fract(sin(n * 91.345) * 47453.5453); }`,
      // vGasto: largura, altura, número da janela inteira e semente da folha, quanto a cortina fecha
      '#include <map_fragment>': /* glsl */ `
      vec2 vao = vGasto.xy;
      float sem = floor(fract(vGasto.z) * 997.0);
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
      diffuseColor.rgb = mix(quarto, tecido * vCor.rgb, noLado);
      float numero = floor(vGasto.z) / ${JANELAS.toFixed(1)};
      float acesa = noite > 0.0 && numero > 0.0 ? noite * janelaAcesa(numero, minuto) : 0.0;`,
      // a lâmpada fica no teto, no meio do cômodo: clareia o alto das paredes, e a cortina fechada brilha por igual
      '#include <emissivemap_fragment>': /* glsl */ `if (acesa > 0.0) {
        vec3 onde = p0.xyx * vec3(1.0, 1.0, 0.0) + dir * t;
        vec3 ate = vec3(sala.x * 0.5, 2.5, 1.5) - onde;
        vec3 comodo = parede * (1.1 + 5.5 / (1.0 + dot(ate, ate) * 1.3));
        vec3 pano = tecido * (1.5 + 0.9 * smoothstep(0.0, 1.0, vPeca.y));
        totalEmissiveRadiance += acesa * corDaLampada(numero) * mix(comodo, pano, noLado) * vCor.a;
      }`,
      '#include <lights_physical_fragment>': `#include <lights_physical_fragment>
      material.specularColor = vec3(0.085); material.specularColorBlended = vec3(0.085); material.specularF90 = 1.0;`,
      '#include <aomap_fragment>': 'reflectedLight.indirectSpecular *= mix(0.25, 1.0, vCor.a);',
    });
  };
  m.customProgramCacheKey = () => 'vidro';
  return m;
}

