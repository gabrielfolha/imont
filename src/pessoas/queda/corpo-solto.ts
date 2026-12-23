import { CAMADA, type JoltModulo } from '../../fisica/jolt';
import type { Mundo } from '../../fisica/mundo';
import { type Quat, type V3, girar, somaVezes, soma } from '../../fisica/matematica';

/** Forma de um pedaço, no espaço dele: cápsula ao longo de Y, caixa ou bola. */
export type FormaSolta = { tipo: 'capsula'; meia: number; raio: number } | { tipo: 'caixa'; meia: V3 } | { tipo: 'bola'; raio: number };

export interface Feitio {
  forma: FormaSolta;
  massa: number;
  atrito?: number;
  quique?: number;
  /** Quanto o ar segura o giro. */
  amortece?: number;
  /** Vezes a inércia de verdade: braço fino com pouca inércia treme preso num tronco pesado. */
  inercia?: number;
}

const RAPIDO = 19;
const GIRO = 22;

/** Um corpo do Jolt que o carro empurra sem sentir. */
export class CorpoSolto {
  readonly corpo: JoltModulo.Body;
  private readonly id: JoltModulo.BodyID;
  private readonly numero: number;
  private camada: number = CAMADA.pessoa;

  constructor(private readonly mundo: Mundo, f: Feitio, pos: V3, rot: Quat) {
    const { J } = mundo;
    const p = new J.RVec3(...pos);
    const q = new J.Quat(...rot);
    const cfg = new J.BodyCreationSettings(this.formar(f.forma), p, q, J.EMotionType_Dynamic, CAMADA.pessoa);
    cfg.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
    cfg.mMassPropertiesOverride.mMass = f.massa;
    cfg.mInertiaMultiplier = f.inercia ?? 1;
    cfg.mFriction = f.atrito ?? 0.75;
    cfg.mRestitution = f.quique ?? 0.12;
    cfg.mLinearDamping = 0.05;
    cfg.mAngularDamping = f.amortece ?? 0.6;
    cfg.mMaxLinearVelocity = RAPIDO;
    cfg.mMaxAngularVelocity = GIRO;
    cfg.mMotionQuality = J.EMotionQuality_LinearCast;
    cfg.mAllowSleeping = false;
    this.corpo = mundo.corpos.CreateBody(cfg);
    this.id = this.corpo.GetID();
    this.numero = this.id.GetIndexAndSequenceNumber();
    mundo.corpos.AddBody(this.id, J.EActivation_Activate);
    mundo.soltos.add(this.numero);
    for (const o of [cfg, p, q]) J.destroy(o);
  }

  private formar(f: FormaSolta): JoltModulo.Shape {
    const { J } = this.mundo;
    if (f.tipo === 'capsula') return new J.CapsuleShape(f.meia, f.raio);
    if (f.tipo === 'bola') return new J.SphereShape(f.raio);
    const m = new J.Vec3(...f.meia);
    const s = new J.BoxShape(m, Math.min(0.02, ...f.meia.map((x) => x * 0.6)));
    J.destroy(m);
    return s;
  }

  get p(): V3 {
    const v = this.corpo.GetPosition();
    return [v.GetX(), v.GetY(), v.GetZ()];
  }

  get q(): Quat {
    const r = this.corpo.GetRotation();
    return [r.GetX(), r.GetY(), r.GetZ(), r.GetW()];
  }

  get v(): V3 {
    const v = this.corpo.GetLinearVelocity();
    return [v.GetX(), v.GetY(), v.GetZ()];
  }

  /** Ponto preso ao corpo, no mundo. */
  ponto(local: V3): V3 {
    return soma(this.p, girar(this.q, local));
  }

  mover(v: V3, w?: V3): void {
    const { J, corpos } = this.mundo;
    const a = new J.Vec3(...v);
    corpos.SetLinearVelocity(this.id, a);
    if (w) {
      a.Set(...w);
      corpos.SetAngularVelocity(this.id, a);
    }
    J.destroy(a);
  }

  empurrar(dv: V3): void {
    this.mover(somaVezes(this.v, dv, 1));
  }

  /** Tranco de giro, em N·m·s. */
  torcer(giro: V3): void {
    const { J, corpos } = this.mundo;
    const a = new J.Vec3(...giro);
    corpos.AddAngularImpulse(this.id, a);
    J.destroy(a);
  }

  /** Debaixo do carro o corpo deixa de bater nele, para não ser espremido contra o chão. */
  porBaixo(sim: boolean): void {
    const quer = sim ? CAMADA.solto : CAMADA.pessoa;
    if (quer === this.camada) return;
    this.camada = quer;
    this.mundo.corpos.SetObjectLayer(this.id, quer);
  }

  destruir(): void {
    this.mundo.soltos.delete(this.numero);
    this.mundo.corpos.RemoveBody(this.id);
    this.mundo.corpos.DestroyBody(this.id);
  }
}
