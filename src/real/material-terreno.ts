import { Color, MeshStandardMaterial } from 'three';
import { CAMADA, LADRILHOS } from '../cenario/camadas';
import { olhar, trocar } from '../cenario/superficie';
import type { Texturas } from '../cenario/texturas';
import { RELEVO_DO_CHAO } from './material-asfalto';

/*
 * O chão sem piso: grama do viço ao seco, terra vermelha e, no centro, o cimento dos pátios. O que é cada ponto vem no
 * vértice (soloDe, em terreno.ts). Das fotos só vem o que é miúdo: folha, torrão e pedrinha. As manchas são do lugar no
 * mapa, em tamanhos que não casam, e a grama não acaba numa linha: vai rareando, fica seca e baixa, e deixa a terra
 * aparecer primeiro nos vãos dela. Por cima vêm as touceiras, mais altas e mais verdes.
 */

const linear = (h: string) => {
  const c = new Color(h);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
/** Tons médios de cada chão; a foto só traz o desenho. O viço e o seco são os do mapa de longe (cobertura.ts), um pouco mais fundos e menos vivos: a luz do jogo acende a cor. A terra é a exceção: o céu põe azul nela, e sem folga no laranja ela vira vinho. */
export const TONS_DO_SOLO = { sombra: '#323b22', vico: '#576437', seco: '#887f60', terra: '#744a34', cimento: '#8b887f' } as const;
/** O que só aparece de perto: touceira, palha e a terra que o sol secou. */
const DE_PERTO = { touceira: '#46552a', palha: '#9c8a62', terraSeca: '#8d6047' } as const;
const camada = (n: 'grama' | 'terra' | 'cimentado') => ({ qual: CAMADA[n].toFixed(1), metros: LADRILHOS[CAMADA[n]]!.toFixed(2) });
/** Média da foto da grama, em luz linear (magick c-grama.webp -colorspace RGB -resize 1x1): dividida por ela, a foto só traz o desenho. */
const MEDIA_DA_GRAMA = 'vec3(0.1917, 0.2130, 0.0650)';
const [GRAMA, TERRA, CIMENTO] = [camada('grama'), camada('terra'), camada('cimentado')];

const COR = /* glsl */ `
vec2 gx = dFdx(vSolo), gy = dFdy(vSolo);
float ponto = max(dot(gx, gx), dot(gy, gy));
float passo = sqrt(ponto);
bool perto = ponto < 0.0012 && detalhe > 0.5;
bool meio = ponto < 0.06 && detalhe > 0.5;
vec3 peso = vPeso;
// cada escala num rumo e sem esticar: mancha comprida, vista rente ao chão, vira listra
float larga = texture(manchas, girado(vSolo) * 0.0147).b;
float media = texture(manchas, girado(vSolo.yx) * 0.103 + 0.3).b;
float fina = 0.5, tufo = 0.0, folha = 1.0;
vec3 fio = vec3(1.0);
if (meio) {
  // a imagem dá a volta em menos de três metros: de onde se veem muitas voltas juntas, ela sai de cena
  fina = mix(textureGrad(manchas, vSolo * 0.37 + 0.7, gx * 0.37, gy * 0.37).b, media, 0.6 * smoothstep(0.0004, 0.0064, min(dot(gx, gx), dot(gy, gy))));
  tufo = textureGrad(marcas, girado(vSolo) * 0.19, girado(gx) * 0.19, girado(gy) * 0.19).b;
  // a folha da foto, verde e palha misturadas; o tom do lugar é daqui
  fio = textureGrad(cores, vec3(vSolo / ${GRAMA.metros}, ${GRAMA.qual}), gx / ${GRAMA.metros}, gy / ${GRAMA.metros}).rgb / ${MEDIA_DA_GRAMA};
  folha = claro(fio) * 1.05;
  float some = smoothstep(0.05, 0.22, passo);
  folha = mix(clamp(folha, 0.2, 2.4), 1.0, some);
  fio = mix(clamp(mix(vec3(folha), fio, 0.6), 0.15, 2.6), vec3(1.0), some);
}
float vico = clamp(peso.x + (larga - 0.5) * 0.45 + (media - 0.5) * 0.55 + (fina - 0.5) * 0.35, -1.0, 1.0);
// quanto a terra ganha da grama: a folha alta segura o lugar dela, e a nuvem fina recorta a beira
float ralo = peso.y > 0.01 ? peso.y * 1.15 + (media - 0.5) * 0.55 + (fina - 0.5) * 0.60 - (folha - 1.0) * 0.26 - tufo * 0.45 : 0.0;
vico = clamp(vico + smoothstep(0.10, 0.55, ralo) * 0.45, -1.0, 1.0);
vec3 mato = vico < 0.0 ? mix(${linear(TONS_DO_SOLO.vico)}, ${linear(TONS_DO_SOLO.sombra)}, -vico) : mix(${linear(TONS_DO_SOLO.vico)}, ${linear(TONS_DO_SOLO.seco)}, vico);
if (meio) {
  float perde = 1.0 - smoothstep(0.06, 0.24, passo);
  // touceira: folha mais larga e escura, com a sombra dela no pé
  float alta = smoothstep(0.25, 0.75, tufo) * smoothstep(0.75, 0.2, vico) * perde;
  mato = mix(mato, ${linear(DE_PERTO.touceira)} * (0.75 + 0.45 * folha), alta * 0.65);
  // palha caída: fio claro por cima do verde, onde a roçada passou
  float palha = smoothstep(0.52, 0.80, fina * 0.6 + media * 0.4) * smoothstep(0.95, 1.45, folha) * perde;
  mato = mix(mato, ${linear(DE_PERTO.palha)}, palha * 0.55 * (1.0 - alta));
}
// a meia distância já não se vê folha, mas o tufo ainda faz claro e escuro
vec3 cor = mato * mix(vec3(1.0), fio, 0.9) * (0.84 + 0.32 * larga) * (0.87 + 0.26 * mix(media, fina, 0.65));
// na beira da falha a grama é rala: entre um pé e outro já é terra
float falha = smoothstep(0.36, 0.86, ralo);
float torrao = 1.0;
if (falha > 0.0) {
  if (meio) {
    vec3 onde = vec3(girado(vSolo) / ${TERRA.metros}, ${TERRA.qual});
    torrao = claro(textureGrad(cores, onde, girado(gx) / ${TERRA.metros}, girado(gy) / ${TERRA.metros}).rgb) / max(0.01, claro(textureLod(cores, onde, 5.0).rgb));
    torrao = mix(clamp(torrao, 0.4, 2.4), 1.0, smoothstep(0.05, 0.22, passo));
  }
  // pisada e úmida é mais escura; seca de sol, clara
  vec3 terra = mix(${linear(TONS_DO_SOLO.terra)}, ${linear(DE_PERTO.terraSeca)}, smoothstep(0.35, 0.75, media * 0.55 + fina * 0.45) * 0.6) * (0.80 + 0.30 * larga) * mix(1.0, torrao, 0.8);
  cor = mix(cor, terra, falha);
}
float patio = smoothstep(0.35, 0.6, peso.z + (media - 0.5) * 0.3);
if (patio > 0.0) {
  float liso = 1.0;
  if (meio) {
    vec3 onde = vec3(vSolo / ${CIMENTO.metros}, ${CIMENTO.qual});
    float grao = claro(textureGrad(cores, onde, gx / ${CIMENTO.metros}, gy / ${CIMENTO.metros}).rgb) / max(0.01, claro(textureLod(cores, onde, 5.0).rgb));
    liso = mix(1.0, clamp(grao, 0.5, 1.5), 0.6 * (1.0 - smoothstep(0.05, 0.22, passo))) * (1.0 - 0.12 * smoothstep(0.45, 0.85, fina * 0.35 + media * 0.65)) * (1.0 - 0.45 * smoothstep(0.6, 0.95, textureGrad(marcas, vSolo / 4.7, gx / 4.7, gy / 4.7).g));
  }
  cor = mix(cor, ${linear(TONS_DO_SOLO.cimento)} * liso * (0.86 + 0.28 * larga), patio);
}
vec2 relevo = vec2(0.0);
if (perto) {
  bool nua = falha > 0.5;
  vec2 q = nua ? girado(vSolo) / ${TERRA.metros} : vSolo / ${GRAMA.metros};
  vec2 a = nua ? girado(gx) / ${TERRA.metros} : gx / ${GRAMA.metros}, b = nua ? girado(gy) / ${TERRA.metros} : gy / ${GRAMA.metros};
  relevo = (textureGrad(relevos, vec3(q, nua ? ${TERRA.qual} : ${GRAMA.qual}), a, b).rg * 2.0 - 1.0) * (1.0 - patio) * (nua ? 0.9 : 1.1) * abs(falha * 2.0 - 1.0);
  if (nua) relevo = vec2(relevo.x * 0.8 - relevo.y * 0.6, relevo.x * 0.6 + relevo.y * 0.8);
}
diffuseColor.rgb = cor;
`;

export function criarTerreno(t: Texturas): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 0.96, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cores: { value: t.cores }, relevos: { value: t.normais }, manchas: { value: t.manchas }, marcas: { value: t.marcas }, detalhe: olhar.detalhe });
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec3 color;\nvarying vec3 vPeso;\nvarying vec2 vSolo;',
      '#include <begin_vertex>': '#include <begin_vertex>\nvPeso = color;\nvSolo = uv;',
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': /* glsl */ `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray cores;
uniform sampler2DArray relevos;
uniform sampler2D manchas;
uniform sampler2D marcas;
uniform float detalhe;
varying vec3 vPeso;
varying vec2 vSolo;
float claro(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
/** Outro rumo no mapa: duas imagens que se repetem em rumos diferentes não se repetem juntas. */
vec2 girado(vec2 p) { return vec2(p.x * 0.8 + p.y * 0.6, p.y * 0.8 - p.x * 0.6); }`,
      '#include <map_fragment>': COR,
      '#include <normal_fragment_maps>': RELEVO_DO_CHAO,
    });
  };
  m.customProgramCacheKey = () => 'terreno';
  return m;
}
