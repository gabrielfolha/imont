import type { PontoDeGente } from '../marcos/conhecidos/marco';
import type { Multidao } from '../pessoas/mente/multidao';
import type { Pessoa } from '../pessoas/mente/pessoa';
import { distancia } from '../pessoas/mente/plano';
import { type Vaga, saiDirigindo } from '../real/parados';
import type { Porta } from '../real/portas';
import type { P2 } from '../transito/linha';
import { type Caixa, type Plano, caixaNoEixo, entrar, sair } from '../transito/manobra';
import type { Motorista, Ocupa } from '../transito/motorista';
import type { Via } from '../transito/rede';
import { distancias, rumoA } from '../transito/rumo';
import type { Transito } from '../transito/transito';
import { PERTO_DA_CALCADA, type Relogio, type Roteiro, esperar, paraDentro, reto, seguir, sumir } from './andar';
import { type Vagas, eixoDeTras } from './vagas';

/** Alguém que veio de carro fazer uma coisa ali perto, ou que volta para o carro que deixou na rua. */
export interface Visita {
  readonly m: Motorista;
  readonly dono: Pessoa;
  readonly vaga: Vaga;
  /** Aonde vai: uma porta, ou um lugar da praça. */
  readonly porta: Porta | null;
  banco: PontoDeGente | null;
  /** Já parou na vaga, ou ainda não saiu dela. */
  naVaga: boolean;
}

/** Como se desce do carro e se entra nele: a tela mostra a porta abrindo. Acaba com a pessoa em pé, ou sentada. */
export interface Palco {
  descer(v: Visita, r: Relogio): Roteiro;
  entrar(v: Visita, r: Relogio): Roteiro;
}

/** Os bancos e cantos da praça, para quem estaciona só para ficar nela. */
export interface Praca {
  bancoPerto(x: number, z: number, raio: number, sorte: () => number): PontoDeGente | null;
  guardar(l: PontoDeGente, sim: boolean): void;
  passarUmTempo(p: Pessoa, l: PontoDeGente, r: Relogio, segundos: number): Roteiro;
}

/** A que distância de quem joga uma visita pode começar, em metros. */
const PERTO = { de: 14, ate: 95 };
/** Quanto se anda da vaga até a porta, no máximo. */
const A_PE = 60;
/** De que distância um motorista ainda vem para uma vaga, em metros de rua. */
const VEM_DE = 340;
/** Segundos procurando antes de desistir. */
const DESISTE = 150;
/** Segundos entre uma procura e outra. */
const PROCURA = 0.4;
/** Segundos lá dentro. */
const DEMORA = { min: 35, max: 170 };
/** Quantas visitas começadas por um carro que já estava parado. */
const DE_SAIDA = 0.4;
/** De quem estaciona perto da praça, quantos vão a ela mesmo havendo porta por ali. */
const PARA_A_PRACA = 0.3;
/** Vagas que a vida deixa abertas em volta de quem joga, para quem chega. */
const VAZIAS = 10;

/** Onde ninguém vê, a porta é só o tempo que se leva. */
export const NO_ESCURO: Palco = {
  *descer({ dono, m }, r) {
    yield* esperar(r, 2.4);
    dono.largar(...juntoDaPorta(m), m.pose.rumo);
    dono.guia = 'mente';
  },
  *entrar({ dono }, r) {
    sumir(dono);
    yield* esperar(r, 2.4);
  },
};

/** Em pé ao lado da porta de quem dirige. */
export function juntoDaPorta(m: Motorista): P2 {
  const { x, z, rumo } = m.pose;
  const l = m.veiculo.largura / 2 + 0.42;
  return [x + Math.cos(rumo) * l, z - Math.sin(rumo) * l];
}

const formaDe = (m: Motorista): Caixa => caixaNoEixo(m.veiculo, m.eixos()[1]);

/** As viagens com destino: quem chega de carro, estaciona, vai a uma porta e volta, e quem sai com o carro que estava parado. */
export class Visitas {
  readonly todas = new Set<Visita>();
  readonly contas = { chegaram: 0, sairam: 0, concluidas: 0, desistiram: 0, largadas: 0 };
  portas: readonly Porta[] = [];
  palco: Palco = NO_ESCURO;
  praca: Praca | null = null;
  /** Os carros de que se pode ver alguém descer; nulo: todos. */
  modelos: ReadonlySet<string> | null = null;
  /** Alguém apareceu de uma vez noutro lugar: o desenho dele tem de ir junto. */
  aoSurgir: (p: Pessoa) => void = () => undefined;
  /** Quantas ao mesmo tempo. */
  limite = 8;
  /** Este carro que o mapa deixou parado pode virar um carro da rua agora? */
  podePegar: (v: Vaga) => boolean = () => true;
  /** Ninguém está vendo este ponto. */
  escondido: (x: number, z: number) => boolean = () => true;
  private readonly roteiros = new Map<Visita, Roteiro>();
  private readonly r: Relogio = { dt: 0 };
  private procura = 0;

  /** `donos` são as pessoas que saem dos carros, uma para cada cara que aparece ao volante. */
  constructor(private readonly transito: Transito, private readonly gente: Multidao, readonly vagas: Vagas, private readonly donos: readonly Pessoa[], private readonly sorte: () => number) {
    for (const p of donos) sumir(p);
    transito.parados = (x, z, raio) => vagas.formasPerto(x, z, raio);
  }

  passo(dt: number, x: number, z: number): void {
    this.r.dt = dt;
    for (const [v, roteiro] of this.roteiros) {
      // o carro que saiu de vista vai para outra rua, às vezes no mesmo passo: já dirige lá longe, e não está mais na vaga
      const levado = v.naVaga && (v.m.solto || !v.m.naVaga || !this.transito.naRua(v.m));
      if (levado) this.largar(v);
      else if (roteiro.next().done) this.encerrar(v);
    }
    if ((this.procura -= dt) > 0 || this.todas.size >= this.limite) return;
    this.procura = PROCURA;
    this.repor(x, z);
    if (this.sorte() < DE_SAIDA) this.chamarDono(x, z);
    else this.chamarCarro(x, z);
  }

  private comecar(v: Visita, roteiro: Roteiro): void {
    this.todas.add(v);
    this.vagas.reservadas.add(v.vaga.id);
    if (v.banco) this.praca?.guardar(v.banco, true);
    this.roteiros.set(v, roteiro);
  }

  private encerrar(v: Visita): void {
    this.roteiros.get(v)?.return();
    this.todas.delete(v);
    this.roteiros.delete(v);
    this.vagas.reservadas.delete(v.vaga.id);
    if (v.banco) this.praca?.guardar(v.banco, false);
    if (this.vagas.ocupantes.get(v.vaga.id) === v.m) this.vagas.ocupantes.delete(v.vaga.id);
    v.m.naVaga = false;
    if (v.m.chegada) this.transito.desistir(v.m);
    // o batido sem ninguém dentro fica assim até o levarem
    if (!v.m.solto) v.m.vazio = false;
    if (v.dono.guia !== 'fora') sumir(v.dono);
  }

  /** Levaram o carro, ou bateram nele: o dono reclama se está por perto, e a visita acaba. */
  private largar(v: Visita): void {
    this.contas.largadas++;
    const { dono, m } = v;
    this.roteiros.get(v)?.return();
    if (!m.solto || dono.guia === 'fora') return this.encerrar(v);
    v.naVaga = false;
    this.roteiros.set(v, this.lamentar(v));
  }

  private *lamentar({ dono, m, porta }: Visita): Roteiro {
    const perto = (p: Porta) => Math.hypot(p.x - dono.x, p.z - dono.z);
    const entra = porta ?? this.portas.filter((p) => !p.aberto && this.lugar(p.x, p.z).longe < PERTO_DA_CALCADA).sort((a, b) => perto(a) - perto(b))[0];
    dono.trajeto = null;
    dono.guia = 'mente';
    dono.olhar = [m.pose.x, 0.8, m.pose.z];
    dono.fazer('susto');
    yield* esperar(this.r, 1.4);
    dono.fazer('reclamar');
    yield* esperar(this.r, 3);
    if (entra) yield* this.entrarNaPorta(dono, entra);
  }

  private um<T>(l: readonly T[]): T | undefined {
    return l[Math.floor(this.sorte() * l.length)];
  }

  private donoDe(m: Motorista): Pessoa | null {
    const p = m.carro && this.donos[m.carro.cara];
    if (m.carro && this.modelos && !this.modelos.has(m.carro.ficha)) return null;
    return p && p.guia === 'fora' && ![...this.todas].some((v) => v.dono === p) ? p : null;
  }

  /** Uma porta para onde ir a pé desta vaga: antes a loja, depois o prédio e a casa. */
  private portaPerto(vaga: Vaga): Porta | null {
    const [x, z] = this.vagas.ponto(vaga, 0, 1);
    // no posto se entra de carro: a pé, sumiria no meio do pátio
    const perto = this.portas.filter((p) => !p.aberto && Math.hypot(p.x - x, p.z - z) < A_PE * 0.7);
    const porta = this.um(perto.filter((p) => p.tipo !== 'casa')) ?? this.um(perto);
    if (!porta) return null;
    const [a, b] = [this.lugar(x, z), this.lugar(porta.x, porta.z)];
    // a calçada dali não está na rede de quem anda, ou a porta fica para dentro
    if (a.longe > PERTO_DA_CALCADA || b.longe > PERTO_DA_CALCADA) return null;
    const t = this.gente.caminhos.ir(a, b);
    return t && t.total < A_PE ? porta : null;
  }

  /** Uma vaga vazia por perto, e alguém da rua para vir a ela. */
  private chamarCarro(x: number, z: number): void {
    const vaga = this.um(this.vagas.lista.filter((v) => this.aoAlcance(v, x, z, PERTO.de) && this.vagas.livre(v)));
    if (!vaga) return;
    const porta = this.portaPerto(vaga);
    const banco = porta && this.sorte() > PARA_A_PRACA ? null : (this.praca?.bancoPerto(...this.vagas.ponto(vaga, 0, 1), A_PE * 0.7, this.sorte) ?? null);
    const via = (porta ?? banco) && this.vagas.faixa(vaga, this.transito.rede);
    if (!via) return;
    const mapa = distancias(this.transito.rede, via.id, VEM_DE);
    const [quem] = this.transito.motoristas
      .filter((m) => !m.linha && this.transito.livre(m) && this.donoDe(m))
      .map((m) => ({ m, longe: this.falta(m, via, mapa) }))
      .filter((q) => q.longe < VEM_DE)
      .sort((a, b) => a.longe - b.longe);
    const chega = quem && this.vagas.chegar(vaga, quem.m.veiculo, this.transito.rede);
    if (!chega) return;
    const { m } = quem;
    const t = m.rota.find((q) => q.via === via);
    if (t && t.ini + chega.plano.s - m.s < m.paraEm + 14) return;
    const v: Visita = { m, dono: this.donoDe(m)!, vaga, porta: banco ? null : porta, banco, naVaga: false };
    this.comecar(v, this.vir(v, via, chega.plano, mapa));
  }

  /** Metros até o começo desta via, para quem segue a rota que já escolheu. */
  private falta(m: Motorista, via: Via, mapa: ReadonlyMap<string, number>): number {
    const t = m.rota.find((q) => q.via === via) ?? m.rota.at(-1)!;
    return t.via === via ? t.ini - m.s : t.ini + t.via.linha.total - m.s + (mapa.get(t.via.id) ?? Infinity);
  }

  private aoAlcance(v: Vaga, x: number, z: number, de: number): boolean {
    const [vx, vz] = this.vagas.ponto(v, 0, 0);
    const d = Math.hypot(vx - x, vz - z);
    return d > de && d < PERTO.ate;
  }

  /** Um carro que o mapa deixou parado: o dono sai de uma porta e vem buscá-lo. */
  private chamarDono(x: number, z: number): void {
    const { vagas, transito } = this;
    const vaga = this.um(vagas.lista.filter((v) => v.parado && saiDirigindo(v.parado) && vagas.em(v) === v.parado && this.aoAlcance(v, x, z, PERTO.de) && vagas.sossegada(v) && this.podePegar(v)));
    if (!vaga) return;
    const carro = vaga.parado!;
    const m = transito.motoristas.find((q) => q.carro?.ficha === carro.ficha && !transito.naRua(q) && this.donoDe(q));
    const porta = m && this.portaPerto(vaga);
    const tras = eixoDeTras(carro, vagas.medidas(carro.ficha));
    const parte = porta && vagas.partir(vaga, m.veiculo, tras, transito.rede);
    if (!parte) return;
    if (!vagas.levar(vaga)) return;
    transito.estacionar(m, parte.via, parte.plano.s, sair(m.veiculo, parte.plano, tras, parte.via)!);
    m.carro!.cor = carro.cor;
    m.vazio = true;
    vagas.ocupantes.set(vaga.id, m);
    const v: Visita = { m, dono: this.donoDe(m)!, vaga, porta, banco: null, naVaga: true };
    this.comecar(v, this.voltar(v));
  }

  /** Vagas de sobra: o carro do mapa volta para a dele quando ninguém está vendo, e a rua não vai ficando vazia. */
  private repor(x: number, z: number): void {
    if (this.vagas.foram.size <= VAZIAS) return;
    for (const id of this.vagas.foram) {
      const v = this.vagas.lista.find((q) => q.id === id);
      if (v && (this.vagas.reservadas.has(id) || this.vagas.ocupantes.has(id))) continue;
      if (v) {
        const [vx, vz] = this.vagas.ponto(v, 0, -1);
        if (Math.hypot(vx - x, vz - z) < 50 || !this.escondido(vx, vz) || !this.vagas.livre(v) || this.vagas.estorva(v)(this.vagas.forma(v.parado!))) continue;
      }
      this.vagas.devolver(id);
      return;
    }
  }

  /** As faixas que a manobra toma: a da vaga e, se a frente varre a do lado, ela também. */
  private toma(via: Via, plano: Plano): Ocupa[] {
    const { de, ate } = plano;
    const saida: Ocupa[] = [{ via: via.id, de, ate }];
    const lado = this.transito.rede.vias.get((plano.lado < 0 ? via.aoLado?.esquerda : via.aoLado?.direita) ?? '');
    if (!plano.abre || !lado) return saida;
    const [a, b] = [via.linha.em(de), via.linha.em(ate)].map((p) => lado.linha.achar(p.x, p.z).s) as [number, number];
    saida.push({ via: lado.id, de: Math.min(a, b), ate: Math.max(a, b) });
    return saida;
  }

  private daParaTomar(m: Motorista, faixas: readonly Ocupa[], segundos: number, esperou: number): boolean {
    return faixas.every((f) => this.transito.brecha(m, f.via, f.de, f.ate, segundos, esperou));
  }

  /** Chega dirigindo, estaciona, faz o que veio fazer e vai embora. */
  private *vir(v: Visita, via: Via, plano: Plano, mapa: Map<string, number>): Roteiro {
    const { m, vaga } = v;
    const tras = eixoDeTras(this.vagas.lugar(vaga, m.veiculo), m.veiculo);
    const faixas = this.toma(via, plano);
    let esperou = 0;
    m.guia = rumoA(this.transito.rede, via.id, mapa);
    m.chegada = {
      via: via.id, plano,
      comecar: () => {
        // na baliza a frente do carro vai para a outra faixa: espera quem vem por ela
        if (!plano.frontal && !this.daParaTomar(m, faixas.slice(1), 7, esperou)) return (esperou += this.r.dt) < 25 ? 'espera' : 'não dá';
        const b = entrar(m.veiculo, plano, m.eixos()[1], tras, this.vagas.estorva(vaga), m.v);
        if (!b) return 'não dá';
        Object.assign(m, { manobra: b, ocupa: faixas });
        this.vagas.ocupantes.set(vaga.id, m);
        return 'foi';
      },
    };
    // pode dar a volta no fim de uma rua antes de chegar, ou ré para alguém passar: aquela manobra não é a da vaga
    for (let t = 0; !m.manobra || m.retorna || m.recua; t += this.r.dt) {
      if (t > DESISTE || !m.chegada || m.solto || !this.transito.naRua(m)) {
        this.contas.desistiram++;
        this.transito.desistir(m);
        return;
      }
      yield;
    }
    const b = m.manobra;
    while (!b.acabou) {
      // fecharam o caminho da vaga: ele seguiu pela rua
      if (m.manobra !== b) return void this.contas.desistiram++;
      yield;
    }
    v.naVaga = m.naVaga = true;
    m.seta = 0;
    this.contas.chegaram++;
    yield* esperar(this.r, 0.8 + this.sorte() * 1.5);
    yield* this.descer(v);
    const segundos = DEMORA.min + this.sorte() * (DEMORA.max - DEMORA.min);
    if (v.banco) {
      yield* this.praca!.passarUmTempo(v.dono, v.banco, this.r, segundos);
      v.banco = null;
    } else {
      yield* this.entrarNaPorta(v.dono, v.porta!);
      yield* esperar(this.r, segundos);
    }
    yield* this.voltar(v);
  }

  /** O pedaço de rua do lado da porta de quem dirige, para não abri-la em cima de quem passa. */
  private ladoDaPorta({ m, vaga }: Visita): Ocupa[] {
    const via = this.vagas.faixa(vaga, this.transito.rede);
    if (!via || this.portaNaCalcada(vaga)) return [];
    const { s } = via.linha.achar(...juntoDaPorta(m));
    return [{ via: via.id, de: s - 1.5, ate: s + 1.5 }];
  }

  /** O volante fica à esquerda: só quem para do lado esquerdo desce na calçada. */
  private portaNaCalcada = (v: Vaga): boolean => v.lado === v.sentido;

  private *descer(v: Visita): Roteiro {
    const { m, dono, vaga } = v;
    const lado = this.ladoDaPorta(v);
    for (let t = 0; !this.daParaTomar(m, lado, 3.5, t); t += this.r.dt) yield;
    m.vazio = true;
    yield* this.palco.descer(v, this.r);
    this.aoSurgir(dono);
    dono.naPista = !this.portaNaCalcada(vaga);
    yield* reto(this.r, dono, this.contorno(v, true));
    dono.naPista = false;
  }

  /** Da porta do carro até a calçada (ou o contrário), pela frente ou por trás do carro, por onde der para passar. */
  private contorno({ m, vaga }: Visita, saindo: boolean): P2[] {
    const forma = formaDe(m);
    const [s, k] = [Math.sin(forma.rumo), Math.cos(forma.rumo)];
    const em = (x: number, z: number): P2 => [forma.x + x * k + z * s, forma.z - x * s + z * k];
    const porta = juntoDaPorta(m);
    const calcada = this.vagas.ponto(vaga, 0, 0.75);
    let volta: P2[] = [];
    if (!this.portaNaCalcada(vaga)) {
      const [l, f] = [forma.hx + 0.42, forma.hz + 0.45];
      const vizinhos = this.vagas.vizinhos(vaga);
      const aperto = (q: 1 | -1) => Math.min(9, ...vizinhos.map((o) => distancia(o, ...em(0, f * q)).d));
      const q = aperto(1) > aperto(-1) - 0.3 ? 1 : -1;
      volta = [em(l, f * q), em(-l, f * q)];
    }
    return saindo ? [...volta, calcada] : [...volta.reverse(), porta];
  }

  private lugar(x: number, z: number): ReturnType<Multidao['caminhos']['achar']> {
    return this.gente.caminhos.achar(x, z);
  }

  private *entrarNaPorta(dono: Pessoa, porta: Porta): Roteiro {
    yield* seguir(dono, () => this.gente.caminhos.ir(this.lugar(dono.x, dono.z), this.lugar(porta.x, porta.z)));
    yield* reto(this.r, dono, [[porta.x, porta.z], paraDentro(porta)]);
    sumir(dono);
  }

  /** Sai da porta, se entrou numa, volta ao carro, entra nele e espera a vez de sair da vaga. */
  private *voltar(v: Visita): Roteiro {
    const { m, dono, vaga, porta } = v;
    if (porta) {
      dono.largar(...paraDentro(porta), porta.rumo);
      this.aoSurgir(dono);
      dono.guia = 'cena';
      if (this.sorte() < 0.35) dono.sacolas = { E: 1, D: 0 };
      yield* reto(this.r, dono, [[porta.x, porta.z]]);
    }
    const [cx, cz] = this.vagas.ponto(vaga, 0, 0.75);
    yield* seguir(dono, () => this.gente.caminhos.ir(this.lugar(dono.x, dono.z), this.lugar(cx, cz)));
    yield* reto(this.r, dono, [[cx, cz]]);
    dono.naPista = !this.portaNaCalcada(vaga);
    yield* reto(this.r, dono, this.contorno(v, false));
    yield* this.palco.entrar(v, this.r);
    sumir(dono);
    dono.sacolas = { E: 0, D: 0 };
    m.vazio = false;
    yield* esperar(this.r, 1 + this.sorte() * 2);
    yield* this.partir(v);
  }

  private *partir(v: Visita): Roteiro {
    const { m, vaga } = v;
    let parte: ReturnType<Vagas['partir']> = null;
    // alguém fechou a saída: espera desimpedir
    while (!(parte = this.vagas.partir(vaga, m.veiculo, m.eixos()[1], this.transito.rede))) yield* esperar(this.r, 1);
    const { via, plano } = parte;
    this.transito.estacionar(m, via, plano.s, sair(m.veiculo, plano, m.eixos()[1], via)!);
    m.seta = plano.lado > 0 ? -1 : 1;
    v.naVaga = true;
    yield* esperar(this.r, 1.2);
    const faixas = this.toma(via, plano);
    const { rede } = this.transito;
    m.pede = { faixas, desde: this.transito.tempo };
    for (let t = 0; !this.daParaTomar(m, faixas, 6, t); t += this.r.dt) {
      yield;
      // as ruas foram refeitas em volta de quem joga: os metros medidos nas antigas não servem mais
      if (rede !== this.transito.rede) return yield* this.partir(v);
    }
    v.naVaga = m.naVaga = false;
    m.pede = null;
    m.manobra!.presa = false;
    m.ocupa = faixas;
    const b = m.manobra!;
    while (m.manobra === b && !b.acabou) yield;
    // seguiu sem acabar a manobra, por onde dava
    if (m.solto) return;
    if (m.manobra === b) this.transito.seguirViagem(m);
    this.contas.sairam++;
    this.contas.concluidas++;
  }
}
