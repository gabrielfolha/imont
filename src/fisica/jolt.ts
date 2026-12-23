import type JoltModulo from 'jolt-physics';

/** O módulo do Jolt já carregado. Quem carrega é o jogo (arquivo .wasm) ou o teste (embutido). */
export type Jolt = typeof JoltModulo;
export type { JoltModulo };

/** `solto` é o que passou para baixo do carro: só sente o chão e as paredes até sair de lá. `arrancado` é o pedaço do cenário que o carro tirou do lugar. */
export const CAMADA = { chao: 0, obstaculo: 1, carro: 2, pessoa: 3, solto: 4, arrancado: 5 } as const;
const TOTAL_CAMADAS = 6;

/** Quantos corpos cabem no mundo. Passou disso, o Jolt devolve um corpo vazio, e a primeira pergunta a ele derruba o jogo. */
export const CORPOS = 8192;

/** Cria o mundo do Jolt em um único thread, com as camadas do jogo. */
export function criarInterface(J: Jolt): JoltModulo.JoltInterface {
  const cfg = new J.JoltSettings();
  cfg.mMaxWorkerThreads = 0;
  cfg.mMaxBodies = CORPOS;
  cfg.mMaxBodyPairs = 2048;
  cfg.mMaxContactConstraints = 1024;
  const pares = new J.ObjectLayerPairFilterTable(TOTAL_CAMADAS);
  pares.EnableCollision(CAMADA.chao, CAMADA.carro);
  pares.EnableCollision(CAMADA.obstaculo, CAMADA.carro);
  pares.EnableCollision(CAMADA.carro, CAMADA.carro);
  for (const c of [CAMADA.chao, CAMADA.obstaculo, CAMADA.carro]) pares.EnableCollision(c, CAMADA.pessoa);
  for (const c of [CAMADA.chao, CAMADA.obstaculo]) pares.EnableCollision(c, CAMADA.solto);
  for (const c of [CAMADA.chao, CAMADA.obstaculo, CAMADA.carro, CAMADA.pessoa, CAMADA.arrancado]) pares.EnableCollision(c, CAMADA.arrancado);
  const fases = new J.BroadPhaseLayerInterfaceTable(TOTAL_CAMADAS, TOTAL_CAMADAS);
  for (let i = 0; i < TOTAL_CAMADAS; i++) {
    const fase = new J.BroadPhaseLayer(i);
    fases.MapObjectToBroadPhaseLayer(i, fase);
    J.destroy(fase);
  }
  cfg.mObjectLayerPairFilter = pares;
  cfg.mBroadPhaseLayerInterface = fases;
  cfg.mObjectVsBroadPhaseLayerFilter = new J.ObjectVsBroadPhaseLayerFilterTable(fases, TOTAL_CAMADAS, pares, TOTAL_CAMADAS);
  const jolt = new J.JoltInterface(cfg);
  J.destroy(cfg);
  const fisica = jolt.GetPhysicsSystem();
  const s = fisica.GetPhysicsSettings();
  // folgas de contato apertadas: aqui 1 cm faz diferença
  s.mSpeculativeContactDistance = 0.005;
  s.mPenetrationSlop = 0.002;
  fisica.SetPhysicsSettings(s);
  return jolt;
}
