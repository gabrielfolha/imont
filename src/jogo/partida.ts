import type { FichaCarro } from '../carros';
import type { Carro, FotoCarro } from '../fisica/carro';
import { type CarroDaRua, Frota, type NovoCarro, type ObjetoCarro } from '../fisica/frota';
import type { Impacto } from '../fisica/impacto';
import type { Jolt } from '../fisica/jolt';
import { type V3, limitar, rumoDe } from '../fisica/matematica';
import { type Encosto, Mundo } from '../fisica/mundo';
import { PASSO } from '../fisica/passo';
import type { Dono } from '../mapa/identidade';
import type { Missao } from '../mapa/missoes';
import { type Objeto, assentar } from '../mapa/objetos';
import { Quebra } from '../quebra/quebra';
import type { Ajustes } from './ajustes';
import { Sonda } from './arredores';
import { ANGULO_ACEITO, type Encaixe, type Resultado, medir, pontuar } from './avaliacao';
import { Cambio, type Comando, type EscolhaCambio, PE_NO_FREIO, modoDe } from './cambio';
import { type Instrucao, instruir } from './guia';
import { Incomodo } from './incomodo';
import { type Lugar, avaliarLugar } from './lugar';
import { type Manobra, planejar } from './manobra';
import { type Palco, escola } from './palco';
import { Pedais } from './pedais';
import { type Portas, medirPortas } from './portas';
import { type LadoSeta, Setas } from './setas';
import { vizinhancaDaRua } from './vizinhanca';

export { PASSO };
/** Só para quem lê a cor na lista de carros: o modelo do jogador tem a pintura dele. */
const COR_DO_JOGADOR = '#0b0c0e';
/** Dono do carro que se escolhe na garagem. */
export const DO_JOGADOR: Dono = { tipo: 'pessoa', id: 'jogador' };
/** Puxar o freio de mão é dizer "fica aqui". Certo na vaga marcada, largar tudo também termina, com calma para quem ainda vai acertar. */
const TEMPO_FREIO_MAO = 0.5;
const TEMPO_LARGADO = 3.5;
/** Mais lento que isto (m/s), dá para descer: o carro está parado. */
const PARADO = 0.25;
/** Encostar de novo no mesmo objeto só conta outro toque depois de desgrudar por este tempo. */
const TEMPO_DESGRUDAR = 0.7;
/** Seta que vale: ligada por pelo menos este tempo antes de o carro entrar na vaga. */
const TEMPO_SETA = 0.8;

export interface ComandoCompleto extends Comando {
  /** Pedais vindos de algo analógico: vão direto, sem encher aos poucos. */
  analogico: boolean;
  meioPe: boolean;
}

/** Mexeu em algum comando depois de sentar: acima disto o pé sai do freio. */
const MEXEU = 0.05;

/** Os comandos do jeito que o último motorista deixou, para as mãos do jogador começarem dali. */
export interface ComandosDeixados {
  /** De -1 (direita) a 1 (esquerda). */
  volante: number;
  freioMao: number;
}

/** Quem julga uma missão livre, em que só o resultado importa. Sem juiz, vale a avaliação de vaga da autoescola. */
export interface Juiz {
  /** Chamado a cada passo da física. */
  passo(p: Partida, dt: number): void;
  /** O jogador parou e puxou o freio de mão: é aqui que o carro fica. Uma vez por puxão. `desceu`: já está saindo dele. */
  ficou(p: Partida, desceu: boolean): void;
}

/** Uma missão em andamento: física, câmbio, pedais, contagem de toques e avaliação. Não sabe de tela. */
export class Partida {
  /** Todos os carros do mundo, com o do jogador junto. */
  readonly frota: Frota;
  /** O carro da missão, que é o que conta para o resultado. */
  readonly daMissao: CarroDaRua;
  /** O carro em que o jogador está ou, a pé, o último de que desceu ou a que está chegando. */
  dele: CarroDaRua;
  /** Há alguém dirigindo. Falso com o jogador a pé. */
  dirigindo = true;
  /** O que os vizinhos acham de onde cada carro parou; nulo onde ninguém ainda conhece a vizinhança. */
  readonly incomodo: Incomodo | null;
  readonly pedais = new Pedais();
  readonly setas = new Setas();
  cambio: Cambio;
  readonly missoes: readonly Missao[];
  /** Tudo em que o carro do jogador pode bater: os outros carros, com o lugar deles sempre em dia, e o mapa. */
  obstaculos: readonly Objeto[] = [];
  missao: Missao;
  /** O caminho de autoescola até a vaga, para guiar o jogador. */
  manobra: Manobra;
  indice = 0;
  tempo = 0;
  toques = 0;
  manobras = 0;
  encaixe!: Encaixe;
  resultado: Resultado | null = null;
  juiz: Juiz | null = null;
  /** Acabou para quem dirige: o carro segura o freio e não obedece mais. */
  encerrada = false;
  /** Progresso da parada obrigatória da ladeira, de 0 a 1; nulo se a missão não tem. */
  parada: number | null = null;
  recuo: number | null = null;
  /** Deu seta para o lado da vaga antes de entrar nela; nulo nas missões que não pedem. */
  sinalizou: boolean | null = null;
  aoBater: (e: Encosto) => void = () => undefined;
  /** Puxou o freio de mão onde não dá para deixar o carro. */
  aoRecusar: (l: Lugar) => void = () => undefined;
  /** A alavanca do freio de mão subiu (verdadeiro) ou desceu. */
  aoFreioDeMao: (puxou: boolean) => void = () => undefined;
  /** Mudou o carro que é dele: quem mostra as coisas na medida do carro refaz tudo. */
  aoTrocar: (c: CarroDaRua) => void = () => undefined;
  /** Sentou ao volante. */
  aoAssumir: (c: CarroDaRua, comandos: ComandosDeixados) => void = () => undefined;
  /** O carro foi embora do mapa: some da tela também. */
  aoTirar: (c: CarroDaRua) => void = () => undefined;
  /** Uma batida qualquer, também entre carros sem ninguém: som, lataria e cenário que quebra. */
  aoImpacto: (i: Impacto) => void = () => undefined;
  /** Mede o que há em volta do carro. */
  sonda!: Sonda;
  readonly mundo: Mundo;
  /** O que os carros derrubam. */
  readonly quebra: Quebra;
  private versaoDaRua = 0;
  private readonly fixos: readonly Objeto[];
  private readonly contato = new Map<Objeto, number>();
  /** Acabou de sentar: o que já estava encostado não é toque dele. */
  private sentou = false;
  private peNoFreio = false;
  private relogio = 0;
  private sobra = 0;
  private comecou = false;
  private fim = 0;
  /** Já disse que ali não dá, neste puxão do freio de mão. */
  private recusou = false;
  private maoPuxada = false;
  private volanteAntes = 0;
  /** Pedais como em jogo, e pedais no trackpad: a guia fala a tecla certa. */
  private emJogo = false;
  private dedo = false;
  private sentido = 0;
  private andou = 0;
  private zMaisAlto = 0;
  private comSeta = 0;

  constructor(J: Jolt, ficha: FichaCarro, public ajustes: Ajustes, private escolha: EscolhaCambio, retrovisores?: V3[], readonly palco: Palco = escola(ficha)) {
    this.missoes = palco.missoes;
    this.missao = this.missoes[0]!;
    this.manobra = planejar(this.missao, ficha);
    const { mapa, soltos } = palco;
    // o que a missão espalha e não é carro fica parado como o mapa
    this.fixos = [...soltos.filter((o) => o.forma.tipo !== 'carro'), ...mapa.fixos];
    this.mundo = new Mundo(J, mapa.malhas(), [...this.fixos]);
    this.frota = new Frota(this.mundo, soltos, 1, mapa.piso);
    this.quebra = new Quebra(this.mundo, mapa.altura);
    this.incomodo = mapa.id === 'jabuticabas' ? new Incomodo(this.frota, (x, z, raio) => mapa.fixosPerto(x, z, raio), vizinhancaDaRua(this.missoes)) : null;
    const { x, z, rumo, y } = this.missao.inicio;
    const { cor, placa, dono } = palco.carro ?? { cor: COR_DO_JOGADOR, dono: DO_JOGADOR };
    const objeto: ObjetoCarro = { nome: 'carro', forma: { tipo: 'carro', ficha, cor, dono, ...(placa && { placa }) }, ...assentar(ficha, x, z, rumo, (a, b) => mapa.altura(a, b, y)) };
    this.daMissao = this.dele = this.frota.por(objeto, { retrovisores });
    this.cambio = this.cambioDe(ficha);
    this.comecar(0);
  }

  get carro(): Carro {
    return this.dele.carro;
  }

  /** A ficha do carro em que o jogador está. As vagas continuam na medida do carro da missão. */
  get ficha(): FichaCarro {
    return this.dele.carro.ficha;
  }

  /** O carro que conta para a missão, no último passo. */
  private get agora(): FotoCarro {
    return this.frota.foto(this.avaliado);
  }

  /** O carro que conta: o da missão ou, com juiz, qualquer um que ele dirija. */
  private get avaliado(): CarroDaRua {
    return this.juiz ? this.dele : this.daMissao;
  }

  /** O jogador está ao volante do carro da missão. Numa missão com juiz, vale o carro que ele quiser. */
  get naMissao(): boolean {
    return this.dirigindo && this.dele === this.avaliado;
  }

  /**
   * Desce do carro. Ele fica exatamente onde está e como está: marcha, freio de mão, volante, pressão e
   * lataria. Sem freio de mão nem marcha, na ladeira ele vai embora.
   */
  largar(): void {
    if (!this.dirigindo) return;
    const { carro } = this;
    // descer com o freio de mão puxado também é dizer "fica aqui"; quem tem juiz ouve dele toda vez que desce
    const valeu = this.naMissao && this.comecou && !this.resultado && !this.encerrada && Math.abs(carro.velocidade) < PARADO;
    if (valeu && this.maoPuxada && (this.juiz || !this.recusou)) this.ficarAqui(true);
    carro.pedais = { ...carro.pedais, acelerador: 0, freio: 0 };
    carro.ocupado = false;
    carro.trem.zerar();
    this.pedais.zerar();
    // o pisca-alerta continua com a chave desligada; a seta, não
    if (!this.setas.alerta) this.setas.zerar();
    this.dirigindo = this.peNoFreio = false;
  }

  /** A pé, vai entrar neste carro. Ele ainda está como o dono deixou. */
  escolher(quem: CarroDaRua): void {
    this.largar();
    if (quem === this.dele) return;
    this.setas.zerar();
    this.passarPara(quem);
    this.aoTrocar(quem);
  }

  /** Senta ao volante deste carro, larga o que dirigia e a missão continua. Devolve os comandos como estavam nele. */
  assumir(quem: CarroDaRua = this.dele): ComandosDeixados {
    this.escolher(quem);
    const { carro } = quem;
    const { marcha, volante, freioMao } = carro.pedais;
    this.porAoVolante(quem);
    this.cambio = this.cambioDe(quem.carro.ficha);
    this.cambio.receber(marcha);
    // quem o deixou ali já disse o que queria: só vale puxar de novo
    this.recusou = this.maoPuxada = freioMao > 0.5;
    this.volanteAntes = volante;
    this.peNoFreio = this.sentou = true;
    this.fim = 0;
    // quem senta ajeita os retrovisores que alguém dobrou
    this.frota.abrirEspelhos(quem);
    const comandos = { volante, freioMao };
    this.aoAssumir(quem, comandos);
    return comandos;
  }

  /** De que lado dá para descer deste carro ou entrar nele agora. */
  portas(quem: CarroDaRua = this.dele): Portas {
    const { pos, rot } = quem.objeto;
    return medirPortas(quem.carro.ficha, pos, rumoDe(rot), this.todosMenos(quem));
  }

  /** Os outros carros e o mapa como está agora: sem o que voou, com o que ficou caído. */
  private todosMenos(quem: CarroDaRua): Objeto[] {
    return [...this.frota.carros.filter((c) => c !== quem).map((c) => c.objeto), ...this.fixos.flatMap((o) => this.quebra.resta(o))];
  }

  private porAoVolante(quem: CarroDaRua): void {
    this.passarPara(quem);
    const { carro } = quem;
    this.dirigindo = true;
    carro.trem.zerar();
    carro.ocupado = true;
    carro.acordar();
  }

  private passarPara(quem: CarroDaRua): void {
    this.contato.clear();
    const { carro } = quem;
    if (quem === this.dele && this.mundo.dirigido === carro) return;
    this.dele = quem;
    this.mundo.dirigido = carro;
    this.obstaculos = this.todosMenos(quem);
    const { altura } = this.palco.mapa;
    this.sonda = new Sonda(this.obstaculos, carro.ficha, (x, z) => altura(x, z, quem.objeto.pos[1] + 0.3));
  }

  comecar(indice: number): void {
    this.indice = indice;
    this.missao = this.missoes[indice]!;
    const { ficha } = this.daMissao.carro;
    this.manobra = planejar(this.missao, ficha);
    const trocou = this.dele !== this.daMissao;
    this.frota.repor();
    this.quebra.repor();
    this.incomodo?.zerar();
    this.porAoVolante(this.daMissao);
    if (this.quebra.versao !== this.versaoDaRua) this.olharEmVolta();
    const { x, z, rumo, y } = this.missao.inicio;
    const { pos, rot } = assentar(ficha, x, z, rumo, (a, b) => this.palco.mapa.altura(a, b, y));
    this.carro.colocar(pos, rot);
    this.frota.saltar(this.dele);
    if (trocou) this.cambio = this.cambioDe(ficha);
    this.cambio.zerar();
    this.carro.trem.reduzida = false;
    this.pedais.zerar();
    this.setas.zerar();
    this.sinalizou = this.ladoDaSeta ? false : null;
    this.comSeta = 0;
    this.tempo = this.toques = this.manobras = this.fim = this.sentido = this.andou = this.sobra = 0;
    this.comecou = this.recusou = this.encerrada = this.maoPuxada = this.peNoFreio = this.sentou = false;
    this.resultado = null;
    this.parada = this.missao.parada ? 0 : null;
    this.recuo = null;
    this.medirVaga();
    if (trocou) this.aoTrocar(this.dele);
    // a pé, ninguém mexeu no carro da missão ainda: ele fica como o dono deixou
    if (this.palco.aPe) this.largar();
  }

  /** O pedido mudou no meio do jogo: outro lugar para levar o carro, sem recomeçar nada. */
  trocarMissao(m: Missao): void {
    this.missao = m;
    this.manobra = planejar(m, this.avaliado.carro.ficha);
    this.medirVaga();
  }

  /** Mais um carro no mundo, parado e sem ninguém dentro. */
  chegar(o: ObjetoCarro, novo?: NovoCarro): CarroDaRua {
    const c = this.frota.por(o, novo);
    this.olharEmVolta();
    return c;
  }

  /** Um carro vai embora do mapa. O que o jogador dirige ou acabou de largar não pode: antes ele precisa escolher outro. */
  tirar(c: CarroDaRua): void {
    if (c === this.dele) throw new Error('O jogador ainda está com este carro');
    this.incomodo?.esquecer(c);
    this.contato.delete(c.objeto);
    this.frota.tirar(c);
    this.olharEmVolta();
    this.aoTirar(c);
  }

  /** Refaz a lista do que está no caminho: chegou ou saiu um carro, ou alguma coisa caiu ou voltou ao lugar. */
  private olharEmVolta(): void {
    this.versaoDaRua = this.quebra.versao;
    this.obstaculos = this.todosMenos(this.dele);
    this.sonda.trocarObjetos(this.obstaculos);
  }

  /** Mudou a escolha nos ajustes, talvez com o carro andando. */
  trocarCambio(escolha: EscolhaCambio): void {
    this.escolha = escolha;
    const novo = this.cambioDe(this.ficha);
    if (novo.modo === this.cambio.modo) return;
    if (this.dirigindo) novo.continuar(this.cambio, this.carro.trem.engatada);
    this.cambio = novo;
  }

  /** O câmbio que este carro tem nas mãos de quem joga. */
  private cambioDe({ transmissao }: FichaCarro): Cambio {
    return new Cambio(modoDe(this.escolha, transmissao), transmissao);
  }

  /** Avança o tempo real `dt`, em passos fixos. */
  avancar(dt: number, comando: () => ComandoCompleto): void {
    this.sobra += Math.min(dt, 0.1);
    while (this.sobra >= PASSO) {
      this.sobra -= PASSO;
      this.passo(comando());
    }
  }

  private passo(c: ComandoCompleto): void {
    this.emJogo = c.emJogo === true;
    this.dedo = c.analogico;
    const terminou = this.resultado !== null || this.encerrada;
    const v = this.carro.velocidade;
    if (this.dirigindo) this.dirigir(this.peNoFreio ? this.esperar(c) : c, terminou, v);
    this.frota.passo(PASSO);
    this.quebra.passo(PASSO);
    if (this.quebra.versao !== this.versaoDaRua) this.olharEmVolta();
    for (const i of this.mundo.impactos) this.aoImpacto(i);
    this.relogio += PASSO;
    if (this.dirigindo) this.contarToques();
    this.setas.passo(this.carro.pedais.volante * this.carro.geometria.volanteMaximo, PASSO);
    if (terminou) return;
    this.comecou ||= c.frente > 0.05 || c.tras > 0.05 || Math.abs(v) > 0.1;
    if (this.comecou) {
      this.tempo += PASSO;
      this.incomodo?.passo(PASSO);
    }
    this.juiz?.passo(this, PASSO);
    this.medirVaga();
    // tirando outro carro do caminho, só o tempo e os toques contam
    if (!this.naMissao) return;
    this.contarManobras(v);
    this.conferirSeta();
    this.conferirParada(v);
    this.conferirFim(v, c);
  }

  /** Quem acabou de sentar está com o pé no freio, até mexer em alguma coisa. */
  private esperar(c: ComandoCompleto): ComandoCompleto {
    const { marcha } = this.carro.pedais;
    const mexeu = c.frente > MEXEU || c.tras > MEXEU || c.freioMao > 0.5 !== this.maoPuxada || this.cambio.marcha !== marcha;
    if (mexeu && !this.sentou) this.peNoFreio = false;
    return mexeu && !this.sentou ? c : { ...c, frente: 0, tras: 0 };
  }

  private dirigir(c: ComandoCompleto, terminou: boolean, v: number): void {
    const a = this.ajustes;
    const decisao = this.cambio.passo(terminou ? { ...c, frente: 0, tras: 0, freioMao: 1 } : c, v, PASSO);
    if (this.cambio.peNoFreio) this.pedais.pousarNoFreio(PE_NO_FREIO);
    const pes = this.pedais.passo(terminou ? { acelerador: 0, freio: 0.5 } : decisao, c.analogico, c.meioPe, a, PASSO, v, this.ficha.assistenteFreio);
    this.carro.ajustes = { acelerador: a.forcaAcelerador, freio: a.forcaFreio, marchaLenta: a.marchaLenta, suspensao: a.suspensao };
    if (this.peNoFreio) pes.freio = this.pedais.freio.valor = PE_NO_FREIO;
    this.carro.pedais = { marcha: decisao.marcha, ...pes, freioMao: terminou ? 1 : c.freioMao, volante: c.volante };
    const mao = this.carro.pedais.freioMao > 0.5;
    if (mao !== this.maoPuxada) this.aoFreioDeMao((this.maoPuxada = mao));
  }

  private contarToques(): void {
    const { sentou } = this;
    this.sentou = false;
    for (const e of this.mundo.encostos) {
      const ultimo = this.contato.get(e.objeto) ?? -Infinity;
      this.contato.set(e.objeto, this.relogio);
      if (sentou || this.relogio - ultimo < TEMPO_DESGRUDAR || this.resultado) continue;
      this.toques++;
      this.aoBater(e);
    }
  }

  /** Uma manobra é cada vez que o carro muda de sentido e anda pelo menos 10 cm. */
  private contarManobras(v: number): void {
    const s = Math.sign(v);
    if (Math.abs(v) < 0.05) return;
    if (s !== this.sentido) {
      this.andou += Math.abs(v) * PASSO;
      if (this.andou > 0.1) {
        if (this.sentido !== 0) this.manobras++;
        this.sentido = s;
        this.andou = 0;
      }
    } else this.andou = 0;
  }

  private medirVaga(): void {
    this.encaixe = medir(this.agora, this.avaliado.carro.ficha, this.missao.vaga, this.missao.rumo, this.missao.guia);
  }

  /** O lado em que a vaga está, nas missões em que se entra nela de ré. */
  get ladoDaSeta(): LadoSeta | null {
    const { entrada } = this.missao;
    if (entrada !== 'paralela' && entrada !== 'reta') return null;
    return this.manobra.via.lado === 1 ? 'direita' : 'esquerda';
  }

  private conferirSeta(): void {
    const lado = this.ladoDaSeta;
    if (!lado || this.sinalizou || this.visao.x < this.manobra.borda) return;
    this.comSeta = this.setas.indica(lado) ? this.comSeta + PASSO : 0;
    if (this.comSeta >= TEMPO_SETA) this.sinalizou = true;
  }

  private conferirParada(v: number): void {
    const p = this.missao.parada;
    if (!p || this.parada === null) return;
    const { via } = this.manobra;
    const { z } = via.ver(this.agora.pos[0], this.agora.pos[2]);
    if (this.parada < 1) {
      const naFaixa = medir(this.agora, this.ficha, p.vaga, via.direcao, null).dentro;
      // depois de parar, o balanço da suspensão não zera a contagem
      const parado = Math.abs(v) < (this.parada > 0 ? 0.15 : 0.05);
      this.parada = naFaixa && parado ? Math.min(1, this.parada + PASSO / p.segundos) : 0;
      if (this.parada === 1) {
        this.zMaisAlto = z;
        this.recuo = 0;
      }
    } else if (z < via.extensao(p.vaga).z1 + 4) {
      this.zMaisAlto = Math.max(this.zMaisAlto, z);
      this.recuo = Math.max(this.recuo ?? 0, (this.zMaisAlto - z) * 100);
    }
  }

  private conferirFim(v: number, c: ComandoCompleto): void {
    const mexeu = c.frente > 0.05 || c.tras > 0.05 || Math.abs(c.volante - this.volanteAntes) > 1e-5;
    this.volanteAntes = c.volante;
    const puxou = c.freioMao > 0.5;
    if (!puxou) this.recusou = false;
    const chegou = this.comecou || this.encaixe.dentro;
    if (!chegou || Math.abs(v) >= 0.05 || this.recusou || !(puxou || (!this.juiz && this.certo && !mexeu))) return void (this.fim = 0);
    this.fim += PASSO / (puxou ? TEMPO_FREIO_MAO : TEMPO_LARGADO);
    if (this.fim >= 1) this.ficarAqui(false);
  }

  private ficarAqui(desceu: boolean): void {
    if (this.juiz) {
      this.recusou = true;
      return this.juiz.ficou(this, desceu);
    }
    const lugar = avaliarLugar(this.agora, this.ficha, this.missao, this.encaixe, this.obstaculos, this.sonda);
    if (lugar.vale) {
      this.cambio.estacionar();
      return void (this.resultado = this.pontuar(lugar));
    }
    this.recusou = true;
    // no meio da ladeira o freio de mão é parte da missão, não o fim dela
    if (!desceu && (this.parada === null || this.parada === 1)) this.aoRecusar(lugar);
  }

  private pontuar(lugar: Lugar): Resultado {
    const { encaixe, tempo, toques, manobras, recuo, parada, sinalizou } = this;
    return pontuar(this.missao, { encaixe, lugar, tempo, toques, manobras, recuo, parou: parada === null ? null : parada === 1, seta: lugar.onde === 'marcada' ? sinalizou : null });
  }

  /** Acelerando contra o freio de mão. */
  get resistindo(): boolean {
    return this.maoPuxada && !this.resultado && this.pedais.acelerador.valor > 0.12;
  }

  /** O carro está certo na vaga (falta só ficar parado). */
  get certo(): boolean {
    return this.encaixe.dentro && this.encaixe.angulo <= ANGULO_ACEITO && (this.parada === null || this.parada === 1);
  }

  /** O que o jogador deve fazer agora. */
  get instrucao(): Instrucao {
    const { missao, manobra, encaixe, parada, certo, cambio } = this;
    if (missao.entrada === 'livre') return { etapa: 1, total: 1, texto: missao.instrucao, nota: '', icone: 'frente' };
    const { ficha } = this.daMissao.carro;
    const faltaSeta = this.sinalizou === false && !this.setas.indica(this.ladoDaSeta!);
    return instruir({ missao, ficha, manobra, encaixe, parada, certo, faltaSeta, ...this.visao, velocidade: this.carro.velocidade, marcha: cambio.marcha, manual: cambio.modo === 'manual' || !this.emJogo, dedo: this.dedo });
  }

  /** O carro da missão nas medidas da via da manobra. */
  get visao(): { x: number; z: number; rumo: number } {
    const { pos, rot } = this.agora;
    return this.manobra.via.ver(pos[0], pos[2], rumoDe(rot));
  }

  /** Quanto do último passo já se vê, de 0 a 1: tudo que anda é desenhado entre os dois últimos. */
  get entrePassos(): number {
    return this.sobra / PASSO;
  }

  /** Estado de um carro para desenhar agora, entre os dois últimos passos. Sem dizer qual, o do jogador. */
  foto(quem: CarroDaRua = this.dele): FotoCarro {
    return this.frota.foto(quem, this.entrePassos);
  }

  /** Maior escorregamento entre as rodas e se alguma raspa na guia, para o som. */
  get pneus(): { uso: number; guia: boolean } {
    const { rodas: r, velocidade, pedais } = this.carro;
    const { pos } = this.dele.objeto;
    // piso liso de garagem canta com o volante virado, mesmo devagar
    const canto = this.palco.mapa.piso(pos[0], pos[2]) === 'concreto' ? limitar((Math.abs(pedais.volante) - 0.35) / 0.65, 0, 1) * limitar(Math.abs(velocidade) / 2.2, 0, 1) * 0.55 : 0;
    return { uso: Math.max(canto, ...r.map((x) => (x.uso > 0.97 ? Math.min(1, Math.abs(x.omega * this.ficha.raioRoda - velocidade) / 2) : 0))), guia: r.some((x) => x.naGuia) };
  }

  destruir(): void {
    this.quebra.destruir();
    this.mundo.destruir();
  }
}
