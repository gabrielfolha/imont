import { Frustum, Matrix4, PerspectiveCamera, Sphere, Vector3 } from 'three';
import { Bordo } from './bordo';
import type { FichaCarro, ModeloCarro } from './carros';
import { criarCenario, type Cenario } from './cenario';
import { adiantarMolde, adiantaveis } from './cenario/carros';
import { Pisca } from './cenario/pisca';
import { Cuidado, type Rua } from './cuidado';
import { type Casa, Expediente, type Tecla } from './expediente';
import type { FotoCarro } from './fisica/carro';
import type { CarroDaRua } from './fisica/frota';
import { baixado, carregarCarro, carroDe, catalogo } from './garagem/catalogo';
import { montarCarro } from './garagem/modelos';
import { lerVisuais } from './garagem/visual';
import type { Jolt } from './fisica/jolt';
import { type V3, rumoDe } from './fisica/matematica';
import type { Encaixe } from './jogo/avaliacao';
import { gravar, ler, lerAjustes, lerOpcoes, salvarOpcoes } from './jogo/ajustes';
import { type Acao, Entrada } from './jogo/entrada';
import { FASES } from './jogo/fases';
import { type Palco, escola } from './jogo/palco';
import { PASSO, type Partida } from './jogo/partida';
import { Progresso } from './jogo/progresso';
import type { TurnoEscalado } from './jogo/turno/escala';
import type { Sitio } from './jogo/turno/sitio';
import type { Fechamento } from './jogo/turno/turno';
import { meioDaVaga } from './jogo/via';
import type { Vaga } from './mapa/missoes';
import { mapaDe } from './lugares/mapas';
import { moradores } from './mapa/moradores';
import type { Mapa } from './mapa/mapa';
import { alturaChao, olharAndar, usarMapa } from './mapa/terreno';
import { foiAbaixo } from './quebra/quebra';
import { COMO_SE_CHAMA } from './quebra/reacoes';
import { TOQUE, buzina } from './som/rua';
import { Som } from './som/som';
import { alarme, moedas } from './som/turno';
import { APe } from './pessoas/a-pe';
import { Barulho } from './pessoas/barulho';
import { Elenco, type Ponto, Vizinhos } from './pessoas/elenco';
import { baralho } from './pessoas/falas';
import { Gente } from './pessoas/gente3d';
import { formaDoCarro } from './pessoas/mente/plano';
import { ruaDasQueixas } from './pessoas/queixas';
import { estorvosDe, povoarMapa } from './pessoas/rua';
import { aquecer } from './tela/aquecer';
import { CameraRe, queremCameraRe } from './tela/camera-re';
import { Cameras, type Manobrando, type NomeCamera } from './tela/cameras';
import { type Avisar, respirar } from './tela/carregando';
import { fixarCeu } from './tela/ceu';
import { acenderLuzes, moverPainel, posicionar } from './tela/carro';
import { cartaoTurno } from './tela/cartao-turno';
import { Cortina } from './tela/cortina';
import { el } from './tela/dom';
import { espelhosNaTela, trocarEspelhos } from './tela/espelhos-na-tela';
import { EstaloDoEspelho } from './tela/estalo-do-espelho';
import { Garagem } from './tela/garagem';
import { Hud } from './tela/hud';
import { LicaoRe } from './tela/licao';
import { CLIQUE_PARA_OLHAR, LicaoOlhar } from './tela/licao-olhar';
import { Medidor } from './tela/medidor';
import { LARGURA_AJUSTES, Menu, cartaoResultado, painelAjustes } from './tela/menus';
import { Fundo } from './tela/fundo';
import { recadoDe } from './tela/recado';
import type { Retrovisores } from './tela/retrovisores';
import { Rodizio } from './tela/rodizio';
import { TelaTeclas } from './tela/teclado';
import { Video } from './tela/video';

/** Carro da rua mais rápido que isto (m/s) é visto andando pelos pedestres. */
const ANDANDO = 0.3;
/** De quanto em quanto tempo (s) os pedestres reparam que um carro parado mudou de lugar. */
const REPARAR = 0.5;

/** Metros do meio até a ponta de um carro grande. */
const RAIO_DE_CARRO = 2.8;

/** Em 'chaves' o carro espera com o quadro de chaves ou um painel do posto aberto; em 'trocando' a tela está coberta. */
type Tela = 'menu' | 'garagem' | 'apresentando' | 'jogando' | 'pausado' | 'resultado' | 'chaves' | 'trocando';

/** Espera entre montar o modelo inteiro de um carro da rua e o do seguinte, em ms. */
const FOLGA = 300;

/** Junta física, tela, som e comandos, e roda o laço de quadros. */
export class Jogo {
  readonly ajustes = lerAjustes();
  readonly opcoes = lerOpcoes();
  /** Cor, acabamento e rodas escolhidos, por carro. */
  readonly visuais = lerVisuais();
  /** O carro da vez e o que é feito na medida dele. */
  bordo: Bordo;
  readonly cameras = new Cameras();
  readonly entrada: Entrada;
  readonly medidor: Medidor;
  readonly cameraRe = new CameraRe();
  readonly rodizio = new Rodizio();
  readonly som = new Som();
  readonly hud = new Hud();
  /** Tanque, pneus e bolso. */
  private readonly cuidado: Cuidado;
  private readonly estalo = new EstaloDoEspelho(this.som, (t) => this.hud.avisar(t, '', 2.4));
  private readonly licaoRe = new LicaoRe((t, s) => this.hud.avisar(t, '', s));
  private readonly licaoOlhar = new LicaoOlhar((t, s) => this.hud.avisar(t, '', s));
  readonly menu: Menu;
  private readonly teclas = new TelaTeclas(() => this.verTeclas(false));
  /** A tela de teclas parou o jogo: fechar volta a jogar. */
  private teclasPausaram = false;
  private garagem: Garagem | null = null;
  /** Quem anda pela calçada. */
  gente!: Gente;
  /** Quem tem papel na história: clientes, vizinhos. */
  elenco!: Elenco;
  /** O personagem do jogador, dentro ou fora do carro. */
  readonly aPe: APe;
  tela: Tela = 'menu';
  /** Linha do menu que está em jogo. */
  fase = 0;
  readonly progresso = new Progresso();
  /** O turno do manobrista em curso; nulo na autoescola. */
  expediente: Expediente | null = null;
  private readonly cortina = new Cortina();
  /** O chão de cada mapa visto de cima, desenhado na primeira visita. */
  private readonly fundos = new Map<Mapa, Fundo>();
  private povoado: Mapa | null = null;
  private barulho!: Barulho;
  private readonly pisca = new Pisca();
  private readonly alvo = new Vector3();
  private readonly quemAnda = new Vector3();
  /** O que a câmera enxerga. */
  private readonly campo = new Frustum();
  private readonly lente = new Matrix4();
  private readonly bola = new Sphere();
  private relogio = 0;
  /** Tempo de jogo desde o último quadro desenhado: os corpos animam por ele, para o pé não ficar para trás. */
  private semDesenhar = 0;
  /** A parada obrigatória já foi cumprida no quadro anterior. */
  private podeSair = false;
  private vista = { versao: 0, ha: 0 };
  private readonly painel: HTMLElement;
  private cartao: HTMLElement | null = null;
  private ultimo = 0;
  private pausouEm = 0;
  private antesDaGaragem: Tela = 'menu';

  /** O que não precisa da física nem da placa: o carro dele e os da rua, um de cada vez. Os que não vêm com o jogo só entram se já baixaram e se `sobra` tempo. */
  static async adiantar(sobra: () => boolean): Promise<void> {
    const carro = carregarCarro(lerOpcoes().carro);
    const outros = moradores(() => 0, (id) => catalogo.find((c) => c.id === id)?.ficha).flatMap((o) => (o.forma.tipo === 'carro' ? [o.forma.ficha.id] : []));
    const vindo = [...new Set(outros)].filter((id) => !adiantaveis.includes(id));
    for (const id of vindo) carregarCarro(id).catch(() => null);
    for (const id of adiantaveis) {
      await respirar();
      adiantarMolde(id);
    }
    await respirar();
    montarCarro(await carro);
    for (const id of vindo) {
      await respirar();
      if (!sobra()) return;
      adiantarMolde(id);
    }
  }

  /** Monta tudo por partes, avisando o andamento, e só devolve com os shaders prontos. */
  static async abrir(J: Jolt, app: HTMLElement, avisar: Avisar): Promise<Jogo> {
    const trecho = (de: number, ate: number): Avisar => (p, texto) => avisar(de + (ate - de) * p, texto);
    const video = new Video(app);
    const cenario = await criarCenario(video.r, trecho(0.1, 0.35), mapaDe('jabuticabas'), ({ cena }) => {
      fixarCeu(video.r, cena);
      // a placa compila em paralelo: o que já está na cena vai ficando pronto enquanto o resto é montado
      const daqui = new PerspectiveCamera();
      cena.add(montarCarro(carroDe(lerOpcoes().carro)).modelo.grupo);
      video.r.compile(cena, daqui);
    });
    await avisar(0.38, 'Montando o carro');
    const jogo = new Jogo(J, app, video, cenario);
    // os outros carros entram na cena antes: o que faltar na hora de compilar trava o primeiro quadro
    jogo.bordo.mover();
    await jogo.aquecer(trecho(0.45, 0.72));
    // com o menu já na tela: a abertura não espera os carros dos outros
    void jogo.bordo.preparar(() => jogo.folga()).then(() => Promise.allSettled(catalogo.map((c) => carregarCarro(c.id))));
    return jogo;
  }

  private constructor(private readonly J: Jolt, private readonly app: HTMLElement, readonly video: Video, readonly cenario: Cenario) {
    this.entrada = new Entrada(this.video.r.domElement, this.ajustes, this.opcoes);
    cenario.cena.add(this.pisca.grupo);
    this.bordo = this.embarcar(this.opcoes.carro);
    baralho.lembrar({ ler: () => ler('imont.falas'), gravar: (d) => gravar('imont.falas', d) });
    this.aPe = new APe(cenario.cena, this.gente.multidao, (t, tipo) => this.hud.avisar(t, tipo ?? '', 2.4));
    this.aPe.assumir(this.bordo);
    this.aPe.aoTrocar = (fora) => this.trocarDeLugar(fora);
    this.aPe.aoEscolher = (c) => {
      this.partida.escolher(c);
      this.hud.avisar(`${c.carro.ficha.nome}, placa ${c.identidade.placa}`, '', 2.4);
    };
    this.entrada.aoAgir = (a) => this.agir(a);
    this.entrada.aoArrastar = (dx, dy) => this.olhos.arrastar(dx, dy);
    // o clique que pula a apresentação não prende nada
    this.entrada.podePrender = () => this.tela === 'jogando';
    this.video.r.domElement.addEventListener('wheel', (e) => this.tela === 'garagem' && this.garagem!.estudio.aproximar(e.deltaY), { passive: true });
    this.medidor = new Medidor(this.video.r.getContext() as WebGL2RenderingContext);
    this.menu = new Menu(FASES, this.progresso, this.opcoes, {
      jogar: (i) => this.jogar(i),
      continuar: () => this.continuar(),
      garagem: () => this.abrirGaragem(),
      teclas: () => this.verTeclas(true),
      opcoesMudaram: () => this.partida.trocarCambio(this.opcoes.caixa),
    });
    this.mostrarCarro();
    this.hud.raiz.append(this.cameraRe.raiz);
    this.painel = painelAjustes(this.ajustes, this.opcoes, () => {
      this.usarAjuda();
      this.partida.trocarCambio(this.opcoes.caixa);
    });
    this.cuidado = new Cuidado(this.lugar);
    this.cuidado.receber();
    this.app.append(this.hud.raiz, ...this.cuidado.telas, this.menu.raiz, this.painel, this.teclas.raiz, this.cortina.raiz);
    this.som.ligado = this.opcoes.som;
    for (const tipo of ['keydown', 'pointerdown']) addEventListener(tipo, () => this.tela === 'apresentando' && this.comecar());
    addEventListener('beforeunload', (e) => {
      // Ctrl desce marcha: sem isto, Ctrl+W fecharia a aba no meio da manobra
      if (this.tela === 'jogando' && this.partida.tempo > 0 && !this.entrada.imposto) e.preventDefault();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.tela === 'jogando' && !this.entrada.imposto) this.pausar();
    });
  }

  get partida(): Partida {
    return this.bordo.partida;
  }

  get modelo(): ModeloCarro {
    return this.bordo.modelo;
  }

  get espelhos(): Retrovisores {
    return this.bordo.espelhos;
  }

  /** Põe na rua o carro com esse id e liga nele tudo que não depende da medida do carro. */
  private embarcar(id: string, palco: Palco = escola(carroDe(id).ficha)): Bordo {
    const b = new Bordo(this.J, this.cenario, this.irPara(palco.mapa), id, palco, this.ajustes, this.opcoes.caixa, this.visuais);
    this.povoar(b.partida);
    const { quebra } = b.partida;
    b.partida.aoBater = (e) => {
      if (e.objeto.forma.tipo === 'carro') this.som.batida(e.velocidade);
      this.hud.avisar(`${foiAbaixo(quebra.mexidos.get(e.objeto)) ? 'Derrubou' : 'Encostou'}: ${COMO_SE_CHAMA[e.nome] ?? e.nome}`, 'ruim');
    };
    quebra.ouvir((i) => this.som.impacto(i, this.cameras.camera.position.distanceTo(this.alvo.fromArray(i.onde))));
    this.cenario.quebrados.ligar(quebra);
    b.partida.aoRecusar = (l) => this.hud.avisar(l.onde === 'longe' ? 'O lugar combinado é mais perto da marca no mapa' : 'Aqui o carro atrapalha a passagem', 'ruim', 2.4);
    b.partida.aoFreioDeMao = (puxou) => this.som.freioDeMao(puxou);
    b.partida.setas.aoBater = (acendeu) => this.som.rele(acendeu, this.cameras.nome === 'motorista');
    b.partida.aoTrocar = (c) => {
      b.passarPara(c);
      this.ligar(b);
      this.repararNosCarros();
      this.aPe.quem.largar();
      this.aPe.assumir(b);
    };
    b.partida.aoAssumir = (_, comandos) => this.entrada.receber(comandos);
    b.partida.aoImpacto = (i) => {
      // a do carro que se dirige já tem o seu som, e a no cenário também
      const { objeto } = b.partida.dele;
      if (i.em.forma.tipo === 'carro' && i.quem !== objeto && i.em !== objeto) this.som.batida(i.velocidade / (1 + this.cameras.camera.position.distanceTo(this.alvo.fromArray(i.onde)) / 8));
    };
    this.estalo.ligar(b.partida.frota, () => b.partida.dele, () => this.cameras.camera);
    b.partida.frota.aoSoltarFreio = () => this.hud.avisar('A pancada soltou o freio de mão do outro carro', 'ruim');
    this.ligar(b);
    b.mostrarVaga();
    return b;
  }

  /** Volante, câmera e mapas na medida do carro que está no bordo. */
  private ligar(b: Bordo): void {
    this.entrada.usarVolante(b.partida.carro.geometria.volanteMaximo, b.ficha);
    this.cameras.ficha = b.ficha;
    this.cameraRe.usarCarro(b.modelo, b.ficha);
    this.hud.porMapas(b.minimapa, b.pneus);
    this.hud.painel.usarCarro(b.ficha.id, b.modelo);
    this.usarAjuda(b);
  }

  /** Quem mora na rua reclama em pessoa. O texto na tela é só para quem não está vendo. */
  private chamarVizinhos(): void {
    const { incomodo } = this.partida;
    if (!incomodo) return;
    const aPe = (): Ponto | null => {
      const { x, z } = this.aPe.quem.andante;
      return this.aPe.fora ? [x, z] : null;
    };
    const rua = ruaDasQueixas(incomodo.lugar, aPe, (x, z, brava) => this.barulho.tocar({ x, z }, 1, (s) => buzina(s, { tom: 405, toques: brava ? TOQUE.insistente : TOQUE.leve })));
    const vizinhos = this.elenco.encenar(new Vizinhos(this.elenco, this.gente.multidao, rua));
    incomodo.aoReclamar = (q) => {
      vizinhos.reclamar(q);
      const recado = recadoDe(q);
      if (recado && !this.aVista([q.onde[0], 1, q.onde[1]])) this.hud.avisar(recado, 'ruim', 3);
    };
    incomodo.aoSossegar = (q) => vizinhos.sossegar(q);
  }

  /** Senta o jogador neste carro de uma vez, sem andar até a porta. A missão continua. */
  assumir(c: CarroDaRua): void {
    this.partida.assumir(c);
    this.aPe.zerar();
  }

  /** Muda quando um carro parado se mexe e quando alguma coisa cai ou volta ao lugar. */
  private get versaoDaRua(): number {
    const { frota, quebra } = this.partida;
    return frota.versao + quebra.versao;
  }

  private repararNosCarros(): void {
    this.vista = { versao: this.versaoDaRua, ha: 0 };
    this.gente.multidao.trocarEstorvos(estorvosDe(this.partida.obstaculos));
  }

  /** Troca o mundo inteiro, se for outro, e devolve a planta dele. */
  private irPara(mapa: Mapa): Fundo {
    usarMapa(mapa);
    this.cenario.vestir(mapa);
    this.cameras.usarMapa(mapa);
    let f = this.fundos.get(mapa);
    if (!f) this.fundos.set(mapa, (f = new Fundo(mapa)));
    return f;
  }

  /** A gente é de cada mapa; no mesmo mapa, só fica sabendo que os carros parados mudaram. */
  private povoar({ palco: { mapa }, obstaculos, mundo }: Partida): void {
    if (this.povoado === mapa) this.gente.multidao.trocarEstorvos(estorvosDe(obstaculos));
    else {
      this.gente?.destruir();
      // a gente anda no térreo, mesmo com ele no andar de cima
      this.gente = new Gente(povoarMapa(mapa, obstaculos), (x, z) => alturaChao(x, z, 0));
      this.gente.tecer();
      this.elenco = new Elenco(this.gente);
      this.barulho = new Barulho(this.gente, this.som);
      this.cenario.cena.add(this.gente.grupo);
      this.povoado = mapa;
      if (this.aPe) this.aPe.multidao = this.gente.multidao;
    }
    this.gente.quedas.trocarMundo(mundo);
  }

  /** Leva a "Ajuda na tela" dos ajustes para quem mostra alguma coisa. */
  private usarAjuda(b = this.bordo): void {
    const { ajuda } = this.opcoes;
    b.minimapa.trajeto = ajuda === 'completa';
    for (const { vaga, parada } of b.vagas) for (const v of [vaga, parada]) v?.soTinta(ajuda !== 'completa');
    this.hud.usarAjuda(ajuda);
  }

  /** A câmera da vez, que o ponteiro arrasta. */
  private get olhos(): { arrastar(dx: number, dy: number): void } {
    if (this.tela === 'garagem') return this.garagem!.estudio;
    return this.aPe.fora ? this.aPe.camera : this.cameras;
  }

  private mostrarCarro(): void {
    const { ficha, fabrica } = montarCarro(carroDe(this.opcoes.carro));
    this.menu.mostrarCarro(ficha.nome, this.visuais[ficha.id]?.cor ?? fabrica.cor);
  }

  /** Vai do menu ou da pausa para a garagem e, ao sair dela, volta para onde estava. */
  abrirGaragem(): void {
    const { tela } = this;
    if (tela !== 'menu' && tela !== 'pausado') return;
    if (!this.garagem) {
      this.garagem = new Garagem(this.video.r, this.visuais, (id) => void this.fecharGaragem(id));
      this.app.append(this.garagem.raiz);
    }
    this.antesDaGaragem = tela;
    this.menu.esconder();
    this.hud.raiz.hidden = true;
    this.tela = 'garagem';
    void this.garagem.abrir(this.opcoes.carro);
  }

  private async fecharGaragem(id: string): Promise<void> {
    // o modelo volta do prato para a rua
    this.cenario.cena.add(this.modelo.grupo);
    if (id && id !== this.opcoes.carro) await this.trocarCarro(id);
    else this.bordo.vestir();
    this.mostrarCarro();
    this.tela = this.antesDaGaragem;
    this.hud.raiz.hidden = this.tela === 'menu';
    this.menu.mostrar(this.tela === 'pausado');
  }

  /** Troca o carro que se dirige, na mesma missão, que recomeça com as vagas na medida dele. */
  async trocarCarro(id: string): Promise<void> {
    const cobre = el('div', { class: 'trazendo', role: 'status' }, 'Trazendo o carro');
    this.app.append(cobre);
    try {
      await carregarCarro(id);
      await respirar();
      this.opcoes.carro = carroDe(id).ficha.id;
      salvarOpcoes(this.opcoes);
      // no turno, os carros são os dos clientes
      if (this.expediente) return;
      this.embarcarEm(id);
      void this.bordo.preparar(() => this.folga());
    } finally {
      cobre.remove();
    }
  }

  private embarcarEm(id: string): void {
    const { indice } = this.partida;
    this.elenco.zerar();
    this.trocarBordo(id);
    this.partida.comecar(indice);
    this.cuidado.receber();
    this.aPe.zerar();
    this.bordo.mostrarVaga();
    this.chamarVizinhos();
  }

  /** Sai de um carro e senta noutro: o personagem vai junto. */
  private trocarBordo(id: string, palco?: Palco): void {
    this.aPe.quem.largar();
    this.gente.quedas.trocarMundo(null);
    this.cenario.quebrados.desligar();
    this.bordo.sair();
    this.bordo = this.embarcar(id, palco);
    this.aPe.assumir(this.bordo);
  }

  /** Espera um momento em que uma parada de uns décimos não aparece: num menu, na pausa ou a pé e sem andar. */
  private async folga(): Promise<void> {
    for (;;) {
      await new Promise((ok) => setTimeout(ok, FOLGA));
      const { tela, aPe } = this;
      if (tela === 'jogando' ? aPe.fora && aPe.quem.andante.rapidez < 0.05 : tela !== 'apresentando') return;
    }
  }

  /** Compila e desenha uma vez cada câmera, com as vagas acesas, atrás da tela de abertura. */
  private async aquecer(avisar: Avisar): Promise<void> {
    const { nome } = this.cameras;
    const vista = (n: NomeCamera) => () => {
      this.cameras.trocar(n);
      this.quadro(0);
    };
    const { cena, quebrados } = this.cenario;
    quebrados.ensaiar(true);
    const passadas = [{ cena, camera: this.cameras.camera, alvo: null }, ...this.espelhos.passadas(cena)];
    await aquecer({ r: this.video.r, passadas, quadros: [vista('atras'), vista('motorista'), vista('cima'), vista('vitrine')] }, avisar);
    quebrados.ensaiar(false);
    this.cameras.trocar(nome);
  }

  /** Começa uma linha do menu. Com `apresentar`, a câmera mostra a vaga antes de voltar ao carro. */
  jogar(fase: number, apresentar = true): void {
    const { aula, turno } = FASES[fase]!;
    this.fase = fase;
    this.fecharExpediente();
    if (turno) return this.abrirExpediente(turno);
    if (this.partida.palco.mapa.id !== 'jabuticabas') this.trocarBordo(this.opcoes.carro);
    this.partida.trocarCambio(this.opcoes.caixa);
    this.partida.comecar(aula!);
    this.elenco.zerar();
    this.aoComeco();
    this.chamarVizinhos();
    this.gente.quedas.acabar();
    this.continuar();
    if (!apresentar || this.entrada.imposto) return void this.ensinar();
    const { missao } = this.partida;
    this.tela = 'apresentando';
    this.cameras.apresentar(this.centro(missao.vaga, 0.5), this.partida.manobra.via);
    this.hud.apresentar(missao.nome, missao.instrucao);
  }

  /** Outra partida ou outro carro: comandos no zero e cada um no seu lugar, ao volante ou a pé. */
  private aoComeco(): void {
    this.cuidado.receber();
    this.hud.painel.ligar();
    const { aPe: pe, mapa } = this.partida.palco;
    if (pe) this.aPe.comecar(pe, mapa.altura(pe.x, pe.z, pe.y));
    else this.aPe.zerar();
    this.entrada.zerar();
    this.hud.reiniciar();
    this.bordo.mostrarVaga();
    this.cameras.encerrarApresentacao();
    if (this.cameras.nome === 'vitrine') this.cameras.trocar('atras');
    else this.cameras.zerar();
  }

  private abrirExpediente(turno: TurnoEscalado, naCidade?: Sitio): void {
    // quem ainda vai chegar traz o carro dele já baixado
    for (const { modelo } of turno.carros) carregarCarro(modelo).catch(() => undefined);
    const e = (this.expediente = new Expediente(turno, catalogo.map((c) => c.ficha), this.casa, naCidade));
    this.aPe.barrar = (c) => e.barra(c);
    this.aPe.esperado = () => e.esperado;
    this.hud.porTurno(e.painel);
    this.app.insertBefore(e.quadro.raiz, this.painel);
    this.menu.esconder();
    this.cartao?.remove();
    e.comecar();
  }

  private fecharExpediente(): void {
    this.expediente?.zerar();
    this.expediente = null;
    this.aPe.barrar = this.aPe.esperado = () => null;
    this.hud.porTurno(null);
  }

  /** Quem chamou o turno quer saber como ele foi, no lugar do cartão do fim. */
  aoFecharTurno: ((f: Fechamento) => void) | null = null;

  /** O que o turno do manobrista pede ao jogo. */
  private readonly casa: Casa = ((jogo: Jogo) => ({
    get partida() {
      return jogo.partida;
    },
    get andando() {
      const { modo, andante } = jogo.aPe.quem;
      return modo === 'aPe' ? { x: andante.x, z: andante.z, y: andante.corpo.y, rumo: andante.rumo } : null;
    },
    get mira() {
      return jogo.aPe.camera.rumo;
    },
    get elenco() {
      return jogo.elenco;
    },
    get manobrista() {
      return jogo.aPe.quem;
    },
    comPortas(c) {
      const { bordo } = jogo;
      return { ficha: c.carro.ficha, modelo: bordo.modelo, foto: () => bordo.partida.foto(c) };
    },
    abrir(carro, palco, pronto) {
      const trocar = () => {
        jogo.trocarBordo(carro, palco);
        jogo.partida.trocarCambio(jogo.opcoes.caixa);
        jogo.aoComeco();
        jogo.hud.raiz.hidden = false;
        pronto();
        void jogo.bordo.preparar(() => jogo.folga());
      };
      const aberto = () => jogo.tela === 'trocando' && jogo.continuar();
      const abrirCortina = () => {
        if (!jogo.entrada.imposto) return jogo.cortina.passar('', trocar, aberto);
        trocar();
        aberto();
      };
      jogo.parar('trocando');
      const faltam = [...new Set([carro, ...palco.soltos.flatMap(({ forma }) => (forma.tipo === 'carro' ? forma.ficha.id : []))])].filter((id) => !baixado(id));
      if (!faltam.length) return abrirCortina();
      // sem rede para um deles, o turno abre assim mesmo: ele aparece quando chegar
      void Promise.allSettled(faltam.map(carregarCarro)).then(() => jogo.tela === 'trocando' && abrirCortina());
    },
    noEscuro(trocar) {
      const aberto = () => jogo.tela === 'trocando' && jogo.continuar();
      const mudar = () => {
        trocar();
        void jogo.bordo.preparar(() => jogo.folga());
      };
      jogo.parar('trocando');
      if (!jogo.entrada.imposto) return jogo.cortina.passar('', mudar, aberto);
      mudar();
      aberto();
    },
    aVista: (onde) => jogo.aVista(onde),
    chaves(aberto) {
      if (aberto) jogo.parar('chaves');
      else jogo.continuar();
    },
    avisar: (texto, tipo, s) => jogo.hud.avisar(texto, tipo, s),
    destravar(c) {
      const { pos, rot } = c.objeto;
      jogo.pisca.piscar(c.carro.ficha, pos, rot);
      jogo.barulho.tocar({ x: pos[0], z: pos[2] }, 1, alarme);
    },
    sinalizar: (quem) => jogo.pisca.sinalizar(quem),
    buzinar({ indice, objeto: { pos } }, bravo) {
      jogo.barulho.tocar({ x: pos[0], z: pos[2] }, 1, (s) => buzina(s, { tom: 370 + (indice % 4) * 28, toques: bravo ? TOQUE.insistente : TOQUE.leve }));
    },
    ganhou: (valor) => jogo.som.em(1, 0, (s) => moedas(s, valor)),
    fechou: (f) => {
      if (jogo.aoFecharTurno) {
        jogo.parar('trocando');
        return jogo.aoFecharTurno(f);
      }
      jogo.progresso.anotar(f.id, f.estrelas);
      jogo.cuidado.ganhar(f.ganho);
      const { fase } = jogo;
      jogo.mostrarCartao(cartaoTurno(f, FASES[fase]!.nome, () => jogo.jogar(fase, false), fase + 1 < FASES.length ? () => jogo.jogar(fase + 1) : null));
    },
  }))(this);

  /** O que o tanque e os pneus precisam daqui. Nestes dois quarteirões não há posto. */
  private readonly lugar: Rua = ((jogo: Jogo) => ({
    get carro() {
      return jogo.partida.carro;
    },
    get modelo() {
      return jogo.modelo;
    },
    get entrada() {
      return jogo.entrada;
    },
    get de() {
      const { dele, daMissao } = jogo.partida;
      return jogo.expediente || dele !== daMissao ? 'cliente' as const : 'aula' as const;
    },
    get aPe() {
      return jogo.aPe.quem.modo === 'aPe' ? jogo.aPe.quem.andante : null;
    },
    descer: () => jogo.descerDoCarro(),
    paradas: () => [],
    esperar(sim: boolean) {
      if (sim) jogo.parar('chaves');
      else jogo.continuar();
    },
    avisar: (texto: string, tipo: 'ruim' | 'bom' | '', s: number) => jogo.hud.avisar(texto, tipo, s),
  }))(this);

  /** Fim da apresentação: devolve a câmera e os comandos. */
  private comecar(): void {
    this.cameras.encerrarApresentacao();
    this.hud.apresentar(null);
    this.hud.reiniciar();
    // a tecla que pulou a apresentação não é comando
    this.entrada.zerar();
    this.tela = 'jogando';
    this.ensinar();
  }

  /** Com os pedais como em jogo não há o que ensinar. */
  private ensinar(): void {
    if (this.opcoes.pedais === 'carro' && !this.entrada.imposto && !this.aPe.fora) this.licaoRe.comecou();
  }

  private centro(v: Vaga, altura: number): Vector3 {
    const [x, z] = meioDaVaga(v);
    return this.alvo.set(x, alturaChao(x, z) + altura, z).clone();
  }

  continuar(): void {
    this.som.iniciar();
    this.menu.esconder();
    this.cartao?.remove();
    this.cartao = null;
    this.hud.raiz.hidden = false;
    this.tela = 'jogando';
    this.entrada.ativo = true;
    (document.activeElement as HTMLElement | null)?.blur();
    void this.entrada.retomar();
  }

  /** No turno, a pé, o F também chama quem vem chegando, aponta uma vaga ou mostra o quadro de chaves. */
  private get doTurno(): Tecla | null {
    return this.expediente?.tecla(this.aPe.podeEntrar ? this.aPe.alvo : null) ?? null;
  }

  /** O que o F faz agora. No turno, com um carro ao alcance, diz também de quem ele é. */
  private darDica(): void {
    const { alvo, dica, quem } = this.aPe;
    if (this.tela !== 'jogando') return this.hud.dica.mostrar(null);
    const { doTurno } = this;
    if (doTurno) return this.hud.dica.mostrar(doTurno.dica);
    if (this.cuidado.dica) return this.hud.dica.mostrar(this.cuidado.dica);
    this.hud.dica.mostrar(dica, (quem.modo === 'aPe' && alvo && this.expediente?.rotulo(alvo)) || null);
  }

  /** A câmera está virada para lá. Parede no meio do caminho não conta. */
  private aVista(onde: V3): boolean {
    const { camera } = this.cameras;
    this.campo.setFromProjectionMatrix(this.lente.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    return this.campo.intersectsSphere(this.bola.set(this.alvo.fromArray(onde), RAIO_DE_CARRO));
  }

  /** Tecla F: abre a porta. Quem desce deixa o automático em P e o manual com o freio de mão puxado. */
  private descerDoCarro(): void {
    const desceu = !this.aPe.fora && this.aPe.quem.podeDescer;
    this.aPe.porta(this.cameras.camera, this.cameras.nome === 'motorista');
    if (!desceu) return;
    this.partida.cambio.estacionar();
    if (this.partida.cambio.modo === 'manual') this.entrada.puxarFreio();
  }

  /** Desceu ou sentou ao volante: muda o que as teclas e o ponteiro fazem. */
  private trocarDeLugar(fora: boolean): void {
    if (fora) this.partida.largar();
    else if (!this.partida.dirigindo) this.partida.assumir();
    this.entrada.aPe = fora;
    this.hud.raiz.classList.toggle('aPe', fora);
    if (!fora) this.hud.painel.ligar();
    if (this.entrada.imposto || this.tela !== 'jogando') return;
    // quem senta continua com o ponteiro preso: ele olha em volta, dentro como fora
    void this.entrada.retomar();
    if (!fora) this.cameras.zerar();
  }

  pausar(): void {
    if (this.tela === 'apresentando') this.comecar();
    if (this.tela !== 'jogando') return;
    this.parar('pausado');
    this.pausouEm = performance.now();
    this.menu.selecionar(this.fase);
    this.menu.mostrar(true);
  }

  /** O jogo espera noutra tela: os comandos param e o ponteiro fica livre. */
  private parar(tela: Tela): void {
    this.tela = tela;
    this.entrada.ativo = false;
    this.entrada.soltar();
  }

  /** Abre por cima de onde se está; no meio do jogo, pausa e depois continua. */
  private verTeclas(sim: boolean): void {
    if (sim) {
      this.teclasPausaram = this.tela === 'jogando';
      this.pausar();
    } else if (this.teclasPausaram) this.continuar();
    this.teclas.mostrar(sim);
  }

  /** O painel da tecla T fica por cima do jogo andando: aberto, a setinha é dele. No trackpad o dedo continua no volante. */
  private verPainel(sim: boolean): void {
    this.painel.hidden = !sim;
    if (this.tela !== 'jogando' || this.entrada.peloTrackpad) return;
    if (sim) this.entrada.soltar();
    else void this.entrada.retomar();
  }

  private agir(a: Acao): void {
    // Esc com o ponteiro preso também chega como pausa, logo depois de abrir
    if (this.teclas.aberta) return void ((a === 'teclas' || a === 'seguir' || (a === 'pausar' && performance.now() - this.pausouEm > 250)) && this.verTeclas(false));
    if (this.tela === 'garagem') return void ((a === 'pausar' || a === 'seguir') && this.garagem!.sair());
    // a tecla que pula a apresentação não faz mais nada, a não ser ligar e desligar o som
    if (this.tela === 'apresentando' && a !== 'som') return;
    if (this.cuidado.agir(a, this.tela === 'jogando')) return;
    if (a === 'ajustes') return this.verPainel(!!this.painel.hidden);
    if (a === 'teclas') return this.verTeclas(true);
    if (a === 'pausar') {
      if (!this.painel.hidden) this.verPainel(false);
      else if (this.tela === 'chaves') this.expediente?.fecharChaves();
      // Esc com o ponteiro preso pode chegar duas vezes: soltou o ponteiro e apertou a tecla
      else if (this.tela === 'pausado') performance.now() - this.pausouEm > 250 && this.continuar();
      else this.pausar();
      return;
    }
    if (a === 'som') {
      this.som.ligado = this.opcoes.som = !this.opcoes.som;
      salvarOpcoes(this.opcoes);
      return this.hud.avisar(this.opcoes.som ? 'Som ligado' : 'Som desligado');
    }
    if (this.tela === 'resultado' && a === 'recomecar') return this.jogar(this.fase, false);
    if (this.tela === 'chaves' && (a === 'chaves' || a === 'porta')) return this.expediente?.fecharChaves();
    if (a === 'chaves' && this.tela === 'jogando') return this.expediente?.alternarChaves();
    if (a === 'seguir') return this.seguir();
    if (this.tela !== 'jogando') return;
    if (a === 'porta') {
      const { doTurno } = this;
      return doTurno ? doTurno.fazer() : this.descerDoCarro();
    }
    if (a === 'recomecar') return this.jogar(this.fase, false);
    // a pé, as teclas do carro não fazem nada
    if (this.aPe.fora) return;
    const { cambio, carro, setas } = this.partida;
    const v = carro.velocidade;
    if (a === 'setaEsquerda') setas.alternar('esquerda');
    else if (a === 'setaDireita') setas.alternar('direita');
    else if (a === 'alerta') setas.alternarAlerta();
    else if (a === 'camera') this.cameras.proxima();
    else if (a === 'espelhos') this.partida.frota.abrirEspelhos(this.partida.dele) || this.hud.avisar(trocarEspelhos(this.opcoes, this.cameras.nome === 'motorista'));
    else if (a === 're') {
      if (!cambio.alternarRe(v)) return this.hud.avisar('Devagar: a ré só engata com o carro quase parado');
      this.entrada.tirarPe();
      this.licaoRe.aprendeu();
    } else if (a === 'subir' || a === 'descer') {
      if (cambio.modo === 'automatico') return;
      if (!cambio.trocar(a === 'subir' ? 1 : -1, v) && cambio.marcha === 'N') this.hud.avisar('Pare o carro para engatar a ré');
    } else if (a === 'neutro') cambio.marcha = 'N';
    else if (a === 'reduzida' && this.bordo.ficha.transmissao.reduzida) {
      if (Math.abs(v) > 0.8) return this.hud.avisar('Pare o carro para mexer na reduzida');
      carro.trem.reduzida = !carro.trem.reduzida;
      this.hud.avisar(carro.trem.reduzida ? 'Reduzida engatada: mais força, menos velocidade' : 'Reduzida desengatada');
    }
  }

  /** Enter: joga, continua ou vai para a próxima missão. */
  private seguir(): void {
    if (this.tela === 'menu') this.jogar(this.menu.escolhida);
    else if (this.tela === 'pausado') this.continuar();
    else if (this.tela === 'resultado') this.jogar(Math.min(this.fase + 1, FASES.length - 1));
  }

  private terminou(): void {
    const r = this.partida.resultado!;
    const { fase } = this;
    this.progresso.anotar(FASES[fase]!.id, r.estrelas);
    this.mostrarCartao(cartaoResultado(r, this.partida.missao.nome, this.opcoes.ajuda === 'completa', () => this.jogar(fase, false), () => this.jogar(fase + 1)));
  }

  private mostrarCartao(cartao: HTMLElement): void {
    this.parar('resultado');
    this.painel.hidden = true;
    this.cartao = cartao;
    this.app.append(cartao);
  }

  /** Cores da vaga e da faixa, contorno de onde parar e avisos de quem ainda não prendeu o ponteiro. */
  private acenderVaga(dt: number): void {
    const p = this.partida;
    const { vaga, parada, pare } = this.bordo.vagas[p.indice]!;
    const guiar = this.opcoes.ajuda === 'completa';
    const chegou = guiar && p.encaixe.perto && (p.parada === null || p.parada === 1);
    vaga?.acender(!guiar ? 'vazia' : p.certo ? 'certo' : chegou ? 'dentro' : 'vazia', chegou ? this.linhasDaVaga() : undefined);
    if (parada && p.parada !== null) parada.acender(p.parada === 1 ? 'certo' : p.parada > 0 ? 'dentro' : 'vazia');
    if (parada && !guiar && p.parada === 1 && !this.podeSair) this.hud.avisar('Pode subir', 'bom', 2);
    this.podeSair = p.parada === 1;
    this.relogio += dt;
    if (pare) {
      pare.pulsar(this.relogio);
      pare.grupo.visible = guiar && this.tela === 'jogando' && p.instrucao.total - p.instrucao.etapa === 3;
    }
    if (this.tela !== 'jogando') return;
    const { preso, imposto, peloTrackpad } = this.entrada;
    if (!peloTrackpad && !this.aPe.fora) this.licaoOlhar.olhar(this.entrada, !this.hud.avisando, dt);
    else if (!preso && !imposto && (peloTrackpad || this.painel.hidden)) this.hud.avisar(peloTrackpad ? 'Clique na rua para prender o ponteiro' : CLIQUE_PARA_OLHAR, '', 0.2);
  }

  /** As sobras do carro na ordem das linhas pintadas, que não mudam se ele entrou ao contrário. */
  private linhasDaVaga(): Encaixe {
    const { encaixe: e } = this.partida;
    const { frente, tras, esquerda, direita } = e.sobra;
    return e.invertido ? { ...e, sobra: { frente: tras, tras: frente, esquerda: direita, direita: esquerda } } : e;
  }

  /** Que lado interessa ver de perto: o que está apertado ou, com folga dos dois, para onde o volante leva. */
  private manobrando(): Manobrando {
    const { cambio, carro } = this.partida;
    const { volante } = carro.pedais;
    const a = this.bordo.arredores;
    const perto = (l: 'esquerda' | 'direita') => Math.min(a?.vaos[l]?.distancia ?? 9, a?.guia[l] ?? 9);
    const [e, d] = [perto('esquerda'), perto('direita')];
    const lado = Math.min(e, d) < 0.9 && Math.abs(e - d) > 0.1 ? (e < d ? 1 : -1) : Math.abs(volante) > 0.15 ? Math.sign(volante) : 0;
    return { re: cambio.marcha === 'R', lado, vao: a?.vaos[lado > 0 ? 'esquerda' : 'direita']?.distancia ?? 9 };
  }

  /** A gente da rua anda e vê o carro do jogador. */
  private viver(dt: number, { pos, rot }: FotoCarro): void {
    const rumo = rumoDe(rot);
    const v = this.partida.carro.velocidade;
    const { multidao } = this.gente;
    const { x, z } = this.aPe.fora ? this.aPe.quem.andante : { x: pos[0], z: pos[2] };
    multidao.foco = { x, z, raio: 38 };
    const carros = [visto(this.bordo.ficha, pos, rumo, v)];
    const { frota, dele } = this.partida;
    for (const { carro, objeto } of frota.acordados) {
      if (objeto !== dele.objeto && Math.abs(carro.velocidade) > ANDANDO) carros.push(visto(carro.ficha, objeto.pos, rumoDe(objeto.rot), carro.velocidade));
    }
    multidao.avancar(dt, carros);
    if ((this.vista.ha += dt) > REPARAR && this.vista.versao !== this.versaoDaRua) this.repararNosCarros();
  }

  /** Placa em cima do próximo alvo: a faixa da ladeira, a vaga ou, no turno, o que ele vai buscar. A pé na rua de bairro não há alvo. */
  private marcar(): void {
    const p = this.partida;
    const { fora } = this.aPe;
    const naFaixa = p.missao.parada && p.parada !== null && p.parada < 1;
    const daqui = fora ? this.quemAnda.fromArray(this.aPe.quem.pe) : this.modelo.grupo.position;
    const destino = this.expediente?.destino;
    const alvo = destino
      ? this.alvo.set(destino.onde.x, p.palco.mapa.altura(destino.onde.x, destino.onde.z, destino.onde.y) + 2.1, destino.onde.z)
      : this.centro(naFaixa ? p.missao.parada!.vaga : p.missao.vaga, naFaixa || p.missao.entrada === 'reta' ? 1.5 : 2.1);
    const temAlvo = this.expediente ? !!destino : !fora;
    const mostrar = temAlvo && this.tela === 'jogando' && Math.hypot(alvo.x - daqui.x, alvo.z - daqui.z) > 2.6;
    this.hud.marcador.mostrar(destino?.que ?? 'vaga');
    this.hud.marcador.atualizar(alvo, daqui, this.cameras.camera, this.video.largura, this.video.altura, mostrar, !fora && this.cameras.nome === 'motorista');
  }

  /** Um quadro. `dt` vem de fora para os testes poderem andar mais rápido que o relógio. */
  quadro(dt: number, desenhar = true): void {
    if (this.tela === 'garagem') return void (desenhar && this.garagem!.quadro(this.video.largura, this.video.altura, dt));
    const p = this.partida;
    const { camera } = this.cameras;
    if (this.tela === 'jogando' || this.tela === 'resultado') {
      p.avancar(dt, () => (this.aPe.fora ? this.entrada.largado() : this.aPe.quem.pedais(this.entrada.comando(p.carro.velocidade, PASSO))));
      if (this.aPe.parouParaDescer) this.descerDoCarro();
      this.aPe.passo(dt, this.entrada.andar());
      this.elenco.passo(dt);
      if (this.aPe.quem.modo !== 'dentro') this.licaoRe.saiu();
      else if (this.tela === 'jogando' && this.opcoes.pedais === 'carro') this.licaoRe.olhar(p, dt);
      if (this.tela === 'jogando' && p.resultado) this.terminou();
      if (this.tela === 'jogando') this.expediente?.avancar(dt);
      this.pisca.passo(dt);
    }
    const volante = p.carro.pedais.volante * p.carro.geometria.volanteMaximo;
    const foto = p.foto();
    olharAndar((this.aPe.fora ? this.aPe.quem.pe[1] : foto.pos[1]) + 0.3);
    posicionar(this.modelo, foto, volante);
    if (desenhar) this.bordo.mover();
    acenderLuzes(this.modelo, p, dt);
    this.cenario.quebrados.atualizar(this.tela === 'pausado' ? 0 : dt, p.entrePassos);
    this.cuidado.quadro(dt, this.tela === 'jogando');
    if (this.tela !== 'pausado') this.viver(dt, foto);
    if (desenhar) moverPainel(this.modelo, p);
    this.som.atualizar(p, this.tela === 'jogando', this.cameras.nome === 'motorista' && !this.aPe.fora);
    this.semDesenhar += dt;
    if (!desenhar) return;
    const passou = this.tela === 'pausado' ? 0 : this.semDesenhar;
    this.semDesenhar = 0;
    const dosOlhos = this.cameras.nome === 'motorista';
    const tecla = (...c: string[]) => this.tela === 'jogando' && !this.aPe.fora && this.entrada.tecla(...c);
    const olhar = { esquerda: tecla('KeyZ'), direita: tecla('KeyX'), tras: tecla('KeyV') };
    if (this.tela === 'apresentando' && this.cameras.apresentou) this.comecar();
    this.cameras.balanco.sentir(p.carro, this.opcoes.balanco, dt);
    if (!this.aPe.enquadrar(camera, dt, dosOlhos)) this.cameras.atualizar(this.modelo, p.carro.velocidade, olhar, this.ajustes, this.manobrando(), dt);
    this.aPe.suavizar(camera, dt);
    this.aPe.desenhar(passou, dosOlhos);
    this.gente.atualizar(passou, camera.position);
    this.acenderVaga(dt);
    const dentro = dosOlhos && !this.aPe.fora;
    this.hud.atualizar(p, volante, this.entrada.pe, dentro);
    this.darDica();
    if (this.tela !== 'menu') {
      const { bordo, opcoes } = this;
      const arredores = bordo.medir(foto);
      if (opcoes.ajuda !== 'nenhuma') {
        const { fora, camera: olho, quem } = this.aPe;
        const [x, y, z] = quem.pe;
        bordo.minimapa.atualizar(p, foto, dt, fora ? { x, y, z, rumo: olho.rumo } : null, this.expediente?.noMapa);
      }
      if (opcoes.ajuda === 'completa') bordo.pneus.atualizar(p, foto, arredores, p.carro.pedais.volante);
      const leitura = bordo.sensor.atualizar(arredores, p.carro.velocidade, p.cambio.marcha, p.carro.pedais.freioMao > 0.5, dt);
      this.hud.sensor.mostrar(leitura);
      this.som.sensor(this.tela === 'jogando' && opcoes.ajuda !== 'nenhuma' ? leitura.bipe : null, this.ajustes.volumeSensor);
    }
    this.hud.raiz.classList.toggle('olhando', olhar.esquerda || olhar.direita || olhar.tras);

    const { r, largura, altura } = this.video;
    const cima = this.cameras.nome === 'cima' && !this.aPe.fora;
    this.cameras.usarTela(largura, altura, this.aPe.fora);
    camera.updateMatrixWorld();
    this.marcar();
    this.barulho.atualizar(camera);
    this.hud.baloes.atualizar(this.gente.falantes(), camera, largura, altura);
    r.info.reset();
    const quemAnda = this.aPe.fora ? this.aPe.quem.corpo.malha.getWorldPosition(this.alvo) : this.modelo.grupo.position;
    this.cenario.sol.seguir(quemAnda);
    this.cenario.lampadas.seguir(quemAnda);
    const re = this.cameraRe.ligar(this.tela === 'jogando' && !this.aPe.fora && p.cambio.marcha === 'R' && queremCameraRe(this.opcoes));
    const vez = this.rodizio.vez(Math.max(this.aPe.fora ? this.aPe.quem.andante.rapidez : 0, ...p.frota.acordados.map((c) => Math.abs(c.carro.velocidade))), re);
    r.shadowMap.needsUpdate = vez.sombra;
    const naTela = this.tela === 'jogando' && !this.aPe.fora ? espelhosNaTela(this.opcoes, dentro) : null;
    this.hud.raiz.classList.toggle('semEspelhos', !naTela);
    this.cameraRe.filmar(r, this.cenario.cena, this.modelo, vez.re);
    this.espelhos.engatar(p.cambio.marcha === 'R', this.opcoes.espelhoBaixa, dt);
    if (naTela || dentro) this.espelhos.desenhar(r, this.cenario.cena, this.modelo, vez.espelhos);
    this.cenario.telhados.visible = !cima;
    this.cenario.mostrarFolhas(!cima);
    r.render(this.cenario.cena, camera);
    this.cenario.telhados.visible = true;
    this.cenario.mostrarFolhas(true);
    if (naTela) this.espelhos.desenharNaTela(r, largura, altura, naTela, this.painel.hidden ? 0 : LARGURA_AJUSTES, this.cameras.acimaDoEspelho, this.hud.livreEsquerda);
    this.cameraRe.mostrar(r, largura, altura, foto);
  }

  iniciar(): void {
    this.video.resolucao.descansar();
    this.video.r.setAnimationLoop((agora) => {
      // na pausa nada se mexe: poucos quadros bastam e o computador esfria
      if (this.tela === 'pausado') {
        if (agora - this.ultimo > 200) this.quadro(0);
        else return;
        this.ultimo = agora;
        return this.video.resolucao.descansar(1);
      }
      const passou = this.ultimo ? (agora - this.ultimo) / 1000 : 1 / 60;
      this.ultimo = agora;
      this.medidor.comecar(agora);
      this.quadro(Math.min(0.1, passou));
      this.medidor.terminar();
      this.video.regular(passou, this.medidor.gpuMs);
    });
  }
}

/** Um carro andando, como os pedestres o veem. */
const visto = (f: FichaCarro, [x, , z]: V3, rumo: number, v: number) => ({ forma: formaDoCarro(f, x, z, rumo), vx: Math.sin(rumo) * v, vz: Math.cos(rumo) * v });
