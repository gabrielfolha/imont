import { Color, DoubleSide, MeshStandardMaterial } from 'three';
import { trocar } from '../cenario/superficie';
import type { MateriaisColados } from './colados';
import { COLUNAS, LINHAS, pintarInteriores } from './interiores';
import { pintarLetras } from './letras';
import { pintarPlantas } from './plantas';

export interface MateriaisMarcos extends MateriaisColados {
  /** De 0 (dia claro) a 1 (noite): quanto letreiro e loja acendem. */
  anoitecer(t: number): void;
}

/** Letreiros: a folha dá o recorte, o vértice dá a cor e quanto acende. */
function criarLetras(noite: { value: number }): MeshStandardMaterial {
  const folha = pintarLetras();
  const m = new MeshStandardMaterial({ alphaMap: folha, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    s.uniforms.noite = noite;
    s.vertexShader = trocar(s.vertexShader, { '#include <common>': '#include <common>\nattribute vec4 dados;\nvarying float vBrilho;', '#include <begin_vertex>': '#include <begin_vertex>\nvBrilho = dados.x;' });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': '#include <common>\nvarying float vBrilho;\nuniform float noite;',
      // a cor do vértice vem em sRGB; de perto a beira da letra fica reta em vez de borrada
      '#include <color_fragment>': 'diffuseColor.rgb = pow(vColor.rgb, vec3(2.2));',
      '#include <alphamap_fragment>': /* glsl */ `
      float a = texture2D(alphaMap, vAlphaMapUv).r;
      float px = length(vec2(dFdx(vAlphaMapUv.x), dFdy(vAlphaMapUv.x)) * ${folha.image.width.toFixed(1)});
      if (px < 1.0) a = smoothstep(0.5 - 0.5 * px, 0.5 + 0.5 * px, a);
      diffuseColor.a *= a;`,
      '#include <emissivemap_fragment>': 'totalEmissiveRadiance += diffuseColor.rgb * vBrilho * (0.35 + 2.2 * noite);',
    });
  };
  return m;
}

/** Vidro com a loja inteira atrás: exposição na frente, chão, teto com lâmpada e parede do fundo, tudo sem geometria. */
function criarVitrine(noite: { value: number }): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(0.012, 0.013, 0.014), roughness: 0.05, metalness: 0, envMapIntensity: 1.1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { noite, interiores: { value: pintarInteriores() } });
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec4 dados;\nattribute vec3 color;\nflat varying vec4 vDados;\nvarying vec2 vPos;\nvarying vec3 vOlhar;\nvarying float vLuz;\nvarying float vVidro;',
      '#include <begin_vertex>': /* glsl */ `#include <begin_vertex>
      vDados = dados;
      vPos = uv;
      vLuz = color.r;
      vVidro = color.g;
      vec3 tanM = normalize(vec3(normal.z, 0.0, -normal.x));
      vec3 olharM = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;
      vOlhar = vec3(dot(olharM, tanM), olharM.y, -dot(olharM, normal));`,
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': /* glsl */ `#include <common>
      uniform sampler2D interiores;
      uniform float noite;
      flat varying vec4 vDados; varying vec2 vPos; varying vec3 vOlhar; varying float vLuz; varying float vVidro;
      const vec2 CELULA = vec2(${(1 / COLUNAS).toFixed(6)}, ${(1 / LINHAS).toFixed(6)});
      // x em metros, repetindo a cada 6 m; y de 0 a 3 m. As derivadas vêm de fora, contínuas
      vec4 celula(float qual, vec2 p, vec2 gx, vec2 gy) {
        vec2 q = vec2(fract((p.x + vDados.w) / 6.0), clamp(p.y / 3.0, 0.0, 1.0));
        q = mix(vec2(0.006, 0.012), vec2(0.994, 0.988), q);
        vec2 onde = (vec2(mod(qual, ${COLUNAS.toFixed(1)}), ${(LINHAS - 1).toFixed(1)} - floor(qual / ${COLUNAS.toFixed(1)})) + q) * CELULA;
        vec2 k = CELULA / vec2(6.0, 3.0);
        float maior = max(length(gx * k), length(gy * k)) * 2048.0;
        float corte = min(1.0, 7.0 / max(maior, 1e-5));
        return textureGrad(interiores, onde, gx * k * corte, gy * k * corte);
      }`,
      '#include <roughnessmap_fragment>': '#include <roughnessmap_fragment>\nroughnessFactor = mix(1.0, roughnessFactor, vVidro);',
      '#include <emissivemap_fragment>': /* glsl */ `{
        vec3 dir = vec3(vOlhar.xy / max(vOlhar.z, 0.06), 1.0);
        dir.xy = clamp(dir.xy, -14.0, 14.0);
        const float FUNDO = 4.0;
        const float FRENTE = 0.7;
        const float TETO = 3.0;
        float qual = vDados.x * 2.0;
        vec2 p = vPos;
        vec2 gx = dFdx(p) * 1.6, gy = dFdy(p) * 1.6;
        float ty = abs(dir.y) < 1e-3 ? 99.0 : (dir.y > 0.0 ? TETO - p.y : -p.y) / dir.y;
        float tx = abs(dir.x) < 1e-3 ? 99.0 : (dir.x > 0.0 ? vDados.z - p.x : vDados.y - p.x) / dir.x;
        ty = max(ty, 0.0); tx = max(tx, 0.0);
        float t = min(FUNDO, min(tx, ty));
        vec2 q = p + dir.xy * t;
        vec3 c;
        if (t == FUNDO) c = celula(qual, q, gx, gy).rgb;
        else if (t == ty && dir.y < 0.0) {
          // piso polido: ladrilho claro com o fundo da loja refletido
          vec2 l = abs(fract(vec2(q.x, t) / 0.6) - 0.5);
          c = vec3(0.50, 0.47, 0.42) * (0.88 + 0.12 * step(max(l.x, l.y), 0.485));
          c = mix(c, celula(qual, vec2(q.x, (FUNDO - t) * 0.7), gx, gy).rgb, 0.28) * (0.55 + 0.45 * smoothstep(0.0, 1.6, t));
        } else if (t == ty) {
          // teto com fileiras de lâmpada
          vec2 l = abs(vec2(fract(q.x / 2.4) - 0.5, fract(t / 1.6) - 0.5));
          c = vec3(0.62, 0.62, 0.59) + 1.5 * step(l.x, 0.22) * step(l.y, 0.07);
        } else c = celula(qual, vec2(t * 1.1 + vDados.z, q.y), gx, gy).rgb * 0.72;
        c = pow(c, vec3(2.2)) * (1.0 - 0.10 * t);
        vec2 f = p + dir.xy * FRENTE;
        if (f.x > vDados.y && f.x < vDados.z && f.y > 0.0 && f.y < TETO) {
          vec4 d = celula(qual + 1.0, f, gx * 0.6, gy * 0.6);
          c = mix(c, pow(d.rgb / max(d.a, 0.05), vec3(2.2)) * 0.95, smoothstep(0.3, 0.7, d.a));
        }
        totalEmissiveRadiance += c * vLuz * mix(0.62, 1.25, noite);
      }`,
    });
  };
  return m;
}

/** Folhagem recortada, com a cor de cada tufo no vértice e um pouco de sol passando por dentro. */
function criarFolha(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ map: pintarPlantas(), vertexColors: true, alphaTest: 0.42, side: DoubleSide, roughness: 0.8 });
  m.onBeforeCompile = (s) => {
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <color_fragment>': 'diffuseColor.rgb *= pow(vColor.rgb, vec3(2.2)) * 2.0;',
      // a normal é a da copa: não vira quando se vê o tufo por trás
      '#include <normal_fragment_begin>': 'vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal; float faceDirection = 1.0;',
      '#include <emissivemap_fragment>': 'totalEmissiveRadiance += diffuseColor.rgb * 0.05;',
    });
  };
  return m;
}

export function criarMateriaisMarcos(): MateriaisMarcos {
  const noite = { value: 0 };
  return { letras: criarLetras(noite), vitrine: criarVitrine(noite), folha: criarFolha(), anoitecer(t) { noite.value = t; } };
}
