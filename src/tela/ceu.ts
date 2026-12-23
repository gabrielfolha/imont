import { CubeCamera, HalfFloatType, Mesh, type Scene, ShaderMaterial, WebGLCubeRenderTarget, type WebGLRenderer } from 'three';

/** Pontos de cada lado do cubo. */
const LADO = 1024;

/**
 * As nuvens são uma conta cara em cada ponto da tela e nunca mudam: pinta o céu uma vez num cubo e
 * troca a conta por uma leitura.
 */
export function fixarCeu(r: WebGLRenderer, cena: Scene): void {
  const ceu = cena.children.find((o): o is Mesh => o instanceof Mesh && o.material instanceof ShaderMaterial);
  if (!ceu) return;
  const cubo = new WebGLCubeRenderTarget(LADO, { type: HalfFloatType });
  const irmaos = cena.children.filter((o) => o !== ceu && o.visible);
  for (const o of irmaos) o.visible = false;
  const camera = new CubeCamera(1, 400, cubo);
  camera.update(r, cena);
  for (const o of irmaos) o.visible = true;
  const feito = ceu.material as ShaderMaterial;
  ceu.material = new ShaderMaterial({
    side: feito.side,
    depthWrite: false,
    fog: false,
    uniforms: { cubo: { value: cubo.texture } },
    vertexShader: feito.vertexShader,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform samplerCube cubo;
      void main() {
        gl_FragColor = vec4(textureCube(cubo, vDir).rgb, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
  feito.dispose();
}
