import { BoxGeometry, Group, Mesh, MeshBasicMaterial, type Object3D, PlaneGeometry, type Scene } from 'three';
import { descartarGeometrias } from '../cenario/carros';
import type { Lampadas } from '../cenario/luzes';
import { Malha, type MateriaisMalha } from '../cenario/malha';
import { ChaoDosPneus } from '../fisica/chao-pneu';
import { CAMADA } from '../fisica/jolt';
import type { V3 } from '../fisica/matematica';
import type { Mundo } from '../fisica/mundo';
import type { Objeto } from '../mapa/objetos';
import { type Lugar3D, levar, levarMalha, levarObjeto, trazer } from '../mapa/pedaco';
import type { Pose } from '../mapa/vaga';
import { type Forma2, distancia, vistoDeCima } from '../pessoas/mente/plano';
import type { Quebra } from '../quebra/quebra';
import { Claridade, Vidro, salaEm } from './claridade';
import { Desenho, LANTERNA, desenharFolha } from './desenho';
import { FolhaDoPortao } from './folha-do-portao';
import type { Comodo, Planta } from './formato';
import { type Obra, TRILHO, construir, motorDoPortao } from './obra';
import { Portao } from './portao';
import { Porta, portaPerto } from './portas';
import type { SomDeCasa, SonsDaCasa } from './sons';

/** Daqui para lá (m) a casa não aparece. */
const VER = 320;
/** O que há dentro dela é montado a menos disto (m) de quem joga e desmontado a mais disto, e só até aí ela responde à tecla. */
const DELE = { monta: 45, desmonta: 70 };
/** Na casa dos outros só entra quem quer: por dentro ela só existe para quem está na frente dela ou no lote. */
export const DO_VIZINHO = { monta: 7, desmonta: 28 };
/** Quanto do quadro se gasta montando a casa por dentro, em milissegundos. */
const FATIA = 3.5;
/** O desenho do lote cabe inteiro num pedaço só da malha: menos chamadas à placa. */
const [DX, DZ] = [16, 2];
/** De quão perto se aperta o controle do portão a pé, e de quão longe ele pega de dentro do carro, em metros. */
const [A_PE, DO_CARRO] = [2.4, 13];
/** Devagar: a mais que isto (m/s) quem passa na rua não está chegando em casa. */
const CHEGANDO = 6;
/** De quão perto se deita na cama, em metros. */
const NA_CAMA = 0.75;
/** De quão perto se abre o guarda-roupa, em metros. */
const NO_ARMARIO = 1.15;
/** A luz do cômodo fica acesa por mais tanto tempo depois que se sai dele, em segundos. */
const APAGA = 12;
/** Uma lâmpada de casa é bem mais fraca que a de um estacionamento. */
const LAMPADA = { forca: 5.5, alcance: 7 };
/** A lanterna do muro alcança a calçada e o pátio. */
const DO_MURO = { forca: 7, alcance: 8 };
/** Com a luz do céu mais fraca que isto, já se acende a da casa. */
const ESCURO = 0.52;
/** Quanto a lâmpada leva para chegar ao brilho dela, em segundos. */
const ACENDE = 0.12;

/** Quem joga, visto pela casa: onde pisa e para onde olha, ou o carro que dirige. */
export interface Morador {
  /** Onde ele pisa, a pé; nulo ao volante. */
  pe: V3 | null;
  /** Para onde a câmera a pé olha. */
  olha: number;
  /** Há um carro ao alcance da mão, e ele pode entrar. */
  carroNaMao: boolean;
  /** O carro ao volante. */
  carro: { x: number; z: number; rumo: number; velocidade: number; re: boolean };
  /** Os carros que existem na física, vistos de cima. */
  carros: () => readonly Forma2[];
}

/** O que a tecla F faz agora. */
interface Agora {
  dica: string;
  fazer(): void;
}

interface Luz {
  comodo: Comodo;
  /** O número do cômodo. */
  sala: number;
  /** Onde ela está, no mapa. */
  p: V3;
  placa: Mesh;
  /** Até quando fica acesa por quem passou por ali. */
  ate: number;
  /** De 0 a 1. */
  brilho: number;
}

/**
 * A casa do personagem no lote dela: o chão, as paredes, o portão, as portas e a luz. Na física ela existe sempre, para um carro
 * guardado nunca perder o chão. Por dentro só é desenhada para quem está perto, um pouco por quadro.
 */
export class Casa {
  readonly obra: Obra;
  readonly portao: Portao;
  readonly portas: readonly Porta[];
  /** O que não sai do caminho de quem anda pela rua. */
  readonly estorvos: readonly Forma2[];
  /** As paredes, no mapa: a câmera do carro não as atravessa. */
  readonly paredes: readonly Objeto[];
  /** O que há dentro da casa está desenhado. */
  montada = false;
  private readonly raiz = new Group();
  private readonly longe: Group;
  private interior: { passos: Generator<void>; grupos: Group[]; malhas: { m: Malha; de: MateriaisMalha }[] } | null = null;
  private readonly folhas: { porta: Porta; grupo: Object3D; deFora: boolean }[];
  readonly folhaDoPortao: FolhaDoPortao;
  private readonly luzes: readonly Luz[];
  /** As lanternas da frente, que acendem quando escurece. */
  private readonly lanternas: readonly { p: V3; vidro: Mesh }[];
  /** O que tem teto em cima recebe a luz do cômodo, e não a do céu. */
  readonly claridade: Claridade;
  private readonly vidros = {
    janela: new Vidro({ opaco: 0.42, brilho: 0.16 }, { opaco: 0.05, brilho: 0.02 }, '#16262e'),
    sacada: new Vidro({ opaco: 0.36, brilho: 0.14 }, { opaco: 0.16, brilho: 0.05 }, '#8fb9c4'),
  };
  private readonly deVidro: MateriaisMalha;
  /** De dentro deste cômodo se olha para fora pelo vidro? */
  private readonly atrasDoVidro: readonly boolean[];
  private readonly desenho: Desenho;
  /** Pontos do vão do portão, no mapa: um carro em cima de qualquer um deles não deixa fechar. */
  private readonly noVao: readonly (readonly [number, number])[];
  private relogio = 0;
  private agora: Agora | null = null;
  sons: SonsDaCasa | null = null;
  /** O que se faz no guarda-roupa do quarto de quem mora aqui; nulo na casa dos outros. */
  aoVestir: (() => void) | null = null;

  constructor(readonly planta: Planta, readonly lugar: Lugar3D, private readonly cena: Scene, private readonly mundo: Mundo, quebra: Quebra, private readonly unicos: MateriaisMalha, private readonly lampadas: Lampadas | null, private readonly alcance = DELE) {
    const obra = (this.obra = construir(planta));
    const { posicoes, indices } = obra.chao;
    const malha = levarMalha(lugar, { nome: 'piso', posicoes: [...posicoes], uvs: [], indices: [...indices] });
    mundo.porMalha(Float32Array.from(malha.posicoes), indices, [0, 0, 0], CAMADA.chao, 0.6);
    this.paredes = obra.corpos.map((o) => levarObjeto(lugar, o));
    for (const o of this.paredes) mundo.por(o);
    // o pneu sente os dois chãos na divisa, e só o da cidade longe dela
    const [cidade, daqui] = [mundo.chao, new ChaoDosPneus([malha])];
    mundo.chao = { contatos: (pneu, centro, eixo) => (this.dentro(centro[0], centro[2], 1) ? [...cidade.contatos(pneu, centro, eixo), ...daqui.contatos(pneu, centro, eixo)] : cidade.contatos(pneu, centro, eixo)) };
    this.estorvos = this.paredes.filter((o) => o.pos[1] - lugar.y < 2).map(vistoDeCima);

    this.portao = new Portao(planta.portao);
    this.folhaDoPortao = new FolhaDoPortao(planta, this.portao, lugar, quebra, unicos);
    const { de, ate } = planta.portao;
    const pontos: [number, number][] = [];
    for (let u = de - 0.1; u < ate + 0.1; u += 0.3) for (const v of [-0.3, -0.05, 0.2, 0.45, 0.7]) pontos.push([u, v]);
    this.noVao = pontos.map(([u, v]) => this.noMapa(u, v));
    this.portas = obra.folhas.map((f) => new Porta(f, obra.corpos));

    this.claridade = new Claridade(planta, unicos);
    this.deVidro = { ...unicos, longe: this.vidros.janela.material };
    this.atrasDoVidro = planta.andares.flatMap((a) => a.comodos.map((c) => !c.aberto || a.y > 1));
    const [fora, abrigo, foraVidro, longe] = [new Malha(), new Malha(), this.vidro(), new Malha()];
    this.desenho = new Desenho(planta, { fora, abrigo, foraVidro, longe });
    this.noLote([fora, abrigo, foraVidro, longe], () => this.desenho.casca());
    this.longe = this.montar(longe, unicos);
    this.raiz.add(this.montar(fora, unicos), this.montar(abrigo, this.claridade.materiais), this.montar(foraVidro, { ...unicos, longe: this.vidros.sacada.material }), this.longe, this.folhaDoPortao.grupo);
    this.folhas = this.portas.map((porta) => this.montarFolha(porta));
    this.luzes = this.montarLuzes();
    this.lanternas = this.montarLanternas();
    this.raiz.position.set(lugar.x, lugar.y, lugar.z);
    this.raiz.rotation.y = lugar.rumo;
    this.raiz.name = 'casa';
    // de longe os vãos das portas dão para o nada: elas nascem fechadas, e assim ficam até alguém chegar
    for (const p of this.portas) mundo.por(this.noMundo(p.corpo));
    this.raiz.updateMatrixWorld(true);
    this.claridade.paraLote.value.copy(this.raiz.matrixWorld).invert();
    cena.add(this.raiz);
  }

  // ---- onde as coisas estão

  /** Este ponto do mapa está no lote, ou a até `folga` metros dele? */
  dentro(x: number, z: number, folga = 0): boolean {
    const [u, v] = trazer(this.lugar, x, z);
    const { frente, fundo } = this.planta.lote;
    return Math.abs(u) <= frente / 2 + folga && v >= -folga && v <= fundo + folga;
  }

  /** O piso debaixo deste ponto do mapa, no andar de `y`; nulo fora do lote. */
  altura(x: number, z: number, y: number): number | null {
    return this.dentro(x, z) ? this.mundo.alturaAbaixo(x, y + 1, z, 12) : null;
  }

  /** O chão do térreo aqui dentro; nulo fora do lote. */
  terreo = (x: number, z: number): number | null => (this.dentro(x, z) ? this.lugar.y : null);

  /** O cômodo em que se está, ou nulo do lado de fora. */
  comodoEm([x, y, z]: V3): Comodo | null {
    const [u, v] = trazer(this.lugar, x, z);
    const d = y - this.lugar.y;
    for (const a of this.planta.andares) {
      if (d < a.y - 0.6 || d > a.y + a.pe - 0.6) continue;
      const c = a.comodos.find(({ area: [x0, z0, x1, z1] }) => u >= x0 - 0.12 && u <= x1 + 0.12 && v >= z0 - 0.12 && v <= z1 + 0.12);
      if (c) return c;
    }
    return null;
  }

  /** Debaixo de teto, entre paredes: a câmera de quem anda chega mais perto. */
  entreParedes(pe: V3): boolean {
    const c = this.comodoEm(pe);
    return !!c && !c.aberto;
  }

  /** Ao lado da cama dele, sem estar de costas para ela. A primeira da planta é a dele. */
  naCama([x, y, z]: V3, olha: number): boolean {
    const cama = this.obra.camas[0];
    if (!cama || Math.abs(y - this.lugar.y - cama.y) > 0.6) return false;
    const [u, v] = trazer(this.lugar, x, z);
    const [du, dv] = [cama.x - u, cama.z - v];
    const longe = Math.hypot(Math.max(0, Math.abs(du) - cama.hx), Math.max(0, Math.abs(dv) - cama.hz));
    const r = olha - this.lugar.rumo;
    return longe < NA_CAMA && Math.sin(r) * du + Math.cos(r) * dv > -0.35 * Math.hypot(du, dv);
  }

  /** De frente para o guarda-roupa do quarto dele, que é o mais perto da cama. */
  noArmario([x, y, z]: V3, olha: number): boolean {
    const { camas: [cama], roupeiros } = this.obra;
    if (!cama) return false;
    const ate = (r: { x: number; y: number; z: number }) => Math.hypot(r.x - cama.x, (r.y - cama.y) * 9, r.z - cama.z);
    const r = [...roupeiros].sort((a, b) => ate(a) - ate(b))[0];
    if (!r || Math.abs(y - this.lugar.y - r.y) > 0.6) return false;
    const [u, v] = trazer(this.lugar, x, z);
    const [du, dv] = [u - r.x, v - r.z];
    const [nx, nz] = r.olha;
    const [longe, lado] = [du * nx + dv * nz, Math.abs(du * nz - dv * nx)];
    const para = olha - this.lugar.rumo;
    return longe > 0 && longe < NO_ARMARIO && lado < r.meia + 0.1 && -(Math.sin(para) * nx + Math.cos(para) * nz) > 0.8;
  }

  /** De pé ao lado da cama. */
  get aoAcordar(): Pose | null {
    const cama = this.obra.camas[0];
    return cama ? this.pose(cama.pe.x, cama.pe.z, cama.pe.rumo, cama.y) : null;
  }

  /** O meio da garagem, com o carro de frente para a rua. */
  get vaga(): Pose {
    const [x0, z0, x1, z1] = this.planta.andares[0]!.comodos.find((c) => c.nome === 'garagem')!.area;
    return this.pose((x0 + x1) / 2, (z0 + z1) / 2 - 0.4, Math.PI, 0);
  }

  private pose(u: number, v: number, rumo: number, y: number): Pose {
    const [x, py, z] = levar(this.lugar, [u, y, v]);
    return { x, y: py, z, rumo: this.lugar.rumo + rumo };
  }

  private noMapa(u: number, v: number): [number, number] {
    const [x, , z] = levar(this.lugar, [u, 0, v]);
    return [x, z];
  }

  private readonly levados = new Map<Objeto, Objeto>();
  private noMundo(o: Objeto): Objeto {
    let l = this.levados.get(o);
    if (!l) this.levados.set(o, (l = levarObjeto(this.lugar, o)));
    return l;
  }

  // ---- o desenho

  private vidro(): Malha {
    const m = new Malha();
    m.classe = 'longe';
    return m;
  }

  private noLote(malhas: readonly Malha[], desenhar: () => void): void {
    malhas.reduceRight<() => void>((dentro, m) => () => m.em({ x: DX, z: DZ, dx: 1, dz: 0 }, dentro), desenhar)();
  }

  private montar(m: Malha, materiais: MateriaisMalha): Group {
    const g = m.montar(materiais);
    g.position.set(-DX, 0, -DZ);
    return g;
  }

  private montarFolha(porta: Porta): { porta: Porta; grupo: Object3D; deFora: boolean } {
    const { folha } = porta;
    const [m, v] = [new Malha(), this.vidro()];
    const { emX, meio, s0, s1, y } = folha;
    const s = (s0 + s1) / 2;
    // o z da folha fechada, no lote
    const { giro } = porta.pose;
    const lado = (d: number) => salaEm(this.planta, (emX ? s : meio) + Math.sin(giro) * d, y + 1, (emX ? meio : s) + Math.cos(giro) * d);
    desenharFolha(m, v, this.planta, folha, [lado(0.3), lado(-0.3)]);
    const grupo = new Group();
    grupo.add(m.montar(this.claridade.materiais), v.montar(this.deVidro));
    const deFora = [-0.3, 0.3].some((d) => {
      const c = this.comodoEm(levar(this.lugar, emX ? [s, y, meio + d] : [meio + d, y, s]));
      return !c || !!c.aberto;
    });
    const saida = { porta, grupo, deFora };
    this.pousar(saida);
    this.raiz.add(grupo);
    return saida;
  }

  private pousar({ porta, grupo }: { porta: Porta; grupo: Object3D }): void {
    const { x, y, z, giro } = porta.pose;
    grupo.position.set(x, y, z);
    grupo.rotation.y = giro;
    grupo.updateMatrixWorld(true);
  }

  /** As placas acesas do teto. Todas nascem com a casa, apagadas, para a placa de vídeo já conhecer o material delas. */
  private montarLuzes(): Casa['luzes'] {
    const [plano, acesa] = [new PlaneGeometry(0.26, 0.26).rotateX(Math.PI / 2), new MeshBasicMaterial({ color: '#fff3dc' })];
    const comodos = this.planta.andares.flatMap((a) => a.comodos);
    return this.obra.lampadas.map(({ p, sala }) => {
      const placa = new Mesh(plano, acesa);
      placa.position.set(p[0], p[1] + 0.146, p[2]);
      placa.visible = false;
      this.raiz.add(placa);
      this.claridade.lampadas.value[sala]!.set(...p, 0);
      return { comodo: comodos[sala]!, sala, p: levar(this.lugar, p), placa, ate: 0, brilho: 0 };
    });
  }

  private montarLanternas(): Casa['lanternas'] {
    const [vidro, acesa] = [new BoxGeometry(0.104, LANTERNA - 0.024, 0.104), new MeshBasicMaterial({ color: '#ffe6b8' })];
    return this.planta.lanternas.map(([x, y, z]) => {
      const m = new Mesh(vidro, acesa);
      m.position.set(x, y + 0.01 + LANTERNA / 2, z);
      m.visible = false;
      this.raiz.add(m);
      return { p: levar(this.lugar, [x, y + LANTERNA / 2, z]), vidro: m };
    });
  }

  /** Começa a montar o que há dentro. */
  private abrirPorDentro(): void {
    const [perto, dentro, dentroVidro] = [new Malha(), new Malha(), this.vidro()];
    const passos = this.desenho.passos({ perto, dentro, dentroVidro });
    this.interior = { passos, grupos: [], malhas: [{ m: perto, de: this.unicos }, { m: dentro, de: this.claridade.materiais }, { m: dentroVidro, de: this.deVidro }] };
  }

  /** Um pouco por quadro, até acabar. `limite` em milissegundos. */
  montarMais(limite = FATIA): void {
    const { interior } = this;
    if (!interior || this.montada) return;
    const ate = performance.now() + limite;
    const malhas = interior.malhas.map(({ m }) => m);
    let fim = false;
    while (!fim && performance.now() < ate) this.noLote(malhas, () => (fim = !!interior.passos.next().done));
    if (!fim) return;
    // uma malha por quadro: mandar os números para a placa também custa
    const proxima = interior.malhas[interior.grupos.length];
    if (proxima) {
      const g = this.montar(proxima.m, proxima.de);
      interior.grupos.push(g);
      this.raiz.add(g);
      g.updateMatrixWorld(true);
      return;
    }
    this.montada = true;
  }

  /** Com paredes no meio, o que há dentro não é desenhado; de longe, a janela tem um cômodo de mentira. */
  private mostrar(dentro: boolean): void {
    if (this.longe.visible === !dentro && this.folhas.every((f) => f.grupo.visible === (f.deFora || dentro))) return;
    this.longe.visible = !dentro;
    for (const g of this.interior?.grupos ?? []) g.visible = dentro;
    for (const f of this.folhas) f.grupo.visible = f.deFora || dentro;
  }

  private fecharPorDentro(): void {
    const { interior } = this;
    if (!interior) return;
    for (const g of interior.grupos) {
      this.raiz.remove(g);
      descartarGeometrias(g);
    }
    this.interior = null;
    this.montada = false;
    for (const f of this.folhas) {
      if (f.porta.a > 0) this.mundo.por(this.noMundo(f.porta.corpo));
      f.porta.fechar();
      this.pousar(f);
    }
  }

  // ---- a vida dela

  /** Um quadro com o jogo andando. `aqui`: é com esta casa, e não com a do lado, que a tecla mexe. */
  passo(dt: number, quem: Morador, aqui = true): void {
    this.relogio += dt;
    const { pe } = quem;
    const [x, z] = pe ? [pe[0], pe[2]] : [quem.carro.x, quem.carro.z];
    const longe = Math.hypot(x - this.lugar.x, z - this.lugar.z);
    this.agora = aqui && longe < this.alcance.desmonta ? this.procurar(quem) : null;
    this.abrirEFechar(dt, pe);
    if (this.folhaDoPortao.caida) this.pararPortao();
    else if (this.portao.x > 0 || this.portao.quer) this.correrPortao(dt, quem);
    this.iluminar(dt, pe);
    this.claridade.acostumar(!!pe && this.entreParedes(pe), dt);
    this.sombrear(quem.carro);
  }

  /** Um quadro na tela, com o jogo andando ou parado. `x` e `z` são de quem joga, `olho` é a câmera, e `aoLado` diz que ele está no lote do vizinho. */
  desenhar(x: number, z: number, olho: V3 = [x, this.lugar.y - 9, z], aoLado = false): void {
    const d = Math.hypot(x - this.lugar.x, z - this.lugar.z);
    this.raiz.visible = d < VER;
    if (d > this.alcance.desmonta) this.fecharPorDentro();
    else if (d < this.alcance.monta && !aoLado && !this.interior) this.abrirPorDentro();
    this.montarMais();
    this.mostrar(this.montada && !aoLado);
    const [u, v] = trazer(this.lugar, olho[0], olho[2]);
    const deDentro = this.atrasDoVidro[salaEm(this.planta, u, olho[1] - this.lugar.y, v)] ?? false;
    const escuro = this.cena.environmentIntensity < ESCURO;
    for (const vidro of Object.values(this.vidros)) vidro.olhar(deDentro || escuro);
  }

  private som(qual: SomDeCasa, onde: V3): void {
    this.sons?.tocar(qual, levar(this.lugar, onde));
  }

  private abrirEFechar(dt: number, pe: V3 | null): void {
    const aqui = pe && [...trazer(this.lugar, pe[0], pe[2]), pe[1] - this.lugar.y] as const;
    for (const f of this.folhas) {
      const { porta } = f;
      if (porta.a === porta.quer) continue;
      if (porta.a === 0) this.mundo.tirarObjeto(this.noMundo(porta.corpo));
      const bateu = porta.passo(dt, !!aqui && porta.noVao(...aqui));
      if (bateu) {
        this.mundo.por(this.noMundo(porta.corpo));
        if (porta.folha.tipo !== 'correr') this.som(porta.folha.tipo === 'porta' ? 'fechou' : 'portinha', porta.meio);
      }
      this.pousar(f);
    }
  }

  private correrPortao(dt: number, quem: Morador): void {
    const { portao: p, lugar } = this;
    const antes = p.x;
    p.ouvir = (s) => this.som(s === 'liga' ? 'rele' : 'batente', [p.ponta, 1, TRILHO]);
    p.passo(dt, { noVao: this.vaoTomado(quem), noTrilho: this.noTrilho(quem.pe), chegando: !quem.pe && this.vemDeCarro(quem) });
    if (p.x === antes) return void this.sons?.portao(0, [lugar.x, 0, lugar.z]);
    const m = motorDoPortao(p.planta);
    this.sons?.portao(Math.min(1, Math.abs(p.v) / 0.7), levar(lugar, [m.x0, 0, m.z0]));
    this.folhaDoPortao.seguir();
  }

  /** Fora do trilho, o motor desarma. */
  private pararPortao(): void {
    if (!this.portao.quer) return;
    this.portao.parar();
    this.sons?.portao(0, [this.lugar.x, 0, this.lugar.z]);
  }

  /** Um dia novo: quem tinha batido no portão o encontra consertado. `carros` são os que estão por perto. */
  amanhecer(carros: readonly Forma2[]): void {
    this.folhaDoPortao.consertar(this.carroNoVao(carros));
  }

  private vaoTomado({ pe, carros }: Morador): boolean {
    const { portao: { planta: { de, ate } }, lugar } = this;
    if (pe && Math.abs(pe[1] - lugar.y) < 1.5) {
      const [u, v] = trazer(lugar, pe[0], pe[2]);
      if (u > de - 0.3 && u < ate + 0.3 && v > -0.35 && v < 0.8) return true;
    }
    return this.carroNoVao(carros());
  }

  private carroNoVao(carros: readonly Forma2[]): boolean {
    return carros.some((c) => this.noVao.some(([x, z]) => distancia(c, x, z).d < 0.06));
  }

  private noTrilho(pe: V3 | null): boolean {
    if (!pe || Math.abs(pe[1] - this.lugar.y) > 1.5) return false;
    const { portao: p } = this;
    const [u, v] = trazer(this.lugar, pe[0], pe[2]);
    const cauda = p.ponta + p.sentido * (p.x + p.folha);
    const falta = (u - cauda) * p.sentido;
    return falta > -0.3 && falta < 0.45 && Math.abs(v - TRILHO) < 0.35;
  }

  /** O carro vai para o portão, devagar, chegando da rua ou saindo de dentro. */
  private vemDeCarro({ pe, carro: { x, z, rumo, velocidade, re } }: Morador): boolean {
    if (pe || Math.abs(velocidade) > CHEGANDO) return false;
    const { portao: { planta: { de, ate } }, lugar } = this;
    const [u, v] = trazer(lugar, x, z);
    const [du, dv] = [(de + ate) / 2 - u, TRILHO - v];
    const d = Math.hypot(du, dv);
    if (d > DO_CARRO) return false;
    const r = rumo - lugar.rumo;
    const [fu, fv] = [Math.sin(r), Math.cos(r)];
    const andando = Math.abs(velocidade) > 0.4;
    const sinal = andando ? Math.sign(velocidade) : re ? -1 : 1;
    // de dentro, ou saindo de frente ou com a ré engatada
    if (v > 0.8) return this.dentro(x, z) && Math.abs(fv) > 0.5 && fv * sinal < 0;
    // da rua: vindo para o portão, ou já virado para ele
    if (andando && ((fu * du + fv * dv) / (d || 1)) * sinal > 0.55) return true;
    return Math.abs(fv) > 0.6 && Math.abs(du) < 2.2;
  }

  private procurar(quem: Morador): Agora | null {
    const { portao, lugar } = this;
    const { pe } = quem;
    const doPortao = (): Agora => ({ dica: portao.abriria ? 'abrir o portão' : 'fechar o portão', fazer: () => this.apertar() });
    const { caida } = this.folhaDoPortao;
    if (!pe) return !caida && portao.abriria && this.vemDeCarro(quem) ? doPortao() : null;
    const [u, v] = trazer(lugar, pe[0], pe[2]);
    const y = pe[1] - lugar.y;
    if (!this.dentro(pe[0], pe[2], 4) || y > 8) return null;
    // de cara para o armário, a porta que há ao lado dele não toma a vez
    if (this.aoVestir && this.noArmario(pe, quem.olha)) return { dica: 'abrir o guarda-roupa', fazer: this.aoVestir };
    const olha = quem.olha - lugar.rumo;
    const perto = portaPerto(this.portas, u, y, v, olha);
    const { de, ate } = portao.planta;
    const [du, dv] = [Math.max(de - u, 0, u - ate), TRILHO - v];
    const noPortao = !caida && y < 1.5 && Math.hypot(du, dv) < A_PE;
    // olhando para ele, de um lado ou do outro do muro
    const paraEle = Math.cos(olha) * Math.sign(dv || 1);
    if (perto && !(noPortao && Math.abs(dv) < perto.longe && paraEle > 0.6) && !(quem.carroNaMao && perto.longe > 1.05)) {
      const { porta } = perto;
      const nome = porta.folha.tipo === 'portinha' ? 'o portãozinho' : 'a porta';
      return { dica: `${porta.aberta ? 'fechar' : 'abrir'} ${nome}`, fazer: () => this.mexer(porta, u, v) };
    }
    return noPortao && paraEle > (quem.carroNaMao ? 0.8 : 0) ? doPortao() : null;
  }

  private mexer(porta: Porta, u: number, v: number): void {
    porta.mexer(u, v);
    const { tipo } = porta.folha;
    if (tipo === 'correr') this.som('correu', porta.meio);
    else if (porta.aberta) this.som(tipo === 'porta' ? 'macaneta' : 'portinha', porta.meio);
  }

  /** O controle do portão. */
  apertar(): void {
    if (this.folhaDoPortao.caida) return;
    this.portao.ouvir = (s) => this.som(s === 'liga' ? 'rele' : 'batente', [this.portao.ponta, 1, TRILHO]);
    this.portao.apertar();
  }

  /** Do meio do portão até este ponto do mapa, em metros. */
  ateOPortao(x: number, z: number): number {
    const [u, v] = trazer(this.lugar, x, z);
    const { de, ate } = this.portao.planta;
    return Math.hypot(u - (de + ate) / 2, v - TRILHO);
  }

  /** O que a tecla F faz aqui, se faz alguma coisa. */
  get dica(): string | null {
    return this.agora?.dica ?? null;
  }

  /** Tecla F. Devolve se cuidou dela. */
  agir(quem: Morador): boolean {
    const a = this.procurar(quem);
    this.agora = null;
    a?.fazer();
    return a !== null;
  }

  /**
   * A luz do cômodo acende quando se entra e apaga um pouco depois que se sai; de dia, só onde não há janela. De noite, a
   * garagem, a sacada e a sala ficam acesas à espera de quem chega.
   */
  private iluminar(dt: number, pe: V3 | null): void {
    const aqui = pe && this.comodoEm(pe);
    const escuro = this.cena.environmentIntensity < ESCURO;
    const { claridade } = this;
    for (const l of this.luzes) {
      const antes = this.relogio < l.ate || l.brilho > 0;
      if (aqui?.nome === l.comodo.nome && (escuro || !claridade.temJanela(l.sala))) {
        l.ate = this.relogio + APAGA;
        if (!antes) this.sons?.tocar('luz', l.p);
      }
      const acesa = this.relogio < l.ate || (escuro && !!l.comodo.acesa);
      l.brilho = Math.min(1, Math.max(0, l.brilho + (acesa ? dt : -dt) / ACENDE));
      l.placa.visible = l.brilho > 0;
      claridade.lampadas.value[l.sala]!.w = l.brilho;
    }
    for (const l of this.lanternas) l.vidro.visible = escuro;
    this.lampadas?.acender(this, [...this.luzes.filter((l) => l.brilho > 0).map(({ p, brilho }) => ({ p, forca: LAMPADA.forca * brilho, alcance: LAMPADA.alcance })), ...(escuro ? this.lanternas.map(({ p }) => ({ p, ...DO_MURO })) : [])]);
  }

  /** O carro guardado escurece o chão debaixo dele. */
  private sombrear({ x, z, rumo }: Morador['carro']): void {
    const [u, v] = trazer(this.lugar, x, z);
    const r = rumo - this.lugar.rumo;
    const [s, c] = [Math.abs(Math.sin(r)), Math.abs(Math.cos(r))];
    if (this.dentro(x, z)) this.claridade.carro.value.set(u, v, 0.78 * c + 2 * s, 0.78 * s + 2 * c);
    else this.claridade.carro.value.set(0, -500, 0, 0);
  }
}
