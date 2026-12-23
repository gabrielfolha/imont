import { type BatchedMesh, type InstancedMesh, type Mesh, type Object3D, PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';

/** Bem abaixo do chão, em metros: nada dali chega à tela nem à sombra, e mesmo assim a placa recebe tudo. */
const FUNDO = -5000;
/** Malhas por quadro quando a placa já conhece o jeito de pintar delas. */
const POR_QUADRO = 12;

/** O que faz o mesmo material virar outro shader: ossos, cópias e o que cada ponto da malha traz. Nulo se não se desenha. */
function jeitoDePintar(o: Object3D): string | null {
  const m = o as Mesh & Partial<Pick<InstancedMesh, 'isInstancedMesh' | 'instanceColor'>> & { isSkinnedMesh?: boolean; isBatchedMesh?: boolean };
  if (!m.material) return null;
  return [
    ...[m.material].flat().map((x) => x.uuid), o.type, !!m.isSkinnedMesh, !!m.isBatchedMesh, !!m.isInstancedMesh, !!m.instanceColor, m.receiveShadow,
    ...Object.keys(m.geometry.attributes).sort(),
  ].join();
}

/** Uma malha de cada jeito de pintar. */
export function umaDeCada(grupo: Object3D): Object3D[] {
  const jeitos = new Map<string, Object3D>();
  grupo.traverse((o) => {
    const j = jeitoDePintar(o);
    if (j && !jeitos.has(j)) jeitos.set(j, o);
  });
  return [...jeitos.values()];
}

/**
 * Põe `grupo` na cena desenhando-o antes da hora, onde ninguém vê. A primeira vez de uma malha é cara, porque a placa
 * recebe os pontos dela e monta o que falta do shader: aqui entra um jeito de pintar por quadro, e quando a rua aparece
 * já não há primeira vez. A sombra dele fica para o quadro seguinte, que para a placa é outro desenho. `respiro` espera
 * um quadro ser desenhado.
 */
export async function estrear(cena: Scene, grupo: Object3D, respiro: () => Promise<void>): Promise<void> {
  const voltar: (() => void)[] = [];
  const fila: { o: Object3D; jeito: string; camadas: number; sombra: boolean }[] = [];
  grupo.traverseVisible((o) => {
    const jeito = jeitoDePintar(o);
    if (!jeito) return;
    const lote = (o as BatchedMesh).isBatchedMesh ? (o as BatchedMesh) : null;
    const [corta, cadaUm] = [o.frustumCulled, lote?.perObjectFrustumCulled ?? true];
    fila.push({ o, jeito, camadas: o.layers.mask, sombra: o.castShadow });
    voltar.push(() => {
      o.frustumCulled = corta;
      if (lote) lote.perObjectFrustumCulled = cadaUm;
    });
    // lá no fundo nada está à vista: sem isto a placa nem ficaria sabendo
    o.frustumCulled = false;
    if (lote) lote.perObjectFrustumCulled = false;
    o.layers.mask = 0;
    o.castShadow = false;
  });
  const { y } = grupo.position;
  grupo.position.y = FUNDO;
  cena.add(grupo);
  const vistos = new Set<string>();
  let nesteQuadro = 0;
  for (const { o, jeito, camadas, sombra } of fila) {
    o.layers.mask = camadas;
    const novo = !vistos.has(jeito);
    vistos.add(jeito);
    if (novo && sombra) await respiro();
    o.castShadow = sombra;
    // quem mede os trancos (ferramentas/roteiros-tranco.mjs) quer saber quem estreou em cada quadro
    if (novo) performance.mark(`estreia de ${o.name || o.type} em ${[(o as Mesh).material].flat().map((m) => m.name || m.type).join('+')}`);
    if (!novo && ++nesteQuadro < POR_QUADRO) continue;
    nesteQuadro = 0;
    await respiro();
  }
  // parado, a sombra é refeita um quadro sim e outro não: dois quadros bastam para a última malha passar por ela
  await respiro();
  await respiro();
  grupo.position.y = y;
  for (const f of voltar) f();
}

/** A cada quantos quadros do menu sai uma olhada, e em quantas ela dá a volta. */
const CADA = 6;
const OLHADAS = 4;

/**
 * No menu do começo a câmera só vê a vitrine. Esta fica no mesmo lugar e olha em volta, uma parte de cada vez, por baixo
 * do quadro de verdade: a placa recebe a rua antes do clique, e não toda no primeiro quadro dirigindo.
 */
export class OlhadaEmVolta {
  private readonly camera = new PerspectiveCamera(100, 1);
  private quadros = 0;

  /** Chame logo antes de desenhar a tela, que apaga o que se desenhou aqui. */
  desenhar(r: WebGLRenderer, cena: Scene, de: PerspectiveCamera): void {
    if (++this.quadros % CADA) return;
    const { camera } = this;
    [camera.near, camera.far, camera.layers.mask] = [de.near, de.far, de.layers.mask];
    camera.updateProjectionMatrix();
    camera.position.copy(de.position);
    camera.rotation.y = ((this.quadros / CADA) % OLHADAS) * ((2 * Math.PI) / OLHADAS);
    r.render(cena, camera);
  }
}
