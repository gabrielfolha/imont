import { Group, type PerspectiveCamera } from 'three';
import { sorteio } from '../cenario/ruido';
import type { FichaCarro } from '../carros';
import type { Mundo } from '../fisica/mundo';
import type { PisoEm } from '../fisica/pisos';
import type { Pose } from '../mapa/vaga';
import type { LuzDosCarros } from '../noite/carros';
import { type Aparencia, UNIFORMES } from '../pessoas/aparencia';
import { Barulho } from '../pessoas/barulho';
import { Elenco, type Personagem } from '../pessoas/elenco';
import { Gente } from '../pessoas/gente3d';
import type { Arredor } from '../pessoas/mente/arredor';
import { Multidao } from '../pessoas/mente/multidao';
import type { Pessoa } from '../pessoas/mente/pessoa';
import { NA_LISTA, doPovo } from '../pessoas/povo';
import { Caminhos, passeiosPerto } from '../pessoas/mente/rede';
import { Estorvos, type Forma2, vistoDeCima } from '../pessoas/mente/plano';
import type { CarroVisto } from '../pessoas/mente/transito-perto';
import type { Som } from '../som/som';
import type { Falante } from '../tela/baloes';
import { BarulhoDoTransito } from '../transito/barulho';
import { type BairroReal, tecerBairroReal } from '../transito/cidade';
import { Convivio } from '../transito/convivio';
import { Corpos } from '../transito/corpos';
import { CARAS, type ModeloDaRua, TransitoNaTela, quemDirige } from '../transito/desenho';
import { Firmes } from '../transito/firmes';
import { jaMontado, modelosDaRua, montarLeve, onibusDaRua } from '../transito/modelos';
import type { Passageiros } from '../transito/passageiros';
import { type Canteiro, PontosNaRua } from '../transito/ponto3d';
import { Queixas } from '../transito/queixas';
import { SemaforosNaRua } from '../transito/semaforo3d';
import { Transito } from '../transito/transito';
import { veiculoDe } from '../transito/veiculo';
import type { PontoDeGente } from '../marcos/conhecidos/marco';
import { type Lotacao, TETO, lotacao } from '../vida/lotacao';
import { sumir } from '../vida/andar';
import { Missoes, type Terreno } from '../vida/missoes';
import { Palco3D } from '../vida/palco3d';
import { type Servico, Servicos } from '../vida/servicos';
import { type Parados, Vagas } from '../vida/vagas';
import { Visitas } from '../vida/visitas';
import type { ConsultaCidade } from './consulta';
import { Pancadas } from './pancadas';
import { modeloPor } from './parados';
import type { Porta } from './portas';
import { Visao } from './visao';

/** Quem joga, visto da rua: onde está, o carro dele (e outros que ele mexeu) e ele mesmo, quando desce. */
export interface QuemJoga {
  x: number;
  z: number;
  carros: readonly CarroVisto[];
  /** Os parados que alguém tirou do lugar e podem estar no caminho dos outros. */
  outros?: readonly CarroVisto[];
  aPe: { x: number; z: number; vx: number; vz: number } | null;
}

/** Em volta de quem joga: os carros surgem e somem entre estas distâncias, e a gente a pé anda dentro do raio, em metros. */
const CARROS = { perto: 45, longe: 135 };
const GENTE = 55;
/** As ruas em que há trânsito e gente chegam a tantos metros de quem joga, e são refeitas quando ele anda tanto. */
const REDE = { raio: 450, andou: 130 };
/** Milissegundos por quadro para as contas grandes; com quem joga perto da beira das ruas prontas, mais. */
const SERVICO = { calma: 1.5, pressa: 5 };
/** Milissegundos de cada pedaço da montagem: com o menu na tela, e com quem joga já dirigindo. */
const PEDACO = { menu: 8, rua: 3 };
/** Com tantos modelos de carro a rua já não parece repetida. */
const BASTAM = 5;
/** Quantas pessoas ganham lugar em cada passo do começo. */
const POR_PASSO = 8;
/** Motoristas de sobra, fora da rua: um deles assume o carro parado que vai sair. */
const DE_SOBRA = 8;
/** Os modelos que se veem estacionar e sair, com as portas soltas. Os outros só passam. */
const DE_PORTAS = ['quadradinho', 'picolo', 'hatch91', 'lumiar4', 'vertice', 'carreto'];
/** Mais perto que isto, em metros, só troca de carro parado para carro da rua quem está escondido. */
const TROCA = 30;
/** Que parte dos carros da rua, no máximo, está de chegada ou de saída de uma vaga. */
const VISITAS = 0.4;
/** De quantos em quantos segundos se conta de novo quanto movimento cabe ali. */
const RECONTA = 3;
/** Meia tarde, para quando não há dia correndo. */
const TARDE = 16 * 60;
/** Uma batida chama a atenção de quem está a menos de tantos metros. */
const VE_BATIDA = 16;
/** Quem anda até um banco não passa por cima de nada mais alto do que isto, em metros. */
const CANELA = 0.35;
/** De onde se olha para baixo atrás do chão, e até onde. */
const [ALTO, FUNDO] = [600, 800];

/** Quem passa: gente do povo e um ou outro de uniforme, no lugar de um homem, para continuar meio a meio. */
function cara(i: number): Aparencia {
  if (i === 5) return UNIFORMES.carteiro;
  if (i === 11) return UNIFORMES.gari;
  return doPovo(NA_LISTA.rua + i);
}

/** A cidade viva: carros, ônibus, faróis e gente nas ruas de verdade, sempre em volta de quem joga. */
export class Vida {
  readonly grupo = new Group();
  readonly transito: Transito;
  readonly gente: Gente;
  readonly elenco: Elenco;
  readonly visao: Visao;
  /** O que nunca sai do caminho de quem anda: pontos de ônibus e postes de farol. */
  fixos: readonly Forma2[] = [];
  /** De onde e com que ruas da cidade se fez o bairro de agora. */
  private feito: { x: number; z: number; vias: ConsultaCidade['vias'] };
  private refazendo = false;
  readonly naTela: TransitoNaTela;
  private readonly convivio: Convivio;
  private readonly farois: SemaforosNaRua;
  private readonly pontos: PontosNaRua;
  /** Os sons da calçada, cada um de onde vem. */
  readonly barulho: Barulho;
  private readonly barulhos: { atualizar(camera: PerspectiveCamera): void }[];
  private passageiros?: Passageiros;
  private readonly queixas: Queixas;
  private readonly som: Som;
  /** Quem chega de carro, estaciona, vai a uma porta e volta. */
  visitas!: Visitas;
  /** O que cada um que anda na calçada foi fazer. */
  readonly missoes: Missoes;
  /** Alguém parou o trânsito aqui. */
  risco: { x: number; z: number; rumo: number; hx: number; hz: number } | null = null;
  /** Minutos desde a meia-noite, no relógio do jogo: de noite a rua esvazia. */
  minutos = TARDE;
  private contou = Infinity;
  private palco!: Palco3D;
  /** O que não cabe num quadro só. */
  private readonly servicos = new Servicos();
  private portas: () => readonly Porta[] = () => [];
  private lugares: () => readonly PontoDeGente[] = () => [];
  private mundo: Mundo | null = null;
  private corpos: Corpos | null = null;
  private firmes: Firmes | null = null;
  private pancadas: Pancadas | null = null;
  private comecou = false;
  /** Quem passa na rua, sempre na mesma ordem e com a mesma cara em todo jogo. */
  readonly passantes: Pessoa[] = [];
  /** Em sala, quanto do movimento daqui é por conta deste jogo. */
  repartir: (cabem: Lotacao) => Lotacao = (cabem) => cabem;
  /** Já vestidos, esperam o jogo começar para ganhar um lugar na calçada. */
  private readonly semLugar: Pessoa[] = [];
  /** Quem joga ainda não viu a rua: quando o jogo começar, todos já podem estar nela, mesmo à vista. */
  nuncaVista = true;

  /** Em volta de `onde`. Com `respiro`, monta aos pedaços e o chama entre um e outro, para o jogo poder desenhar; `jogando` pede pedaços menores. */
  static async abrir(cidade: ConsultaCidade, som: Som, onde: { x: number; z: number }, respiro: () => Promise<void> = async () => undefined, jogando = () => false): Promise<Vida> {
    const montagem = Vida.montar(cidade, som, onde, await modelosDaRua(), jogando);
    for (let desde = performance.now(); ; ) {
      const r = montagem.next();
      if (r.done) return r.value;
      if (performance.now() - desde < (jogando() ? PEDACO.rua : PEDACO.menu)) continue;
      await respiro();
      desde = performance.now();
    }
  }

  private static *montar(cidade: ConsultaCidade, som: Som, { x, z }: { x: number; z: number }, modelos: readonly ModeloDaRua[], jogando: () => boolean): Servico<Vida> {
    const prontos: ModeloDaRua[] = [];
    for (const q of [...modelos].sort((a, b) => Number(jaMontado(b)) - Number(jaMontado(a)))) {
      // um modelo inteiro não cabe num quadro: com quem joga já dirigindo, a rua vive com os que deu tempo de montar
      if (jogando() && prontos.length >= BASTAM && !jaMontado(q)) continue;
      montarLeve(q);
      prontos.push(q);
      yield;
    }
    const feito = { x, z, vias: cidade.vias };
    const vida = new Vida(cidade, som, feito, yield* tecerBairroReal(cidade, { x, z, raio: REDE.raio }));
    yield;
    yield* vida.povoar(prontos, modelos);
    return vida;
  }

  private constructor(private readonly cidade: ConsultaCidade, som: Som, feito: Vida['feito'], private bairro: BairroReal) {
    this.som = som;
    this.feito = feito;
    const altura = (x: number, z: number) => cidade.altura(x, z);
    this.visao = new Visao((x, z, raio) => cidade.prediosPerto(x, z, raio), altura);
    this.pontos = new PontosNaRua(altura);
    this.farois = new SemaforosNaRua(altura);
    const multidao = new Multidao(bairro.aPe, new Estorvos([]), 23);
    this.gente = new Gente(multidao, (x, z) => this.passageiros?.altura(x, z) ?? this.chao(x, z));
    const missoes = new Missoes(multidao);
    this.missoes = multidao.missoes = Object.assign(missoes, { aoSurgir: (p: Pessoa) => this.gente.plantar(p), terreno: this.terreno, naPista: (x: number, z: number) => cidade.ruaPerto(x, z, (v) => v.tipo !== 'servico')?.onde === 'pista' });
    multidao.acompanharFoco(this.visao.escondido, (p) => {
      if (missoes.emprestadas.has(p)) return;
      missoes.recomecar(p);
      this.gente.plantar(p);
    });
    this.elenco = new Elenco(this.gente);
    this.transito = new Transito(bairro, 31);
    this.transito.entradas.escondido = this.visao.escondido;
    this.transito.entradas.foraDaTela = this.visao.foraDaTela;
    this.naTela = new TransitoNaTela(this.transito, this.chao);
    this.queixas = new Queixas(this.transito, sorteio(77));
    this.transito.ouvintes.add(({ tipo, quem: { pose: { x, z } } }) => {
      if (tipo !== 'batida') return;
      for (const p of multidao.pessoas) if (Math.hypot(p.x - x, p.z - z) < VE_BATIDA && p.sorte() < 0.7) p.espiar(x, z, 3 + p.sorte() * 5);
    });
    this.convivio = new Convivio(this.transito, multidao, bairro.aPe.travessias);
    this.barulho = new Barulho(this.gente, som);
    this.barulhos = [this.barulho, new BarulhoDoTransito(this.transito, som)];
    this.grupo.add(this.pontos.grupo, this.farois.grupo, this.naTela.grupo, this.gente.grupo);
  }

  /** Os carros, o ônibus, os faróis e quem tem papel na rua. */
  private *povoar(modelos: readonly ModeloDaRua[], todos: readonly ModeloDaRua[]): Servico {
    const { bairro: b, transito, naTela, elenco, gente, visao: { escondido } } = this;
    yield* this.farois.trocar(b.postes, b.farois);
    yield* this.pontos.trocar(b);
    this.fixos = this.parados();
    gente.multidao.trocarEstorvos(new Estorvos(this.fixos));
    // a mesma mistura dos carros parados: dali saem os que vão embora
    const frota = new Map(modelos.map((q) => [q.ficha.id, q]));
    for (let i = 0; i < TETO.carros + DE_SOBRA; i++) {
      naTela.por(frota.get(modeloPor((i * 0.618034) % 1).id) ?? modelos[i % modelos.length]!);
      yield;
    }
    const modelo = yield* onibusDaRua();
    yield;
    const onibus = naTela.porOnibus(modelo, b.linhas);
    yield;
    this.passageiros = naTela.passageiros(onibus, elenco, escondido);
    yield;
    yield* this.passageiros.tecer();
    const donos: Personagem[] = [];
    for (let k = 0; k < CARAS; k++) {
      donos.push(elenco.criar(`dono-${k}`, quemDirige(k)));
      yield;
    }
    this.palco = new Palco3D(naTela, gente, new Map(donos.map((d) => [d.p, d])), escondido);
    for (const id of DE_PORTAS) {
      const q = frota.get(id);
      if (q) yield* this.palco.preparar(q.ficha, q.leve(q.ficha));
    }
    const fichas = new Map<string, FichaCarro>(todos.map((q) => [q.ficha.id, q.ficha]));
    this.visitas = new Visitas(transito, gente.multidao, new Vagas((id) => veiculoDe(fichas.get(id)!)), donos.map((d) => d.p), sorteio(91));
    Object.assign(this.visitas, { palco: this.palco, praca: this.missoes, modelos: this.palco.modelos, escondido, aoSurgir: (p: Pessoa) => gente.plantar(p) });
    yield;
    // quem passa na rua é criado e vestido agora, longe dali: quando o jogo começar, é só pôr cada um no lugar
    const { x, z } = this.feito;
    for (let i = 0; i < TETO.gente; i++) {
      const p = gente.multidao.por(cara(i), x, z, 0);
      if (i % 5 === 1 && i !== 11) p.sacolas = { E: 1, D: p.sorte() < 0.5 ? 1 : 0 };
      sumir(p);
      gente.acompanhar();
      this.semLugar.push(p);
      this.passantes.push(p);
      yield;
    }
    yield* gente.vestir();
    // as buscas em volta dele, que o primeiro passo teria de aprontar todas de uma vez
    passeiosPerto(b.aPe, x, z, 1);
    yield;
    this.visitas.vagas.olhar(this.cidade.vias, x, z);
  }

  /** O que da rua segura um carro. */
  private solidos = () => [...this.farois.firmes, ...this.pontos.firmes];

  /** De que desvia quem anda: disso e das placas dos pontos, que um carro derruba. */
  private parados = () => [...this.solidos(), ...this.pontos.placas].map(vistoDeCima);

  /** O térreo de quem tem mais de um piso, onde o primeiro chão visto de cima não serve. */
  terreo: (x: number, z: number) => number | null = () => null;

  /** O chão da física, onde ele já carregou; mais longe, o da conta. */
  readonly chao = (x: number, z: number): number => this.terreo(x, z) ?? this.mundo?.alturaAbaixo(x, ALTO, z, FUNDO) ?? this.cidade.altura(x, z);

  /** O que quem anda precisa saber do chão para ir até um banco e sentar nele. */
  private readonly terreno: Terreno = {
    abaixo: (x, y, z) => this.mundo?.alturaAbaixo(x, y + 0.3, z, 1.2) ?? null,
    livre: ([x, z], [a, b]) => {
      const [de, ate] = [this.mundo?.alturaAbaixo(x, ALTO, z, FUNDO), this.mundo?.alturaAbaixo(a, ALTO, b, FUNDO)];
      if (de == null || ate == null) return null;
      const l = Math.hypot(a - x, ate - de, b - z);
      return l < 0.05 || this.mundo!.livre([x, de + CANELA, z], [(a - x) / l, (ate - de) / l, (b - z) / l], l) > l - 0.05;
    },
  };

  /** Em que física as pessoas caem, os carros batem e em que chão todos pisam. `piso` é o que há debaixo de cada pneu. */
  usarMundo(mundo: Mundo, piso?: PisoEm): void {
    for (const x of [this.corpos, this.firmes, this.pancadas]) x?.destruir();
    this.mundo = mundo;
    this.gente.quedas.trocarMundo(mundo);
    const corpos = new Corpos(mundo, this.transito, (m) => this.naTela.fichas.get(m)!, this.chao, piso);
    corpos.escondido = this.visao.escondido;
    corpos.aoReclamar = (m, por, em) => void (m.vazio || this.queixas.reclamar(m, por, em));
    this.corpos = this.naTela.corpos = corpos;
    this.firmes = new Firmes(mundo, this.solidos());
    this.firmes.seguir(this.feito.x, this.feito.z);
    this.pancadas = new Pancadas(mundo, this.som);
  }

  /** Quem dá corpo e queda ao que da vida se derruba: as placas dos pontos de ônibus. */
  usarCanteiro(canteiro: Canteiro): void {
    this.pontos.usarCanteiro(canteiro);
  }

  /** As portas por onde se entra, os bancos em que se senta e os carros que o mapa deixou parados, para quem estaciona ali. */
  usarRua(portas: () => readonly Porta[], lugares: () => readonly PontoDeGente[], mapa: Parados): void {
    Object.assign(this, { portas, lugares });
    this.visitas.vagas.mapa = mapa;
  }

  /** As ruas prontas acompanham quem joga, seja onde for: quando ele anda, ou quando a cidade traz blocos novos, são refeitas aos poucos. */
  private acompanhar({ x, z }: QuemJoga): void {
    if (this.refazendo || (this.feito.vias === this.cidade.vias && Math.hypot(x - this.feito.x, z - this.feito.z) < REDE.andou)) return;
    this.refazendo = true;
    this.servicos.pedir(this.refazer(x, z), true);
  }

  private *refazer(x: number, z: number): Servico {
    const { transito, gente: { multidao } } = this;
    const { vias } = this.cidade;
    const b = yield* tecerBairroReal(this.cidade, { x, z, raio: REDE.raio });
    const caminhos = new Caminhos(b.aPe);
    yield;
    // deixa pronta a busca das calçadas por quadrado do mapa
    passeiosPerto(b.aPe, x, z, 1);
    yield;
    yield* this.farois.trocar(b.postes, b.farois);
    yield* this.pontos.trocar(b);
    // daqui para baixo é a troca, de uma vez só: ninguém pode ver metade das ruas
    this.bairro = b;
    transito.trocarRede(b, b.linhas);
    this.convivio.trocarRede(b.aPe.travessias);
    multidao.trocarRede(caminhos);
    this.passageiros!.rede = b;
    this.fixos = this.parados();
    this.firmes?.trocar(this.solidos());
    this.feito = { x, z, vias };
    this.refazendo = false;
  }

  /** Quantos carros e quanta gente cabem aqui, a esta hora. */
  private lotar(dt: number, { x, z }: QuemJoga): void {
    if ((this.contou += dt) < RECONTA) return;
    this.contou = 0;
    const { carros, gente } = this.repartir(lotacao(this.portas(), this.lugares(), x, z, this.minutos));
    this.transito.entradas.limite = carros;
    this.missoes.limite = gente;
    this.visitas.limite = Math.ceil(carros * VISITAS);
  }

  /** Todos já têm lugar: na rua, ou à espera de um. */
  get pronta(): boolean {
    return this.comecou && this.semLugar.length === 0;
  }

  /** Alguém chegou perto ou foi embora: conta de novo já no próximo passo. */
  recontar(): void {
    this.contou = Infinity;
  }

  private visitar(dt: number, eu: QuemJoga): void {
    const { visitas, transito } = this;
    const { vagas } = visitas;
    const portas = this.portas();
    this.missoes.lugares = this.lugares();
    if (visitas.portas !== portas) {
      visitas.portas = this.missoes.portas = portas;
      vagas.entradas = portas.filter((p) => p.aberto);
    }
    vagas.olhar(this.cidade.vias, eu.x, eu.z);
    vagas.soltos = () => [
      ...[...eu.carros, ...(eu.outros ?? [])].map((c) => c.forma),
      ...transito.motoristas.filter((m) => m.solto).map((m): Forma2 => ({ tipo: 'caixa', ...m.pose, hx: m.veiculo.largura / 2, hz: m.veiculo.comprimento / 2 })),
    ];
    visitas.podePegar = (v) => {
      const [x, z] = vagas.ponto(v, 0, -1);
      return Math.hypot(x - eu.x, z - eu.z) > TROCA || this.visao.escondido(x, z);
    };
    this.palco.foco = eu;
    visitas.passo(dt, eu.x, eu.z);
  }

  /**
   * Na primeira vez, todos já estão na rua: ninguém espera o carro que vem da esquina. Os lugares são dados nos primeiros
   * quadros, uns poucos em cada. Se quem joga chegou à rua antes, os carros entram por onde ele não vê, e a gente sai das portas.
   */
  private comecar({ x, z }: QuemJoga): void {
    const { missoes, gente: { multidao: { arredor } } } = this;
    if (!this.comecou) {
      this.comecou = true;
      missoes.portas = this.portas();
      missoes.lugares = this.lugares();
      if (this.nuncaVista) this.transito.espalhar();
      else for (const p of this.semLugar.splice(0)) missoes.aguardar(p);
    }
    for (const p of this.semLugar.splice(0, POR_PASSO)) {
      let lugar: ReturnType<Arredor['lugar']> = null;
      for (let n = 0; n < 20 && !lugar; n++) lugar = arredor!.lugar({ x, z, raio: GENTE }, true);
      if (!lugar) {
        missoes.aguardar(p);
        continue;
      }
      p.largar(...lugar);
      missoes.recomecar(p, true);
      this.gente.plantar(p);
    }
  }

  /** O tempo passa. */
  passo(dt: number, eu: QuemJoga): void {
    this.transito.entradas.foco = { x: eu.x, z: eu.z, ...CARROS };
    this.gente.multidao.foco = { x: eu.x, z: eu.z, raio: GENTE };
    this.lotar(dt, eu);
    if (!this.comecou || this.semLugar.length) this.comecar(eu);
    this.acompanhar(eu);
    const { risco } = this;
    this.convivio.avancar(dt, eu.carros, eu.aPe, risco ? [...(eu.outros ?? []), { forma: { tipo: 'caixa', ...risco }, vx: 0, vz: 0, segura: true }] : eu.outros);
    this.visitar(dt, eu);
    this.corpos?.seguir(eu.x, eu.z, dt);
    this.firmes?.seguir(eu.x, eu.z);
    this.queixas.passo(dt);
    this.elenco.passo(dt);
    const naBeira = Math.hypot(eu.x - this.feito.x, eu.z - this.feito.z) > REDE.raio - CARROS.longe - 60;
    this.servicos.passo(this.refazendo && naBeira ? SERVICO.pressa : SERVICO.calma);
  }

  /** Uma vez por quadro desenhado, com a câmera no lugar. `u` é quanto do último passo da física já apareceu na tela. */
  desenhar(dt: number, camera: PerspectiveCamera, u = 1): void {
    this.visao.olhar(camera);
    this.gente.atualizar(dt, camera.position);
    this.naTela.atualizar(dt, u);
    this.pancadas?.tocar(dt, camera.position);
    this.farois.atualizar(this.transito.tempo + this.transito.sinal, camera.position, this.naTela.noite);
    for (const b of this.barulhos) b.atualizar(camera);
  }

  /** Em sala, os sinais seguem o relógio de todos, em segundos. */
  acertarFarois(relogio: number): void {
    this.transito.sinal = relogio - this.transito.tempo;
  }

  /** Quem mostra à noite a luz dos carros do trânsito. */
  acender(luz: LuzDosCarros): void {
    this.naTela.noite = luz;
  }

  /** Onde estão os carros do trânsito. */
  get rodando(): Pose[] {
    return this.transito.motoristas.filter((m) => this.transito.naRua(m)).map((m) => m.pose);
  }

  falantes(): Falante[] {
    return [...this.gente.falantes(), ...this.queixas.falantes((m) => this.naTela.teto(m))];
  }

  /** Para o mapa e para os testes. */
  get rede(): BairroReal {
    return this.bairro;
  }
}
