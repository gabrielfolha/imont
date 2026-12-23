import {
  BackSide, BoxGeometry, CircleGeometry, Color, DirectionalLight, HemisphereLight, Mesh, MeshBasicMaterial, PMREMGenerator,
  Scene, ShaderMaterial, SphereGeometry, type Texture, Vector3, type WebGLRenderer,
} from 'three';

/** Direção de onde vem o sol: meio da tarde, alto, atrás e à esquerda de quem sobe a rua. */
export const DIRECAO_SOL = new Vector3(0.62, 0.86, -0.6).normalize();
/** O claro azulado do horizonte: é nele que os morros somem. */
export const COR_NEBLINA = new Color('#c6d6e0');

function materialCeu(forcaSol: number): ShaderMaterial {
  return new ShaderMaterial({
    side: BackSide,
    depthWrite: false,
    fog: false,
    uniforms: { sol: { value: DIRECAO_SOL }, forcaSol: { value: forcaSol } },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        vec4 p = projectionMatrix * vec4(mat3(modelViewMatrix) * position, 1.0);
        gl_Position = p.xyww;
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vDir;
      uniform vec3 sol;
      uniform float forcaSol;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) {
        vec2 i = floor(p), f = fract(p);
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
      }
      float nuvens(vec2 p) {
        float s = 0.0, a = 0.5;
        for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.07 + 13.1; a *= 0.5; }
        return s;
      }
      void main() {
        vec3 d = normalize(vDir);
        float y = max(d.y, 0.0);
        float s = max(dot(d, sol), 0.0);
        vec3 alto = vec3(0.12, 0.29, 0.66);
        vec3 meio = vec3(0.33, 0.58, 0.96);
        vec3 baixo = vec3(0.86, 1.02, 1.14);
        vec3 c = mix(baixo, meio, smoothstep(0.0, 0.26, y));
        c = mix(c, alto, smoothstep(0.18, 0.85, y));
        c += vec3(1.0, 0.86, 0.66) * pow(s, 9.0) * 0.3;
        vec2 p = d.xz / (d.y + 0.16) * 1.15;
        float q = nuvens(p + 3.0);
        float m = smoothstep(0.47, 0.76, q) * smoothstep(0.015, 0.2, d.y);
        vec3 luz = mix(vec3(0.66, 0.72, 0.82), vec3(1.62, 1.55, 1.45), smoothstep(0.75, 0.45, nuvens(p + 3.0 + sol.xz * 0.28)));
        c = mix(c, luz, m * 0.8);
        c += vec3(1.0, 0.93, 0.8) * (pow(s, 900.0) * 30.0 + pow(s, 60.0) * 0.6) * forcaSol;
        if (d.y < 0.0) c = mix(c, vec3(0.27, 0.28, 0.24), smoothstep(0.0, -0.12, d.y));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}

export function criarCeu(): Mesh {
  const m = new Mesh(new SphereGeometry(200, 48, 24), materialCeu(1));
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

/** Cena simples só para os reflexos e a luz ambiente: céu, chão e as duas fileiras de casas. */
export function criarAmbiente(r: WebGLRenderer): Texture {
  const cena = new Scene();
  cena.add(new Mesh(new SphereGeometry(100, 48, 24), materialCeu(0.15)));
  const chao = new Mesh(new CircleGeometry(90, 32), new MeshBasicMaterial({ color: new Color(0.27, 0.262, 0.25) }));
  chao.rotation.x = -Math.PI / 2;
  chao.position.y = -1.1;
  cena.add(chao);
  const casa = (x: number, z: number, a: number, c: Color) => {
    const m = new Mesh(new BoxGeometry(5, a, 7.6), new MeshBasicMaterial({ color: c }));
    m.position.set(x, a / 2 - 1.1, z);
    cena.add(m);
  };
  for (let i = -4; i <= 4; i++) {
    // o lado direito da rua (x negativo) recebe o sol, o esquerdo fica na sombra
    casa(-11, i * 8, 3.4 + ((i * 7 + 40) % 5) * 0.6, new Color(0.92, 0.84 + (i & 1) * 0.05, 0.7));
    casa(11, i * 8 + 3, 3.2 + ((i * 5 + 40) % 4) * 0.7, new Color(0.3, 0.32, 0.36));
  }
  const pmrem = new PMREMGenerator(r);
  const alvo = pmrem.fromScene(cena, 0.012, 0.1, 200);
  pmrem.dispose();
  return alvo.texture;
}

export interface Sol {
  luz: DirectionalLight;
  /** Leva a área de sombra para perto do carro, em passos do tamanho do ponto de sombra (não treme). */
  seguir(alvo: Vector3): void;
}

/** Camada do que só a sombra do sol vê: a silhueta de um carro, no lugar das peças dele. */
export const SO_SOMBRA = 2;
const LADO_SOMBRA = 46;
const MAPA = 3072;

export function criarSol(cena: Scene): Sol {
  const luz = new DirectionalLight('#fff0da', 4.4);
  luz.castShadow = true;
  luz.shadow.mapSize.set(MAPA, MAPA);
  const c = luz.shadow.camera;
  c.left = c.bottom = -LADO_SOMBRA / 2;
  c.right = c.top = LADO_SOMBRA / 2;
  c.near = 1;
  c.far = 130;
  c.layers.enable(SO_SOMBRA);
  luz.shadow.bias = -0.0004;
  luz.shadow.normalBias = 0.04;
  luz.shadow.radius = 2.2;
  cena.add(luz, luz.target);
  cena.add(new HemisphereLight('#bcd3ee', '#8f8678', 0.6));
  const alto = new Vector3(0, 1, 0);
  const direita = new Vector3();
  const cima = new Vector3();
  const passo = LADO_SOMBRA / MAPA;
  return {
    luz,
    seguir(alvo) {
      // o sol anda: quem tem relógio muda a direção dele
      direita.crossVectors(alto, DIRECAO_SOL).normalize();
      cima.crossVectors(DIRECAO_SOL, direita).normalize();
      const a = Math.round(alvo.dot(direita) / passo) * passo;
      const b = Math.round(alvo.dot(cima) / passo) * passo;
      const d = Math.round(alvo.dot(DIRECAO_SOL));
      luz.target.position.set(0, 0, 0).addScaledVector(direita, a).addScaledVector(cima, b).addScaledVector(DIRECAO_SOL, d);
      luz.position.copy(luz.target.position).addScaledVector(DIRECAO_SOL, 70);
      luz.target.updateMatrixWorld();
      luz.updateMatrixWorld();
    },
  };
}
