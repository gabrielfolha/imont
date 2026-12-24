import { Color, DoubleSide, MeshStandardMaterial } from 'three';
import { trocar } from '../cenario/superficie';
import { LUZ_DA_LOJA } from '../noite/horarios';
import { JANELA_ACESA } from '../noite/janelas';
import { relogio } from '../noite/relogio';
import type { MateriaisColados } from './colados';
import { COLUNAS, LINHAS, pintarInteriores } from './interiores';
import { pintarLetras } from './letras';
import { pintarPlantas } from './plantas';

export type MateriaisMarcos = MateriaisColados;

/** Letreiros: a folha dá o recorte, o vértice dá a cor, quanto acende e a que horas apaga. */
function criarLetras(): MeshStandardMaterial {
  const folha = pintarLetras();
  const m = new MeshStandardMaterial({ alphaMap: folha, vertexColors: true, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, relogio);
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec4 dados;\nvarying float vBrilho;\nuniform float noite, minuto;',
      '#include <begin_vertex>': '#include <begin_vertex>\nvBrilho = dados.x * mix(0.35, minuto < dados.y ? 2.55 : 0.0, noite);',
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': '#include <common>\nvarying float vBrilho;',
      // a cor do vértice vem em sRGB; de perto a beira da letra fica reta em vez de borrada
      '#include <color_fragment>': 'diffuseColor.rgb = pow(vColor.rgb, vec3(2.2));',
      '#include <alphamap_fragment>': /* glsl */ `
      float a = texture2D(alphaMap, vAlphaMapUv).r;
      float px = length(vec2(dFdx(vAlphaMapUv.x), dFdy(vAlphaMapUv.x)) * ${folha.image.width.toFixed(1)});
      if (px < 1.0) a = smoothstep(0.5 - 0.5 * px, 0.5 + 0.5 * px, a);
      diffuseColor.a *= a;`,
      '#include <emissivemap_fragment>': 'totalEmissiveRadiance += diffuseColor.rgb * vBrilho;',
    });
  };
  return m;
}

/** Vidro com a loja inteira atrás: exposição na frente, chão, teto com lâmpada e parede do fundo, tudo sem geometria. */
function criarVitrine(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ color: new Color(0.012, 0.013, 0.014), roughness: 0.05, metalness: 0, envMapIntensity: 1.1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { ...relogio, interiores: { value: pintarInteriores() } });
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec4 dados;\nattribute vec3 color;\nflat varying vec4 vDados;\nvarying vec2 vPos;\nvarying vec3 vOlhar;\nvarying float vLuz;\nvarying float vVidro;\nuniform float noite, minuto;\n' + LUZ_DA_LOJA,
      '#include <begin_vertex>': /* glsl */ `#include <begin_vertex>
      vDados = dados;
      vPos = uv;
      // cor: quanta luz a loja tem, se há vidro e a que horas ela apaga
      vLuz = color.r * mix(0.62, 1.25 * luzDaLoja(color.b, minuto), noite);
      vVidro = color.g;
      vec3 tanM = normalize(vec3(normal.z, 0.0, -normal.x));
      vec3 olharM = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;
      vOlhar = vec3(dot(olharM, tanM), olharM.y, -dot(olharM, normal));`,
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': /* glsl */ `#include <common>
      uniform sampler2D interiores;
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
        totalEmissiveRadiance += c * vLuz;
      }`,
    });
  };
  return m;
}

/** Janelas de lado e de fundo: a parede por baixo é a da casa, isto pinta só o que é janela. De longe vira a média, sem chuvisco. */
function criarJanelas(): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ transparent: true, depthWrite: false, roughness: 0.9, envMapIntensity: 1.2, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, relogio);
    s.vertexShader = trocar(s.vertexShader, {
      '#include <common>': '#include <common>\nattribute vec4 dados;\nattribute vec3 color;\nflat varying vec4 vDados;\nvarying vec2 vCelula;\nvarying vec3 vOlhar;\nflat varying vec3 vMoldura;',
      '#include <begin_vertex>': /* glsl */ `#include <begin_vertex>
      vDados = dados;
      vCelula = uv;
      vMoldura = pow(color, vec3(2.2));
      vec3 tanM = normalize(vec3(normal.z, 0.0, -normal.x));
      vec3 olharM = (modelMatrix * vec4(transformed, 1.0)).xyz - cameraPosition;
      vOlhar = vec3(dot(olharM, tanM), olharM.y, -dot(olharM, normal));`,
    });
    s.fragmentShader = trocar(s.fragmentShader, {
      '#include <common>': /* glsl */ `#include <common>
      uniform float noite, minuto;
      ${JANELA_ACESA}
      flat varying vec4 vDados; varying vec2 vCelula; varying vec3 vOlhar; flat varying vec3 vMoldura;
      float sorte(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      // quanto do ponto da tela cai dentro do retângulo de meia medida m
      float caixa(vec2 p, vec2 m, float fw) { vec2 d = clamp((m - abs(p)) / fw + 0.5, 0.0, 1.0); return d.x * d.y; }`,
      '#include <color_fragment>': /* glsl */ `
      vec2 cel = floor(vCelula);
      vec2 tam = vDados.xy;
      vec2 p = (vCelula - cel - vec2(0.5, 0.0)) * tam;
      float fw = max(length(dFdx(vCelula) * tam), length(dFdy(vCelula) * tam)) + 1e-4;
      float feitio = mod(vDados.z, 4.0);
      float sem = vDados.w;
      vec3 jan = feitio > 1.5 ? vec3(1.1, 0.7, 1.75) : vec3(1.5, 1.2, 1.05);
      if (feitio > 0.5 && feitio < 1.5 && mod(cel.x + sem, 3.0) < 0.5) jan = vec3(0.7, 0.65, 1.6);
      if (feitio > 1.5 && sorte(cel + sem) > 0.72) jan.xy = vec2(0.0);
      jan.x = min(jan.x, tam.x - 0.5);
      vec2 meia = jan.xy * 0.5;
      vec2 c = p - vec2(0.0, jan.z + meia.y);
      float vao = meia.x > 0.0 ? caixa(c, meia, fw) : 0.0;
      // longe demais para ver uma a uma: a média da parede
      float longe = smoothstep(0.5, 1.5, fw);
      vao = mix(vao, jan.x * jan.y / (tam.x * tam.y), longe);
      float peitoril = meia.x > 0.0 ? caixa(p - vec2(0.0, jan.z - 0.035), vec2(meia.x + 0.07, 0.035), fw) * (1.0 - longe) : 0.0;
      // risco de água que escorre do peitoril e a sombra dele
      float abaixo = jan.z - 0.07 - p.y;
      float risco = step(0.0, abaixo) * step(abs(p.x), meia.x + 0.06) * (0.30 * (1.0 - smoothstep(0.0, 0.12, abaixo)) + 0.16 * (1.0 - smoothstep(0.0, 0.9, abaixo)) * sorte(vec2(floor(p.x * 14.0), sem + cel.x)));
      float laje = vDados.z > 3.5 ? 0.30 * clamp((0.02 - abs(p.y - 0.03)) / fw + 0.5, 0.0, 1.0) * (1.0 - longe) : 0.0;
      // o vidro fica um palmo para dentro
      vec3 dir = vOlhar / max(vOlhar.z, 0.1);
      vec2 g = c + dir.xy * 0.11;
      float dentro = mix(caixa(g, meia, fw), 1.0, longe);
      float vidro = mix(caixa(g, meia - 0.045, fw) * clamp((abs(g.x) - 0.022) / fw + 0.5, 0.0, 1.0), 0.86, longe);
      float s1 = sorte(cel + sem * 1.7), s2 = sorte(cel * 1.31 + sem + 5.0), s3 = sorte(cel * 0.77 + sem + 11.0);
      float dobra = 0.5 + 0.5 * sin((g.x + dir.x * 0.1) * 34.0 + s1 * 9.0);
      float fecha = s1 < 0.3 ? 1.0 : s1 * 0.75;
      float cortina = feitio > 1.5 ? 0.0 : step(meia.x * (1.0 - fecha), abs(g.x) + 0.02 * dobra);
      cortina = mix(cortina, 0.45, longe);
      vec3 pano = mix(vec3(0.50, 0.47, 0.41), mix(vec3(0.42, 0.30, 0.22), vec3(0.32, 0.38, 0.40), s2), step(0.6, s3)) * (0.34 + 0.30 * mix(dobra, 0.5, clamp(fw * 12.0, 0.0, 1.0)));
      vec3 cor = mix(vec3(0.035, 0.03, 0.024), pano, cortina);
      vec3 tom = mix(vMoldura, cor, vidro);
      tom = mix(vec3(0.0), tom, mix(0.35, 1.0, dentro));
      float brilha = vao * vidro * dentro;
      float soma = max(max(vao, peitoril), max(risco, laje));
      if (soma < 0.01) discard;
      vec3 fora = peitoril > 0.01 ? vec3(0.42, 0.41, 0.38) : vec3(0.02);
      diffuseColor = vec4(mix(fora, tom, clamp(vao / soma, 0.0, 1.0)), soma);
      // a basculante é de banheiro e de depósito: quase sempre no escuro
      float numero = sorte(cel * 2.13 + sem + 23.0) + (feitio > 1.5 ? 0.38 : 0.0);
      float acesa = noite > 0.0 ? noite * janelaAcesa(numero, minuto) : 0.0;`,
      '#include <roughnessmap_fragment>': 'float roughnessFactor = mix(0.9, 0.07, brilha / soma);',
      '#include <lights_physical_fragment>': `#include <lights_physical_fragment>
      material.specularColor = vec3(mix(0.03, 0.085, brilha)); material.specularColorBlended = material.specularColor;`,
      '#include <emissivemap_fragment>': 'totalEmissiveRadiance += acesa * brilha * corDaLampada(numero) * mix(vec3(0.62), pano * 2.2, cortina);',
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
  return { letras: criarLetras(), vitrine: criarVitrine(), folha: criarFolha(), janelas: criarJanelas() };
}
