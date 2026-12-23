import { AdditiveBlending, Color, type InstancedBufferGeometry, Mesh, ShaderMaterial } from 'three';
import { ATRIBUTOS_DO_POSTE, COR_DO_POSTE } from './mapa-de-luz';

/**
 * O clarão em volta de uma lâmpada acesa, sempre de frente para a câmera. De perto tem o tamanho dela; de longe nunca fica
 * menor que um ponto da tela, e é assim que a rua lá adiante vira uma fila de luzes. Aparece também nos espelhos.
 */
const FRAGMENTO = /* glsl */ `
varying vec2 vP;
varying vec3 vCor;
varying float vMiolo;
void main() {
  float r = length( vP );
  if ( r > 1.0 ) discard;
  float halo = ( 1.0 - r ) * ( 1.0 - r );
  gl_FragColor = vec4( vCor * ( smoothstep( vMiolo, vMiolo * 0.45, r ) * 2.4 + halo * halo * 0.34 ), 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Vira o quadrado para a câmera em `ponto`, com o miolo de `tamanho` metros, um tanto à frente da peça que o segura. */
const VIRAR = /* glsl */ `
varying vec2 vP;
varying vec3 vCor;
varying float vMiolo;
uniform float fogDensity;
void virar( vec3 ponto, float tamanho, float halo, float adiante, vec3 cor ) {
  vec4 v = viewMatrix * vec4( ponto, 1.0 );
  float longe = max( -v.z, 0.1 );
  // no mínimo um ponto e meio de tela de 900 linhas: projectionMatrix[1][1] é quanto a tela mostra
  float miolo = max( tamanho, longe * 0.0034 / projectionMatrix[1][1] );
  float raio = max( halo, miolo * 2.6 );
  vP = position.xy;
  vMiolo = miolo / raio;
  // luz acesa fura a neblina melhor que parede
  float nevoa = fogDensity * 0.5 * longe;
  vCor = cor * exp( -nevoa * nevoa );
  v.xy += position.xy * raio;
  v.xyz *= 1.0 - min( adiante / longe, 0.5 );
  gl_Position = projectionMatrix * v;
}`;

const brilho = (atributos: string, corpo: string, uniforms: ShaderMaterial['uniforms']) => new ShaderMaterial({
  uniforms: { ...uniforms, fogColor: { value: new Color() }, fogDensity: { value: 0 } }, fog: true, vertexShader: `${atributos}\n${VIRAR}\nvoid main() {\n${corpo}\n}`, fragmentShader: FRAGMENTO, blending: AdditiveBlending, transparent: true, depthWrite: false,
});

/** O que todos os clarões leem. */
export const paraOsBrilhos = { minuto: { value: 0 } };

const vec = ({ r, g, b }: { r: number; g: number; b: number }) => `vec3( ${r.toFixed(3)}, ${g.toFixed(3)}, ${b.toFixed(3)} )`;

export function brilhoDosPostes(g: InstancedBufferGeometry): Mesh {
  const m = new Mesh(g, brilho(ATRIBUTOS_DO_POSTE, /* glsl */ `
    float q = quantoAceso();
    // de cima não se vê a lâmpada, só a tampa da luminária
    vec3 olhar = onde - cameraPosition;
    q *= smoothstep( -0.22, 0.02, olhar.y / length( olhar ) );
    if ( q <= 0.0 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vCor = vec3( 0.0 ); vP = vec2( 2.0 ); vMiolo = 1.0; return; }
    virar( onde, 0.17, 1.5, 0.35, mix( ${vec(COR_DO_POSTE.led)}, ${vec(COR_DO_POSTE.sodio)}, aceso.y ) * q );`, paraOsBrilhos));
  m.frustumCulled = false;
  m.renderOrder = 20;
  return m;
}

/** Os lampiões de praça, entre as luzes rentes ao chão: em `brilho.a`, com sinal trocado, a altura da lanterna. */
export function brilhoDosLampioes(g: InstancedBufferGeometry): Mesh {
  const m = new Mesh(g, brilho('attribute vec4 meio;\nattribute vec4 brilho;', /* glsl */ `
    if ( brilho.a >= 0.0 || brilho.r <= 0.05 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vCor = vec3( 0.0 ); vP = vec2( 2.0 ); vMiolo = 1.0; return; }
    virar( meio.xyz + vec3( 0.0, -brilho.a, 0.0 ), 0.2, 1.25, 0.3, normalize( brilho.rgb ) * 0.95 );`, {}));
  m.frustumCulled = false;
  m.renderOrder = 20;
  return m;
}

/** Faróis e lanternas dos carros: brilham para o lado em que apontam, e de frente o farol ofusca. */
export function brilhoComLado(g: InstancedBufferGeometry): Mesh {
  const m = new Mesh(g, brilho('attribute vec4 onde;\nattribute vec3 lado;\nattribute vec3 cor;', /* glsl */ `
    vec3 olhar = cameraPosition - onde.xyz;
    float longe = length( olhar ), q = dot( olhar, lado ) / longe;
    if ( q <= 0.0 || longe < 1.2 ) { gl_Position = vec4( 2.0, 2.0, 2.0, 1.0 ); vCor = vec3( 0.0 ); vP = vec2( 2.0 ); vMiolo = 1.0; return; }
    float q2 = q * q;
    virar( onde.xyz, onde.w, onde.w * ( 5.0 + 6.0 * q2 * q2 ), 0.25, cor * ( 0.25 + 0.75 * q2 * q2 ) * smoothstep( 0.0, 0.12, q ) * smoothstep( 1.2, 3.0, longe ) );`, {}));
  m.frustumCulled = false;
  m.renderOrder = 20;
  return m;
}
