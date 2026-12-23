import type { JoltModulo } from '../../fisica/jolt';
import { type Quat, type V3, cruz, deEixos, girar, juntar, misturarQuat, ponto, soma, somaVezes, sub, tamanho, unitario, vezes } from '../../fisica/matematica';
import type { Mundo } from '../../fisica/mundo';
import { inverso } from '../anim/ik';
import { type Armacao, type Pose, deRumo, giro } from '../anim/pose';
import type { Chao } from '../anim/passos';
import { type Esqueleto, O, type Osso } from '../esqueleto';
import { CorpoSolto, type Feitio } from './corpo-solto';

const LADOS = ['E', 'D'] as const;
const SEM: Quat = [0, 0, 0, 1];

type NomeParte = 'quadril' | 'peito' | 'cabeca' | 'bracoE' | 'bracoD' | 'antebracoE' | 'antebracoD' | 'coxaE' | 'coxaD' | 'canelaE' | 'canelaD';

/** Dedos e calcanhar, a partir do tornozelo. */
const PONTAS_DO_PE: readonly V3[] = [[0, -0.05, 0.17], [0, -0.06, -0.06]];

interface Parte {
  nome: NomeParte;
  corpo: CorpoSolto;
  /** Do meio do corpo até o osso, no espaço do osso. */
  ateOsso: V3;
  /** O que falta girar do corpo da física até o osso, que some logo depois da queda. */
  sobra: Quat;
}

/** Quanto da velocidade do carro cada parte leva na pancada: o para-choque pega nas pernas. */
const LEVA: Record<NomeParte, number> = {
  canelaE: 0.95, canelaD: 0.95, coxaE: 0.7, coxaD: 0.7, quadril: 0.36, peito: 0.1, cabeca: 0, bracoE: 0.06, bracoD: 0.06, antebracoE: 0.06, antebracoD: 0.06,
};

export interface Pancada {
  /** Velocidade do carro no ponto da batida. */
  v: V3;
  /** 0 derruba e deixa rolar pelo capô; 1 joga longe. */
  voa: number;
  sobe: number;
  /** Cambalhota, em rad/s, e pião. */
  gira: number;
  torce: number;
  /** Velocidade que a pessoa já tinha. */
  antes: V3;
}

/** A pessoa como boneco solto: onze corpos ligados por juntas que só dobram para onde gente dobra. */
export class Boneco {
  private readonly partes: Parte[] = [];
  private readonly por = {} as Record<NomeParte, Parte>;
  private readonly juntas: JoltModulo.Constraint[] = [];
  private readonly pes: Record<'E' | 'D', number> = { E: 0.3, D: 0.3 };
  private idade = 0;

  constructor(private readonly mundo: Mundo, private readonly e: Esqueleto, a: Armacao, private readonly chao: Chao) {
    this.montar(a);
    this.ligar();
  }

  private montar(a: Armacao): void {
    const { medidas: m, lugar } = this.e;
    const { k } = m;
    const gordo = m.gordo * 0.035 * k;
    const em = (o: Osso): V3 => lugar[O[o]]!;
    const cria = (nome: NomeParte, f: Feitio, meio: V3, q = a.virado(nome)) => {
      const pos = soma(a.onde(nome), girar(a.virado(nome), meio));
      const p: Parte = { nome, corpo: new CorpoSolto(this.mundo, f, pos, q), ateOsso: vezes(meio, -1), sobra: juntar(inverso(q), a.virado(nome)) };
      this.partes.push(p);
      this.por[nome] = p;
    };
    const topo = (em('pescoco')[1] - em('peito')[1]) / 2;
    cria('quadril', { forma: { tipo: 'caixa', meia: [m.ombro * 0.74, 0.1 * k, 0.118 * k + gordo] }, massa: 15, inercia: 1.6 }, [0, 0.03 * k, 0.016 * k]);
    cria('peito', { forma: { tipo: 'caixa', meia: [m.ombro * 0.82, topo + 0.03 * k, 0.108 * k + gordo] }, massa: 20, inercia: 1.4 }, [0, topo - 0.02 * k, 0.045 * k]);
    cria('cabeca', { forma: { tipo: 'bola', raio: 0.13 * m.cabeca }, massa: 5, inercia: 2, amortece: 1.5 }, [0, 0.085 * m.cabeca, 0.02 * k]);
    for (const l of LADOS) {
      this.membro(a, cria, `braco${l}`, null, m.braco, 0.047 * k, 2.6, 6);
      this.membro(a, cria, `antebraco${l}`, `braco${l}`, m.antebraco + 0.11 * k, 0.036 * k, 2, 7);
      this.membro(a, cria, `coxa${l}`, null, m.coxa, 0.07 * k, 8, 2);
      this.membro(a, cria, `canela${l}`, `coxa${l}`, m.canela + m.tornozelo * 0.5, 0.056 * k, 4.5, 3);
    }
  }

  /** Cápsula pendurada na junta de cima. A dobradiça (joelho, cotovelo) pede os dois ossos com o mesmo eixo. */
  private membro(a: Armacao, cria: (n: NomeParte, f: Feitio, meio: V3, q?: Quat) => void, nome: NomeParte, pai: NomeParte | null, longo: number, raio: number, massa: number, inercia: number): void {
    const f: Feitio = { forma: { tipo: 'capsula', meia: Math.max(0.02, longo / 2 - raio), raio }, massa, inercia, amortece: 1.1 };
    let q = a.virado(nome);
    if (pai) {
      const y = girar(q, [0, 1, 0]);
      const x = girar(a.virado(pai), [1, 0, 0]);
      const lado = somaVezes(x, y, -ponto(x, y));
      if (tamanho(lado) > 0.2) q = deEixos(unitario(lado), y, cruz(unitario(lado), y));
    }
    cria(nome, f, [0, -longo / 2, 0], q);
  }

  private ligar(): void {
    const { lugar } = this.e;
    const de = (a: Osso, b: Osso): V3 => sub(lugar[O[b]]!, lugar[O[a]]!);
    // centro do cone de cada junta, meia abertura, torção e quanto resiste
    this.cone('quadril', 'peito', de('quadril', 'cintura'), de('peito', 'cintura'), [0, 1, 0.12], [0, 1, 0], 0.55, 0.5, 26);
    this.cone('peito', 'cabeca', de('peito', 'pescoco'), de('cabeca', 'pescoco'), [0, 1, 0.1], [0, 1, 0], 0.65, 0.8, 6);
    for (const l of LADOS) {
      const s = l === 'E' ? 1 : -1;
      this.cone('peito', `braco${l}`, de('peito', `braco${l}`), [0, 0, 0], [s * 0.75, -0.45, 0.45], [0, -1, 0], 1.65, 1, 2);
      this.dobradica(`braco${l}`, `antebraco${l}`, de(`braco${l}`, `antebraco${l}`), -2.3, -0.08, 1.6);
      this.cone('quadril', `coxa${l}`, de('quadril', `coxa${l}`), [0, 0, 0], [s * 0.25, -0.8, 0.55], [0, -1, 0], 1.05, 0.45, 9);
      this.dobradica(`coxa${l}`, `canela${l}`, de(`coxa${l}`, `canela${l}`), 0.06, 2.3, 5);
    }
  }

  /** Junta que balança dentro de um cone. `a` e `b` são o ponto dela no espaço do osso de cada parte. */
  private cone(n1: NomeParte, n2: NomeParte, a: V3, b: V3, centro: V3, eixo: V3, abre: number, torce: number, atrito: number): void {
    const { J } = this.mundo;
    const c = new J.SwingTwistConstraintSettings();
    const [p1, p2] = [this.por[n1], this.por[n2]];
    const t = unitario(centro);
    // o lado do cone acompanha o X do corpo, para a torção zero ser a do repouso
    const plano = (v: V3): V3 => unitario(somaVezes([1, 0, 0], v, -v[0]));
    c.mSpace = J.EConstraintSpace_LocalToBodyCOM;
    c.mPosition1.Set(...soma(a, p1.ateOsso));
    c.mPosition2.Set(...soma(b, p2.ateOsso));
    c.mTwistAxis1.Set(...t);
    c.mPlaneAxis1.Set(...plano(t));
    c.mTwistAxis2.Set(...eixo);
    c.mPlaneAxis2.Set(...plano(eixo));
    c.mNormalHalfConeAngle = c.mPlaneHalfConeAngle = abre;
    c.mTwistMinAngle = -torce;
    c.mTwistMaxAngle = torce;
    c.mMaxFrictionTorque = atrito;
    this.juntar(c, p1, p2);
  }

  private dobradica(n1: NomeParte, n2: NomeParte, a: V3, min: number, max: number, atrito: number): void {
    const { J } = this.mundo;
    const c = new J.HingeConstraintSettings();
    const [p1, p2] = [this.por[n1], this.por[n2]];
    c.mSpace = J.EConstraintSpace_LocalToBodyCOM;
    c.mPoint1.Set(...soma(a, p1.ateOsso));
    c.mPoint2.Set(...p2.ateOsso);
    for (const v of [c.mHingeAxis1, c.mHingeAxis2]) v.Set(1, 0, 0);
    for (const v of [c.mNormalAxis1, c.mNormalAxis2]) v.Set(0, 1, 0);
    c.mLimitsMin = min;
    c.mLimitsMax = max;
    c.mMaxFrictionTorque = atrito;
    this.juntar(c, p1, p2);
  }

  private juntar(c: JoltModulo.TwoBodyConstraintSettings, a: Parte, b: Parte): void {
    const j = c.Create(a.corpo.corpo, b.corpo.corpo);
    this.mundo.sistema.AddConstraint(j);
    this.juntas.push(j);
    this.mundo.J.destroy(c);
  }

  /** Reparte a pancada: devagar, as pernas vão e o tronco cai para cima do capô; depressa, vai tudo para o alto. */
  lancar(g: Pancada): void {
    const forte = tamanho(g.v) || 1;
    const dir = vezes(g.v, 1 / forte);
    const roda = vezes(cruz(dir, [0, 1, 0]), g.gira);
    const giroTodo: V3 = [roda[0], roda[1] + g.torce, roda[2]];
    const meio = this.meio;
    for (const { nome, corpo } of this.partes) {
      const leva = LEVA[nome] * (1 - g.voa) + 0.92 * g.voa;
      const v = soma(soma(vezes(g.antes, 1 - leva), vezes(g.v, leva)), cruz(giroTodo, sub(corpo.p, meio)));
      corpo.mover([v[0], v[1] + g.sobe, v[2]], giroTodo);
    }
  }

  get meio(): V3 {
    return this.por.quadril.corpo.p;
  }

  get velocidade(): V3 {
    return this.por.quadril.corpo.v;
  }

  /** O mais rápido entre bacia, peito e cabeça. */
  get rapidez(): number {
    return Math.max(...(['quadril', 'peito', 'cabeca'] as const).map((n) => tamanho(this.por[n].corpo.v)));
  }

  /** De barriga para cima (positivo) ou para baixo, de -1 a 1. */
  get deCostas(): number {
    return girar(this.por.peito.corpo.q, [0, 0, 1])[1];
  }

  /** Para onde a cabeça aponta a partir da bacia, no chão. */
  get rumoDaCabeca(): number {
    const [a, b] = [this.por.quadril.corpo.p, this.por.peito.corpo.p];
    return Math.atan2(b[0] - a[0], b[2] - a[2]);
  }

  /** Mexe na velocidade de todo o corpo de uma vez. */
  cadaParte(f: (c: CorpoSolto) => void): void {
    for (const p of this.partes) f(p.corpo);
  }

  /** Quase parada no chão, ninguém fica embolado de ponta-cabeça: o tronco deita e as pernas esticam. */
  desembolar(dt: number): void {
    const { peito, quadril } = this.por;
    const reto = girar(peito.corpo.q, [0, 1, 0]);
    const deitado = unitario([reto[0], 0, reto[2]]);
    // de ponta-cabeça em pé, cai para a frente de quem tomba
    const alvo = Math.hypot(reto[0], reto[2]) > 0.08 ? deitado : girar(quadril.corpo.q, [0, 0, 1]);
    const vira = cruz(reto, alvo);
    peito.corpo.torcer(vezes(vira, 55 * dt));
    quadril.corpo.torcer(vezes(cruz(girar(quadril.corpo.q, [0, 1, 0]), alvo), 45 * dt));
    for (const l of LADOS) {
      const coxa = this.por[`coxa${l}`].corpo;
      coxa.torcer(vezes(cruz(girar(coxa.q, [0, -1, 0]), vezes(alvo, -1)), 14 * dt));
    }
  }

  /** Escreve o corpo na pose, em relação a `base` e `rumo`. */
  posar(dt: number, pose: Pose, base: V3, rumo: number): void {
    this.idade += dt;
    const some = Math.exp(-this.idade * 7);
    const q = (n: NomeParte): Quat => {
      const p = this.por[n];
      return some < 0.02 ? p.corpo.q : juntar(p.corpo.q, misturarQuat(SEM, p.sobra, some));
    };
    const vira = inverso(deRumo(rumo));
    const [bacia, peito, cabeca] = [q('quadril'), q('peito'), q('cabeca')];
    const cintura = misturarQuat(bacia, peito, 0.5);
    const pescoco = misturarQuat(peito, cabeca, 0.45);
    const local = (o: Osso, pai: Quat, filho: Quat) => pose.por(o, juntar(inverso(pai), filho));
    const osso = soma(this.por.quadril.corpo.p, girar(this.por.quadril.corpo.q, this.por.quadril.ateOsso));
    const p = girar(vira, sub(osso, base));
    const d = this.e.desvio[O.quadril]!;
    pose.mover('quadril', p[0] - d[0], p[1] - d[1], p[2] - d[2]);
    pose.por('quadril', juntar(vira, bacia));
    local('cintura', bacia, cintura);
    local('peito', cintura, peito);
    local('pescoco', peito, pescoco);
    local('cabeca', pescoco, cabeca);
    for (const l of LADOS) {
      const [braco, ante, coxa, canela] = [q(`braco${l}`), q(`antebraco${l}`), q(`coxa${l}`), q(`canela${l}`)];
      pose.por(`ombro${l}`, SEM);
      local(`braco${l}`, peito, braco);
      local(`antebraco${l}`, braco, ante);
      local(`coxa${l}`, bacia, coxa);
      local(`canela${l}`, coxa, canela);
      const mole = 1 - Math.exp(-dt * 8);
      const s = l === 'E' ? 1 : -1;
      this.amolecer(pose, `mao${l}`, giro(0, 0, -s * 0.2), mole);
      this.amolecer(pose, `dedos${l}`, giro(0, 0, -s * 0.4), mole);
      this.pes[l] += (this.doPe(l, canela) - this.pes[l]) * mole;
      this.amolecer(pose, `pe${l}`, giro(this.pes[l]), mole);
      this.amolecer(pose, `ponta${l}`, SEM, mole);
    }
  }

  private amolecer(pose: Pose, o: Osso, alvo: Quat, t: number): void {
    pose.por(o, misturarQuat(pose.ler(O[o]), alvo, t));
  }

  /** Dobra do tornozelo que não enfia nem a ponta nem o calcanhar no chão. */
  private doPe(l: 'E' | 'D', canela: Quat): number {
    const { medidas: m } = this.e;
    const p = this.por[`canela${l}`].corpo;
    const tornozelo = p.ponto([0, (m.canela + m.tornozelo * 0.5) / 2 - m.canela, 0]);
    let [melhor, folga] = [0.45, -Infinity];
    for (const a of [0.4, 0.1, 0.8, -0.25, 1.2]) {
      const q = juntar(canela, giro(a));
      const livre = Math.min(...PONTAS_DO_PE.map((v) => {
        const p = soma(tornozelo, girar(q, vezes(v, m.k)));
        return p[1] - this.chao(p[0], p[2]);
      }));
      if (livre > 0) return a;
      if (livre > folga) [melhor, folga] = [a, livre];
    }
    return melhor;
  }

  destruir(): void {
    for (const j of this.juntas) this.mundo.sistema.RemoveConstraint(j);
    for (const p of this.partes) p.corpo.destruir();
    this.juntas.length = this.partes.length = 0;
  }
}
