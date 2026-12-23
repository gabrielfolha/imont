import { Vector3 } from 'three';
import { criarHatch91, hatch91 } from './carros';
import { criarCenario, type Cenario } from './cenario';
import { VagaNoChao } from './cenario/vaga';
import type { Jolt } from './fisica/jolt';
import type { V3 } from './fisica/matematica';
import { lerAjustes, lerOpcoes, salvarOpcoes } from './jogo/ajustes';
import { type Acao, Entrada } from './jogo/entrada';
import { PASSO, Partida } from './jogo/partida';
import { MISSOES } from './mapa/missoes';
import { Som } from './som/som';
import { aquecer } from './tela/aquecer';
import { Cameras, type NomeCamera } from './tela/cameras';
import type { Avisar } from './tela/carregando';
import { acenderLuzes, posicionar } from './tela/carro';
import { Hud } from './tela/hud';
import { Medidor } from './tela/medidor';
import { Menu, cartaoResultado, painelAjustes } from './tela/menus';
import { Retrovisores } from './tela/retrovisores';
import { Video } from './tela/video';

type Tela = 'menu' | 'jogando' | 'pausado' | 'resultado';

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
  private readonly vagas: { vaga: VagaNoChao; parada: VagaNoChao | null }[];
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
    this.partida = new Partida(J, this.ajustes, this.opcoes.cambio, this.pontosDosEspelhos());
    this.vagas = MISSOES.map((m) => {
      const v = { vaga: new VagaNoChao(m.vaga), parada: m.parada ? new VagaNoChao(m.parada.vaga, '#ffc425') : null };
      this.cenario.cena.add(v.vaga.grupo);
      if (v.parada) this.cenario.cena.add(v.parada.grupo);
      return v;
    });
    this.entrada = new Entrada(this.video.r.domElement, this.partida.carro.geometria.volanteMaximo, this.ajustes, this.opcoes);
    this.entrada.aoAgir = (a) => this.agir(a);
    this.entrada.aoArrastar = (dx, dy) => this.cameras.arrastar(dx, dy);
    this.medidor = new Medidor(this.video.r.getContext() as WebGL2RenderingContext);
    this.menu = new Menu(this.opcoes, {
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

  jogar(indice: number): void {
    this.partida.trocarCambio(this.opcoes.cambio);
    this.partida.comecar(indice);
    this.entrada.zerar();
    this.mostrarVaga();
    if (this.cameras.nome === 'vitrine') this.cameras.trocar('atras');
    else this.cameras.zerar();
    this.continuar();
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
    if (this.tela !== 'jogando') return;
    this.tela = 'pausado';
    this.pausouEm = performance.now();
    this.entrada.ativo = false;
    this.entrada.soltar();
    this.menu.selecionar(this.partida.indice);
    this.menu.mostrar(true);
  }

  private agir(a: Acao): void {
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
    if (this.tela === 'resultado' && a === 'recomecar') return this.jogar(this.partida.indice);
    if (a === 'seguir') return this.seguir();
    if (this.tela !== 'jogando') return;
    const { cambio, carro } = this.partida;
    const v = carro.velocidade;
    if (a === 'camera') this.cameras.proxima();
    else if (a === 'recomecar') this.jogar(this.partida.indice);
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
    else if (this.tela === 'resultado') this.jogar(Math.min(this.partida.indice + 1, MISSOES.length - 1));
  }

  private terminou(): void {
    const r = this.partida.resultado!;
    this.tela = 'resultado';
    this.entrada.ativo = false;
    this.entrada.soltar();
    this.painel.hidden = true;
    const i = this.partida.indice;
    this.cartao = cartaoResultado(r, this.partida.missao.nome, () => this.jogar(i), i + 1 < MISSOES.length ? () => this.jogar(i + 1) : null);
    this.app.append(this.cartao);
  }

  private mostrarVaga(): void {
    this.vagas.forEach((v, i) => {
      v.vaga.grupo.visible = i === this.partida.indice;
      if (v.parada) v.parada.grupo.visible = i === this.partida.indice;
    });
  }

  private acenderVaga(): void {
    const p = this.partida;
    const { vaga, parada } = this.vagas[p.indice]!;
    vaga.acender(p.certo ? 'certo' : p.encaixe.dentro ? 'dentro' : 'vazia');
    if (parada && p.parada !== null) parada.acender(p.parada === 1 ? 'certo' : p.parada > 0 ? 'dentro' : 'vazia');
    if (this.tela !== 'jogando') return;
    if (this.opcoes.direcao === 'trackpad' && !this.entrada.preso && !this.entrada.imposto) this.hud.avisar('Clique na rua para prender o ponteiro', '', 0.2);
    if (p.certo) this.hud.avisar('Na vaga. Puxe o freio de mão (Espaço) para terminar', 'bom', 0.2);
    else if (p.parada !== null && p.parada > 0 && p.parada < 1) this.hud.avisar(`Pare: ${Math.ceil((1 - p.parada) * 3)}`, '', 0.2);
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
    posicionar(this.modelo, p.foto(), volante);
    acenderLuzes(this.modelo, p.pedais.freio.valor > 0.03, p.cambio.marcha === 'R');
    this.som.atualizar(p, this.tela === 'jogando', this.cameras.nome === 'motorista');
    if (!desenhar) return;
    const tecla = (...c: string[]) => this.tela === 'jogando' && this.entrada.tecla(...c);
    const olhar = { esquerda: tecla('KeyZ'), direita: tecla('KeyX'), tras: tecla('KeyV') };
    this.cameras.atualizar(this.modelo, p.carro.velocidade, olhar, this.ajustes, dt);
    this.acenderVaga();
    this.hud.atualizar(p, volante);
    this.hud.raiz.classList.toggle('dentro', this.cameras.nome === 'motorista');
    this.hud.raiz.classList.toggle('olhando', olhar.esquerda || olhar.direita || olhar.tras);

    const { r, largura, altura } = this.video;
    const cima = this.cameras.nome === 'cima';
    camera.aspect = largura / altura;
    // no menu o carro fica no meio do espaço que sobra à direita
    if (this.cameras.nome === 'vitrine') camera.setViewOffset(largura, altura, -Math.min(270, largura * 0.2), 0, largura, altura);
    else if (camera.view) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    r.info.reset();
    this.cenario.sol.seguir(this.modelo.grupo.position);
    r.shadowMap.needsUpdate = true;
    const naTela = this.opcoes.espelhosNaTela && this.tela === 'jogando' && this.cameras.nome !== 'motorista';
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
