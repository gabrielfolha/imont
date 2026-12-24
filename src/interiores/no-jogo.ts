import { BoxGeometry, Group, Mesh, type Object3D } from 'three';
import { SonsDaCasa } from '../casa/sons';
import { ALCANCE_DA_PORTA, portaPerto } from '../casa/portas';
import type { Acesa, Lampadas } from '../cenario/luzes';
import { acabamento } from '../cenario/camadas';
import { Malha } from '../cenario/malha';
import { levar, trazer } from '../mapa/pedaco';
import type { JogoReal } from '../real/jogo-real';
import { aquecer } from '../tela/aquecer';
import type { Falante } from '../tela/baloes';
import { respirar } from '../tela/carregando';
import { noComodo, saudacao, trancada } from './falas-de-dentro';
import { PortaDeAco } from './folhas';
import { Furos } from './furos';
import { GenteDeDentro } from './gente-de-dentro';
import { Interior, PLACA, type Palco } from './interior';
import { LuzDeDentro } from './luz';
import type { Montagem } from './montar';
import type { Entrada } from './portaria';
import { PortoesDaRua } from './portao-da-rua';

/** Até onde se pergunta que portas há, e depois de quantos metros andados se pergunta de novo. */
const [ALCANCE, ANDOU] = [36, 9];
/** A porta mais perto a menos disto é montada; desmonta quando se está a mais disto do prédio. Correndo, só a que está na mão. */
const [MONTA, CORRENDO, DESMONTA] = [8, 3.5, 17];
/** Outra porta só toma o lugar da que está montada se estiver mais perto por esta folga, em metros. */
const FOLGA = 1.6;
/** Quanto do quadro se gasta montando, em milissegundos. */
const FATIA = 2.5;
/** Com a luz do céu mais fraca que isto, já se acende a de dentro. */
const ESCURO = 0.52;
/** De quão perto se chama o elevador, em metros. */
const NO_ELEVADOR = 1.05;
/** Muro que se pula: até esta altura (m), com chão livre a esta distância para lá dele. */
const [PULA, PARA_LA] = [2.35, 1.25];
/** Depois de mexer numa porta, a tecla F ainda é dela por este tempo: dois toques seguidos não viram outra coisa. */
const DELA = 0.9;

interface Agora {
  dica: string;
  fazer(): void;
}

/** Os interiores da cidade ligados ao jogo: monta o que está perto de quem anda a pé, e responde à tecla F. */
export class InterioresNoJogo {
  atual: Interior | null = null;
  /** As portas que se mostraram trancadas, pelo nome: não abrem por dentro da conta. */
  readonly trancadas = new Set<string>();
  /** Medidas para o relatório de desempenho, em milissegundos. */
  readonly medidas = { montados: 0, msMontar: 0, msPasso: 0, msObreiro: 0 };
  private palco: Palco | null = null;
  private readonly sons: SonsDaCasa;
  private readonly portoes: PortoesDaRua;
  private entradas: Entrada[] = [];
  private perguntou: { x: number; z: number } | null = null;
  private pedindo: string | null = null;
  private erguendo: Generator<void> | null = null;
  /** Bateu na porta antes de o interior estar pronto: ela abre assim que ele estiver. */
  private abrir: string | null = null;
  private gente: GenteDeDentro | null = null;
  private saudou = false;
  private sala = -1;
  private agora: Agora | null = null;
  private postas: readonly Acesa[] = [];
  private relogio = 0;
  private mexeu = -9;
  private olhou = 0;

  constructor(private readonly jogo: JogoReal, private readonly lampadas: Lampadas | null) {
    this.sons = new SonsDaCasa(jogo.som);
    this.portoes = new PortoesDaRua(jogo.cena, jogo.passeio.mundo, jogo.soltas, jogo.cidade.unicos);
  }

  /** Os materiais de dentro, na placa de vídeo antes da hora e aos pedaços, com o jogo já na tela. */
  async preparar(): Promise<void> {
    const { cena, cidade, passeio, video: { r }, cameras } = this.jogo;
    const luz = new LuzDeDentro(cidade.unicos);
    const furos = new Furos([...Object.values(cidade.unicos), ...Object.values(cidade.colados), ...Object.values(cidade.materiais)]);
    const amostra = new Malha();
    amostra.caixa(0, 1, 0, 1, 0, 1, acabamento('concreto'));
    const [{ geometry }] = [amostra.montar(cidade.unicos).children[0] as Mesh];
    const [so, liso] = [new Group(), new BoxGeometry()];
    for (const m of [luz.paredes, luz.tinta]) so.add(new Mesh(geometry, m));
    for (const m of [luz.vidro.material, PLACA.acesa]) so.add(new Mesh(liso, m));
    // cada material com uma malha de verdade: o programa também depende do que ela traz
    const inteiros = new Map<unknown, Mesh>();
    cidade.grupo.traverse((o: Object3D) => {
      const m = o as Mesh;
      if (m.isMesh && !inteiros.has(m.material)) inteiros.set(m.material, m);
    });
    for (const [de, furado] of furos.pares) {
      const m = new Mesh(inteiros.get(de)?.geometry ?? geometry, furado);
      m.castShadow = inteiros.get(de)?.castShadow ?? false;
      so.add(m);
    }
    await aquecer({ r, passadas: [{ cena, camera: cameras.camera, alvo: null }], so, quadros: [] }, respirar);
    this.palco = { cena, mundo: passeio.mundo, cidade, luz, furos };
  }

  /** Os materiais já estão na placa: daqui em diante as portas abrem. */
  get pronto(): boolean {
    return this.palco !== null;
  }

  get dentro(): boolean {
    return this.atual?.ocupado ?? false;
  }

  /** Quem para de jogar lá dentro volta na calçada, em frente à porta. */
  get naRua(): Interior['emFrente'] | null {
    return this.dentro ? this.atual!.emFrente : null;
  }

  private get escuro(): boolean {
    return this.jogo.cena.environmentIntensity < ESCURO;
  }

  // ---- a cada quadro

  /** Com o jogo andando, depois da casa do personagem. */
  passo(dt: number): void {
    const inicio = performance.now();
    this.relogio += dt;
    const { aPe, passeio: { mundo } } = this.jogo;
    const { quem, camera } = aPe;
    const [x, z] = quem.fora ? [quem.x, quem.z] : [this.jogo.passeio.foto().pos[0], this.jogo.passeio.foto().pos[2]];
    this.portoes.passo(dt, x, z);
    if (quem.modo !== 'aPe' || !this.palco) {
      this.agora = null;
      if (mundo.vazados.size) mundo.vazados = quem.andante.caminhante.atravessar([]);
      if (this.atual && quem.modo === 'dentro') this.fechar();
      return;
    }
    const pe = quem.pe;
    this.procurarPortas(x, z);
    this.escolher(x, z, quem.andante.rapidez);
    this.montarMais();
    const { atual } = this;
    mundo.vazados = quem.andante.caminhante.atravessar(atual?.passa(pe) ?? []);
    if (atual) {
      const bateu = atual.passo(dt, pe, this.escuro, this.jogo.dia?.minutos ?? 720);
      if (bateu) this.sons.tocar(bateu.folha.tipo === 'correr' ? 'correu' : 'fechou', levar(atual.m.lugar, bateu.meio));
      if (atual.ocupado && pe[1] < atual.m.lugar.y - 2.2) this.sair(atual);
      this.receber(dt, atual);
    }
    camera.entreParedes = (this.jogo.casa ? camera.entreParedes : false) || this.dentro;
    if (this.lampadas) {
      const minhas = atual?.acesas ?? [];
      const { postas } = this;
      if (minhas.length || postas.length) this.lampadas.acesas = [...this.lampadas.acesas.filter((l) => !postas.includes(l)), ...minhas];
      this.postas = minhas;
    }
    this.olhou -= dt;
    if (this.olhou < 0) {
      this.olhou = 0.12;
      this.agora = this.procurar();
    }
    this.medidas.msPasso = Math.max(this.medidas.msPasso, performance.now() - inicio);
  }

  /** Antes de a tela ser pintada, com o jogo andando ou parado. */
  desenhar(dt: number): void {
    const { atual } = this;
    if (!atual) return;
    const { position: p, matrixWorld: { elements: e } } = this.jogo.cameras.camera;
    this.sons.ouvir(p.x, p.z, Math.atan2(-e[8]!, -e[10]!));
    atual.olhar(this.escuro);
    this.gente?.posar(dt);
  }

  falantes(): Falante[] {
    const f = this.gente?.falante;
    return f ? [f] : [];
  }

  // ---- montar e desmontar

  private procurarPortas(x: number, z: number): void {
    if (this.perguntou && Math.hypot(x - this.perguntou.x, z - this.perguntou.z) < ANDOU) return;
    this.perguntou = { x, z };
    void this.jogo.cidade.gerador.entradas(x, z, ALCANCE).then((l) => (this.entradas = l));
  }

  /** Metros até a porta; e até o prédio, para quem já está nele. */
  private ate(e: Entrada, x: number, z: number): number {
    return Math.hypot(e.lugar.x - x, e.lugar.z - z);
  }

  private longeDoPredio(i: Interior, x: number, z: number): number {
    const [u, v] = trazer(i.m.lugar, x, z);
    const c = i.m.comodos;
    const [x0, z0, x1] = [Math.min(...c.map((k) => k.area[0])), Math.min(...c.map((k) => k.area[1])), Math.max(...c.map((k) => k.area[2]))];
    return Math.hypot(Math.max(x0 - u, 0, u - x1), Math.max(z0 - v, 0, v));
  }

  private escolher(x: number, z: number, v: number): void {
    const { atual, palco } = this;
    if (atual && !atual.ocupado && this.longeDoPredio(atual, x, z) > DESMONTA) this.fechar();
    if (this.pedindo || this.erguendo || !palco || this.atual?.ocupado) return;
    let melhor: { e: Entrada; d: number } | null = null;
    for (const e of this.entradas) {
      const d = this.ate(e, x, z);
      if (!e.tranca && !this.trancadas.has(e.id) && d < (melhor?.d ?? (v > 2.6 && this.abrir !== e.id ? CORRENDO : MONTA))) melhor = { e, d };
    }
    if (!melhor || melhor.e.id === this.atual?.m.id) return;
    const { e, d } = melhor;
    if (this.atual && this.abrir !== e.id) {
      const { lugar } = this.atual.m;
      if (Math.hypot(lugar.x - x, lugar.z - z) < d + FOLGA) return;
    }
    if (!palco.cidade.detalhadoEm(e.lugar.x, e.lugar.z)) return;
    void this.pedir(e.id, 0).then((m) => m && this.comecar(m));
  }

  private async pedir(id: string, nivel: number): Promise<Montagem | null> {
    this.pedindo = id;
    const { montagem, ms } = await this.jogo.cidade.gerador.entrar(id, nivel);
    this.pedindo = null;
    this.medidas.msObreiro = Math.max(this.medidas.msObreiro, ms);
    if (!montagem && !nivel) {
      this.trancadas.add(id);
      if (this.abrir === id) this.negar();
    }
    return montagem;
  }

  private comecar(m: Montagem): void {
    // no meio-tempo ele pode ter entrado no carro ou na casa ao lado
    if (!this.palco || this.dentro || this.jogo.aPe.quem.modo !== 'aPe') return;
    this.fechar();
    this.atual = new Interior(m, this.palco);
    this.erguendo = this.atual.erguer();
    this.medidas.montados++;
  }

  private montarMais(tudo = false): void {
    const { erguendo, atual } = this;
    if (!erguendo || !atual) return;
    const inicio = performance.now();
    let fim = false;
    do fim = !!erguendo.next().done;
    while (!fim && (tudo || performance.now() - inicio < FATIA / 2));
    this.medidas.msMontar = Math.max(this.medidas.msMontar, performance.now() - inicio);
    if (!fim) return;
    this.erguendo = null;
    this.sala = -1;
    if (this.abrir !== atual.m.id) return;
    this.abrir = null;
    const daRua = atual.folhas.find((f) => f.entrada);
    if (daRua && !daRua.porta.aberta) this.mexer(daRua.porta);
  }

  private fechar(): void {
    this.gente?.destruir();
    this.gente = null;
    this.saudou = false;
    this.erguendo = null;
    this.atual?.derrubar();
    this.atual = null;
  }

  /** Alguém lá dentro vê quem entrou e diz uma coisa; outra, se ele for bisbilhotar. */
  private receber(dt: number, i: Interior): void {
    const { m } = i;
    if (!i.pronto || !m.gente) return;
    if (!this.gente) {
      // só quando se vai ver quem é: pela porta aberta ou pela vitrine
      if (!i.ocupado && !i.folhas.some((f) => f.entrada && f.porta.a > 0) && m.feitio !== 'loja') return;
      this.gente = new GenteDeDentro(this.jogo.cena, this.jogo.bordo, m, m.lugar, i.casca());
      return;
    }
    const { pe } = this.jogo.aPe.quem;
    this.gente.viver(dt, i.ocupado ? pe : null, i.casca());
    if (!i.ocupado) return;
    const sala = i.sala(i.aqui(pe));
    if (!this.saudou) {
      this.saudou = true;
      this.sala = sala;
      const n = m.semente + (this.jogo.dia?.numero ?? 0);
      return this.gente.dizer(saudacao(m.feitio, m.ramo, this.escuro, n));
    }
    if (sala < 0 || sala === this.sala) return;
    this.sala = sala;
    const frase = this.gente.falante ? null : noComodo(m.comodos[sala]!.nome, m.semente + sala);
    if (frase && (m.semente + sala) % 2) this.gente.dizer(frase);
  }

  /** Caiu onde não havia chão: volta para a calçada. */
  private sair(i: Interior): void {
    const { x, y, z, rumo } = i.emFrente;
    this.jogo.aPe.comecar({ x, z, rumo }, y);
  }

  // ---- a tecla F

  get dica(): string | null {
    return this.agora?.dica ?? (this.recente ? '' : null) ?? null;
  }

  /** Acabou de mexer numa porta. */
  private get recente(): boolean {
    return this.relogio - this.mexeu < DELA;
  }

  /** Devolve se cuidou da tecla. */
  agir(): boolean {
    const a = this.procurar();
    this.agora = null;
    this.olhou = 0;
    a?.fazer();
    return !!a || this.recente;
  }

  private negar(): void {
    this.abrir = null;
    this.jogo.hud.avisar(trancada(Math.floor(this.relogio * 7)), '', 3);
  }

  private mexer(porta: Interior['folhas'][number]['porta']): void {
    const { atual, jogo: { aPe: { quem } } } = this;
    if (!atual) return;
    const [u, , v] = atual.aqui(quem.pe);
    const abriu = atual.mexer(porta, u, v);
    this.mexeu = this.relogio;
    const { tipo } = porta.folha;
    if (tipo === 'correr' || porta instanceof PortaDeAco) this.sons.tocar('correu', levar(atual.m.lugar, porta.meio));
    else if (abriu) this.sons.tocar('macaneta', levar(atual.m.lugar, porta.meio));
  }

  private procurar(): Agora | null {
    const { palco, atual, jogo: { aPe } } = this;
    const { quem, camera: { rumo }, podeEntrar } = aPe;
    if (!palco || quem.modo !== 'aPe' || quem.ocupado) return null;
    const { pe } = quem;
    if (atual?.pronto) {
      const [u, y, v] = atual.aqui(pe);
      const olha = rumo - atual.m.lugar.rumo;
      const noElevador = this.doElevador(atual, u, y, v, olha);
      if (noElevador) return noElevador;
      const perto = portaPerto(atual.folhas.map((f) => f.porta) as never, u, y, v, olha);
      if (perto && !(podeEntrar && !atual.ocupado && perto.longe > 1.05)) return { dica: `${perto.porta.aberta ? 'fechar' : 'abrir'} a porta`, fazer: () => this.mexer(perto.porta) };
      if (atual.ocupado) return null;
    }
    if (podeEntrar) return null;
    return this.daRua(pe, rumo) ?? this.doPortao(pe, rumo) ?? this.doMuro(pe, rumo);
  }

  /** Uma porta da rua que ainda não está montada, ou que não abre. */
  private daRua(pe: readonly [number, number, number], rumo: number): Agora | null {
    for (const e of this.entradas) {
      const [dx, dz] = [e.lugar.x - pe[0], e.lugar.z - pe[2]];
      const d = Math.hypot(dx, dz);
      if (e.id === this.atual?.m.id || d > ALCANCE_DA_PORTA || Math.abs(pe[1] - e.lugar.y) > 1.2 || (d > 0.3 && dx * Math.sin(rumo) + dz * Math.cos(rumo) < 0.25 * d)) continue;
      const fechada = e.tranca || this.trancadas.has(e.id);
      return {
        dica: fechada ? 'bater na porta' : 'abrir a porta',
        fazer: () => {
          this.mexeu = this.relogio;
          if (!fechada) return void (this.abrir = e.id);
          this.trancadas.add(e.id);
          this.negar();
        },
      };
    }
    return null;
  }

  private doPortao([x, y, z]: readonly [number, number, number], rumo: number): Agora | null {
    const perto = this.portoes.perto(x, z, rumo);
    if (!perto) return null;
    return {
      dica: `${perto.aberto ? 'fechar' : 'abrir'} o portão`,
      fazer: () => {
        this.mexeu = this.relogio;
        this.sons.tocar('portinha', [x, 0, z]);
        this.portoes.mexer(perto.portao, y);
      },
    };
  }

  /** Muro sem portão no caminho de uma porta: dá para pular, na ida e na volta. */
  private doMuro([x, y, z]: readonly [number, number, number], rumo: number): Agora | null {
    const { mundo } = this.jogo.passeio;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const frente = mundo.livre([x, y + 0.9, z], [s, 0, c], 0.75);
    if (frente > 0.74 || !this.entradas.some((e) => this.ate(e, x, z) < 14)) return null;
    if (mundo.livre([x, y + PULA, z], [s, 0, c], frente + PARA_LA + 0.3) < frente + PARA_LA + 0.25) return null;
    const [lx, lz] = [x + s * (frente + PARA_LA), z + c * (frente + PARA_LA)];
    const chao = mundo.alturaAbaixo(lx, y + PULA, lz, PULA + 2);
    if (chao === null || Math.abs(chao - y) > 1.6) return null;
    // de pé do lado de lá, sem nada em volta dele
    const cabe = PULA - 0.1 <= mundo.livre([lx, y + PULA, lz], [0, -1, 0], y + PULA - chao) + 0.35 && [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([a, b]) => mundo.livre([lx, chao + 0.9, lz], [a!, 0, b!], 0.4) > 0.32);
    if (!cabe) return null;
    return { dica: 'pular o muro', fazer: () => this.jogo.noEscuro('', () => this.jogo.aPe.comecar({ x: lx, z: lz, rumo }, chao)) };
  }

  private doElevador(i: Interior, u: number, y: number, v: number, olha: number): Agora | null {
    const { elevador: e, nivel, feitio } = i.m;
    if (!e || Math.abs(y - e.y) > 1 || Math.hypot(u - e.x, v - e.z) > NO_ELEVADOR || Math.cos(olha) > -0.35) return null;
    const ultimo = nivel >= e.andares - 1;
    // no corredor, o lado direito da porta chama para cima, e o esquerdo, para baixo
    const desce = feitio === 'apartamento' && (ultimo || u < e.x);
    if (!desce && ultimo) return null;
    const para = desce ? 0 : nivel + 1;
    return { dica: para ? `subir ao ${para}º andar` : 'descer para o térreo', fazer: () => void this.viajar(i, para) };
  }

  private viajando = false;
  private async viajar(i: Interior, nivel: number): Promise<void> {
    if (this.viajando) return;
    this.viajando = true;
    this.mexeu = this.relogio;
    const m = await this.pedir(i.m.id, nivel);
    this.viajando = false;
    if (this.atual !== i) return;
    if (!m) return this.jogo.hud.avisar('Esse andar está em reforma, e o elevador nem para nele', '', 3);
    this.jogo.noEscuro(nivel ? `${nivel}º andar` : 'Térreo', () => {
      const { aPe, passeio: { mundo } } = this.jogo;
      this.fechar();
      const novo = (this.atual = new Interior(m, this.palco!));
      this.erguendo = novo.erguer();
      this.montarMais(true);
      const { x, y, z, rumo } = m.elevador!;
      const pe = levar(m.lugar, [x, y, z]);
      aPe.comecar({ x: pe[0], z: pe[2], rumo: m.lugar.rumo + rumo }, pe[1]);
      mundo.vazados = aPe.quem.andante.caminhante.atravessar(novo.casca());
    });
  }
}
