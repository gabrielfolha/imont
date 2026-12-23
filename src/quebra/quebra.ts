import type { JoltModulo } from '../fisica/jolt';
import { type Quat, type V3, cruz, deEixos, emVolta, girar, juntar, limitar, misturarQuat, noLugar, ponto, soma, somaVezes, sub, tamanho, unitario, vezes } from '../fisica/matematica';
import { type Movel, type Mundo, numeroDe } from '../fisica/mundo';
import { type Objeto, SEM_GIRO } from '../mapa/objetos';
import { type Buraco, aparar, atravessa, planejarBuraco } from './buraco';
import { criarSolto, prenderNoToco } from './corpo';
import { type Desfecho, type Efeito, type Golpe, decidir, forcaDoPico } from './impacto';
import { type Materia, type Parte, type Reacao, caco, energiaParaSoltar, reacaoDe } from './reacoes';

export interface Pose {
  pos: V3;
  rot: Quat;
}

/** Uma batida no cenário, com o que o som, o desenho e a lataria do carro precisam saber. */
export interface Impacto {
  /** O objeto do mapa em que bateram. */
  objeto: Objeto;
  materia: Materia;
  /** `baque` é o que já estava solto batendo em alguma coisa. */
  efeito: Efeito | 'baque';
  /** Onde bateu e para onde foi o golpe, no mundo. */
  onde: V3;
  direcao: V3;
  /** Velocidade da batida, em m/s, força de pico, em N, e energia que quem bateu perdeu, em J. */
  velocidade: number;
  forca: number;
  energia: number;
  /** Quanto da base do objeto já foi vencido, de 0 a 1. */
  cedido: number;
  /** O carro que bateu, e a batida nas medidas dele: o ponto da lataria e o lado para onde ela é empurrada. Nulos se não foi um carro. */
  quem: Objeto | null;
  noCarro: { onde: V3; para: V3 } | null;
  /** O que se abriu, quando foi um muro. */
  rombo?: Rombo;
}

/** Um buraco no muro e o que caiu dele. */
export interface Rombo {
  buraco: Buraco;
  /** Os muros da mesma frente que ele atravessa. */
  muros: readonly Objeto[];
  /** Cada pedaço inteiro com o painel do plano que ele era; os tijolos soltos não têm. */
  cacos: readonly { painel: number | null; mexido: Mexido }[];
}

/** Um objeto do mapa que alguém já tirou do sossego. */
export interface Mexido {
  readonly objeto: Objeto;
  readonly reacao: Reacao;
  /** Onde ele toca o chão: a origem do desenho e do corpo solto. */
  readonly pe: V3;
  /** Quanto da base já foi vencido, de 0 a 1. */
  cedido: number;
  /** Para onde está inclinado e quanto, em rad, enquanto ainda está preso; depois, como estava ao soltar. */
  tombo: readonly [x: number, z: number];
  solto: JoltModulo.Body | null;
  /** Poses do corpo solto nos dois últimos passos. */
  antes: Pose;
  agora: Pose;
  parado: boolean;
  /** Já não está em lugar nenhum: deu lugar a outro. */
  sumiu: boolean;
  /** Os buracos de um muro, do mais velho para o mais novo. Ele mesmo nunca se solta. */
  readonly rombos: readonly Rombo[];
}

/** Já não está inteiro no lugar: caiu ou tem um buraco. */
export const foiAbaixo = (m: Mexido | undefined): boolean => !!m && (m.solto !== null || m.sumiu || m.rombos.length > 0);

interface Interno extends Mexido {
  pe: V3;
  readonly rombos: Rombo[];
  /** O que continua em pé de um muro furado. */
  emPe: Objeto[] | null;
  laco: JoltModulo.TwoBodyConstraint | null;
  /** Enquanto cai em pé, para que lado vai. */
  queda: { eixo: V3; desde: number; embalo: number } | null;
  soltoEm: number;
  /** Há quanto tempo não sai de `ancora`, em s. */
  calma: number;
  ancora: Pose;
  /** Antes desta hora outro baque dele não conta. */
  silencio: number;
  empurradoPor: { quem: JoltModulo.Body; hora: number } | null;
  /** Os carros em que ele encostou neste passo. */
  em: JoltModulo.Body[];
}

interface Batida {
  objeto: Objeto;
  golpe: Golpe;
  desfecho: Desfecho;
  batedor: JoltModulo.Body;
  carro: Movel | undefined;
  /** O ponto da batida na face do objeto e na de quem bateu. */
  onde: V3;
  noBatedor: V3;
  direcao: V3;
}

const CIMA: V3 = [0, 1, 0];
const G = 9.81;
/** Batida mais fraca que isto, em m/s, não faz barulho nem marca. */
const BATIDA_FRACA = 0.25;
const BAQUE_FRACO = 0.7;
/** Encostar de novo antes disto, em s, e mais fraco, não é outra batida. */
const MESMA_BATIDA = 0.6;
/** Tempo empurrando com a força da base até ela soltar, em s. */
const TEMPO_EMPURRANDO = 0.7;
/** Coisas leves soltas ao mesmo tempo: passou disto, a mais antiga que já parou some. */
const MAXIMO_LEVES = 64;
/** Inclinação, em rad, em que a casca arrebenta e o tronco cai solto. */
const ARREBENTA = 1.15;
const TEMPO_DE_QUEDA = 4;
/**
 * Em cima do carro ele treme com as molas e nunca dorme na física. O que vale é quanto saiu do lugar: menos que
 * isto, em metros e em rad, por este tempo, em s, já conta como parado.
 */
const NO_LUGAR = { anda: 0.01, gira: 0.02 };
const TEMPO_PARADO = 0.5;
/** Tijolo de oito furos: meio comprimento, meia altura e meia largura; e quanto pesa o metro cúbico de parede rebocada. */
const TIJOLO: V3 = [0.145, 0.095, 0.07];
const PESO_DO_TIJOLO = 3.6;
const DENSIDADE_DO_MURO = 1150;
/** O que cai de um muro nunca sai mais devagar que isto, em m/s: senão os pedaços ficariam em pé, um em cima do outro. */
const EMPURRA_O_MURO = 1.5;
/** Caído tantos metros abaixo de onde estava, não há mais chão embaixo. */
const ABISMO = 60;

const plano = (v: V3): V3 => {
  const t = Math.hypot(v[0], v[2]);
  return t > 1e-6 ? [v[0] / t, 0, v[2] / t] : [0, 0, 1];
};
const lerV3 = (v: { GetX(): number; GetY(): number; GetZ(): number }): V3 => [v.GetX(), v.GetY(), v.GetZ()];
const lerQuat = (q: JoltModulo.Quat): Quat => [q.GetX(), q.GetY(), q.GetZ(), q.GetW()];

/** Onde o objeto toca o chão. */
export function peDe(o: Objeto): V3 {
  if (o.forma.tipo === 'carro') return o.pos;
  const meia = o.forma.tipo === 'caixa' ? o.forma.meia[1] : o.forma.altura / 2;
  return sub(o.pos, girar(o.rot, [0, meia, 0]));
}

/** O giro de quem pende `tombo` radianos para um lado. */
export function giroDoTombo([x, z]: readonly [number, number]): Quat {
  const a = Math.hypot(x, z);
  return a < 1e-6 ? SEM_GIRO : emVolta(cruz(CIMA, [x / a, 0, z / a]), a);
}

/** Número entre -1 e 1 que é sempre o mesmo para a mesma coisa, no mesmo lugar. */
const sorte = ([x, , z]: V3, n: number): number => {
  const s = Math.sin(x * 12.9898 + z * 78.233 + n * 37.719) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
};

/**
 * O cenário que se derruba. Ninguém é registrado: o objeto só passa a existir aqui quando alguma coisa bate nele
 * de verdade, então um mapa pode ter quantos quiser, e trocar os pedaços dele à vontade. Só depende do mundo: serve
 * à missão e ao passeio, e qualquer carro derruba.
 */
export class Quebra {
  /** Objetos já tortos, trincados ou soltos. */
  readonly mexidos = new Map<Objeto, Mexido>();
  /** Muda sempre que um obstáculo sai do lugar, cai ou volta. */
  versao = 0;
  private readonly ouvintes = new Set<(i: Impacto) => void>();
  private readonly aoRepor = new Set<(objetos: readonly Objeto[]) => void>();
  private readonly soltos = new Map<number, Interno>();
  private ativos: Interno[] = [];
  /** Os que encostaram em algum carro neste passo. */
  private readonly noCarro = new Set<Interno>();
  private batidas: Batida[] = [];
  private avisos: Impacto[] = [];
  /** Quando cada objeto que não cedeu avisou pela última vez, e com que velocidade. */
  private readonly avisou = new Map<Objeto, { hora: number; velocidade: number }>();
  private relogio = 0;
  private dt = 1 / 240;
  /** Até que altura do mapa há tijolo no muro que passa por ali, quando só quem desenha sabe; nulo onde não há muro. */
  cheioEm: ((x: number, z: number) => number | null) | null = null;
  private readonly vetor: JoltModulo.Vec3;
  private readonly lugar: JoltModulo.RVec3;
  private readonly rotacao: JoltModulo.Quat;

  /** `chao` dá a altura do piso, no andar de `y`; onde não há nenhum, menos infinito. */
  constructor(readonly mundo: Mundo, private readonly chao: (x: number, z: number, y?: number) => number) {
    const { J } = mundo;
    this.vetor = new J.Vec3(0, 0, 0);
    this.lugar = new J.RVec3(0, 0, 0);
    this.rotacao = new J.Quat(0, 0, 0, 1);
    mundo.aoEncostar = (a, b, m, ajustes) => this.encostou(a, b, m, ajustes);
  }

  /** Avisa de cada batida, já fora da conta da física. Devolve como parar de ouvir. */
  ouvir(fn: (i: Impacto) => void): () => void {
    this.ouvintes.add(fn);
    return () => this.ouvintes.delete(fn);
  }

  /** Avisa quando tudo volta ao lugar de origem, com quem tinha saído. */
  ouvirReposicao(fn: (objetos: readonly Objeto[]) => void): () => void {
    this.aoRepor.add(fn);
    return () => this.aoRepor.delete(fn);
  }

  /** Depois de cada passo da física: solta o que quebrou e acompanha o que está caindo. */
  passo(dt: number): void {
    this.dt = dt;
    this.relogio += dt;
    if (this.batidas.length > 0) {
      const batidas = this.batidas;
      this.batidas = [];
      for (const b of batidas) this.resolver(b);
    }
    if (this.ativos.length > 0) this.acompanhar();
    if (this.noCarro.size > 0) this.adormecer();
    if (this.avisos.length === 0) return;
    const avisos = this.avisos;
    this.avisos = [];
    for (const i of avisos) for (const fn of this.ouvintes) fn(i);
  }

  /** O que sobrou de um objeto como obstáculo: ele mesmo, o toco e o que ficou caído. */
  resta(o: Objeto): Objeto[] {
    const m = this.mexidos.get(o);
    if (m?.sumiu) return [];
    if (m && m.rombos.length > 0) return [...(m as Interno).emPe!, ...m.rombos.flatMap((r) => r.cacos).filter(({ painel, mexido: c }) => painel !== null && c.solto && c.parado).flatMap(({ mexido: c }) => c.reacao.corpo.map((p) => deitado(c.objeto, p, c)))];
    if (!m?.solto) return [o];
    const toco = this.tocoDe(m);
    return [...(toco ? [toco] : []), ...(m.parado ? m.reacao.corpo.map((p) => deitado(o, p, m)) : [])];
  }

  /** Põe tudo de volta no lugar. */
  repor(): void {
    this.consertar([...this.mexidos.keys()]);
    this.batidas = [];
    this.avisos = [];
    this.avisou.clear();
  }

  /** Põe estes de volta no lugar, inteiros. Quem ninguém tirou de lá continua como está. */
  consertar(objetos: readonly Objeto[]): void {
    for (const o of objetos) {
      if (!this.mexidos.has(o)) continue;
      this.esquecer(o);
      this.mundo.por(o);
    }
    // o que só levou uma marca nunca saiu do lugar, e também volta a ser novo
    for (const fn of this.aoRepor) fn(objetos);
  }

  /** Leva para `pos` uma coisa que anda sozinha, como a folha de um portão de correr. O que a batida fez nela vai junto; só o tombo se desfaz, que o trilho a endireita. */
  mudar(o: Objeto, pos: V3): void {
    const m = this.mexidos.get(o) as Interno | undefined;
    if (m?.solto) return;
    this.mundo.mudar(o, pos);
    if (!m) return;
    m.pe = peDe(o);
    m.tombo = [0, 0];
    m.antes = m.agora = m.ancora = { pos: m.pe, rot: SEM_GIRO };
  }

  /** Larga um objeto do jeito que está, porque o pedaço do mapa em que ele ficava saiu de perto. */
  esquecer(o: Objeto): void {
    this.avisou.delete(o);
    const m = this.mexidos.get(o) as Interno | undefined;
    if (!m) return;
    this.sumirCom(m);
    for (const r of m.rombos) for (const c of r.cacos) this.sumirCom(c.mexido as Interno);
    this.mundo.tirarObjeto(o);
    this.mexidos.delete(o);
    this.versao++;
  }

  destruir(): void {
    this.mundo.aoEncostar = null;
    for (const o of [this.vetor, this.lugar, this.rotacao]) this.mundo.J.destroy(o);
  }

  // ---- durante o passo da física: aqui só se mede e se anota

  private encostou(a: JoltModulo.Body, b: JoltModulo.Body, m: JoltModulo.ContactManifold, ajustes: number): boolean {
    const [sa, sb] = [this.soltos.get(numeroDe(a)), this.soltos.get(numeroDe(b))];
    const da = sa ? undefined : this.mundo.donoDe(a);
    const db = sb || da ? undefined : this.mundo.donoDe(b);
    const dono = da ?? db;
    const solto = sa ?? sb;
    // gente não derruba nada
    if (!solto && !(dono && this.mundo.movelDe(da ? b : a))) return false;
    // o que está preso entre o carro e outra coisa bate com o peso do carro
    const carro = solto && this.empurrando(solto);
    if (dono && !this.mexidos.get(dono)?.solto && this.golpear(dono, carro ?? (da ? b : a), !!da, m, ajustes, !!solto)) return true;
    if (sa && sb) {
      // numa pilha o empurrão passa de um para o outro
      const e = this.empurrando(sa) ? sa.empurradoPor : this.empurrando(sb) ? sb.empurradoPor : null;
      sa.empurradoPor = sb.empurradoPor = e;
    } else if (solto && !dono) {
      const corpo = sa ? b : a;
      const movel = this.mundo.movelDe(corpo);
      if (movel) {
        solto.empurradoPor = { quem: corpo, hora: this.relogio };
        for (const c of solto.em) {
          const outro = this.mundo.movelDe(c);
          if (outro && outro !== movel) this.mundo.juntos.push([outro, movel]);
        }
        if (!solto.parado) this.mundo.inquietos.add(movel);
        solto.em.push(corpo);
        this.noCarro.add(solto);
      }
    }
    if (sa) this.baque(sa, b, m);
    if (sb) this.baque(sb, a, m);
    return !!sa || !!sb;
  }

  /** O carro que está empurrando o que já se soltou, se ele encostou agora há pouco. */
  private empurrando({ empurradoPor: e }: Interno): JoltModulo.Body | null {
    return e && this.relogio - e.hora < 3 * this.dt ? e.quem : null;
  }

  /** Alguma coisa andando encostou num objeto inteiro, ou há outra solta no meio dos dois. Verdadeiro quando ele não segura quem bateu. */
  private golpear(objeto: Objeto, batedor: JoltModulo.Body, segundo: boolean, m: JoltModulo.ContactManifold, ajustes: number, noMeio: boolean): boolean {
    const { mundo } = this;
    const marcar = () => (mundo.J.wrapPointer(ajustes, mundo.J.ContactSettings).mIsSensor = true);
    const ja = this.batidas.find((x) => x.objeto === objeto);
    if (ja?.desfecho.efeito === 'solta') return marcar();
    // a normal do Jolt vai do primeiro corpo para o segundo; aqui ela vai de quem bate para o objeto
    const n = vezes(lerV3(m.mWorldSpaceNormal), segundo ? -1 : 1);
    const origem = lerV3(m.mBaseOffset);
    const meioDe = (pontos: JoltModulo.ContactPoints): V3 => {
      let meio = origem;
      const quantos = pontos.size();
      for (let i = 0; i < quantos; i++) meio = somaVezes(meio, lerV3(pontos.at(i)), 1 / quantos);
      return meio;
    };
    // em velocidade os dois já entraram um no outro alguns centímetros: cada lado tem o seu ponto
    const [noBatedor, onde] = (segundo ? [m.mRelativeContactPointsOn2, m.mRelativeContactPointsOn1] : [m.mRelativeContactPointsOn1, m.mRelativeContactPointsOn2]).map(meioDe) as [V3, V3];
    const braco = sub(noBatedor, lerV3(batedor.GetCenterOfMassPosition()));
    const chegada = ponto(soma(lerV3(batedor.GetLinearVelocity()), cruz(lerV3(batedor.GetAngularVelocity()), braco)), n);
    if (-m.mPenetrationDepth > Math.max(0, chegada) * this.dt + 0.001) return false;
    const mexido = this.mexidos.get(objeto);
    const reacao = mexido?.reacao ?? reacaoDe(objeto);
    // a suspensão empurra o carro para cima com o peso dele: sem descontar, sobraria uma tonelada de lado
    const peso = G / batedor.GetMotionProperties().GetInverseMass();
    const empurrao = Math.max(0, ponto(somaVezes(lerV3(batedor.GetAccumulatedForce()), CIMA, -peso), n));
    const empurra = empurrao > reacao.forca && reacao.curso < Infinity;
    if (chegada < 0.002 && !empurra) return false;
    const golpe: Golpe = { massa: this.massaNoPonto(batedor, braco, n), velocidade: Math.max(0, chegada), empurrao };
    const desfecho = decidir(golpe, reacao, mexido?.cedido ?? 0);
    if (desfecho.efeito !== 'solta' && empurra) {
      const cedido = reacao.base === 'apoiada' ? 1 : Math.min(1, (mexido?.cedido ?? 0) + (this.dt * golpe.empurrao) / reacao.forca / TEMPO_EMPURRANDO);
      Object.assign(desfecho, { efeito: cedido === 1 ? 'solta' : 'cede', cedido, carro: golpe.velocidade, objeto: golpe.velocidade, perdida: 0, naBase: 0 });
    } else if (desfecho.efeito !== 'solta' && (chegada < BATIDA_FRACA || (noMeio && desfecho.efeito !== 'cede'))) return false;
    // depressa, várias peças da lataria chegam no mesmo passo e em qualquer ordem: vale a mais forte, não a primeira
    // (o assoalho raspando no pé do poste escondia a pancada do para-choque, e o poste parava o carro a seco)
    if (ja) {
      if ((desfecho.cedido - ja.desfecho.cedido || golpe.velocidade - ja.golpe.velocidade) <= 0) return false;
      this.batidas.splice(this.batidas.indexOf(ja), 1);
    }
    const carro = noMeio ? undefined : mundo.movelDe(batedor);
    this.batidas.push({ objeto, golpe, desfecho, batedor, carro, onde, noBatedor, direcao: n });
    if (desfecho.efeito !== 'solta') return false;
    marcar();
    // quem não segura o carro não passa pelas contas do mundo: a batida entra na lista dele por aqui
    if (carro) mundo.impactos.push({ quem: carro.objeto, em: objeto, onde, direcao: n, velocidade: golpe.velocidade, impulso: golpe.massa * (golpe.velocidade - desfecho.carro), energia: desfecho.perdida });
    if (carro && carro === mundo.dirigido) mundo.encostos.push({ objeto, nome: objeto.nome, velocidade: chegada, onde });
    return true;
  }

  /** Quanto do corpo empurra naquele ponto e direção, em kg. */
  private massaNoPonto(corpo: JoltModulo.Body, braco: V3, n: V3): number {
    const giro = cruz(braco, n);
    this.vetor.Set(...giro);
    const dw = lerV3(corpo.GetInverseInertia().Multiply3x3(this.vetor));
    return 1 / (corpo.GetMotionProperties().GetInverseMass() + ponto(n, cruz(dw, braco)));
  }

  /** O que já está solto bateu em alguma coisa. */
  private baque(m: Interno, outro: JoltModulo.Body, manifold: JoltModulo.ContactManifold): void {
    const corpo = m.solto!;
    if (m.parado && tamanho(sub(lerV3(corpo.GetPosition()), m.agora.pos)) > 0.004) this.acordar(m);
    if (this.relogio < m.silencio) return;
    const onde = lerV3(manifold.GetWorldSpaceContactPointOn1(0));
    const n = lerV3(manifold.mWorldSpaceNormal);
    const veloz = (c: JoltModulo.Body): V3 => (c.IsStatic() ? [0, 0, 0] : soma(lerV3(c.GetLinearVelocity()), cruz(lerV3(c.GetAngularVelocity()), sub(onde, lerV3(c.GetCenterOfMassPosition())))));
    const v = sub(veloz(corpo), veloz(outro));
    const velocidade = Math.abs(ponto(v, n));
    if (velocidade < BAQUE_FRACO) return;
    m.silencio = this.relogio + 0.12;
    const { massa, materia } = m.reacao;
    const energia = (massa * velocidade ** 2) / 2;
    const carro = this.mundo.movelDe(outro);
    const direcao = unitario(v);
    this.avisos.push({
      objeto: m.objeto, materia, efeito: 'baque', onde, direcao, velocidade, energia, cedido: 1,
      forca: (massa * velocidade) / 0.03, quem: carro?.objeto ?? null, noCarro: carro ? noCarro(outro, onde, direcao) : null,
    });
    // o que cai em cima ou volta quicando também marca a lataria
    if (carro) this.mundo.impactos.push({ quem: carro.objeto, em: m.objeto, onde, direcao: vezes(direcao, -1), velocidade, impulso: massa * velocidade, energia });
  }

  // ---- depois do passo

  private resolver(b: Batida): void {
    const { objeto, golpe, desfecho: d, batedor, carro, onde, direcao } = b;
    const mexe = d.efeito === 'cede' || d.efeito === 'solta';
    const m = mexe ? this.mexer(objeto) : (this.mexidos.get(objeto) as Interno | undefined);
    const reacao = m?.reacao ?? reacaoDe(objeto);
    let rombo: Rombo | undefined;
    if (m && mexe) {
      const para = this.ladoDaQueda(batedor, direcao);
      if (reacao.inclina > 0) {
        const mais = reacao.inclina * (d.cedido - m.cedido);
        const [x, z] = [m.tombo[0] + para[0] * mais, m.tombo[1] + para[2] * mais];
        const k = Math.min(1, reacao.inclina / Math.max(1e-6, Math.hypot(x, z)));
        // de uma vez só ela nem chega a dobrar inteira: o resto quem faz é a queda
        if (d.efeito === 'cede') m.tombo = [x * k, z * k];
      }
      m.cedido = d.cedido;
      if (d.efeito === 'solta') {
        if (reacao.jeito === 'abre') rombo = this.abrir(m, b);
        else this.soltar(m, para, d.objeto);
        this.frear(b);
      }
      else if (reacao.inclina > 0) this.inclinar(m);
    }
    if (golpe.velocidade < BATIDA_FRACA && d.efeito !== 'solta') return;
    // o carro balança na suspensão e encosta de novo: é a mesma batida
    const antes = this.avisou.get(objeto);
    if (d.efeito !== 'solta' && antes && this.relogio - antes.hora < MESMA_BATIDA && golpe.velocidade < antes.velocidade) return;
    this.avisou.set(objeto, { hora: this.relogio, velocidade: golpe.velocidade });
    this.avisos.push({
      objeto, materia: reacao.materia, efeito: d.efeito, onde, direcao, velocidade: golpe.velocidade,
      forca: forcaDoPico(golpe, reacao, d), energia: d.perdida, cedido: d.cedido, quem: carro?.objeto ?? null, noCarro: carro ? noCarro(batedor, b.noBatedor, vezes(direcao, -1)) : null,
      ...(rombo && { rombo }),
    });
  }

  private mexer(objeto: Objeto): Interno {
    const ja = this.mexidos.get(objeto);
    if (ja) return ja as Interno;
    const pe = peDe(objeto);
    const m = this.novo(objeto, reacaoDe(objeto), pe);
    this.mexidos.set(objeto, m);
    return m;
  }

  private novo(objeto: Objeto, reacao: Reacao, pe: V3): Interno {
    const pose: Pose = { pos: pe, rot: SEM_GIRO };
    return { objeto, reacao, pe, cedido: 0, tombo: [0, 0], solto: null, antes: pose, agora: pose, parado: true, sumiu: false, rombos: [], emPe: null, laco: null, queda: null, soltoEm: 0, calma: 0, ancora: pose, silencio: 0, empurradoPor: null, em: [] };
  }

  /** Cai para longe de quem bateu, puxado para o rumo em que ele vinha. */
  private ladoDaQueda(batedor: JoltModulo.Body, direcao: V3): V3 {
    const v = lerV3(batedor.GetLinearVelocity());
    const n = plano(direcao);
    return Math.hypot(v[0], v[2]) < 0.3 || ponto(plano(v), n) < 0 ? n : plano(soma(n, vezes(plano(v), 0.6)));
  }

  /** O corpo parado acompanha o que entortou. */
  private inclinar(m: Interno): void {
    const corpo = this.mundo.corpoDe(m.objeto);
    if (!corpo) return;
    const giro = giroDoTombo(m.tombo);
    this.lugar.Set(...soma(m.pe, girar(giro, sub(m.objeto.pos, m.pe))));
    this.rotacao.Set(...juntar(giro, m.objeto.rot));
    this.mundo.corpos.SetPositionAndRotation(corpo.GetID(), this.lugar, this.rotacao, this.mundo.J.EActivation_DontActivate);
  }

  /** Dá corpo próprio ao que se soltou, na pose em que estava. */
  private encorpar(m: Interno): JoltModulo.Body {
    const { reacao: r, pe, objeto } = m;
    const corpo = criarSolto(this.mundo, { partes: r.corpo, massa: r.massa, pe, giro: juntar(giroDoTombo(m.tombo), objeto.rot), fino: r.massa < 60 });
    m.solto = corpo;
    m.parado = false;
    m.soltoEm = this.relogio;
    m.antes = m.agora = { pos: pe, rot: SEM_GIRO };
    this.soltos.set(numeroDe(corpo), m);
    this.ativos.push(m);
    return corpo;
  }

  /** O objeto sai do lugar para o lado `para`, a `velocidade` m/s. */
  private soltar(m: Interno, para: V3, velocidade: number): void {
    const { mundo } = this;
    const { reacao: r, pe, objeto } = m;
    mundo.tirarObjeto(objeto);
    const corpo = this.encorpar(m);
    const eixo = cruz(CIMA, para);
    const toco = this.tocoDe(m);
    const [s1, s2, s3] = [sorte(pe, 0), sorte(pe, 1), sorte(pe, 2)];
    let v = vezes(para, velocidade);
    // preso no toco, quem derruba é o peso; solto, a batida já joga a copa para a frente
    const embalo = toco ? 0.3 : limitar(velocidade * 0.34, 0.7, r.jeito === 'entorta' ? 4.5 : 3.4);
    let w: V3 = vezes(eixo, embalo);
    if (toco) {
      const em = soma(pe, [0, r.toco, 0]);
      const resto = mundo.por(objeto, toco);
      if (resto) m.laco = prenderNoToco(mundo, corpo, resto, em);
      v = cruz(w, sub(lerV3(corpo.GetCenterOfMassPosition()), em));
    } else if (r.jeito === 'voa') {
      v = somaVezes(v, CIMA, velocidade * (0.14 + 0.05 * s1));
      w = soma(vezes(eixo, velocidade * 0.8), [s2 * velocidade * 0.5, s3 * velocidade * 0.6, s1 * velocidade * 0.5]);
    }
    this.empurrar(corpo, v, w);
    if (r.jeito !== 'voa') m.queda = { eixo, desde: this.relogio, embalo };
    this.versao++;
    this.limparSobra();
  }

  /**
   * O muro cai só onde o carro passa. O que sobra dele continua parado, dos dois lados, e pode levar outra batida; o
   * que cai vira pedaços soltos: inteiros em cima e dos lados, tijolo por tijolo na frente do para-choque.
   */
  private abrir(m: Interno, { batedor, carro, onde, direcao, desfecho: d }: Batida): Rombo {
    const { mundo } = this;
    const { objeto } = m;
    const dele = (carro ?? mundo.movelDe(batedor))?.objeto.forma;
    const de = lerV3(batedor.GetCenterOfMassPosition());
    const antes = somaVezes(onde, plano(direcao), -0.5);
    const piso = this.chao(antes[0], antes[2], de[1]);
    const linha = objeto.linha ?? [];
    const buraco = planejarBuraco(objeto, linha, {
      de, onde, rumo: lerV3(batedor.GetLinearVelocity()), normal: direcao, largura: dele?.tipo === 'carro' ? dele.ficha.largura : 1.8,
    }, Number.isFinite(piso) ? piso : m.pe[1], this.cheioEm ?? undefined);
    const { ao, para: [px, pz], paineis } = buraco;
    const para: V3 = [px, 0, pz];

    const muros = [objeto, ...linha.filter((o) => o !== objeto && o.nome === objeto.nome && atravessa(buraco, o))];
    for (const o of muros) {
      const vizinho = this.mexer(o);
      vizinho.emPe = (vizinho.emPe ?? [o]).flatMap((p) => aparar(p, buraco));
      vizinho.cedido = 0;
      mundo.porPedacos(o, vizinho.emPe);
    }

    const cacos: { painel: number | null; mexido: Interno }[] = [];
    const cair = (painel: number | null, pe: V3, meia: V3, rot: Quat, materia: Materia, massa: number, v: V3, w: V3) => {
      const c = this.novo({ nome: objeto.nome, forma: { tipo: 'caixa', meia }, pos: soma(pe, [0, meia[1], 0]), rot, reacao: caco(materia, massa, meia) }, caco(materia, massa, meia), pe);
      this.empurrar(this.encorpar(c), v, w);
      // sai do muro já caindo: o primeiro baque é no chão, não nos outros pedaços
      c.silencio = this.relogio + 0.1;
      cacos.push({ painel, mexido: c });
    };
    const rot = deEixos([ao[0], 0, ao[1]], CIMA, cruz([ao[0], 0, ao[1]], CIMA));
    const deitar = cruz(CIMA, para);
    const forte = Math.max(EMPURRA_O_MURO, d.objeto);
    paineis.forEach((p, i) => {
      const s = (n: number) => sorte([p.pe[0] + p.banda * 3.1, 0, p.pe[2] - p.coluna * 1.7], n);
      const lado: V3 = [ao[0], 0, ao[1]];
      const [l, a, e] = p.meia;
      if (!p.esfarela) {
        const materia = p.cheio > 0.1 ? m.reacao.materia : m.reacao.materia === 'madeira' ? 'madeira' : 'metal';
        const massa = 8 * l * a * e * (materia === 'reboco' ? DENSIDADE_DO_MURO * p.cheio + 60 : 110);
        // embaixo vai com o carro; em cima perde o apoio e despenca quase no lugar
        const vai = forte * (p.banda === 0 ? 0.9 : Math.max(0.25, 0.62 - 0.17 * p.banda)) * (1 + 0.12 * s(1));
        cair(i, p.pe, [Math.max(0.08, l - 0.02), Math.max(0.06, a - 0.015), Math.max(0.04, e - 0.01)], rot, materia, massa,
          soma(vezes(para, vai), soma(vezes(lado, s(2) * 0.5), [0, 0.2 * s(3), 0])), soma(vezes(deitar, (0.5 + 0.35 * s(4)) * Math.min(3.5, vai) * (p.banda === 0 ? 1 : -0.5)), vezes(CIMA, s(5) * 0.8)));
      }
      for (let k = 0; k < p.tijolos; k++) {
        const [s1, s2, s3] = [s(10 + k * 3), s(11 + k * 3), s(12 + k * 3)];
        const pe = soma(p.pe, soma(vezes(lado, s1 * Math.max(0, l - TIJOLO[0])), soma(vezes(para, e + 0.08 + 0.12 * (s3 + 1)), [0, (0.1 + 0.8 * ((k + 0.5) / p.tijolos)) * Math.max(0.05, 2 * a * Math.max(0.3, p.cheio) - 0.2), 0])));
        cair(null, pe, TIJOLO, rot, 'barro', PESO_DO_TIJOLO, soma(vezes(para, forte * (0.75 + 0.45 * (s2 + 1) / 2)), soma(vezes(lado, s1 * (0.8 + forte * 0.16)), [0, 0.5 + 0.9 * (s3 + 1), 0])), [s2 * 6, s3 * 6, s1 * 6]);
      }
    });
    const rombo: Rombo = { buraco, muros, cacos };
    for (const o of muros) (this.mexidos.get(o) as Interno).rombos.push(rombo);
    // o portão preso num pilar que caiu vai junto
    for (const o of linha) {
      if (o.nome !== 'portao' || foiAbaixo(this.mexidos.get(o)) || !atravessa(buraco, o, 0.2)) continue;
      const g = this.mexer(o);
      g.cedido = 1;
      this.soltar(g, para, forte * 0.6);
      this.avisos.push({ objeto: o, materia: g.reacao.materia, efeito: 'solta', onde: soma(g.pe, [0, 1, 0]), direcao: para, velocidade: forte, forca: g.reacao.forca, energia: energiaParaSoltar(g.reacao), cedido: 1, quem: null, noCarro: null });
    }
    this.versao++;
    this.limparSobra();
    return rombo;
  }

  /** Quem bateu paga a base e o que o objeto levou de velocidade. */
  private frear({ golpe, desfecho: d, batedor, direcao, noBatedor }: Batida): void {
    const freada = golpe.massa * (golpe.velocidade - d.carro);
    if (freada > 0) {
      this.vetor.Set(...vezes(direcao, -freada));
      this.lugar.Set(...noBatedor);
      batedor.AddImpulse(this.vetor, this.lugar);
    }
  }

  private empurrar(corpo: JoltModulo.Body, v: V3, w: V3): void {
    this.vetor.Set(...v);
    corpo.SetLinearVelocity(this.vetor);
    this.vetor.Set(...w);
    corpo.SetAngularVelocityClamped(this.vetor);
  }

  /** O pedaço que fica no chão, quando é alto o bastante para o carro bater nele. */
  private tocoDe({ objeto, reacao: { toco }, pe }: Mexido): Objeto | null {
    if (toco < 0.2 || objeto.forma.tipo !== 'cilindro') return null;
    return { ...objeto, forma: { tipo: 'cilindro', raio: objeto.forma.raio, altura: toco }, pos: soma(pe, [0, toco / 2, 0]), rot: SEM_GIRO };
  }

  private acompanhar(): void {
    let pararam = false;
    for (const m of this.ativos) {
      const corpo = m.solto!;
      m.antes = m.agora;
      m.agora = { pos: lerV3(corpo.GetPosition()), rot: lerQuat(corpo.GetRotation()) };
      if (m.queda) this.guiarQueda(m, corpo);
      const [x, y, z] = lerV3(corpo.GetCenterOfMassPosition());
      // o chão de onde ele está já foi embora com o pedaço do mapa
      if (y < m.pe[1] - ABISMO) {
        this.sumirCom(m);
        m.sumiu = m.parado = pararam = true;
        continue;
      }
      const piso = this.chao(x, z, Math.max(m.pe[1] + 0.3, y));
      if (y < piso - 0.02) this.resgatar(m, corpo, piso - y);
      if (noLugar(m.ancora, m.agora, NO_LUGAR)) m.calma += this.dt;
      else [m.ancora, m.calma] = [m.agora, 0];
      if (!corpo.IsActive() || m.calma > TEMPO_PARADO) {
        m.parado = pararam = true;
        m.antes = m.agora;
        if (m.laco) this.arrebentar(m);
      }
    }
    if (!pararam) return;
    this.ativos = this.ativos.filter((m) => !m.parado);
    this.versao++;
  }

  /** Quem parou encostado só em carro que dormiu dorme junto: acordado, ele o acordaria no passo seguinte. */
  private adormecer(): void {
    for (const m of this.noCarro) {
      const { solto: corpo, em } = m;
      m.em = [];
      if (m.parado && corpo?.IsActive() && em.every((c) => !c.IsActive())) this.mundo.corpos.DeactivateBody(corpo.GetID());
    }
    this.noCarro.clear();
  }

  /**
   * Quem é alto e foi solto pelo pé cairia para qualquer lado. Enquanto não deita, a queda fica no lado da batida
   * e não anda mais devagar que um pêndulo de ponta-cabeça do tamanho dela.
   */
  private guiarQueda(m: Interno, corpo: JoltModulo.Body): void {
    const { eixo, desde, embalo } = m.queda!;
    const emPe = girar(m.agora.rot, girar(giroDoTombo(m.tombo), CIMA));
    const tombo = Math.acos(limitar(emPe[1], -1, 1));
    if (tombo > ARREBENTA || this.relogio - desde > TEMPO_DE_QUEDA) {
      m.queda = null;
      if (m.laco) this.arrebentar(m);
      return;
    }
    const w = lerV3(corpo.GetAngularVelocity());
    const nele = ponto(w, eixo);
    const altura = Math.max(0.6, lerV3(corpo.GetCenterOfMassPosition())[1] - m.pe[1]);
    const minimo = Math.max(embalo, 0.8 * Math.sqrt(G / altura) * (0.15 + tombo));
    this.vetor.Set(...somaVezes(vezes(somaVezes(w, eixo, -nele), 0.97), eixo, Math.max(nele, minimo)));
    corpo.SetAngularVelocity(this.vetor);
  }

  private arrebentar(m: Interno): void {
    if (m.laco) this.mundo.sistema.RemoveConstraint(m.laco);
    m.laco = null;
  }

  /** Nada fica embaixo do chão, nem com o carro prensando. */
  private resgatar(m: Interno, corpo: JoltModulo.Body, sobe: number): void {
    const { pos, rot } = m.agora;
    m.agora = { pos: [pos[0], pos[1] + sobe + 0.05, pos[2]], rot };
    this.lugar.Set(...m.agora.pos);
    this.rotacao.Set(...rot);
    this.mundo.corpos.SetPositionAndRotation(corpo.GetID(), this.lugar, this.rotacao, this.mundo.J.EActivation_Activate);
    const v = lerV3(corpo.GetLinearVelocity());
    this.vetor.Set(v[0], Math.max(0, v[1]), v[2]);
    corpo.SetLinearVelocity(this.vetor);
  }

  private acordar(m: Interno): void {
    m.parado = false;
    m.calma = 0;
    this.ativos.push(m);
    this.versao++;
  }

  private limparSobra(): void {
    const leves = [...this.soltos.values()].filter((m) => !m.reacao.fica);
    if (leves.length <= MAXIMO_LEVES) return;
    for (const velho of leves.filter((m) => m.parado).sort((a, b) => a.soltoEm - b.soltoEm).slice(0, leves.length - MAXIMO_LEVES)) {
      this.sumirCom(velho);
      velho.sumiu = true;
    }
  }

  /** Tira do mundo o corpo solto. O objeto continua na lista, sem corpo: só volta quando tudo é reposto. */
  private sumirCom(m: Interno): void {
    if (!m.solto) return;
    this.arrebentar(m);
    this.soltos.delete(numeroDe(m.solto));
    this.noCarro.delete(m);
    this.ativos = this.ativos.filter((x) => x !== m);
    this.mundo.tirar(m.solto);
    m.solto = null;
  }
}

/** Pose para desenhar entre os dois últimos passos. */
export const poseEntre = ({ antes: a, agora: b }: Mexido, t: number): Pose =>
  a === b ? b : { pos: soma(vezes(a.pos, 1 - t), vezes(b.pos, t)), rot: misturarQuat(a.rot, b.rot, t) };

/** A batida vista de dentro do carro, com a origem do modelo dele. */
function noCarro(carro: JoltModulo.Body, onde: V3, para: V3): { onde: V3; para: V3 } {
  const [x, y, z, w] = lerQuat(carro.GetRotation());
  const volta: Quat = [-x, -y, -z, w];
  return { onde: girar(volta, sub(onde, lerV3(carro.GetPosition()))), para: girar(volta, para) };
}

/** Uma parte do corpo caído como obstáculo visto de cima. */
function deitado(o: Objeto, p: Parte, m: Mexido): Objeto {
  const giro = juntar(giroDoTombo(m.tombo), o.rot);
  const pos = soma(m.agora.pos, girar(m.agora.rot, girar(giro, p.em)));
  const rot = juntar(m.agora.rot, giro);
  if (p.tipo === 'caixa') return { nome: o.nome, forma: { tipo: 'caixa', meia: p.meia }, pos, rot };
  if (p.tipo === 'bola') return { nome: o.nome, forma: { tipo: 'cilindro', raio: p.raio * 0.8, altura: p.raio * 1.6 }, pos, rot: SEM_GIRO };
  const eixo = girar(rot, CIMA);
  const frente = plano(eixo);
  const comprido = (Math.hypot(eixo[0], eixo[2]) * p.altura) / 2 + p.raio * Math.abs(eixo[1]);
  return { nome: o.nome, forma: { tipo: 'caixa', meia: [p.raio, p.raio, comprido] }, pos, rot: deEixos(cruz(CIMA, frente), CIMA, frente) };
}

/** Quanto um corpo está fora de prumo, em rad. */
export const foraDePrumo = (rot: Quat): number => Math.acos(limitar(girar(rot, CIMA)[1], -1, 1));

/** Velocidade de um ponto do corpo solto, para as folhas e a poeira saírem com ele. */
export const velocidadeDe = (m: Mexido, dt: number): number => tamanho(sub(m.agora.pos, m.antes.pos)) / dt;
