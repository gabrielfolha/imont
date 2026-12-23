import { Group, type PerspectiveCamera } from 'three';
import { criarComPortas } from '../carros/onibus';
import { sorteio } from '../cenario/ruido';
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
import { type ModeloDaRua, TransitoNaTela } from '../transito/desenho';
import { Firmes } from '../transito/firmes';
import { modelosDaRua } from '../transito/modelos';
import type { Passageiros } from '../transito/passageiros';
import { pontosNaRua } from '../transito/ponto3d';
import { Queixas } from '../transito/queixas';
import { SemaforosNaRua, postesFirmes } from '../transito/semaforo3d';
import { Transito } from '../transito/transito';
import type { ConsultaCidade } from './consulta';
import { Pancadas } from './pancadas';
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
  private readonly bairro: BairroReal;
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
  /** O que da rua segura um carro. */
  private readonly solidos: readonly Objeto[];
  private mundo: Mundo | null = null;
  private corpos: Corpos | null = null;
  private firmes: Firmes | null = null;
  private pancadas: Pancadas | null = null;
  private comecou = false;

  static async abrir(cidade: ConsultaCidade, som: Som, lotacao: Lotacao = LOTACAO): Promise<Vida> {
    return new Vida(cidade, som, lotacao, await modelosDaRua());
  }

  private constructor(private readonly cidade: ConsultaCidade, private readonly som: Som, private readonly lotacao: Lotacao, modelos: readonly ModeloDaRua[]) {
    const b = (this.bairro = bairroReal(cidade));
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
    for (let i = 0; i < lotacao.carros; i++) this.naTela.por(modelos[i % modelos.length]!);
    const onibus = b.linhas.length > 0 ? this.naTela.porOnibus(criarComPortas(), b.linhas) : null;
    this.queixas = new Queixas(this.transito, sorteio(77));
    this.elenco = new Elenco(this.gente);
    this.passageiros = onibus && this.naTela.passageiros(onibus, this.elenco, this.visao.escondido);
    this.convivio = new Convivio(this.transito, multidao, b.aPe.travessias);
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
    corpos.aoReclamar = (m, por, em) => this.queixas.reclamar(m, por, em);
    this.corpos = this.naTela.corpos = corpos;
    this.firmes = new Firmes(mundo, this.solidos);
    this.pancadas = new Pancadas(mundo, this.som);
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
    this.corpos?.seguir(eu.x, eu.z, dt);
    this.firmes?.seguir(eu.x, eu.z);
    this.queixas.passo(dt);
    this.elenco.passo(dt);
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
