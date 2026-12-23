import type { MalhaFaixa } from '../mapa/terreno';
import type { NomeObjeto, Objeto } from '../mapa/objetos';
import { CAMADA, type Jolt, type JoltModulo, criarInterface } from './jolt';
import { ChaoDosPneus } from './chao-pneu';
import { formaCarro } from './forma';
import { Mira } from './mira';
import { type Quat, type V3, cruz, ponto, soma, sub, tamanho } from './matematica';

/** O carro encostou em alguma coisa neste passo. */
export interface Encosto {
  /** Posição do objeto na lista do mapa. */
  indice: number;
  nome: NomeObjeto;
  /** Velocidade de aproximação, m/s. */
  velocidade: number;
  onde: V3;
}

/** A carroceria raspando no chão neste passo. */
export interface Raspao {
  /** Velocidade do ponto que arrasta, m/s. */
  velocidade: number;
  onde: V3;
}

/** O que a câmera pode deixar passar na frente dela. */
const FINOS: ReadonlySet<NomeObjeto> = new Set(['poste', 'placa', 'arvore']);

/** Mundo parado: chão e obstáculos. */
export class Mundo {
  readonly jolt: JoltModulo.JoltInterface;
  readonly sistema: JoltModulo.PhysicsSystem;
  readonly corpos: JoltModulo.BodyInterface;
  /** Encostos do último passo. */
  encostos: Encosto[] = [];
  /** Onde o fundo ou o para-choque raspou no chão no último passo. */
  raspoes: Raspao[] = [];
  /** Gente derrubada e o que ela deixou cair: o carro bate neles e não sente. */
  readonly soltos = new Set<number>();
  private objetos = new Map<number, { indice: number; nome: NomeObjeto }>();
  private readonly ouvinte: JoltModulo.ContactListenerJS;
  private readonly mira: Mira;
  /** O chão que os pneus sentem; o Jolt cuida da carroceria. */
  readonly chao: ChaoDosPneus;

  constructor(readonly J: Jolt, terreno: MalhaFaixa[], objetos: Objeto[]) {
    this.jolt = criarInterface(J);
    this.sistema = this.jolt.GetPhysicsSystem();
    this.corpos = this.sistema.GetBodyInterface();
    this.criarChao(terreno);
    objetos.forEach((o, i) => this.criarObjeto(o, i));
    this.sistema.OptimizeBroadPhase();
    this.ouvinte = this.ouvirContatos();
    this.sistema.SetContactListener(this.ouvinte);
    this.mira = new Mira(this);
    this.chao = new ChaoDosPneus(terreno);
  }

  passo(dt: number): void {
    this.encostos = [];
    this.raspoes = [];
    this.jolt.Step(dt, 1);
  }

  /** Quantos metros dá para ir de um ponto na direção (unitária) sem atravessar nada. O que está em `passa` (coisa fina, como poste e placa) não conta. */
  livre(de: V3, direcao: V3, ate: number, passa: ReadonlySet<NomeObjeto> = FINOS): number {
    return this.mira.livre(de, direcao, ate, (id) => {
      const o = this.objetos.get(id);
      return !!o && passa.has(o.nome);
    });
  }

  corpoEstatico(forma: JoltModulo.Shape, pos: V3, rot: Quat, camada: number, atrito: number): number {
    const J = this.J;
    const p = new J.RVec3(...pos);
    const q = new J.Quat(...rot);
    const c = new J.BodyCreationSettings(forma, p, q, J.EMotionType_Static, camada);
    c.mFriction = atrito;
    c.mRestitution = 0;
    const id = this.corpos.CreateAndAddBody(c, J.EActivation_DontActivate).GetIndexAndSequenceNumber();
    J.destroy(c);
    J.destroy(p);
    J.destroy(q);
    return id;
  }

  private criarChao(terreno: MalhaFaixa[]): void {
    const J = this.J;
    const lista = new J.TriangleList();
    const v = [new J.Vec3(), new J.Vec3(), new J.Vec3()] as const;
    for (const f of terreno) {
      for (let i = 0; i < f.indices.length; i += 3) {
        for (let k = 0; k < 3; k++) {
          const n = f.indices[i + k]! * 3;
          v[k]!.Set(f.posicoes[n]!, f.posicoes[n + 1]!, f.posicoes[n + 2]!);
        }
        const t = new J.Triangle(v[0], v[1], v[2]);
        lista.push_back(t);
        J.destroy(t);
      }
    }
    const cfg = new J.MeshShapeSettings(lista);
    const forma = cfg.Create().Get();
    this.corpoEstatico(forma, [0, 0, 0], [0, 0, 0, 1], CAMADA.chao, 0.6);
    // sem isto cada mapa trocado deixaria a malha inteira na memória do Jolt
    J.destroy(cfg);
    J.destroy(lista);
    v.forEach((x) => J.destroy(x));
  }

  private criarObjeto(o: Objeto, indice: number): void {
    const J = this.J;
    let forma: JoltModulo.Shape;
    if (o.forma.tipo === 'caixa') {
      const m = new J.Vec3(...o.forma.meia);
      forma = new J.BoxShape(m, Math.min(0.01, ...o.forma.meia));
      J.destroy(m);
    } else if (o.forma.tipo === 'cilindro') {
      forma = new J.CylinderShape(o.forma.altura / 2, o.forma.raio, Math.min(0.01, o.forma.raio / 2));
    } else {
      forma = formaCarro(J, o.forma.ficha);
    }
    const id = this.corpoEstatico(forma, o.pos, o.rot, CAMADA.obstaculo, 0.3);
    this.objetos.set(id, { indice, nome: o.nome });
  }

  private ouvirContatos(): JoltModulo.ContactListenerJS {
    const J = this.J;
    const ouvinte = new J.ContactListenerJS();
    const anotar = (p1: number, p2: number, pm: number, ps: number) => {
      const c1 = J.wrapPointer(p1, J.Body);
      const c2 = J.wrapPointer(p2, J.Body);
      if (this.soltos.size && this.comSolto(c1, c2, ps)) return;
      const alvo1 = this.objetos.get(c1.GetID().GetIndexAndSequenceNumber());
      const alvo = alvo1 ?? this.objetos.get(c2.GetID().GetIndexAndSequenceNumber());
      const m = J.wrapPointer(pm, J.ContactManifold);
      // o Jolt avisa antes de encostar de verdade; só vale quando a folga acabou
      if (m.mPenetrationDepth < -0.001) return;
      const carro = c1.IsStatic() ? c2 : c1;
      const onde = m.GetWorldSpaceContactPointOn1(0);
      const p: V3 = [onde.GetX(), onde.GetY(), onde.GetZ()];
      const c = carro.GetCenterOfMassPosition();
      const w = carro.GetAngularVelocity();
      const l = carro.GetLinearVelocity();
      const v = soma([l.GetX(), l.GetY(), l.GetZ()], cruz([w.GetX(), w.GetY(), w.GetZ()], sub(p, [c.GetX(), c.GetY(), c.GetZ()])));
      const n = m.mWorldSpaceNormal;
      if (!alvo) {
        this.raspoes.push({ velocidade: tamanho(v), onde: p });
        return;
      }
      this.encostos.push({
        ...alvo,
        velocidade: Math.abs(ponto(v, [n.GetX(), n.GetY(), n.GetZ()])),
        onde: p,
      });
    };
    ouvinte.OnContactValidate = () => J.ValidateResult_AcceptAllContactsForThisBodyPair;
    ouvinte.OnContactAdded = anotar;
    ouvinte.OnContactPersisted = anotar;
    ouvinte.OnContactRemoved = () => undefined;
    return ouvinte;
  }

  /** Batida em alguma coisa solta: a lataria escorrega e o carro segue como se nada fosse. */
  private comSolto(c1: JoltModulo.Body, c2: JoltModulo.Body, ps: number): boolean {
    const [s1, s2] = [c1, c2].map((c) => this.soltos.has(c.GetID().GetIndexAndSequenceNumber()));
    if (!s1 && !s2) return false;
    const carro = s1 ? c2 : c1;
    if (carro.IsStatic()) return true;
    const cfg = this.J.wrapPointer(ps, this.J.ContactSettings);
    cfg.mCombinedFriction = 0.12;
    if (s1) cfg.mInvMassScale2 = cfg.mInvInertiaScale2 = 0;
    else cfg.mInvMassScale1 = cfg.mInvInertiaScale1 = 0;
    return true;
  }

  destruir(): void {
    this.J.destroy(this.jolt);
    this.J.destroy(this.ouvinte);
    this.mira.destruir();
  }
}
