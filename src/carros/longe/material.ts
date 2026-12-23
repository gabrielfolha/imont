import { MeshStandardMaterial } from 'three';

/**
 * Do que é feito cada pedaço, na ordem que ferramentas/gerar-longe.mjs grava: cor, aspereza e metal.
 * A pintura é branca: quem dá a cor é a instância.
 */
export const TINTAS = [
  ['#ffffff', 0.3, 0.3], // pintura
  ['#0d1216', 0.08, 0], // vidro
  ['#17191b', 0.62, 0], // plástico preto
  ['#a80f0c', 0.25, 0], // lanterna
  ['#aab2b8', 0.24, 0.6], // farol e ré
  ['#a6aaad', 0.36, 0.6], // cromado, liga
  ['#dcdeda', 0.4, 0], // branco do ônibus
  ['#d9720f', 0.25, 0], // seta
  ['#c0c3c0', 0.55, 0], // placa
  ['#141517', 0.88, 0], // pneu e o escuro da caixa de roda
] as const;
export const [PINTURA, VIDRO, PRETO, METAL, PNEU] = [0, 1, 2, 5, 9] as const;

/** O quarto canal da cor diz quem é a peça: 1 pintura (pega a cor da instância), 0 o resto, entre os dois a roda. */
export const PECA = { pintura: 1, resto: 0, pneu: 0.25, aro: 0.5 } as const;

let material: MeshStandardMaterial | null = null;

/**
 * Um material para todos os carros, de longe e do meio. A cor da instância pinta só a lataria.
 * A roda é um disco rente à lataria: no teste de profundidade ela vem um palmo para a frente, senão
 * as duas piscam uma na outra a 100 m.
 */
export function materialDeLonge(): MeshStandardMaterial {
  if (material) return material;
  const m = new MeshStandardMaterial({ name: 'carroDeLonge', color: '#ffffff', vertexColors: true, roughness: 1, metalness: 1 });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec2 brilho;\nvarying vec2 vBrilho;')
      .replace(
        '#include <color_vertex>',
        `vColor = vec4( color.rgb, 1.0 );
        float lataria = step( 0.75, color.a );
        #ifdef USE_INSTANCING_COLOR
          vColor.rgb *= mix( vec3( 1.0 ), instanceColor.rgb, lataria );
        #endif
        #ifdef USE_BATCHING_COLOR
          vColor.rgb *= mix( vec3( 1.0 ), getBatchingColor( getIndirectIndex( gl_DrawID ) ).rgb, lataria );
        #endif
        vBrilho = brilho;`,
      )
      .replace(
        '#include <project_vertex>',
        `#include <project_vertex>
        if ( color.a > 0.1 && color.a < 0.75 ) {
          float dist = length( mvPosition.xyz );
          vec4 perto = projectionMatrix * vec4( mvPosition.xyz * ( 1.0 - color.a * ( 0.1 / max( dist, 1.0 ) + 0.002 ) ), 1.0 );
          gl_Position.z = perto.z / perto.w * gl_Position.w;
        }`,
      );
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vBrilho;')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = vBrilho.x;')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = vBrilho.y;');
  };
  m.customProgramCacheKey = () => 'carroDeLonge';
  return (material = m);
}
