import { type Camera, DynamicDrawUsage, InstancedBufferAttribute, Matrix4, type Mesh, type Scene, type WebGLRenderer } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { acertarPaineis } from '../carros/comum/relogio-do-painel';
import type { Quebra } from '../quebra/quebra';
import type { Solta } from '../real/soltas';
import { acertarAcesos } from './acesos';
import { LuzesAoLonge } from './ao-longe';
import { brilhoDosLampioes, brilhoDosPostes, paraOsBrilhos } from './brilhos';
import { LuzDosCarros } from './carros';
import { virarParaOCentro } from './ceu';
import { luzDaLoja } from './horarios';
import type { LuzDeLoja, LuzesDasLojas } from './lojas';
import { ATRIBUTOS_RENTE, COBRE, MapaDeLuz, ensinarNoite, quadrado } from './mapa-de-luz';
import { ESQUENTA, acendeEm } from './poste-aceso';
import { relogio } from './relogio';

/** Quantos postes cabem na conta: os blocos carregados têm de 400, no bairro, a uns 900, no centro. E quantas luzes de loja, perto da câmera. */
export const CABEM = { postes: 1400, lojas: 900 };
/** A lente da luminária: quanto ela avança do poste para a rua e a que altura fica, como em `desenharPoste`. */
export const LENTE = { avanca: 1.74, alto: 6.54 };
/** Metros que a câmera anda até as luzes de loja serem escolhidas de novo, e a partir do meio até onde elas entram na conta. */
const [ANDOU, ATE] = [12, COBRE.rente / 2 + 16];
/** Quanto da luz dos postes volta do chão e das paredes para onde ela não bate. */
const ESPALHA = 0.1;
/** A luz do céu à noite puxa para o azul, e a dos postes parece quente ao lado dela. */
const CEU = [0.8, 0.92, 1.22] as const;
/** Do olho do motorista até onde a cabine acaba, na frente: o pé do para-brisa. */
const ATE_O_VIDRO = 0.95;
/** A hora do ensaio: tudo aceso. */
const ENSAIO = 1262;

/** O que a noite precisa saber da cidade. */
export interface CidadeDeNoite {
  /** Muda quando um bloco entra ou sai. */
  readonly versao: number;
  emPe(): Iterable<Solta>;
  readonly lojas: Pick<LuzesDasLojas, 'versao' | 'todas'>;
}

const chave = (x: number, z: number) => `${x.toFixed(2)}|${z.toFixed(2)}`;
const instancias = (n: number, tamanho: number) => new InstancedBufferAttribute(new Float32Array(n * tamanho), tamanho).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
const mandar = (n: number, ...atributos: InstancedBufferAttribute[]) => {
  for (const a of atributos) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, n * a.itemSize);
    a.needsUpdate = true;
  }
};

/** A cidade acesa: postes, lojas e carros, com a luz que jogam na rua e o clarão deles. Tudo nasce na abertura, apagado, e só números mudam. */
export class Noite {
  private readonly postes = quadrado();
  private readonly onde = instancias(CABEM.postes, 3);
  private readonly casas = instancias(CABEM.postes, 2);
  private readonly aceso = instancias(CABEM.postes, 4);
  private readonly dasLojas = quadrado();
  private readonly meio = instancias(CABEM.lojas, ATRIBUTOS_RENTE.meio);
  private readonly eixo = instancias(CABEM.lojas, ATRIBUTOS_RENTE.eixo);
  private readonly brilho = instancias(CABEM.lojas, ATRIBUTOS_RENTE.brilho);
  readonly mapa: MapaDeLuz;
  /** Quem desenha um carro andando põe aqui as luzes dele, a cada quadro. */
  readonly carros = new LuzDosCarros();
  /** As ruas de longe: chegam depois da abertura. */
  readonly aoLonge = new LuzesAoLonge();
  private readonly claroes: Mesh[] = [];
  private visto = { cidade: -1, quebra: -1, minuto: -1 };
  private lojas = { versao: -1, minuto: -1, x: Infinity, z: 0 };
  private quanto = 0;
  private ensaio = false;
  private readonly caixa = new Matrix4();

  /** Chame antes de criar o primeiro material da rua. */
  static ensinar(): void {
    ensinarNoite();
  }

  constructor(cena: Scene, private readonly cidade: CidadeDeNoite, private readonly quebra: Pick<Quebra, 'versao' | 'mexidos'>) {
    this.postes.setAttribute('onde', this.onde);
    this.postes.setAttribute('casas', this.casas);
    this.postes.setAttribute('aceso', this.aceso);
    this.dasLojas.setAttribute('meio', this.meio);
    this.dasLojas.setAttribute('eixo', this.eixo);
    this.dasLojas.setAttribute('brilho', this.brilho);
    this.mapa = new MapaDeLuz(this.postes);
    this.mapa.porRente(this.dasLojas);
    this.mapa.porRente(this.carros.noChao);
    this.claroes.push(brilhoDosPostes(this.postes), brilhoDosLampioes(this.dasLojas));
    cena.add(...this.claroes, this.carros.clarao, this.aoLonge.pontos);
    // a garagem e as outras cenas usam os mesmos materiais, e lá não há rua
    const [antes, depois] = [cena.onBeforeRender, cena.onAfterRender];
    cena.onBeforeRender = (...q) => {
      antes.apply(cena, q);
      MapaDeLuz.ligar(this.ensaio ? 1e-3 : this.quanto, ESPALHA);
    };
    cena.onAfterRender = (...q) => {
      depois.apply(cena, q);
      MapaDeLuz.ligar(0);
    };
  }

  /** De 0 (dia claro) a 1 (noite). */
  escurecer(quanto: number): void {
    this.quanto = relogio.noite.value = quanto;
    const [r, g, b] = CEU.map((v) => 1 + (v - 1) * quanto) as [number, number, number];
    MapaDeLuz.ceu.setRGB(r, g, b);
  }

  /** Atrás da tela de abertura, acende tudo de leve: a placa de vídeo monta agora o que só desenharia ao anoitecer. */
  ensaiar(sim: boolean): void {
    this.ensaio = sim;
    relogio.noite.value = sim ? 1e-3 : this.quanto;
  }

  /** Quantos postes e quantas luzes de loja estão na conta. */
  get quantos(): { postes: number; lojas: number; longe: number } {
    return { postes: this.postes.instanceCount, lojas: this.dasLojas.instanceCount, longe: this.aoLonge.quantos };
  }

  /** Refaz a lista quando um bloco entra ou sai, ou quando alguém derruba um poste. */
  private contar(): void {
    const { cidade, quebra, visto } = this;
    if (visto.cidade === cidade.versao && visto.quebra === quebra.versao) return;
    [visto.cidade, visto.quebra] = [cidade.versao, quebra.versao];
    const caidos = new Set<string>();
    for (const o of quebra.mexidos.keys()) if (o.nome === 'poste') caidos.add(chave(o.pos[0], o.pos[2]));
    let n = 0;
    for (const s of cidade.emPe()) {
      if (s.nome !== 'poste' || n >= CABEM.postes) continue;
      const { x, y, z, dx, dz, luz = 'led', avenida } = s;
      const { as, forca } = acendeEm(x, z, luz, avenida);
      this.onde.setXYZ(n, x - dx * LENTE.avanca, y + LENTE.alto, z - dz * LENTE.avanca);
      this.casas.setXY(n, dx, dz);
      this.aceso.setXYZW(n, as, luz === 'sodio' ? 1 : 0, caidos.has(chave(x, z)) ? 0 : forca, ESQUENTA[luz]);
      n++;
    }
    this.postes.instanceCount = n;
    mandar(n, this.onde, this.casas, this.aceso);
    this.mapa.sujo = true;
  }

  /** Escolhe as luzes de loja em volta da câmera, com o quanto cada uma está acesa a esta hora. */
  private abrirLojas(x: number, z: number, minuto: number): void {
    const { cidade: { lojas }, lojas: visto } = this;
    const agora = Math.floor(minuto);
    if (visto.versao === lojas.versao && visto.minuto === agora && Math.hypot(x - visto.x, z - visto.z) < ANDOU) return;
    this.lojas = { versao: lojas.versao, minuto: agora, x, z };
    let n = 0;
    const por = (l: LuzDeLoja) => {
      const quanto = luzDaLoja(l.apaga, agora);
      this.meio.setXYZW(n, l.x, l.y, l.z, 0);
      this.eixo.setXYZW(n, l.dx, l.dz, l.comprido, l.largo);
      this.brilho.setXYZW(n, l.cor[0] * quanto, l.cor[1] * quanto, l.cor[2] * quanto, -(l.alto ?? 0));
      n++;
    };
    for (const l of lojas.todas()) if (n < CABEM.lojas && Math.abs(l.x - x) < ATE && Math.abs(l.z - z) < ATE) por(l);
    this.dasLojas.instanceCount = n;
    mandar(n, this.meio, this.eixo, this.brilho);
  }

  /** Quem está ao volante vê a cabine dele no escuro, com a rua acesa lá fora. Nulo quando a câmera está do lado de fora. */
  sentar(modelo: Pick<ModeloCarro, 'grupo' | 'olhoMotorista'> | null, { comprimento, largura, altura }: Pick<FichaCarro, 'comprimento' | 'largura' | 'altura'>): void {
    if (!modelo) return MapaDeLuz.sentar(null);
    const [y0, z0, z1] = [0.15, -comprimento / 2, modelo.olhoMotorista.z + ATE_O_VIDRO];
    const meia = [largura / 2 - 0.03, (altura + 0.05 - y0) / 2, (z1 - z0) / 2] as const;
    const caixa = this.caixa.makeScale(...meia).setPosition(0, y0 + meia[1], (z0 + z1) / 2);
    MapaDeLuz.sentar(caixa.premultiply(modelo.grupo.matrixWorld).invert());
  }

  /** Uma vez por quadro, com a câmera já no lugar e antes de desenhar qualquer vista da rua. */
  quadro(r: WebGLRenderer, camera: Camera, minuto: number): void {
    const { ensaio, carros, aoLonge } = this;
    relogio.minuto.value = minuto = ensaio ? ENSAIO : minuto;
    if (!ensaio && minuto > 0) acertarPaineis(minuto);
    const aceso = ensaio || this.quanto > 0;
    acertarAcesos(this.quanto, minuto);
    for (const c of this.claroes) c.visible = aceso;
    aoLonge.mostrar(aceso, minuto);
    carros.enviar(ensaio);
    if (!aceso) return;
    const { x, y, z } = camera.position;
    virarParaOCentro(x, z);
    this.contar();
    this.abrirLojas(x, z, minuto);
    // enquanto os postes acendem, um a um, o quadro deles muda; depois só quando a câmera anda
    if (Math.abs(minuto - this.visto.minuto) > 0.04) {
      this.mapa.sujo = true;
      this.visto.minuto = minuto;
    }
    paraOsBrilhos.minuto.value = minuto;
    this.mapa.fotografar(r, x, y, z, minuto);
  }
}
