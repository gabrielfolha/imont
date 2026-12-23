import type { MalhaFaixa } from '../mapa/terreno';
import type { NomeObjeto, Objeto } from '../mapa/objetos';
import { CAMADA, type Jolt, type JoltModulo, criarInterface } from './jolt';
import { formaCarro } from './forma';
import { type Quat, type V3, cruz, ponto, soma, sub, tamanho, vezes } from './matematica';

/** O carro encostou em alguma coisa neste passo. */
export interface Encosto {
  /** Posição do objeto na lista do mapa. */
  indice: number;
  nome: NomeObjeto;
  /** Velocidade de aproximação, m/s. */
  velocidade: number;
  onde: V3;
}

/** Um ponto em que o pneu toca o chão. A normal aponta do chão para o pneu. */
export interface ContatoPneu {
  normal: V3;
  onde: V3;
  profundidade: number;
}

/** Mundo parado (chão e obstáculos) e consulta de contato dos pneus. */
export class Mundo {
  readonly jolt: JoltModulo.JoltInterface;
  readonly sistema: JoltModulo.PhysicsSystem;
  readonly corpos: JoltModulo.BodyInterface;
  /** Encostos do último passo. */
  encostos: Encosto[] = [];
  private objetos = new Map<number, { indice: number; nome: NomeObjeto }>();
  private readonly ouvinte: JoltModulo.ContactListenerJS;
  private readonly consulta: ConsultaPneu;

  constructor(readonly J: Jolt, terreno: MalhaFaixa[], objetos: Objeto[]) {
    this.jolt = criarInterface(J);
    this.sistema = this.jolt.GetPhysicsSystem();
    this.corpos = this.sistema.GetBodyInterface();
    if (terreno.length > 0) this.criarChao(terreno);
    objetos.forEach((o, i) => this.criarObjeto(o, i));
    this.sistema.OptimizeBroadPhase();
    this.ouvinte = this.ouvirContatos();
    this.sistema.SetContactListener(this.ouvinte);
    this.consulta = new ConsultaPneu(J, this.sistema);
  }

  passo(dt: number): void {
    this.encostos = [];
    this.jolt.Step(dt, 1);
  }

  contatosPneu(forma: JoltModulo.Shape, centro: V3, rot: Quat, eixo: V3): ContatoPneu[] {
    return this.consulta.contatos(forma, centro, rot, eixo);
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

  /** Tira do mundo um corpo posto por `porMalha` e devolve a memória dele. */
  tirar(corpo: JoltModulo.Body): void {
    const id = corpo.GetID();
    this.corpos.RemoveBody(id);
    this.corpos.DestroyBody(id);
  }

  /** Altura do chão embaixo de (x, z), olhando de `topo` para baixo por até `alcance` metros. Nulo se não há chão ali. */
  alturaAbaixo(x: number, topo: number, z: number, alcance = 60): number | null {
    return this.consulta.abaixo(x, topo, z, alcance);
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
    const anotar = (p1: number, p2: number, pm: number) => {
      const c1 = J.wrapPointer(p1, J.Body);
      const c2 = J.wrapPointer(p2, J.Body);
      const alvo1 = this.objetos.get(c1.GetID().GetIndexAndSequenceNumber());
      const alvo = alvo1 ?? this.objetos.get(c2.GetID().GetIndexAndSequenceNumber());
      if (!alvo) return;
      const m = J.wrapPointer(pm, J.ContactManifold);
      // o Jolt avisa antes de encostar de verdade; só vale quando a folga acabou
      if (m.mPenetrationDepth < -0.001) return;
      const carro = alvo1 ? c2 : c1;
      const onde = m.GetWorldSpaceContactPointOn1(0);
      const p: V3 = [onde.GetX(), onde.GetY(), onde.GetZ()];
      const c = carro.GetCenterOfMassPosition();
      const w = carro.GetAngularVelocity();
      const l = carro.GetLinearVelocity();
      const v = soma([l.GetX(), l.GetY(), l.GetZ()], cruz([w.GetX(), w.GetY(), w.GetZ()], sub(p, [c.GetX(), c.GetY(), c.GetZ()])));
      const n = m.mWorldSpaceNormal;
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
    this.consulta.destruir();
  }
}

/** Pergunta ao Jolt onde o cilindro do pneu entra no chão. Objetos reaproveitados a cada passo. */
class ConsultaPneu {
  private readonly pos;
  private readonly rot;
  private readonly escala;
  private readonly base;
  private readonly cfg;
  private readonly coletor;
  private readonly fase;
  private readonly filtroFase;
  private readonly filtroCamada;
  private readonly filtroCorpo;
  private readonly filtroForma;
  private readonly busca;
  private raio: { r: JoltModulo.RRayCast; cfg: JoltModulo.RayCastSettings; coletor: JoltModulo.CastRayClosestHitCollisionCollector; de: JoltModulo.RVec3; para: JoltModulo.Vec3 } | null = null;

  constructor(private readonly J: Jolt, sistema: JoltModulo.PhysicsSystem) {
    this.pos = new J.RVec3(0, 0, 0);
    this.rot = new J.Quat(0, 0, 0, 1);
    this.escala = new J.Vec3(1, 1, 1);
    this.base = new J.RVec3(0, 0, 0);
    this.cfg = new J.CollideShapeSettings();
    this.coletor = new J.CollideShapeAllHitCollisionCollector();
    this.fase = new J.BroadPhaseLayer(CAMADA.chao);
    this.filtroFase = new J.SpecifiedBroadPhaseLayerFilter(this.fase);
    this.filtroCamada = new J.SpecifiedObjectLayerFilter(CAMADA.chao);
    this.filtroCorpo = new J.BodyFilter();
    this.filtroForma = new J.ShapeFilter();
    this.busca = sistema.GetNarrowPhaseQueryNoLock();
  }

  contatos(forma: JoltModulo.Shape, centro: V3, rot: Quat, eixo: V3): ContatoPneu[] {
    this.pos.Set(...centro);
    this.rot.Set(...rot);
    this.coletor.Reset();
    const mat = this.J.RMat44.prototype.sRotationTranslation(this.rot, this.pos);
    this.busca.CollideShapeWithInternalEdgeRemoval(
      forma, this.escala, mat, this.cfg, this.base, this.coletor,
      this.filtroFase, this.filtroCamada, this.filtroCorpo, this.filtroForma,
    );
    const hits = this.coletor.mHits;
    const saida: ContatoPneu[] = [];
    for (let i = 0, n = hits.size(); i < n; i++) {
      const h = hits.at(i);
      const a = h.mPenetrationAxis;
      const eixoSaida: V3 = [-a.GetX(), -a.GetY(), -a.GetZ()];
      const t = tamanho(eixoSaida);
      if (t < 1e-9 || h.mPenetrationDepth <= 0) continue;
      const normal = vezes(eixoSaida, 1 / t);
      const p = h.mContactPointOn2;
      let onde: V3 = [p.GetX(), p.GetY(), p.GetZ()];
      // banda de rodagem: o apoio fica no meio da largura do pneu, senão ele pula de um lado para o outro
      if (Math.abs(ponto(normal, eixo)) < 0.6) {
        const lado = (onde[0] - centro[0]) * eixo[0] + (onde[1] - centro[1]) * eixo[1] + (onde[2] - centro[2]) * eixo[2];
        onde = [onde[0] - eixo[0] * lado, onde[1] - eixo[1] * lado, onde[2] - eixo[2] * lado];
      }
      const profundidade = h.mPenetrationDepth;
      const igual = saida.find((s) => ponto(s.normal, normal) > 0.9995);
      if (!igual) saida.push({ normal, onde, profundidade });
      else if (profundidade > igual.profundidade) Object.assign(igual, { normal, onde, profundidade });
    }
    return saida;
  }

  /** Raio para baixo, só contra o chão. */
  abaixo(x: number, topo: number, z: number, alcance: number): number | null {
    const J = this.J;
    this.raio ??= { r: new J.RRayCast(), cfg: new J.RayCastSettings(), coletor: new J.CastRayClosestHitCollisionCollector(), de: new J.RVec3(0, 0, 0), para: new J.Vec3(0, 0, 0) };
    const { r, cfg, coletor, de, para } = this.raio;
    de.Set(x, topo, z);
    para.Set(0, -alcance, 0);
    r.mOrigin = de;
    r.mDirection = para;
    coletor.Reset();
    this.busca.CastRay(r, cfg, coletor, this.filtroFase, this.filtroCamada, this.filtroCorpo, this.filtroForma);
    return coletor.HadHit() ? topo - coletor.mHit.mFraction * alcance : null;
  }

  destruir(): void {
    if (this.raio) for (const o of Object.values(this.raio)) this.J.destroy(o);
    for (const o of [this.pos, this.rot, this.escala, this.base, this.cfg, this.coletor, this.filtroFase, this.filtroCamada, this.filtroCorpo, this.filtroForma, this.fase]) {
      this.J.destroy(o);
    }
  }
}
