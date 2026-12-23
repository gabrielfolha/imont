import { BackSide, type Camera, DoubleSide, FrontSide, type Light, type Material, type Mesh, MeshDepthMaterial, type Object3D, type Scene, type Side, WebGLRenderTarget, type WebGLRenderer } from 'three';
import { type Avisar, respirar } from './carregando';
import { umaDeCada } from './estreia';

/** Milissegundos de trabalho entre um respiro e outro quando o jogo já está na tela. */
const PEDACO = 5;

export interface Aquecimento {
  r: WebGLRenderer;
  /** Cada cena com a câmera e o destino em que será desenhada: o mesmo material vira outro shader em cada destino. */
  passadas: { cena: Scene; camera: Camera; alvo: WebGLRenderTarget | null }[];
  /** O que ainda vai entrar na cena, com o jogo já na tela: vai aos pedaços. Sem isto, prepara tudo o que já está nela. */
  so?: Object3D;
  /** Quadros de verdade, com cada câmera, para a placa montar o que só monta ao desenhar. */
  quadros: (() => void)[];
}

/** Espera a placa de vídeo terminar tudo o que já foi pedido, sem travar a página. */
async function esperarPlaca(gl: WebGL2RenderingContext, limite = 8000): Promise<void> {
  const cerca = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!cerca) return;
  gl.flush();
  const inicio = performance.now();
  while (performance.now() - inicio < limite) {
    const estado = gl.clientWaitSync(cerca, 0, 0);
    if (estado === gl.ALREADY_SIGNALED || estado === gl.CONDITION_SATISFIED || estado === gl.WAIT_FAILED) break;
    await respirar();
  }
  gl.deleteSync(cerca);
}

/** O lado da malha que faz sombra, como o Three.js escolhe. */
const LADO_DA_SOMBRA: Record<Side, Side> = { [FrontSide]: BackSide, [BackSide]: FrontSide, [DoubleSide]: DoubleSide };
let mapaDeSombra: WebGLRenderTarget | null = null;

/**
 * Na passada da sombra cada malha é pintada com outro material, que `compile` não conhece: sem isto o shader dele seria
 * montado no meio de um quadro. Os daqui são iguais aos que o Three.js faz, e por isso ele reaproveita os programas.
 */
function compilarSombra(r: WebGLRenderer, malha: Object3D, cena: Scene, camera: Camera): void {
  const m = malha as Mesh;
  if (!m.castShadow || !m.isMesh || m.customDepthMaterial) return;
  const material = [m.material].flat().map((de) => {
    const { map, alphaMap, alphaToCoverage, alphaTest, shadowSide, side, wireframe } = de as Material & Pick<MeshDepthMaterial, 'map' | 'alphaMap' | 'wireframe'>;
    return new MeshDepthMaterial({ map: map ?? null, alphaMap: alphaMap ?? null, alphaTest: alphaToCoverage ? 0.5 : alphaTest, side: shadowSide ?? LADO_DA_SOMBRA[side], wireframe: wireframe ?? false });
  });
  let luz: Light | null = null;
  cena.traverseVisible((o) => (o as Light).isLight && o.castShadow && (luz ??= o as Light));
  if (!luz) return;
  // a mesma malha com outra roupa; a sombra é pintada sem neblina
  const vulto = Object.create(m, { material: { value: material.length === 1 ? material[0] : material }, children: { value: [] } }) as Mesh;
  const { fog } = cena;
  cena.fog = null;
  r.setRenderTarget((mapaDeSombra ??= new WebGLRenderTarget(1, 1)));
  r.compile(vulto, camera, cena);
  r.setRenderTarget(null);
  cena.fog = fog;
}

/** Compila todos os shaders em paralelo e desenha um quadro de cada câmera antes de mostrar a rua. */
export async function aquecer({ r, passadas, so, quadros }: Aquecimento, avisar: Avisar): Promise<void> {
  let desde = performance.now();
  const cansou = async (sempre = false): Promise<void> => {
    if (!sempre && performance.now() - desde < PEDACO) return;
    await respirar();
    desde = performance.now();
  };
  const novas = so && umaDeCada(so);
  for (const { cena, camera, alvo } of passadas) {
    for (const o of novas ?? [cena]) {
      r.setRenderTarget(alvo);
      r.compile(o, camera, cena);
      r.setRenderTarget(null);
      if (novas) await cansou();
    }
    await cansou(true);
  }
  const [tela] = passadas;
  for (const o of (tela && novas) ?? []) {
    compilarSombra(r, o, tela!.cena, tela!.camera);
    await cansou();
  }
  // compilação em paralelo: conta quantos já ficaram prontos sem parar a página
  const programas = r.info.programs ?? [];
  const inicio = performance.now();
  for (let prontos = 0; performance.now() - inicio < 30_000; ) {
    prontos = programas.filter((p) => (p as unknown as { isReady(): boolean }).isReady()).length;
    await avisar(prontos / programas.length, 'Preparando a luz');
    if (prontos === programas.length) break;
  }
  // no primeiro uso de um shader o navegador pergunta à placa tudo o que ele tem: os dos espelhos só seriam usados na rua
  desde = performance.now();
  for (const p of so ? [...programas] : []) {
    (p as unknown as { getUniforms(): unknown }).getUniforms();
    await cansou();
  }
  const gl = r.getContext() as WebGL2RenderingContext;
  for (const [i, desenhar] of quadros.entries()) {
    desenhar();
    await esperarPlaca(gl);
    await avisar(1 + (i + 1) / quadros.length, 'Últimos ajustes');
  }
}
