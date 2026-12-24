import './estilo-real.css';
import { FogExp2, type Object3D, Scene, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { centrosDosEspelhos } from '../carros/comum/espelhos';
import { CarrosNaRua } from '../cenario/carros';
import { Cuidado, type Rua } from '../cuidado';
import { RESERVA } from '../fisica/tanque';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from '../cenario/ceu';
import { materiaisDaMalha } from '../cenario';
import { criarMateriaisMarcos } from '../marcos';
import { acompanhar } from '../cenario/superficie';
import { type Texturas, carregarTexturas } from '../cenario/texturas';
import type { CarroDaRua } from '../fisica/frota';
import type { Jolt } from '../fisica/jolt';
import { type V3, rumoDe } from '../fisica/matematica';
import { carregarCarro, carroDe } from '../garagem/catalogo';
import { doJogador, montarCarro, vestir, visualNaRua } from '../garagem/modelos';
import { lerVisuais } from '../garagem/visual';
import type { Expediente, Tecla } from '../expediente';
import type { Historia } from '../historia/ligacao';
import { LuzDoDia } from '../historia/luz';
import { RestauranteNaCidade } from '../lugares/restaurante/na-cidade';
import type { NaCidade } from '../junto/na-cidade';
import { BuzinaDeCarro } from '../junto/som';
import type { Pose } from '../mapa/vaga';
import { topo } from '../historia/topo';
import { CREDITOS_PESSOAS } from '../pessoas/creditos';
import { carroNaRua } from '../pessoas/mente/transito-perto';
import { lerAjustes, lerOpcoes, salvarOpcoes } from '../jogo/ajustes';
import { type Acao, Entrada } from '../jogo/entrada';
import { type ComandoCompleto, PASSO, type Partida } from '../jogo/partida';
import { APe } from '../pessoas/a-pe';
import { acertarRelogio } from '../pessoas/falas';
import type { CarroDoAtor } from '../pessoas/ator';
import { Multidao } from '../pessoas/mente/multidao';
import { Estorvos, noAndar } from '../pessoas/mente/plano';
import { Som } from '../som/som';
import { aquecer } from '../tela/aquecer';
import { CameraRe, queremCameraRe } from '../tela/camera-re';
import { Cameras, type NomeCamera } from '../tela/cameras';
import { type Avisar, respirar } from '../tela/carregando';
import { Cortina } from '../tela/cortina';
import { acenderLuzes, acenderRua, moverPainel, posicionar } from '../tela/carro';
import { botao, el } from '../tela/dom';
import { espelhosNaTela, trocarEspelhos } from '../tela/espelhos-na-tela';
import { OlhadaEmVolta, estrear } from '../tela/estreia';
import { EstaloDoEspelho } from '../tela/estalo-do-espelho';
import { Hud } from '../tela/hud';
import { CLIQUE_PARA_OLHAR, LicaoOlhar } from '../tela/licao-olhar';
import { Medidor } from '../tela/medidor';
import { type Dia, RelogioDoDia } from '../tela/relogio-dia';
import { Retrovisores } from '../tela/retrovisores';
import { Rodizio } from '../tela/rodizio';
import { TelaTeclas } from '../tela/teclado';
import { Video } from '../tela/video';
import { montarLeves } from '../transito/modelos';
import { vestirJuntos } from './chao-junto';
import { vestirChao } from './chao-vestido';
import { Contramao } from './contramao';
import { Cidade } from './cidade';
import { carroNoLugar, lugarDaPessoa, lugarDoCarro, lugarNovoDoCarro } from './lugar-livre';
import type { Adiantado } from './adiantar';
import type { ConsultaCidade } from './consulta';
import type { Indice } from './formato';
import { Lote } from './lote';
import { LoteNoMapa } from './lote-no-mapa';
import type { MapaNaCidade } from './mapa-na-cidade';
import { luzesDaCasa } from '../noite/casa-acesa';
import { Noite } from '../noite/noite';
import { luzesDoRestaurante } from '../noite/restaurante-aceso';
import { assentarSalao } from '../noite/salao';
import { criarMateriaisReais } from './materiais-reais';
import { MinimapaReal, criarPisoEm, ruaEm } from './minimapa-real';
import { CasaNoJogo } from '../casa/ligacao';
import { InterioresNoJogo } from '../interiores/no-jogo';
import { Atendimento } from './frentista';
import { ALCANCE_DA_CAMERA, type LuzDeBase, Paisagem } from './paisagem';
import { Passeio } from './passeio';
import { VariasVistas } from './poupar';
import { RuaQueQuebra } from './rua-que-quebra';
import { TurnoNaCidade } from './turno-na-cidade';
import { Vida } from './vida';

/** Em 'parado' a rua espera com um painel aberto, sem o menu. */
type Tela = 'jogando' | 'pausado' | 'parado';

/** De quão longe um carro parado interessa a quem anda e dirige por ali, em metros, e de quanto em quanto tempo a gente repara que ele saiu do lugar, em segundos. */
const [ESTORVA, REPARAR] = [60, 0.4];
/** Um carro parado empurrado mais que isto já não está na vaga dele, em metros. */
const FORA_DO_LUGAR = 0.3;
/** Na abertura espera-se só a rua em volta dele, em metros: o resto da cidade chega com o menu já aberto. */
const DE_CASA = 70;
/** Dentro do lote, o carro volta às rodas no andar em que está: procura-se o chão a partir daqui, em metros acima dele. */
const NO_ANDAR = 1.6;
/** Em sala, quem para o jogo com o carro andando freia até parar: a rua dos outros continua. */
const freando = (v: number, mao: ComandoCompleto): ComandoCompleto => ({ ...mao, frente: v < -0.3 ? 1 : 0, tras: v > 0.3 ? 1 : 0, freioMao: Math.abs(v) < 1 ? 1 : mao.freioMao });

/** Quem fica por cima da rua no mundo único: o menu, a garagem e os painéis. */
export interface PorCima {
  pausou(sim: boolean): void;
  /** Olha a tecla primeiro. Verdadeiro: já cuidou dela. */
  agir(a: Acao): boolean;
  /** Verdadeiro: desenhou outra coisa no lugar da rua. */
  quadro(dt: number): boolean;
  /** Abre o provador, do guarda-roupa de casa. */
  abrirProvador(deCasa: boolean): void;
  /** Pontos que um painel aberto tapa na borda direita. */
  readonly tapado: number;
}

/** A cidade real, dirigível: junta o carregamento por blocos, a física, a tela e os comandos. */
export class JogoReal {
  readonly ajustes = lerAjustes();
  readonly opcoes = lerOpcoes();
  readonly cameras = new Cameras();
  readonly som = new Som();
  readonly hud = new Hud();
  /** Tanque, pneus e bolso. */
  readonly cuidado: Cuidado;
  private readonly estalo = new EstaloDoEspelho(this.som, (t) => this.hud.avisar(t, '', 2.4));
  readonly entrada: Entrada;
  readonly medidor: Medidor;
  tela: Tela = 'jogando';
  /** Quanto levou da abertura da página até poder dirigir, em milissegundos. */
  abertura = 0;
  /** O personagem do jogador, dentro ou fora do carro. */
  readonly aPe: APe;
  /** O frentista do posto mais perto. */
  private readonly atendimento: Atendimento;
  /** Os carros sem ninguém dentro, na versão leve. */
  private readonly naRua = new CarrosNaRua((c) => (doJogador(c) ? visualNaRua(c, lerVisuais()) : null), 40);
  /** Os carros parados que a gente da rua já viu. */
  private vista: { versao: number; fixos: Vida['fixos'] | null; ha: number } = { versao: -1, fixos: null, ha: 0 };
  /** As missões e o celular. Chegam pouco depois de o carro já poder andar. */
  historia: Historia | null = null;
  /** O mapa grande, com o destino marcado. Chega junto com as missões. */
  private mapa: MapaNaCidade | null = null;
  /** Quem cuida do turno no restaurante. Nulo se a cidade não tem o lote dele. */
  readonly turno: TurnoNaCidade | null;
  /** O que há atrás das portas da cidade. */
  readonly interiores: InterioresNoJogo;
  /** O turno que corre agora, com os clientes, o quadro de chaves e o painel. */
  expediente: Expediente | null = null;
  private readonly loteNoMapa: LoteNoMapa | null;
  /** Os amigos na mesma cidade. Nulo fora de uma sala: quem joga sozinho não abre ligação nenhuma. */
  junto: NaCidade | null = null;
  /** A cena está sendo trocada atrás da cortina: nada anda até ela ficar pronta. */
  private naCortina = false;
  private readonly buzina = new BuzinaDeCarro(this.som, 392);
  private readonly teclas = new TelaTeclas(() => this.verTeclas(false));
  private pausouEm = 0;
  private soltouEm = -1e3;
  /** Nulo na cidade experimental, que tem a sua pausa. */
  porCima: PorCima | null = null;
  /** Dia, hora e dinheiro na tela. Quem cuida do dia escreve aqui. */
  dia: Dia | null = null;
  private readonly relogio = new RelogioDoDia();
  private readonly emVolta = new OlhadaEmVolta();
  minimapa: MinimapaReal;
  private readonly rua = el('div', { class: 'ruaAtual' });
  private readonly pausa: HTMLElement;
  private nomeRua = '';
  private readonly cortina = new Cortina();
  /** Para onde o carro vai pular: enquanto o chão de lá não chega, é em volta dali que a cidade se monta. */
  indoPara: { x: number; z: number } | null = null;
  private readonly rodizio = new Rodizio();
  readonly cameraRe = new CameraRe();
  private readonly contramao = new Contramao();
  private readonly licaoOlhar = new LicaoOlhar((t, s) => this.hud.avisar(t, '', s));
  /** A cidade e os morros até o horizonte. */
  private paisagem: Paisagem | null = null;
  private readonly meioDia: LuzDeBase;
  /** Trânsito, ônibus, faróis e gente a pé. */
  vida: Vida | null = null;
  /** Carros cujo modelo inteiro já foi montado por alguém ter chegado perto. */
  private readonly montados = new Set<string>();
  private ultimo = 0;
  private relogioRua = 0;
  private readonly alvo = new Vector3();

  static async abrir(fisica: Promise<Jolt>, adiantado: Promise<Adiantado>, app: HTMLElement, avisar: Avisar): Promise<JogoReal> {
    const vindo = Promise.all([fisica, adiantado]);
    const video = new Video(app);
    Noite.ensinar();
    const cena = new Scene();
    cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
    cena.environment = criarAmbiente(video.r);
    cena.environmentIntensity = 0.75;
    const ceu = criarCeu();
    cena.add(ceu);
    acompanhar(cena);
    const sol = criarSol(cena);
    const luz = new LuzDoDia(cena, sol.luz, ceu);
    await avisar(0.2, 'Abrindo o mapa da cidade');
    // enquanto a física e o mapa baixam o processador está livre: o carro dele e, no que sobrar, os do trânsito
    const montado = montarCarro(await carregarCarro(lerOpcoes().carro));
    let baixando = true;
    void montarLeves(() => baixando).catch(() => undefined);
    const [J, { indice, gerador, mapas, comeco, onde: { x, z, rumo } }] = await vindo.finally(() => (baixando = false));
    const { ficha, modelo } = montado;
    vestir(montado, lerVisuais()[ficha.id]);
    const passeio = new Passeio(J, ficha, lerAjustes(), lerOpcoes().caixa, centrosDosEspelhos(modelo));
    modelo.definirPlaca?.(passeio.dele.identidade.placa);
    await avisar(0.55, 'Levantando a cidade');
    // as fotos do chão e das construções entram conforme chegam: quem volta já as tem, e quem chega agora vê cores lisas por um instante
    const materiais = criarMateriaisReais();
    let fotos: Promise<unknown> = Promise.resolve();
    // as construções usam o material de camadas do cenário, o mesmo das casas da rua de bairro
    const texturas = await new Promise<Texturas>((ok, nao) => (fotos = carregarTexturas(video.r, () => undefined, 0.6, async (t) => ok(t)).catch(nao)));
    const unicos = materiaisDaMalha(texturas);
    vestirJuntos(materiais);
    vestirChao(materiais, texturas);
    const colados = criarMateriaisMarcos();
    const vistas = new VariasVistas(cena, materiais, unicos);
    const cidade = new Cidade(indice, gerador, materiais, unicos, colados, passeio.mundo);
    if (comeco?.dia) cidade.passarHora(comeco.dia.minutos);
    cidade.entrarNa(cena);
    const noite = new Noite(cena, cidade, passeio.quebra);
    luz.aoEscurecer = (quanto) => noite.escurecer(quanto);
    cena.add(modelo.grupo);
    const { restaurante, casa: loteDaCasa } = mapas.lotes;
    // só depois da cidade: o chão do lote entra por cima do dela
    const lote = restaurante ? new Lote(new RestauranteNaCidade(mapas, restaurante), cena, passeio.mundo, unicos) : null;
    // o que se derruba nas calçadas e no lote: perto de quem joga tem corpo, longe é só desenho
    if (lote) {
      passeio.chaoDe = lote.chaoDe(passeio.chaoDe);
      assentarSalao(lote.casa.lugar);
      cidade.lojas.fixas('restaurante', luzesDoRestaurante(lote.casa.lugar, lote.casa.frente));
    }
    const casa = loteDaCasa ? new CasaNoJogo(loteDaCasa, mapas.lotes, cena, passeio, unicos, lote?.lampadas ?? null) : null;
    if (casa) cidade.lojas.fixas('casa', casa.casas.flatMap((c) => luzesDaCasa(c.lugar, c.planta)));
    const soltas = (cidade.soltas = new RuaQueQuebra(passeio.mundo, passeio.quebra, unicos, (px, pz) => (lote?.casa.dentro(px, pz) ? lote.casa.mapa.altura(px, pz, passeio.dele.objeto.pos[1] + 0.3) : (casa?.altura(px, pz, passeio.dele.objeto.pos[1]) ?? null))));
    if (lote) soltas.quebrados.registrar(lote.montado);
    cena.add(soltas.quebrados.grupo);
    // os carros parados viram carro de verdade perto do jogador, e só onde o chão do bloco já está firme
    cidade.estacionados = passeio.estacionados;
    passeio.firme = (px, pz) => cidade.firmeEm(px, pz);
    passeio.estacionados.aoVirar = (id, lugar) => cidade.virar(id, lugar);
    await cidade.esperar(x, z, DE_CASA);
    // o lugar salvo vale onde quer que ele tenha estacionado; só quando cairia dentro de um prédio (a cidade mudou) ou
    // não há chão embaixo é que o carro nasce na faixa livre mais perto
    const parados = cidade.paradosPerto(x, z, 90).map(carroNoLugar);
    const lugar = lugarDoCarro(mapas, parados, { x, z, rumo });
    if (lugar.mudou) await cidade.esperar(lugar.x, lugar.z, DE_CASA);
    if (!passeio.colocar(lugar.x, lugar.z, lugar.rumo, comeco && !lugar.mudou ? topo(comeco.carro) : undefined)) {
      const novo = lugarNovoDoCarro(mapas, parados, { x, z, rumo });
      if (novo) {
        await cidade.esperar(novo.x, novo.z, DE_CASA);
        passeio.colocar(novo.x, novo.z, novo.rumo);
      }
    }
    await avisar(0.8, 'Aquecendo a placa de vídeo');
    const jogo = new JogoReal(app, video, cena, vistas, sol, luz, cidade, lote, soltas, passeio, modelo, new Retrovisores(modelo, ficha), indice, mapas, casa, noite);
    for (let t = 0; t < 1; t += PASSO) passeio.passo(jogo.entrada.comando(0, PASSO));
    await fotos;
    // enquanto a placa de vídeo compila, o processador espera: é a hora de abrir a de som
    setTimeout(() => jogo.som.preparar());
    let compilando = true;
    void montarLeves(() => compilando).catch(() => undefined);
    await jogo.aquecer(avisar).finally(() => (compilando = false));
    if (comeco?.pe) await jogo.descerEm(comeco.pe);
    jogo.dia = comeco?.dia ?? null;
    jogo.abertura = performance.now();
    return jogo;
  }

  private constructor(
    private readonly app: HTMLElement, readonly video: Video, readonly cena: Scene, private readonly vistas: VariasVistas, private readonly sol: Sol, readonly luz: LuzDoDia, readonly cidade: Cidade,
    /** O restaurante e o estacionamento dele. */
    readonly lote: Lote | null, readonly soltas: RuaQueQuebra, readonly passeio: Passeio, public modelo: ModeloCarro, private espelhos: Retrovisores, readonly indice: Indice,
    /** O que se sabe da cidade em volta de quem joga: a janela anda com ele. */
    readonly consulta: ConsultaCidade,
    /** A casa do personagem, em que se entra. Nula se a cidade não tem o lote dela. */
    readonly casa: CasaNoJogo | null,
    /** Os postes e as outras luzes da rua. */
    readonly noite: Noite,
  ) {
    this.meioDia = { sol: sol.luz.intensity, cor: sol.luz.color.clone(), ambiente: cena.environmentIntensity };
    this.entrada = new Entrada(video.r.domElement, this.ajustes, this.opcoes);
    this.entrada.usarVolante(passeio.carro.geometria.volanteMaximo, passeio.ficha);
    this.entrada.aoAgir = (a) => this.agir(a);
    this.entrada.podePrender = () => this.tela === 'jogando' && !this.historia?.celular.aberto;
    this.entrada.aoArrastar = (dx, dy) => (this.aPe.fora && !this.junto?.sentado ? this.aPe.camera : this.cameras).arrastar(dx, dy);
    this.aPe = new APe(cena, new Multidao({ passeios: [], travessias: [] }, new Estorvos([]), 1), (t, tipo) => this.hud.avisar(t, tipo ?? '', 2.4));
    this.aPe.assumir(this.bordo);
    this.aPe.aoTrocar = (fora) => this.trocarDeLugar(fora);
    this.aPe.aoEscolher = (c) => {
      this.passarPara(c);
      this.repararNosCarros();
      this.hud.avisar(`${c.carro.ficha.nome}, placa ${c.identidade.placa}`, '', 2.4);
    };
    this.atendimento = new Atendimento(cena, () => this.bordo);
    cena.add(this.naRua.grupo);
    passeio.aoTirar = (c) => this.naRua.tirar(c);
    this.entrada.ativo = true;
    this.medidor = new Medidor(video.r.getContext() as WebGL2RenderingContext);
    this.loteNoMapa = lote && new LoteNoMapa(lote.casa, () => passeio.frota.carros);
    this.minimapa = this.novoMapa(passeio.ficha);
    const pisos = criarPisoEm(() => cidade.plantas());
    passeio.pisoEm = lote?.pisoEm(pisos.pisoEm) ?? pisos.pisoEm;
    cidade.aoMudar = pisos.limpar;
    this.cameras.ficha = passeio.ficha;
    // a câmera pergunta à física onde está o chão; prédio ainda não segura a câmera
    this.cameras.chao = (cx, cz) => passeio.mundo.alturaAbaixo(cx, (this.junto?.levando ?? this.modelo).grupo.position.y + 40, cz, 120) ?? -1e3;
    this.cameras.inclinacao = () => 0;
    this.cameras.paredes = [];
    lote?.porCameras(this.cameras, () => this.modelo.grupo.position.y);
    casa?.ligar(this);
    this.interiores = new InterioresNoJogo(this, lote?.lampadas ?? null);
    this.cameras.trocar('atras');
    this.hud.raiz.classList.add('real');
    this.hud.usarAjuda('normal');
    this.hud.porMapas(this.minimapa);
    this.hud.painel.usarCarro(passeio.ficha.id, modelo);
    this.cameraRe.usarCarro(modelo, passeio.ficha);
    this.hud.raiz.append(this.cameraRe.raiz, this.relogio.raiz, this.rua, el('div', { class: 'creditoMapa' }, '© colaboradores do OpenStreetMap · Microsoft · Copernicus · IBGE'));
    this.hud.raiz.hidden = false;
    this.pausa = this.criarPausa();
    this.turno = lote && new TurnoNaCidade(this, lote);
    this.cuidado = new Cuidado(this.lugar);
    this.cuidado.receber();
    this.app.append(this.hud.raiz, this.pausa, ...this.cuidado.telas, this.teclas.raiz, this.cortina.raiz);
    this.som.ligado = this.opcoes.som;
    this.estalo.ligar(passeio.frota, () => passeio.dele, () => this.cameras.camera);
    passeio.quebra.ouvir((i) => this.som.impacto(i, this.cameras.camera.position.distanceTo(this.alvo.fromArray(i.onde))));
    passeio.setas.aoBater = (acendeu) => this.som.rele(acendeu, this.cameras.nome === 'motorista');
    addEventListener('pointerdown', () => this.som.iniciar(), { once: true });
    addEventListener('keydown', () => this.som.iniciar(), { once: true });
    document.addEventListener('visibilitychange', () => document.hidden && !this.entrada.imposto && this.pausar(true));
    addEventListener('beforeunload', (e) => {
      // Ctrl desce marcha: sem isto, Ctrl+W fecharia a aba no meio da rua
      if (this.tela === 'jogando' && passeio.dirigindo && passeio.cambio.modo === 'manual' && !this.entrada.imposto) e.preventDefault();
    });
  }

  /** Começa a pé, com o carro parado onde estiver. */
  private async descerEm(onde: Pose): Promise<void> {
    const { mundo, cambio } = this.passeio;
    // ele pode ter largado o carro longe
    await this.cidade.esperar(onde.x, onde.z, DE_CASA);
    // e o lugar em que ficou de pé pode estar agora dentro de uma parede ou de um carro parado
    const livre = lugarDaPessoa(this.consulta, this.cidade.paradosPerto(onde.x, onde.z, 30).map(carroNoLugar), onde);
    const { x, z, rumo } = livre;
    const y = mundo.alturaAbaixo(x, livre.mudou ? 600 : topo(onde), z, 800);
    if (y === null) return;
    cambio.estacionar();
    this.entrada.puxarFreio();
    // o carro fica como as mãos o deixaram no último passo
    this.passeio.passo(this.entrada.largado());
    this.aPe.comecar({ x, z, rumo }, y);
  }

  private novoMapa(ficha: FichaCarro): MinimapaReal {
    const m = new MinimapaReal(ficha);
    m.lote = this.loteNoMapa;
    return m;
  }

  /** Começou ou acabou o turno no restaurante: o painel e o quadro de chaves entram na tela ou saem dela. */
  porExpediente(e: Expediente | null): void {
    this.expediente = e;
    this.hud.porTurno(e?.painel ?? null);
    if (e) this.app.insertBefore(e.quadro.raiz, this.teclas.raiz);
    else if (this.loteNoMapa) this.loteNoMapa.turno = null;
  }

  /** A cidade e os morros além dos blocos carregados, também depois do menu: até lá a neblina curta esconde a beirada. */
  private async abrirHorizonte(): Promise<void> {
    const p = await Paisagem.abrir(new URL('cidade/', document.baseURI).href, this.indice, respirar);
    const { r } = this.video;
    await aquecer({ r, passadas: this.passadas().slice(0, 1), so: p.grupo, quadros: [] }, respirar);
    r.initTexture(p.mapa);
    await respirar();
    const { camera } = this.cameras;
    camera.far = ALCANCE_DA_CAMERA;
    camera.updateProjectionMatrix();
    this.paisagem = p;
    p.ligar(this.cena, this.sol.luz, this.meioDia);
  }

  /**
   * Trânsito, ônibus, faróis e gente a pé são montados aos pedaços, já com o menu na tela: a abertura não espera por eles,
   * nem o botão de jogar. Quem clicar antes de acabar sai dirigindo, e a rua se enche em volta dele.
   */
  private async povoar(): Promise<void> {
    const { pos: [x, , z] } = this.passeio.foto();
    const vida = await Vida.abrir(this.consulta, this.som, { x, z }, respirar, () => this.tela === 'jogando');
    // os quadros dos espelhos são outra cena, que não tem rua
    const passadas = this.passadas().filter((p) => p.cena === this.cena);
    await aquecer({ r: this.video.r, passadas, so: vida.grupo, quadros: [] }, respirar);
    await estrear(this.cena, vida.grupo, respirar);
    // com o menu do começo na tela, a rua ainda pode aparecer cheia; sem menu, é como se fosse
    vida.nuncaVista = !this.porCima || this.cameras.nome === 'vitrine';
    this.usarVida(vida);
  }

  private usarVida(vida: Vida): void {
    this.vida = vida;
    vida.acender(this.noite.carros);
    const { terreo } = vida;
    vida.terreo = (x, z) => this.lote?.terreo(x, z) ?? this.casa?.terreo(x, z) ?? terreo(x, z);
    vida.usarMundo(this.passeio.mundo, (x, z) => this.passeio.pisoEm(x, z));
    const { cidade, passeio } = this;
    vida.usarRua(() => cidade.portas, () => cidade.gente, {
      ha: (id) => cidade.temParado(id) && !passeio.estacionados.mexeram(id),
      levar: (id) => passeio.estacionados.levar(id),
      devolver: (id) => passeio.estacionados.devolver(id),
      parado: (id) => (passeio.estacionados.mexeram(id) ? null : cidade.parado(id)),
    });
    cidade.vagaTomada = (id) => vida.visitas.vagas.tomada(id);
    vida.usarCanteiro(this.soltas);
    this.aPe.multidao = vida.gente.multidao;
  }

  /** Quem dirige e quem anda enxergam o jogador e os carros sem dono ao volante. */
  private viver(dt: number, x: number, z: number): void {
    const { vida, vista, soltas, passeio: { frota, dele, quebra }, aPe: { quem } } = this;
    if (!vida) return;
    vida.minutos = this.dia?.minutos ?? vida.minutos;
    const andando = quem.modo === 'aPe' || quem.modo === 'indo';
    const visto = ({ carro, objeto: { pos, rot } }: CarroDaRua) => carroNaRua(carro.ficha, pos, rumoDe(rot), carro.velocidade);
    // a pé, o carro largado é mais um parado na rua; dos outros, só atrapalha o trânsito quem saiu do lugar
    const estorva = (c: CarroDaRua) => (c === dele ? andando : frota.andou(c) > FORA_DO_LUGAR) && Math.hypot(c.objeto.pos[0] - x, c.objeto.pos[2] - z) < ESTORVA;
    vida.passo(dt, { x, z, aPe: andando ? quem.andante : null, carros: andando ? [] : [{ ...visto(dele), ...this.passeio.luzes }], outros: [...frota.carros.filter(estorva).map(visto), ...(this.junto?.vistos ?? []), ...soltas.caidos.flatMap((forma) => (forma.tipo === 'caixa' ? [{ forma, vx: 0, vz: 0 }] : []))] });
    if ((vista.ha += dt) >= REPARAR && (vista.versao !== frota.versao + quebra.versao || vista.fixos !== vida.fixos)) this.repararNosCarros();
  }

  /** Quem anda fica sabendo o que está parado na rua agora, menos o carro que ele usa. */
  private repararNosCarros(): void {
    const { vida, soltas, passeio: { frota, dele, quebra } } = this;
    if (!vida) return;
    const versao = frota.versao + quebra.versao;
    this.vista = { versao, fixos: vida.fixos, ha: 0 };
    vida.gente.multidao.trocarEstorvos(new Estorvos([...vida.fixos, ...(this.lote?.estorvos ?? []), ...(this.casa?.estorvos ?? []), ...soltas.caidos, ...frota.carros.filter((c) => c !== dele).map(({ objeto }) => noAndar(objeto))]));
  }

  private criarPausa(): HTMLElement {
    const raiz = el('div', { class: 'cobertura', hidden: '' }, el('div', { class: 'menu' },
      el('header', {}, el('h1', {}, 'Pausa'), el('p', { class: 'sub' }, 'Pato Branco (PR), com as ruas e os morros dos mapas abertos. O celular fica no Tab. Tudo fica salvo neste navegador.')),
      el('div', { class: 'fila' }, botao('Continuar', () => this.pausar(false)), botao('Ver as teclas', () => this.trocarPausa(), 'botao leve'), botao('Menu inicial', () => location.assign(location.pathname), 'botao leve')),
      el('p', { class: 'creditos' }, ...[...this.indice.creditos, ...CREDITOS_PESSOAS].flatMap((c) => [c, el('br')]), el('a', { href: './CREDITOS.txt', target: '_blank', rel: 'noopener' }, 'Créditos completos')),
    ));
    return raiz;
  }

  /** O carro da vez, como quem anda, senta e passa pela porta precisa dele. O passeio serve no lugar da missão. */
  get bordo(): CarroDoAtor {
    return { ficha: this.passeio.ficha, modelo: this.modelo, partida: this.passeio as unknown as Partida, pronto: ({ carro: { ficha: { id } } }) => carroDe(id).ficha.id === id };
  }

  /** O que o tanque e os pneus precisam daqui. O carro dos outros gasta, mas não fica guardado como dele. */
  private readonly lugar: Rua = ((jogo: JogoReal) => ({
    get carro() {
      return jogo.passeio.carro;
    },
    get modelo() {
      return jogo.modelo;
    },
    get entrada() {
      return jogo.entrada;
    },
    get de() {
      return doJogador(jogo.passeio.dele) ? 'personagem' as const : 'cliente' as const;
    },
    get aPe() {
      return jogo.aPe.quem.modo === 'aPe' ? jogo.aPe.quem.andante : null;
    },
    descer: () => jogo.porta(),
    paradas: () => jogo.cidade.paradas(),
    esperar: (sim: boolean) => jogo.esperar(sim),
    avisar: (texto: string, tipo: 'ruim' | 'bom' | '', s: number) => jogo.hud.avisar(texto, tipo, s),
  }))(this);

  /** A rua espera com um painel aberto. */
  esperar(sim: boolean): void {
    this.tela = sim ? 'parado' : 'jogando';
    this.entrada.ativo = !sim;
    if (sim) this.entrada.soltar();
    else {
      (document.activeElement as HTMLElement | null)?.blur();
      this.prender();
    }
  }

  pausar(sim: boolean): void {
    if (sim) this.cuidado.fechar();
    this.parar(sim);
    if (this.porCima) this.porCima.pausou(sim);
    else this.pausa.hidden = !sim;
  }

  private trocarPausa(): void {
    this.pausa.hidden = true;
    this.teclas.mostrar(true);
  }

  private parar(sim: boolean): void {
    this.tela = sim ? 'pausado' : 'jogando';
    if (sim) this.pausouEm = performance.now();
    this.entrada.ativo = !sim;
    if (sim) this.entrada.soltar();
    else this.prender();
  }

  /** Cobre a tela, troca no escuro o que for preciso e descobre. O jogo espera. */
  noEscuro(texto: string, trocar: () => void): void {
    if (this.entrada.imposto) return trocar();
    this.parar(true);
    this.naCortina = true;
    this.cortina.passar(texto, trocar, () => {
      this.naCortina = false;
      this.parar(false);
    });
  }

  /** Como `noEscuro`, para o que leva um tempo: a tela só clareia quando `trocar` acaba e a cena nova já foi desenhada. */
  async viajar(texto: string, trocar: () => Promise<void>): Promise<void> {
    this.parar(true);
    this.naCortina = true;
    const parado = this.pausouEm;
    await this.cortina.cobrir(texto);
    try {
      await trocar();
      for (let n = 0; n < 2; n++) await new Promise((r) => requestAnimationFrame(r));
    } finally {
      this.naCortina = false;
      // quem pausou no meio (a página saiu da frente) continua pausado
      await new Promise<void>((pronto) => this.cortina.descobrir(pronto));
      if (this.pausouEm === parado) this.parar(false);
    }
  }

  /** O mapa grande cobre a rua, e o jogo espera. */
  verMapa(sim: boolean): void {
    this.parar(sim);
  }

  private verTeclas(sim: boolean): void {
    this.parar(sim);
    this.teclas.mostrar(sim);
  }

  /** O ponteiro volta para quem anda, para o volante no trackpad e para quem já vinha olhando em volta, a não ser com o celular na mão. */
  private prender(): void {
    if (!this.historia?.celular.aberto) void this.entrada.retomar();
  }

  /** O celular foi aberto (solta o ponteiro, para clicar nele) ou guardado. */
  soltarPonteiro(sim: boolean): void {
    this.soltouEm = performance.now();
    if (sim) this.entrada.soltar();
    else if (this.tela === 'jogando') this.prender();
  }

  /** Desceu ou sentou ao volante: muda o que as teclas e o ponteiro fazem. */
  private trocarDeLugar(fora: boolean): void {
    const { passeio } = this;
    if (fora) passeio.largar();
    else if (!passeio.dirigindo) this.entrada.receber(passeio.assumir());
    this.entrada.aPe = fora;
    this.hud.raiz.classList.toggle('aPe', fora);
    if (!fora) {
      this.cameras.zerar();
      this.hud.painel.ligar();
    }
    if (this.entrada.imposto || this.tela !== 'jogando') return;
    this.prender();
  }

  /** No meio do turno, a pé, o F também chama quem vem chegando, aponta uma vaga ou mostra o quadro de chaves. */
  private get doTurno(): Tecla | null {
    return this.expediente?.tecla(this.aPe.podeEntrar ? this.aPe.alvo : null) ?? null;
  }

  /** O que a tecla F faz agora e, no turno, de quem é o carro. */
  private darDica(jogando: boolean): void {
    const { aPe: { quem, alvo, dica }, hud } = this;
    if (!jogando) return hud.dica.mostrar(null);
    const { doTurno } = this;
    if (doTurno) return hud.dica.mostrar(doTurno.dica);
    const outra = this.junto?.dica ?? this.cuidado.dica ?? this.casa?.dica ?? this.interiores.dica ?? this.historia?.rotina.dica;
    // de dentro de um prédio não se entra no carro do outro lado da parede
    if (outra || this.interiores.dentro) return hud.dica.mostrar(outra || null);
    const rotulo = quem.modo === 'aPe' && alvo && dica ? this.expediente?.rotulo(alvo) : null;
    hud.dica.mostrar(rotulo ? 'entrar no carro' : dica, rotulo ?? null);
  }

  /** Tecla F: desce ou entra no carro mais perto, de quem quer que ele seja. */
  private porta(): void {
    const { aPe, doTurno } = this;
    if (doTurno) return doTurno.fazer();
    if (this.junto?.porta()) return;
    // a mão vai até a porta ou o portão que se abre
    if (this.casa?.agir() || this.interiores.agir()) return void (aPe.quem.aPe && aPe.quem.fazer('porta'));
    if (this.historia?.rotina.agir() || this.interiores.dentro) return;
    const desceu = !aPe.fora && aPe.quem.podeDescer;
    aPe.porta(this.cameras.camera, this.cameras.nome === 'motorista');
    if (!desceu) return;
    this.passeio.cambio.estacionar();
    if (this.passeio.cambio.modo === 'manual') this.entrada.puxarFreio();
  }

  /** Pula para perto de um amigo, como o "Ir agora" do mapa. Nulo: foi. */
  irAte(onde: { x: number; z: number; nome: string }): string | null {
    return this.mapa ? this.mapa.irAte(onde) : 'O mapa ainda está abrindo';
  }

  /** A pé, vai entrar num carro que não é o último em que esteve. Quem estava nele fica onde está. */
  passarPara(c: CarroDaRua): void {
    this.trocarDeCarro(c.carro.ficha, () => this.passeio.escolher(c));
  }

  /** Cor, roda e placa: do jogador no carro dele, e do dono nos outros. Vale também depois de mexer na garagem. */
  vestir(): void {
    const { frota, dele } = this.passeio;
    const meu = frota.carros.find(doJogador);
    if (meu) this.naRua.refazer(meu);
    vestir(montarCarro(carroDe(dele.carro.ficha.id)), visualNaRua(dele, lerVisuais()));
    this.modelo.definirPlaca?.(dele.identidade.placa);
  }

  /** O jogador fica com outro carro deste mundo: `trocar` faz a física, e aqui trocam o desenho, os espelhos e quem lê as medidas do carro. */
  trocarDeCarro(ficha: FichaCarro, trocar: (retrovisores: V3[]) => void): void {
    const montado = montarCarro(carroDe(ficha.id));
    this.cena.remove(this.modelo.grupo);
    this.espelhos.destruir();
    this.modelo = montado.modelo;
    this.espelhos = new Retrovisores(this.modelo, ficha);
    this.cuidado.guardar();
    this.aPe.quem.largar();
    trocar(centrosDosEspelhos(this.modelo));
    this.cuidado.receber();
    this.cena.add(this.modelo.grupo);
    this.vestir();
    posicionar(this.modelo, this.passeio.foto(), 0);
    this.aPe.assumir(this.bordo);
    this.entrada.usarVolante(this.passeio.carro.geometria.volanteMaximo, this.passeio.ficha);
    const { marcas } = this.minimapa;
    this.minimapa = this.novoMapa(ficha);
    this.minimapa.marcas = marcas;
    this.hud.porMapas(this.minimapa);
    this.hud.painel.usarCarro(ficha.id, this.modelo);
    this.cameraRe.usarCarro(this.modelo, ficha);
    this.cameras.ficha = ficha;
    this.cameras.zerar();
    this.historia?.trocouDeCarro();
  }

  private agir(a: Acao): void {
    if (this.mapa?.agir(a)) return;
    const { expediente } = this;
    if (expediente?.quadro.aberto && (a === 'chaves' || a === 'porta' || a === 'pausar')) return expediente.fecharChaves();
    if (this.porCima?.agir(a) || this.cuidado.agir(a, this.tela === 'jogando')) return;
    const agora = performance.now();
    // Esc com o ponteiro preso chega duas vezes: soltou o ponteiro e apertou a tecla
    if (this.teclas.aberta) return void ((a === 'teclas' || (a === 'pausar' && agora - this.pausouEm > 250)) && this.verTeclas(false));
    if (a === 'pausar') {
      if (this.tela === 'pausado') return void (agora - this.pausouEm > 250 && this.pausar(false));
      // o ponteiro foi solto pelo celular, e não pelo jogador
      if (agora - this.soltouEm < 250) return;
      return this.historia?.celular.aberto ? this.historia.celular.alternar(false) : this.pausar(true);
    }
    if (a === 'som') {
      this.som.ligado = this.opcoes.som = !this.opcoes.som;
      salvarOpcoes(this.opcoes);
      return this.hud.avisar(this.opcoes.som ? 'Som ligado' : 'Som desligado');
    }
    if (this.tela !== 'jogando') return;
    if (a === 'teclas') return this.verTeclas(true);
    if (a === 'mapa') return this.hud.avisar('O mapa ainda está abrindo');
    if (a === 'porta') return this.porta();
    if (a === 'chaves') return expediente?.alternarChaves();
    // a pé, as teclas do carro não fazem nada
    if (this.aPe.fora) return void (a === 'camera' && this.junto?.sentado && this.cameras.proxima());
    const { cambio, carro, setas } = this.passeio;
    const v = carro.velocidade;
    if (a === 'setaEsquerda') setas.alternar('esquerda');
    else if (a === 'setaDireita') setas.alternar('direita');
    else if (a === 'alerta') setas.alternarAlerta();
    else if (a === 'luzAlta') this.hud.avisar(this.luz.trocarFacho());
    else if (a === 'camera') this.cameras.proxima();
    else if (a === 'espelhos') this.passeio.frota.abrirEspelhos(this.passeio.dele) || this.hud.avisar(trocarEspelhos(this.opcoes, this.cameras.nome === 'motorista'));
    else if (a === 'recomecar') {
      // desvira o carro onde ele está
      const f = this.passeio.foto();
      const [x, y, z] = f.pos;
      this.passeio.colocar(x, z, rumoDe(f.rot), this.lote?.casa.dentro(x, z) || this.casa?.em(x, z) ? y + NO_ANDAR : undefined);
    } else if (a === 're') {
      if (cambio.alternarRe(v)) this.entrada.tirarPe();
      else this.hud.avisar('Pare o carro para engatar a ré');
    } else if (a === 'subir' || a === 'descer') {
      if (cambio.modo === 'automatico') return;
      if (!cambio.trocar(a === 'subir' ? 1 : -1, v) && cambio.marcha === 'N') this.hud.avisar('Pare o carro para engatar a ré');
    } else if (a === 'neutro') cambio.marcha = 'N';
  }

  /** A tela e os retrovisores: em cada um o mesmo material é outro shader. */
  private passadas() {
    return [{ cena: this.cena, camera: this.cameras.camera, alvo: null }, ...this.espelhos.passadas(this.cena)];
  }

  /** Algo que ainda vai aparecer na rua, escondido até lá, fica pronto na placa com o jogo já andando. */
  async aprontar(so: Object3D): Promise<void> {
    await aquecer({ r: this.video.r, passadas: this.passadas().filter((p) => p.cena === this.cena), so, quadros: [] }, respirar);
    so.visible = true;
    await estrear(this.cena, so, respirar);
    so.visible = false;
  }

  private async aquecer(avisar: Avisar): Promise<void> {
    const vista = (n: NomeCamera) => () => {
      this.cameras.trocar(n);
      this.quadro(0);
    };
    this.soltas.ensaiar(true);
    this.noite.ensaiar(true);
    await aquecer({ r: this.video.r, passadas: this.passadas(), quadros: [vista('motorista'), vista('cima'), vista('atras')] }, (p, t) => avisar(0.8 + p * 0.2, t));
    this.soltas.ensaiar(false);
    this.noite.ensaiar(false);
    this.cameras.trocar('atras');
  }

  /** Um quadro. `dt` vem de fora para os testes poderem andar mais rápido que o relógio. */
  quadro(dt: number, desenhar = true): void {
    if (desenhar && this.porCima?.quadro(dt)) return;
    const p = this.passeio;
    // com o mapa grande aberto a rua não é desenhada, e o motor se cala
    const noMapa = desenhar && !!this.mapa?.quadro(dt);
    // em sala a rua é de todos: ela não espera quem parou, e o carro dele freia
    const segue = this.junto !== null && !this.naCortina && this.cameras.nome !== 'vitrine';
    if (noMapa && !segue) return this.som.atualizar(p as unknown as Partida, false, false);
    const { aPe, historia } = this;
    const jogando = this.tela === 'jogando';
    const anda = jogando || segue;
    if (jogando) {
      p.avancar(dt, () => (aPe.fora ? this.entrada.largado() : aPe.quem.pedais(this.entrada.comando(p.carro.velocidade, PASSO) as ComandoCompleto)));
      if (aPe.parouParaDescer) this.porta();
      aPe.passo(dt, this.entrada.andar());
      this.casa?.passo(dt);
      this.interiores.passo(dt);
      historia?.passo(dt);
      this.turno?.passo(dt);
    } else if (segue) p.avancar(dt, () => (aPe.fora ? this.entrada.largado() : freando(p.carro.velocidade, this.entrada.largado())));
    const foto = p.foto();
    const { fora } = aPe;
    const [x, z] = fora ? [aPe.quem.x, aPe.quem.z] : [foto.pos[0], foto.pos[2]];
    const perto = this.indoPara ?? { x, z };
    if (this.dia) {
      this.cidade.passarHora(this.dia.minutos);
      acertarRelogio(this.dia.minutos);
    }
    this.cidade.atualizar(perto.x, perto.z);
    this.soltas.atualizar(anda ? dt : 0, p.entrePassos);
    this.paisagem?.seguir(perto.x, perto.z, this.cidade.temVista);
    p.estacionados.seguir(x, z);
    this.naRua.atualizar(p.frota.carros, p.dele, (c) => p.foto(c));
    if (anda) this.viver(dt, x, z);
    const volante = p.carro.pedais.volante * p.carro.geometria.volanteMaximo;
    // o painel, o som e as luzes só leem o que o passeio tem em comum com uma missão
    const comoMissao = p as unknown as Partida;
    posicionar(this.modelo, foto, volante);
    this.luz.seguir(this.modelo.grupo, p.ficha.comprimento);
    acenderLuzes(this.modelo, comoMissao, dt);
    this.cuidado.quadro(dt, jogando);
    this.som.atualizar(comoMissao, jogando, this.cameras.nome === 'motorista' && !fora);
    const buzina = jogando && !fora && this.entrada.tecla('KeyU');
    this.buzina.tocar(buzina ? 0.4 : 0, 0);
    this.junto?.buzinar(buzina);
    this.junto?.quadro(dt, jogando, x, z, anda);
    if (noMapa) return this.som.atualizar(comoMissao, false, false);
    if (!desenhar) return;
    moverPainel(this.modelo, comoMissao);
    const tecla = (...c: string[]) => jogando && !fora && this.entrada.tecla(...c);
    const olhar = { esquerda: tecla('KeyZ'), direita: tecla('KeyX'), tras: tecla('KeyV') };
    const { camera } = this.cameras;
    const dosOlhos = this.cameras.nome === 'motorista';
    this.cameras.balanco.sentir(p.carro, this.opcoes.balanco, dt);
    // na vitrine do menu a câmera é a do carro, mesmo com ele de pé na calçada
    if (this.cameras.nome === 'vitrine' || !(this.junto?.enquadrar(dt) || aPe.enquadrar(camera, dt, dosOlhos))) this.cameras.atualizar(this.modelo, p.carro.velocidade, olhar, this.ajustes, { re: p.cambio.marcha === 'R', lado: 0, vao: 9 }, dt);
    aPe.suavizar(camera, dt);
    // no menu do começo e com um painel aberto a rua se vê: quem está de pé nela respira. Só a pausa no meio do jogo congela tudo
    const esperando = this.tela === 'parado' || (this.tela === 'pausado' && this.cameras.nome === 'vitrine');
    aPe.desenhar(jogando || esperando ? dt : 0, dosOlhos, esperando);
    this.vida?.gente.esperar(esperando ? dt : 0);
    if (this.tela !== 'pausado') this.atendimento.atualizar(dt, this.cidade.paradas(), fora ? aPe.quem.andante : null, this.tela === 'parado');
    this.atendimento.desenhar(dt);
    historia?.desenhar(jogando ? dt : 0);
    this.vida?.desenhar(anda ? dt : 0, camera, p.entrePassos);
    acenderRua(this.modelo, p.ficha, this.noite.carros);
    this.noite.sentar(dosOlhos && !fora ? this.modelo : null, p.ficha);
    this.noite.quadro(this.video.r, camera, this.dia?.minutos ?? 0);
    // chegando a pé perto de um carro da rua, o modelo inteiro dele é montado antes de a porta abrir
    if (this.aPe.quem.modo === 'aPe') {
      const perto = p.frota.perto(x, z, 6);
      const id = perto && perto !== p.dele ? perto.carro.ficha.id : null;
      if (id && !this.montados.has(id) && carroDe(id).ficha.id === id) {
        this.montados.add(id);
        setTimeout(() => montarCarro(carroDe(id)), 0);
      }
    }
    const dentro = dosOlhos && !fora;
    this.hud.atualizar(comoMissao, volante, this.entrada.pe, dentro);
    if (jogando && !fora) this.licaoOlhar.olhar(this.entrada, !this.hud.avisando, dt);
    this.relogio.mostrar(this.dia);
    this.darDica(jogando);
    if (jogando && fora && !this.hud.avisando && !this.entrada.preso && !this.entrada.imposto && !historia?.celular.aberto && !this.porCima?.tapado) this.hud.avisar(CLIQUE_PARA_OLHAR, '', 0.2);
    const carro = { x: foto.pos[0], z: foto.pos[2], rumo: rumoDe(foto.rot) };
    this.hud.painel.avisarContramao(!fora && this.contramao.olhar(this.consulta, carro.x, carro.z, carro.rumo, jogando ? p.carro.velocidade : 0, dt));
    if (this.loteNoMapa) this.loteNoMapa.turno = this.expediente?.noMapa ?? null;
    this.minimapa.amigos = this.junto?.noMapa ?? [];
    this.minimapa.atualizar(this.cidade.plantas(), x, z, fora ? (this.junto?.rumo ?? aPe.camera.rumo) : carro.rumo, fora ? 0 : p.carro.velocidade, dt, fora ? carro : undefined, this.cidade.paradas(), p.carro.nivel < RESERVA, fora ? aPe.quem.pe[1] : foto.pos[1], p.dele);
    this.relogioRua -= dt;
    if (this.relogioRua <= 0) {
      this.relogioRua = 0.4;
      this.consulta.seguir(x, z);
      const rua = ruaEm(this.cidade.plantas(), x, z)?.nome ?? '';
      const numero = historia?.cidade.enderecos.altura(rua, x, z);
      const nome = numero ? `${rua}, ${numero}` : rua;
      if (nome !== this.nomeRua) {
        this.nomeRua = nome;
        this.rua.replaceChildren(nome || 'Rua sem nome no mapa');
        this.rua.hidden = false;
      }
    }
    this.hud.raiz.classList.toggle('olhando', olhar.esquerda || olhar.direita || olhar.tras);
    const { r, largura, altura } = this.video;
    this.cameras.usarTela(largura, altura, fora);
    if (this.vida || this.junto) this.hud.baloes.atualizar([...(this.vida?.falantes() ?? []), ...this.interiores.falantes(), ...(this.junto?.falantes ?? [])], camera, largura, altura);
    this.junto?.escrever(camera, largura, altura);
    r.info.reset();
    const quem = fora ? aPe.quem.corpo.malha.getWorldPosition(this.alvo) : this.modelo.grupo.position;
    this.sol.seguir(quem);
    this.casa?.desenhar(x, z);
    this.interiores.desenhar(jogando ? dt : 0);
    this.lote?.seguir(quem);
    const re = this.cameraRe.ligar(jogando && !fora && p.cambio.marcha === 'R' && queremCameraRe(this.opcoes));
    const vez = this.rodizio.vez(fora ? aPe.quem.andante.rapidez : p.carro.velocidade, re);
    r.shadowMap.needsUpdate = vez.sombra;
    const naTela = jogando && !fora ? espelhosNaTela(this.opcoes, dentro) : null;
    this.hud.raiz.classList.toggle('semEspelhos', !naTela);
    this.espelhos.engatar(p.cambio.marcha === 'R', this.opcoes.espelhoBaixa, dt);
    this.vistas.desenhar(() => {
      this.cameraRe.filmar(r, this.cena, this.modelo, vez.re);
      if (naTela || dentro) this.espelhos.desenhar(r, this.cena, this.modelo, vez.espelhos);
    }, () => {
      if (this.cameras.nome === 'cima' && !fora) this.lote?.destelhar();
      if (this.cameras.nome === 'vitrine') this.emVolta.desenhar(r, this.cena, camera);
      r.render(this.cena, camera);
    });
    if (naTela) this.espelhos.desenharNaTela(r, largura, altura, naTela, this.porCima?.tapado ?? 0, this.cameras.acimaDoEspelho, this.hud.livreEsquerda);
    this.cameraRe.mostrar(r, largura, altura, foto);
  }

  /** Busca as missões depois da abertura: o carro não espera por elas. */
  async contarHistoria(): Promise<void> {
    const [{ Historia }, { MapaNaCidade }] = await Promise.all([import('../historia/ligacao'), import('./mapa-na-cidade')]);
    this.historia = await Historia.abrir(this);
    this.mapa = new MapaNaCidade(this, this.historia);
    for (const _ of this.noite.aoLonge.espalhar(this.historia.cidade.ruas.pecas.map((q) => q.via))) await respirar();
  }

  iniciar(): void {
    this.contarHistoria().catch((erro) => console.error('As missões não abriram', erro));
    // o horizonte primeiro, que já aparece atrás do menu; sem ele a rua se povoa do mesmo jeito
    void this.abrirHorizonte().catch((erro) => console.warn('Sem o horizonte', erro)).then(() => this.povoar()).catch((erro) => console.error('A rua ficou vazia', erro))
      .then(() => this.interiores.preparar()).catch((erro) => console.error('Os interiores não abriram', erro));
    this.video.resolucao.descansar();
    this.video.r.setAnimationLoop((agora) => {
      const passou = this.ultimo ? (agora - this.ultimo) / 1000 : 1 / 60;
      this.ultimo = agora;
      this.medidor.comecar(agora);
      this.quadro(Math.min(0.1, passou));
      this.medidor.terminar();
      this.video.regular(passou, this.medidor.gpuMs);
    });
  }
}

/** Porta de teste do modo cidade, com os mesmos nomes da porta das missões no que elas têm em comum. */
export function portaDaCidade(j: JogoReal) {
  return {
    get estado() {
      const p = j.passeio;
      const f = p.foto();
      const { render, memory } = j.video.r.info;
      return {
        tela: j.tela, missao: 'cidade', x: f.pos[0], y: f.pos[1], z: f.pos[2], rumo: rumoDe(f.rot), velocidade: p.carro.velocidade, marcha: p.cambio.marcha,
        tempo: p.tempo, fps: j.medidor.fps, cpuMs: j.medidor.cpuMs, gpuMs: j.medidor.gpuMs, escala: j.video.escala, gpu: j.video.gpu,
        desenhos: render.calls, triangulos: render.triangles, geometrias: memory.geometries, texturas: memory.textures,
        blocos: j.cidade.carregados, carregamento: { ...j.cidade.medidas }, abertura: j.abertura,
        memoria: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null,
        rua: ruaEm(j.cidade.plantas(), f.pos[0], f.pos[2])?.nome ?? '',
        aPe: j.aPe.fora, carro: p.ficha.id, placa: p.dele.identidade.placa, naFisica: p.frota.carros.length, parados: p.estacionados.fisicos,
      };
    },
    comandar(c: Partial<ComandoCompleto> | (() => Partial<ComandoCompleto>) | null) {
      j.entrada.imposto = c === null || typeof c === 'function' ? c : () => c;
    },
    camera: (n: NomeCamera) => j.cameras.trocar(n),
    /** Leva o carro para outro ponto, depois de esperar o chão de lá. */
    async ir(x: number, z: number, rumo: number) {
      j.indoPara = { x, z };
      await j.cidade.esperar(x, z);
      j.passeio.colocar(x, z, rumo);
      j.indoPara = null;
    },
    /** Põe o jogador de pé ao lado da porta do motorista do carro parado mais perto que não é o dele. Devolve o modelo desse carro, ou nulo. */
    pertoDeUmParado(): string | null {
      const p = j.passeio;
      const [x, , z] = p.foto().pos;
      let perto: CarroDaRua | null = null;
      let menor = 60;
      for (const c of p.frota.carros) {
        const o = p.foto(c).pos;
        const d = Math.hypot(o[0] - x, o[2] - z);
        if (c !== p.dele && d < menor) [perto, menor] = [c, d];
      }
      if (!perto) return null;
      const f = p.foto(perto);
      const rumo = rumoDe(f.rot);
      // a esquerda do carro é (cos, -sin) do rumo dele
      const [px, pz] = [f.pos[0] + Math.cos(rumo) * 1.5, f.pos[2] - Math.sin(rumo) * 1.5];
      j.aPe.comecar({ x: px, z: pz, rumo: rumo - Math.PI / 2 }, p.mundo.alturaAbaixo(px, f.pos[1] + 3, pz, 10) ?? f.pos[1]);
      return perto.carro.ficha.id;
    },
    simular(segundos: number) {
      for (let t = 0; t < segundos; t += PASSO) j.quadro(PASSO, false);
    },
    jogo: j,
  };
}
