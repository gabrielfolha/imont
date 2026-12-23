import { Color, MeshStandardMaterial } from 'three';
import { CAMADA, type Camada, LADRILHOS } from '../cenario/camadas';
import { olhar, trocar } from '../cenario/superficie';
import type { Texturas } from '../cenario/texturas';
import { PISOS, type Piso } from './pisos-calcada';

/*
 * O material da calçada: um só para todos os pisos, que vem no vértice (pisos-calcada.ts). Das fotos ele aproveita só
 * o grão, a junta e a rachadura; o tom é do lote. Assim nenhuma mancha da foto se repete pela rua, e o encardido é
 * um desenho à parte, fraco e em pouco mais de um décimo da área.
 */

interface Jeito {
  camada: Camada;
  /** Tons do piso, de que cada lote sorteia um ponto entre dois vizinhos. */
  tons: readonly [string, string, string];
  /** Média da foto (sRGB, 0 a 1), que o tom substitui. No cimento quem manda é a própria foto borrada. */
  media: number;
}
export const JEITOS: Record<Piso, Jeito> = {
  cimento: { camada: 'cimentado', tons: ['#98948b', '#8b8880', '#9b9488'], media: 0 },
  cimentoVelho: { camada: 'cimentadoVelho', tons: ['#827f79', '#8b8780', '#7b766e'], media: 0 },
  ladrilho: { camada: 'ladrilho', tons: ['#96938d', '#94695c', '#a09274'], media: 0.645 },
  lajota: { camada: 'lajota', tons: ['#958f85', '#8c8a85', '#9a9183'], media: 0.53 },
  paver: { camada: 'bloquete', tons: ['#96938c', '#9c958a', '#95786b'], media: 0.48 },
  petitPave: { camada: 'petitPave', tons: ['#7f7e7b', '#86847f', '#7a7873'], media: 0.435 },
};

const VERTICE_PARS = /* glsl */ `
attribute vec3 color;
flat varying vec2 vLote;
varying vec3 vPasso;
`;
const VERTICE = /* glsl */ `
#include <begin_vertex>
vLote = color.xy;
vPasso = vec3(uv, color.z);
`;

const lista = (v: readonly string[]) => v.join(', ');
const linear = (h: string) => {
  const c = new Color(h);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
const FRAGMENTO_PARS = /* glsl */ `
precision highp sampler2DArray;
uniform sampler2DArray cores;
uniform sampler2DArray relevos;
uniform sampler2D manchas;
uniform float detalhe;
flat varying vec2 vLote;
varying vec3 vPasso;
const float FOTO[${PISOS.length}] = float[](${lista(PISOS.map((p) => CAMADA[JEITOS[p].camada].toFixed(1)))});
const float METROS[${PISOS.length}] = float[](${lista(PISOS.map((p) => LADRILHOS[CAMADA[JEITOS[p].camada]]!.toFixed(2)))});
const float MEDIA[${PISOS.length}] = float[](${lista(PISOS.map((p) => (JEITOS[p].media ** 2.2).toFixed(4)))});
const vec3 TONS[${PISOS.length * 3}] = vec3[](${lista(PISOS.flatMap((p) => JEITOS[p].tons.map(linear)))});
float sortear(vec2 p) { p = fract(p * vec2(0.1031, 0.1130)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x); }
float claro(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
`;

const COR = /* glsl */ `
int piso = int(vLote.x + 0.5);
float lote = floor(vLote.y * 4096.0);
vec2 chao = vPasso.xy;
vec2 gx = dFdx(chao), gy = dFdy(chao);
// tamanho de um ponto da tela no chão, em metros ao quadrado
float ponto = max(dot(gx, gx), dot(gy, gy));
bool perto = ponto < 0.0009 && detalhe > 0.5;
bool meio = ponto < 0.02 && detalhe > 0.5;
float metros = METROS[piso];
// cada lote começa a foto num lugar
vec2 pulo = vec2(sortear(vec2(lote, 3.0)), sortear(vec2(lote, 7.0)));
float junta = 0.0;
bool cimento = piso < 2;
if (cimento) {
  // o cimento é batido em panos, com junta entre eles: cada pano pega outro pedaço da foto, e a rachadura nunca se repete
  vec2 pano = vec2(1.3 + 0.9 * pulo.x, 1.25 + 0.5 * pulo.y);
  vec2 qual = floor(chao / pano), ali = (chao / pano - qual) * pano;
  pulo = vec2(sortear(qual + lote), sortear(qual.yx + lote + 17.0));
  vec2 beira = min(ali, pano - ali);
  float grosso = 0.006 + 0.5 * sqrt(ponto);
  junta = (1.0 - smoothstep(grosso * 0.5, grosso * 1.5, min(beira.x, beira.y))) * 0.007 / grosso;
} else if (piso == 5) metros *= 0.8 + 0.5 * pulo.x; // cada calceteiro fez o desenho num tamanho
vec3 onde = vec3(chao / metros + pulo, FOTO[piso]);
vec3 foto = textureGrad(cores, onde, gx / metros, gy / metros).rgb;
// dois tons vizinhos do piso misturados: a calçada de cada um
float tom = fract(vLote.y * 37.0) * 2.0;
int de = piso * 3 + int(tom);
vec3 pintura = mix(TONS[de], TONS[min(de + 1, piso * 3 + 2)], fract(tom)) * (0.90 + 0.20 * fract(vLote.y * 113.0));
vec3 cor;
if (cimento) {
  // só o grão e a rachadura da foto: o que é maior que um palmo é mancha e fica de fora
  float liso = max(0.01, claro(textureLod(cores, onde, 5.6).rgb));
  float grao = clamp(claro(foto) / liso, 0.35, 1.5);
  cor = pintura * mix(1.0, grao, piso == 0 ? 0.55 : 0.85);
} else cor = pintura * foto / MEDIA[piso];
cor *= 1.0 - 0.5 * junta;
float aspereza = 0.94;
vec2 relevo = vec2(0.0);
if (perto) {
  vec3 r = textureGrad(relevos, onde, gx / metros, gy / metros).rgb;
  relevo = (r.rg * 2.0 - 1.0) * 0.8;
  aspereza = 0.35 + 0.65 * r.b;
}
if (meio) {
  float larga = textureGrad(manchas, chao * vec2(0.115, 0.23) + vLote.y * 5.0, gx * 0.2, gy * 0.2).b;
  float fina = textureGrad(manchas, chao.yx * vec2(0.37, 0.71) + vLote.y * 3.0, gx * 0.6, gy * 0.6).b;
  float nuvem = larga * 0.62 + fina * 0.38;
  // claro e escuro bem leve em tudo, e o encardido só no alto da nuvem, no tom do próprio piso
  cor *= 0.95 + 0.10 * larga;
  float encardido = smoothstep(CORTE_A, CORTE_B, nuvem + 0.05 * (1.0 - smoothstep(0.0, 0.45, vPasso.z)) * (0.4 + pulo.y));
  cor *= 1.0 - encardido * vec3(0.17, 0.18, 0.20);
  // pé do muro: um fio de sombra e poeira e, onde o dono não lava, musgo
  float pe = 1.0 - smoothstep(0.0, 0.16, vPasso.z + (fina - 0.5) * 0.12);
  cor *= 1.0 - 0.16 * pe;
  float musgo = step(0.62, fract(vLote.y * 53.0)) * (1.0 - smoothstep(0.02, 0.30, vPasso.z + (larga - 0.42) * 0.55 + (fina - 0.5) * 0.25));
  cor = mix(cor, vec3(0.095, 0.115, 0.045) * (0.6 + claro(foto) * 1.6), musgo * 0.6);
}
diffuseColor.rgb = cor;
`;
/** Relevo sem tangente no vértice: os eixos da foto saem de como o chão corre na tela. */
const NORMAL = /* glsl */ `
if (perto) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec3 a = cross(q1, normal), b = cross(normal, q0);
  vec3 eixoU = a * gx.x + b * gy.x, eixoV = a * gx.y + b * gy.y;
  float maior = max(dot(eixoU, eixoU), dot(eixoV, eixoV));
  if (maior > 0.0) normal = normalize((eixoU * relevo.x + eixoV * relevo.y) * inversesqrt(maior) + normal * sqrt(max(0.05, 1.0 - dot(relevo, relevo))));
}
`;
/** De onde a onde a nuvem vira encardido. Medido na imagem: deixa de 10 a 15% da calçada um tom mais escura. */
export const CORTE: readonly [number, number] = [0.665, 0.785];

export function criarCalcada(t: Texturas): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cores: { value: t.cores }, relevos: { value: t.normais }, manchas: { value: t.manchas }, detalhe: olhar.detalhe });
    s.vertexShader = trocar(s.vertexShader, { '#include <common>': `#include <common>\n${VERTICE_PARS}`, '#include <begin_vertex>': VERTICE });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': `#include <common>\n${FRAGMENTO_PARS}`,
      '#include <map_fragment>': COR.replace('CORTE_A', CORTE[0].toFixed(3)).replace('CORTE_B', CORTE[1].toFixed(3)),
      '#include <roughnessmap_fragment>': 'float roughnessFactor = aspereza;',
      '#include <normal_fragment_maps>': NORMAL,
    });
  };
  m.customProgramCacheKey = () => 'calcada';
  return m;
}
