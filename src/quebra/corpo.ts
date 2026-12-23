import { CAMADA, type Jolt, type JoltModulo } from '../fisica/jolt';
import { type Quat, type V3, girar } from '../fisica/matematica';
import { type Mundo, numeroDe } from '../fisica/mundo';
import type { Parte } from './reacoes';

const volume = (p: Parte): number =>
  p.tipo === 'caixa' ? 8 * p.meia[0] * p.meia[1] * p.meia[2] : p.tipo === 'bola' ? (4 / 3) * Math.PI * p.raio ** 3 : Math.PI * p.raio ** 2 * p.altura;

function formaDaParte(J: Jolt, p: Parte): JoltModulo.ConvexShapeSettings {
  if (p.tipo === 'bola') return new J.SphereShapeSettings(p.raio);
  if (p.tipo === 'cilindro') return new J.CylinderShapeSettings(p.altura / 2, p.raio, Math.min(0.01, p.raio / 2));
  const meia = new J.Vec3(...p.meia);
  const forma = new J.BoxShapeSettings(meia, Math.min(0.01, ...p.meia.map((m) => m / 2)));
  J.destroy(meia);
  return forma;
}

/** O pé do objeto, já inclinado por `giro`, e o que se solta dele. */
export interface Soltura {
  partes: readonly Parte[];
  massa: number;
  pe: V3;
  giro: Quat;
  /** Fino ou leve o bastante para atravessar o chão num passo só. */
  fino: boolean;
}

/**
 * Cria o corpo solto na pose em que o objeto estava. O corpo nasce sem giro: a inclinação já vai nas partes,
 * e quem desenha só precisa da pose dele para levar junto o que estava na tela.
 */
export function criarSolto(mundo: Mundo, { partes, massa, pe, giro, fino }: Soltura): JoltModulo.Body {
  const { J, corpos } = mundo;
  const composto = new J.StaticCompoundShapeSettings();
  const q = new J.Quat(...giro);
  for (const p of partes) {
    const forma = formaDaParte(J, p);
    forma.mDensity = (massa * p.peso) / volume(p);
    const em = new J.Vec3(...girar(giro, p.em));
    composto.AddShapeShapeSettings(em, q, forma, 0);
    J.destroy(em);
  }
  const feita = composto.Create();
  if (feita.HasError()) throw new Error(`forma recusada pela física: ${feita.GetError().c_str()}`);
  const pos = new J.RVec3(...pe);
  const reto = new J.Quat(0, 0, 0, 1);
  const c = new J.BodyCreationSettings(feita.Get(), pos, reto, J.EMotionType_Dynamic, CAMADA.arrancado);
  c.mOverrideMassProperties = J.EOverrideMassProperties_CalculateInertia;
  c.mMassPropertiesOverride.mMass = massa;
  c.mFriction = 0.65;
  c.mRestitution = 0.15;
  c.mLinearDamping = 0.05;
  // copa e planta são bolas só na conta: de verdade elas se amassam e arrastam no chão, sem rolar
  c.mAngularDamping = partes.some((p) => p.tipo === 'bola') ? 1.6 : 0.25;
  c.mMaxAngularVelocity = 18;
  if (fino) c.mMotionQuality = J.EMotionQuality_LinearCast;
  const corpo = corpos.CreateBody(c);
  corpos.AddBody(corpo.GetID(), J.EActivation_Activate);
  mundo.arrancados.add(numeroDe(corpo));
  // o resultado mora num lugar fixo da memória do Jolt: esvaziar já solta a forma, que passa a ser só do corpo
  feita.Clear();
  for (const o of [q, pos, reto, c, composto]) J.destroy(o);
  return corpo;
}

/** Prende o corpo solto num ponto do toco, como a casca que ainda segura a árvore enquanto ela cai. */
export function prenderNoToco(mundo: Mundo, solto: JoltModulo.Body, toco: JoltModulo.Body, em: V3): JoltModulo.TwoBodyConstraint {
  const { J } = mundo;
  const s = new J.PointConstraintSettings();
  const p = new J.RVec3(...em);
  s.mSpace = J.EConstraintSpace_WorldSpace;
  s.mPoint1 = p;
  s.mPoint2 = p;
  const laco = mundo.corpos.CreateConstraint(s, toco.GetID(), solto.GetID());
  mundo.sistema.AddConstraint(laco);
  J.destroy(s);
  J.destroy(p);
  return laco;
}
