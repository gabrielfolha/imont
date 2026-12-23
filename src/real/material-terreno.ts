import { Color, MeshStandardMaterial } from 'three';
import { CAMADA, LADRILHOS } from '../cenario/camadas';
import { trocar } from '../cenario/superficie';
import type { Texturas } from '../cenario/texturas';

/*
 * O chão sem piso: grama do viço ao seco, terra vermelha e, no centro, o cimento dos pátios. O que é cada ponto vem no
 * vértice (soloDe, em terreno.ts); aqui as três fotos se misturam, com a terra entrando pelo ralo da grama.
 */

const linear = (h: string) => {
  const c = new Color(h);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
/** Tons médios de cada chão; a foto só traz o desenho. O viço e o seco são os do mapa de longe (cobertura.ts), um pouco mais fundos e menos vivos: a luz do jogo acende a cor. A terra é a exceção: o céu põe azul nela, e sem folga no laranja ela vira vinho. */
export const TONS_DO_SOLO = { sombra: '#2d3826', vico: '#50613f', seco: '#887f60', terra: '#764831', cimento: '#8b887f' } as const;
const camada = (n: 'grama' | 'terra' | 'cimentado') => `${CAMADA[n].toFixed(1)}), ${LADRILHOS[CAMADA[n]]!.toFixed(2)}`;

const COR = /* glsl */ `
vec2 gx = dFdx(vSolo.xy), gy = dFdy(vSolo.xy);
float ponto = max(dot(gx, gx), dot(gy, gy));
vec3 peso = vPeso;
// três tamanhos de mancha: nenhum pedaço de morro repete o outro
float larga = texture(manchas, vSolo.xy * vec2(0.011, 0.019)).b;
float media = textureGrad(manchas, vSolo.yx * vec2(0.083, 0.13) + 0.3, gx * 0.12, gy * 0.12).b;
float vico = clamp(peso.x + (larga - 0.5) * 0.35 + (media - 0.5) * 0.2, -1.0, 1.0);
vec3 mato = (vico < 0.0 ? mix(${linear(TONS_DO_SOLO.vico)}, ${linear(TONS_DO_SOLO.sombra)}, -vico) : mix(${linear(TONS_DO_SOLO.vico)}, ${linear(TONS_DO_SOLO.seco)}, vico));
vec3 cor = mato * foto(vec3(0.0, 0.0, ${camada('grama')}, gx, gy);
float falha = smoothstep(0.35, 0.65, peso.y + (media - 0.5) * 0.5 + (claro(cor) / max(claro(mato), 0.01) - 1.0) * -0.25) * step(0.02, peso.y);
if (falha > 0.0) cor = mix(cor, ${linear(TONS_DO_SOLO.terra)} * foto(vec3(0.0, 0.0, ${camada('terra')}, gx, gy), falha);
float patio = smoothstep(0.35, 0.6, peso.z + (media - 0.5) * 0.3);
if (patio > 0.0) cor = mix(cor, ${linear(TONS_DO_SOLO.cimento)} * mix(1.0, claro(foto(vec3(0.0, 0.0, ${camada('cimentado')}, gx, gy)), 0.5), patio);
diffuseColor.rgb = cor * (0.88 + 0.24 * larga);
`;

export function criarTerreno(t: Texturas): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cores: { value: t.cores }, manchas: { value: t.manchas } });
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec3 color;\nvarying vec3 vPeso;\nvarying vec2 vSolo;',
      '#include <begin_vertex>': '#include <begin_vertex>\nvPeso = color;\nvSolo = uv;',
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': /* glsl */ `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray cores;
uniform sampler2D manchas;
varying vec3 vPeso;
varying vec2 vSolo;
float claro(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
/** O desenho da foto em volta de 1, sem o tom médio dela. */
vec3 foto(vec3 q, float metros, vec2 gx, vec2 gy) {
  vec3 onde = vec3(vSolo / metros, q.z);
  return textureGrad(cores, onde, gx / metros, gy / metros).rgb / max(textureLod(cores, onde, 9.0).rgb, vec3(0.004));
}`,
      '#include <map_fragment>': COR,
    });
  };
  m.customProgramCacheKey = () => 'terreno';
  return m;
}
