import { rumoDe } from '../fisica/matematica';
import { carregarCarro, catalogo } from '../garagem/catalogo';
import { montarCarro } from '../garagem/modelos';
import type { JogoReal } from '../real/jogo-real';
import type { Marca } from '../real/minimapa-real';
import { carregarRuas } from '../real/ruas';
import { type Caderno, lerCaderno, mexerDinheiro, salvarCaderno } from './caderno';
import { CarrosParados } from './carros-parados';
import { Bilhete, Legenda, corDe } from './celular/avisos';
import { Celular } from './celular/celular';
import type { NoMapa } from './celular/mapa';
import { Correio } from './correio';
import { livre, naTela } from './dia';
import { GenteDaHistoria } from './gente';
import { Guia } from './guia';
import type { CidadeDaHistoria } from './lugares';
import { cidadeInteira } from './malha';
import { Motor } from './motor';
import { type AoVolante, MundoFisico } from './mundo-fisico';
import { Placas } from './placas';
import type { Pose } from '../mapa/vaga';
import { topo } from './topo';
import { type JogoDoDia, Rotina } from './rotina';
import type { Trabalho } from './trabalho';
import { TurnoEmOutroMapa } from './turno-fora';

/** A menos disto da lataria (m), a tecla F é do carro, e não do portão. */
const NO_CARRO = 0.9;
/** De quanto em quanto tempo o progresso é guardado e o caminho no mapa se refaz, em segundos. */
const [GUARDAR, REFAZER_ROTA] = [5, 1.5];

/** O que a história usa de quem roda a cidade. */
export type JogoDaHistoria = { readonly passeio: AoVolante } & Pick<JogoReal, 'cena' | 'opcoes' | 'aPe' | 'bordo' | 'hud' | 'som' | 'tela' | 'minimapa' | 'soltarPonteiro' | 'noEscuro' | 'luz' | 'dia' | 'cuidado' | 'consulta' | 'turno' | 'casa' | 'interiores' | 'junto'>;

/** A história dentro da cidade: junta o motor, os convites, a gente, os carros e o celular, e conversa com o jogo por um lugar só. */
export class Historia {
  readonly motor: Motor;
  readonly correio: Correio;
  readonly celular: Celular;
  readonly parados: CarrosParados;
  readonly mundo: MundoFisico;
  readonly rotina: Rotina;
  /** A cidade toda: ruas, comércios e onde se para. */
  readonly cidade: CidadeDaHistoria;
  private readonly gente: GenteDaHistoria;
  private readonly placas: Placas;
  /** Para onde ele pediu o caminho no mapa. */
  readonly guia: Guia;
  private readonly legenda = new Legenda();
  private readonly bilhete = new Bilhete();
  private pergunta: object | null = null;
  private rota: NoMapa['rota'] = [];
  private batidas = 0;
  private relogio = { segundo: 0, guardar: GUARDAR, rota: 0 };

  static async abrir(jogo: JogoDaHistoria): Promise<Historia> {
    return new Historia(jogo, cidadeInteira(await carregarRuas(new URL('cidade/', document.baseURI).href), jogo.consulta));
  }

  private constructor(private readonly jogo: JogoDaHistoria, cidade: CidadeDaHistoria) {
    const { passeio, cena } = jogo;
    this.cidade = cidade;
    this.correio = new Correio(this.cidade);
    this.parados = new CarrosParados(passeio, (id) => (catalogo.find((c) => c.id === (id ?? jogo.opcoes.carro)) ?? catalogo[0]!).ficha);
    this.parados.jogador = () => this.aqui;
    // entrar nele depois não pode engasgar
    this.parados.aoPedir = ({ id }) => void carregarCarro(id).then(montarCarro).catch(() => undefined);
    this.mundo = new MundoFisico(passeio, {
      aoOlhar: (l) => this.motor.passo(l),
      carros: this.parados,
      pe: () => (jogo.aPe.fora ? jogo.aPe.quem : null),
      passando: () => this.gente.passando(),
    });
    const caderno = lerCaderno();
    const { cuidado } = jogo;
    cuidado.posses.bolso = {
      get dinheiro() {
        return caderno.dinheiro;
      },
      set dinheiro(v) {
        mexerDinheiro(caderno, v - caderno.dinheiro, 'Posto Último Gole');
      },
    };
    cuidado.aoServir = (o) => this.motor.servido(o);
    this.motor = new Motor(caderno, this.cidade, this.mundo, this.correio.missaoDe);
    const chao = (x: number, z: number) => passeio.mundo.alturaAbaixo(x, 600, z, 800);
    this.gente = new GenteDaHistoria(cena, jogo.bordo, (x, z, raio) => jogo.aPe.multidao.parados(x, z, raio, []), chao);
    this.placas = new Placas(cena, this.cidade, chao);
    const { turno } = jogo;
    if (turno) turno.devolverMeu = () => this.parados.devolverMeu();
    const fora = turno ? null : new TurnoEmOutroMapa(this.cidade.marco('restaurante').porta);
    const trabalho: Trabalho = turno ?? fora!;
    this.saberDosCarros(trabalho);
    this.rotina = new Rotina(this.doDia, this.motor, this.cidade, trabalho);
    this.guia = new Guia(this.cidade, () => this.rotina.casa, () => this.motor.destinos);
    this.guia.aoMudar = () => this.marcar();
    this.celular = new Celular(this.motor, this.correio, this.cidade, this.rotina);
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
    jogo.hud.raiz.append(this.legenda.raiz, this.bilhete.raiz, this.celular.raiz);
    addEventListener('keydown', (e) => this.tecla(e));
    addEventListener('pagehide', () => this.salvar());
    // botão com foco responderia ao Espaço, que é o freio de mão
    jogo.hud.raiz.addEventListener('click', () => (document.activeElement as HTMLElement | null)?.blur());
    fora?.voltou();
    this.rotina.abrir();
    this.mudou();
  }

  /** Em qual carro ele vai entrar e, entre dois lado a lado, qual o turno ou a missão quer. */
  private saberDosCarros(trabalho: Trabalho): void {
    const { aPe } = this.jogo;
    aPe.dono = (c) => trabalho.emCurso?.dono(c) ?? this.parados.donoDe(c);
    aPe.barrar = (c) => trabalho.emCurso?.barra(c) ?? null;
    this.motor.noTrabalho = (x, z) => trabalho.emCurso?.emCasa(x, z) ?? false;
    aPe.esperado = () => {
      const id = this.motor.carroEsperado;
      return trabalho.emCurso?.esperado ?? (id ? this.parados.carro(id) : null);
    };
  }

  /** O que o dia pede ao jogo, com os carros e o personagem daqui. */
  private readonly doDia: JogoDoDia = ((h: Historia) => ({
    get andando() {
      const { quem } = h.jogo.aPe;
      return quem.modo === 'aPe' && !quem.ocupado ? quem : null;
    },
    get ateUmCarro() {
      const { quem } = h.jogo.aPe;
      return h.jogo.passeio.frota.perto(quem.x, quem.z, NO_CARRO) ? 0 : quem.ateOCarro;
    },
    get interior() {
      return h.jogo.casa?.interior ?? null;
    },
    get meuCarro() {
      return h.parados.meu;
    },
    get sala() {
      return h.jogo.junto;
    },
    levarCarro: (onde: Pose) => h.parados.levarMeu(onde),
    porDePe: (onde: Pose) => {
      const { x, z, rumo } = onde;
      const y = h.jogo.passeio.mundo.alturaAbaixo(x, topo(onde), z, 800);
      if (y !== null) h.jogo.aPe.comecar({ x, z, rumo }, y);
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
    // dentro de um prédio, ele volta na calçada da frente: o interior só existe com alguém por perto
    const andando = this.jogo.interiores.naRua ?? (fora ? { x: quem.x, y: quem.pe[1], z: quem.z, rumo: quem.andante.rumo } : null);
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

  /** Onde o jogador está, a pé ou no carro. */
  get aqui(): Pose {
    const { aPe: { fora, quem }, passeio } = this.jogo;
    if (fora) return { x: quem.x, z: quem.z, rumo: quem.andante.rumo };
    const { pos, rot } = passeio.foto();
    return { x: pos[0], z: pos[2], rumo: rumoDe(rot) };
  }

  /** Ele foi levado para outro lugar pelo mapa: nada disso é batida, e o lugar novo já fica guardado. */
  saltou(): void {
    this.mundo.saltou();
    this.salvar();
    this.marcar();
    this.relogio.rota = 0;
  }

  /** O carro em uso é outro, por ter entrado nele ou por tê-lo trazido da garagem. */
  trocouDeCarro(): void {
    this.gente.assumir(this.jogo.bordo);
    this.mundo.saltou();
    this.mundo.pesar();
    this.medir();
  }

  /** A vida anda com o jogo; parado no menu, nada disto é chamado. */
  passo(dt: number): void {
    const { motor, relogio: r, jogo } = this;
    this.rotina.passo(dt);
    if (livre(motor.caderno.dia)) this.correio.passo(dt, motor);
    this.gente.atualizar(dt, motor);
    this.legenda.passo(dt);
    this.bilhete.passo(dt, this.celular.aberto);
    if (this.mundo.toques > this.batidas) jogo.som.batida(this.mundo.pancada);
    this.batidas = this.mundo.toques;
    this.guia.passo(dt, this.aqui, jogo.aPe.fora, jogo.passeio.carro.velocidade);
    if ((r.segundo -= dt) <= 0) {
      r.segundo = 1;
      this.parados.conferir();
      const { x, z } = this.aqui;
      this.placas.atualizar(x, z);
      this.marcar();
      const { andando } = this.doDia;
      // quem foi até lá quer conversa, mesmo antes do trabalho
      if (andando && motor.caderno.dia.turno !== 'dentro') this.correio.passou(andando, motor);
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
    const { marcado } = this.guia;
    const chamou = this.motor.destinos.map(({ x, z }) => ({ tipo: 'destino' as const, x, z }));
    // casa, trabalho e quem chamou já têm o desenho deles
    const bandeira = marcado && marcado.id !== 'casa' && marcado.id !== 'restaurante' && marcado.tipo !== 'chamou' ? [{ tipo: 'marcado' as const, x: marcado.x, z: marcado.z }] : [];
    this.jogo.minimapa.marcas = [...this.deSempre, ...chamou, ...bandeira];
  }

  /** Depois que o carro foi posto na cena. */
  desenhar(dt: number): void {
    const { motor, jogo } = this;
    this.gente.desenhar(dt);
    const { dia, dinheiro } = motor.caderno;
    const meu = naTela(dia, dinheiro);
    // em sala, o céu e o relógio são os mesmos para todos
    jogo.dia = jogo.junto?.dia(meu, dia.turno === 'dentro') ?? meu;
    jogo.luz.mostrar(jogo.dia.minutos);
    if (!this.celular.aberto) return;
    const { aqui: jogador, jogo: { aPe: { fora } } } = this;
    const { destinos } = motor;
    const longe = destinos.map((d) => Math.hypot(d.x - jogador.x, d.z - jogador.z));
    if ((this.relogio.rota -= dt) <= 0) {
      this.relogio.rota = REFAZER_ROTA;
      const perto = destinos[longe.indexOf(Math.min(...longe))];
      this.rota = perto ? this.guia.caminho(jogador, perto, fora) : [];
    }
    const gente = Object.entries(motor.ativa?.pessoas ?? {}).flatMap(([id, p]) => (p.onde === 'abordo' || p.onde === 'foi' ? [] : [{ x: p.x, z: p.z, cor: corDe(id), letra: motor.nome(id)[0]!.toUpperCase() }]));
    this.celular.quadro(dt, {
      jogador, aPe: fora, carro: !fora && this.parados.aoVolante === 'meu' ? null : this.parados.meu,
      outros: Object.entries(this.parados.onde).flatMap(([id, p]) => (!fora && id === this.parados.aoVolante ? [] : [p])), gente, destinos: this.guia.marcado ? [...destinos, { ...this.guia.marcado, marcado: true as const }] : destinos, rota: this.guia.marcado ? this.guia.rota : this.rota, marcas: this.deSempre,
    }, destinos.length ? Math.min(...longe) : null);
  }
}
