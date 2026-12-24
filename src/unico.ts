import { Vector3 } from 'three';
import { rumoDe } from './fisica/matematica';
import { carregarCarro, carroDe } from './garagem/catalogo';
import { montarCarro } from './garagem/modelos';
import { lerVisuais } from './garagem/visual';
import { salvarOpcoes } from './jogo/ajustes';
import type { Acao } from './jogo/entrada';
import { gaveta } from './jogo/gaveta';
import { Junto } from './junto';
import { type Onde, lerOnde, salvarOnde } from './jogo/onde';
import type { JogoReal, PorCima } from './real/jogo-real';
import { LIMITE, Marcas } from './real/marcas';
import { Roupa } from './pessoas/roupa';
import { ruaEm } from './real/minimapa-real';
import { el } from './tela/dom';
import { Garagem } from './tela/garagem';
import { LARGURA_AJUSTES, painelAjustes } from './tela/menus';
import { MenuUnico } from './tela/menu-unico';
import { Provador } from './tela/provador';
import { TelaTeclas } from './tela/teclado';

/** De quanto em quanto tempo o lugar do carro é guardado, em segundos, e quanto ele precisa ter andado, em metros. */
const [GUARDAR, ANDOU] = [5, 0.5];
/** O que é da vida do personagem e some ao começar do zero. */
const VIDA = ['historia', 'lugar', 'posses'];

const graus = (r: number): number => (((r * 180) / Math.PI) % 360 + 360) % 360;

/** O mundo único: põe o menu, a garagem, os ajustes e as teclas por cima da cidade e guarda onde o carro ficou. */
export class MundoUnico implements PorCima {
  private readonly menu: MenuUnico;
  private readonly painel: HTMLElement;
  private readonly teclas = new TelaTeclas(() => this.verTeclas(false));
  private readonly visuais = lerVisuais();
  private garagem: Garagem | null = null;
  private provador: Provador | null = null;
  /** O que está no lugar da rua: o prato da garagem ou o do provador. */
  private noPrato: Garagem | Provador | null = null;
  private readonly roupa = new Roupa();
  /** O provador foi aberto no guarda-roupa de casa. */
  private emCasa = false;
  /** A tela de teclas parou o jogo: fechar volta a jogar. */
  private teclasPausaram = false;
  private comecou: boolean;
  private pausouEm = 0;
  private relogio = GUARDAR;
  private guardado: Onde | null = lerOnde();
  private readonly marcas = new Marcas(gaveta);
  private readonly junto: Junto;

  constructor(private readonly jogo: JogoReal, private readonly app: HTMLElement) {
    this.comecou = this.guardado !== null;
    this.junto = new Junto(jogo, { jogar: () => jogo.pausar(false), abrir: () => this.verJunto(), voltar: () => this.menu.voltar(), contar: (n) => this.menu.contarSala(n) });
    this.menu = new MenuUnico(jogo.opcoes, jogo.indice.creditos, this.marcas, this.junto.pagina, {
      jogar: () => jogo.pausar(false),
      garagem: () => this.abrirGaragem(),
      personagem: () => this.abrirProvador(),
      teclas: () => this.verTeclas(true),
      opcoesMudaram: () => this.usarOpcoes(),
      doZero: () => this.doZero(),
    });
    this.painel = painelAjustes(jogo.ajustes, jogo.opcoes, () => this.usarOpcoes());
    jogo.hud.lembrarTeclas([['H', 'teclas'], ['M', 'mapa'], ['Tab', 'celular'], ['Esc', 'menu']]);
    app.append(this.menu.raiz, this.painel, this.teclas.raiz);
    jogo.passeio.ajustes = jogo.ajustes;
    this.usarOpcoes();
    // na garagem, o ponteiro e a roda dele são do prato
    const naRua = jogo.entrada.aoArrastar;
    jogo.entrada.aoArrastar = (dx, dy) => (this.noPrato ? this.noPrato.estudio.arrastar(dx, dy) : naRua(dx, dy));
    jogo.video.r.domElement.addEventListener('wheel', (e) => this.noPrato?.estudio.aproximar(e.deltaY), { passive: true });
    addEventListener('pagehide', () => this.guardar());
    document.addEventListener('visibilitychange', () => document.hidden && this.guardar());
    // o jogo começa no menu, com o carro na vitrine
    jogo.porCima = this;
    jogo.cameras.menu = 420;
    jogo.cameras.trocar('vitrine');
    jogo.pausar(true);
    this.junto.comecar();
  }

  get tapado(): number {
    return this.painel.hidden ? 0 : LARGURA_AJUSTES;
  }

  private usarOpcoes(): void {
    const { opcoes, passeio, hud, som } = this.jogo;
    passeio.trocarCambio(opcoes.caixa);
    som.ligado = opcoes.som;
    // sem vaga marcada não há passo a passo
    hud.usarAjuda(opcoes.ajuda === 'completa' ? 'normal' : opcoes.ajuda);
  }

  pausou(sim: boolean): void {
    const { jogo } = this;
    this.painel.hidden = true;
    // a janela pode ser escondida com a garagem aberta: ela continua lá
    if (this.noPrato) return;
    if (sim) {
      this.pausouEm = performance.now();
      this.guardar();
      this.mostrarMenu();
    } else {
      this.comecou = true;
      this.menu.esconder();
      jogo.som.iniciar();
      if (jogo.cameras.nome === 'vitrine') {
        jogo.cameras.trocar('atras');
        jogo.hud.painel.ligar();
      }
      (document.activeElement as HTMLElement | null)?.blur();
      void jogo.entrada.retomar();
    }
    // no começo a rua aparece limpa atrás do menu
    jogo.hud.raiz.hidden = sim && jogo.cameras.nome === 'vitrine';
  }

  private mostrarMenu(): void {
    const { ficha, fabrica } = montarCarro(carroDe(this.jogo.opcoes.carro));
    this.menu.mostrar({ comecou: this.comecou, dia: this.jogo.dia, carro: ficha.nome, cor: this.visuais[ficha.id]?.cor ?? fabrica.cor });
  }

  agir(a: Acao): boolean {
    // Esc com o ponteiro preso chega duas vezes: soltou o ponteiro e apertou a tecla
    const repetida = a === 'pausar' && performance.now() - this.pausouEm < 250;
    const fecha = a === 'pausar' || a === 'seguir';
    if (this.teclas.aberta) {
      if ((fecha || a === 'teclas') && !repetida) this.verTeclas(false);
      return true;
    }
    if (this.noPrato) {
      if (fecha) this.noPrato.sair();
      return true;
    }
    if (a === 'teclas') this.verTeclas(true);
    else if (a === 'ajustes') this.verPainel(this.jogo.tela === 'jogando' && !!this.painel.hidden);
    else if (a === 'pausar' && !this.painel.hidden) this.verPainel(false);
    else if (a === 'marcar' && this.jogo.tela === 'jogando') this.marcar();
    else if (a === 'falar' && this.jogo.tela === 'jogando') this.junto.conversar();
    else if (a === 'amigos') this.verJunto();
    else if (this.jogo.tela !== 'pausado' || a === 'som') return false;
    else if (a === 'seguir') this.jogo.pausar(false);
    // no menu do começo não há jogo para onde voltar com o Esc
    else if (a === 'pausar' && !repetida && !this.menu.voltar() && this.jogo.cameras.nome !== 'vitrine') this.jogo.pausar(false);
    return true;
  }

  /** A página da sala, também no meio do jogo. */
  private verJunto(): void {
    this.noPrato?.sair();
    this.verPainel(false);
    if (this.jogo.tela === 'jogando') this.jogo.pausar(true);
    this.menu.abrirJunto();
  }

  /** Tecla K: guarda onde ele está, para contar depois o que viu ali. O jogo segue, e a tela só diz quantos são. */
  private marcar(): void {
    const { aPe: { fora, quem }, passeio, cameras, cidade, dia, hud } = this.jogo;
    const { pos, rot } = passeio.foto();
    const [x, y, z, rumo] = fora ? [quem.x, quem.pe[1], quem.z, quem.andante.rumo] : [...pos, rumoDe(rot)];
    const olhar = cameras.camera.getWorldDirection(new Vector3());
    const coube = this.marcas.marcar({
      x, y, z, rumo: graus(rumo), olhar: graus(Math.atan2(olhar.x, olhar.z)), rua: ruaEm(cidade.plantas(), x, z)?.nome ?? '',
      carro: fora ? null : passeio.ficha.nome, kmh: (fora ? quem.andante.rapidez : Math.abs(passeio.carro.velocidade)) * 3.6, dia: dia?.numero ?? 0, minutos: dia?.minutos ?? 0,
    });
    hud.avisar(coube ? `Lugar marcado: ${this.marcas.lista.length}` : `Já são ${LIMITE} lugares: copie e limpe no menu`, coube ? '' : 'ruim', 2);
  }

  /** Aberto por cima do jogo andando, a setinha é do painel, e o volante no trackpad fica como estava até ele fechar. */
  private verPainel(sim: boolean): void {
    this.painel.hidden = !sim;
    const { tela, entrada } = this.jogo;
    if (tela !== 'jogando') return;
    if (sim) entrada.soltar();
    else void entrada.retomar();
  }

  private verTeclas(sim: boolean): void {
    if (sim) {
      this.teclasPausaram = this.jogo.tela === 'jogando';
      if (this.teclasPausaram) this.jogo.pausar(true);
    } else if (this.teclasPausaram) this.jogo.pausar(false);
    this.teclas.mostrar(sim);
  }

  quadro(dt: number): boolean {
    const { jogo } = this;
    if (jogo.tela !== 'jogando') this.roupa.conferir(jogo.aPe.quem, jogo.historia?.rotina.dia.turno === 'dentro');
    if (this.noPrato) {
      const { largura, altura } = jogo.video;
      this.noPrato.quadro(largura, altura, dt);
      return true;
    }
    this.junto.quadro(dt);
    if (jogo.tela === 'jogando' && (this.relogio -= dt) <= 0) this.guardar();
    return false;
  }

  /** O lugar do carro: na pausa, ao sair da página e de tempos em tempos. */
  private guardar(): void {
    this.relogio = GUARDAR;
    if (!this.comecou) return;
    const { pos: [x, y, z], rot } = this.jogo.passeio.foto();
    const g = this.guardado;
    if (g && Math.hypot(g.x - x, g.z - z) < ANDOU) return;
    salvarOnde((this.guardado = { x, y, z, rumo: rumoDe(rot) }));
  }

  private abrirGaragem(): void {
    if (!this.garagem) {
      this.garagem = new Garagem(this.jogo.video.r, this.visuais, (id) => void this.sairDaGaragem(id));
      this.app.append(this.garagem.raiz);
    }
    this.menu.esconder();
    this.jogo.hud.raiz.hidden = true;
    this.noPrato = this.garagem;
    void this.garagem.abrir(this.jogo.opcoes.carro);
  }

  private async sairDaGaragem(id: string): Promise<void> {
    const { jogo } = this;
    // o modelo volta do prato para a rua
    jogo.cena.add(jogo.modelo.grupo);
    if (id && id !== jogo.opcoes.carro) await this.trocarCarro(id);
    // a pintura nova é do carro dele, mesmo com ele ao volante de um igual
    jogo.vestir();
    this.noPrato = null;
    jogo.hud.raiz.hidden = jogo.cameras.nome === 'vitrine';
    this.mostrarMenu();
  }

  /** O corpo e a roupa dele. Do guarda-roupa de casa, volta para o quarto; do menu, para o menu. */
  abrirProvador(deCasa = false): void {
    const { jogo } = this;
    if (!this.provador) {
      this.provador = new Provador(jogo.video.r, (eu) => {
        this.roupa.escolher(eu);
        this.sairDoProvador();
      });
      this.app.append(this.provador.raiz);
    }
    this.noPrato = this.provador;
    this.emCasa = deCasa;
    if (deCasa) jogo.pausar(true);
    this.menu.esconder();
    jogo.hud.raiz.hidden = true;
    this.provador.abrir(this.roupa.eu, deCasa ? 'roupa' : 'corpo');
  }

  private sairDoProvador(): void {
    const { jogo } = this;
    this.noPrato = null;
    // sem isto, o primeiro quadro da rua o mostraria com a roupa velha
    this.roupa.conferir(jogo.aPe.quem, jogo.historia?.rotina.dia.turno === 'dentro');
    jogo.hud.raiz.hidden = jogo.cameras.nome === 'vitrine';
    if (this.emCasa) jogo.pausar(false);
    else this.mostrarMenu();
  }

  /** O carro escolhido entra no lugar do que estava na rua. */
  async trocarCarro(id: string): Promise<void> {
    const cobre = el('div', { class: 'trazendo', role: 'status' }, 'Trazendo o carro');
    this.app.append(cobre);
    try {
      const { ficha } = await carregarCarro(id);
      const { jogo } = this;
      jogo.opcoes.carro = ficha.id;
      salvarOpcoes(jogo.opcoes);
      // ao volante do carro de outra pessoa, o dele é um dos que estão parados
      if (jogo.historia?.parados.trocarMeu(ficha)) return;
      jogo.trocarDeCarro(ficha, (retrovisores) => jogo.passeio.trocarCarro(ficha, retrovisores));
      this.usarOpcoes();
    } finally {
      cobre.remove();
    }
  }

  private doZero(): void {
    gaveta.esquecer(...VIDA);
    location.reload();
  }
}
