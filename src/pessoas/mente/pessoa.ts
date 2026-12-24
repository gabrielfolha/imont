import { sorteio } from '../../cenario/ruido';
import { type V3, limitar } from '../../fisica/matematica';
import { type NomeGesto, type Objeto, gesto } from '../anim/gestos';
import { type Jeito, jeitoDe } from '../anim/jeitos';
import { menorAngulo } from '../anim/passos';
import type { Aparencia } from '../aparencia';
import type { Assento } from '../assento';
import { type Ocasiao, frase } from '../falas';
import { type Vizinho, desviar } from './desvio';
import { type Forma2, distancia } from './plano';
import type { Lugar, Trajeto } from './rede';
import { type CarroVisto, aproximar, velocidade, vezDeAtravessar } from './transito-perto';

/** O que quem está na rua percebe em volta neste instante. */
export interface EmVolta {
  carros: readonly CarroVisto[];
  parados(x: number, z: number, raio: number, saida: Forma2[], rente?: boolean): Forma2[];
  pessoas: readonly Pessoa[];
  /** Quem anda por ali sem ser da multidão: o jogador a pé. */
  outros: readonly Vizinho[];
  avisar(tipo: TipoEvento, quem: Pessoa, carro?: CarroVisto): void;
  /** O boneco do farol desta faixa e os segundos até ele mudar; nulo onde não tem farol. */
  farolDePe(travessia: string): FarolDePe | null;
}

export interface FarolDePe {
  cor: 'verde' | 'pisca' | 'vermelho';
  resta: number;
}

export type TipoEvento = 'susto' | 'encostou' | 'reclamou' | 'agradeceu' | 'atropelado' | 'levantou' | 'fotografou';

/** A pancada de um carro em alguém. */
export interface Golpe {
  /** Velocidade do carro, m/s. */
  vx: number;
  vz: number;
  /** Do carro para a pessoa. */
  nx: number;
  nz: number;
  /** Velocidade com que os dois se aproximavam, m/s. */
  forca: number;
}

/** Abaixo disto (m/s) o carro só empurra. */
const DERRUBA = 1.4;

export interface Parada {
  /** Segundos que ainda fica. */
  resta: number;
  /** Para onde vira o corpo, ou nulo para ficar como está. */
  rumo: number | null;
  gesto: NomeGesto | null;
  /** Fica neste ponto: se sair para dar passagem, volta. */
  x: number;
  z: number;
}

const RAIO = 0.25;
const PENSAR = 0.12;
/** Metros entre dois que andam juntos, e a meia largura da calçada em que não cabem lado a lado. */
const [JUNTO, ESTREITA] = [0.68, 0.8];
/** Na faixa ninguém passeia: quem anda devagar aperta o passo até aqui, em m/s, ou o verde nunca lhe bastaria. */
const NA_FAIXA = 1.2;

/** Uma pessoa a pé: anda pelo trajeto, desvia, espera a vez de atravessar e reage a carro. Não sabe de desenho. */
export class Pessoa implements Vizinho {
  readonly raio = RAIO;
  readonly sorte: () => number;
  vx = 0;
  vz = 0;
  /** Como anda: o passo, a postura e as mãos. */
  readonly jeito: Jeito;
  /** Quanto anda por segundo quando não tem pressa. */
  ritmo: number;
  trajeto: Trajeto | null = null;
  /** Metros já andados no trajeto. */
  s = 0;
  /** Que lado da calçada prefere, de -1 a 1. */
  lado: number;
  parada: Parada | null = null;
  gesto: NomeGesto | null = null;
  /** O que aparece na mão durante o gesto, se não for o de costume. */
  objeto: Objeto | undefined = undefined;
  /**
   * Quem manda no corpo. A mente é o comum; numa `cena` ela vai aonde a cena diz, sem desviar; no `carro` está
   * passando pela porta ou sentada, e `fora` não está à vista de ninguém.
   */
  guia: 'mente' | 'cena' | 'carro' | 'fora' = 'mente';
  /** O banco em que está sentada, ou se sentando. */
  assento: Assento | null = null;
  /** Altura do chão do lugar em que está, onde o chão visto de cima pode ser um telhado. */
  piso: number | null = null;
  /** Anda no asfalto, ao lado de um carro parado: quem dirige tem de vê-la. */
  naPista = false;
  /** Para onde olha: x, altura acima do chão dali, z. */
  olhar: V3 | null = null;
  humor = 0;
  sacolas = { E: 0, D: 0 };
  /** Mexe no celular enquanto anda, e demora mais para notar os carros. */
  distraida = false;
  /** Anda falando ao telefone. */
  chamada = false;
  /** Vai junto com esta pessoa, ao lado dela, que é quem escolhe o caminho. */
  par: Pessoa | null = null;
  /** Vezes o tempo que leva para sair da frente de um carro: com 0 nunca é pega de surpresa, infinito nunca sai. */
  reflexo = 1;
  /** Esperando para atravessar, há quantos segundos. */
  esperando = 0;
  /** Lugar do último destino, para a rotina escolher outro. */
  destino: Lugar | null = null;
  /** Segundos querendo andar sem sair do lugar. */
  empacada = 0;
  /** Onde estava no passo anterior, para desenhar sem tranco. */
  readonly antes: { x: number; z: number; rumo: number };
  /** Derrubada por um carro: quem manda no corpo é a queda, até ela chamar `levantar`. */
  caida: Golpe | null = null;
  /** Na queda, já está se erguendo e pode ser derrubada de novo. */
  vulneravel = false;
  /** Quantas vezes já foi derrubada; muda a cada pancada, para a queda recomeçar. */
  pancadas = 0;
  /** Depois do tombo sai mancando: de 1 a 0, por uns metros. */
  manca = 0;
  /** O que está dizendo, e até quando. */
  fala: { texto: string; resta: number } | null = null;
  /** Quanto resta da paciência de quem espera alguma coisa, de 1 a 0, para mostrar; nulo não espera nada. */
  paciencia: number | null = null;
  /** Há quantos segundos vem um carro para cima, e quantos ela leva para se mexer. */
  private ameaca = { ha: 0, demora: 0, passou: 9, congela: false };
  /** O carro vem vindo e ela ainda não se deu conta. */
  private alheia = false;
  private gestoAte = 0;
  private relogio = 0;
  private pensa: number;
  private quer = { vx: 0, vz: 0 };
  private liberada: string | null = null;
  private livreHa = 0;
  /** Desta vez não espera o boneco verde. */
  private atrevida = false;
  private reclamou = -99;
  /** Do que vai reclamar na próxima bronca. */
  private assunto: Ocasiao = 'susto';
  /** Bronca guardada para logo depois do susto. */
  private broncaEm = Infinity;
  private assustou = -99;
  private agradeceu = '';
  private olhouAte = 0;
  private marco = { s: 0, t: 0 };
  private carroPerto: CarroVisto | null = null;
  private readonly perto: Forma2[] = [];

  constructor(readonly id: number, readonly aparencia: Aparencia, public x: number, public z: number, public rumo: number, semente: number) {
    this.sorte = sorteio(semente * 31 + 7);
    this.jeito = jeitoDe(aparencia, id);
    this.ritmo = this.jeito.passo + this.sorte() * 0.16 - 0.08;
    this.lado = this.sorte() * 1.7 - 0.85;
    this.pensa = this.sorte() * PENSAR;
    this.antes = { x, z, rumo };
  }

  get cabeca(): V3 {
    return [this.x, this.aparencia.altura * 0.92, this.z];
  }

  /** Aparece noutro lugar de uma vez, sem nada do que estava fazendo. */
  largar(x: number, z: number, rumo: number): void {
    Object.assign(this, { x, z, rumo, vx: 0, vz: 0, trajeto: null, parada: null, destino: null, olhar: null, gesto: null, fala: null, distraida: false, chamada: false, par: null, assento: null, piso: null });
    this.naPista = false;
    this.gestoAte = this.esperando = this.empacada = 0;
    this.broncaEm = Infinity;
    this.liberada = null;
    this.quer = { vx: 0, vz: 0 };
    Object.assign(this.antes, { x, z, rumo });
  }

  /** Segue por um caminho novo a partir de onde está. */
  seguir(t: Trajeto): void {
    this.trajeto = t;
    this.s = 0;
    this.parada = null;
    this.liberada = null;
    this.esperando = this.empacada = 0;
    this.marco = { s: 0, t: this.relogio };
  }

  /** Para onde está, por `segundos`. */
  ficar(segundos: number, nome: NomeGesto | null = null, rumo: number | null = null): void {
    this.parada = { resta: segundos, rumo, gesto: nome, x: this.x, z: this.z };
  }

  /** Gesto por cima do que estiver fazendo; o que acaba sozinho sai no tempo dele. */
  fazer(nome: NomeGesto, segundos = gesto(nome).dura, objeto?: Objeto): void {
    this.gesto = nome;
    this.objeto = objeto;
    this.gestoAte = this.relogio + Math.min(segundos, 600);
  }

  get gesticulando(): boolean {
    return this.relogio < this.gestoAte;
  }

  passo(dt: number, m: EmVolta): void {
    this.relogio += dt;
    if (this.fala && (this.fala.resta -= dt) <= 0) this.fala = null;
    if (this.caida) return this.noChao(m);
    if (this.guia !== 'mente') {
      if (!this.gesticulando) this.gesto = null;
      // na rua, no meio da cena, um carro ainda derruba
      if (this.guia === 'cena' && this.levarPancada(m)) this.guia = 'mente';
      return;
    }
    Object.assign(this.antes, { x: this.x, z: this.z, rumo: this.rumo });
    if (!this.gesticulando) this.gesto = this.parada?.gesto ?? (!this.trajeto ? null : this.chamada ? 'telefone' : this.distraida && !this.esperando ? 'celular' : null);
    const perigo = this.notarCarros(dt, m);
    const alvo = this.vontade(dt, m);
    this.pensa -= dt;
    if (this.pensa <= 0 || perigo) {
      this.pensa = PENSAR;
      this.quer = this.decidir(alvo, perigo, m);
    }
    this.mover(dt, perigo, m);
    this.virar(dt, alvo);
    this.contarEmpacada();
  }

  dizer(texto: string, segundos = 1.6 + texto.length * 0.06): void {
    this.fala = { texto, resta: segundos };
  }

  /** Olha para este carro por um tempo, sem parar o que está fazendo. */
  reparar({ forma }: CarroVisto, segundos: number): void {
    this.fitar([forma.x, 0.9, forma.z], segundos);
  }

  /** Olha para um ponto (a altura é a partir do chão dali) por um tempo. */
  fitar(onde: V3, segundos: number): void {
    this.olhar = onde;
    this.olhouAte = this.relogio + segundos;
  }

  /** Uma batida ali perto: quem passa para um pouco e olha, se não está no meio da rua. */
  espiar(x: number, z: number, segundos: number): void {
    if (this.caida || this.guia !== 'mente' || !this.trajeto || this.parada || this.esperando || this.gesticulando) return;
    if (this.trajeto.trecho(this.s).travessia || this.trajeto.trecho(this.s + 1).travessia) return;
    this.distraida = false;
    this.ficar(segundos, null, Math.atan2(x - this.x, z - this.z));
    this.fazer('olharCarro');
    this.fitar([x, 0.8, z], segundos);
  }

  /** Está caída. Enquanto se levanta, outra pancada derruba de novo. */
  private noChao(m: EmVolta): void {
    if (this.vulneravel) this.levarPancada(m, 0.1);
  }

  /** Se algum carro bateu com força, cai. */
  private levarPancada(m: EmVolta, folga = 0): boolean {
    for (const c of m.carros) {
      const p = distancia(c.forma, this.x, this.z);
      if (p.d >= this.raio + folga) continue;
      const doCarro = c.vx * p.nx + c.vz * p.nz;
      const forca = doCarro - this.vx * p.nx - this.vz * p.nz;
      // quem corre para cima do carro não é atropelado por ele
      if (doCarro < DERRUBA * 0.8 || forca < DERRUBA) continue;
      this.derrubar({ vx: c.vx, vz: c.vz, nx: p.nx, nz: p.nz, forca }, m, c);
      return true;
    }
    return false;
  }

  derrubar(g: Golpe, m: EmVolta, c?: CarroVisto): void {
    this.caida = g;
    this.pancadas++;
    this.vulneravel = false;
    this.trajeto = this.parada = this.destino = this.olhar = this.liberada = this.assento = this.par = null;
    this.gesto = this.fala = null;
    this.gestoAte = this.esperando = this.empacada = 0;
    this.broncaEm = Infinity;
    this.assustou = this.relogio;
    this.humor = -1;
    this.distraida = this.chamada = false;
    m.avisar('atropelado', this, c);
  }

  /** A queda acabou: de pé outra vez, sacode a roupa, reclama e sai mancando. */
  levantar(m: EmVolta, sobre: Ocasiao): void {
    const { forca } = this.caida ?? { forca: 0 };
    this.caida = null;
    this.vulneravel = false;
    this.quer = { vx: 0, vz: 0 };
    this.vx = this.vz = 0;
    this.manca = Math.min(1, 0.35 + forca / 9);
    this.fazer('limpar');
    this.broncaEm = this.relogio + gesto('limpar').dura;
    this.assunto = sobre;
    this.ameaca.passou = 9;
    m.avisar('levantou', this);
  }

  /** Viu alguém ser derrubado ali perto. */
  espantar(x: number, z: number): void {
    if (this.caida || this.guia !== 'mente') return;
    const longe = Math.hypot(this.x - x, this.z - z);
    this.distraida = false;
    this.olhar = [x, 0.7, z];
    this.olhouAte = this.relogio + 4.5;
    if (longe < 8 && !this.gesticulando) this.fazer('susto');
  }

  /** O carro que importa, o susto e o olhar. Devolve se tem de sair da frente. */
  private notarCarros(dt: number, m: EmVolta): boolean {
    let perigo = false;
    this.carroPerto = null;
    let importa = 0;
    for (const c of m.carros) {
      const v = velocidade(c);
      const longe = Math.hypot(c.forma.x - this.x, c.forma.z - this.z);
      if (longe > 32) continue;
      // longe demais para chegar nela nos próximos instantes
      const a = v > 0.25 && longe < v * 2.2 + 9 ? aproximar(c, this.x, this.z, this.vx, this.vz, this.raio) : { d: Infinity, t: 0 };
      if (a.d < 0.45 && a.t < 1.9 && v > 0.8) perigo = true;
      if (v > 2.2 && a.d < 0.35 && a.t < (this.distraida ? 0.55 : 1) && this.relogio - this.assustou > 5) this.assustar(m, c);
      // chama a atenção quem vem vindo, quem passa rápido e quem manobra ali do lado
      const vem = v > 0.3 && (c.vx * (this.x - c.forma.x) + c.vz * (this.z - c.forma.z)) / (v * (longe || 1)) > 0.25;
      const peso = v < 0.3 ? 0 : (vem ? 1 : 0.45) * Math.min(1.5, 0.4 + v / 6) * (1 - longe / (vem ? 26 : 11));
      if (peso > importa) [importa, this.carroPerto] = [peso, c];
    }
    const nota = this.distraida ? 0.62 : 0.24;
    if (this.carroPerto && importa > nota) this.olhouAte = this.relogio + 0.9;
    if (this.relogio > this.olhouAte) this.olhar = null;
    else if (this.carroPerto && importa > nota) this.olhar = [this.carroPerto.forma.x, 1.05, this.carroPerto.forma.z];
    if (this.relogio > this.reclamou + 4 && this.broncaEm === Infinity) this.humor += (0 - this.humor) * 0.02;
    return this.reagir(dt, perigo);
  }

  /** Ninguém sai da frente no mesmo instante: a distraída demora mais, e tem quem congele de susto. */
  private reagir(dt: number, perigo: boolean): boolean {
    const a = this.ameaca;
    if (!perigo) {
      a.passou += dt;
      this.alheia = false;
      return false;
    }
    if (a.passou > 1) {
      const lento = this.aparencia.idade === 'idoso' ? 0.25 : 0;
      a.demora = this.reflexo * (lento + (this.distraida ? 1.15 + this.sorte() * 0.8 : 0.3 + this.sorte() * 0.5));
      a.congela = this.sorte() < 0.16 && this.reflexo > 0;
      a.ha = 0;
    }
    a.passou = 0;
    a.ha += dt;
    // o susto acorda qualquer um, menos quem congelou
    if (this.relogio - this.assustou < 0.1 && !a.congela && this.reflexo <= 1) a.demora = Math.min(a.demora, a.ha + 0.2);
    this.alheia = a.ha < a.demora + (a.congela ? 0.9 : 0);
    return !this.alheia;
  }

  private assustar(m: EmVolta, c: CarroVisto): void {
    this.assustou = this.relogio;
    this.distraida = false;
    this.fazer('susto');
    this.olhouAte = this.relogio + 4;
    this.humor = -1;
    this.broncaEm = this.relogio + 0.9;
    m.avisar('susto', this, c);
  }

  /** Depois do susto, ou com alguém parado em cima da faixa, vem a bronca. */
  private bronca(m: EmVolta, c: CarroVisto | null): void {
    this.reclamou = this.relogio;
    this.broncaEm = Infinity;
    this.humor = -1;
    this.fazer(this.sorte() < 0.5 ? 'reclamar' : 'xingar');
    this.dizer(frase(this.assunto, this.sorte));
    this.assunto = 'susto';
    if (c) this.olhar = [c.forma.x, 1.05, c.forma.z];
    this.olhouAte = this.relogio + 3;
    m.avisar('reclamou', this, c ?? undefined);
  }

  /** Velocidade que gostaria de ter agora, antes de desviar de qualquer coisa. */
  private vontade(dt: number, m: EmVolta): { vx: number; vz: number; rumo: number | null } {
    if (this.relogio >= this.broncaEm && !this.gesticulando) this.bronca(m, this.carroPerto ?? this.maisPerto(m.carros));
    // de cara fechada, termina a bronca antes de andar; e depois do tombo, primeiro sacode a roupa
    const brigando = this.gesticulando && (this.gesto === 'reclamar' || this.gesto === 'xingar' || (this.gesto === 'limpar' && this.manca > 0));
    if (brigando && !this.liberada) return { vx: 0, vz: 0, rumo: this.olhar ? Math.atan2(this.olhar[0] - this.x, this.olhar[2] - this.z) : null };
    if (this.par) return this.aoLado(this.par);
    if (this.parada) return this.ficando(dt);
    const t = this.trajeto;
    if (!t) return { vx: 0, vz: 0, rumo: null };
    this.s = t.andado(this.x, this.z, this.s);
    let falta = t.total - this.s;
    if (falta < 0.35) {
      this.trajeto = null;
      return { vx: 0, vz: 0, rumo: null };
    }
    const para = this.naFaixa(dt, m);
    if (para !== null) falta = para - this.s;
    const trecho = t.trecho(this.s + 0.6);
    const olhe = t.em(Math.min(this.s + 1.2, this.s + Math.max(0.05, falta)));
    const lado = this.lado * Math.max(0.1, trecho.meia - 0.32);
    const [ax, az] = [olhe.x + olhe.dz * lado - this.x, olhe.z - olhe.dx * lado - this.z];
    const d = Math.hypot(ax, az) || 1;
    // na faixa aperta o passo, ainda mais com o boneco piscando
    const cruza = this.liberada !== null && !!trecho.travessia;
    const pressa = cruza ? Math.max(this.ritmo, NA_FAIXA) * ((m.farolDePe(this.liberada!)?.cor ?? 'verde') === 'verde' ? 1.12 : 1.4) : this.ritmo * (this.distraida ? 0.84 : 1);
    const passo = pressa * (1 - 0.45 * this.manca);
    const v = Math.min(passo, Math.sqrt(Math.max(0, falta - 0.05) * 2.2));
    const rumo = para !== null && falta < 0.5 ? Math.atan2(olhe.dx, olhe.dz) : null;
    if (falta < 0.12) return { vx: 0, vz: 0, rumo };
    return { vx: (ax / d) * v, vz: (az / d) * v, rumo };
  }

  /** Ao lado de quem ela acompanha, do lado do meio da calçada; na estreita, logo atrás. */
  private aoLado(o: Pessoa): { vx: number; vz: number; rumo: number | null } {
    const t = o.trajeto;
    if (!t) return { vx: 0, vz: 0, rumo: null };
    const [{ dx, dz }, { meia, travessia }] = [t.em(o.s), t.trecho(o.s)];
    const [lado, atras] = meia > ESTREITA || travessia ? [o.lado > 0 ? -JUNTO : JUNTO, 0] : [0, JUNTO * 1.4];
    const [fx, fz] = [o.x + dz * lado - dx * atras - this.x, o.z - dx * lado - dz * atras - this.z];
    const anda = Math.hypot(o.vx, o.vz);
    if (anda < 0.1 && Math.hypot(fx, fz) < 0.3) return { vx: 0, vz: 0, rumo: Math.atan2(dx, dz) };
    const [vx, vz] = [o.vx + fx * 1.5, o.vz + fz * 1.5];
    const k = Math.min(1, (anda + 0.7) / (Math.hypot(vx, vz) || 1));
    return { vx: vx * k, vz: vz * k, rumo: null };
  }

  private ficando(dt: number): { vx: number; vz: number; rumo: number | null } {
    const p = this.parada!;
    p.resta -= dt;
    if (p.resta <= 0) {
      this.parada = null;
      return { vx: 0, vz: 0, rumo: null };
    }
    const [dx, dz] = [p.x - this.x, p.z - this.z];
    const d = Math.hypot(dx, dz);
    if (d < (Math.hypot(this.vx, this.vz) > 0.1 ? 0.12 : 0.55)) return { vx: 0, vz: 0, rumo: p.rumo };
    const v = Math.min(this.ritmo * 0.8, d * 1.6);
    return { vx: (dx / d) * v, vz: (dz / d) * v, rumo: null };
  }

  /** Beira da faixa: espera a vez, agradece quem parou e reclama de quem parou em cima. Devolve onde parar, ou nulo. */
  private naFaixa(dt: number, m: EmVolta): number | null {
    const t = this.trajeto!;
    const aqui = t.trecho(this.s);
    if (aqui.travessia && this.liberada === aqui.travessia.id) return null;
    // empurrada para dentro da faixa antes da hora, continua esperando na beira
    const p = aqui.travessia && this.s - aqui.s0 < 1 ? aqui : t.proximaTravessia(this.s);
    if (!p || p.s0 - this.s > 2.4) return null;
    const leva = (p.s1 - p.s0) / Math.max(this.ritmo, NA_FAIXA) + 0.4;
    const farol = m.farolDePe(p.travessia!.id);
    const fechado = !!farol && (farol.cor === 'vermelho' || farol.resta < leva);
    // um ou outro atravessa com o boneco vermelho, se a rua está vazia mesmo
    const { vez, carro } = vezDeAtravessar(p.travessia!, fechado ? leva * 1.7 : leva, m.carros);
    this.livreHa = vez === 'livre' ? this.livreHa + dt : 0;
    const chegou = p.s0 - this.s < 0.5;
    this.esperando = chegou ? this.esperando + dt : 0;
    if (chegou && farol && this.esperando - dt <= 0) this.atrevida = this.sorte() < 0.1;
    if (chegou) this.olharOsDoisLados(p.travessia!.pontos, carro);
    if (fechado && !(this.atrevida && this.esperando > 3)) return p.s0;
    if (vez === 'parado em cima' && this.esperando > 1.2) {
      if (this.relogio - this.reclamou > 14) {
        this.assunto = 'faixa';
        this.bronca(m, carro);
      }
      // paciência tem limite: dá a volta no carro
      if (this.esperando > 4) return this.liberar(p.travessia!.id, m);
    }
    if (chegou && this.livreHa > 0.45) return this.liberar(p.travessia!.id, m);
    return p.s0;
  }

  private liberar(id: string, m: EmVolta): null {
    const parou = m.carros.find((c) => velocidade(c) < 1.2 && Math.hypot(c.forma.x - this.x, c.forma.z - this.z) < 11);
    if (parou && this.esperando > 1 && this.agradeceu !== id && this.humor >= -0.2) {
      this.agradeceu = id;
      this.fazer('acenar', 1.6);
      this.olhar = [parou.forma.x, 1.1, parou.forma.z];
      this.olhouAte = this.relogio + 1.6;
      this.humor = 0.8;
      m.avisar('agradeceu', this, parou);
    }
    this.liberada = id;
    this.esperando = 0;
    return null;
  }

  private olharOsDoisLados([a, b]: readonly [V3, V3], carro: CarroVisto | null): void {
    this.olhouAte = this.relogio + 0.4;
    if (carro) return void (this.olhar = [carro.forma.x, 1.05, carro.forma.z]);
    const [dx, dz] = [b[0] - a[0], b[2] - a[2]];
    const l = Math.hypot(dx, dz) || 1;
    const s = Math.sin(this.relogio * 2.4) > 0 ? 1 : -1;
    this.olhar = [(a[0] + b[0]) / 2 - (dz / l) * 14 * s, 1.2, (a[2] + b[2]) / 2 + (dx / l) * 14 * s];
  }

  private maisPerto(carros: readonly CarroVisto[]): CarroVisto | null {
    const longe = (c: CarroVisto) => Math.hypot(c.forma.x - this.x, c.forma.z - this.z);
    return carros.reduce<CarroVisto | null>((a, c) => (longe(c) < Math.min(25, a ? longe(a) : Infinity) ? c : a), null);
  }

  private decidir(alvo: { vx: number; vz: number }, perigo: boolean, m: EmVolta): { vx: number; vz: number } {
    if (this.alheia && this.ameaca.congela) return { vx: 0, vz: 0 };
    const quieto = Math.hypot(alvo.vx, alvo.vz) < 0.05;
    // o carro que ela ainda não viu não entra na conta
    const carros = m.carros.filter((c) => Math.hypot(c.forma.x - this.x, c.forma.z - this.z) < 16 && !(this.alheia && velocidade(c) > 1.5));
    const vizinhos = [...m.pessoas, ...m.outros].filter((o) => o !== this && o !== this.par && (o as Partial<Pessoa>).par !== this && Math.hypot(o.x - this.x, o.z - this.z) < 4);
    if (quieto && !perigo && !carros.some((c) => distancia(c.forma, this.x, this.z).d < 1.2)) return { vx: 0, vz: 0 };
    const [t, aqui] = this.par ? [this.par.trajeto, this.par.s] : [this.trajeto, this.s];
    return desviar({
      x: this.x, z: this.z, raio: this.raio, querX: alvo.vx, querZ: alvo.vz, vx: this.quer.vx, vz: this.quer.vz, perigo, aflicao: Math.min(1, this.empacada / 2.5),
      parados: m.parados(this.x, this.z, 5, this.perto, true), vizinhos, carros,
      fora: (x, z) => {
        if (!t) return 0;
        const s = t.andado(x, z, aqui);
        const e = t.em(s);
        const passa = Math.hypot(x - e.x, z - e.z) - t.trecho(s).meia + 0.2;
        return passa > 0 ? Math.min(2.2, passa * 1.8) : 0;
      },
    });
  }

  private mover(dt: number, perigo: boolean, m: EmVolta): void {
    const [dx, dz] = [this.quer.vx - this.vx, this.quer.vz - this.vz];
    const falta = Math.hypot(dx, dz);
    const muda = Math.min(1, ((perigo ? 12 : 3.6) * dt) / (falta || 1));
    this.vx += dx * muda;
    this.vz += dz * muda;
    this.x += this.vx * dt;
    this.z += this.vz * dt;
    this.manca = Math.max(0, this.manca - (Math.hypot(this.vx, this.vz) * dt) / 8);
    if (this.levarPancada(m)) return;
    for (const o of [...m.pessoas, ...m.outros]) {
      if (o === this) continue;
      const d = Math.hypot(this.x - o.x, this.z - o.z) || 1e-4;
      const entrou = this.raio + o.raio - 0.04 - d;
      if (entrou > 0) this.empurrar(((this.x - o.x) / d) * entrou * 0.5, ((this.z - o.z) / d) * entrou * 0.5);
    }
    for (const c of m.carros) {
      const p = distancia(c.forma, this.x, this.z);
      if (p.d >= this.raio) continue;
      this.empurrar(p.nx * (this.raio - p.d), p.nz * (this.raio - p.d));
      const bateu = -(this.vx - c.vx) * p.nx - (this.vz - c.vz) * p.nz;
      if (bateu > 0.4) {
        this.vx += p.nx * bateu;
        this.vz += p.nz * bateu;
        if (this.relogio - this.assustou > 2) {
          this.assustar(m, c);
          m.avisar('encostou', this, c);
        }
      }
    }
    // parede, poste e carro parado têm a última palavra
    for (const f of m.parados(this.x, this.z, 1.5, this.perto, true)) {
      const p = distancia(f, this.x, this.z);
      if (p.d < this.raio) this.empurrar(p.nx * (this.raio - p.d), p.nz * (this.raio - p.d));
    }
  }

  private empurrar(dx: number, dz: number): void {
    this.x += dx;
    this.z += dz;
  }

  private virar(dt: number, alvo: { rumo: number | null }): void {
    const v = Math.hypot(this.vx, this.vz);
    // no susto pula para trás sem dar as costas para o carro
    const pulando = this.gesto === 'susto' && this.gesticulando && this.olhar;
    let quer = this.rumo;
    if (pulando) quer = Math.atan2(this.olhar![0] - this.x, this.olhar![2] - this.z);
    else if (v > 0.22) quer = Math.atan2(this.vx, this.vz);
    else if (alvo.rumo !== null) quer = alvo.rumo;
    const falta = menorAngulo(quer - this.rumo);
    const max = (v > 0.22 ? 5.5 : 3.6) * dt;
    this.rumo = menorAngulo(this.rumo + limitar(falta * Math.min(1, dt * 9), -max, max));
  }

  /** Quem quer andar e não anda troca de lado; se não adiantar, a rotina manda para outro lugar. */
  private contarEmpacada(): void {
    if (!this.trajeto || this.parada || this.esperando || this.gesticulando) {
      this.marco = { s: this.s, t: this.relogio };
      this.empacada = 0;
      return;
    }
    if (this.s > this.marco.s + 0.4) this.marco = { s: this.s, t: this.relogio };
    const antes = this.empacada;
    this.empacada = this.relogio - this.marco.t;
    if (Math.floor(this.empacada / 1.6) > Math.floor(antes / 1.6)) this.lado = this.sorte() * 2 - 1;
  }
}
