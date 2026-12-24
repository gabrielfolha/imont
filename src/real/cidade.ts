import { Box3, BufferAttribute, BufferGeometry, Group, LOD, type Material, type Mesh, type Object3D, type Scene } from 'three';
import { hatch91 } from '../carros';
import { type MateriaisMalha, montarClasse } from '../cenario/malha';
import { catalogo } from '../garagem/catalogo';
import type { Objeto } from '../mapa/objetos';
import type { MateriaisColados } from '../marcos';
import { pendurar } from '../marcos/bloco';
import type { PontoDeGente } from '../marcos/conhecidos/marco';
import type { Parada } from '../marcos/tipos';
import { CAMADA, type JoltModulo } from '../fisica/jolt';
import type { Estacionados } from '../fisica/estacionados';
import type { Mundo } from '../fisica/mundo';
import { LuzesDasLojas } from '../noite/lojas';
import { CaixaDoBloco, cortarBlocos } from './caixa-do-bloco';
import { ChaoEmBlocos } from './chao-blocos';
import { montarChao } from './chao-junto';
import { type Indice, chaveBloco } from './formato';
import type { MalhaCrua } from './fachadas';
import { FrotaParada, criarMeio } from './frota-parada';
import type { Gerador, Resposta } from './gerador';
import { FISICA, type Malha, type NomeMalha } from './malha';
import { type Parado, estaNaHora } from './parados';
import type { PlantaBloco } from './planta';
import type { Porta } from './portas';
import type { RuaQueQuebra } from './rua-que-quebra';
import { type Solta, comPecas } from './soltas';

interface Carregado {
  i: number;
  j: number;
  /** Já pedido ao gerador; o resto só existe quando ele responde. */
  resposta: Resposta | null;
  grupo: Group | null;
  corpos: JoltModulo.Body[];
  /** Malhas que ainda vão para a física, quando o carro chegar perto. */
  fisica: { chao: Malha[]; obstaculo: Malha[] } | null;
  planta: PlantaBloco | null;
  /** O chão deste bloco já está inteiro na física. */
  firme: boolean;
  /** Prédios de ver de longe e, quando o carro está perto, os completos. */
  longe: Group | null;
  perto: Group | null;
  detalhe: 'nao' | 'pedido' | 'pronto';
  /** Carros parados: a lista, o desenho de longe e se já foram entregues a quem cuida da física deles. */
  parados: Objeto[];
  ids: number[];
  /** Os que não estão ali a esta hora, e que hora era quando se olhou. */
  fora: Set<number>;
  hora: number;
  /** Os prédios e os carros parados dele já estão na tela. */
  montado: boolean;
  estacionado: boolean;
  frota: FrotaParada | null;
  /** O tamanho de tudo o que ele desenha. */
  caixa: CaixaDoBloco;
}

/** Até quantos blocos de distância se desenha e até quantos há chão sólido. */
const VER = 2;
const PISAR = 1;
/** A ficha de cada carro que pode estar parado na rua, pelo id. */
const FICHAS = new Map(catalogo.map((c) => [c.id, c.ficha]));
/** A que distância do bloco (m) os prédios ganham os detalhes, e a partir de qual os perdem. */
const DETALHAR = 90;
const SIMPLIFICAR = 150;
/** Mais longe que isto (m) os carros parados de um bloco vão e vêm com a hora. O relógio que pula tantos minutos de uma vez é noite dormida: aí mudam todos. */
const TROCA_DE_HORA = 190;
const PULOU = 45;

const NENHUMA: ReadonlySet<number> = new Set();
const CAIXA = new Box3();

/**
 * Monta na tela as malhas do cenário que vieram do obreiro, cada uma com a sombra e o alcance da classe dela, e as
 * acrescenta a `montadas`. As de número em `ficam` guardam o índice na memória: é por ele que uma peça some do meio das outras.
 */
function montarCruas(malhas: readonly MalhaCrua[], unicos: MateriaisMalha, montadas: Mesh[] = [], ficam = NENHUMA): Group {
  const grupo = new Group();
  const guardados = new Set<BufferAttribute>();
  for (const m of malhas) {
    const g = new BufferGeometry();
    for (const a of m.atributos) g.setAttribute(a.nome, new BufferAttribute(a.vetor, a.tamanho, a.normalizado));
    const indice = new BufferAttribute(m.indices, 1);
    g.setIndex(indice);
    if (ficam.has(montadas.length)) guardados.add(indice);
    const o = montarClasse(m.classe, g, unicos);
    montadas.push((o instanceof LOD ? o.levels[0]!.object : o) as Mesh);
    grupo.add(o);
  }
  return soltarVetores(grupo, guardados);
}

/**
 * Prédio, comércio e calçada não precisam dos números na memória depois que a placa de vídeo os recebeu: só o chão
 * e a colisão voltam a ser lidos (pela física). Guardar tudo custava dezenas de megabytes por bloco visto de perto.
 */
function soltarVetores<T extends Object3D>(grupo: T, menos: ReadonlySet<unknown> = NENHUMA): T {
  grupo.traverse((o) => {
    const g = (o as Mesh).geometry as BufferGeometry | undefined;
    if (!g) return;
    // o corte de vista usa a esfera: tem de ser medida antes de os vetores irem embora
    if (!g.boundingSphere) g.computeBoundingSphere();
    if (!g.boundingBox) g.computeBoundingBox();
    for (const a of [...Object.values(g.attributes), g.index]) if (!menos.has(a)) (a as BufferAttribute | null)?.onUpload(function (this: BufferAttribute) {
      (this as unknown as { array: null }).array = null;
    });
  });
  return grupo;
}

/** Quanto serviço de montagem cabe num quadro, em milissegundos. Cada serviço é pequeno; vários rodam até dar isto. */
const FOLGA_DO_QUADRO = 5;
/** O mesmo, enquanto se espera sem nada andando na tela. */
const FOLGA_DA_ESPERA = 24;
/** Malhas de prédio montadas por serviço. */
const FATIA = 6;

/** Passa tudo de um grupo para o outro. */
function mudar(de: Group, para: Group): void {
  for (const o of [...de.children]) para.add(o);
}

function descartar(g: Group): void {
  g.traverse((o) => (o as Mesh).geometry?.dispose());
}

/** Junta as malhas de uma lista numa só, para virar um único corpo na física. */
function juntar(malhas: readonly Malha[]): { posicoes: Float32Array; indices: Uint32Array } {
  const posicoes = new Float32Array(malhas.reduce((s, m) => s + m.posicoes.length, 0));
  const indices = new Uint32Array(malhas.reduce((s, m) => s + m.indices.length, 0));
  let [p, k] = [0, 0];
  for (const m of malhas) {
    posicoes.set(m.posicoes, p);
    for (let i = 0; i < m.indices.length; i++) indices[k + i] = m.indices[i]! + p / 3;
    p += m.posicoes.length;
    k += m.indices.length;
  }
  return { posicoes, indices };
}

/**
 * A cidade aos pedaços: pede ao gerador os blocos em volta do carro, põe na cena e na física e tira o que ficou longe.
 * A vista e a física saem dos mesmos números. Cada quadro faz no máximo um serviço pesado, para não travar.
 */
export class Cidade {
  readonly grupo = new Group();
  /** Os carros parados, em coordenadas da cidade. */
  readonly frota = new Group();
  private readonly meio = criarMeio();
  private readonly blocos = new Map<string, Carregado>();
  private readonly tarefas: (() => void)[] = [];
  private pedidos = 0;
  private detalhando = false;
  /** Quem dá física aos carros parados; ligado por quem monta o jogo. */
  estacionados: Pick<Estacionados, 'por' | 'tirar' | 'mexeram'> | null = null;
  /** Alguém do trânsito está nesta vaga, ou vindo para ela: o carro do mapa não volta agora. */
  vagaTomada: (id: number) => boolean = () => false;
  /** Minutos desde a meia-noite. Quem joga sem relógio joga à tarde. */
  private minutos = 15 * 60;
  /** Quem cuida do que se derruba nas calçadas; ligado por quem monta o jogo. */
  soltas: RuaQueQuebra | null = null;
  private readonly vagas = new Map<number, { b: Carregado; n: number }>();
  private vezFrota = 0;
  private readonly foco = { x: 0, z: 0 };
  /** Quantas vezes um bloco entrou ou saiu. */
  private mudancas = 0;
  /** A luz que os comércios jogam na calçada à noite. */
  readonly lojas = new LuzesDasLojas();
  /** Chamado quando um bloco entra ou sai. */
  aoMudar: () => void = () => undefined;
  /** O chão dos pneus: os mesmos triângulos que vão para o Jolt e para a tela. */
  private readonly pneus = new ChaoEmBlocos();
  /** O que falhou ao gerar algum bloco (os últimos): o bloco saiu sem aquela parte. Para os testes e para quem mede. */
  readonly avisos: string[] = [];
  /** Medidas do carregamento, para o relatório de desempenho. */
  readonly medidas = { gerados: 0, msGerar: 0, msMaior: 0, msPor: 0, msPorMaior: 0, triangulos: 0, msDetalhar: 0, msDetalharMaior: 0, falhas: 0, msQuadroMaior: 0 };

  constructor(private readonly indice: Indice, readonly gerador: Gerador, readonly materiais: Record<NomeMalha, Material>, readonly unicos: MateriaisMalha, readonly colados: MateriaisColados, private mundo: Mundo) {
    this.grupo.matrixAutoUpdate = false;
    // nada aqui anda: cada bloco acerta as posições dele quando entra, e ninguém volta a conferir
    this.grupo.updateMatrixWorld = () => undefined;
    this.grupo.add(this.frota);
    this.frota.add(this.meio.malha);
    mundo.chao = this.pneus;
  }

  /**
   * Passa a pôr o chão e os obstáculos em outro mundo da física (trocou de carro, começou outra partida).
   * O que está na tela fica; o que era sólido no mundo antigo foi embora com ele e volta aqui nos próximos quadros.
   */
  ligar(mundo: Mundo): void {
    if (mundo === this.mundo) return;
    this.mundo = mundo;
    mundo.chao = this.pneus;
    this.tarefas.length = 0;
    for (const b of this.blocos.values()) {
      this.pneus.tirar(chaveBloco(b.i, b.j));
      b.corpos = [];
      b.estacionado = false;
      b.firme = false;
      if (b.resposta) {
        b.fisica = this.separar(b.resposta.malhas);
        if (!b.grupo) this.tarefas.push(() => this.mostrar(b, b.resposta!));
      }
      if (b.detalhe === 'pedido') b.detalhe = 'nao';
    }
  }

  /** O mesmo que `atualizar`, com o nome que o palco usa. */
  seguir(x: number, z: number): void {
    this.atualizar(x, z);
  }

  private bloco(x: number, z: number): [number, number] {
    return [Math.floor(x / this.indice.lado), Math.floor(z / this.indice.lado)];
  }

  /** Se o bloco (i, j) já está na tela: a paisagem de longe tira as casas dela dali. */
  temVista = (i: number, j: number): boolean => !!this.blocos.get(chaveBloco(i, j))?.grupo;

  /** Entra na cena, e antes de cada vista some com os blocos que ela não alcança. */
  entrarNa(cena: Scene): void {
    const antes = cena.onBeforeRender;
    cena.add(this.grupo);
    cena.onBeforeRender = (...quadro) => {
      antes.apply(cena, quadro);
      const [r, , camera] = quadro;
      cortarBlocos(this.blocos.values(), camera, r.shadowMap.needsUpdate ? this.foco : null);
    };
  }

  /** Chamado a cada quadro com a posição do carro. */
  atualizar(x: number, z: number, folga = FOLGA_DO_QUADRO): void {
    [this.foco.x, this.foco.z] = [x, z];
    const [ci, cj] = this.bloco(x, z);
    // pede primeiro o que está mais perto
    const querer: [number, number, number][] = [];
    for (let j = cj - VER; j <= cj + VER; j++) for (let i = ci - VER; i <= ci + VER; i++) if (!this.blocos.has(chaveBloco(i, j))) querer.push([i, j, Math.hypot(i - ci, j - cj)]);
    querer.sort((a, b) => a[2] - b[2]);
    for (const [i, j] of querer) {
      if (this.pedidos >= 2) break;
      this.pedir(i, j);
    }
    for (const [k, b] of this.blocos) {
      const longe = Math.max(Math.abs(b.i - ci), Math.abs(b.j - cj));
      if (longe > VER + 1 && b.resposta) {
        this.tirar(b);
        this.blocos.delete(k);
        this.mudancas++;
        this.aoMudar();
      } else if (b.fisica && longe <= PISAR) {
        const { chao, obstaculo } = b.fisica;
        b.fisica = null;
        const [mato, ruas] = [chao.filter((m) => m.nome === 'grama'), chao.filter((m) => m.nome !== 'grama')];
        this.tarefas.push(
          ...[...ruas, ...mato].map((m) => () => this.pisar(b, [m])),
          () => this.solidificar(b, ruas, CAMADA.chao, 0.6), () => this.solidificar(b, mato, CAMADA.chao, 0.6), () => this.solidificar(b, obstaculo, CAMADA.obstaculo, 0.3), () => this.estacionar(b), () => void (b.firme = true),
        );
      } else if (b.corpos.length > 0 && longe > PISAR + 1 && b.resposta) {
        for (const c of b.corpos) this.mundo.tirar(c);
        this.desestacionar(b);
        this.pneus.tirar(chaveBloco(b.i, b.j));
        b.corpos = [];
        b.firme = false;
        b.fisica = this.separar(b.resposta.malhas);
      }
    }
    const velho = [...this.blocos.values()].find((b) => b.grupo && b.hora !== this.hora && this.ateBloco(b, x, z) > TROCA_DE_HORA);
    if (velho) this.acertarHora(velho);
    this.detalhar(x, z);
    this.soltas?.seguir(x, z);
    // um bloco por quadro acerta se os carros parados dele aparecem com a malha de longe ou com a do meio
    const perto = [...this.blocos.values()].filter((b) => Math.abs(b.i - ci) <= 1 && Math.abs(b.j - cj) <= 1);
    perto[this.vezFrota++ % (perto.length || 1)]?.frota?.seguir(x, z);
    // serviços pequenos, um atrás do outro, até a folga do quadro acabar: nenhum sozinho pode engasgar a tela
    const comeco = performance.now();
    let agora = comeco;
    while (this.tarefas.length > 0 && agora - comeco < folga) {
      this.tarefas.shift()!();
      const depois = performance.now();
      this.medidas.msPor += depois - agora;
      this.medidas.msPorMaior = Math.max(this.medidas.msPorMaior, depois - agora);
      agora = depois;
    }
    this.medidas.msQuadroMaior = Math.max(this.medidas.msQuadroMaior, agora - comeco);
  }

  /** Prédios completos só perto do carro: pede ao obreiro quando o bloco chega perto e devolve a memória quando se afasta. */
  private detalhar(x: number, z: number): void {
    const L = this.indice.lado;
    for (const b of this.blocos.values()) {
      if (!b.longe || !b.grupo) continue;
      const d = Math.hypot(Math.max(b.i * L - x, 0, x - (b.i + 1) * L), Math.max(b.j * L - z, 0, z - (b.j + 1) * L));
      if (b.detalhe === 'nao' && d < DETALHAR && !this.detalhando) {
        b.detalhe = 'pedido';
        this.detalhando = true;
        void this.gerador.detalhar(b.i, b.j).then((r) => {
          this.detalhando = false;
          this.medidas.msDetalhar += r.ms;
          this.medidas.msDetalharMaior = Math.max(this.medidas.msDetalharMaior, r.ms);
          this.medidas.falhas += r.falhas;
          if (this.blocos.get(chaveBloco(b.i, b.j)) === b) this.lojas.por(chaveBloco(b.i, b.j), r.comercio, b.i * L, b.j * L);
          // monta aos poucos, escondido, e só troca quando estiver inteiro: são mais de cem malhas por bloco
          const perto = new Group();
          perto.visible = false;
          const vale = () => this.blocos.get(chaveBloco(b.i, b.j)) === b && b.grupo !== null && b.longe !== null;
          const [montadas, ficam] = [[] as Mesh[], comPecas(r.pecas)];
          for (let k = 0; k < r.malhas.length; k += FATIA) this.tarefas.push(() => vale() && mudar(montarCruas(r.malhas.slice(k, k + FATIA), this.unicos, montadas, ficam), perto));
          for (let k = 0; k < r.comercio.length; k += FATIA) this.tarefas.push(() => vale() && mudar(soltarVetores(pendurar(r.comercio.slice(k, k + FATIA), this.unicos, this.colados)), perto));
          this.tarefas.push(() => {
            if (!vale()) return void descartar(perto);
            b.perto = perto;
            b.grupo!.add(perto);
            perto.updateMatrixWorld(true);
            b.caixa.abranger(perto);
            // o que já caiu some das malhas novas antes de elas aparecerem
            this.soltas?.desenhou(chaveBloco(b.i, b.j), 'perto', montadas, r.pecas);
            perto.visible = true;
            b.longe!.visible = false;
            b.detalhe = 'pronto';
          });
        });
      } else if (b.detalhe === 'pronto' && d > SIMPLIFICAR && b.perto) {
        this.soltas?.apagou(chaveBloco(b.i, b.j));
        b.grupo.remove(b.perto);
        descartar(b.perto);
        b.perto = null;
        b.longe.visible = true;
        b.detalhe = 'nao';
      }
    }
  }

  /**
   * Espera ficar pronto (vista e chão) o que há em volta de um ponto: para o começo, antes de pôr o carro na rua.
   * Com `raio`, só os blocos que chegam a menos disso dele: o resto entra depois, enquanto se joga.
   */
  async esperar(x: number, z: number, raio = Infinity): Promise<void> {
    const [ci, cj] = this.bloco(x, z);
    const L = this.indice.lado;
    const longe = (i: number, j: number) => Math.hypot(Math.max(i * L - x, 0, x - (i + 1) * L), Math.max(j * L - z, 0, z - (j + 1) * L));
    const dali: string[] = [];
    for (let j = cj - PISAR; j <= cj + PISAR; j++) for (let i = ci - PISAR; i <= ci + PISAR; i++) if (longe(i, j) < raio) dali.push(chaveBloco(i, j));
    const pronto = (k: string) => {
      const b = this.blocos.get(k);
      return b !== undefined && b.firme && b.montado;
    };
    for (;;) {
      this.atualizar(x, z, FOLGA_DA_ESPERA);
      if (dali.every(pronto) && !this.soltas?.falta && (raio < Infinity || this.tarefas.length === 0)) return;
      await new Promise((r) => setTimeout(r, 4));
    }
  }

  /** Como `esperar`, e mais os prédios inteiros de quem está perto: para quem chega de uma vez, nada surgir na frente dele. */
  async montar(x: number, z: number): Promise<void> {
    await this.esperar(x, z);
    const falta = (b: Carregado) => b.longe !== null && b.grupo !== null && b.detalhe !== 'pronto' && this.ateBloco(b, x, z) < DETALHAR;
    while ([...this.blocos.values()].some(falta) || this.tarefas.length > 0) {
      this.atualizar(x, z, FOLGA_DA_ESPERA);
      await new Promise((r) => setTimeout(r, 4));
    }
  }

  private pedir(i: number, j: number): void {
    const b: Carregado = { i, j, resposta: null, grupo: null, corpos: [], fisica: null, planta: null, firme: false, longe: null, perto: null, detalhe: 'nao', parados: [], frota: null, ids: [], fora: new Set(), hora: 0, montado: false, estacionado: false, caixa: new CaixaDoBloco() };
    this.blocos.set(chaveBloco(i, j), b);
    this.pedidos++;
    void this.gerador.gerar(i, j).then((r) => {
      this.pedidos--;
      // pode ter ficado longe enquanto era gerado
      if (this.blocos.get(chaveBloco(i, j)) !== b) return;
      b.resposta = r;
      b.planta = r.planta;
      this.lojas.por(chaveBloco(i, j), r.comercio, r.x0, r.z0);
      this.mudancas++;
      this.aoMudar();
      b.fisica = this.separar(r.malhas);
      this.medidas.gerados++;
      this.medidas.falhas += r.avisos.length;
      this.avisos.push(...r.avisos);
      if (this.avisos.length > 40) this.avisos.splice(0, this.avisos.length - 40);
      this.medidas.msGerar += r.ms;
      this.medidas.msMaior = Math.max(this.medidas.msMaior, r.ms);
      this.tarefas.push(() => this.mostrar(b, r));
    });
  }

  private separar(malhas: readonly Malha[]): { chao: Malha[]; obstaculo: Malha[] } {
    return { chao: malhas.filter((m) => FISICA[m.nome] === 'chao'), obstaculo: malhas.filter((m) => FISICA[m.nome] === 'obstaculo') };
  }

  private mostrar(b: Carregado, r: Resposta): void {
    if (this.blocos.get(chaveBloco(b.i, b.j)) !== b) return;
    const grupo = new Group();
    grupo.position.set(r.x0, 0, r.z0);
    grupo.updateMatrix();
    grupo.matrixAutoUpdate = false;
    const { todas, juntas } = montarChao(r.malhas, this.materiais);
    for (const m of todas.values()) {
      grupo.add(m);
      this.medidas.triangulos += m.geometry.index!.count / 3;
    }
    for (const m of juntas) soltarVetores(m);
    // carros parados: os modelos leves, em cópias; a física deles entra com o chão do bloco
    b.parados = r.parados.map((c): Objeto => ({ nome: 'carro', forma: { tipo: 'carro', ficha: FICHAS.get(c.ficha) ?? hatch91, cor: c.cor }, pos: [c.x, c.y, c.z], rot: c.rot }));
    b.ids = r.parados.map((c) => c.id);
    b.ids.forEach((id, n) => this.vagas.set(id, { b, n }));
    [b.fora, b.hora] = [this.ausentes(r.parados), this.hora];
    // os carros parados e os prédios de longe entram nos quadros seguintes, aos poucos
    const longe = (b.longe = new Group());
    grupo.add(longe);
    const vale = () => this.blocos.get(chaveBloco(b.i, b.j)) === b && b.longe === longe;
    const encaixar = (g: Group) => {
      const novos = [...g.children];
      mudar(g, longe);
      for (const o of novos) {
        o.updateMatrixWorld(true);
        b.caixa.abranger(o);
      }
    };
    this.tarefas.push(() => {
      if (!vale()) return;
      b.frota = new FrotaParada(b.parados, this.meio);
      b.ids.forEach((id, n) => b.fora.has(id) && b.frota!.aparecer(n, false));
      this.frota.add(b.frota.grupo);
    });
    const chave = chaveBloco(b.i, b.j);
    this.tarefas.push(() => vale() && this.soltas?.entrou(chave, r.x0, r.z0, r.soltas, todas.get('placa')));
    const [montadas, ficam] = [[] as Mesh[], comPecas(r.pecas)];
    for (let k = 0; k < r.predios.length; k += FATIA) this.tarefas.push(() => vale() && encaixar(montarCruas(r.predios.slice(k, k + FATIA), this.unicos, montadas, ficam)));
    this.tarefas.push(() => vale() && this.soltas?.desenhou(chave, 'longe', montadas, r.pecas));
    for (let k = 0; k < r.comercio.length; k += FATIA) this.tarefas.push(() => vale() && encaixar(soltarVetores(pendurar(r.comercio.slice(k, k + FATIA), this.unicos, this.colados))));
    // montados os prédios de longe, os números deles não são mais de ninguém: sem isto a resposta do obreiro os seguraria
    this.tarefas.push(() => {
      r.predios = [];
      r.comercio = [];
      b.montado = true;
    });
    grupo.updateMatrixWorld(true);
    b.caixa.abranger(grupo);
    b.grupo = grupo;
    this.grupo.add(grupo);
  }

  /** O chão do bloco está firme: os carros parados dele passam a existir para a física (quem cuida é `estacionados`). */
  private estacionar(b: Carregado): void {
    if (b.estacionado || this.blocos.get(chaveBloco(b.i, b.j)) !== b) return;
    b.estacionado = true;
    this.entregar(b);
  }

  private entregar(b: Carregado): void {
    const dados = b.resposta!.parados;
    this.estacionados?.por(chaveBloco(b.i, b.j), b.parados.flatMap((o, n) => (o.forma.tipo === 'carro' && !b.fora.has(b.ids[n]!) ? [{ id: b.ids[n]!, pos: o.pos, rot: o.rot, ficha: o.forma.ficha, cor: o.forma.cor, volante: dados[n]!.volante }] : [])));
  }

  private get hora(): number {
    return Math.floor(this.minutos / 60) % 24;
  }

  /** Que horas são. Os carros parados vão e vêm com o dia: na frente do comércio de dia, na frente de casa de noite. */
  passarHora(minutos: number): void {
    const pulou = Math.abs(minutos - this.minutos) > PULOU;
    this.minutos = minutos;
    if (pulou) for (const b of this.blocos.values()) this.tarefas.push(() => this.acertarHora(b));
  }

  /** Quem não está na vaga a esta hora. O carro em que o jogador mexeu fica onde ele deixou. */
  private ausentes(parados: readonly Parado[]): Set<number> {
    return new Set(parados.filter((p) => !this.estacionados?.mexeram(p.id) && (!estaNaHora(p, this.hora) || this.vagaTomada(p.id))).map((p) => p.id));
  }

  private acertarHora(b: Carregado): void {
    const chave = chaveBloco(b.i, b.j);
    if (this.blocos.get(chave) !== b || !b.grupo || !b.resposta) return;
    const [antes, fora] = [b.fora, this.ausentes(b.resposta.parados)];
    [b.fora, b.hora] = [fora, this.hora];
    if (antes.size === fora.size && [...fora].every((id) => antes.has(id))) return;
    if (b.estacionado) this.estacionados?.tirar(chave);
    b.ids.forEach((id, n) => antes.has(id) !== fora.has(id) && b.frota?.aparecer(n, !fora.has(id)));
    if (b.estacionado) this.entregar(b);
  }

  /** Metros de um ponto ao bloco. */
  private ateBloco(b: Carregado, x: number, z: number): number {
    const { lado } = this.indice;
    return Math.hypot(Math.max(b.i * lado - x, 0, x - (b.i + 1) * lado), Math.max(b.j * lado - z, 0, z - (b.j + 1) * lado));
  }

  /** Antes de tirar o chão: os carros parados do bloco saem da física. */
  private desestacionar(b: Carregado): void {
    if (!b.estacionado) return;
    b.estacionado = false;
    this.estacionados?.tirar(chaveBloco(b.i, b.j));
  }

  /**
   * Um carro parado virou físico (`onde` nulo: outro o desenha de perto, a cópia de longe some) ou voltou a ser só
   * desenho, no lugar em que ficou. Id de bloco que já saiu é ignorado.
   */
  virar(id: number, onde: { pos: readonly [number, number, number]; rot: readonly [number, number, number, number] } | null): void {
    const v = this.vagas.get(id);
    if (v && !(onde && v.b.fora.has(id)) && this.blocos.get(chaveBloco(v.b.i, v.b.j)) === v.b) v.b.frota?.virar(v.n, onde);
  }

  /** Há chão firme na física neste ponto. */
  firmeEm(x: number, z: number): boolean {
    return this.blocos.get(chaveBloco(...this.bloco(x, z)))?.firme === true;
  }

  private solidificar(b: Carregado, malhas: Malha[], camada: number, atrito: number): void {
    if (malhas.length === 0 || !b.resposta || !this.blocos.has(chaveBloco(b.i, b.j))) return;
    const { posicoes, indices } = juntar(malhas);
    b.corpos.push(this.mundo.porMalha(posicoes, indices, [b.resposta.x0, 0, b.resposta.z0], camada, atrito));
  }

  /** Chão dos pneus deste bloco. */
  private pisar(b: Carregado, malhas: Malha[]): void {
    if (malhas.length === 0 || !b.resposta || this.blocos.get(chaveBloco(b.i, b.j)) !== b) return;
    this.pneus.por(chaveBloco(b.i, b.j), malhas, b.resposta.x0, b.resposta.z0);
  }

  private tirar(b: Carregado): void {
    for (const c of b.corpos) this.mundo.tirar(c);
    this.desestacionar(b);
    for (const id of b.ids) if (this.vagas.get(id)?.b === b) this.vagas.delete(id);
    if (b.frota) {
      this.frota.remove(b.frota.grupo);
      b.frota.descartar();
    }
    this.pneus.tirar(chaveBloco(b.i, b.j));
    this.soltas?.saiu(chaveBloco(b.i, b.j));
    this.lojas.tirar(chaveBloco(b.i, b.j));
    if (!b.grupo) return;
    this.grupo.remove(b.grupo);
    for (const o of b.grupo.children) if ((o as Mesh).isMesh) this.medidas.triangulos -= ((o as Mesh).geometry.index?.count ?? 0) / 3;
    descartar(b.grupo);
  }

  /** Os prédios em volta deste ponto estão desenhados com todos os detalhes. */
  detalhadoEm(x: number, z: number): boolean {
    return this.blocos.get(chaveBloco(...this.bloco(x, z)))?.detalhe === 'pronto';
  }

  /** As malhas do chão e dos prédios que tocam esta caixa do mapa, como estão agora: um bloco que muda de versão traz outras. */
  *malhasEm(caixa: Box3): Iterable<Mesh> {
    const [c, m] = [CAIXA, caixa];
    for (const b of this.blocos.values()) {
      if (!b.grupo || this.ateBloco(b, (m.min.x + m.max.x) / 2, (m.min.z + m.max.z) / 2) > m.max.x - m.min.x + m.max.z - m.min.z) continue;
      for (const o of [...b.grupo.children, ...(b.longe?.visible ? b.longe.children : []), ...(b.perto?.children ?? [])]) {
        const malha = (o instanceof LOD ? o.levels[0]!.object : o) as Mesh;
        const g = malha.isMesh ? malha.geometry : null;
        if (!g) continue;
        if (!g.boundingBox && g.attributes.position?.array) g.computeBoundingBox();
        if (g.boundingBox && c.copy(g.boundingBox).applyMatrix4(malha.matrixWorld).intersectsBox(m)) yield malha;
      }
    }
  }

  /** O chão e os obstáculos dos blocos a menos de `raio` metros deste ponto, na física. */
  corposEm(x: number, z: number, raio: number): { chao: JoltModulo.Body[]; obstaculo: JoltModulo.Body[] } {
    const todos = [...this.blocos.values()].flatMap((b) => (b.corpos.length && this.ateBloco(b, x, z) < raio ? b.corpos : []));
    return { chao: todos.filter((c) => c.GetObjectLayer() === CAMADA.chao), obstaculo: todos.filter((c) => c.GetObjectLayer() === CAMADA.obstaculo) };
  }

  /** As plantas dos blocos carregados, para o minimapa e o nome da rua. */
  *plantas(): Iterable<PlantaBloco> {
    for (const b of this.blocos.values()) if (b.planta) yield b.planta;
  }

  /** O mapa deixou um carro parado nesta vaga, e o bloco dela está carregado. */
  temParado(id: number): boolean {
    const v = this.vagas.get(id);
    return !!v && !v.b.fora.has(id);
  }

  /** O carro parado nesta vaga a esta hora, como o mapa o pôs. */
  parado(id: number): Parado | null {
    const v = this.vagas.get(id);
    return v && !v.b.fora.has(id) ? v.b.resposta!.parados[v.n]! : null;
  }

  /** Muda quando um bloco entra ou sai. */
  get versao(): number {
    return this.mudancas;
  }

  /** O que foi posto em pé nas ruas dos blocos carregados, caído ou não. */
  *emPe(): Iterable<Solta> {
    for (const b of this.blocos.values()) if (b.resposta) yield* b.resposta.soltas.coisas;
  }

  private entradas: { de: number; portas: readonly Porta[]; gente: readonly PontoDeGente[] } = { de: -1, portas: [], gente: [] };
  /** As portas dos prédios dos blocos carregados. A lista é a mesma enquanto nenhum bloco entrar ou sair. */
  get portas(): readonly Porta[] {
    return this.listar().portas;
  }

  /** Os bancos e os cantos em que cabe gente, nos blocos carregados. */
  get gente(): readonly PontoDeGente[] {
    return this.listar().gente;
  }

  private listar(): typeof this.entradas {
    if (this.entradas.de === this.mudancas) return this.entradas;
    const blocos = [...this.blocos.values()].flatMap((b) => b.resposta ?? []);
    return (this.entradas = { de: this.mudancas, portas: blocos.flatMap((b) => b.portas), gente: blocos.flatMap((b) => b.gente) });
  }

  /** Os carros parados dos blocos carregados a menos de `raio` metros, como a cidade os sorteou (posição e giro). */
  paradosPerto(x: number, z: number, raio: number): Objeto[] {
    return [...this.blocos.values()].flatMap((b) => b.parados.filter((c, n) => !b.fora.has(b.ids[n]!) && Math.hypot(c.pos[0] - x, c.pos[2] - z) < raio));
  }

  /** As bombas e os calibradores dos blocos carregados. */
  *paradas(): Iterable<Parada> {
    for (const b of this.blocos.values()) if (b.resposta) yield* b.resposta.paradas;
  }

  get carregados(): number {
    let n = 0;
    for (const b of this.blocos.values()) if (b.grupo) n++;
    return n;
  }
}
