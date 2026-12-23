import './estilo-real.css';
import { FogExp2, Scene, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from '../cenario/ceu';
import { criarMateriais } from '../cenario/materiais';
import type { Jolt } from '../fisica/jolt';
import { type V3, rumoDe } from '../fisica/matematica';
import { carregarCarro, carroDe } from '../garagem/catalogo';
import { montarCarro, vestir } from '../garagem/modelos';
import { type Visual, lerVisuais } from '../garagem/visual';
import type { Comeco } from '../historia/comeco';
import type { Historia } from '../historia/ligacao';
import { LuzDoDia } from '../historia/luz';
import type { Pose } from '../mapa/vaga';
import { topo } from '../historia/topo';
import { lerAjustes, lerOpcoes, salvarOpcoes } from '../jogo/ajustes';
import { type Acao, Entrada } from '../jogo/entrada';
import { type ComandoCompleto, PASSO, type Partida } from '../jogo/partida';
import { APe } from '../pessoas/a-pe';
import type { CarroDoAtor } from '../pessoas/ator';
import { Multidao } from '../pessoas/mente/multidao';
import { Estorvos } from '../pessoas/mente/plano';
import { Som } from '../som/som';
import { aquecer } from '../tela/aquecer';
import { Cameras, type NomeCamera } from '../tela/cameras';
import type { Avisar } from '../tela/carregando';
import { Cortina } from '../tela/cortina';
import { acenderLuzes, moverPainel, posicionar } from '../tela/carro';
import { botao, el } from '../tela/dom';
import { espelhosNaTela, trocarEspelhos } from '../tela/espelhos-na-tela';
import { Hud } from '../tela/hud';
import { Medidor } from '../tela/medidor';
import { type Dia, RelogioDoDia } from '../tela/relogio-dia';
import { Retrovisores } from '../tela/retrovisores';
import { Rodizio } from '../tela/rodizio';
import { TelaTeclas } from '../tela/teclado';
import { Video } from '../tela/video';
import { Cidade } from './cidade';
import type { Indice } from './formato';
import { Gerador } from './gerador';
import { criarMateriaisReais } from './materiais-reais';
import { MinimapaReal, criarPisoEm, ruaEm } from './minimapa-real';
import { Passeio } from './passeio';

type Tela = 'jogando' | 'pausado';

/** Quem fica por cima da rua no mundo único: o menu, a garagem e os painéis. */
export interface PorCima {
  pausou(sim: boolean): void;
  /** Olha a tecla primeiro. Verdadeiro: já cuidou dela. */
  agir(a: Acao): boolean;
  /** Verdadeiro: desenhou outra coisa no lugar da rua. */
  quadro(dt: number): boolean;
  /** Pontos que um painel aberto tapa na borda direita. */
  readonly tapado: number;
}

/** Os espelhos são medidos com o carro na origem. */
function espelhar(modelo: ModeloCarro): { espelhos: Retrovisores; pontos: V3[] } {
  const { grupo, retrovisores } = modelo;
  grupo.position.set(0, 0, 0);
  grupo.quaternion.identity();
  grupo.updateMatrixWorld(true);
  return { espelhos: new Retrovisores(modelo), pontos: [retrovisores.esquerdo, retrovisores.direito].map((e) => e.getWorldPosition(new Vector3()).toArray()) };
}

/** A cidade real, dirigível: junta o carregamento por blocos, a física, a tela e os comandos. */
export class JogoReal {
  readonly ajustes = lerAjustes();
  readonly opcoes = lerOpcoes();
  readonly cameras = new Cameras();
  readonly som = new Som();
  readonly hud = new Hud();
  readonly entrada: Entrada;
  readonly medidor: Medidor;
  tela: Tela = 'jogando';
  /** Quanto levou da abertura da página até poder dirigir, em milissegundos. */
  abertura = 0;
  /** O personagem do jogador, dentro ou fora do carro. */
  readonly aPe: APe;
  /** O que está parado no caminho de quem anda. Ainda não há gente passeando na cidade. */
  readonly multidao = new Multidao({ passeios: [], travessias: [] }, new Estorvos([]), 1);
  /** As missões e o celular. Chegam pouco depois de o carro já poder andar. */
  historia: Historia | null = null;
  private readonly teclas = new TelaTeclas(() => this.verTeclas(false));
  private pausouEm = 0;
  private soltouEm = -1e3;
  /** Nulo na cidade experimental, que tem a sua pausa. */
  porCima: PorCima | null = null;
  /** Dia, hora e dinheiro na tela. Quem cuida do dia escreve aqui. */
  dia: Dia | null = null;
  private readonly relogio = new RelogioDoDia();
  minimapa: MinimapaReal;
  private readonly rua = el('div', { class: 'ruaAtual' });
  private readonly pausa: HTMLElement;
  private nomeRua = '';
  private readonly cortina = new Cortina();
  /** Para onde o carro vai pular: enquanto o chão de lá não chega, é em volta dali que a cidade se monta. */
  indoPara: { x: number; z: number } | null = null;
  private readonly rodizio = new Rodizio();
  private ultimo = 0;
  private relogioRua = 0;
  private readonly alvo = new Vector3();

  /** `comeco` é de onde a vida do personagem continua. Sem ele, o carro nasce no centro. */
  static async abrir(J: Jolt, app: HTMLElement, avisar: Avisar, comeco: Comeco | null = null): Promise<JogoReal> {
    const base = new URL('cidade/', document.baseURI).href;
    const indice = (await (await fetch(`${base}indice.json`)).json()) as Indice;
    const video = new Video(app);
    const cena = new Scene();
    cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
    cena.environment = criarAmbiente(video.r);
    cena.environmentIntensity = 0.75;
    await avisar(0.1, 'Pintando o asfalto e os muros');
    const materiais = await criarMateriaisReais(criarMateriais());
    const ceu = criarCeu();
    cena.add(ceu);
    const sol = criarSol(cena);
    const luz = new LuzDoDia(cena, sol.luz, ceu);
    await avisar(0.45, 'Montando o carro');
    const opcoes = lerOpcoes();
    const montado = montarCarro(await carregarCarro(opcoes.carro));
    const { ficha, modelo } = montado;
    vestir(montado, lerVisuais()[ficha.id]);
    const { espelhos, pontos } = espelhar(modelo);
    const passeio = new Passeio(J, ficha, lerAjustes(), opcoes.cambio, pontos);
    await avisar(0.55, 'Levantando a cidade');
    const cidade = new Cidade(indice, new Gerador(indice, base), materiais, passeio.mundo);
    cena.add(cidade.grupo, modelo.grupo);
    // ?cidade&x=..&z=..&rumo=.. começa em outro ponto (para testar)
    const consulta = new URLSearchParams(location.search);
    const numero = (nome: 'x' | 'z' | 'rumo') => (consulta.has(nome) ? Number(consulta.get(nome)) : (comeco?.carro ?? indice.partida)[nome]);
    const [x, z, rumo] = [numero('x'), numero('z'), numero('rumo')];
    await cidade.esperar(x, z);
    passeio.colocar(x, z, rumo, comeco ? topo(comeco.carro) : undefined);
    await avisar(0.8, 'Aquecendo a placa de vídeo');
    const jogo = new JogoReal(app, video, cena, sol, luz, cidade, passeio, modelo, espelhos, indice);
    for (let t = 0; t < 1; t += PASSO) passeio.passo(jogo.entrada.comando(0, PASSO));
    await jogo.aquecer(avisar);
    if (comeco?.pe) await jogo.descerEm(comeco.pe);
    jogo.dia = comeco?.dia ?? null;
    jogo.abertura = performance.now();
    return jogo;
  }

  private constructor(
    private readonly app: HTMLElement, readonly video: Video, readonly cena: Scene, private readonly sol: Sol, readonly luz: LuzDoDia, readonly cidade: Cidade,
    readonly passeio: Passeio, public modelo: ModeloCarro, private espelhos: Retrovisores, readonly indice: Indice,
  ) {
    this.entrada = new Entrada(video.r.domElement, this.ajustes, this.opcoes);
    this.entrada.usarVolante(passeio.carro.geometria.volanteMaximo);
    this.entrada.aoAgir = (a) => this.agir(a);
    this.entrada.aoArrastar = (dx, dy) => (this.aPe.fora ? this.aPe.camera : this.cameras).arrastar(dx, dy);
    this.aPe = new APe(cena, this.multidao, (t, tipo) => this.hud.avisar(t, tipo ?? '', 2.4));
    this.aPe.assumir(this.bordo);
    this.aPe.aoTrocar = (fora) => this.trocarDeLugar(fora);
    this.entrada.ativo = true;
    this.medidor = new Medidor(video.r.getContext() as WebGL2RenderingContext);
    this.minimapa = new MinimapaReal(passeio.ficha);
    const pisos = criarPisoEm(() => cidade.plantas());
    passeio.carro.pisoEm = pisos.pisoEm;
    cidade.aoMudar = pisos.limpar;
    this.cameras.ficha = passeio.ficha;
    // a câmera pergunta à física onde está o chão; prédio ainda não segura a câmera
    this.cameras.chao = (cx, cz) => passeio.mundo.alturaAbaixo(cx, this.modelo.grupo.position.y + 40, cz, 120) ?? -1e3;
    this.cameras.inclinacao = () => 0;
    this.cameras.paredes = [];
    this.cameras.trocar('atras');
    this.hud.raiz.classList.add('real');
    this.hud.usarAjuda('normal');
    this.hud.porMapas(this.minimapa);
    this.hud.painel.usarCarro(passeio.ficha.id, modelo);
    this.hud.raiz.append(this.relogio.raiz, this.rua, el('div', { class: 'creditoMapa' }, '© colaboradores do OpenStreetMap · Microsoft · Copernicus'));
    this.hud.raiz.hidden = false;
    this.pausa = this.criarPausa();
    this.app.append(this.hud.raiz, this.pausa, this.teclas.raiz, this.cortina.raiz);
    this.som.ligado = this.opcoes.som;
    passeio.setas.aoBater = (acendeu) => this.som.rele(acendeu, this.cameras.nome === 'motorista');
    addEventListener('pointerdown', () => this.som.iniciar(), { once: true });
    addEventListener('keydown', () => this.som.iniciar(), { once: true });
    document.addEventListener('visibilitychange', () => document.hidden && !this.entrada.imposto && this.pausar(true));
  }

  /** Começa a pé, com o carro parado onde estiver. */
  private async descerEm(onde: Pose): Promise<void> {
    const { mundo, cambio } = this.passeio;
    const { x, z, rumo } = onde;
    // ele pode ter largado o carro longe
    await this.cidade.esperar(x, z);
    const y = mundo.alturaAbaixo(x, topo(onde), z, 800);
    if (y === null) return;
    cambio.estacionar();
    this.entrada.puxarFreio();
    this.aPe.porEm({ x, z, rumo, y });
  }

  private criarPausa(): HTMLElement {
    const raiz = el('div', { class: 'cobertura', hidden: '' }, el('div', { class: 'menu' },
      el('header', {}, el('h1', {}, 'Pausa'), el('p', { class: 'sub' }, 'Pato Branco (PR), com as ruas e os morros dos mapas abertos. O celular fica no Tab. Tudo fica salvo neste navegador.')),
      el('div', { class: 'fila' }, botao('Continuar', () => this.pausar(false)), botao('Ver as teclas', () => this.trocarPausa(), 'botao leve'), botao('Menu inicial', () => location.assign(location.pathname), 'botao leve')),
      el('p', { class: 'creditos' }, ...this.indice.creditos.flatMap((c) => [c, el('br')]), el('a', { href: './CREDITOS.txt', target: '_blank', rel: 'noopener' }, 'Créditos completos')),
    ));
    return raiz;
  }

  /** O carro da vez, como quem anda, senta e passa pela porta precisa dele. O passeio serve no lugar da missão. */
  get bordo(): CarroDoAtor {
    return { ficha: this.passeio.ficha, modelo: this.modelo, partida: this.passeio as unknown as Partida };
  }

  pausar(sim: boolean): void {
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
    this.cortina.passar(texto, trocar, () => this.parar(false));
  }

  private verTeclas(sim: boolean): void {
    this.parar(sim);
    this.teclas.mostrar(sim);
  }

  /** O ponteiro é da câmera de quem anda e do volante no trackpad, a não ser com o celular na mão. */
  private prender(): void {
    if ((this.aPe.fora || this.entrada.peloTrackpad) && !this.historia?.celular.aberto && !this.entrada.imposto) void this.entrada.prender();
  }

  /** O celular foi aberto (solta o ponteiro, para clicar nele) ou guardado. */
  soltarPonteiro(sim: boolean): void {
    this.soltouEm = performance.now();
    if (sim) this.entrada.soltar();
    else if (this.tela === 'jogando') this.prender();
  }

  /** Desceu ou sentou ao volante: muda o que as teclas e o ponteiro fazem. */
  private trocarDeLugar(fora: boolean): void {
    this.entrada.aPe = fora;
    this.hud.raiz.classList.toggle('aPe', fora);
    if (!fora) this.cameras.zerar();
    if (this.entrada.imposto || this.tela !== 'jogando') return;
    if (!fora && !this.entrada.peloTrackpad) this.soltarPonteiro(true);
    else this.prender();
  }

  /** Tecla F: desce, entra no carro dele ou no de outro que esteja mais perto. */
  private porta(): void {
    const { aPe } = this;
    if (this.historia?.rotina.agir()) return;
    const outro = this.historia?.outroCarro;
    if (outro && !this.historia!.assumir(outro.id)) return;
    const desceu = !aPe.fora && aPe.quem.podeDescer;
    aPe.porta(this.cameras.camera, this.cameras.nome === 'motorista');
    if (!desceu) return;
    this.passeio.cambio.estacionar();
    if (this.passeio.cambio.modo === 'manual') this.entrada.puxarFreio();
  }

  /** A pintura que o jogador escolheu para este carro, ou a de fábrica. */
  pinturaDe(id: string): string {
    return lerVisuais()[id]?.cor ?? montarCarro(carroDe(id)).fabrica.cor;
  }

  /** O jogador fica com outro carro deste mundo: `trocar` faz a física, e aqui trocam o desenho, os espelhos e quem lê as medidas do carro. */
  trocarDeCarro(ficha: FichaCarro, visual: Visual, trocar: (retrovisores: V3[]) => void): void {
    const montado = montarCarro(carroDe(ficha.id));
    this.cena.remove(this.modelo.grupo);
    this.espelhos.destruir();
    this.modelo = montado.modelo;
    vestir(montado, visual);
    const { espelhos, pontos } = espelhar(this.modelo);
    this.espelhos = espelhos;
    this.aPe.quem.largar();
    trocar(pontos);
    this.cena.add(this.modelo.grupo);
    posicionar(this.modelo, this.passeio.foto(), 0);
    this.aPe.assumir(this.bordo);
    this.entrada.usarVolante(this.passeio.carro.geometria.volanteMaximo);
    this.minimapa = new MinimapaReal(ficha);
    this.hud.porMapas(this.minimapa);
    this.hud.painel.usarCarro(ficha.id, this.modelo);
    this.cameras.ficha = ficha;
    this.cameras.zerar();
    this.historia?.trocouDeCarro();
  }

  private agir(a: Acao): void {
    if (this.porCima?.agir(a)) return;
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
    if (a === 'porta') return this.porta();
    // a pé, as teclas do carro não fazem nada
    if (this.aPe.fora) return;
    const { cambio, carro, setas } = this.passeio;
    const v = carro.velocidade;
    if (a === 'setaEsquerda') setas.alternar('esquerda');
    else if (a === 'setaDireita') setas.alternar('direita');
    else if (a === 'alerta') setas.alternarAlerta();
    else if (a === 'camera') this.cameras.proxima();
    else if (a === 'espelhos') this.hud.avisar(trocarEspelhos(this.opcoes, this.cameras.nome === 'motorista'));
    else if (a === 'recomecar') {
      // desvira o carro onde ele está
      const f = this.passeio.foto();
      this.passeio.colocar(f.pos[0], f.pos[2], rumoDe(f.rot));
    } else if (a === 're') {
      if (cambio.alternarRe(v)) this.entrada.tirarPe();
      else this.hud.avisar('Pare o carro para engatar a ré');
    } else if (a === 'subir' || a === 'descer') {
      if (cambio.modo === 'automatico') return;
      if (!cambio.trocar(a === 'subir' ? 1 : -1, v) && cambio.marcha === 'N') this.hud.avisar('Pare o carro para engatar a ré');
    } else if (a === 'neutro') cambio.marcha = 'N';
  }

  private async aquecer(avisar: Avisar): Promise<void> {
    const vista = (n: NomeCamera) => () => {
      this.cameras.trocar(n);
      this.quadro(0);
    };
    const passadas = [{ cena: this.cena, camera: this.cameras.camera, alvo: null }, ...this.espelhos.passadas(this.cena)];
    await aquecer({ r: this.video.r, passadas, quadros: [vista('motorista'), vista('cima'), vista('atras')] }, (p, t) => avisar(0.8 + p * 0.2, t));
    this.cameras.trocar('atras');
  }

  /** Um quadro. `dt` vem de fora para os testes poderem andar mais rápido que o relógio. */
  quadro(dt: number, desenhar = true): void {
    if (desenhar && this.porCima?.quadro(dt)) return;
    const p = this.passeio;
    const { aPe, historia } = this;
    const jogando = this.tela === 'jogando';
    if (jogando) {
      p.avancar(dt, () => (aPe.fora ? this.entrada.largado() : aPe.quem.pedais(this.entrada.comando(p.carro.velocidade, PASSO) as ComandoCompleto)));
      if (aPe.parouParaDescer) this.porta();
      aPe.passo(dt, this.entrada.andar());
      historia?.passo(dt);
    }
    const foto = p.foto();
    const { fora } = aPe;
    const [x, z] = fora ? [aPe.quem.x, aPe.quem.z] : [foto.pos[0], foto.pos[2]];
    const perto = this.indoPara ?? { x, z };
    this.cidade.atualizar(perto.x, perto.z);
    const volante = p.carro.pedais.volante * p.carro.geometria.volanteMaximo;
    // o painel, o som e as luzes só leem o que o passeio tem em comum com uma missão
    const comoMissao = p as unknown as Partida;
    posicionar(this.modelo, foto, volante);
    this.luz.seguir(this.modelo.grupo, p.ficha.comprimento);
    acenderLuzes(this.modelo, comoMissao, dt);
    this.som.atualizar(comoMissao, jogando, this.cameras.nome === 'motorista' && !fora);
    if (!desenhar) return;
    moverPainel(this.modelo, comoMissao);
    const tecla = (...c: string[]) => jogando && !fora && this.entrada.tecla(...c);
    const olhar = { esquerda: tecla('KeyZ'), direita: tecla('KeyX'), tras: tecla('KeyV') };
    const { camera } = this.cameras;
    const dosOlhos = this.cameras.nome === 'motorista';
    // na vitrine do menu a câmera é a do carro, mesmo com ele de pé na calçada
    if (this.cameras.nome === 'vitrine' || !aPe.enquadrar(camera, dt, dosOlhos)) this.cameras.atualizar(this.modelo, p.carro.velocidade, olhar, this.ajustes, { re: p.cambio.marcha === 'R', lado: 0, vao: 9 }, dt);
    aPe.suavizar(camera, dt);
    aPe.desenhar(jogando ? dt : 0, dosOlhos);
    historia?.desenhar(jogando ? dt : 0);
    const dentro = dosOlhos && !fora;
    this.hud.atualizar(comoMissao, volante, this.entrada.pe, dentro);
    this.relogio.mostrar(this.dia);
    this.hud.dica.mostrar(jogando ? (historia?.rotina.dica ?? historia?.outroCarro?.dica ?? aPe.dica) : null);
    if (jogando && fora && !this.entrada.preso && !this.entrada.imposto && !historia?.celular.aberto) this.hud.avisar('Clique na rua para prender o ponteiro', '', 0.2);
    const carro = { x: foto.pos[0], z: foto.pos[2], rumo: rumoDe(foto.rot) };
    this.minimapa.atualizar(this.cidade.plantas(), x, z, fora ? aPe.camera.rumo : carro.rumo, fora ? 0 : p.carro.velocidade, dt, fora ? carro : undefined);
    this.relogioRua -= dt;
    if (this.relogioRua <= 0) {
      this.relogioRua = 0.4;
      const nome = ruaEm(this.cidade.plantas(), x, z)?.nome ?? '';
      if (nome !== this.nomeRua) {
        this.nomeRua = nome;
        this.rua.replaceChildren(nome || 'Rua sem nome no mapa');
        this.rua.hidden = false;
      }
    }
    this.hud.raiz.classList.toggle('olhando', olhar.esquerda || olhar.direita || olhar.tras);
    const { r, largura, altura } = this.video;
    this.cameras.usarTela(largura, altura, fora);
    r.info.reset();
    this.sol.seguir(fora ? aPe.quem.corpo.malha.getWorldPosition(this.alvo) : this.modelo.grupo.position);
    const vez = this.rodizio.vez(fora ? aPe.quem.andante.rapidez : p.carro.velocidade);
    r.shadowMap.needsUpdate = vez.sombra;
    const naTela = jogando && !fora ? espelhosNaTela(this.opcoes, dentro) : null;
    this.hud.raiz.classList.toggle('semEspelhos', !naTela);
    if (naTela || dentro) this.espelhos.desenhar(r, this.cena, this.modelo, vez.espelhos);
    r.render(this.cena, camera);
    if (naTela) this.espelhos.desenharNaTela(r, largura, altura, naTela, this.porCima?.tapado ?? 0, this.cameras.acimaDoEspelho, this.hud.livreEsquerda);
  }

  /** Busca as missões depois da abertura: o carro não espera por elas. */
  async contarHistoria(): Promise<void> {
    const { Historia } = await import('../historia/ligacao');
    this.historia = await Historia.abrir(this);
  }

  iniciar(): void {
    this.contarHistoria().catch((erro) => console.error('As missões não abriram', erro));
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
    simular(segundos: number) {
      for (let t = 0; t < segundos; t += PASSO) j.quadro(PASSO, false);
    },
    jogo: j,
  };
}
