import { DoubleSide, Matrix4, MeshStandardMaterial, ShaderChunk, Vector4 } from 'three';
import { CAMADA } from '../cenario/camadas';
import type { MateriaisMalha } from '../cenario/malha';
import { NORMAL_NO_MAPA, NUVEM, OCLUSAO, trocar } from '../cenario/superficie';
import type { Comodo, Planta } from './formato';
import { MOVEIS } from './moveis';
import { aprontar, dimensoes, numerar } from './obra';

/*
 * A luz de dentro de casa. Na rua, a claridade de cada face vem do céu para o lado de que ela olha; debaixo de teto isso deixa
 * o forro preto e o piso azul. Aqui cada ponto sabe em que cômodo está: recebe o que entra pelas janelas dele, a lâmpada
 * dele se estiver acesa, e o que as paredes claras devolvem. Nada atravessa parede. Tudo nas coordenadas do lote.
 */

/** Do lado em que não há parede, a beirada do cômodo vai para longe: a quina escura é só onde há quina. */
const SEM_FIM = 50;
/** Quanto do lado de um cômodo tem de ter parede para ele ser fechado ali. */
const FECHADO = 0.5;

/** A tabela dos pés dos móveis cresce de tantos em tantos. */
const PES = 40;

export interface Ambientes {
  /** x0, z0, x1 e z1 de cada cômodo, na ordem de `numerar`. O último é a rua. */
  salas: Vector4[];
  /** Piso, forro, o vão de ar de que ele faz parte, e 1 se o sol só entra por janela. */
  alturas: Vector4[];
  /** De duas em duas: o meio e o vão de ar; meia largura, meia altura e para onde ela olha, para dentro. */
  janelas: Vector4[];
  /** O pé dos móveis que encostam no chão: meio e meias medidas. No andar de cima, 100 m adiante em z. */
  pes: Vector4[];
}

/** O que a planta diz sobre a luz de cada cômodo. */
export function ambientar(planta: Planta): Ambientes {
  const numeros = numerar(planta);
  const nomes = new Map<string, number>();
  const ar = (c: Comodo): number => {
    const nome = c.junto ?? `só ${numeros.get(c)}`;
    if (!nomes.has(nome)) nomes.set(nome, nomes.size);
    return nomes.get(nome)!;
  };
  const [salas, alturas, janelas, pes]: Vector4[][] = [[], [], [], []];
  const janela = (x: number, y: number, z: number, l: number, a: number, nx: number, nz: number, c: Comodo) => janelas!.push(new Vector4(x, y, z, ar(c)), new Vector4(l / 2, a / 2, nx, nz));
  for (const [n, andar] of planta.andares.entries()) {
    const prontas = andar.paredes.map((w) => aprontar(w, andar));
    const em = (x: number, z: number) => andar.comodos.find(({ area: [x0, z0, x1, z1] }) => x > x0 && x < x1 && z > z0 && z < z1) ?? null;
    /** Quanto deste lado tem parede de cima a baixo, de 0 a 1. */
    const murado = (emX: boolean, meio: number, a: number, b: number) => prontas
      .filter((p) => p.emX === emX && Math.abs(p.meio - meio) < 0.25)
      .reduce((s, p) => s + p.trechos.reduce((q, t) => (t.y1 - t.y0 > andar.pe * 0.8 ? q + Math.max(0, Math.min(b, t.s1) - Math.max(a, t.s0)) : q), 0), 0) / (b - a);
    for (const c of andar.comodos) {
      const [x0, z0, x1, z1] = c.area;
      const lado = (emX: boolean, meio: number, fora: number, a: number, b: number) => (murado(emX, meio, a, b) >= FECHADO ? meio : meio + fora * SEM_FIM);
      salas!.push(new Vector4(lado(false, x0, -1, z0, z1), lado(true, z0, -1, x0, x1), lado(false, x1, 1, z0, z1), lado(true, z1, 1, x0, x1)));
      alturas!.push(new Vector4(c.piso ? andar.y : andar.y - SEM_FIM, andar.y + andar.pe + (c.forro ? 0 : SEM_FIM), ar(c), c.aberto ? 0 : 1));
      // a boca da garagem e a da sacada são uma janela do tamanho da frente
      if (c.aberto && !andar.comodos.some((o) => o !== c && ar(o) === ar(c) && o.area[1] < z0)) janela((x0 + x1) / 2, andar.y + andar.pe / 2, z0, x1 - x0, andar.pe, 0, 1, c);
    }
    for (const p of prontas) for (const v of p.parede.vaos ?? []) {
      if (v.tipo === 'porta' || v.tipo === 'vazio') continue;
      const s = (v.de + v.ate) / 2;
      const d = p.parede.grossura / 2 + 0.05;
      const lados = ([-1, 1] as const).map((sinal) => ({ sinal, c: p.emX ? em(s, p.meio + sinal * d) : em(p.meio + sinal * d, s) }));
      for (const [i, { sinal, c }] of lados.entries()) {
        const outro = lados[1 - i]!.c;
        if (!c || c.aberto || (outro && !outro.aberto)) continue;
        const y = andar.y + ((v.base ?? 0) + v.topo) / 2;
        janela(p.emX ? s : p.meio, y, p.emX ? p.meio : s, v.ate - v.de, v.topo - (v.base ?? 0), p.emX ? 0 : sinal, p.emX ? sinal : 0, c);
      }
    }
    for (const m of andar.moveis) {
      const { l, f, y } = dimensoes(m);
      if (y > 0.05 || MOVEIS[m.tipo]!.corpo === 'nada' || !em(m.x, m.z)) continue;
      const [hx, hz] = (m.giro ?? 0) % 2 ? [f / 2, l / 2] : [l / 2, f / 2];
      pes!.push(new Vector4(m.x, m.z + n * 100, hx, hz));
    }
  }
  salas!.push(new Vector4(-SEM_FIM, -SEM_FIM, SEM_FIM, SEM_FIM));
  alturas!.push(new Vector4(-SEM_FIM, SEM_FIM, -1, 0));
  // o tamanho das tabelas vai no texto do material: casas da mesma planta, com mais ou menos móveis, usam um só
  while (pes!.length % PES) pes!.push(new Vector4(0, -500, 0, 0));
  return { salas: salas!, alturas: alturas!, janelas: janelas!, pes: pes! };
}

/** Em que cômodo está este ponto do lote, pelo número dele; o último número é a rua. */
export function salaEm(planta: Planta, x: number, y: number, z: number): number {
  let n = 0;
  let achada = -1;
  for (const a of planta.andares) for (const { area: [x0, z0, x1, z1] } of a.comodos) {
    if (achada < 0 && y > a.y - 0.3 && y < a.y + a.pe + 0.1 && x > x0 && x < x1 && z > z0 && z < z1) achada = n;
    n++;
  }
  return achada < 0 ? n : achada;
}

const VERTICE_PARS = /* glsl */ `
uniform mat4 paraLote;
varying vec3 vNoLote;
`;
const VERTICE = /* glsl */ `
vNoLote = (paraLote * modelMatrix * vec4(transformed, 1.0)).xyz;
`;

const parsDe = (salas: number, janelas: number, pes: number): string => /* glsl */ `
uniform mat4 paraLote;
uniform vec4 salas[${salas}];
uniform vec4 alturas[${salas}];
uniform vec4 lampadas[${salas}];
uniform vec4 janelas[${janelas}];
uniform vec4 pes[${pes}];
uniform vec4 carro;
uniform vec4 forca;
uniform float pupila;
varying vec3 vNoLote;
int salaAqui() { return int(vGasto.w + 0.5); }
/** Quanto do que vem desta direção passa por uma janela do mesmo vão de ar. Com mole maior, a beirada dela se desfaz com a distância. */
float peloVao(vec3 p, vec3 dir, float mole, float ar) {
  float s = 0.0;
  for (int i = 0; i < ${janelas / 2}; i++) {
    vec4 a = janelas[2 * i];
    if (abs(a.w - ar) > 0.5) continue;
    vec4 b = janelas[2 * i + 1];
    float anda = dot(dir.xz, b.zw);
    if (anda > -0.001) continue;
    float t = dot(a.xz - p.xz, b.zw) / anda;
    if (t < 0.0) continue;
    vec3 q = p + dir * t - a.xyz;
    float borda = 0.012 + mole * t;
    float deLado = abs(dot(q.xz, vec2(-b.w, b.z)));
    s += (1.0 - smoothstep(-borda, borda, deLado - b.x)) * (1.0 - smoothstep(-borda, borda, abs(q.y) - b.y));
  }
  return min(s, 1.0);
}
/** Debaixo de teto o sol só chega pela janela ou pela boca da garagem: sem isto, uma linha de luz vaza em cada quina. */
float solAqui(vec3 naVista) {
  vec4 al = alturas[salaAqui()];
  if (al.z < -0.5) return 1.0;
  return peloVao(vNoLote, mat3(paraLote) * (vec4(naVista, 0.0) * viewMatrix).xyz, 0.004, al.z);
}
float sombraDoPe(vec2 p, vec4 m, float mole) {
  return exp(-length(max(abs(p - m.xy) - m.zw, 0.0)) * mole);
}
const vec3 AMARELA = vec3(1.0, 0.93, 0.80);
`;

/** Folha de madeira e pintura limpa: as tábuas velhas, a mancha e a poeira da rua ficam na rua. */
const VEIO = /* glsl */ `
if (qualA == ${CAMADA.madeira}) {
  vec2 pv = girada ? vPeca.yx : vPeca;
  vec2 gvx = girada ? gx.yx : gx, gvy = girada ? gy.yx : gy;
  vec2 fino = vec2(2.6, 0.11), grosso = vec2(0.55, 0.05);
  float veio = textureGrad(manchas, pv * fino + vGasto.w * 0.37, gvx * fino, gvy * fino).b * 0.6 + textureGrad(manchas, pv * grosso, gvx * grosso, gvy * grosso).b * 0.4;
  peca = vCor.rgb * (0.70 + 0.50 * veio);
  relevo = vec2(0.0);
  aspereza = 0.8 * float(bits & 63) / 32.0;
} else {
  if (qualA == ${CAMADA.liso}) peca = vCor.rgb * 0.94;
  peca *= 1.0 + (mix(nuvemLonge.b, nuvemPerto.b, 0.6) - 0.48) * (vNormalMapa.y > 0.9 ? 0.16 : 0.03);
}
// daqui em diante a parede parte deste tom: nada da rua escureceu nem clareou
float resta = 1.0;
limpa = peca;
`;

const deLuz = (salas: number, janelas: number, pes: number): string => /* glsl */ `
{
  int sala = salaAqui();
  vec4 cx = salas[sala], al = alturas[sala];
  vec3 p = vNoLote;
  mat3 giro = mat3(paraLote);
  vec3 n = normalize(giro * vNormalMapa);
  // a quina de duas faces recebe menos: a própria face em que o ponto está não conta
  vec3 outras = 1.0 - n * n;
  vec4 d = max(vec4(p.x - cx.x, cx.z - p.x, p.z - cx.y, cx.w - p.z), 0.0);
  vec2 h = max(vec2(p.y - al.x, al.y - p.y), 0.0);
  vec4 q = 1.0 - 0.17 * exp(-d * 5.5) * outras.xxzz;
  float cantos = q.x * q.y * q.z * q.w * (1.0 - 0.22 * exp(-h.x * 6.0) * outras.y) * (1.0 - 0.12 * exp(-h.y * 6.0) * outras.y);
  if (n.y > 0.9 && h.x < 0.04) {
    vec2 c = vec2(p.x, p.z + (al.x > 1.0 ? 100.0 : 0.0));
    float s = 0.0;
    for (int i = 0; i < ${pes}; i++) s = max(s, sombraDoPe(c, pes[i], 7.0));
    cantos *= (1.0 - 0.5 * s) * (1.0 - 0.8 * sombraDoPe(c, carro, 4.5));
  }
  vec3 ceu = ceuDaqui / PI;
  ceu = mix(vec3(dot(ceu, vec3(0.2126, 0.7152, 0.0722))) * vec3(1.03, 1.0, 0.95), ceu, al.w > 0.5 ? 0.12 : 0.3);
  // a vista de quem está dentro se abre para a pouca luz do cômodo fechado; a garagem e a sacada seguem a conta da rua
  vec2 vale = al.z < -0.5 ? vec2(0.66, 0.0) : al.w > 0.5 ? vec2(pupila) : vec2(0.53, 0.3);
  vec3 e = ceu * forca.x * vale.x;
  for (int i = 0; i < ${janelas / 2}; i++) {
    vec4 a = janelas[2 * i];
    if (abs(a.w - al.z) > 0.5) continue;
    vec4 b = janelas[2 * i + 1];
    vec3 w = a.xyz - p;
    float r2 = dot(w, w);
    w *= inversesqrt(max(r2, 0.0001));
    float area = 4.0 * b.x * b.y;
    e += ceu * forca.y * vale.y * area * max(dot(n, w) * 0.8 + 0.2, 0.0) * max(-dot(w.xz, b.zw), 0.0) / (1.2 * r2 + area);
  }
  vec3 v = normalize(p - (paraLote * vec4(cameraPosition, 1.0)).xyz);
  vec3 r = reflect(v, n);
  float rug = roughnessFactor;
  vec3 espelho = vec3(0.0);
  for (int i = 0; i < ${salas}; i++) {
    vec4 l = lampadas[i];
    if (l.w <= 0.001 || abs(alturas[i].z - al.z) > 0.5) continue;
    vec3 w = l.xyz - p;
    float r2 = dot(w, w);
    w *= inversesqrt(max(r2, 0.0001));
    e += AMARELA * l.w * forca.z * (max(dot(n, w), 0.0) * (0.12 + 0.88 * max(w.y, 0.0)) * 2.4 / (r2 + 0.35) + 0.5 * exp(-sqrt(r2) * 0.2));
    if (rug < 0.55 && r.y > 0.01) {
      float t = (l.y - p.y) / r.y;
      vec2 onde = abs(p.xz + r.xz * t - l.xz) - 0.15;
      float borda = 0.01 + rug * 0.4 * t;
      if (t > 0.0) espelho += AMARELA * l.w * 4.0 * (1.0 - smoothstep(-borda, borda, onde.x)) * (1.0 - smoothstep(-borda, borda, onde.y)) * min(1.0, 0.15 / borda);
    }
  }
  if (rug < 0.55) espelho += ceu * forca.w * peloVao(p, r, rug * 0.45, al.z);
  vec3 chapa = reflectedLight.indirectSpecular * 0.35 + diffuseColor.rgb * e * 0.45;
  // o espelho mostra o cômodo vazio: as paredes, o piso, o forro, a janela e a lâmpada
  if (metal > 0.5 && rug < 0.12) {
    vec3 de = vec3(cx.x, al.x, cx.y), ate = vec3(cx.z, al.y, cx.w);
    vec3 falta = (mix(de, ate, step(0.0, r)) - p) / (abs(r) + 1e-5) * sign(r + 1e-6);
    float t = min(falta.x, min(falta.y, falta.z));
    vec3 ali = p + r * t;
    vec3 beira = min(ali - de, ate - ali);
    float quina = beira.x + beira.y + beira.z - max(beira.x, max(beira.y, beira.z)) - min(beira.x, min(beira.y, beira.z));
    float tom = t < falta.y ? 0.8 : r.y > 0.0 ? 0.86 : 0.34;
    chapa = diffuseColor.rgb * (e * tom * (1.0 - 0.28 * exp(-4.0 * max(quina, 0.0))) + espelho);
  }
  float rasante = pow(1.0 - clamp(-dot(v, n), 0.0, 1.0), 5.0);
  espelho = (espelho * (1.0 - rug) + e * 0.55) * (0.045 + 0.955 * rasante * (1.0 - rug) * (1.0 - rug));
  reflectedLight.indirectDiffuse = material.diffuseContribution * e * cantos;
  reflectedLight.indirectSpecular = mix(espelho, chapa, metal) * cantos;
}
`;

const CEU = 'irradiance += getIBLIrradiance( geometryNormal );';
const SOL = 'getDirectionalLightInfo( directionalLight, directLight );';
const FACHO = 'getSpotLightInfo( spotLight, geometryPosition, directLight );';
const PONTOS = '#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )';

/** O texto do material da rua com a luz de dentro de casa no lugar da luz do céu. */
export function porDentro(fragmento: string, a: Ambientes): string {
  return trocar(fragmento, {
    'void main() {': `${parsDe(a.salas.length, a.janelas.length, a.pes.length)}\nvoid main() {`,
    [NUVEM]: VEIO,
    [PONTOS]: '#if 0',
    [SOL]: `${SOL}\ndirectLight.color *= solAqui( directLight.direction );`,
    [FACHO]: `${FACHO}\ndirectLight.color *= 1.0 - alturas[ salaAqui() ].w;`,
    '#include <lights_fragment_maps>': `vec3 ceuDaqui = vec3( 0.0 );\n${trocar(ShaderChunk.lights_fragment_maps, { [CEU]: 'ceuDaqui = getIBLIrradiance( normalize( ( viewMatrix * vec4( 0.0, 1.0, 0.0, 0.0 ) ).xyz ) );\nirradiance += ceuDaqui;' })}${ShaderChunk.lights_pars_begin.includes('ntCeu') ? '\nif ( ntLiga.x > 0.0 ) ceuDaqui *= ntCeu;' : ''}`,
    [OCLUSAO]: deLuz(a.salas.length, a.janelas.length, a.pes.length),
  });
}

/** O quanto vale cada luz: a que está em todo canto, a das janelas, a da lâmpada, e o reflexo da janela no piso. */
const FORCA = [1.6, 7, 0.62, 5.5] as const;
/** Quem está na rua, com a vista feita ao sol, vê o quarto pela janela mais escuro do que ele é: esta parte da luz. */
const DE_FORA = 0.5;

/** Os materiais de debaixo do teto, e o que muda neles enquanto se joga. */
export class Claridade {
  readonly materiais: MateriaisMalha;
  readonly paraLote = { value: new Matrix4() };
  /** x, y, z e o quanto cada uma está acesa, pelo número do cômodo. */
  readonly lampadas: { value: Vector4[] };
  readonly forca = { value: new Vector4(...FORCA) };
  /** Quanto da luz do dia dos cômodos fechados se vê, de `DE_FORA` a 1. */
  readonly pupila = { value: DE_FORA };
  /** O pé do carro guardado: meio e meias medidas. */
  readonly carro = { value: new Vector4(0, -500, 0, 0) };

  private readonly comJanela: readonly boolean[];

  constructor(planta: Planta, unicos: MateriaisMalha) {
    const a = ambientar(planta);
    this.comJanela = a.alturas.map(({ z }) => a.janelas.some((j, i) => i % 2 === 0 && j.w === z));
    this.lampadas = { value: a.salas.map(() => new Vector4(0, 0, 0, 0)) };
    const { paraLote, lampadas, forca, pupila, carro } = this;
    const vestir = (de: MateriaisMalha['grosso']): MeshStandardMaterial => {
      const m = de.clone() as MeshStandardMaterial;
      // quanto da luz dos postes chega aqui: nada entre quatro paredes, um pouco na garagem e na sacada
      m.defines = { ...m.defines, SOB_TETO: '( alturas[ salaAqui() ].z < -0.5 ? 1.0 : 0.3 * ( 1.0 - alturas[ salaAqui() ].w ) )' };
      m.onBeforeCompile = (s, r) => {
        de.onBeforeCompile(s, r);
        Object.assign(s.uniforms, { paraLote, lampadas, forca, pupila, carro, salas: { value: a.salas }, alturas: { value: a.alturas }, janelas: { value: a.janelas }, pes: { value: a.pes } });
        s.vertexShader = trocar(s.vertexShader, { 'void main() {': `${VERTICE_PARS}\nvoid main() {`, [NORMAL_NO_MAPA]: `${NORMAL_NO_MAPA}${VERTICE}` });
        s.fragmentShader = porDentro(s.fragmentShader, a);
      };
      m.customProgramCacheKey = () => `casa ${a.salas.length} ${a.janelas.length} ${a.pes.length}`;
      return m;
    };
    const parede = vestir(unicos.grosso);
    this.materiais = { ...unicos, grosso: parede, miudo: parede, chao: parede, tinta: vestir(unicos.tinta) };
  }

  /** A vista se acostuma em menos de um segundo a quem entra ou sai. */
  acostumar(dentro: boolean, dt: number): void {
    const { pupila } = this;
    pupila.value += ((dentro ? 1 : DE_FORA) - pupila.value) * Math.min(1, dt * 4);
  }

  /** O cômodo, ou o vão de ar de que ele faz parte, recebe luz do dia? */
  temJanela(sala: number): boolean {
    return this.comJanela[sala]!;
  }
}

type Vidraca = { opaco: number; brilho: number };

/** O vidro das janelas para quem está perto. Da rua, de dia, ele devolve o céu e mal se vê o quarto; de noite e de dentro quase não se nota. */
export class Vidro {
  readonly material: MeshStandardMaterial;
  private readonly brilho: { value: number };

  constructor(private readonly deFora: Vidraca, private readonly limpo: Vidraca, cor: string) {
    this.brilho = { value: deFora.brilho };
    this.material = new MeshStandardMaterial({ color: cor, transparent: true, opacity: deFora.opaco, roughness: 0.04, metalness: 0, side: DoubleSide, depthWrite: false });
    this.material.onBeforeCompile = (s) => {
      s.uniforms.brilho = this.brilho;
      s.fragmentShader = trocar(s.fragmentShader, {
        'void main() {': 'uniform float brilho;\nvoid main() {',
        '#include <lights_physical_fragment>': '#include <lights_physical_fragment>\nmaterial.specularColor = vec3( brilho ); material.specularColorBlended = vec3( brilho ); material.specularF90 = 1.0;',
        // o que ele reflete tapa o que está atrás, na mesma medida
        '#include <opaque_fragment>': 'float tapa = mix( diffuseColor.a, 1.0, brilho + ( 1.0 - brilho ) * pow( 1.0 - saturate( dot( normal, geometryViewDir ) ), 5.0 ) );\ngl_FragColor = vec4( outgoingLight / tapa, tapa );',
      });
    };
    this.material.customProgramCacheKey = () => 'vidro-da-casa';
  }

  olhar(limpo: boolean): void {
    const v = limpo ? this.limpo : this.deFora;
    this.material.opacity = v.opaco;
    this.brilho.value = v.brilho;
  }
}
