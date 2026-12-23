import type { Camera, Object3D, Scene, WebGLRenderTarget, WebGLRenderer } from 'three';
import { type Avisar, respirar } from './carregando';

export interface Aquecimento {
  r: WebGLRenderer;
  /** Cada cena com a câmera e o destino em que será desenhada: o mesmo material vira outro shader em cada destino. */
  passadas: { cena: Scene; camera: Camera; alvo: WebGLRenderTarget | null }[];
  /** O que ainda vai entrar na cena. Sem isto, prepara tudo o que já está nela. */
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

/** Compila todos os shaders em paralelo e desenha um quadro de cada câmera antes de mostrar a rua. */
export async function aquecer({ r, passadas, so, quadros }: Aquecimento, avisar: Avisar): Promise<void> {
  for (const { cena, camera, alvo } of passadas) {
    r.setRenderTarget(alvo);
    r.compile(so ?? cena, camera, cena);
    r.setRenderTarget(null);
    await respirar();
  }
  // compilação em paralelo: conta quantos já ficaram prontos sem parar a página
  const programas = r.info.programs ?? [];
  const inicio = performance.now();
  for (let prontos = 0; performance.now() - inicio < 30_000; ) {
    prontos = programas.filter((p) => (p as unknown as { isReady(): boolean }).isReady()).length;
    await avisar(prontos / programas.length, 'Preparando a luz');
    if (prontos === programas.length) break;
  }
  const gl = r.getContext() as WebGL2RenderingContext;
  for (const [i, desenhar] of quadros.entries()) {
    desenhar();
    await esperarPlaca(gl);
    await avisar(1 + (i + 1) / quadros.length, 'Últimos ajustes');
  }
}
