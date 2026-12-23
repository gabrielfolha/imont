import { criarEstacionados } from '../cenario/carros';
import { rumoDe } from '../fisica/matematica';
import { carroDe } from '../garagem/catalogo';
import { type Visual, lerVisuais } from '../garagem/visual';
import type { Objeto } from '../mapa/objetos';
import { Estorvos } from '../pessoas/mente/plano';
import { type ConsultaCidade, carregarCidade } from '../real/consulta';
import type { JogoReal } from '../real/jogo-real';
import type { Marca } from '../real/minimapa-real';
import { type Caderno, lerCaderno, salvarCaderno } from './caderno';
import { CarrosParados } from './carros-parados';
import { Bilhete, Legenda, Ponteiro, corDe } from './celular/avisos';
import { Celular } from './celular/celular';
import type { NoMapa } from './celular/mapa';
import { Correio } from './correio';
import { livre, naTela } from './dia';
import { GenteDaHistoria } from './gente';
import { CidadeDaHistoria } from './lugares';
import { Motor } from './motor';
import { type AoVolante, MundoFisico } from './mundo-fisico';
import { Placas } from './placas';
import type { Pose } from '../mapa/vaga';
import { topo } from './topo';
import { type JogoDoDia, Rotina } from './rotina';
import { Ruas } from './ruas';
import { TurnoEmOutroMapa } from './turno-fora';

/** De quão perto se entra num carro parado, em metros da lataria. */
const ALCANCE = 2.4;
/** De quanto em quanto tempo o progresso é guardado e o caminho no mapa se refaz, em segundos. */
const [GUARDAR, REFAZER_ROTA] = [5, 1.5];

/** O que a história usa de quem roda a cidade. */
export type JogoDaHistoria = { readonly passeio: AoVolante } & Pick<JogoReal, 'cena' | 'opcoes' | 'aPe' | 'bordo' | 'hud' | 'som' | 'tela' | 'multidao' | 'minimapa' | 'pinturaDe' | 'trocarDeCarro' | 'soltarPonteiro' | 'noEscuro' | 'luz' | 'dia'>;

/** A história dentro da cidade: junta o motor, os convites, a gente, os carros e o celular, e conversa com o jogo por um lugar só. */
export class Historia {
  readonly motor: Motor;
  readonly correio: Correio;
  readonly celular: Celular;
  readonly parados: CarrosParados;
  readonly mundo: MundoFisico;
  readonly rotina: Rotina;
  private readonly cidade: CidadeDaHistoria;
  private readonly gente: GenteDaHistoria;
  private readonly placas: Placas;
  private readonly legenda = new Legenda();
  private readonly bilhete = new Bilhete();
  private readonly ponteiro = new Ponteiro();
  private desenhados: ReturnType<typeof criarEstacionados> | null = null;
  /** Pintura do carro em uso, se ele é de uma missão. */
  private corDaVez: string | null = null;
  private pergunta: object | null = null;
  private rota: NoMapa['rota'] = [];
  private batidas = 0;
  private relogio = { segundo: 0, guardar: GUARDAR, rota: 0 };

  static async abrir(jogo: JogoDaHistoria): Promise<Historia> {
    return new Historia(jogo, await carregarCidade(new URL('cidade/', document.baseURI).href));
  }

  private constructor(private readonly jogo: JogoDaHistoria, consulta: ConsultaCidade) {
    const { passeio, cena } = jogo;
    const { predios } = consulta;
    this.cidade = new CidadeDaHistoria(new Ruas(consulta.vias, consulta.cruzamentos), predios);
    this.correio = new Correio(this.cidade);
    this.parados = new CarrosParados(passeio, (id) => carroDe(id ?? jogo.opcoes.carro).ficha);
    this.parados.aoMudar = () => this.desenharParados();
    this.mundo = new MundoFisico(passeio, {
      aoOlhar: (l) => this.motor.passo(l),
      carros: this.parados,
      pe: () => (jogo.aPe.fora ? jogo.aPe.quem : null),
      passando: () => this.gente.passando(),
    });
    this.motor = new Motor(lerCaderno(), this.cidade, this.mundo, this.correio.missaoDe);
    const chao = (x: number, z: number) => passeio.mundo.alturaAbaixo(x, 600, z, 800);
    this.gente = new GenteDaHistoria(cena, jogo.bordo, () => this.parados.formas(), chao);
    this.placas = new Placas(cena, this.cidade, chao);
    const trabalho = new TurnoEmOutroMapa(this.cidade.marco('restaurante').porta);
    this.rotina = new Rotina(this.doDia, this.motor, this.cidade, trabalho);
    this.celular = new Celular(this.motor, this.correio, this.cidade, predios, this.rotina);
    this.celular.aoMexer = (aberto) => this.pegarCelular(aberto);
    this.medir();
    this.mundo.saltou();
    const { motor } = this;
    motor.ouvintes = {
      falou: (quem, texto) => this.legenda.dizer(quem, motor.nome(quem), texto),
      recado: (de, texto) => this.chegou(de, texto),
      acabou: (fim) => {
        this.bilhete.acabou(fim);
        this.correio.acabou();
      },
      mudou: () => this.mudou(),
    };
    jogo.hud.raiz.append(this.ponteiro.raiz, this.legenda.raiz, this.bilhete.raiz, this.celular.raiz);
    addEventListener('keydown', (e) => this.tecla(e));
    addEventListener('pagehide', () => this.salvar());
    // botão com foco responderia ao Espaço, que é o freio de mão
    jogo.hud.raiz.addEventListener('click', () => (document.activeElement as HTMLElement | null)?.blur());
    trabalho.voltou();
    this.rotina.abrir();
    this.mudou();
  }

  /** O que o dia pede ao jogo, com os carros e o personagem daqui. */
  private readonly doDia: JogoDoDia = ((h: Historia) => ({
    get andando() {
      const { quem } = h.jogo.aPe;
      return quem.modo === 'aPe' && !quem.ocupado ? quem : null;
    },
    get ateUmCarro() {
      const { quem } = h.jogo.aPe;
      return h.parados.perto(quem.x, quem.z, 0.9) ? 0 : quem.ateOCarro;
    },
    get meuCarro() {
      return h.parados.meu;
    },
    levarCarro: (onde: Pose) => h.parados.levarMeu(onde),
    porDePe: (onde: Pose) => {
      const { x, z, rumo } = onde;
      const y = h.jogo.passeio.mundo.alturaAbaixo(x, topo(onde), z, 800);
      if (y !== null) h.jogo.aPe.porEm({ x, z, rumo, y });
    },
    noEscuro: (texto: string, trocar: () => void) => h.jogo.noEscuro(texto, () => {
      trocar();
      h.mundo.saltou();
      h.salvar();
    }),
    cartao: (titulo: string, texto: string, nota: number, saldo: number) => h.bilhete.cartao(titulo, texto, nota, saldo),
  }))(this);

  /** Guarda o progresso com o lugar em que ele está. */
  private salvar(): void {
    const { aPe: { fora, quem } } = this.jogo;
    const { meu, aoVolante } = this.parados;
    const c: Caderno = this.motor.caderno;
    const andando = fora ? { x: quem.x, y: quem.pe[1], z: quem.z, rumo: quem.andante.rumo } : null;
    // quem para de jogar no carro dos outros volta de pé, ao lado dele
    const { pos, rot } = this.jogo.passeio.foto();
    const [rumo, lado] = [rumoDe(rot), this.jogo.passeio.ficha.largura / 2 + 0.7];
    c.onde = { carro: meu, pe: andando ?? (aoVolante === 'meu' ? null : { x: pos[0] + Math.cos(rumo) * lado, y: pos[1], z: pos[2] - Math.sin(rumo) * lado, rumo }) };
    salvarCaderno(c);
  }

  private tecla(e: KeyboardEvent): void {
    if (e.repeat || e.metaKey || e.ctrlKey || e.altKey || this.jogo.tela !== 'jogando') return;
    if (e.code === 'Tab') return this.celular.alternar();
    const n = /^(?:Digit|Numpad)([1-9])$/.exec(e.code)?.[1];
    if (!n) return;
    if (this.celular.aberto) this.celular.numero(Number(n));
    else this.responder(Number(n));
  }

  private responder(n: number): void {
    const o = this.motor.ativa?.pergunta?.opcoes[n - 1];
    if (o) this.motor.responder(o.id);
  }

  private pegarCelular(aberto: boolean): void {
    this.jogo.hud.raiz.classList.toggle('comCelular', aberto);
    this.jogo.soltarPonteiro(aberto);
    this.relogio.rota = 0;
  }

  private chegou(de: string, texto: string): void {
    if (this.celular.aberto) return;
    this.jogo.som.celular();
    // a pergunta tem o bilhete dela, que fica até a resposta
    if (this.motor.ativa?.pergunta?.texto !== texto) this.bilhete.chegou(de, this.motor.nome(de), texto);
  }

  private mudou(): void {
    this.celular.mudou();
    this.relogio.rota = 0;
    this.relogio.guardar = Math.min(this.relogio.guardar, 0.5);
    const q = this.motor.ativa?.pergunta ?? null;
    if (q === this.pergunta) return;
    this.pergunta = q;
    this.bilhete.perguntar(q, q ? this.motor.nome(q.de) : '', (id) => this.motor.responder(id));
  }

  private medir(): void {
    const { largura, comprimento } = this.jogo.passeio.ficha;
    this.motor.medidas = { largura, comprimento };
  }

  /** O carro parado ao alcance de quem está a pé, se está mais perto que o dele. */
  get outroCarro(): { id: string; dica: string } | null {
    const { quem } = this.jogo.aPe;
    if (quem.modo !== 'aPe' || quem.ocupado) return null;
    const id = this.parados.perto(quem.x, quem.z, Math.min(ALCANCE, quem.ateOCarro));
    if (!id) return null;
    const dono = this.motor.atual?.carros?.[id]?.dono;
    return { id, dica: id === 'meu' ? 'entrar no seu carro' : dono ? `entrar no carro: ${dono}` : 'entrar no carro' };
  }

  /** O jogador fica com outro carro; o que ele usava fica parado onde está. */
  assumir(id: string): boolean {
    const posto = this.parados.postos.get(id);
    if (!posto?.assentado) return false;
    const deAntes = this.corDaVez;
    const visual: Visual = posto.cor ? { cor: posto.cor } : (lerVisuais()[posto.ficha.id] ?? {});
    this.jogo.trocarDeCarro(posto.ficha, visual, (retrovisores) => void this.parados.assumir(id, deAntes, retrovisores));
    this.corDaVez = posto.cor;
    return true;
  }

  /** O carro em uso é outro, por ter entrado nele ou por tê-lo trazido da garagem. */
  trocouDeCarro(): void {
    this.gente.assumir(this.jogo.bordo);
    this.mundo.saltou();
    this.mundo.calibrar();
    this.medir();
  }

  /** Os parados mudaram: o desenho deles se refaz, e quem anda a pé fica sabendo. */
  private desenharParados(): void {
    const { cena, multidao } = this.jogo;
    multidao.trocarEstorvos(new Estorvos(this.parados.formas()));
    if (this.desenhados) {
      cena.remove(this.desenhados.grupo);
      this.desenhados.descartar();
    }
    const objetos: Objeto[] = [];
    for (const p of this.parados.postos.values()) {
      if (!p.assentado) continue;
      const { pos, rot } = p.assentado;
      objetos.push({ nome: 'carro', pos, rot, forma: { tipo: 'carro', ficha: p.ficha, cor: p.cor ?? this.jogo.pinturaDe(p.ficha.id) } });
    }
    this.desenhados = criarEstacionados(objetos);
    cena.add(this.desenhados.grupo);
  }

  /** A vida anda com o jogo; parado no menu, nada disto é chamado. */
  passo(dt: number): void {
    const { motor, relogio: r, jogo } = this;
    const { pos } = jogo.passeio.foto();
    this.rotina.passo(dt);
    if (livre(motor.caderno.dia)) this.correio.passo(dt, motor);
    this.gente.atualizar(dt, motor);
    this.legenda.passo(dt);
    this.bilhete.passo(dt, this.celular.aberto);
    if (this.mundo.toques > this.batidas) jogo.som.batida(this.mundo.pancada);
    this.batidas = this.mundo.toques;
    if ((r.segundo -= dt) <= 0) {
      r.segundo = 1;
      this.parados.conferir();
      this.placas.atualizar(pos[0], pos[2]);
      this.marcar();
      const { andando } = this.doDia;
      if (andando && livre(motor.caderno.dia)) this.correio.passou(andando, motor);
    }
    if ((r.guardar -= dt) <= 0) {
      r.guardar = GUARDAR;
      this.salvar();
    }
  }

  private get deSempre(): Marca[] {
    return [{ tipo: 'casa', ...this.rotina.casa.porta }, { tipo: 'trabalho', ...this.cidade.marco('restaurante').porta }];
  }

  /** O mapa pequeno: casa, trabalho e quem está esperando. */
  private marcar(): void {
    this.jogo.minimapa.marcas = [...this.deSempre, ...this.motor.destinos.map(({ x, z }) => ({ tipo: 'destino' as const, x, z }))];
  }

  /** Depois que o carro foi posto na cena. */
  desenhar(dt: number): void {
    const { motor, jogo } = this;
    this.gente.desenhar(dt);
    this.ponteiro.mostrar(motor.caderno.tanque);
    jogo.dia = naTela(motor.caderno.dia, motor.caderno.dinheiro);
    jogo.luz.mostrar(motor.caderno.dia.minuto);
    this.ponteiro.raiz.hidden = this.parados.aoVolante !== 'meu' || jogo.aPe.fora;
    if (!this.celular.aberto) return;
    const { pos, rot } = jogo.passeio.foto();
    const carro: Pose = { x: pos[0], z: pos[2], rumo: rumoDe(rot) };
    const { fora, quem } = jogo.aPe;
    const jogador: Pose = fora ? { x: quem.x, z: quem.z, rumo: quem.andante.rumo } : carro;
    const { destinos } = motor;
    const longe = destinos.map((d) => Math.hypot(d.x - jogador.x, d.z - jogador.z));
    if ((this.relogio.rota -= dt) <= 0) {
      this.relogio.rota = REFAZER_ROTA;
      this.rota = this.caminho(jogador, destinos[longe.indexOf(Math.min(...longe))]);
    }
    const gente = Object.entries(motor.ativa?.pessoas ?? {}).flatMap(([id, p]) => (p.onde === 'abordo' || p.onde === 'foi' ? [] : [{ x: p.x, z: p.z, cor: corDe(id), letra: motor.nome(id)[0]!.toUpperCase() }]));
    this.celular.quadro(dt, {
      jogador, aPe: fora, carro: fora ? carro : this.parados.aoVolante === 'meu' ? null : this.parados.meu,
      outros: Object.entries(this.parados.onde).flatMap(([id, p]) => (id === this.parados.aoVolante ? [] : [p])), gente, destinos, rota: this.rota, marcas: this.deSempre,
    }, destinos.length ? Math.min(...longe) : null);
  }

  /** Um caminho possível pelas ruas, na mão certa. O jogador vai por onde quiser. */
  private caminho(de: Pose, ate: { x: number; z: number } | undefined): NoMapa['rota'] {
    const { ruas } = this.cidade;
    const [a, b] = [de, ate].map((p) => p && ruas.perto(p.x, p.z, (i) => ruas.ligadas.has(i)));
    if (!a || !b) return [];
    const r = ruas.rota(a, b);
    return r ? ruas.pontos(r, 6) : [];
  }
}
