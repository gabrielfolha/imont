import { type Quat, type V3, deEixos, juntar, soma } from '../../fisica/matematica';
import { sorteio } from '../../cenario/ruido';
import type { Aparencia } from '../aparencia';
import { degrau, mistura, norma } from '../corpo/tecelao';
import { type Esqueleto, O, type Osso } from '../esqueleto';
import { DO_BRACO, type Extras, type Gesto, type NomeGesto, type Objeto, gesto, porBraco } from './gestos';
import { dobrar, inverso } from './ik';
import { JEITOS, type Jeito, ocupa, porMao, solta } from './jeitos';
import { C, deEixo } from './marcha';
import { type Chao, Passos, menorAngulo } from './passos';
import { Armacao, Pose, deRumo, giro } from './pose';

/** O corpo neste quadro. Quem decide é a mente (ou o jogador); aqui só se desenha o movimento. */
export interface Corpo {
  x: number;
  y: number;
  z: number;
  rumo: number;
  vx: number;
  vz: number;
}

/** Jeito de cada pessoa se mexer, tirado da aparência e da semente. */
interface Feitio {
  ginga: number;
  braco: number;
  curvado: number;
  ritmo: number;
  /** Quanto o braço esquerdo balança em relação ao direito: ninguém é simétrico. */
  canhoto: number;
  /** Quem é largo leva o braço mais longe do corpo. */
  largo: number;
  /** O braço chega um pouco antes ou depois da perna, em partes do ciclo. */
  tarde: number;
  /** Cotovelo mais ou menos dobrado, em radianos. */
  cotovelo: number;
  /** Quanto o corpo sobe, desce e gira a cada passo. */
  molejo: number;
  /** Desencontro do relógio, para ninguém respirar junto. */
  atraso: number;
}

export interface PeLivre {
  /** Tornozelo. */
  p: V3;
  rumo: number;
  inclina: number;
  /** Dobra dos dedos: negativa, para cima. */
  ponta?: number;
}

/** Corpo que não está andando: sentado no banco, passando pela porta. Tudo no espaço de quem o carrega (o carro). */
export interface Encaixe {
  quadril: V3;
  rumo: number;
  /** Bacia deitada para trás (negativo) e tombada para um lado. */
  inclina: number;
  tomba: number;
  /** Tronco dobrado para a frente. */
  curva: number;
  /** 0 em pé, 1 sentado: para onde o joelho dobra. */
  sentado: number;
  pes: Record<'E' | 'D', PeLivre>;
  /** Ponto em que cada mão pega e com que firmeza, de 0 a 1. `espalma` abre a mão deitada no chão; `naCoxa` leva a mão de `p` (0) para a própria perna (1). */
  maos: Record<'E' | 'D', { p: V3; forca: number; espalma?: number; naCoxa?: number }>;
}

interface Gesticulando {
  nome: NomeGesto;
  g: Gesto;
  objeto: Objeto | undefined;
  t: number;
  forca: number;
  saindo: boolean;
}

const zeros = (): Extras => ({ baixa: 0, vira: 0, deita: 0, curva: 0, boca: 0, testa: 0 });
const LADOS = ['E', 'D'] as const;
/** Com que pressa a bacia começa a descer, em m/s². */
const CAI = 30;
/** E com que força os joelhos seguram a descida dela: ela passa um pouco do ponto e volta, como quem recebe o peso. */
const AMORTECE = 26;

/** Parte do ciclo em que cada pé fica no chão no trote gravado. */
const TROTE_NO_CHAO = 0.33;
/** Quem corre pousa de joelho dobrado: a bacia vai este tanto mais baixa, em metros de quem tem 1,70 m. */
const AGACHA = 0.022;

/** Giro da pálpebra que fecha o olho. */
export const PISCA = 0.62;
const DO_TRONCO = [O.cintura, O.peito, ...DO_BRACO.E, ...DO_BRACO.D];

export class Animador {
  readonly armacao: Armacao;
  readonly passos: Passos;
  readonly pose = new Pose();
  private readonly base = new Pose();
  private readonly deGesto = new Pose();
  private readonly feitio: Feitio;
  /** Pálpebra em repouso: a de cima cobre um pouco da íris. Sem isso o olho parece assustado. */
  private readonly palpebra: number;
  private readonly gestos: Gesticulando[] = [];
  private relogio = 0;
  private piscar = 1.5;
  private alturaQuadril: number | null = null;
  /** Metros por segundo com que o quadril sobe. */
  private subindo = 0;
  private inclinado = 0;
  private tombado = 0;
  /** Quanto sobe ou desce por metro andado. */
  private ladeira = 0;
  private lado = 0;
  /** 1 andando para a frente, -1 de ré. */
  private sentido = 1;
  private readonly olhada = { h: 0, v: 0, falta: 2 };
  private readonly sorte: () => number;
  /** O que a cabeça balança com o passo: para a frente, para o lado e deitando. */
  private readonly cabeceia: [number, number, number] = [0, 0, 0];
  private olharV = 0;
  private olharH = 0;
  private yChao: number | null = null;
  private readonly deAntes = new Pose();
  /** Segundos desde que largou o andar para se encaixar em alguma coisa; nulo andando. */
  private encaixadoHa: number | null = null;
  private soltoHa = 1;
  /** Não há pose de antes para passar dela aos poucos: a próxima aparece inteira. */
  private semAntes = true;
  /** O jogo espera com um painel aberto: respira, pisca e olha em volta, mas o gesto não anda sem a cena dele. */
  soRespira = false;
  /** Sacola em cada mão, de 0 a 1. */
  readonly sacolas = { E: 0, D: 0 };
  /** Ponto do mundo aonde a mão direita vai, e com que firmeza: a chave que passa de uma mão para a outra. */
  mao: { p: V3; forca: number } | null = null;
  /** Ponto do mundo para onde a pessoa olha, ou nulo. */
  olhar: V3 | null = null;
  /** Para que lado do próprio corpo ela olha, em radianos, à esquerda e para baixo; nulo olha à toa. O ponto de `olhar` vale mais. */
  encara: { h: number; v: number } | null = null;
  /** -1 bravo, 0 comum, 1 contente. */
  humor = 0;
  /** Mancando da perna direita, com a mão nas costas, de 0 a 1. */
  manca = 0;

  constructor(readonly esqueleto: Esqueleto, a: Aparencia, semente: number, chao: Chao, private readonly jeito: Jeito = JEITOS.comum) {
    const r = sorteio(semente + 77);
    const velho = a.idade === 'idoso' ? 1 : 0;
    this.feitio = {
      ginga: (a.silhueta === 'f' ? 1.35 : 0.85) * mistura(0.8, 1.25, r()) * jeito.ginga,
      braco: mistura(0.8, 1.2, r()) * (velho ? 0.75 : 1) * jeito.braco,
      curvado: velho * 0.17 + r() * 0.05 + Math.max(0, a.peso) * -0.04 + jeito.curvado,
      ritmo: mistura(0.93, 1.06, r()),
      largo: Math.max(0, a.peso) * 0.06 + (a.silhueta === 'f' ? 0.02 : 0) + jeito.largo,
      atraso: r() * 60,
      canhoto: mistura(0.86, 1.14, r()),
      tarde: mistura(-0.025, 0.025, r()),
      cotovelo: mistura(-0.12, 0.14, r()) + jeito.cotovelo,
      molejo: mistura(0.8, 1.15, r()) * (velho ? 0.8 : 1) * jeito.molejo,
    };
    this.sorte = r;
    this.palpebra = a.silhueta === 'f' ? 0.075 : 0.03;
    this.passos = new Passos(esqueleto.medidas, { passada: this.feitio.ritmo * (velho && jeito === JEITOS.comum ? 0.84 : 1) * jeito.passada, pressa: mistura(-0.2, 0.3, r()) - velho * 0.2, base: (a.silhueta === 'f' ? 0.72 : 0.9) * jeito.base, aberto: mistura(0.04, 0.13, r()) + jeito.aberto }, chao);
    this.armacao = new Armacao(esqueleto);
  }

  /** Começa um gesto; o anterior sai aos poucos. `objeto` troca o que aparece na mão. */
  fazer(nome: NomeGesto | null, objeto?: Objeto): void {
    const atual = this.gestos.find((g) => !g.saindo);
    if (atual && atual.nome === nome) return;
    for (const g of this.gestos) g.saindo = true;
    if (nome) this.gestos.push({ nome, g: gesto(nome), objeto: objeto ?? gesto(nome).objeto, t: 0, forca: 0, saindo: false });
  }

  get fazendo(): NomeGesto | null {
    return this.gestos.find((g) => !g.saindo)?.nome ?? null;
  }

  /** Aparece num lugar novo, de pé. */
  colocar(c: Corpo): void {
    this.passos.plantar(c.x, c.z, c.rumo);
    this.alturaQuadril = this.yChao = null;
    this.inclinado = this.tombado = this.lado = this.ladeira = 0;
    if (this.encaixadoHa !== null) {
      this.deAntes.copiar(this.pose);
      this.soltoHa = 0;
    }
    this.encaixadoHa = null;
  }

  /** O corpo vai aparecer noutro lugar, num corte: a pose em que estava fica para trás, mesmo com o jogo parado. */
  cortar(): void {
    this.encaixadoHa = null;
    this.soltoHa = 1;
    this.semAntes = true;
  }

  /** Resolve o corpo preso em alguma coisa: quadril, pés e mãos vêm prontos, no espaço dela. */
  encaixar(dt: number, e: Encaixe): void {
    this.relogio += dt;
    if (this.encaixadoHa === null) this.deAntes.copiar(this.pose);
    const ha = (this.encaixadoHa = (this.encaixadoHa ?? (this.semAntes ? 1 : 0)) + dt);
    this.semAntes = false;
    const { base: p, pose } = this;
    const { lugar, desvio, medidas: m } = this.esqueleto;
    const respira = Math.sin((this.relogio + this.feitio.atraso) * 1.7) * 0.008;
    p.zerar();
    p.por('quadril', giro(e.inclina, 0, e.tomba));
    p.por('cintura', giro(e.curva * 0.5 - e.inclina * 0.15, 0, -e.tomba * 0.3));
    p.por('peito', giro(e.curva * 0.5 - e.inclina * 0.1 + respira, 0, -e.tomba * 0.3));
    for (const l of LADOS) porBraco(p, l, { frente: 0.35 * e.sentado + 0.08, abre: 0.14, torce: -0.1, cotovelo: mistura(0.3, 1, e.sentado), fecha: Math.max(0.2, e.maos[l].forca * 0.75) });
    for (const o of ['celular', 'chave', 'nota', 'sacolaE', 'sacolaD'] as const) p.esticar(o, 0);
    pose.copiar(p);
    // o começo sai da pose em que a pessoa estava
    pose.rumo(this.deAntes, 1 - degrau(0, 0.35, ha), DO_TRONCO);
    const x = zeros();
    this.gesticular(dt, x);
    const c: Corpo = { x: e.quadril[0], y: e.quadril[1] - lugar[O.quadril]![1], z: e.quadril[2], rumo: e.rumo, vx: 0, vz: 0 };
    this.yChao = c.y;
    this.cabeca(dt, c, x);
    const vira = deRumo(e.rumo);
    const q = juntar(vira, pose.ler(O.quadril));
    for (const l of LADOS) {
      const de = soma(e.quadril, girarV(q, desvio[O[`coxa${l}` as Osso]]!));
      const { p: alvo, rumo, inclina, ponta = 0 } = e.pes[l];
      const fora = (l === 'E' ? 1 : -1) * 0.16 * e.sentado;
      const polo: V3 = [Math.sin(rumo) + Math.cos(e.rumo) * fora, 0.12 + e.sentado * 1.3, Math.cos(rumo) - Math.sin(e.rumo) * fora];
      const { cima, baixo } = dobrar(de, alvo, m.coxa, m.canela, polo);
      this.porPerna(l, inverso(q), cima, baixo, rumo, inclina, ponta);
    }
    this.armacao.resolver(pose, [c.x, c.y, c.z], vira);
    for (const l of LADOS) {
      const { p, forca, espalma = 0, naCoxa = 0 } = e.maos[l];
      if (forca > 0.01) this.alcancar(l, naCoxa > 0 ? this.sobreACoxa(l, p, naCoxa) : p, forca, c);
      if (espalma > 0.01) this.espalmar(l, e, espalma);
    }
  }

  /** Pulso de quem apoia a mão na coxa, um palmo antes do joelho. */
  private sobreACoxa(l: 'E' | 'D', p: V3, quanto: number): V3 {
    const [q, j] = [this.armacao.onde(`coxa${l}`), this.armacao.onde(`canela${l}`)];
    const eixo = norma([j[0] - q[0], j[1] - q[1], j[2] - q[2]]);
    // para fora da coxa, do lado de cima
    const fora = norma([-eixo[0] * eixo[1], 1 - eixo[1] * eixo[1], -eixo[2] * eixo[1]]);
    return [0, 1, 2].map((i) => mistura(p[i]!, mistura(q[i]!, j[i]!, 0.6) + fora[i]! * 0.125 * this.esqueleto.escala, quanto)) as unknown as V3;
  }

  /** Deita a mão no chão, com os dedos apontando para longe da bacia. */
  private espalmar(l: 'E' | 'D', e: Encaixe, t: number): void {
    const { armacao: a, pose: p } = this;
    const m = a.onde(`mao${l}` as Osso);
    const s = l === 'E' ? 1 : -1;
    const [dx, dz] = [m[0] - e.quadril[0], m[2] - e.quadril[2]];
    const d = Math.hypot(dx, dz) || 1;
    // no repouso os dedos apontam para baixo e a palma olha para o corpo
    const y: V3 = [-dx / d, 0, -dz / d];
    const q = deEixos([0, s, 0], y, [s * y[2], 0, -s * y[0]]);
    const mao = `mao${l}` as Osso;
    p.por(mao, misturaQ(p.ler(O[mao]), juntar(inverso(a.virado(`antebraco${l}` as Osso)), q), t));
    for (const [o, abre] of [[`dedos${l}`, 0.3], [`falanges${l}`, 0.42]] as [Osso, number][]) p.por(o, misturaQ(p.ler(O[o]), giro(0, 0, s * abre), t));
    p.por(`polegar${l}` as Osso, misturaQ(p.ler(O[`polegar${l}` as Osso]), giro(0, s * 0.2), t));
    a.resolver(p, [e.quadril[0], e.quadril[1] - this.esqueleto.lugar[O.quadril]![1], e.quadril[2]], deRumo(e.rumo));
  }

  private porPerna(l: 'E' | 'D', inv: Quat, cima: Quat, baixo: Quat, rumo: number, inclina: number, ponta: number): void {
    const { pose: p } = this;
    p.por(`coxa${l}` as Osso, juntar(inv, cima));
    p.por(`canela${l}` as Osso, juntar(inverso(cima), baixo));
    p.por(`pe${l}` as Osso, juntar(inverso(baixo), juntar(deRumo(rumo), giro(inclina))));
    p.por(`ponta${l}` as Osso, giro(ponta));
  }

  /** Avança e resolve o corpo em pé, andando ou parado. */
  atualizar(dt: number, c: Corpo): void {
    this.relogio += dt;
    this.semAntes = false;
    const antes = (this.yChao ??= c.y);
    // para descer da guia o corpo já baixa enquanto o pé da frente procura o chão
    this.yChao += (c.y + this.passos.desce(c.x, c.z, c.y) - antes) * (1 - Math.exp(-dt * 11));
    const anda = Math.hypot(c.vx, c.vz) * dt;
    if (anda > 1e-3) this.ladeira += (Math.min(0.7, Math.abs(this.yChao - antes) / anda) - this.ladeira) * (1 - Math.exp(-dt * 6));
    const x = zeros();
    this.balanco(dt, c);
    this.passos.atualizar(dt, c.x, c.z, c.rumo, c.vx, c.vz, this.ladeira);
    this.pose.copiar(this.base);
    this.soltoHa += dt;
    this.pose.rumo(this.deAntes, 1 - degrau(0, 0.35, this.soltoHa), DO_TRONCO);
    this.gesticular(dt, x);
    this.cabeca(dt, c, x);
    this.pernas(dt, c);
    if (this.mao && this.mao.forca > 0.01) this.alcancar('D', this.mao.p, this.mao.forca, c);
  }

  /** Quadril, tronco e braços do andar, da corrida e do parado, misturados pela velocidade. */
  private balanco(dt: number, c: Corpo): void {
    const { base: p, passos: s, feitio: f } = this;
    const { k } = this.esqueleto.medidas;
    const v = Math.hypot(c.vx, c.vz);
    const [sr, cr] = [Math.sin(c.rumo), Math.cos(c.rumo)];
    const frente = c.vx * sr + c.vz * cr;
    const [a, r] = [s.andar, s.corrida];
    const t = this.relogio + f.atraso;
    // de ré o balanço é ao contrário; quem vira de repente passa por um instante sem balanço, e não de um para o outro
    this.sentido += ((v > 0.05 ? degrau(-0.3, 0.3, frente) * 2 - 1 : 1) - this.sentido) * (1 - Math.exp(-dt * 12));
    const sente = this.sentido;
    p.zerar();
    const respira = Math.sin(t * 1.7) + 0.25 * Math.sin(t * 3.4 + 0.6);
    // parado, o peso passa de uma perna para a outra de tempos em tempos
    const troca = Math.sin(t * 0.42) + 0.6 * Math.sin(t * 0.27 + 1.3);
    this.lado += (degrau(-0.35, 0.35, troca) * 2 - 1 - this.lado) * (1 - Math.exp(-dt * 2.2));
    const descanso = this.lado * (1 - a);
    s.peso = descanso;
    const apoio = s.onda(0.29);
    // o malandro e o pesado jogam os ombros para cima da perna que apoia
    const gingando = this.jeito.ombros * apoio * a;
    // o balanço gravado: mais curto em quem vai mais devagar que a gravação, mais largo em quem corre mais que ela
    const { marcha } = s;
    const { media } = marcha;
    const g = marcha.corpo(s.fase);
    const forca = a * mistura(Math.min(1, 0.25 + 0.7 * v), 1 + 0.1 * Math.max(0, v - 2.9), r);
    const mexe = forca * f.molejo;
    const gira = mexe * sente;
    const ginga = mexe * f.ginga;
    // quem arranca se joga para a frente, quem freia joga o peso para trás, e na curva o corpo cai para dentro
    const arranca = Math.max(-0.15, Math.min(0.13, (s.acelera.x * sr + s.acelera.z * cr) * 0.022));
    const curva = Math.max(-0.17, Math.min(0.17, (s.acelera.x * cr - s.acelera.z * sr) * 0.022)) * a;
    const tronco = media[C.quadril]! + media[C.cintura]! + media[C.peito]! + 0.02;
    this.inclinado += (tronco * a * sente + arranca - this.inclinado) * (1 - Math.exp(-dt * 8));
    this.tombado += (curva - this.tombado) * (1 - Math.exp(-dt * 8));
    // parado, ninguém é estátua: o corpo oscila um centímetro em cima dos pés
    const [balancaX, balancaZ] = [Math.sin(t * 0.83) + 0.5 * Math.sin(t * 1.37), Math.sin(t * 0.61 + 2) + 0.5 * Math.sin(t * 1.13)].map((q) => q * 0.0045 * (1 - a));

    p.mover('quadril', (g[C.lugar]! * mistura(mexe, ginga, 0.5) + 0.042 * descanso + balancaX! + 0.12 * this.tombado) * k + s.fora.x * cr - s.fora.z * sr, 0, (g[C.lugar + 2]! * gira + balancaZ!) * k + s.fora.x * sr + s.fora.z * cr);
    p.por('quadril', giro(this.inclinado * 0.42 + g[C.quadril]! * mexe, g[C.quadril + 1]! * gira - 0.06 * descanso, g[C.quadril + 2]! * ginga + 0.085 * descanso - this.tombado * 0.4));
    // quem vira a cabeça leva um pouco do tronco junto
    const olha = this.olharH * mistura(0.2, 0.1, a);
    p.por('cintura', giro(this.inclinado * 0.33 + g[C.cintura]! * mexe + f.curvado * 0.4 - 0.035 * (1 - a), g[C.cintura + 1]! * gira + 0.03 * descanso + olha * 0.4, g[C.cintura + 2]! * ginga - 0.075 * descanso - this.tombado * 0.35 - gingando * 0.6));
    p.por('peito', giro(this.inclinado * 0.25 + g[C.peito]! * mexe + f.curvado * 0.75 + respira * 0.011 - 0.045 * (1 - a), g[C.peito + 1]! * gira + 0.03 * descanso + olha * 0.6, g[C.peito + 2]! * mexe - 0.045 * descanso - this.tombado * 0.25 - gingando));
    [0, 1, 2].forEach((q) => { this.cabeceia[q] = g[C.cabeca + q]! * mexe * (q ? sente : 1); });

    // o tronco mais inclinado que o gravado não leva os braços junto
    const prumo = f.curvado * 0.6 + (this.inclinado - tronco * a) * 0.5;
    LADOS.forEach((l, i) => {
      const z = i === 0 ? 1 : -1;
      const carga = this.sacolas[l];
      const b = marcha.corpo(s.fase + (i ? 0.5 : 0) + f.tarde * (1 - r), l);
      const amp = forca * mistura(f.braco * (i === 0 ? f.canhoto : 2 - f.canhoto), 1, r * 0.6) * (1 - 0.72 * carga);
      const canal = (q: number, quanto = amp) => media[q]! + b[q]! * quanto;
      const largo = f.largo + carga * 0.09 + Math.abs(this.tombado) * 0.4;
      // parado, o braço só pende; andando vale o gravado, e a sacola o segura
      porBraco(p, l, {
        frente: 0.03, abre: 0.055 + 0.035 * Math.max(0, -descanso * z), torce: -0.1, cotovelo: 0.24,
        supina: -0.18 * (1 - carga), punho: 0.05, fecha: Math.max(carga, mistura(0.35 + b[C.mao]! * a, 0.9, r)),
      });
      const [braco, ante, mao] = (['braco', 'antebraco', 'mao'] as const).map((n) => `${n}${l}` as Osso);
      const quanto = a * (1 - 0.35 * carga);
      p.por(braco!, juntar(giro(prumo, 0, z * largo), misturaQ(p.ler(O[braco!]), deEixo(canal(C.braco, amp * sente), z * canal(C.braco + 1), z * canal(C.braco + 2)), quanto)));
      p.por(ante!, misturaQ(p.ler(O[ante!]), giro(-(canal(C.cotovelo) + f.cotovelo) * (1 - 0.6 * carga), z * canal(C.torce) * 0.8), quanto));
      p.por(mao!, misturaQ(p.ler(O[mao!]), giro(media[C.mao]! * 0.5 + b[C.mao]! * amp, 0, z * (media[C.mao + 1]! * 0.4 + b[C.mao + 1]! * amp)), quanto * (1 - carga)));
      // o ombro acompanha o braço e sobe um dedo com a respiração
      p.por(`ombro${l}` as Osso, giro(0, z * 0.12 * b[C.braco]! * amp * (1 - carga), z * (respira * 0.012 - carga * 0.05) + z * 0.05 * r));
      // a sacola balança como pêndulo
      p.por(`sacola${l}` as Osso, giro(b[C.braco]! * 0.3 * a - 0.02, 0, z * (-0.05 + 0.05 * apoio * a)));
      p.esticar(`sacola${l}` as Osso, carga > 0.02 ? carga : 0);
      if (ocupa(this.jeito, l, carga) && r < 0.35) {
        this.deGesto.copiar(p);
        porMao(this.deGesto, this.jeito, l, b[C.braco]! * a);
        p.rumo(this.deGesto, solta(r), DO_BRACO[l]);
      }
    });
    for (const o of ['celular', 'chave', 'nota'] as const) p.esticar(o, 0);
    if (this.manca > 0.01) this.mancar(a, apoio);
  }

  /** O corpo cai para o lado da perna boa quando a ruim apoia, e a mão segura as costas. */
  private mancar(a: number, apoio: number): void {
    const { base: p } = this;
    const f = Math.min(1, this.manca * 1.6);
    const doi = Math.max(0, -apoio) * a * f;
    p.somar('quadril', giro(0.06 * f + 0.1 * doi, 0, 0.13 * doi));
    p.somar('cintura', giro(0.1 * f + 0.08 * doi, 0, 0.08 * doi));
    p.somar('peito', giro(0.05 * f, 0, 0.1 * doi));
    const solta = this.sacolas.E > 0.5 ? 'D' : 'E';
    this.deGesto.copiar(p);
    porBraco(this.deGesto, solta, { frente: -0.72, abre: 0.42, torce: -0.95, cotovelo: 1.35, supina: -0.5, punho: 0.5, fecha: 0.25 });
    p.rumo(this.deGesto, f, DO_BRACO[solta]);
  }

  private gesticular(passou: number, x: Extras): void {
    const { pose, deGesto } = this;
    const dt = this.soRespira ? 0 : passou;
    for (let i = this.gestos.length - 1; i >= 0; i--) {
      const g = this.gestos[i]!;
      g.t += dt;
      if (g.t >= g.g.dura) g.saindo = true;
      g.forca = Math.max(0, Math.min(1, g.forca + (g.saindo ? -dt / 0.3 : dt / 0.22)));
      if (g.saindo && g.forca <= 0) this.gestos.splice(i, 1);
    }
    for (const g of this.gestos) {
      deGesto.copiar(pose);
      const e = zeros();
      g.g.fazer(deGesto, g.t, Math.min(1, g.t / g.g.dura), e);
      const w = degrau(0, 1, g.forca);
      for (const l of g.g.bracos) pose.rumo(deGesto, w, DO_BRACO[l]);
      for (const n of Object.keys(e) as (keyof Extras)[]) x[n] += e[n] * w;
      const u = Math.min(1, g.t / g.g.dura);
      if (g.objeto) pose.esticar(g.objeto, w > 0.35 && (g.g.segura?.(u) ?? true) ? 1 : 0);
    }
    if (x.curva) {
      pose.somar('cintura', giro(x.curva * 0.5));
      pose.somar('peito', giro(x.curva * 0.5));
    }
  }

  /** Sem nada para olhar, a pessoa olha para um lado de vez em quando e volta. */
  private vagar(dt: number): { h: number; v: number } {
    const { olhada: o, sorte } = this;
    o.falta -= dt;
    if (o.falta < 0) Object.assign(o, o.h === 0 ? { h: (0.25 + 0.55 * sorte()) * (sorte() < 0.5 ? -1 : 1), v: (sorte() - 0.4) * 0.2, falta: 0.9 + sorte() * 2 } : { h: 0, v: 0, falta: 1.8 + sorte() * 5 });
    return o;
  }

  /** Cabeça firme no horizonte, olhando para onde interessa; olhos chegam primeiro. Rosto por cima. */
  private cabeca(dt: number, c: Corpo, x: Extras): void {
    const { pose: p, passos } = this;
    const e = this.esqueleto;
    let [h, v] = [0, 0];
    if (this.olhar) {
      const olho = (this.yChao ?? c.y) + e.lugar[O.olhos]![1];
      const [dx, dy, dz] = [this.olhar[0] - c.x, this.olhar[1] - olho, this.olhar[2] - c.z];
      h = menorAngulo(Math.atan2(dx, dz) - c.rumo);
      v = -Math.atan2(dy, Math.hypot(dx, dz));
      // atrás das costas ninguém vira o pescoço
      if (Math.abs(h) > 2.2) h = v = 0;
    } else if (this.encara) {
      ({ h, v } = this.encara);
      // na curva a cabeça vai antes
      h += Math.max(-0.3, Math.min(0.3, passos.acelera.gira * 0.1)) * passos.andar;
    } else {
      const { h: h1, v: v1 } = this.vagar(dt);
      // parado, olha em volta; andando, a cabeça entra na curva antes do corpo
      h = h1 * (1 - passos.andar) + Math.max(-0.45, Math.min(0.45, passos.acelera.gira * 0.17)) * passos.andar;
      v = v1 * (1 - passos.andar) + 0.05 * passos.andar + this.jeito.cabeca * mistura(0.5, 1, passos.andar);
    }
    const [hl, vl] = [Math.max(-1.25, Math.min(1.25, h)), Math.max(-0.5, Math.min(0.6, v))];
    const rapido = 1 - Math.exp(-dt * 6.5);
    this.olharH += (hl - this.olharH) * rapido;
    this.olharV += (vl - this.olharV) * rapido;
    const vira = this.olharH + x.vira;
    const baixa = this.olharV + x.baixa;
    // desconta quase todo o balanço do tronco: o olhar não chacoalha com o passo, mas a cabeça também não é um capacete parado no ar
    const tronco = juntar(juntar(p.ler(O.quadril), p.ler(O.cintura)), p.ler(O.peito));
    const [acena, torce, pende] = this.cabeceia;
    const quer = juntar(giro(0, vira * 0.88 + torce), giro(baixa * 0.9 + acena, 0, x.deita + pende - this.tombado * 0.35 * passos.andar));
    const falta = limitarGiro(juntar(inverso(tronco), quer), 0.95);
    p.por('pescoco', [falta[0] * 0.42, falta[1] * 0.42, falta[2] * 0.42, Math.sqrt(Math.max(0, 1 - 0.1764 * (falta[0] ** 2 + falta[1] ** 2 + falta[2] ** 2)))]);
    p.por('cabeca', juntar(inverso(p.ler(O.pescoco)), falta));

    const { cabeca } = e.medidas;
    p.mover('olhos', Math.max(-1, Math.min(1, (hl - this.olharH) * 2.4 + vira * 0.25)) * 0.0045 * cabeca, Math.max(-1, Math.min(1, -(vl - this.olharV) * 3 - baixa * 0.6)) * 0.003 * cabeca, 0);
    this.piscar -= dt;
    if (this.piscar < -0.16) this.piscar = 1.8 + Math.abs(Math.sin(this.relogio * 7.3 + this.feitio.atraso)) * 3.6;
    const fecha = this.piscar < 0 ? Math.sin((-this.piscar / 0.16) * Math.PI) : 0;
    const testa = x.testa + this.humor * 0.5;
    p.por('palpebra', giro(Math.max(fecha * PISCA, this.palpebra + 0.06 * Math.max(0, -testa) + Math.max(0, baixa) * 0.3) - Math.max(0, testa) * 0.12));
    p.mover('sobrancelha', 0, testa * 0.0062 * cabeca, 0);
    // o corpo em repouso vem com os lábios entreabertos: aqui eles se encostam
    p.por('boca', giro(Math.min(1, x.boca) * 0.22 - 0.022));
  }

  /** Quanto a bacia está abaixo da altura de quem estica as pernas, em metros de quem tem 1,70 m. O passo curto baixa menos. */
  private sobeDesce(): number {
    const { marcha, passada, corrida, fase, noChao } = this.passos;
    const curto = mistura(Math.min(1, (passada / 0.6) ** 2), 1, corrida);
    // quem corre mais que a gravação passa menos tempo no chão: o corpo sobe quando o pé daqui sai, não quando saiu o de lá
    const f = (fase * 2) % 1;
    const chao = Math.min(0.9, noChao * 2);
    const la = TROTE_NO_CHAO * 2;
    const f2 = f < chao ? (f / chao) * la : la + ((f - chao) / (1 - chao)) * (1 - la);
    const da = (Math.floor(fase * 2) + mistura(f, f2, corrida)) / 2;
    return (marcha.media[C.lugar + 1]! + marcha.corpo(da)[C.lugar + 1]! * this.feitio.molejo) * curto - AGACHA * corrida;
  }

  /** Quadril na altura que o passo pede, sem passar do que as pernas alcançam; e as pernas dobradas até os pés. */
  private pernas(dt: number, c: Corpo): void {
    const { pose: p, passos: s, armacao } = this;
    const { medidas: m, lugar, desvio } = this.esqueleto;
    const vira = deRumo(c.rumo);
    const q = juntar(vira, p.ler(O.quadril));
    const y0 = this.yChao!;
    const [px, , pz] = girarV(vira, [p.p[0]!, 0, p.p[2]!]);
    const alto = lugar[O.quadril]![1];
    // quem corre nunca estica a perna toda
    const max = (m.coxa + m.canela) * mistura(0.9985, 0.993, s.corrida);
    let cabe = Infinity;
    LADOS.forEach((l, i) => {
      const d = girarV(q, desvio[O[`coxa${l}` as Osso]]!);
      const a = s.alvos[i]!;
      const longe = Math.hypot(c.x + px + d[0] - a.tornozelo[0], c.z + pz + d[2] - a.tornozelo[2]);
      // o pé que está no ar só puxa o quadril quando vai encostar
      const desce = Math.max(0, -s.pes[i]!.degrau);
      const folga = a.noAr ? 0.3 * (1 - degrau(0.6 - 0.25 * desce, 1 - 0.1 * desce, s.pes[i]!.u)) * m.k : 0;
      cabe = Math.min(cabe, a.tornozelo[1] + Math.sqrt(Math.max(0.04, max * max - longe * longe)) - d[1] + folga);
    });
    // esticada demais, a perna solta o calcanhar antes de o corpo se agachar
    cabe = Math.max(cabe, y0 + alto - (0.09 + 0.25 * this.ladeira) * m.k - 0.9 * Math.abs(s.pes[0].y - s.pes[1].y));
    const quer = Math.min(cabe, y0 + alto + mistura(-0.004, this.sobeDesce(), degrau(0, 0.75, s.andar)) * m.k);
    const era = this.alturaQuadril === null || Math.abs(this.alturaQuadril - quer) > 0.4 ? quer : this.alturaQuadril;
    const y = Math.min(era + (quer - era) * (1 - Math.exp(-dt * 40)), cabe + 0.004);
    const cai = Math.max(mistura(1.7, 2.9, s.corrida), 1.5 * this.ladeira * Math.hypot(c.vx, c.vz));
    // nem para alcançar um degrau fundo o corpo cai de uma vez, e quando a perna afrouxa ele levanta com calma, não num pulo
    this.alturaQuadril = Math.min(Math.max(y, era - Math.max(0.004, dt * Math.min(cai, Math.max(0, -this.subindo) + dt * CAI))), era + (this.subindo < 0 ? dt * (this.subindo + dt * AMORTECE) : Math.max(0.0005, dt * (this.subindo + dt * 16))));
    if (dt > 1e-4) this.subindo = (this.alturaQuadril - era) / dt;
    p.p[1] = this.alturaQuadril - y0 - alto;
    const raiz: V3 = [c.x + px, this.alturaQuadril, c.z + pz];
    const inv = inverso(q);
    LADOS.forEach((l, i) => {
      const a = s.alvos[i]!;
      const quadril = soma(raiz, girarV(q, desvio[O[`coxa${l}` as Osso]]!));
      const frentePe: V3 = [Math.sin(a.rumo), 0, Math.cos(a.rumo)];
      const frenteCorpo: V3 = [Math.sin(c.rumo), 0, Math.cos(c.rumo)];
      const polo: V3 = [frentePe[0] * 0.55 + frenteCorpo[0] * 0.45, 0.12, frentePe[2] * 0.55 + frenteCorpo[2] * 0.45];
      // no ar, o joelho nunca trava: longe demais, o pé vem para perto do corpo
      const u = a.noAr ? s.pes[i]!.u : 0;
      const vao = (m.coxa + m.canela) * (1 - 0.05 * degrau(0, 0.25, u) * degrau(0.85, 0.5, u) - 0.012 * s.corrida * degrau(0.5, 0.8, u));
      const [dx, dy, dz] = [a.tornozelo[0] - quadril[0], a.tornozelo[1] - quadril[1], a.tornozelo[2] - quadril[2]];
      const longe = Math.hypot(dx, dy, dz);
      // e nunca dobra mais do que gente dobra: perto demais, o pé desce
      const falta = Math.max(a.noAr ? (0.37 * (m.coxa + m.canela)) / longe : 0, Math.min(1, vao / longe));
      const { cima, baixo } = dobrar(quadril, [quadril[0] + dx * falta, quadril[1] + dy * falta, quadril[2] + dz * falta], m.coxa, m.canela, polo);
      this.porPerna(l, inv, cima, baixo, a.rumo, a.inclina, a.ponta);
    });
    armacao.resolver(p, [c.x, y0, c.z], vira);
  }

  /** Leva a mão até um ponto do mundo (capô, maçaneta), com o corpo já resolvido. */
  alcancar(l: 'E' | 'D', ponto: V3, forca: number, c: Corpo): void {
    const { armacao: a, pose: p } = this;
    const { medidas: m } = this.esqueleto;
    const braco = `braco${l}` as Osso;
    const ombro = a.onde(braco);
    const mao = a.onde(`mao${l}` as Osso);
    const alvo: V3 = [mistura(mao[0], ponto[0], forca), mistura(mao[1], ponto[1], forca), mistura(mao[2], ponto[2], forca)];
    const s = l === 'E' ? 1 : -1;
    const fora: V3 = [Math.cos(c.rumo) * s * 0.7 - Math.sin(c.rumo) * 0.5, -0.8, -Math.sin(c.rumo) * s * 0.7 - Math.cos(c.rumo) * 0.5];
    const { cima, baixo } = dobrar(ombro, alvo, m.braco, m.antebraco, fora, -1);
    const pai = a.virado(`ombro${l}` as Osso);
    p.por(braco, misturaQ(p.ler(O[braco]), juntar(inverso(pai), cima), forca));
    p.por(`antebraco${l}` as Osso, misturaQ(p.ler(O[`antebraco${l}` as Osso]), juntar(inverso(cima), baixo), forca));
    a.resolver(p, [c.x, this.yChao ?? c.y, c.z], deRumo(c.rumo));
  }
}

export const girarV = (q: Quat, v: V3): V3 => {
  const [a, b, c, w] = q;
  const tx = 2 * (b * v[2] - c * v[1]);
  const ty = 2 * (c * v[0] - a * v[2]);
  const tz = 2 * (a * v[1] - b * v[0]);
  return [v[0] + w * tx + b * tz - c * ty, v[1] + w * ty + c * tx - a * tz, v[2] + w * tz + a * ty - b * tx];
};

/** Ninguém dobra o pescoço além disto, nem deitado. */
const limitarGiro = (q: Quat, max: number): Quat => {
  const s = q[3] < 0 ? -1 : 1;
  const sen = Math.hypot(q[0], q[1], q[2]);
  if (2 * Math.atan2(sen, Math.abs(q[3])) <= max) return q;
  const k = (s * Math.sin(max / 2)) / sen;
  return [q[0] * k, q[1] * k, q[2] * k, Math.cos(max / 2)];
};

const misturaQ = (a: Quat, b: Quat, t: number): Quat => {
  const s = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3] < 0 ? -t : t;
  const r = [0, 1, 2, 3].map((i) => a[i]! * (1 - t) + b[i]! * s) as [number, number, number, number];
  const n = Math.hypot(...r) || 1;
  return [r[0] / n, r[1] / n, r[2] / n, r[3] / n];
};
