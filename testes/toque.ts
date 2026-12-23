import type { Pose } from '../ferramentas/lataria/vao';
import type { FichaCarro } from '../src/carros';
import { formaCarro } from '../src/fisica/forma';
import { CAMADA, type Jolt, type JoltModulo, criarInterface } from '../src/fisica/jolt';

/** Onde um carro para quando a forma dele encosta na de outro, sem passar pelo motor de contatos: é a conta exata da forma. */
export class Toque {
  private readonly mundo: JoltModulo.JoltInterface;
  private readonly formas = new Map<string, JoltModulo.Shape>();
  private parado: { id: string; corpo: JoltModulo.Body } | null = null;

  constructor(private readonly J: Jolt) {
    this.mundo = criarInterface(J);
  }

  private forma(f: FichaCarro): JoltModulo.Shape {
    let s = this.formas.get(f.id);
    // sem os retrovisores, que dobram
    if (!s) this.formas.set(f.id, (s = formaCarro(this.J, f, [])));
    return s;
  }

  /** O Jolt não devolve sozinho a memória de um mundo: sem isto, treze carros seguidos acabam com ela. */
  fim(): void {
    if (this.parado) {
      const corpos = this.mundo.GetPhysicsSystem().GetBodyInterface();
      corpos.RemoveBody(this.parado.corpo.GetID());
      corpos.DestroyBody(this.parado.corpo.GetID());
    }
    for (const f of this.formas.values()) f.Release();
    this.J.destroy(this.mundo);
  }

  /** Leva `b` de `de` por `caminho` metros até encostar em `a`, parado na origem de frente para +Z. Nulo se passa sem tocar. */
  levar(a: FichaCarro, b: FichaCarro, de: Pose, caminho: readonly [x: number, z: number]): { pose: Pose; ponto: [number, number, number] } | null {
    const { J } = this;
    const sistema = this.mundo.GetPhysicsSystem();
    if (this.parado?.id !== a.id) {
      const corpos = sistema.GetBodyInterface();
      if (this.parado) {
        corpos.RemoveBody(this.parado.corpo.GetID());
        corpos.DestroyBody(this.parado.corpo.GetID());
      }
      const cfg = new J.BodyCreationSettings(this.forma(a), new J.RVec3(0, 0, 0), new J.Quat(0, 0, 0, 1), J.EMotionType_Static, CAMADA.carro);
      const corpo = corpos.CreateBody(cfg);
      corpos.AddBody(corpo.GetID(), J.EActivation_DontActivate);
      J.destroy(cfg);
      this.parado = { id: a.id, corpo };
    }
    const forma = this.forma(b);
    const m = forma.GetCenterOfMass();
    const [s, c] = [Math.sin(de.rumo), Math.cos(de.rumo)];
    const [mx, my, mz] = [m.GetX(), m.GetY(), m.GetZ()];
    const inicio = new J.RVec3(de.x + mx * c + mz * s, my, de.z - mx * s + mz * c);
    const giro = new J.Quat(0, Math.sin(de.rumo / 2), 0, Math.cos(de.rumo / 2));
    const escala = new J.Vec3(1, 1, 1);
    const passo = new J.Vec3(caminho[0], 0, caminho[1]);
    const base = new J.RVec3(0, 0, 0);
    const lance = new J.RShapeCast(forma, escala, J.RMat44.prototype.sRotationTranslation(giro, inicio), passo);
    const cfg = new J.ShapeCastSettings();
    const coletor = new J.CastShapeClosestHitCollisionCollector();
    const filtros = [new J.BroadPhaseLayerFilter(), new J.ObjectLayerFilter(), new J.BodyFilter(), new J.ShapeFilter()] as const;
    sistema.GetNarrowPhaseQueryNoLock().CastShape(lance, cfg, base, coletor, ...filtros);
    let r: ReturnType<Toque['levar']> = null;
    if (coletor.HadHit()) {
      const { mFraction: k, mContactPointOn2: p } = coletor.mHit;
      r = { pose: { x: de.x + caminho[0] * k, z: de.z + caminho[1] * k, rumo: de.rumo }, ponto: [p.GetX(), p.GetY(), p.GetZ()] };
    }
    for (const o of [inicio, giro, escala, passo, base, lance, cfg, coletor, ...filtros]) J.destroy(o);
    return r;
  }
}

/** De onde vem o outro carro: de frente na traseira, de ré na frente e de lado, com o rumo dele em graus e deslocado para o lado. */
export function chegadas(a: FichaCarro, b: FichaCarro, graus: number, desvio: number): { nome: string; de: Pose; caminho: [number, number] }[] {
  const rumo = (graus * Math.PI) / 180;
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const longe = a.comprimento + b.comprimento + 2;
  return [
    { nome: 'de frente', de: { x: desvio - s * longe, z: -a.comprimento / 2 - c * longe, rumo }, caminho: [s * longe, c * longe] },
    { nome: 'de ré', de: { x: desvio + s * longe, z: a.comprimento / 2 + c * longe, rumo }, caminho: [-s * longe, -c * longe] },
    { nome: 'de lado', de: { x: longe, z: desvio * 2, rumo }, caminho: [-longe, 0] },
  ];
}
