import type { FichaCarro } from '../carros';
import type { MalhaFaixa } from '../mapa/terreno';
import type { NomeObjeto, Objeto } from '../mapa/objetos';
import { CAMADA, type Jolt, type JoltModulo, criarInterface } from './jolt';
import { ChaoDosPneus } from './chao-pneu';
import { formaCarro } from './forma';
import { type Impacto, VELOCIDADE_DE_BATIDA } from './impacto';
import { Mira } from './mira';
import { type Quat, type V3, cruz, ponto, soma, sub, tamanho, vezes } from './matematica';

/** O carro que se dirige encostou em alguma coisa neste passo. */
export interface Encosto {
  /** A coisa do mapa ou o outro carro. É o próprio objeto da lista de obstáculos. */
  objeto: Objeto;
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

/** Um corpo que se mexe, para a conta das batidas. */
export interface Movel {
  readonly objeto: Objeto;
  /** Quanto o ponto cede a um empurrão nessa direção, em 1/kg: a massa e o giro do corpo juntos. */
  cede(onde: V3, direcao: V3): number;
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
  /** Carros que se tocam agora: um não dorme sem o outro. */
  juntos: [Movel, Movel][] = [];
  /** Onde o fundo ou o para-choque raspou no chão no último passo. */
  raspoes: Raspao[] = [];
  private readonly objetos = new Map<number, Objeto>();
  private readonly moveis = new Map<number, Movel>();
  private readonly formas = new Map<string, JoltModulo.Shape>();
  private readonly ouvinte: JoltModulo.ContactListenerJS;
  private readonly mira: Mira;
  /** O chão que os pneus sentem; o Jolt cuida da carroceria. */
  readonly chao: ChaoDosPneus;

  constructor(readonly J: Jolt, terreno: MalhaFaixa[], objetos: Objeto[]) {
    this.jolt = criarInterface(J);
    this.sistema = this.jolt.GetPhysicsSystem();
    this.corpos = this.sistema.GetBodyInterface();
    this.criarChao(terreno);
    for (const o of objetos) this.criarObjeto(o);
    this.sistema.OptimizeBroadPhase();
    this.ouvinte = this.ouvirContatos();
    this.sistema.SetContactListener(this.ouvinte);
    this.mira = new Mira(this);
    this.chao = new ChaoDosPneus(terreno);
  }

  passo(dt: number): void {
    this.encostos = [];
    this.raspoes = [];
    this.impactos = [];
    this.juntos = [];
    this.jolt.Step(dt, 1);
  }

  /** Passa a avisar dos contatos deste corpo. */
  seguir(corpo: JoltModulo.Body, movel: Movel): void {
    this.moveis.set(corpo.GetID().GetIndexAndSequenceNumber(), movel);
  }

  /** Tira o corpo do mundo para sempre. */
  tirar(corpo: JoltModulo.Body): void {
    const id = corpo.GetID();
    this.moveis.delete(id.GetIndexAndSequenceNumber());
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

  /** Quantos metros dá para ir de um ponto na direção (unitária) sem atravessar nada. Coisa fina, como poste e placa, não conta. */
  livre(de: V3, direcao: V3, ate: number): number {
    return this.mira.livre(de, direcao, ate, (id) => {
      const o = this.objetos.get(id);
      return !!o && FINOS.has(o.nome);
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

  private criarObjeto(o: Objeto): void {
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
    const id = this.corpoEstatico(forma, o.pos, o.rot, CAMADA.obstaculo, 0.3);
    this.objetos.set(id, o);
  }

  private ouvirContatos(): JoltModulo.ContactListenerJS {
    const J = this.J;
    const ouvinte = new J.ContactListenerJS();
    const anotar = (p1: number, p2: number, pm: number) => {
      const c1 = J.wrapPointer(p1, J.Body);
      const c2 = J.wrapPointer(p2, J.Body);
      const [id1, id2] = [c1.GetID().GetIndexAndSequenceNumber(), c2.GetID().GetIndexAndSequenceNumber()];
      const [m1, m2] = [this.moveis.get(id1), this.moveis.get(id2)];
      if (m1 && m2) this.juntos.push([m1, m2]);
      const m = J.wrapPointer(pm, J.ContactManifold);
      // o Jolt avisa antes de encostar de verdade; só vale quando a folga acabou
      if (m.mPenetrationDepth < -0.001) return;
      const p = meioDoContato(m);
      const [v1, v2] = [velocidadeEm(c1, p), velocidadeEm(c2, p)];
      const v = sub(v1, v2);
      const [o1, o2] = [m1?.objeto ?? this.objetos.get(id1), m2?.objeto ?? this.objetos.get(id2)];
      if (!o1 || !o2) {
        this.raspoes.push({ velocidade: tamanho(v), onde: p });
        return;
      }
      const n = m.mWorldSpaceNormal;
      const normal: V3 = [n.GetX(), n.GetY(), n.GetZ()];
      const chega = ponto(v, normal);
      const outro = this.dirigido === null ? null : m1 === this.dirigido ? o2 : m2 === this.dirigido ? o1 : null;
      if (outro) this.encostos.push({ objeto: outro, nome: outro.nome, velocidade: Math.abs(chega), onde: p });
      if (chega > VELOCIDADE_DE_BATIDA) this.bater([m1, o1, v1], [m2, o2, v2], p, normal, chega);
    };
    ouvinte.OnContactValidate = () => J.ValidateResult_AcceptAllContactsForThisBodyPair;
    ouvinte.OnContactAdded = anotar;
    ouvinte.OnContactPersisted = anotar;
    ouvinte.OnContactRemoved = () => undefined;
    return ouvinte;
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
  }
}

type Lado = readonly [movel: Movel | undefined, objeto: Objeto, velocidade: V3];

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
