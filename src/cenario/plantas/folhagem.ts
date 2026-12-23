import { DoubleSide, MeshLambertMaterial, ShaderChunk, type Texture } from 'three';
import { type Acabamento, type Cor, acabamento } from '../camadas';
import { DIRECAO_SOL } from '../ceu';
import type { Malha, P3 } from '../malha';
import { olhar, trocar } from '../superficie';

/** As células de folhas.webp, na ordem em que ferramentas/assar-folhas.mjs as pinta: quatro por linha, de cima para baixo. */
const CELULAS = ['larga', 'miuda', 'araucaria', 'jeriva', 'ipe', 'primavera', 'capim', 'trepadeira', 'caidas', 'bananeira', 'canteiro', 'samambaia'] as const;
export type Folha = (typeof CELULAS)[number];
const [COLUNAS, LINHAS] = [4, 3];

/** Uma folhagem pintada: a cor multiplica a da imagem. A luz vai na cor de cada carta. */
const verniz = (tom: Cor, luz: number): Acabamento => ({ ...acabamento('liso', tom), luz });

export interface Carta {
  /** Meio do pé da carta: é ali que o ramo prende. */
  pe: P3;
  /** Do pé até a ponta. */
  eixo: P3;
  /** Metade da largura, atravessada no eixo. */
  lado: P3;
  /** Para onde a folhagem olha, para a luz: a copa inteira se comporta como um volume. */
  normal: P3;
  /** Outra normal na ponta, quando a carta vai do miolo para fora. */
  normalPonta?: P3;
  tom?: Cor;
  /** Quanto da luz do céu chega ali: 1 na casca da copa, menos no miolo. */
  luz?: number;
  /** Quanto o vento leva a ponta, em metros. */
  vento?: number;
  /** Quanto a folha secou, de 0 a 1: vai do verde da imagem à palha. */
  seca?: number;
  /** Parte da célula, de baixo para cima, para folha comprida feita em pedaços. */
  trecho?: readonly [number, number];
}

const BRANCO: Cor = [1, 1, 1];

/** Põe uma carta de folhas na malha, na base em uso. Sem outra classe de folhagem pedida, vai com as copas. */
export function carta(m: Malha, folha: Folha, c: Carta): void {
  const n = CELULAS.indexOf(folha);
  const [u0, v1] = [(n % COLUNAS) / COLUNAS, 1 - Math.floor(n / COLUNAS) / LINHAS];
  const [a, b] = c.trecho ?? [0, 1];
  const [va, vb] = [v1 - (1 - a) / LINHAS, v1 - (1 - b) / LINHAS];
  const { pe, eixo, lado, normal, normalPonta = normal, vento = 0.05, seca = 0 } = c;
  const em = (l: number, t: number): P3 => [pe[0] + lado[0] * l + eixo[0] * t, pe[1] + lado[1] * l + eixo[1] * t, pe[2] + lado[2] * l + eixo[2] * t];
  const fase = (pe[0] * 1.7 + pe[2] * 2.3 + pe[1]) % 6.283;
  m.calado(() => m.face([em(-1, 0), em(1, 0), em(1, 1), em(-1, 1)], { ...verniz(c.tom ?? BRANCO, c.luz ?? 1), classe: /folha|mato|caidas/.test(m.classe) ? m.classe : m.simples ? 'folhaLonge' : 'folha' }, {
    normais: [normal, normal, normalPonta, normalPonta],
    uvs: [[u0, va], [u0 + 1 / COLUNAS, va], [u0 + 1 / COLUNAS, vb], [u0, vb]],
    dados: [[vento * a, fase, seca, 0], [vento * a, fase, seca, 0], [vento * b, fase, seca, 0], [vento * b, fase, seca, 0]],
  }));
}

const f3 = (v: readonly number[]) => v.map((x) => x.toFixed(4)).join(', ');

/**
 * Folha é fina: além da luz de frente, deixa passar a de trás, mais amarela. A copa inteira usa normais de volume e a
 * sombra é lida um pouco à frente, na direção do sol, para a árvore não se apagar com a sombra dela mesma.
 */
export function criarFolhagem(folhas: Texture): MeshLambertMaterial {
  const m = new MeshLambertMaterial({ map: folhas, side: DoubleSide, alphaTest: 0.42, alphaToCoverage: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.tempo = olhar.tempo;
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec4 cor;\nattribute vec4 gasto;\nuniform float tempo;\nvarying vec4 vCor;\nvarying float vSeca;',
      '#include <begin_vertex>': /* glsl */ `#include <begin_vertex>
        vCor = vec4(pow(cor.rgb, vec3(2.2)), cor.a);
        vSeca = gasto.z;
        // rajada lenta que corre pela rua, e o tremor de cada ramo por cima
        float rajada = 0.55 + 0.45 * sin(tempo * 0.43 + transformed.x * 0.09 + transformed.z * 0.06);
        float balanco = sin(tempo * 1.5 + gasto.y + transformed.z * 0.25) + 0.45 * sin(tempo * 3.7 + gasto.y * 2.7);
        transformed += vec3(0.8, -0.22, 0.45) * gasto.x * rajada * balanco;`,
      '#include <worldpos_vertex>': `#include <worldpos_vertex>\nworldPosition.xyz += vec3(${f3(DIRECAO_SOL.toArray().map((v) => v * 0.8))});`,
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': '#include <common>\nvarying vec4 vCor;\nvarying float vSeca;',
      '#include <map_fragment>': /* glsl */ `
        vec4 lida = texture2D(map, vMapUv);
        // nas versões reduzidas o recorte fica ralo e a árvore some ao longe: devolve a área perdida
        vec2 passo = max(abs(dFdx(vMapUv)), abs(dFdy(vMapUv))) * vec2(2048.0, 1536.0);
        lida.a *= 1.0 + 0.3 * max(0.0, log2(max(passo.x, passo.y)));
        // carta vista de perfil é um risco esticado, e não folha: some antes disso. A deitada no chão (folha caída) fica
        vec3 daCarta = normalize(cross(dFdx(vViewPosition), dFdy(vViewPosition)));
        if (abs(dot(daCarta, viewMatrix[1].xyz)) < 0.96) lida.a *= smoothstep(0.12, 0.42, abs(dot(daCarta, normalize(vViewPosition))));
        lida.rgb = mix(lida.rgb, dot(lida.rgb, vec3(0.3, 0.59, 0.11)) * vec3(2.12, 1.90, 0.80), vSeca);
        diffuseColor.rgb = lida.rgb * vCor.rgb;
        diffuseColor.a = lida.a;`,
      '#include <normal_fragment_begin>': 'float faceDirection = 1.0;\nvec3 normal = normalize(vNormal);\nvec3 nonPerturbedNormal = normal;',
      '#include <lights_fragment_begin>': `${ShaderChunk.lights_fragment_begin}
        float contra = clamp(0.35 - 0.75 * dot(geometryNormal, directLight.direction), 0.0, 1.0);
        reflectedLight.directDiffuse *= mix(0.55, 1.0, vCor.a);
        reflectedLight.directDiffuse += directLight.color * contra * vCor.a * RECIPROCAL_PI * diffuseColor.rgb * vec3(0.95, 1.0, 0.35);
        // este material só recebe a luz do céu, não a do que está em volta: na sombra de um prédio a copa ficava preta de dia
        float claridade = directionalLights[0].color.g;
        float naSombra = (1.0 - directLight.color.g / max(claridade, 0.001)) * smoothstep(0.4, 1.8, claridade);`,
      '#include <aomap_fragment>': 'reflectedLight.indirectDiffuse *= vCor.a * (1.0 + 1.9 * naSombra);',
    });
  };
  m.customProgramCacheKey = () => 'folhagem';
  return m;
}
