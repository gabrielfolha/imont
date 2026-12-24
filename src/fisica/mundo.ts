import type { FichaCarro } from '../carros';
import type { MalhaFaixa } from '../mapa/malha';
import type { NomeObjeto, Objeto } from '../mapa/objetos';
import { CAMADA, CORPOS, type Jolt, type JoltModulo, criarInterface } from './jolt';
import { ChaoDosPneus } from './chao-pneu';
import { formaCarro } from './forma';
import { type Impacto, VELOCIDADE_DE_BATIDA } from './impacto';
import { Mira } from './mira';
import { type Quat, type V3, cruz, girar, ponto, soma, sub, tamanho, vezes } from './matematica';

/** O carro que se dirige encostou em alguma coisa neste passo. */
export interface Encosto {
  /** A coisa do mapa ou o outro carro. É o próprio objeto da lista de obstáculos. */
  objeto: Objeto;
  nome: NomeObjeto;
  /** Velocidade de aproximação, m/s. */
  velocidade: number;
  onde: V3;
}

/** A carroceria do carro que se dirige raspando no chão, na guia ou numa parede neste passo. */
export interface Raspao {
  /** Velocidade do ponto que arrasta, m/s. */
  velocidade: number;
  onde: V3;
}

/** O número de um corpo no Jolt. */
export const numeroDe = (corpo: JoltModulo.Body): number => corpo.GetID().GetIndexAndSequenceNumber();

/** Estes últimos lugares do mundo são do chão, dos carros e da gente: coisa do cenário que não coube fica só no desenho. */
const RESERVA = 1024;

/** O que a câmera pode deixar passar na frente dela. */
const FINOS: ReadonlySet<NomeObjeto> = new Set(['poste', 'placa', 'arvore', 'orelhao', 'cone', 'cavalete', 'saco', 'banco', 'grade', 'propaganda', 'mesa', 'cadeira', 'bandeirola', 'corrente']);

/** O retrovisor de fora de um carro tocou em alguma coisa. Ele cede: o carro não sente nada. */
export interface EspelhoTocado {
  movel: Movel;
  /** 0 é o esquerdo e 1 o direito. */
  lado: 0 | 1;
  /** Para onde foi empurrado: 1 para trás, -1 para a frente. */
  para: 1 | -1;
  /** Em quê, se é um carro ou uma coisa do mapa. */
  em: Objeto | null;
  /** Velocidade com que as duas coisas passavam uma pela outra, m/s. */
  velocidade: number;
}

/** Um corpo que se mexe, para a conta das batidas. */
export interface Movel {
  readonly objeto: Objeto;
  /** Quanto o ponto cede a um empurrão nessa direção, em 1/kg: a massa e o giro do corpo juntos. */
  cede(onde: V3, direcao: V3): number;
}

/** Quem mexe em corpos a cada passo da física, venha o passo de onde vier. */
export interface NoPasso {
  antes(dt: number): void;
  /** As batidas deste passo já estão em `impactos` e `juntos`. */
  depois(dt: number): void;
}

/** Chão, obstáculos e os contatos de tudo que anda. */
export class Mundo {
  readonly jolt: JoltModulo.JoltInterface;
  readonly sistema: JoltModulo.PhysicsSystem;
  readonly corpos: JoltModulo.BodyInterface;
  /** De quem são os encostos: o carro que o jogador dirige. */
  dirigido: Movel | null = null;
  /** Encostos do último passo. */
  encostos: Encosto[] = [];
  /** Batidas do último passo, de qualquer carro, no máximo uma para cada par. */
  impactos: Impacto[] = [];
  /** Retrovisores que encostaram em alguma coisa no último passo, também os que já estavam dobrados. */
  espelhos: EspelhoTocado[] = [];
  /** Carros que se tocam agora, também por meio do que caiu em cima dos dois: um não dorme sem o outro. */
  juntos: [Movel, Movel][] = [];
  /** Dois que passam um por dentro do outro: um não toca no outro, e continuam a tocar em todo o resto. */
  semContato: (a: Movel, b: Movel) => boolean = () => false;
  /** Carros em que alguma coisa solta ainda se mexe: ela os acordaria no passo seguinte. */
  readonly inquietos = new Set<Movel>();
  /** Onde o fundo ou o para-choque raspou no chão no último passo. */
  raspoes: Raspao[] = [];
  /** Gente derrubada e o que ela deixou cair: o carro bate neles e não sente. */
  readonly soltos = new Set<number>();
  /** O que se soltou do cenário e ainda está por aí: a câmera passa por ele. */
  readonly arrancados = new Set<number>();
  /** Por onde a câmera de quem anda a pé passa agora: a casca do prédio em que ele entrou. */
  vazados: ReadonlySet<number> = new Set();
  /** Olha um contato antes das contas do mundo: é por aqui que o cenário quebra. Verdadeiro quando não há mais o que anotar. */
  aoEncostar: ((a: JoltModulo.Body, b: JoltModulo.Body, m: JoltModulo.ContactManifold, ajustes: number) => boolean) | null = null;
  readonly noPasso = new Set<NoPasso>();
  private readonly objetos = new Map<number, Objeto>();
  /** O corpo parado de cada objeto do mapa. O muro furado tem um de cada lado do buraco. */
  private readonly parados = new Map<Objeto, JoltModulo.Body[]>();
  private readonly moveis = new Map<number, Movel>();
  private readonly formas = new Map<string, JoltModulo.Shape>();
  private readonly ouvinte: JoltModulo.ContactListenerJS;
  /** Segundos do passo que está em curso. */
  private dt = 0;
  private readonly mira: Mira;
  /** O chão que os pneus sentem; o Jolt cuida da carroceria. Um mapa que carrega aos pedaços põe aqui o chão dele. */
  chao: Pick<ChaoDosPneus, 'contatos'>;
  private raio: { fase: JoltModulo.BroadPhaseLayer; r: JoltModulo.RRayCast; cfg: JoltModulo.RayCastSettings; coletor: JoltModulo.CastRayClosestHitCollisionCollector; de: JoltModulo.RVec3; para: JoltModulo.Vec3; filtroFase: JoltModulo.BroadPhaseLayerFilter; filtroCamada: JoltModulo.ObjectLayerFilter; filtroCorpo: JoltModulo.BodyFilter; filtroForma: JoltModulo.ShapeFilter } | null = null;

  constructor(readonly J: Jolt, terreno: readonly MalhaFaixa[], objetos: Objeto[]) {
    this.jolt = criarInterface(J);
    this.sistema = this.jolt.GetPhysicsSystem();
    this.corpos = this.sistema.GetBodyInterface();
    if (terreno.length > 0) this.criarChao(terreno);
    for (const o of objetos) this.por(o);
    this.sistema.OptimizeBroadPhase();
    this.ouvinte = this.ouvirContatos();
    this.sistema.SetContactListener(this.ouvinte);
    this.mira = new Mira(this);
    this.chao = new ChaoDosPneus(terreno);
  }

  passo(dt: number): void {
    this.dt = dt;
    this.encostos = [];
    this.raspoes = [];
    this.impactos = [];
    this.espelhos = [];
    this.juntos = [];
    this.inquietos.clear();
    for (const q of this.noPasso) q.antes(dt);
    this.jolt.Step(dt, 1);
    for (const q of this.noPasso) q.depois(dt);
  }

  /** Passa a avisar dos contatos deste corpo. */
  seguir(corpo: JoltModulo.Body, movel: Movel): void {
    this.moveis.set(numeroDe(corpo), movel);
  }

  /** O carro que é este corpo; nada quando é do cenário, da gente ou do que se soltou. */
  movelDe(corpo: JoltModulo.Body): Movel | undefined {
    return this.moveis.get(numeroDe(corpo));
  }

  /** De que objeto do mapa é este corpo parado. */
  donoDe(corpo: JoltModulo.Body): Objeto | undefined {
    return this.objetos.get(numeroDe(corpo));
  }

  /** O corpo parado de um objeto do mapa, se ele ainda está lá. */
  corpoDe(o: Objeto): JoltModulo.Body | undefined {
    return this.parados.get(o)?.[0];
  }

  /** Tira do mundo o corpo parado de um objeto do mapa, se ele ainda está lá. */
  tirarObjeto(o: Objeto): void {
    for (const corpo of this.parados.get(o) ?? []) {
      this.objetos.delete(numeroDe(corpo));
      this.tirar(corpo);
    }
    this.parados.delete(o);
  }

  /** Tira o corpo do mundo para sempre e devolve a memória dele. */
  tirar(corpo: JoltModulo.Body): void {
    const id = corpo.GetID();
    this.moveis.delete(numeroDe(corpo));
    this.arrancados.delete(numeroDe(corpo));
    this.corpos.RemoveBody(id);
    this.corpos.DestroyBody(id);
  }

  /** A carroceria deste modelo. Carros iguais usam a mesma: montar cada uma leva uns 2 ms. */
  formaDe(ficha: FichaCarro, retrovisores?: V3[]): JoltModulo.Shape {
    if (retrovisores) return formaCarro(this.J, ficha, retrovisores);
    let f = this.formas.get(ficha.id);
    if (!f) this.formas.set(ficha.id, (f = formaCarro(this.J, ficha)));
    return f;
  }

  /** Quantos metros dá para ir de um ponto na direção (unitária) sem atravessar nada. O que está em `passa` (coisa fina, como poste e placa) não conta. */
  livre(de: V3, direcao: V3, ate: number, passa: ReadonlySet<NomeObjeto> = FINOS): number {
    return this.mira.livre(de, direcao, ate, (id) => {
      const o = this.objetos.get(id);
      return o ? passa.has(o.nome) : this.arrancados.has(id) || this.vazados.has(id);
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

  /** Põe um objeto parado no mundo, no lugar do corpo que ele tivesse. Com `como`, é outra forma que fica ali e continua sendo ele: o toco ainda é a árvore. Nulo se o mundo está cheio e ele não tinha corpo. */
  por(dono: Objeto, como: Objeto = dono): JoltModulo.Body | null {
    return this.porPedacos(dono, [como])[0] ?? null;
  }

  /** Leva para `pos` o corpo de um objeto que anda sozinho, como a folha de um portão de correr, e o deixa a prumo. */
  mudar(o: Objeto, pos: V3): void {
    o.pos = pos;
    const corpo = this.corpoDe(o);
    if (!corpo) return;
    const { J } = this;
    const [v, q] = [new J.RVec3(...pos), new J.Quat(...o.rot)];
    this.corpos.SetPositionAndRotation(corpo.GetID(), v, q, J.EActivation_DontActivate);
    J.destroy(v);
    J.destroy(q);
  }

  /** O que restou de um objeto, em quantos pedaços for, no lugar do corpo que ele tivesse: cada um continua sendo ele. Nenhum se o mundo está cheio e ele não tinha corpo. */
  porPedacos(dono: Objeto, pedacos: readonly Objeto[]): JoltModulo.Body[] {
    if (!this.parados.has(dono) && this.sistema.GetNumBodies() >= CORPOS - RESERVA) return [];
    this.tirarObjeto(dono);
    const corpos = pedacos.map((p) => this.fixar(dono, p));
    if (corpos.length > 0) this.parados.set(dono, corpos);
    return corpos;
  }

  private fixar(dono: Objeto, o: Objeto): JoltModulo.Body {
    const J = this.J;
    let forma: JoltModulo.Shape;
    if (o.forma.tipo === 'caixa') {
      const m = new J.Vec3(...o.forma.meia);
      forma = new J.BoxShape(m, Math.min(0.01, ...o.forma.meia));
      J.destroy(m);
    } else if (o.forma.tipo === 'cilindro') {
      forma = new J.CylinderShape(o.forma.altura / 2, o.forma.raio, Math.min(0.01, o.forma.raio / 2));
    } else {
      forma = this.formaDe(o.forma.ficha);
    }
    const corpo = this.corpoEstatico(forma, o.pos, o.rot, CAMADA.obstaculo, 0.3);
    this.objetos.set(numeroDe(corpo), dono);
    return corpo;
  }

  private ouvirContatos(): JoltModulo.ContactListenerJS {
    const J = this.J;
    const ouvinte = new J.ContactListenerJS();
    const anotar = (p1: number, p2: number, pm: number, ps: number) => {
      const c1 = J.wrapPointer(p1, J.Body);
      const c2 = J.wrapPointer(p2, J.Body);
      if (this.soltos.size && this.comSolto(c1, c2, ps)) return;
      const m = J.wrapPointer(pm, J.ContactManifold);
      if (this.aoEncostar?.(c1, c2, m, ps)) return;
      const [id1, id2] = [numeroDe(c1), numeroDe(c2)];
      const [m1, m2] = [this.moveis.get(id1), this.moveis.get(id2)];
      if (m1 && m2) this.juntos.push([m1, m2]);
      const p = meioDoContato(m);
      const [v1, v2] = [velocidadeEm(c1, p), velocidadeEm(c2, p)];
      const v = sub(v1, v2);
      const n = m.mWorldSpaceNormal;
      const normal: V3 = [n.GetX(), n.GetY(), n.GetZ()];
      const chega = ponto(v, normal);
      // o Jolt avisa a até 5 mm e já freia quem vem: só vale quando a folga acabou ou acaba neste passo. Sem esta
      // segunda conta, uma pancada que caísse nesses 5 mm só era vista no passo seguinte, quase parada
      const folga = -m.mPenetrationDepth;
      if (folga > 0.001 && chega * this.dt < folga) return;
      const [o1, o2] = [m1?.objeto ?? this.objetos.get(id1), m2?.objeto ?? this.objetos.get(id2)];
      if (!o1 || !o2) {
        // carro parado noutra quadra, coisa solta caída na grama: não é ele que está raspando
        const dele = m1 ?? m2;
        if (dele && dele === this.dirigido) this.raspoes.push({ velocidade: tamanho(v), onde: p });
        return;
      }
      const outro = this.dirigido === null ? null : m1 === this.dirigido ? o2 : m2 === this.dirigido ? o1 : null;
      if (outro) this.encostos.push({ objeto: outro, nome: outro.nome, velocidade: Math.abs(chega), onde: p });
      if (chega > VELOCIDADE_DE_BATIDA) this.bater([m1, o1, v1], [m2, o2, v2], p, normal, chega);
    };
    ouvinte.OnContactValidate = (p1, p2, base, pr) => {
      const [c1, c2] = [J.wrapPointer(p1, J.Body), J.wrapPointer(p2, J.Body)];
      const [m1, m2] = [c1, c2].map((c) => this.moveis.get(c.GetID().GetIndexAndSequenceNumber()));
      if ((!m1 && !m2) || [c1, c2].some((c) => c.GetObjectLayer() === CAMADA.chao)) return J.ValidateResult_AcceptAllContactsForThisBodyPair;
      if (m1 && m2 && this.semContato(m1, m2)) return J.ValidateResult_RejectAllContactsForThisBodyPair;
      const r = J.wrapPointer(pr, J.CollideShapeResult);
      const [e1, e2] = [m1 ? espelhoDe(c1, r.mSubShapeID1) : 0, m2 ? espelhoDe(c2, r.mSubShapeID2) : 0];
      if (!e1 && !e2) return J.ValidateResult_AcceptContact;
      if (r.mPenetrationDepth > 0) {
        const [b, q] = [J.wrapPointer(base, J.RVec3), r.mContactPointOn1];
        const onde: V3 = [b.GetX() + q.GetX(), b.GetY() + q.GetY(), b.GetZ() + q.GetZ()];
        const v = sub(velocidadeEm(c2, onde), velocidadeEm(c1, onde));
        const objetos = [c1, c2].map((c, i) => [m1, m2][i]?.objeto ?? this.objetos.get(c.GetID().GetIndexAndSequenceNumber()) ?? null);
        if (e1) this.tocarEspelho(m1!, c1, e1, objetos[1]!, v);
        if (e2) this.tocarEspelho(m2!, c2, e2, objetos[0]!, vezes(v, -1));
      }
      // recusado aqui, o contato nem chega à conta das forças
      return J.ValidateResult_RejectContact;
    };
    ouvinte.OnContactAdded = anotar;
    ouvinte.OnContactPersisted = anotar;
    ouvinte.OnContactRemoved = () => undefined;
    return ouvinte;
  }

  /** `v` é a velocidade do que encostou, vista do carro: é ela que diz para que lado o espelho vai. */
  private tocarEspelho(movel: Movel, corpo: JoltModulo.Body, espelho: number, em: Objeto | null, v: V3): void {
    const q = corpo.GetRotation();
    const frente = girar([q.GetX(), q.GetY(), q.GetZ(), q.GetW()], [0, 0, 1]);
    const passa = ponto(v, frente);
    // encostando de lado, sem passar, ele vai para trás, que é para onde dobra mais fácil
    this.espelhos.push({ movel, lado: espelho === 1 ? 0 : 1, para: passa > 0.03 ? -1 : 1, em, velocidade: tamanho(v) });
  }

  /** Batida em alguma coisa solta: a lataria escorrega e o carro segue como se nada fosse. */
  private comSolto(c1: JoltModulo.Body, c2: JoltModulo.Body, ps: number): boolean {
    const [s1, s2] = [c1, c2].map((c) => this.soltos.has(numeroDe(c)));
    if (!s1 && !s2) return false;
    const carro = s1 ? c2 : c1;
    if (carro.IsStatic()) return true;
    const cfg = this.J.wrapPointer(ps, this.J.ContactSettings);
    cfg.mCombinedFriction = 0.12;
    if (s1) cfg.mInvMassScale2 = cfg.mInvInertiaScale2 = 0;
    else cfg.mInvMassScale1 = cfg.mInvInertiaScale1 = 0;
    return true;
  }

  /** Anota a batida ou, se este par já bateu neste passo com outra parte da carroceria, fica com a mais forte. */
  private bater([m1, o1, v1]: Lado, [m2, o2, v2]: Lado, onde: V3, normal: V3, velocidade: number): void {
    // o casco de baixo, a cabine e os espelhos avisam cada um por si
    const i = this.impactos.findIndex((b) => (b.quem === o1 && b.em === o2) || (b.quem === o2 && b.em === o1));
    if (i >= 0 && this.impactos[i]!.velocidade >= velocidade) return;
    const cede = (m1?.cede(onde, normal) ?? 0) + (m2?.cede(onde, normal) ?? 0);
    if (cede === 0) return;
    const primeiro = m1 !== undefined && (m2 === undefined || tamanho(v1) >= tamanho(v2));
    const batida: Impacto = {
      quem: primeiro ? o1 : o2, em: primeiro ? o2 : o1, onde, direcao: primeiro ? normal : vezes(normal, -1),
      velocidade, impulso: velocidade / cede, energia: velocidade ** 2 / (2 * cede),
    };
    if (i >= 0) this.impactos[i] = batida;
    else this.impactos.push(batida);
  }

  destruir(): void {
    for (const f of this.formas.values()) f.Release();
    this.J.destroy(this.jolt);
    this.J.destroy(this.ouvinte);
    this.mira.destruir();
    if (this.raio) for (const o of Object.values(this.raio)) this.J.destroy(o);
  }
}

type Lado = readonly [movel: Movel | undefined, objeto: Objeto, velocidade: V3];

/** Que retrovisor é esta parte da carroceria: 1 o esquerdo, 2 o direito e 0 nenhum. */
const espelhoDe = (c: JoltModulo.Body, parte: JoltModulo.SubShapeID): number => c.GetShape().GetSubShapeUserData(parte);

/** Velocidade de um ponto do corpo, m/s. */
function velocidadeEm(c: JoltModulo.Body, p: V3): V3 {
  if (c.IsStatic()) return [0, 0, 0];
  const m = c.GetCenterOfMassPosition();
  const braco = sub(p, [m.GetX(), m.GetY(), m.GetZ()]);
  const w = c.GetAngularVelocity();
  const giro = cruz([w.GetX(), w.GetY(), w.GetZ()], braco);
  const l = c.GetLinearVelocity();
  return soma([l.GetX(), l.GetY(), l.GetZ()], giro);
}

/** Meio de tudo que encosta: um para-choque inteiro contra o outro bate no centro, e não num canto. */
function meioDoContato(m: JoltModulo.ContactManifold): V3 {
  const n = m.mRelativeContactPointsOn1.size();
  let p: V3 = [0, 0, 0];
  for (let i = 0; i < n; i++) {
    const c = m.GetWorldSpaceContactPointOn1(i);
    p = soma(p, [c.GetX(), c.GetY(), c.GetZ()]);
  }
  return vezes(p, 1 / n);
}
