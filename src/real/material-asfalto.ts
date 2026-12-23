import { Color, MeshStandardMaterial } from 'three';
import { CAMADA, LADRILHOS } from '../cenario/camadas';
import { olhar, trocar } from '../cenario/superficie';
import type { Texturas } from '../cenario/texturas';
import type { Idade } from './marca-asfalto';
import { SARJETA } from './perfil';

/*
 * O asfalto da cidade. Da foto só vem o grão da brita: o tom é da idade de cada quarteirão e as manchas são do lugar no
 * mapa, em tamanhos que não casam entre si, para nenhum trecho repetir o outro. Por cima vem o que o uso deixa: o trilho
 * claro dos pneus, o pingo de óleo entre eles e nas vagas, a trinca em malha, a trinca comprida com ou sem piche, a vala
 * que alguém abriu e fechou, e a terra que a chuva junta na beira.
 * Cada vértice traz a marca do quarteirão (marca-asfalto.ts), a distância até o eixo e o metro da rua.
 */

const linear = (h: string) => {
  const c = new Color(h);
  return `vec3(${c.r.toFixed(4)}, ${c.g.toFixed(4)}, ${c.b.toFixed(4)})`;
};
/** O recapeado ainda preto, o comum e o velho, lavado de sol. */
export const TONS_DO_ASFALTO: Record<Idade, string> = { nova: '#58585b', comum: '#6d6b69', velha: '#7b7872' };
const METROS = LADRILHOS[CAMADA.asfalto]!.toFixed(1);

const COR = /* glsl */ `
int marca = int(vMarca);
int idade = marca & 3;
float g = float((marca >> 2) & 255) * 0.1;
float faixas = float((marca >> 10) & 7);
float semente = float((marca >> 15) & 255) / 255.0;
vec2 chao = vChao, gx = dFdx(chao), gy = dFdy(chao);
float ponto = max(dot(gx, gx), dot(gy, gy));
float passo = sqrt(ponto);
bool perto = ponto < 0.0012 && detalhe > 0.5;
bool meio = ponto < 0.09 && detalhe > 0.5;
float larga = texture(manchas, chao * vec2(0.0171, 0.0263) + semente).b;
float media = texture(manchas, chao.yx * vec2(0.071, 0.113) + semente * 3.0).b;
vec3 cor = idade == 0 ? ${linear(TONS_DO_ASFALTO.nova)} : idade == 1 ? ${linear(TONS_DO_ASFALTO.comum)} : ${linear(TONS_DO_ASFALTO.velha)};
cor *= (0.93 + 0.14 * fract(semente * 7.0)) * (1.0 + (larga - 0.5) * (idade == 0 ? 0.16 : 0.34) + (media - 0.5) * (idade == 0 ? 0.10 : 0.22));
float aspereza = 0.93;
float grao = 1.0;
vec2 relevo = vec2(0.0);
float brita = 1.0;
bool temRua = g > 0.5;
float u = vRua.x, s = vRua.y;
float beira = temRua ? g - ${SARJETA.toFixed(1)} - abs(u) : 9.0;
if (meio) {
  float velhice = float(idade) * 0.5;
  // por onde o pneu passa: a brita fica polida e clara, e entre os dois trilhos pinga óleo
  float trilho = 0.0, entre = 0.0, parado = 0.0;
  if (temRua) {
    vec2 vaga = vec2((marca & 16384) != 0 ? 2.1 : 0.0, (marca & 8192) != 0 ? 2.1 : 0.0);
    float livre = 2.0 * g - vaga.x - vaga.y;
    float largura = livre / max(faixas, 1.0);
    float x = u + g - vaga.x;
    if (x > 0.0 && x < livre) {
      float d = abs((fract(x / largura) - 0.5) * largura) + (media - 0.5) * 0.25;
      trilho = exp(-pow((d - 0.74) / 0.30, 2.0));
      entre = exp(-pow(d / 0.34, 2.0));
    } else parado = 1.0;
  }
  cor *= 1.0 + trilho * (idade == 0 ? 0.05 : 0.13) - entre * 0.07;
  // a foto corre num rumo de cada quarteirão
  float ang = semente * 6.2832;
  vec2 q = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * chao;
  vec2 qx = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * gx, qy = mat2(cos(ang), -sin(ang), sin(ang), cos(ang)) * gy;
  vec3 onde = vec3(q / ${METROS}, ${CAMADA.asfalto.toFixed(1)});
  float foto = claro(textureGrad(cores, onde, qx / ${METROS}, qy / ${METROS}).rgb);
  grao = clamp(foto / max(0.01, claro(textureLod(cores, onde, 4.6).rgb)), 0.45, 1.9);
  brita = idade == 0 ? 0.75 : idade == 1 ? 1.0 : 1.35;
  // a vala fechada e o remendo em faixa, de través ou ao longo da rua, com a beira selada de piche
  float corte = -1.0, tomDoCorte = 1.0;
  if (temRua) {
    float cada = 13.0, onde1 = s / cada + semente * 5.0;
    vec2 qual = vec2(floor(onde1), floor(semente * 255.0));
    float sorteio = sortear(qual);
    float ha = idade == 0 ? 0.05 : idade == 1 ? 0.34 : 0.55;
    if (sorteio < ha) {
      float meia = sorteio < ha * 0.55 ? 0.28 + 0.25 * sortear(qual + 3.0) : 0.7 + 2.2 * sortear(qual + 3.0);
      float ds = meia - abs((fract(onde1) - 0.5) * cada + (sortear(qual + 5.0) - 0.5) * 5.0);
      float lado = sortear(qual + 7.0);
      // a vala atravessa a pista ou para no meio; o remendo é de uma faixa só
      float du = sorteio < ha * 0.55 ? (lado < 0.4 ? 9.0 : (lado < 0.7 ? u : -u) + 0.3) : 1.0 + 0.6 * sortear(qual + 9.0) - abs(u - (lado - 0.5) * (2.0 * g - 3.0));
      corte = min(ds, du) + (media - 0.5) * 0.10;
      tomDoCorte = 0.72 + 0.42 * sortear(qual + 11.0);
    }
    // a rede de água, que corre a rua inteira
    float rede = fract(semente * 17.0);
    if (idade > 0 && rede < 0.34) {
      float d = 0.27 - abs(u - (rede < 0.17 ? 1.0 : -1.0) * (g - 1.7 - 5.0 * rede)) + (media - 0.5) * 0.12;
      if (d > corte) { corte = d; tomDoCorte = 0.80 + 0.3 * fract(semente * 29.0); }
    }
  }
  float dentro = smoothstep(-0.01 - passo * 0.5, 0.01 + passo * 0.5, corte);
  float piche = corte > -0.5 ? 1.0 - smoothstep(0.018, 0.045 + passo, abs(corte)) : 0.0;
  cor *= mix(1.0, tomDoCorte, dentro);
  brita = mix(brita, 0.8, dentro);
  // trincas e óleo: uma imagem só, no rumo da rua onde há rua
  vec2 onde2 = temRua ? vec2(u, s) / 5.2 + semente * 7.0 : q / 5.2;
  vec2 mx = temRua ? dFdx(vRua) / 5.2 : qx / 5.2, my = temRua ? dFdy(vRua) / 5.2 : qy / 5.2;
  vec3 marcas3 = textureGrad(marcas, onde2, mx, my).rgb;
  // a malha abre onde o chão cedeu: em ilhas, mais no trilho e na beira
  float cedeu = media * 0.6 + larga * 0.4 + trilho * 0.07 + 0.06 * smoothstep(1.2, 0.2, beira) + (marcas3.b - 0.2) * 0.02;
  float malha = idade == 0 ? 0.0 : smoothstep(idade == 1 ? 0.70 : 0.60, idade == 1 ? 0.76 : 0.68, cedeu) * (1.0 - dentro);
  float comprida = idade == 0 ? 0.0 : smoothstep(idade == 1 ? 0.52 : 0.40, idade == 1 ? 0.60 : 0.50, larga * 0.7 + fract(semente * 11.0) * 0.3) * (1.0 - dentro);
  bool selada = fract(semente * 23.0) < 0.35;
  float fio = selada ? smoothstep(0.40, 0.55, marcas3.g) : smoothstep(0.62, 0.95, marcas3.g);
  piche = max(piche, selada ? fio * comprida : 0.0);
  float racha = max(marcas3.r * malha, selada ? 0.0 : fio * comprida * 0.8);
  // dentro da malha o fino já foi embora: chão mais claro e áspero, com a terra na fresta
  cor *= 1.0 + malha * 0.10;
  brita += malha * 0.35;
  cor = mix(cor, vec3(0.030, 0.026, 0.022), racha * 0.72);
  cor = mix(cor, vec3(0.022, 0.022, 0.024), piche * 0.78);
  aspereza = mix(aspereza, 0.62, piche);
  // óleo: poça nas vagas, pingo no meio da faixa
  float oleo = marcas3.b * (parado * 0.55 + entre * 0.38 + 0.08) * (0.35 + 0.65 * smoothstep(0.35, 0.65, media));
  cor *= 1.0 - 0.62 * oleo;
  aspereza -= 0.30 * oleo;
  // a chuva junta areia e terra na beira da pista
  if (temRua) {
    float areia = smoothstep(0.85, 0.0, beira + (media - 0.5) * 1.1 + (grao - 1.0) * 0.22) * (0.35 + 0.65 * larga);
    cor = mix(cor, ${linear('#7a6b5c')} * (0.7 + 0.3 * grao), areia * 0.58);
    if ((marca & 8388608) != 0) {
      // sem guia o asfalto esfarela na beira, e a terra do acostamento entra nas falhas
      float resta = g - abs(u) - 0.34 * smoothstep(0.36, 0.72, media) - 0.06 * larga + (grao - 1.0) * 0.05;
      float quebrou = 1.0 - smoothstep(0.0, 0.05 + passo, resta);
      cor = mix(cor * (1.0 - 0.25 * smoothstep(0.14, 0.02, resta)), ${linear('#744a34')} * (0.6 + 0.4 * grao), quebrou);
    }
  }
  float some = smoothstep(0.03, 0.12, passo);
  cor *= mix(1.0 + (grao - 1.0) * brita, 1.0, some);
  if (perto) {
    vec3 r = textureGrad(relevos, onde, qx / ${METROS}, qy / ${METROS}).rgb;
    relevo = (mat2(cos(ang), sin(ang), -sin(ang), cos(ang)) * (r.rg * 2.0 - 1.0)) * 0.9 * (1.0 - 0.6 * piche);
  }
}
diffuseColor.rgb = cor;
`;
/** Relevo sem tangente no vértice: os eixos do mapa saem de como o chão corre na tela. */
export const RELEVO_DO_CHAO = /* glsl */ `
if (perto) {
  vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
  vec3 a = cross(q1, normal), b = cross(normal, q0);
  vec3 eixoU = a * gx.x + b * gy.x, eixoV = a * gx.y + b * gy.y;
  float maior = max(dot(eixoU, eixoU), dot(eixoV, eixoV));
  if (maior > 0.0) normal = normalize((eixoU * relevo.x + eixoV * relevo.y) * inversesqrt(maior) + normal * sqrt(max(0.05, 1.0 - dot(relevo, relevo))));
}
`;

export function criarAsfalto(t: Texturas): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: 1, metalness: 0 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { cores: { value: t.cores }, relevos: { value: t.normais }, manchas: { value: t.manchas }, marcas: { value: t.marcas }, detalhe: olhar.detalhe });
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec3 color;\nflat varying float vMarca;\nvarying vec2 vRua;\nvarying vec2 vChao;',
      '#include <begin_vertex>': '#include <begin_vertex>\nvMarca = color.x;\nvRua = color.yz;\nvChao = uv;',
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': /* glsl */ `#include <common>
precision highp sampler2DArray;
uniform sampler2DArray cores;
uniform sampler2DArray relevos;
uniform sampler2D manchas;
uniform sampler2D marcas;
uniform float detalhe;
flat varying float vMarca;
varying vec2 vRua;
varying vec2 vChao;
float claro(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
float sortear(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }`,
      '#include <map_fragment>': COR,
      '#include <roughnessmap_fragment>': 'float roughnessFactor = aspereza;',
      '#include <normal_fragment_maps>': RELEVO_DO_CHAO,
    });
  };
  m.customProgramCacheKey = () => 'asfalto';
  return m;
}
