import type { ModeloCarro } from './carros';
import type { Carro } from './fisica/carro';
import { RESERVA, capacidadeDe } from './fisica/tanque';
import type { Acao, Entrada } from './jogo/entrada';
import { Posses, calibragemDe } from './jogo/posses';
import { Abastecimento, GALAO, LIBRAS, MOTOBOY, MURCHO, type Ocasiao, type Pedido, calibrar, fala, maisMurcho, maisPerto, ocasiaoDe, paradaDe, vazar } from './jogo/posto';
import type { Parada } from './marcos/tipos';
import { Cortina } from './tela/cortina';
import { PainelPosto, type Saida, dinheiro } from './tela/painel-posto';
import { murchar } from './tela/pneu-murcho';

/** De quanto em quanto tempo o tanque, os pneus e o bolso são guardados, em segundos. */
const GUARDAR = 5;
/** Mais lento que isto (m/s) o carro está parado. */
const PARADO = 0.25;
/** A aula nunca começa com menos que esta parte do tanque: quem paga a diferença é a autoescola. */
const DA_AULA = 0.25;
/** Quantos metros se andam por minuto a pé, ida e volta contadas, com a rua fazendo curva. */
const PASSO_A_PE = 28;

/** O que o tanque e os pneus precisam do jogo, seja qual for o mapa. */
export interface Rua {
  readonly carro: Carro;
  readonly modelo: ModeloCarro;
  readonly entrada: Entrada;
  /** Do personagem, tudo que gasta e que enche fica guardado; da aula, só a gasolina gasta; o do cliente é do cliente. */
  readonly de: 'personagem' | 'aula' | 'cliente';
  /** Onde ele está, se está de pé na rua. */
  readonly aPe: { x: number; z: number } | null;
  /** Abre a porta do carro. */
  descer(): void;
  paradas(): Iterable<Parada>;
  /** O jogo espera com um painel aberto, e depois segue. */
  esperar(sim: boolean): void;
  avisar(texto: string, tipo: 'ruim' | 'bom' | '', segundos: number): void;
}

/** O que o posto acabou de fazer no carro. */
export type Servido = { tipo: 'abastecer'; encheu: boolean } | { tipo: 'calibrar'; duro: boolean };

/** O que se pode fazer com a tecla F por causa do tanque ou dos pneus. */
interface Oferta {
  dica: string;
  abrir(): void;
}

/** Tanque, pneus e bolso do personagem ligados à tela: gasta, avisa, abastece, calibra e guarda. O mesmo em qualquer mapa. */
export class Cuidado {
  readonly posses = Posses.abrir();
  private readonly painel = new PainelPosto(() => this.fechar());
  private readonly cortina = new Cortina();
  /** Vão por cima da rua. */
  readonly telas: readonly HTMLElement[] = [this.painel.raiz, this.cortina.raiz];
  /** Avisa quem conta a história. */
  aoServir: (o: Servido) => void = () => undefined;
  /** Carros dele que já receberam o que estava guardado: daí em diante vale o que está no próprio carro. */
  private readonly prontos = new WeakSet<Carro>();
  private relogio = GUARDAR;
  private avisou = { reserva: false, seco: false, murcho: false };
  /** O que está acontecendo com o painel aberto; devolve falso quando acaba. */
  private servico: ((dt: number) => boolean) | null = null;
  /** Fecha a conta do que já entrou. */
  private encerrar: (() => void) | null = null;
  /** Já olhou o painel desta parada, sentado ou de pé: ali o F volta a ser a porta do carro. Depois de servido, vale para os dois. */
  private vista: { parada: Parada; aPe: boolean; servido: boolean } | null = null;
  private ultimaFala = '';
  /** A tela está coberta, com a gasolina a caminho. */
  private trazendo = false;

  constructor(private readonly rua: Rua) {
    addEventListener('pagehide', () => this.guardar());
    document.addEventListener('visibilitychange', () => document.hidden && this.guardar());
  }

  /** O carro da vez chegou: vem como ficou da última vez. */
  receber(): void {
    const { carro, de } = this.rua;
    this.avisou = { reserva: false, seco: false, murcho: false };
    this.vista = null;
    carro.empurrado = false;
    if (de === 'cliente' || this.prontos.has(carro)) return;
    if (de === 'personagem') this.prontos.add(carro);
    const { tanque, pressao } = this.posses.carro(carro.ficha);
    carro.tanque = de === 'aula' ? Math.max(tanque, DA_AULA * capacidadeDe(carro.ficha)) : tanque;
    if (de === 'personagem') carro.pressao = pressao;
  }

  guardar(): void {
    this.relogio = GUARDAR;
    const { carro, de } = this.rua;
    if (de === 'personagem') this.posses.usou(carro.ficha.id, carro);
    else if (de === 'aula') {
      const antes = this.posses.carro(carro.ficha);
      this.posses.usou(carro.ficha.id, { ...antes, tanque: Math.min(antes.tanque, carro.tanque) });
    }
    this.posses.guardar();
  }

  ganhar(reais: number): void {
    this.posses.dinheiro += reais;
    this.posses.guardar();
  }

  /** A linha da tecla F, se há o que fazer aqui. */
  get dica(): string | null {
    return this.painel.aberto ? null : (this.oferta?.dica ?? null);
  }

  /** Olha a tecla primeiro. Verdadeiro: já cuidou dela. */
  agir(a: Acao, jogando: boolean): boolean {
    if (this.trazendo) return true;
    if (this.painel.aberto) {
      if (a === 'pausar' || a === 'porta') this.fechar();
      return a !== 'som';
    }
    const oferta = a === 'porta' && jogando ? this.oferta : null;
    oferta?.abrir();
    return oferta !== null;
  }

  /** Um quadro, depois de o carro estar no lugar. */
  quadro(dt: number, jogando: boolean): void {
    const { carro, modelo, entrada, de } = this.rua;
    entrada.pesado = carro.ocupado && !carro.ligado;
    murchar(modelo, carro);
    if (this.servico && !this.servico(dt)) this.servico = null;
    if (!jogando) return;
    if (this.vista && !paradaDe([this.vista.parada], this.noMapa)) this.vista = null;
    if (de === 'personagem' && carro.ligado) vazar(carro.pressao, carro.ficha.id, dt / 60);
    this.avisar();
    if ((this.relogio -= dt) <= 0) this.guardar();
  }

  /** Uma vez cada coisa, até ela se resolver. */
  private avisar(): void {
    const { avisou, rua } = this;
    const { carro } = rua;
    if (!carro.ocupado) return;
    const agora = { reserva: carro.nivel < RESERVA, seco: !carro.ligado, murcho: maisMurcho(carro.pressao, calibragemDe(carro.ficha)) < MURCHO };
    if (agora.seco && !avisou.seco) rua.avisar('Acabou a gasolina. O carro vai no embalo', 'ruim', 4);
    else if (agora.reserva && !avisou.reserva) rua.avisar('Entrou na reserva', 'ruim', 3);
    else if (agora.murcho && !avisou.murcho) rua.avisar('Tem pneu murcho', 'ruim', 3);
    this.avisou = agora;
  }

  private get noMapa(): { x: number; z: number } {
    const [x, , z] = this.rua.carro.foto().pos;
    return { x, z };
  }

  private get oferta(): Oferta | null {
    const { vista, rua: { carro, aPe } } = this;
    // passando pela porta ele não está nem sentado nem de pé
    if (Math.abs(carro.velocidade) > PARADO || (!aPe && !carro.ocupado)) return null;
    const p = paradaDe(this.rua.paradas(), this.noMapa, aPe);
    if (p && !(vista?.parada === p && (vista.servido || vista.aPe === !!aPe))) return p.tipo === 'abastecer' ? { dica: 'abastecer', abrir: () => this.naBomba(p) } : { dica: 'calibrar os pneus', abrir: () => this.noCalibrador(p) };
    return !aPe && !carro.ligado ? { dica: 'dar um jeito na pane', abrir: () => this.naPane() } : null;
  }

  /** Fecha o painel aberto, pagando o que já entrou. */
  fechar(): void {
    if (!this.painel.aberto) return;
    this.soltar();
    this.painel.fechar();
    this.guardar();
    this.rua.esperar(false);
  }

  private soltar(): void {
    this.servico = null;
    this.encerrar?.();
    this.encerrar = null;
  }

  private dizer(o: Ocasiao): void {
    this.painel.dizer((this.ultimaFala = fala(o, Math.random(), this.ultimaFala)));
  }

  // ------------------------------------------------------------ bomba

  private naBomba(p: Parada): void {
    const { carro, aPe } = this.rua;
    this.vista = { parada: p, aPe: !!aPe, servido: false };
    this.rua.esperar(true);
    this.painel.bomba((pedido) => this.abastecer(pedido), () => this.soltar());
    this.painel.mostrarBomba(0, carro.nivel);
    this.painel.mostrarBolso(this.posses.dinheiro);
    this.dizer(carro.tanque <= 0 ? 'seco' : 'chegou');
  }

  private abastecer(pedido: Pedido): void {
    const { rua: { carro }, painel, posses } = this;
    const ida = new Abastecimento(pedido, capacidadeDe(carro.ficha) - carro.tanque);
    if (ida.total < 0.3) return this.dizer('cheio');
    painel.ocupar(true);
    this.encerrar = () => {
      if (this.vista) this.vista.servido = true;
      posses.dinheiro -= ida.valor;
      this.dizer(posses.dinheiro < 0 ? 'fiado' : ocasiaoDe(ida));
      painel.mostrarBolso(posses.dinheiro);
      painel.ocupar(false);
      this.guardar();
      this.aoServir({ tipo: 'abastecer', encheu: ida.enche && ida.pronto });
    };
    this.servico = (dt) => {
      carro.tanque += ida.passo(dt);
      painel.mostrarBomba(ida.posto, carro.nivel);
      if (ida.pronto) this.soltar();
      return !ida.pronto;
    };
  }

  // ------------------------------------------------------------ calibrador

  private noCalibrador(p: Parada): void {
    const { carro, aPe } = this.rua;
    this.vista = { parada: p, aPe: !!aPe, servido: false };
    const certa = calibragemDe(carro.ficha);
    this.rua.esperar(true);
    this.painel.calibrador([certa[0], certa[2]], (alvo) => {
      this.painel.ocupar(true);
      this.encerrar = () => {
        if (this.vista) this.vista.servido = true;
        const duro = maisMurcho(carro.pressao, certa) > 1.12 || Math.max(...alvo) >= LIBRAS.max - 3;
        this.dizer(duro ? 'quicando' : 'calibrou');
        this.painel.ocupar(false);
        this.guardar();
        this.aoServir({ tipo: 'calibrar', duro });
      };
      this.servico = (dt) => {
        const pronto = calibrar(carro.pressao, alvo, dt);
        this.painel.mostrarPneus(carro.pressao, certa);
        if (pronto) this.soltar();
        return !pronto;
      };
    });
    this.painel.mostrarPneus(carro.pressao, certa);
    this.dizer('ar');
  }

  // ------------------------------------------------------------ pane seca

  private naPane(): void {
    const { carro } = this.rua;
    const posto = maisPerto([...this.rua.paradas()].filter((p) => p.tipo === 'abastecer'), this.noMapa);
    const minutos = posto ? Math.max(1, Math.round(posto.distancia / PASSO_A_PE)) : 0;
    const pendura = (preco: number) => (this.posses.dinheiro < preco ? '. O que faltar fica fiado' : '');
    const saidas: (Saida | null)[] = [
      posto && {
        nome: 'Buscar um galão no posto', detalhe: `${Math.round(posto.distancia / 10) * 10} m daqui, a pé. ${GALAO.litros} litros por ${dinheiro(GALAO.preco)}${pendura(GALAO.preco)}`,
        fazer: () => this.trazer(GALAO, `${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} de caminhada, ida e volta. O galão pesa mais na volta.`),
      },
      { nome: 'Chamar um motoboy', detalhe: `Ele traz ${MOTOBOY.litros} litros por ${dinheiro(MOTOBOY.preco)}${pendura(MOTOBOY.preco)}`, fazer: () => this.trazer(MOTOBOY, 'O motoboy chegou rindo. Trouxe o galão e uma história parecida.') },
      carro.empurrado
        ? { nome: 'Parar de empurrar', detalhe: 'Volta para dentro e pensa na vida', fazer: () => this.empurrar(false) }
        : { nome: 'Empurrar', detalhe: 'W empurra, A e D viram, S segura. Na subida forte não vai', fazer: () => this.empurrar(true) },
      { nome: 'Descer do carro', detalhe: 'Fica aí. Depois se vê', fazer: () => { this.fechar(); this.rua.descer(); } },
    ];
    this.rua.esperar(true);
    this.painel.pane('O ponteiro deitou e o motor calou.', saidas.filter((s) => s !== null), this.posses.dinheiro);
  }

  private empurrar(sim: boolean): void {
    this.rua.carro.empurrado = sim;
    this.fechar();
  }

  private trazer({ litros, preco }: { litros: number; preco: number }, texto: string): void {
    const { carro } = this.rua;
    this.painel.fechar();
    this.trazendo = true;
    this.cortina.passar(texto, () => {
      carro.tanque = Math.min(capacidadeDe(carro.ficha), carro.tanque + litros);
      this.posses.dinheiro -= preco;
      if (this.rua.de === 'aula') this.posses.usou(carro.ficha.id, { ...this.posses.carro(carro.ficha), tanque: carro.tanque });
      this.guardar();
    }, () => {
      this.trazendo = false;
      this.rua.esperar(false);
    });
  }
}
