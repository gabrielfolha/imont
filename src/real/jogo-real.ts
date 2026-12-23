import './estilo-real.css';
import { FogExp2, Scene, Vector3 } from 'three';
import type { FichaCarro, ModeloCarro } from '../carros';
import { Cuidado, type Rua } from '../cuidado';
import { RESERVA } from '../fisica/tanque';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from '../cenario/ceu';
import { materiaisDaMalha } from '../cenario';
import { criarMateriaisMarcos } from '../marcos';
import { acompanhar } from '../cenario/superficie';
import { carregarTexturas } from '../cenario/texturas';
import type { Jolt } from '../fisica/jolt';
import { carregarCarro, carroDe } from '../garagem/catalogo';
import { montarCarro, vestir } from '../garagem/modelos';
import { type Visual, lerVisuais } from '../garagem/visual';
import { type V3, rumoDe } from '../fisica/matematica';
import { lerAjustes, lerOpcoes, salvarOpcoes } from '../jogo/ajustes';
import { type Acao, Entrada } from '../jogo/entrada';
import type { Onde } from '../jogo/onde';
import { type ComandoCompleto, PASSO, type Partida } from '../jogo/partida';
import { Som } from '../som/som';
import { aquecer } from '../tela/aquecer';
import { Cameras, type NomeCamera } from '../tela/cameras';
import type { Avisar } from '../tela/carregando';
import { acenderLuzes, moverPainel, posicionar } from '../tela/carro';
import { botao, el } from '../tela/dom';
import { espelhosNaTela, trocarEspelhos } from '../tela/espelhos-na-tela';
import { Hud } from '../tela/hud';
import { Medidor } from '../tela/medidor';
import { type Dia, RelogioDoDia } from '../tela/relogio-dia';
import { Retrovisores } from '../tela/retrovisores';
import { Rodizio } from '../tela/rodizio';
import { Video } from '../tela/video';
import { Cidade } from './cidade';
import type { Indice } from './formato';
import { Gerador } from './gerador';
import { criarMateriaisReais } from './materiais-reais';
import { MinimapaReal, criarPisoEm, ruaEm } from './minimapa-real';
import { Passeio } from './passeio';

/** Em 'parado' a rua espera com um painel aberto, sem o menu. */
type Tela = 'jogando' | 'pausado' | 'parado';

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
  /** Tanque, pneus e bolso. */
  readonly cuidado: Cuidado;
  readonly entrada: Entrada;
  readonly medidor: Medidor;
  tela: Tela = 'jogando';
  /** Quanto levou da abertura da página até poder dirigir, em milissegundos. */
  abertura = 0;
  /** Nulo na cidade experimental, que tem a sua pausa. */
  porCima: PorCima | null = null;
  /** Dia, hora e dinheiro na tela. Quem cuida do dia escreve aqui. */
  dia: Dia | null = null;
  private readonly relogio = new RelogioDoDia();
  private minimapa: MinimapaReal;
  private readonly rua = el('div', { class: 'ruaAtual' });
  private readonly pausa: HTMLElement;
  private nomeRua = '';
  private readonly rodizio = new Rodizio();
  private ultimo = 0;
  private relogioRua = 0;

  /** `onde` é o lugar em que o carro ficou da última vez. */
  static async abrir(J: Jolt, app: HTMLElement, avisar: Avisar, onde: Onde | null = null): Promise<JogoReal> {
    const base = new URL('cidade/', document.baseURI).href;
    const indice = (await (await fetch(`${base}indice.json`)).json()) as Indice;
    const video = new Video(app);
    const cena = new Scene();
    cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
    cena.environment = criarAmbiente(video.r);
    cena.environmentIntensity = 0.75;
    await avisar(0.1, 'Pintando o asfalto e os muros');
    const materiais = await criarMateriaisReais();
    // as construções usam o material de camadas do cenário, o mesmo das casas da rua de bairro
    const unicos = materiaisDaMalha(await carregarTexturas(video.r, () => undefined));
    cena.add(criarCeu());
    acompanhar(cena);
    const sol = criarSol(cena);
    await avisar(0.45, 'Montando o carro');
    const opcoes = lerOpcoes();
    const item = await carregarCarro(opcoes.carro);
    const montado = montarCarro(item);
    vestir(montado, lerVisuais()[item.ficha.id]);
    const { modelo } = montado;
    const { espelhos, pontos } = espelhar(modelo);
    const passeio = new Passeio(J, item.ficha, lerAjustes(), opcoes.cambio, pontos);
    await avisar(0.55, 'Levantando a cidade');
    const cidade = new Cidade(indice, new Gerador(indice, base), materiais, unicos, criarMateriaisMarcos(), passeio.mundo);
    cena.add(cidade.grupo, modelo.grupo);
    // ?cidade&x=..&z=..&rumo=.. começa em outro ponto (para testar)
    const consulta = new URLSearchParams(location.search);
    const numero = (nome: 'x' | 'z' | 'rumo') => (consulta.has(nome) ? Number(consulta.get(nome)) : (onde ?? indice.partida)[nome]);
    const [x, z, rumo] = [numero('x'), numero('z'), numero('rumo')];
    await cidade.esperar(x, z);
    passeio.colocar(x, z, rumo, onde ? onde.y + 1 : undefined);
    await avisar(0.8, 'Aquecendo a placa de vídeo');
    const jogo = new JogoReal(app, video, cena, sol, cidade, passeio, modelo, espelhos, indice);
    for (let t = 0; t < 1; t += PASSO) passeio.passo(jogo.entrada.comando(0, PASSO));
    await jogo.aquecer(avisar);
    jogo.abertura = performance.now();
    return jogo;
  }

  private constructor(
    private readonly app: HTMLElement, readonly video: Video, readonly cena: Scene, private readonly sol: Sol, readonly cidade: Cidade,
    readonly passeio: Passeio, public modelo: ModeloCarro, private espelhos: Retrovisores, readonly indice: Indice,
  ) {
    this.entrada = new Entrada(video.r.domElement, this.ajustes, this.opcoes);
    this.entrada.usarVolante(passeio.carro.geometria.volanteMaximo);
    this.entrada.aoAgir = (a) => this.agir(a);
    this.entrada.aoArrastar = (dx, dy) => this.cameras.arrastar(dx, dy);
    this.entrada.ativo = true;
    this.medidor = new Medidor(video.r.getContext() as WebGL2RenderingContext);
    this.minimapa = new MinimapaReal(passeio.ficha);
    const pisos = criarPisoEm(() => cidade.plantas());
    passeio.pisoEm = pisos.pisoEm;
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
    this.cuidado = new Cuidado(this.lugar);
    this.cuidado.receber();
    this.app.append(this.hud.raiz, this.pausa, ...this.cuidado.telas);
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

  /** O que o tanque e os pneus precisam daqui. Na cidade ainda não se desce do carro: o frentista atende na janela. */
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
    de: 'personagem' as const,
    aPe: null,
    descer: null,
    paradas: () => jogo.cidade.paradas(),
    esperar: (sim: boolean) => jogo.esperar(sim),
    avisar: (texto: string, tipo: 'ruim' | 'bom' | '', s: number) => jogo.hud.avisar(texto, tipo, s),
  }))(this);

  private esperar(sim: boolean): void {
    this.tela = sim ? 'parado' : 'jogando';
    this.entrada.ativo = !sim;
    if (sim) this.entrada.soltar();
    else {
      (document.activeElement as HTMLElement | null)?.blur();
      if (this.entrada.peloTrackpad && !this.entrada.imposto) void this.entrada.prender();
    }
  }

  pausar(sim: boolean): void {
    if (sim) this.cuidado.fechar();
    this.tela = sim ? 'pausado' : 'jogando';
    if (this.porCima) this.porCima.pausou(sim);
    else this.pausa.hidden = !sim;
    this.entrada.ativo = !sim;
    if (sim) this.entrada.soltar();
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
    this.cuidado.guardar();
    trocar(pontos);
    this.cuidado.receber();
    this.cena.add(this.modelo.grupo);
    posicionar(this.modelo, this.passeio.foto(), 0);
    this.entrada.usarVolante(this.passeio.carro.geometria.volanteMaximo);
    this.minimapa = new MinimapaReal(ficha);
    this.hud.porMapas(this.minimapa);
    this.hud.painel.usarCarro(ficha.id, this.modelo);
    this.cameras.ficha = ficha;
    this.cameras.zerar();
  }

  private agir(a: Acao): void {
    if (this.porCima?.agir(a) || this.cuidado.agir(a, this.tela === 'jogando')) return;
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
    if (this.tela === 'jogando') p.avancar(dt, () => this.entrada.comando(p.carro.velocidade, PASSO) as ComandoCompleto);
    const foto = p.foto();
    const [x, , z] = foto.pos;
    this.cidade.atualizar(x, z);
    const volante = p.carro.pedais.volante * p.carro.geometria.volanteMaximo;
    // o painel, o som e as luzes só leem o que o passeio tem em comum com uma missão
    const comoMissao = p as unknown as Partida;
    posicionar(this.modelo, foto, volante);
    acenderLuzes(this.modelo, comoMissao, dt);
    this.cuidado.quadro(dt, this.tela === 'jogando');
    this.som.atualizar(comoMissao, this.tela === 'jogando', this.cameras.nome === 'motorista');
    if (!desenhar) return;
    moverPainel(this.modelo, comoMissao);
    const tecla = (...c: string[]) => this.tela === 'jogando' && this.entrada.tecla(...c);
    const olhar = { esquerda: tecla('KeyZ'), direita: tecla('KeyX'), tras: tecla('KeyV') };
    const { camera } = this.cameras;
    this.cameras.atualizar(this.modelo, p.carro.velocidade, olhar, this.ajustes, { re: p.cambio.marcha === 'R', lado: 0, vao: 9 }, dt);
    const dentro = this.cameras.nome === 'motorista';
    this.hud.atualizar(comoMissao, volante, this.entrada.pe, dentro);
    this.hud.dica.mostrar(this.tela === 'jogando' ? this.cuidado.dica : null);
    this.relogio.mostrar(this.dia);
    const rumo = rumoDe(foto.rot);
    this.minimapa.atualizar(this.cidade.plantas(), x, z, rumo, p.carro.velocidade, dt, this.cidade.paradas(), p.carro.nivel < RESERVA);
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
    this.cameras.usarTela(largura, altura);
    r.info.reset();
    this.sol.seguir(this.modelo.grupo.position);
    const vez = this.rodizio.vez(p.carro.velocidade);
    r.shadowMap.needsUpdate = vez.sombra;
    const naTela = this.tela === 'jogando' ? espelhosNaTela(this.opcoes, dentro) : null;
    this.hud.raiz.classList.toggle('semEspelhos', !naTela);
    if (naTela || dentro) this.espelhos.desenhar(r, this.cena, this.modelo, vez.espelhos);
    r.render(this.cena, camera);
    if (naTela) this.espelhos.desenharNaTela(r, largura, altura, naTela, this.porCima?.tapado ?? 0, this.cameras.acimaDoEspelho, this.hud.livreEsquerda);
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
