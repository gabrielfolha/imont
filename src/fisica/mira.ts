import { CAMADA, type JoltModulo } from './jolt';
import { type V3, vezes } from './matematica';
import type { Mundo } from './mundo';

/** Raio que pergunta à física até onde o caminho está livre. Objetos reaproveitados a cada pergunta. */
export class Mira {
  private readonly raio;
  private readonly cfg;
  private readonly coletor;
  private readonly filtros;
  private readonly busca: JoltModulo.NarrowPhaseQuery;

  constructor(private readonly mundo: Mundo) {
    const { J, jolt, sistema } = mundo;
    this.raio = new J.RRayCast();
    this.cfg = new J.RayCastSettings();
    this.coletor = new J.CastRayAllHitCollisionCollector();
    this.filtros = {
      fase: new J.DefaultBroadPhaseLayerFilter(jolt.GetObjectVsBroadPhaseLayerFilter(), CAMADA.pessoa),
      camada: new J.DefaultObjectLayerFilter(jolt.GetObjectLayerPairFilter(), CAMADA.pessoa),
      corpo: new J.BodyFilter(),
      forma: new J.ShapeFilter(),
    };
    this.busca = sistema.GetNarrowPhaseQueryNoLock();
  }

  livre(de: V3, direcao: V3, ate: number, ignorar: (id: number) => boolean): number {
    const { raio, coletor, filtros: f } = this;
    raio.mOrigin.Set(...de);
    raio.mDirection.Set(...vezes(direcao, ate));
    coletor.Reset();
    this.busca.CastRay(raio, this.cfg, coletor, f.fase, f.camada, f.corpo, f.forma);
    let menor = 1;
    for (let i = 0, n = coletor.mHits.size(); i < n; i++) {
      const h = coletor.mHits.at(i);
      if (h.mFraction < menor && !ignorar(h.mBodyID.GetIndexAndSequenceNumber())) menor = h.mFraction;
    }
    return menor * ate;
  }

  destruir(): void {
    for (const o of [this.raio, this.cfg, this.coletor, ...Object.values(this.filtros)]) this.mundo.J.destroy(o);
  }
}
