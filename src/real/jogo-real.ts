import './estilo-real.css';
import { FogExp2, Scene, Vector3 } from 'three';
import type { ModeloCarro } from '../carros';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from '../cenario/ceu';
import { criarMateriais } from '../cenario/materiais';
import type { Jolt } from '../fisica/jolt';
import { carregarCarro } from '../garagem/catalogo';
import { montarCarro, vestir } from '../garagem/modelos';
import { lerVisuais } from '../garagem/visual';
import { rumoDe } from '../fisica/matematica';
import { carroNaRua } from '../pessoas/mente/transito-perto';
import { lerAjustes, lerOpcoes, salvarOpcoes } from '../jogo/ajustes';
import { type Acao, Entrada } from '../jogo/entrada';
import { type ComandoCompleto, PASSO, type Partida } from '../jogo/partida';
import { Som } from '../som/som';
import { aquecer } from '../tela/aquecer';
import { Cameras, type NomeCamera } from '../tela/cameras';
import type { Avisar } from '../tela/carregando';
import { acenderLuzes, moverPainel, posicionar } from '../tela/carro';
import { botao, el } from '../tela/dom';
import { Hud } from '../tela/hud';
import { Medidor } from '../tela/medidor';
import { Retrovisores } from '../tela/retrovisores';
import { Rodizio } from '../tela/rodizio';
import { Video } from '../tela/video';
import { Cidade } from './cidade';
import { carregarCidade } from './consulta';
import type { Indice } from './formato';
import { Gerador } from './gerador';
import { criarMateriaisReais } from './materiais-reais';
import { MinimapaReal, criarPisoEm, ruaEm } from './minimapa-real';
import { Passeio } from './passeio';
import { Vida } from './vida';

type Tela = 'jogando' | 'pausado';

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
  private readonly minimapa: MinimapaReal;
  private readonly rua = el('div', { class: 'ruaAtual' });
  private readonly pausa: HTMLElement;
  private nomeRua = '';
  private readonly rodizio = new Rodizio();
  /** Trânsito, ônibus, faróis e gente a pé. */
  vida: Vida | null = null;
  private ultimo = 0;
  private relogioRua = 0;

  static async abrir(J: Jolt, app: HTMLElement, avisar: Avisar): Promise<JogoReal> {
    const base = new URL('cidade/', document.baseURI).href;
    const indice = (await (await fetch(`${base}indice.json`)).json()) as Indice;
    const video = new Video(app);
    const cena = new Scene();
    cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
    cena.environment = criarAmbiente(video.r);
    cena.environmentIntensity = 0.75;
    await avisar(0.1, 'Pintando o asfalto e os muros');
    const materiais = await criarMateriaisReais(criarMateriais());
    cena.add(criarCeu());
    const sol = criarSol(cena);
    await avisar(0.45, 'Montando o carro');
    const opcoes = lerOpcoes();
    const item = await carregarCarro(opcoes.carro);
    const montado = montarCarro(item);
    vestir(montado, lerVisuais()[item.ficha.id]);
    const { modelo } = montado;
    modelo.grupo.updateMatrixWorld(true);
    const espelhos = new Retrovisores(modelo);
    const pontos = [modelo.retrovisores.esquerdo, modelo.retrovisores.direito].map((e) => e.getWorldPosition(new Vector3()).toArray());
    const passeio = new Passeio(J, item.ficha, lerAjustes(), opcoes.cambio, pontos);
    await avisar(0.55, 'Levantando a cidade');
    const cidade = new Cidade(indice, new Gerador(indice, base), materiais, passeio.mundo);
    cena.add(cidade.grupo, modelo.grupo);
    // ?cidade&x=..&z=..&rumo=.. começa em outro ponto (para testar)
    const consulta = new URLSearchParams(location.search);
    const numero = (nome: 'x' | 'z' | 'rumo') => (consulta.has(nome) ? Number(consulta.get(nome)) : indice.partida[nome]);
    const [x, z, rumo] = [numero('x'), numero('z'), numero('rumo')];
    await cidade.esperar(x, z);
    passeio.colocar(x, z, rumo);
    await avisar(0.8, 'Aquecendo a placa de vídeo');
    const jogo = new JogoReal(app, video, cena, sol, cidade, passeio, modelo, espelhos, indice);
    jogo.vida = await Vida.abrir(await carregarCidade(base), jogo.som);
    jogo.vida.usarMundo(passeio.mundo);
    cena.add(jogo.vida.grupo);
    for (let t = 0; t < 1; t += PASSO) passeio.passo(jogo.entrada.comando(0, PASSO));
    await jogo.aquecer(avisar);
    jogo.abertura = performance.now();
    return jogo;
  }

  private constructor(
    private readonly app: HTMLElement, readonly video: Video, readonly cena: Scene, private readonly sol: Sol, readonly cidade: Cidade,
    readonly passeio: Passeio, readonly modelo: ModeloCarro, private readonly espelhos: Retrovisores, readonly indice: Indice,
  ) {
    this.entrada = new Entrada(video.r.domElement, this.ajustes, this.opcoes);
    this.entrada.usarVolante(passeio.carro.geometria.volanteMaximo);
    this.entrada.aoAgir = (a) => this.agir(a);
    this.entrada.aoArrastar = (dx, dy) => this.cameras.arrastar(dx, dy);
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
    this.hud.raiz.append(this.rua, el('div', { class: 'creditoMapa' }, '© colaboradores do OpenStreetMap · Microsoft · Copernicus'));
    this.hud.raiz.hidden = false;
    this.pausa = this.criarPausa();
    this.app.append(this.hud.raiz, this.pausa);
    this.som.ligado = this.opcoes.som;
    passeio.setas.aoBater = (acendeu) => this.som.rele(acendeu, this.cameras.nome === 'motorista');
    addEventListener('pointerdown', () => this.som.iniciar(), { once: true });
    addEventListener('keydown', () => this.som.iniciar(), { once: true });
    document.addEventListener('visibilitychange', () => document.hidden && !this.entrada.imposto && this.pausar(true));
  }

  private criarPausa(): HTMLElement {
    const raiz = el('div', { class: 'cobertura', hidden: '' }, el('div', { class: 'menu' },
      el('header', {}, el('h1', {}, 'Cidade'), el('p', { class: 'sub' }, 'Experimental: um pedaço do centro de Pato Branco (PR), com as ruas e os morros dos mapas abertos. Sem missão: dirija à vontade.')),
      el('div', { class: 'fila' }, botao('Continuar', () => this.pausar(false)), botao('Voltar às missões', () => location.assign(location.pathname), 'botao leve')),
      el('p', { class: 'creditos' }, ...this.indice.creditos.flatMap((c) => [c, el('br')]), el('a', { href: './CREDITOS.txt', target: '_blank', rel: 'noopener' }, 'Créditos completos')),
    ));
    return raiz;
  }

  pausar(sim: boolean): void {
    this.tela = sim ? 'pausado' : 'jogando';
    this.pausa.hidden = !sim;
    this.entrada.ativo = !sim;
    if (sim) this.entrada.soltar();
  }

  private agir(a: Acao): void {
    if (a === 'pausar') return this.pausar(this.tela === 'jogando');
    if (a === 'som') {
      this.som.ligado = this.opcoes.som = !this.opcoes.som;
      salvarOpcoes(this.opcoes);
      return this.hud.avisar(this.opcoes.som ? 'Som ligado' : 'Som desligado');
    }
    if (this.tela !== 'jogando') return;
    const { cambio, carro, setas } = this.passeio;
    const v = carro.velocidade;
    if (a === 'setaEsquerda') setas.alternar('esquerda');
    else if (a === 'setaDireita') setas.alternar('direita');
    else if (a === 'alerta') setas.alternarAlerta();
    else if (a === 'camera') this.cameras.proxima();
    else if (a === 'espelhos') {
      this.opcoes.espelhosNaTela = !this.opcoes.espelhosNaTela;
      salvarOpcoes(this.opcoes);
    } else if (a === 'recomecar') {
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
    const p = this.passeio;
    if (this.tela === 'jogando') p.avancar(dt, () => this.entrada.comando(p.carro.velocidade, PASSO) as ComandoCompleto);
    const foto = p.foto();
    const [x, , z] = foto.pos;
    this.cidade.atualizar(x, z);
    const carro = carroNaRua(p.ficha, foto.pos, rumoDe(foto.rot), p.carro.velocidade);
    if (this.tela === 'jogando') this.vida?.passo(dt, { x, z, carros: [carro], aPe: null });
    const volante = p.carro.pedais.volante * p.carro.geometria.volanteMaximo;
    // o painel, o som e as luzes só leem o que o passeio tem em comum com uma missão
    const comoMissao = p as unknown as Partida;
    posicionar(this.modelo, foto, volante);
    acenderLuzes(this.modelo, comoMissao, dt);
    this.som.atualizar(comoMissao, this.tela === 'jogando', this.cameras.nome === 'motorista');
    if (!desenhar) return;
    moverPainel(this.modelo, comoMissao);
    const tecla = (...c: string[]) => this.tela === 'jogando' && this.entrada.tecla(...c);
    const olhar = { esquerda: tecla('KeyZ'), direita: tecla('KeyX'), tras: tecla('KeyV') };
    const { camera } = this.cameras;
    this.cameras.atualizar(this.modelo, p.carro.velocidade, olhar, this.ajustes, { re: p.cambio.marcha === 'R', lado: 0, vao: 9 }, dt);
    this.vida?.desenhar(this.tela === 'jogando' ? dt : 0, camera);
    this.hud.atualizar(comoMissao, volante, this.entrada.pe);
    const rumo = rumoDe(foto.rot);
    this.minimapa.atualizar(this.cidade.plantas(), x, z, rumo, p.carro.velocidade, dt);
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
    const dentro = this.cameras.nome === 'motorista';
    this.hud.raiz.classList.toggle('dentro', dentro);
    this.hud.raiz.classList.toggle('olhando', olhar.esquerda || olhar.direita || olhar.tras);
    const { r, largura, altura } = this.video;
    camera.aspect = largura / altura;
    if (camera.view) camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (this.vida) this.hud.baloes.atualizar(this.vida.falantes(), camera, largura, altura);
    r.info.reset();
    this.sol.seguir(this.modelo.grupo.position);
    const vez = this.rodizio.vez(p.carro.velocidade);
    r.shadowMap.needsUpdate = vez.sombra;
    const naTela = this.opcoes.espelhosNaTela && this.tela === 'jogando' && !dentro;
    this.hud.raiz.classList.toggle('semEspelhos', !naTela);
    if (naTela || dentro) this.espelhos.desenhar(r, this.cena, this.modelo, vez.espelhos);
    r.render(this.cena, camera);
    if (naTela) this.espelhos.desenharNaTela(r, largura, altura, 'tres');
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
      await j.cidade.esperar(x, z);
      j.passeio.colocar(x, z, rumo);
    },
    simular(segundos: number) {
      for (let t = 0; t < segundos; t += PASSO) j.quadro(PASSO, false);
    },
    jogo: j,
  };
}
