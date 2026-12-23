import { Group, type PerspectiveCamera } from 'three';
import { criarComPortas } from '../carros/onibus';
import { sorteio } from '../cenario/ruido';
import type { FichaCarro } from '../carros';
import type { Mundo } from '../fisica/mundo';
import type { PisoEm } from '../fisica/pisos';
import type { Objeto } from '../mapa/objetos';
import type { Pose } from '../mapa/vaga';
import { type Aparencia, UNIFORMES, sortearAparencia } from '../pessoas/aparencia';
import { Barulho } from '../pessoas/barulho';
import { Elenco } from '../pessoas/elenco';
import { Gente } from '../pessoas/gente3d';
import { Multidao } from '../pessoas/mente/multidao';
import { Estorvos, type Forma2, vistoDeCima } from '../pessoas/mente/plano';
import type { CarroVisto } from '../pessoas/mente/transito-perto';
import type { Som } from '../som/som';
import type { Falante } from '../tela/baloes';
import { BarulhoDoTransito } from '../transito/barulho';
import { type BairroReal, bairroReal } from '../transito/cidade';
import { Convivio } from '../transito/convivio';
import { Corpos } from '../transito/corpos';
import { CARAS, type ModeloDaRua, TransitoNaTela, quemDirige } from '../transito/desenho';
import { Firmes } from '../transito/firmes';
import { modelosDaRua } from '../transito/modelos';
import type { Passageiros } from '../transito/passageiros';
import { pontosNaRua } from '../transito/ponto3d';
import { Queixas } from '../transito/queixas';
import { SemaforosNaRua, postesFirmes } from '../transito/semaforo3d';
import { Transito } from '../transito/transito';
import { veiculoDe } from '../transito/veiculo';
import { Palco3D } from '../vida/palco3d';
import { Servicos } from '../vida/servicos';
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

/** Quantos há na rua em volta de quem joga. */
export interface Lotacao {
  carros: number;
  gente: number;
}

export const LOTACAO: Lotacao = { carros: 15, gente: 26 };
/** Em volta de quem joga: os carros surgem e somem entre estas distâncias, e a gente a pé anda dentro do raio, em metros. */
const CARROS = { perto: 45, longe: 135 };
const GENTE = 55;
/** Milissegundos por quadro para as contas grandes. */
const SERVICO = 1.5;
/** Motoristas de sobra, fora da rua: um deles assume o carro parado que vai sair. */
const DE_SOBRA = 12;
/** Os modelos que se veem estacionar e sair, com as portas soltas. Os outros só passam. */
const DE_PORTAS = ['quadradinho', 'picolo', 'hatch91', 'lumiar4', 'vertice', 'carreto'];
/** Mais perto que isto, em metros, só troca de carro parado para carro da rua quem está escondido. */
const TROCA = 30;
/** De onde se olha para baixo atrás do chão, e até onde. */
const [ALTO, FUNDO] = [600, 800];

/** Quem mora ali: um ou outro de uniforme, um mais velho, sacola de mercado. */
function cara(i: number): Aparencia {
  if (i === 5) return UNIFORMES.carteiro;
  if (i === 11) return UNIFORMES.gari;
  const a = sortearAparencia(i * 3 + 2);
  return i % 7 === 3 ? { ...a, idade: 'idoso' } : a;
}

/** A cidade viva: carros, ônibus, faróis e gente nas ruas de verdade, sempre em volta de quem joga. */
export class Vida {
  readonly grupo = new Group();
  readonly transito: Transito;
  readonly gente: Gente;
  readonly elenco: Elenco;
  readonly visao: Visao;
  /** O que nunca sai do caminho de quem anda: abrigos dos pontos e postes de farol. */
  readonly fixos: readonly Forma2[];
  private readonly naTela: TransitoNaTela;
  private readonly convivio: Convivio;
  private readonly farois: SemaforosNaRua;
  /** Os sons da calçada, cada um de onde vem. */
  readonly barulho: Barulho;
  private readonly barulhos: { atualizar(camera: PerspectiveCamera): void }[];
  /** Nulo num bairro em que não passa ônibus. */
  private readonly passageiros: Passageiros | null;
  private readonly queixas: Queixas;
  /** As placas dos pontos de ônibus: caem, então quem lhes dá corpo é quem cuida do que se derruba. */
  readonly placas: ReturnType<typeof pontosNaRua>['placas'];
  /** Quem chega de carro, estaciona, vai a uma porta e volta. */
  readonly visitas: Visitas;
  private readonly palco: Palco3D;
  /** O que não cabe num quadro só. */
  private readonly servicos = new Servicos();
  private portas: () => readonly Porta[] = () => [];
  /** O que da rua segura um carro. */
  private readonly solidos: readonly Objeto[];
  private mundo: Mundo | null = null;
  private corpos: Corpos | null = null;
  private firmes: Firmes | null = null;
  private pancadas: Pancadas | null = null;
  private comecou = false;

  /** Com `respiro`, monta aos pedaços e o chama entre um e outro, para o jogo poder desenhar. */
  static async abrir(cidade: ConsultaCidade, som: Som, lotacao: Lotacao = LOTACAO, respiro: () => Promise<void> = async () => undefined): Promise<Vida> {
    const modelos = await modelosDaRua();
    for (const { ficha, leve } of modelos) {
      await respiro();
      leve(ficha);
    }
    await respiro();
    const bairro = bairroReal(cidade);
    await respiro();
    return new Vida(cidade, som, lotacao, modelos, bairro);
  }

  private constructor(private readonly cidade: ConsultaCidade, private readonly som: Som, private readonly lotacao: Lotacao, modelos: readonly ModeloDaRua[], private readonly bairro: BairroReal) {
    const b = bairro;
    const altura = (x: number, z: number) => cidade.altura(x, z);
    this.visao = new Visao((x, z, raio) => cidade.prediosPerto(x, z, raio));

    const pontos = pontosNaRua(b, altura);
    const postes = postesFirmes(b.postes, altura);
    this.solidos = [...postes, ...pontos.firmes];
    this.placas = pontos.placas;
    this.farois = new SemaforosNaRua(b.postes, b.farois, altura);
    this.fixos = [...pontos.estorvos, ...postes.map(vistoDeCima)];
    const multidao = new Multidao(b.aPe, new Estorvos(this.fixos), 23);
    this.gente = new Gente(multidao, (x, z) => this.passageiros?.altura(x, z) ?? this.chao(x, z));
    multidao.acompanharFoco(this.visao.escondido, (p) => this.gente.plantar(p));

    this.transito = new Transito(b, 31);
    this.transito.entradas.escondido = this.visao.escondido;
    this.naTela = new TransitoNaTela(this.transito, this.chao);
    // a mesma mistura dos carros parados: dali saem os que vão embora
    const frota = new Map(modelos.map((q) => [q.ficha.id, q]));
    for (let i = 0; i < lotacao.carros + DE_SOBRA; i++) this.naTela.por(frota.get(modeloPor((i * 0.618034) % 1).id) ?? modelos[i % modelos.length]!);
    this.transito.entradas.limite = lotacao.carros;
    const onibus = b.linhas.length > 0 ? this.naTela.porOnibus(criarComPortas(), b.linhas) : null;
    this.queixas = new Queixas(this.transito, sorteio(77));
    this.elenco = new Elenco(this.gente);
    this.passageiros = onibus && this.naTela.passageiros(onibus, this.elenco, this.visao.escondido);
    this.convivio = new Convivio(this.transito, multidao, b.aPe.travessias);
    const donos = Array.from({ length: CARAS }, (_, k) => this.elenco.criar(`dono-${k}`, quemDirige(k)));
    this.palco = new Palco3D(this.naTela, this.gente, new Map(donos.map((d) => [d.p, d])), this.visao.escondido);
    for (const id of DE_PORTAS) {
      const q = frota.get(id);
      if (q) this.servicos.pedir(this.palco.preparar(q.ficha, q.leve(q.ficha)));
    }
    const fichas = new Map<string, FichaCarro>(modelos.map((q) => [q.ficha.id, q.ficha]));
    this.visitas = new Visitas(this.transito, multidao, new Vagas((id) => veiculoDe(fichas.get(id)!)), donos.map((d) => d.p), sorteio(91));
    this.visitas.palco = this.palco;
    this.visitas.modelos = this.palco.modelos;
    this.visitas.escondido = this.visao.escondido;
    this.visitas.aoSurgir = (p) => this.gente.plantar(p);
    this.barulho = new Barulho(this.gente, som);
    this.barulhos = [this.barulho, new BarulhoDoTransito(this.transito, som)];
    this.grupo.add(pontos.grupo, this.farois.grupo, this.naTela.grupo, this.gente.grupo);
  }

  /** O térreo de quem tem mais de um piso, onde o primeiro chão visto de cima não serve. */
  terreo: (x: number, z: number) => number | null = () => null;

  /** O chão da física, onde ele já carregou; mais longe, o da conta. */
  private readonly chao = (x: number, z: number): number => this.terreo(x, z) ?? this.mundo?.alturaAbaixo(x, ALTO, z, FUNDO) ?? this.cidade.altura(x, z);

  /** Em que física as pessoas caem, os carros batem e em que chão todos pisam. `piso` é o que há debaixo de cada pneu. */
  usarMundo(mundo: Mundo, piso?: PisoEm): void {
    for (const x of [this.corpos, this.firmes, this.pancadas]) x?.destruir();
    this.mundo = mundo;
    this.gente.quedas.trocarMundo(mundo);
    const corpos = new Corpos(mundo, this.transito, (m) => this.naTela.fichas.get(m)!, this.chao, piso);
    corpos.escondido = this.visao.escondido;
    corpos.aoReclamar = (m, por, em) => void (m.vazio || this.queixas.reclamar(m, por, em));
    this.corpos = this.naTela.corpos = corpos;
    this.firmes = new Firmes(mundo, this.solidos);
    this.pancadas = new Pancadas(mundo, this.som);
  }

  /** As portas por onde se entra e os carros que o mapa deixou parados, para quem estaciona ali. */
  usarRua(portas: () => readonly Porta[], mapa: Parados): void {
    this.portas = portas;
    this.visitas.vagas.mapa = mapa;
  }

  private visitar(dt: number, eu: QuemJoga): void {
    const { visitas, transito } = this;
    const { vagas } = visitas;
    const portas = this.portas();
    if (visitas.portas !== portas) {
      visitas.portas = portas;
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

  /** Na primeira vez, todos já estão na rua: ninguém espera o carro que vem da esquina. */
  private comecar({ x, z }: QuemJoga): void {
    this.comecou = true;
    const { multidao } = this.gente;
    this.transito.espalhar();
    for (let i = 0; i < this.lotacao.gente; i++) {
      let lugar: ReturnType<NonNullable<Multidao['arredor']>['lugar']> = null;
      for (let n = 0; n < 20 && !lugar; n++) lugar = multidao.arredor!.lugar({ x, z, raio: GENTE }, true);
      const [px, pz, rumo] = lugar ?? [x + 1e4, z, 0];
      const p = multidao.por(cara(i), px, pz, rumo);
      if (i % 5 === 1 && i !== 11) p.sacolas = { E: 1, D: p.sorte() < 0.5 ? 1 : 0 };
    }
    this.gente.acompanhar();
    this.gente.tecer();
  }

  /** O tempo passa. */
  passo(dt: number, eu: QuemJoga): void {
    this.transito.entradas.foco = { x: eu.x, z: eu.z, ...CARROS };
    this.gente.multidao.foco = { x: eu.x, z: eu.z, raio: GENTE };
    if (!this.comecou) this.comecar(eu);
    this.convivio.avancar(dt, eu.carros, eu.aPe, eu.outros);
    this.visitar(dt, eu);
    this.corpos?.seguir(eu.x, eu.z, dt);
    this.firmes?.seguir(eu.x, eu.z);
    this.queixas.passo(dt);
    this.elenco.passo(dt);
    this.servicos.passo(SERVICO);
  }

  /** Uma vez por quadro desenhado, com a câmera no lugar. `u` é quanto do último passo da física já apareceu na tela. */
  desenhar(dt: number, camera: PerspectiveCamera, u = 1): void {
    this.visao.olhar(camera);
    this.gente.atualizar(dt, camera.position);
    this.naTela.atualizar(dt, u);
    this.pancadas?.tocar(dt, camera.position);
    this.farois.atualizar(this.transito.tempo, camera.position);
    for (const b of this.barulhos) b.atualizar(camera);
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
