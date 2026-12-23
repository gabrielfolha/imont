import { Color, MeshStandardMaterial } from 'three';
import { CAMADA, type Camada, LADRILHOS } from '../cenario/camadas';
import { olhar, trocar } from '../cenario/superficie';
import type { Texturas } from '../cenario/texturas';
import { PISOS, type Piso } from './pisos-calcada';

/*
 * O material da calçada: um só para todos os pisos, que vem no vértice (pisos-calcada.ts). Das fotos ele aproveita só
 * o grão, a junta e a rachadura; o tom é do lote. Assim nenhuma mancha da foto se repete pela rua, e o encardido é
 * um desenho à parte, fraco e em pouco mais de um décimo da área.
 * Trinca, mato na fresta e pingo escuro saem de marcas.webp, cada pano com os seus.
 * Por cima vem o que é de cada dono: o desenho do petit-pavé e do ladrilho, a faixa tátil e a vala que alguém abriu e
 * fechou com cimento.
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
uniform sampler2D marcas;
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
int marca = int(vLote.x + 0.5);
int piso = marca & 7, tatil = (marca >> 3) & 3;
float grama = float(marca >> 5) * 0.05;
float lote = floor(vLote.y * 4096.0);
vec2 chao = vPasso.xy;
vec2 gx = dFdx(chao), gy = dFdy(chao);
// tamanho de um ponto da tela no chão, em metros ao quadrado
float ponto = max(dot(gx, gx), dot(gy, gy));
bool perto = ponto < 0.0009 && detalhe > 0.5;
bool meio = ponto < 0.02 && detalhe > 0.5;
float passo = sqrt(ponto);
// a vala da água ou do esgoto, da guia ao muro ou só um quadrado dela, fechada com cimento por cima de qualquer piso
float emenda = -1.0;
float corre = chao.x / 3.7 + sortear(vec2(lote, 41.0));
vec2 vala = vec2(floor(corre), lote);
// na esquina o passo para o lado conta do meio do cruzamento, e pode ser negativo: ali só o muro serve de régua
float guia = chao.y < 0.0 ? 9.0 : chao.y;
if (passo < 0.4) {
  if (sortear(vala + 5.0) < (piso == 5 ? 0.24 : 0.15)) {
    float largura = 0.35 + 0.65 * sortear(vala + 9.0);
    float x = (fract(corre) - 0.5) * 3.7 + (sortear(vala + 13.0) - 0.5) * 1.6;
    float curta = sortear(vala + 21.0);
    emenda = largura * 0.5 - abs(x);
    if (curta < 0.45) emenda = min(emenda, min(guia - 0.12, 0.65 + curta * 1.6 - guia));
  }
}
bool remendo = emenda > 0.0;
if (remendo) { piso = sortear(vala + 27.0) < 0.5 ? 0 : 1; tatil = 0; }
float metros = METROS[piso];
// cada lote começa a foto num lugar
vec2 pulo = vec2(sortear(vec2(lote, 3.0)), sortear(vec2(lote, 7.0)));
float junta = 0.0;
bool cimento = piso < 2;
if (remendo) junta = 1.0 - smoothstep(0.004, 0.016 + 0.5 * passo, emenda);
else if (cimento) {
  // o cimento é batido em panos, com junta entre eles: cada pano pega outro pedaço da foto, e a rachadura nunca se repete
  vec2 pano = vec2(1.3 + 0.9 * pulo.x, 1.25 + 0.5 * pulo.y);
  vec2 qual = floor(chao / pano), ali = (chao / pano - qual) * pano;
  pulo = vec2(sortear(qual + lote), sortear(qual.yx + lote + 17.0));
  vec2 beira = min(ali, pano - ali);
  float grosso = 0.006 + 0.5 * sqrt(ponto);
  junta = (1.0 - smoothstep(grosso * 0.5, grosso * 1.5, min(beira.x, beira.y))) * 0.007 / grosso;
}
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
  cor = pintura * mix(1.0, grao, piso == 0 ? 0.42 : 0.48) * (remendo ? 0.86 + 0.30 * pulo.y : 1.0);
} else if (piso == 5) {
  // da foto fica só a pedra e a junta dela; o preto e branco é o desenho que o calceteiro deste lote sabia fazer
  // a foto tem um desenho dela, que apareceria por baixo deste: a pedra vem da aspereza, que só separa pedra de junta
  float grao = mix(mix(1.10, 0.50, smoothstep(0.74, 0.92, textureGrad(relevos, onde, gx / metros, gy / metros).b)), 1.0, smoothstep(0.02, 0.06, passo));
  // de perto a beira do desenho anda de pedra em pedra
  vec2 q = passo < 0.012 ? (floor(chao * 21.0) + 0.5) / 21.0 : chao;
  float m = 0.40 + 0.20 * fract(vLote.y * 29.0);
  float qual = fract(vLote.y * 61.0);
  float d, area;
  if (qual < 0.30) { vec2 c = abs(fract(q / m) - 0.5); d = (0.5 - c.x - c.y) * m * 0.7; area = 0.5; }
  else if (qual < 0.52) { vec2 g = vec2(m * 1.7, m * 1.1); vec2 c = abs(fract(q / g + vec2(0.5 * mod(floor(q.y / g.y), 2.0), 0.0)) - 0.5) * g; d = (m * 0.36 - c.x - c.y) * 0.7; area = 0.14; }
  else if (qual < 0.72) { float o = q.y + 0.09 * sin(q.x * 6.2832 / (m * 3.2)); d = m * 0.24 - abs(fract(o / m) - 0.5) * m; area = 0.48; }
  else if (qual < 0.84) { vec2 c = fract(q / (m * 2.0)) - 0.5; d = (c.x * c.y > 0.0 ? 1.0 : -1.0) * min(min(abs(c.x), 0.5 - abs(c.x)), min(abs(c.y), 0.5 - abs(c.y))) * m * 2.0; area = 0.5; }
  else { d = -1.0; area = 0.0; }
  float preto = mix(smoothstep(-0.7, 0.7, d / (passo + 0.004)), area, smoothstep(0.07, 0.22, passo));
  // faixa lisa nas duas beiras, com um fio preto que separa
  float beirada = min(guia, vPasso.z);
  preto = beirada < 0.32 ? (beirada > 0.20 ? 1.0 : 0.0) : preto;
  cor = pintura * grao * mix(1.55, 0.27, preto);
} else {
  if (piso == 2 && passo < 0.2) {
    // ladrilho hidráulico de duas cores: dama, listra ou barra
    vec2 peca = floor(onde.xy * 8.0);
    float qual = fract(vLote.y * 61.0);
    bool outra = qual < 0.22 ? mod(peca.x + peca.y, 2.0) > 0.5 : qual < 0.36 ? mod(peca.y, 3.0) < 0.5 : qual < 0.52 && (guia < 0.2 || vPasso.z < 0.22);
    vec3 segunda = fract(vLote.y * 71.0) < 0.5 ? pintura * 0.55 : TONS[6 + (int(tom) + 2) % 3];
    if (outra) pintura = mix(segunda, pintura, smoothstep(0.06, 0.2, passo) * 0.6);
  } else if (piso == 4 && fract(vLote.y * 61.0) < 0.45 && (guia < 0.3 || vPasso.z < 0.3)) pintura = TONS[14] * 0.9;
  cor = pintura * foto / MEDIA[piso];
}
float friso = 0.0;
if (tatil > 0 && vPasso.z > 0.5 && vPasso.z < 0.75) {
  // faixa tátil de placas de 25 cm, com frisos ao longo do caminho
  cor = (tatil == 1 ? TATIL_A : TATIL_B) * (0.86 + 0.2 * sortear(vec2(floor(chao.x * 4.0), lote))) * (0.75 + 0.25 * min(1.3, claro(foto) / 0.2));
  if (perto) {
    float onda = fract((vPasso.z - 0.5) * 16.0) - 0.5;
    friso = abs(onda) > 0.2 && abs(onda) < 0.38 ? sign(onda) * 0.4 : 0.0;
    cor *= abs(onda) > 0.3 ? 0.84 : 1.0;
    junta = max(junta, 1.0 - smoothstep(0.003, 0.007, min(abs(fract(chao.x * 4.0 + 0.5) - 0.5) * 0.25, min(vPasso.z - 0.5, 0.75 - vPasso.z))));
  }
}
cor *= 1.0 - 0.5 * junta;
if (meio) {
  // cada pano rachou por conta própria, e o fino acaba na junta; no piso de pedra a imagem só dá os pingos
  float pinga = 1.0 - smoothstep(0.02, 0.10, passo);
  vec3 gasto = textureGrad(marcas, chao / 2.9 + pulo * 3.0, gx / 2.9, gy / 2.9).rgb;
  if (cimento) {
    float racha = smoothstep(0.55, 0.95, gasto.g) * step(sortear(vec2(pulo.x * 91.0, lote)), piso == 0 ? 0.30 : 0.70);
    float farelo = gasto.r * (piso == 1 ? smoothstep(0.80, 0.90, sortear(vec2(pulo.y * 77.0, lote + 3.0))) : 0.0);
    cor *= 1.0 - (0.55 * racha + 0.35 * farelo) * pinga;
  }
  cor *= 1.0 - 0.26 * smoothstep(0.3, 0.7, gasto.b) * pinga * (0.35 + 0.65 * fract(vLote.y * 83.0));
}
float aspereza = 0.94;
vec2 relevo = vec2(0.0);
if (perto) {
  vec3 r = textureGrad(relevos, onde, gx / metros, gy / metros).rgb;
  relevo = (r.rg * 2.0 - 1.0) * 0.8;
  if (friso != 0.0) relevo = vec2(relevo.x * 0.4, friso);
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
  // mato que nasce na junta e na beira da guia, onde ninguém varre
  float fresta = max(junta, 1.0 - smoothstep(0.0, 0.05, abs(guia - 0.16)));
  cor = mix(cor, vec3(0.060, 0.085, 0.028) * (0.6 + fina), 0.75 * fresta * smoothstep(0.56, 0.70, fina * 0.6 + larga * 0.4 + 0.08 * fract(vLote.y * 43.0)) * (1.0 - smoothstep(0.02, 0.08, passo)));
  if (grama > 0.0) {
    // a grama da faixa avança por cima da beira do piso, mais onde ninguém apara
    float entra = 0.015 + 0.09 * smoothstep(0.35, 0.75, fina) * (0.4 + 1.2 * fract(vLote.y * 47.0));
    vec3 fio = vec3(chao / GRAMA_M, GRAMA_C);
    vec3 folha = passo < 0.1 ? textureGrad(cores, fio, gx / GRAMA_M, gy / GRAMA_M).rgb : vec3(0.19, 0.21, 0.05);
    float cobre = 1.0 - smoothstep(-0.012, 0.012 + passo, chao.y - grama - entra + (0.20 - folha.g) * 0.12);
    cor = mix(cor * (1.0 - 0.3 * smoothstep(0.05, 0.0, chao.y - grama - entra)), folha * vec3(0.50, 0.62, 0.62), cobre);
  }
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
    Object.assign(s.uniforms, { cores: { value: t.cores }, relevos: { value: t.normais }, manchas: { value: t.manchas }, marcas: { value: t.marcas }, detalhe: olhar.detalhe });
    s.vertexShader = trocar(s.vertexShader, { '#include <common>': `#include <common>\n${VERTICE_PARS}`, '#include <begin_vertex>': VERTICE });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': `#include <common>\n${FRAGMENTO_PARS}`,
      '#include <map_fragment>': COR.replace('CORTE_A', CORTE[0].toFixed(3)).replace('CORTE_B', CORTE[1].toFixed(3)).replaceAll('GRAMA_M', LADRILHOS[CAMADA.grama]!.toFixed(2)).replace('GRAMA_C', CAMADA.grama.toFixed(1)).replace('TATIL_A', linear('#a98c3f')).replace('TATIL_B', linear('#8d5346')),
      '#include <roughnessmap_fragment>': 'float roughnessFactor = aspereza;',
      '#include <normal_fragment_maps>': NORMAL,
    });
  };
  m.customProgramCacheKey = () => 'calcada';
  return m;
}
