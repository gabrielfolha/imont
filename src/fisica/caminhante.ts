import { CAMADA, type JoltModulo } from './jolt';
import { type V3, soma, vezes } from './matematica';
import { type Mundo, numeroDe } from './mundo';

/** Corpo de quem anda a pé: cápsula em pé, em metros. */
export const CORPO_A_PE = { raio: 0.25, altura: 1.72 } as const;
const PASSO = 1 / 120;
const GRAVIDADE = 9.81;
/** Degrau que se sobe sem pular e ladeira em que se fica de pé. */
const DEGRAU = 0.34;
const LADEIRA = (52 * Math.PI) / 180;

/** Quem anda a pé dentro da física: sobe guia, escada e rampa, para em muro e em carro, e cai se faltar chão. Não empurra nada. */
export class Caminhante {
  /** Velocidade que quer ter no plano, em m/s. */
  quer = { vx: 0, vz: 0 };
  /** Velocidade que teve de verdade no último passo. */
  readonly anda = { vx: 0, vz: 0 };
  noChao = true;
  private antes: V3;
  private agora: V3;
  private sobra = 0;
  private queda = 0;
  /** Os corpos por que só ele passa. */
  private vazados: ReadonlySet<number> = new Set();
  private readonly c: JoltModulo.CharacterVirtual;
  private readonly cfg: JoltModulo.ExtendedUpdateSettings;
  private readonly filtros;
  private readonly gravidade: JoltModulo.Vec3;
  private readonly v: JoltModulo.Vec3;
  private readonly p: JoltModulo.RVec3;

  constructor(private readonly mundo: Mundo, pos: V3) {
    const { J, jolt } = mundo;
    const { raio, altura } = CORPO_A_PE;
    this.p = new J.RVec3(...pos);
    this.v = new J.Vec3(0, 0, 0);
    this.gravidade = new J.Vec3(0, -GRAVIDADE, 0);
    const s = new J.CharacterVirtualSettings();
    s.mShape = new J.CapsuleShape(altura / 2 - raio, raio);
    s.mMaxSlopeAngle = LADEIRA;
    s.mMaxStrength = 0;
    s.mPredictiveContactDistance = 0.05;
    s.mBackFaceMode = J.EBackFaceMode_CollideWithBackFaces;
    const meio = new J.Vec3(0, altura / 2, 0);
    s.mShapeOffset = meio;
    const cima = new J.Vec3(0, 1, 0);
    // só o que está debaixo da bola de baixo segura o corpo em pé
    const base = new J.Plane(cima, -raio);
    s.mSupportingVolume = base;
    const reto = new J.Quat(0, 0, 0, 1);
    this.c = new J.CharacterVirtual(s, this.p, reto, mundo.sistema);
    this.c.AddRef();
    for (const o of [meio, cima, base, reto]) J.destroy(o);
    this.cfg = new J.ExtendedUpdateSettings();
    this.cfg.mWalkStairsStepUp.Set(0, DEGRAU, 0);
    this.cfg.mStickToFloorStepDown.Set(0, -DEGRAU, 0);
    this.filtros = {
      fase: new J.DefaultBroadPhaseLayerFilter(jolt.GetObjectVsBroadPhaseLayerFilter(), CAMADA.pessoa),
      camada: new J.DefaultObjectLayerFilter(jolt.GetObjectLayerPairFilter(), CAMADA.pessoa),
      corpo: new J.IgnoreMultipleBodiesFilter(),
      forma: new J.ShapeFilter(),
    };
    this.antes = this.agora = pos;
  }

  /** Aparece noutro lugar, parado. */
  colocar(pos: V3): void {
    this.p.Set(...pos);
    this.c.SetPosition(this.p);
    this.antes = this.agora = pos;
    this.sobra = this.queda = 0;
    this.quer = { vx: 0, vz: 0 };
    this.anda.vx = this.anda.vz = 0;
    const { fase, camada, corpo, forma } = this.filtros;
    this.c.RefreshContacts(fase, camada, corpo, forma, this.mundo.jolt.GetTempAllocator());
  }

  /** Daqui em diante ele passa por estes corpos, que continuam sólidos para todo o resto. Devolve os números deles. */
  atravessar(corpos: readonly JoltModulo.Body[]): ReadonlySet<number> {
    const { vazados, filtros: { corpo } } = this;
    if (corpos.length === vazados.size && corpos.every((c) => vazados.has(numeroDe(c)))) return vazados;
    corpo.Clear();
    for (const c of corpos) corpo.IgnoreBody(c.GetID());
    return (this.vazados = new Set(corpos.map(numeroDe)));
  }

  avancar(dt: number): void {
    this.sobra += Math.min(dt, 0.1);
    while (this.sobra >= PASSO) {
      this.sobra -= PASSO;
      this.passo();
    }
  }

  private passo(): void {
    const { c, v, filtros: f } = this;
    this.queda = this.noChao ? 0 : this.queda + GRAVIDADE * PASSO;
    v.Set(this.quer.vx, -this.queda, this.quer.vz);
    c.SetLinearVelocity(v);
    c.ExtendedUpdate(PASSO, this.gravidade, this.cfg, f.fase, f.camada, f.corpo, f.forma, this.mundo.jolt.GetTempAllocator());
    const p = c.GetPosition();
    this.antes = this.agora;
    this.agora = [p.GetX(), p.GetY(), p.GetZ()];
    this.anda.vx = (this.agora[0] - this.antes[0]) / PASSO;
    this.anda.vz = (this.agora[2] - this.antes[2]) / PASSO;
    this.noChao = c.IsSupported();
  }

  /** Onde os pés estão agora, entre os dois últimos passos. */
  get pos(): V3 {
    const u = this.sobra / PASSO;
    return soma(vezes(this.antes, 1 - u), vezes(this.agora, u));
  }

  destruir(): void {
    const { J } = this.mundo;
    this.c.Release();
    for (const o of [this.cfg, this.gravidade, this.v, this.p, ...Object.values(this.filtros)]) J.destroy(o);
  }
}
