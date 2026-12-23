import { Vector3 } from 'three';
import { criarHatch91, hatch91 } from './carros';
import { criarCenario, type Cenario } from './cenario';
import { PareAqui, VagaNoChao } from './cenario/vaga';
import type { Jolt } from './fisica/jolt';
import { pontas } from './fisica/forma';
import type { V3 } from './fisica/matematica';
import { lerAjustes, lerOpcoes, salvarOpcoes } from './jogo/ajustes';
import { type Acao, Entrada } from './jogo/entrada';
import { planejar } from './jogo/manobra';
import { PASSO, Partida } from './jogo/partida';
import { meioDaVaga } from './jogo/via';
import type { Vaga } from './mapa/missoes';
import { alturaChao } from './mapa/terreno';
import { Som } from './som/som';
import { aquecer } from './tela/aquecer';
import { Cameras, type Manobrando, type NomeCamera } from './tela/cameras';
import type { Avisar } from './tela/carregando';
import { acenderLuzes, moverPainel, posicionar } from './tela/carro';
import { Hud } from './tela/hud';
import { Medidor } from './tela/medidor';
import { Menu, cartaoResultado, painelAjustes } from './tela/menus';
import { Fundo } from './tela/fundo';
import { Minimapa } from './tela/minimapa';
import { plantaDaRua } from './tela/planta';
import { VisaoPneus } from './tela/pneus';
import { Retrovisores } from './tela/retrovisores';
import { Video } from './tela/video';

type Tela = 'menu' | 'apresentando' | 'jogando' | 'pausado' | 'resultado';

/** Junta física, tela, som e comandos, e roda o laço de quadros. */
export class Jogo {
  readonly ajustes = lerAjustes();
  readonly opcoes = lerOpcoes();
  readonly modelo = criarHatch91(hatch91);
  readonly partida: Partida;
  readonly cameras = new Cameras();
  readonly espelhos: Retrovisores;
  readonly entrada: Entrada;
  readonly medidor: Medidor;
  readonly som = new Som();
  readonly hud = new Hud();
  readonly menu: Menu;
  tela: Tela = 'menu';
  private readonly minimapa: Minimapa;
  private readonly pneus: VisaoPneus;
  private readonly vagas: { vaga: VagaNoChao; parada: VagaNoChao | null; pare: PareAqui }[];
  private readonly alvo = new Vector3();
  private relogio = 0;
  private readonly painel: HTMLElement;
  private cartao: HTMLElement | null = null;
  private ultimo = 0;
  private pausouEm = 0;

  /** Monta tudo por partes, avisando o andamento, e só devolve com os shaders prontos. */
  static async abrir(J: Jolt, app: HTMLElement, avisar: Avisar): Promise<Jogo> {
    const trecho = (de: number, ate: number): Avisar => (p, texto) => avisar(de + (ate - de) * p, texto);
    const video = new Video(app);
    const cenario = await criarCenario(video.r, trecho(0.1, 0.35));
    await avisar(0.38, 'Montando o carro');
    const jogo = new Jogo(J, app, video, cenario);
    await jogo.aquecer(trecho(0.45, 0.72));
    return jogo;
  }

  private constructor(J: Jolt, private readonly app: HTMLElement, readonly video: Video, readonly cenario: Cenario) {
    this.modelo.grupo.traverse((o) => (o.castShadow = true));
    this.espelhos = new Retrovisores(this.modelo);
    this.cenario.cena.add(this.modelo.grupo);
    this.partida = new Partida(J, hatch91, this.ajustes, this.opcoes.cambio, this.pontosDosEspelhos());
    this.cenario.estacionar(this.partida.obstaculos);
    this.vagas = this.partida.missoes.map((m) => {
      const { ficha } = this.partida;
      const { via, pare } = planejar(m, ficha);
      const [x, z] = via.noMapa(pare.x, pare.z);
      const { frente, traseira } = pontas(ficha);
      const v = {
        vaga: new VagaNoChao(m.vaga, m.rumo),
        parada: m.parada ? new VagaNoChao(m.parada.vaga, 0, '#ffc425') : null,
        pare: new PareAqui(x, z + frente, z + traseira, ficha.largura),
      };
      for (const o of [v.vaga, v.parada, v.pare]) if (o) this.cenario.cena.add(o.grupo);
      return v;
    });
    const { obstaculos } = this.partida;
    const fundo = new Fundo(plantaDaRua(), obstaculos);
    this.minimapa = new Minimapa(fundo, obstaculos, hatch91);
    this.pneus = new VisaoPneus(fundo, this.partida, hatch91, alturaChao);
    this.hud.porMapas(this.minimapa, this.pneus);
    this.entrada = new Entrada(this.video.r.domElement, this.partida.carro.geometria.volanteMaximo, this.ajustes, this.opcoes);
    this.entrada.aoAgir = (a) => this.agir(a);
    this.entrada.aoArrastar = (dx, dy) => this.cameras.arrastar(dx, dy);
    this.medidor = new Medidor(this.video.r.getContext() as WebGL2RenderingContext);
    this.menu = new Menu(this.partida.missoes, this.opcoes, {
      jogar: (i) => this.jogar(i),
      continuar: () => this.continuar(),
      opcoesMudaram: () => this.partida.trocarCambio(this.opcoes.cambio),
    });
    this.painel = painelAjustes(this.ajustes, () => undefined);
    this.app.append(this.hud.raiz, this.menu.raiz, this.painel);
    this.partida.aoBater = (e) => {
      this.som.batida(e.velocidade);
      this.hud.avisar(`Encostou: ${e.nome}`, 'ruim');
    };
    this.som.ligado = this.opcoes.som;
    for (const tipo of ['keydown', 'pointerdown']) addEventListener(tipo, () => this.tela === 'apresentando' && this.comecar());
    addEventListener('beforeunload', (e) => {
      // Ctrl desce marcha: sem isto, Ctrl+W fecharia a aba no meio da manobra
      if (this.tela === 'jogando' && this.partida.tempo > 0 && !this.entrada.imposto) e.preventDefault();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.tela === 'jogando' && !this.entrada.imposto) this.pausar();
    });
    this.mostrarVaga();
  }

  /** Compila e desenha uma vez cada câmera, com as vagas acesas, atrás da tela de abertura. */
  private async aquecer(avisar: Avisar): Promise<void> {
    const { nome } = this.cameras;
    const vista = (n: NomeCamera) => () => {
      this.cameras.trocar(n);
      this.quadro(0);
    };
    const { cena } = this.cenario;
    const passadas = [{ cena, camera: this.cameras.camera, alvo: null }, ...this.espelhos.passadas(cena)];
    await aquecer({ r: this.video.r, passadas, quadros: [vista('atras'), vista('motorista'), vista('cima'), vista('vitrine')] }, avisar);
    this.cameras.trocar(nome);
  }

  private pontosDosEspelhos(): V3[] {
    this.modelo.grupo.updateMatrixWorld(true);
    const { esquerdo, direito } = this.modelo.retrovisores;
    return [esquerdo, direito].map((e) => e.getWorldPosition(new Vector3()).toArray());
  }

  /** Começa a missão. Com `apresentar`, a câmera mostra a vaga antes de voltar ao carro. */
  jogar(indice: number, apresentar = true): void {
    this.partida.trocarCambio(this.opcoes.cambio);
    this.partida.comecar(indice);
    this.entrada.zerar();
    this.mostrarVaga();
    this.cameras.encerrarApresentacao();
    if (this.cameras.nome === 'vitrine') this.cameras.trocar('atras');
    else this.cameras.zerar();
    this.continuar();
    if (!apresentar || this.entrada.imposto) return;
    const { missao } = this.partida;
    this.tela = 'apresentando';
    this.cameras.apresentar(this.centro(missao.vaga, 0.5), this.partida.manobra.via);
    this.hud.apresentar(missao.nome, missao.instrucao);
  }

  /** Fim da apresentação: devolve a câmera e os comandos. */
  private comecar(): void {
    this.cameras.encerrarApresentacao();
    this.hud.apresentar(null);
    this.tela = 'jogando';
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
    if (this.opcoes.direcao === 'trackpad' && !this.entrada.imposto) void this.entrada.prender();
  }

  pausar(): void {
    if (this.tela === 'apresentando') this.comecar();
    if (this.tela !== 'jogando') return;
    this.tela = 'pausado';
    this.pausouEm = performance.now();
    this.entrada.ativo = false;
    this.entrada.soltar();
    this.menu.selecionar(this.partida.indice);
    this.menu.mostrar(true);
  }

  private agir(a: Acao): void {
    // a tecla que pula a apresentação não faz mais nada, a não ser ligar e desligar o som
    if (this.tela === 'apresentando' && a !== 'som') return;
    if (a === 'ajustes') return void (this.painel.hidden = !this.painel.hidden);
    if (a === 'pausar') {
      if (!this.painel.hidden) this.painel.hidden = true;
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
    if (this.tela === 'resultado' && a === 'recomecar') return this.jogar(this.partida.indice, false);
    if (a === 'seguir') return this.seguir();
    if (this.tela !== 'jogando') return;
    const { cambio, carro } = this.partida;
    const v = carro.velocidade;
    if (a === 'camera') this.cameras.proxima();
    else if (a === 'recomecar') this.jogar(this.partida.indice, false);
    else if (a === 'espelhos') {
      this.opcoes.espelhosNaTela = !this.opcoes.espelhosNaTela;
      salvarOpcoes(this.opcoes);
    } else if (a === 're') {
      if (!cambio.alternarRe(v)) this.hud.avisar('Pare o carro para engatar a ré');
    } else if (a === 'subir' || a === 'descer') {
      if (cambio.modo === 'automatico') return;
      if (!cambio.trocar(a === 'subir' ? 1 : -1, v) && cambio.marcha === 'N') this.hud.avisar('Pare o carro para engatar a ré');
    } else if (a === 'neutro') cambio.marcha = 'N';
  }

  /** Enter: joga, continua ou vai para a próxima missão. */
  private seguir(): void {
    if (this.tela === 'menu') this.jogar(this.menu.escolhida);
    else if (this.tela === 'pausado') this.continuar();
    else if (this.tela === 'resultado') this.jogar(Math.min(this.partida.indice + 1, this.partida.missoes.length - 1));
  }

  private terminou(): void {
    const r = this.partida.resultado!;
    this.tela = 'resultado';
    this.entrada.ativo = false;
    this.entrada.soltar();
    this.painel.hidden = true;
    const i = this.partida.indice;
    this.cartao = cartaoResultado(r, this.partida.missao.nome, () => this.jogar(i, false), i + 1 < this.partida.missoes.length ? () => this.jogar(i + 1) : null);
    this.app.append(this.cartao);
  }

  private mostrarVaga(): void {
    this.vagas.forEach((v, i) => {
      for (const o of [v.vaga, v.parada, v.pare]) if (o) o.grupo.visible = i === this.partida.indice;
    });
  }

  /** Cores da vaga e da faixa, contorno de onde parar e avisos de quem ainda não prendeu o ponteiro. */
  private acenderVaga(dt: number): void {
    const p = this.partida;
    const { vaga, parada, pare } = this.vagas[p.indice]!;
    const chegou = p.encaixe.perto && (p.parada === null || p.parada === 1);
    vaga.acender(p.certo ? 'certo' : chegou ? 'dentro' : 'vazia', chegou ? p.encaixe : undefined);
    if (parada && p.parada !== null) parada.acender(p.parada === 1 ? 'certo' : p.parada > 0 ? 'dentro' : 'vazia');
    this.relogio += dt;
    pare.pulsar(this.relogio);
    pare.grupo.visible = this.tela === 'jogando' && p.instrucao.total - p.instrucao.etapa === 3;
    if (this.tela !== 'jogando') return;
    if (this.opcoes.direcao === 'trackpad' && !this.entrada.preso && !this.entrada.imposto) this.hud.avisar('Clique na rua para prender o ponteiro', '', 0.2);
  }

  /** Que lado interessa ver de perto: o que está apertado ou, com folga dos dois, para onde o volante leva. */
  private manobrando(): Manobrando {
    const { cambio, carro } = this.partida;
    const { volante } = carro.pedais;
    const a = this.pneus.arredores;
    const perto = (l: 'esquerda' | 'direita') => Math.min(a?.vaos[l]?.distancia ?? 9, a?.guia[l] ?? 9);
    const [e, d] = [perto('esquerda'), perto('direita')];
    const lado = Math.min(e, d) < 0.9 && Math.abs(e - d) > 0.1 ? (e < d ? 1 : -1) : Math.abs(volante) > 0.15 ? Math.sign(volante) : 0;
    return { re: cambio.marcha === 'R', lado, vao: a?.vaos[lado > 0 ? 'esquerda' : 'direita']?.distancia ?? 9 };
  }

  /** Placa em cima do próximo alvo: a faixa da ladeira ou a vaga. */
  private marcar(): void {
    const p = this.partida;
    const naFaixa = p.missao.parada && p.parada !== null && p.parada < 1;
    const carro = this.modelo.grupo.position;
    const alvo = this.centro(naFaixa ? p.missao.parada!.vaga : p.missao.vaga, naFaixa || p.missao.entrada === 'reta' ? 1.5 : 2.1);
    const mostrar = this.tela === 'jogando' && Math.hypot(alvo.x - carro.x, alvo.z - carro.z) > 2.6;
    this.hud.marcador.atualizar(alvo, carro, this.cameras.camera, this.video.largura, this.video.altura, mostrar, this.cameras.nome === 'motorista');
  }

  /** Um quadro. `dt` vem de fora para os testes poderem andar mais rápido que o relógio. */
  quadro(dt: number, desenhar = true): void {
    const p = this.partida;
    const { camera } = this.cameras;
    if (this.tela === 'jogando' || this.tela === 'resultado') {
      p.avancar(dt, () => this.entrada.comando(p.carro.velocidade, PASSO));
      if (this.tela === 'jogando' && p.resultado) this.terminou();
    }
    const volante = p.carro.pedais.volante * p.carro.geometria.volanteMaximo;
    const foto = p.foto();
    posicionar(this.modelo, foto, volante);
    acenderLuzes(this.modelo, p.pedais.freio.valor > 0.03, p.cambio.marcha === 'R');
    if (desenhar) moverPainel(this.modelo, p);
    this.som.atualizar(p, this.tela === 'jogando', this.cameras.nome === 'motorista');
    if (!desenhar) return;
    const tecla = (...c: string[]) => this.tela === 'jogando' && this.entrada.tecla(...c);
    const olhar = { esquerda: tecla('KeyZ'), direita: tecla('KeyX'), tras: tecla('KeyV') };
    if (this.tela === 'apresentando' && this.cameras.apresentou) this.comecar();
    this.cameras.atualizar(this.modelo, p.carro.velocidade, olhar, this.ajustes, this.manobrando(), dt);
    this.acenderVaga(dt);
    this.hud.atualizar(p, volante);
    if (this.tela !== 'menu') {
      this.minimapa.atualizar(p, foto, dt);
      this.pneus.atualizar(p, foto, p.carro.pedais.volante);
    }
    this.hud.raiz.classList.toggle('dentro', this.cameras.nome === 'motorista');
    this.hud.raiz.classList.toggle('olhando', olhar.esquerda || olhar.direita || olhar.tras);

    const { r, largura, altura } = this.video;
    const cima = this.cameras.nome === 'cima';
    camera.aspect = largura / altura;
    // no menu o carro fica no meio do espaço que sobra à direita
    if (this.cameras.nome === 'vitrine') camera.setViewOffset(largura, altura, -Math.min(270, largura * 0.2), 0, largura, altura);
    else if (camera.view) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    this.marcar();
    r.info.reset();
    this.cenario.sol.seguir(this.modelo.grupo.position);
    r.shadowMap.needsUpdate = true;
    const naTela = this.opcoes.espelhosNaTela && this.tela === 'jogando' && this.cameras.nome !== 'motorista';
    this.hud.raiz.classList.toggle('semEspelhos', !naTela);
    if (naTela || this.cameras.nome === 'motorista') this.espelhos.desenhar(r, this.cenario.cena, this.modelo);
    this.cenario.telhados.visible = !cima;
    this.cenario.mostrarFolhas(!cima);
    r.render(this.cenario.cena, camera);
    this.cenario.telhados.visible = true;
    this.cenario.mostrarFolhas(true);
    if (naTela) this.espelhos.desenharNaTela(r, largura, altura);
  }

  iniciar(): void {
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
