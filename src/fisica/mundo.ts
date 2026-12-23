import type { MalhaFaixa } from '../mapa/malha';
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

/** De que objeto do mapa é um corpo parado. */
export interface Dono {
  indice: number;
  nome: NomeObjeto;
}

/** A carroceria raspando no chão neste passo. */
export interface Raspao {
  /** Velocidade do ponto que arrasta, m/s. */
  velocidade: number;
  onde: V3;
}

/** O número de um corpo no Jolt. */
export const numeroDe = (corpo: JoltModulo.Body): number => corpo.GetID().GetIndexAndSequenceNumber();
/** O que a câmera pode deixar passar na frente dela. */
const FINOS: ReadonlySet<NomeObjeto> = new Set(['poste', 'placa', 'arvore', 'orelhao', 'cone', 'cavalete', 'saco', 'banco', 'grade']);

/** Mundo parado: chão e obstáculos. */
export class Mundo {
  readonly jolt: JoltModulo.JoltInterface;
  readonly sistema: JoltModulo.PhysicsSystem;
  readonly corpos: JoltModulo.BodyInterface;
  /** Encostos do último passo. */
  encostos: Encosto[] = [];
  /** Onde o fundo ou o para-choque raspou no chão no último passo. */
  raspoes: Raspao[] = [];
  /** Olha um contato antes do mundo: é por aqui que o cenário quebra. Verdadeiro quando não há mais o que anotar. */
  aoEncostar: ((a: JoltModulo.Body, b: JoltModulo.Body, m: JoltModulo.ContactManifold, ajustes: number) => boolean) | null = null;
  private objetos = new Map<number, Dono>();
  /** O corpo parado de cada objeto, pela posição dele na lista do mapa. */
  private readonly parados = new Map<number, JoltModulo.Body>();
  /** O que se soltou do cenário e ainda está por aí: a câmera passa por ele. */
  readonly soltos = new Set<number>();
  private readonly ouvinte: JoltModulo.ContactListenerJS;
  private readonly mira: Mira;
  /** O chão que os pneus sentem; o Jolt cuida da carroceria. Um mapa que carrega aos pedaços põe aqui o chão dele. */
  chao: Pick<ChaoDosPneus, 'contatos'>;
  private raio: { fase: JoltModulo.BroadPhaseLayer; r: JoltModulo.RRayCast; cfg: JoltModulo.RayCastSettings; coletor: JoltModulo.CastRayClosestHitCollisionCollector; de: JoltModulo.RVec3; para: JoltModulo.Vec3; filtroFase: JoltModulo.BroadPhaseLayerFilter; filtroCamada: JoltModulo.ObjectLayerFilter; filtroCorpo: JoltModulo.BodyFilter; filtroForma: JoltModulo.ShapeFilter } | null = null;

  constructor(readonly J: Jolt, terreno: readonly MalhaFaixa[], objetos: Objeto[]) {
    this.jolt = criarInterface(J);
    this.sistema = this.jolt.GetPhysicsSystem();
    this.corpos = this.sistema.GetBodyInterface();
    if (terreno.length > 0) this.criarChao(terreno);
    objetos.forEach((o, i) => this.por(o, i));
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

  /** Quantos metros dá para ir de um ponto na direção (unitária) sem atravessar nada. Coisa fina, como poste e placa, não conta. */
  livre(de: V3, direcao: V3, ate: number): number {
    return this.mira.livre(de, direcao, ate, (id) => {
      const o = this.objetos.get(id);
      return o ? FINOS.has(o.nome) : this.soltos.has(id);
    });
  }

  corpoEstatico(forma: JoltModulo.Shape, pos: V3, rot: Quat, camada: number, atrito: number): JoltModulo.Body {
    const J = this.J;
    const p = new J.RVec3(...pos);
    const q = new J.Quat(...rot);
    const c = new J.BodyCreationSettings(forma, p, q, J.EMotionType_Static, camada);
    c.mFriction = atrito;
    c.mRestitution = 0;
    const corpo = this.corpos.CreateBody(c);
    this.corpos.AddBody(corpo.GetID(), J.EActivation_DontActivate);
    J.destroy(c);
    J.destroy(p);
    J.destroy(q);
    return corpo;
  }

  /** Tira do mundo o corpo parado de um objeto do mapa, se ele ainda está lá. */
  tirarObjeto(indice: number): void {
    const corpo = this.parados.get(indice);
    if (!corpo) return;
    this.objetos.delete(numeroDe(corpo));
    this.parados.delete(indice);
    this.tirar(corpo);
  }

  /** O corpo parado do objeto dessa posição da lista. */
  corpoDe(indice: number): JoltModulo.Body | undefined {
    return this.parados.get(indice);
  }

  /** De que objeto do mapa é este corpo; nada quando é do chão, do carro ou do que já se soltou. */
  donoDe(corpo: JoltModulo.Body): Dono | undefined {
    return this.objetos.get(numeroDe(corpo));
  }

  /**
   * Põe no mundo uma malha parada (chão ou obstáculo) que pode sair depois: é assim que o mapa carrega aos pedaços.
   * Os números vão direto para a memória do Jolt, sem uma chamada por triângulo.
   */
  porMalha(posicoes: Float32Array, indices: Uint32Array, origem: V3, camada: number, atrito: number): JoltModulo.Body {
    const J = this.J;
    const cfg = new J.MeshShapeSettings();
    const vertices = cfg.mTriangleVertices;
    vertices.resize(posicoes.length / 3);
    J.HEAPF32.set(posicoes, J.getPointer(vertices.at(0)) >> 2);
    const triangulos = cfg.mIndexedTriangles;
    const n = indices.length / 3;
    triangulos.resize(n);
    if (n > 0) {
      const inicio = J.getPointer(triangulos.at(0)) >> 2;
      const passo = n > 1 ? (J.getPointer(triangulos.at(1)) >> 2) - inicio : 5;
      for (let i = 0; i < n; i++) {
        const k = inicio + i * passo;
        J.HEAPU32[k] = indices[i * 3]!;
        J.HEAPU32[k + 1] = indices[i * 3 + 1]!;
        J.HEAPU32[k + 2] = indices[i * 3 + 2]!;
        J.HEAPU32[k + 3] = 0;
        J.HEAPU32[k + 4] = 0;
      }
    }
    const feita = cfg.Create();
    if (feita.HasError()) throw new Error(`malha recusada pela física: ${feita.GetError().c_str()}`);
    const forma = feita.Get();
    const p = new J.RVec3(...origem);
    const q = new J.Quat(0, 0, 0, 1);
    const c = new J.BodyCreationSettings(forma, p, q, J.EMotionType_Static, camada);
    c.mFriction = atrito;
    c.mRestitution = 0;
    const corpo = this.corpos.CreateBody(c);
    this.corpos.AddBody(corpo.GetID(), J.EActivation_DontActivate);
    // quem segura a forma daqui para a frente é o corpo: tirar o corpo devolve a memória dela
    for (const o of [c, p, q, feita, cfg]) J.destroy(o);
    return corpo;
  }

  /** Tira um corpo do mundo e devolve a memória dele. */
  tirar(corpo: JoltModulo.Body): void {
    const id = corpo.GetID();
    this.soltos.delete(numeroDe(corpo));
    this.corpos.RemoveBody(id);
    this.corpos.DestroyBody(id);
  }

  /** Altura do chão embaixo de (x, z), olhando de `topo` para baixo por até `alcance` metros. Nulo se não há chão ali. */
  alturaAbaixo(x: number, topo: number, z: number, alcance = 60): number | null {
    const J = this.J;
    if (!this.raio) {
      const fase = new J.BroadPhaseLayer(CAMADA.chao);
      this.raio = {
        r: new J.RRayCast(), cfg: new J.RayCastSettings(), coletor: new J.CastRayClosestHitCollisionCollector(), de: new J.RVec3(0, 0, 0), para: new J.Vec3(0, 0, 0),
        fase, filtroFase: new J.SpecifiedBroadPhaseLayerFilter(fase), filtroCamada: new J.SpecifiedObjectLayerFilter(CAMADA.chao), filtroCorpo: new J.BodyFilter(), filtroForma: new J.ShapeFilter(),
      };
    }
    const { r, cfg, coletor, de, para, filtroFase, filtroCamada, filtroCorpo, filtroForma } = this.raio;
    de.Set(x, topo, z);
    para.Set(0, -alcance, 0);
    r.mOrigin = de;
    r.mDirection = para;
    coletor.Reset();
    this.sistema.GetNarrowPhaseQueryNoLock().CastRay(r, cfg, coletor, filtroFase, filtroCamada, filtroCorpo, filtroForma);
    return coletor.HadHit() ? topo - coletor.mHit.mFraction * alcance : null;
  }

  private criarChao(terreno: readonly MalhaFaixa[]): void {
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

  /** Põe um objeto parado no mundo, no lugar do que estivesse com o mesmo `indice`, que é a identidade dele nos encostos. */
  por(o: Objeto, indice: number): JoltModulo.Body {
    const J = this.J;
    this.tirarObjeto(indice);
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
    const corpo = this.corpoEstatico(forma, o.pos, o.rot, CAMADA.obstaculo, 0.3);
    this.objetos.set(numeroDe(corpo), { indice, nome: o.nome });
    this.parados.set(indice, corpo);
    return corpo;
  }

  private ouvirContatos(): JoltModulo.ContactListenerJS {
    const J = this.J;
    const ouvinte = new J.ContactListenerJS();
    const anotar = (p1: number, p2: number, pm: number, ps: number) => {
      const c1 = J.wrapPointer(p1, J.Body);
      const c2 = J.wrapPointer(p2, J.Body);
      const m = J.wrapPointer(pm, J.ContactManifold);
      if (this.aoEncostar?.(c1, c2, m, ps)) return;
      const alvo = this.donoDe(c1) ?? this.donoDe(c2);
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

  destruir(): void {
    this.J.destroy(this.jolt);
    this.J.destroy(this.ouvinte);
    this.mira.destruir();
    if (this.raio) for (const o of Object.values(this.raio)) this.J.destroy(o);
  }
}
