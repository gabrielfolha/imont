import { type PerspectiveCamera, Vector3 } from 'three';
import type { ModeloCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import { type V3, girar, ponto, rumoDe, soma } from '../fisica/matematica';
import { carroDe } from '../garagem/catalogo';
import { montarCarro, visualNaRua } from '../garagem/modelos';
import { lerVisuais } from '../garagem/visual';
import { escreverMetros } from '../jogo/falta';
import { PASSO } from '../jogo/partida';
import { farolDoJogador } from '../noite/farol';
import { menorAngulo } from '../pessoas/anim/passos';
import { type Forma2, distancia, formaDoCarro } from '../pessoas/mente/plano';
import { type CarroVisto, carroNaRua } from '../pessoas/mente/transito-perto';
import type { CarroComPortas } from '../pessoas/pela-porta';
import { coisasEmVolta } from '../real/ir-agora';
import type { JogoReal } from '../real/jogo-real';
import { Ouvido } from '../som/ouvido';
import type { Falante } from '../tela/baloes';
import type { Dia } from '../tela/relogio-dia';
import { Amigo } from './amigo';
import { Boneco, roupaDoAmigo } from './boneco';
import { CarroDoAmigo } from './carro-do-amigo';
import { Chegada, type QuemChega } from './chegada';
import { CorposDosAmigos } from './corpo-do-amigo';
import { type CarroNaRede, type Estado, type EstadoDaPessoa, LUZ } from './mensagens';
import { euMesmo, meuCarro } from './meu-estado';
import { atrasDaPorta } from './la-dentro';
import { RuaDividida } from './rua-dividida';
import { type Membro, type OuvinteDaSala, Sala } from './sala';
import { BuzinaDeCarro, MotorDoAmigo } from './som';
import { type NaLista, type NomeNaTela, Nomes } from './tela';
import type { Falha } from './transporte';

/** De quanto em quanto tempo cada um conta onde está, em segundos: em movimento, quieto, e sem quadro nenhum sendo desenhado. */
const CONTA = { andando: 1 / 15, quieto: 0.6, escondido: 0.8 } as const;
/** Um quadro pode cair um pouco antes da hora: não espera o seguinte por isso. */
const FOLGA = 0.004;
/** De quão perto da lataria se pega carona, em metros, e até que velocidade do carro, em m/s. */
const CARONA = { alcance: 1.6, parado: 0.4 } as const;
/** Perto assim, em metros, o trânsito e a gente daqui enxergam o carro e a pessoa do amigo: até onde os carros daqui chegam perto dele. */
const ESTORVA = 210;
/** Quem deitou e andou mais que isto, em metros, levantou. */
const LEVANTOU = 1.6;
/** Por quantos segundos fica o balão do que ele disse, e a que distância, em metros, ainda se ouve o motor dele. */
const [BALAO, OUVE] = [6, 70];

/** Um amigo e tudo que é dele na cena. */
interface NaRua {
  readonly m: Membro;
  readonly amigo: Amigo;
  carro: CarroDoAmigo;
  boneco: Boneco;
  /** A roupa com que o corpo dele foi feito. */
  veste: string;
  /** O carro dele, como quem passa pela porta precisa; nulo enquanto as portas não estão na tela. */
  portas: CarroComPortas | null;
  foto: FotoCarro | null;
  cor: string;
  fala: { texto: string; ate: number } | null;
  buzinando: boolean;
  /** Está num prédio que aqui não está aberto: a porta por onde entrou, com a altura do nome. */
  dentro: V3 | null;
  /** O último lugar da rua em que se viu a pessoa dele. */
  fora: V3 | null;
  readonly buzina: BuzinaDeCarro;
  readonly motor: MotorDoAmigo;
}

/** O que a tela precisa saber da sala. */
export interface AvisosDaSala {
  mudou(): void;
  falou(nome: string, cor: string, texto: string): void;
  falhou(porque: Falha): void;
}

const agora = (): number => performance.now() / 1000;

/** O carro visto do banco do passageiro: tudo igual, com o olho do outro lado. */
const doLado = new WeakMap<ModeloCarro, ModeloCarro>();
function vistoDoLado(m: ModeloCarro): ModeloCarro {
  let v = doLado.get(m);
  if (!v) {
    const { x, y, z } = m.olhoMotorista;
    doLado.set(m, (v = Object.create(m, { olhoMotorista: { value: new Vector3(-x, y, z) } }) as ModeloCarro));
  }
  return v;
}

/** Quem joga junto nesta cidade: liga a sala ao jogo de cada um. Só existe com alguém numa sala, e nada daqui mexe no que é guardado. */
export class NaCidade implements OuvinteDaSala {
  readonly sala: Sala;
  private readonly todos = new Map<Membro, NaRua>();
  private readonly corpos: CorposDosAmigos;
  private readonly ouvido = new Ouvido();
  private readonly etiquetas = new Nomes();
  private readonly relogio: ReturnType<typeof setInterval>;
  private readonly chegada: Chegada;
  private readonly contei = { carro: -1e3, pessoa: -1e3, modo: '', rumo: 0, mexia: false };
  private meu = '';
  private olhar = 0;
  /** O carro de amigo ao alcance da mão. */
  private perto: NaRua | null = null;
  /** Quem joga vai no banco do passageiro deste. */
  private de: NaRua | null = null;
  /** A câmera do jogo é a do carro dele. */
  private filmando = false;
  /** Onde quem joga se deitou, esperando os outros. */
  private cama: [number, number] | null = null;
  private minhasPortas: CarroComPortas | null = null;
  private buzinei = false;
  /** Os carros e as pessoas dos amigos, e os carros da rua deles, como o trânsito daqui os vê. */
  vistos: CarroVisto[] = [];
  /** O trânsito e a gente de todos; nula enquanto a rua daqui não foi montada. */
  rua: RuaDividida | null = null;
  /** Milissegundos que isto custou nos últimos quadros, para as medições. */
  custo = 0;
  /** O mesmo, só da parte do trânsito e da gente de todos. */
  custoDaRua = 0;

  constructor(private readonly jogo: JogoReal, quem: { sessao: string; nome: string }, criou: boolean, private readonly avisos: AvisosDaSala) {
    this.sala = new Sala({ ...quem, carro: this.meuNaRede(), veste: jogo.aPe.quem.veste }, criou, jogo.dia?.minutos ?? 720, this, agora);
    this.chegada = new Chegada(this.deQuemChega());
    jogo.hud.raiz.prepend(this.etiquetas.raiz);
    const { passeio } = jogo;
    this.corpos = new CorposDosAmigos(passeio.mundo);
    this.corpos.carros = () => passeio.frota.carros.map(({ carro, objeto }) => ({ objeto, ficha: carro.ficha, foto: () => carro.foto(), cede: () => 0 }));
    // com a aba escondida ou a garagem aberta não há quadro, e a sala continua
    this.relogio = setInterval(() => {
      this.sala.passo();
      const t = agora();
      this.rua?.conferir(t);
      if (t - this.contei.carro > CONTA.escondido) this.contarCarro(t, false);
      if (t - this.contei.pessoa > CONTA.escondido) this.contarPessoa(t, false);
    }, 200);
  }

  // o que chega da sala

  chegou(m: Membro): void {
    const { jogo } = this;
    const amigo = new Amigo(m);
    this.corpos.donos.add(amigo);
    this.todos.set(m, {
      m, amigo, carro: this.carroDoAmigo(amigo, m), boneco: this.novoBoneco(m, amigo.cor), veste: JSON.stringify(m.veste), portas: null, foto: null, cor: amigo.cor, fala: null, buzinando: false, dentro: null, fora: null,
      buzina: new BuzinaDeCarro(jogo.som, 330 + ((m.sessao.charCodeAt(0) * 53) % 9) * 14), motor: new MotorDoAmigo(jogo.som),
    });
    jogo.hud.avisar(`${m.nome} entrou na sala`, 'bom', 3);
    this.avisos.mudou();
  }

  private carroDoAmigo({ ficha }: Amigo, { carro }: Membro): CarroDoAmigo {
    const { jogo } = this;
    return new CarroDoAmigo(jogo.cena, ficha, carro!, (so) => jogo.aprontar(so));
  }

  private novoBoneco({ veste }: Membro, cor: string): Boneco {
    const { mundo } = this.jogo.passeio;
    return new Boneco(this.jogo.cena, roupaDoAmigo(veste, cor), (x, z, de, ate) => {
      const livre = mundo.livre([x, de, z], [0, -1, 0], ate);
      return livre >= ate - 1e-6 ? null : de - livre;
    });
  }

  sumiu(m: Membro, volta: boolean): void {
    const d = this.todos.get(m);
    if (!d) return;
    this.rua?.sumiu(m);
    if (this.de === d) this.cair();
    this.jogo.hud.avisar(volta ? `${m.nome} perdeu a ligação` : `${m.nome} saiu da sala`, '', 3);
    this.esconder(d);
    if (!volta) this.tirar(d);
    this.avisos.mudou();
  }

  private esconder(d: NaRua): void {
    d.carro.esconder();
    d.boneco.esconder();
    d.portas = d.foto = d.dentro = null;
    d.buzinando = false;
    d.buzina.tocar(0, 0);
    d.motor.destruir();
  }

  private tirar(d: NaRua): void {
    this.corpos.tirar(d.amigo);
    d.carro.destruir();
    d.boneco.destruir();
    this.todos.delete(d.m);
  }

  voltou(m: Membro): void {
    this.jogo.hud.avisar(`${m.nome} voltou`, 'bom', 3);
    this.avisos.mudou();
  }

  estado(m: Membro, e: Estado, em: number): void {
    this.todos.get(m)?.amigo.chegou(e, em);
  }

  outros(m: Membro, dados: ArrayBuffer, em: number): boolean {
    const [x, z] = this.aqui;
    return this.rua?.receber(m, dados, em, { x, z }) ?? true;
  }

  /** Onde está quem joga: a pessoa, ou o carro que ela dirige. */
  private get aqui(): [x: number, z: number] {
    const { aPe: { fora, quem }, passeio } = this.jogo;
    if (fora) return [quem.x, quem.z];
    const { pos } = passeio.foto();
    return [pos[0], pos[2]];
  }

  /** O que a chegada olha e muda no jogo daqui. */
  private deQuemChega(): QuemChega {
    const { jogo, sala, todos } = this;
    const { aPe, cameras, consulta: mapas, entrada, interiores, passeio } = jogo;
    const saltou = () => jogo.historia?.saltou();
    return {
      mapas,
      get ordem() {
        return sala.ordem;
      },
      get pessoa() {
        const { quem } = aPe;
        return quem.modo === 'aPe' && !interiores.dentro ? { x: quem.x, z: quem.z, rumo: quem.andante.rumo } : null;
      },
      get carro() {
        return { ...passeio.foto(), ficha: passeio.ficha, andando: Math.abs(passeio.carro.velocidade) > 0.3 };
      },
      amigos: () => [...todos.values()].filter(({ m }) => !m.sumido).map(({ m, amigo: { ficha, carro, pessoa: { ultimo: e } } }) => ({
        ordem: m.ordem, ficha, carro: carro.ultimo && carro.em(agora()),
        pessoa: e?.modo === 'aPe' && !e.noPredio && Math.hypot(e.vx, e.vz) < 0.2 ? { x: e.pos[0], z: e.pos[2] } : null,
      })),
      coisas: (onde, semOCarro) => coisasEmVolta(jogo, onde, semOCarro ? passeio.dele : null),
      porDePe: (p) => {
        const y = passeio.mundo.alturaAbaixo(p.x, mapas.altura(p.x, p.z) + 1.5, p.z, 10);
        if (y === null) return false;
        aPe.comecar(p, y);
        saltou();
        return true;
      },
      estacionar: (p) => {
        if (!passeio.colocar(p.x, p.z, p.rumo)) return false;
        if (passeio.dirigindo) {
          passeio.cambio.estacionar();
          if (passeio.cambio.modo === 'manual') entrada.puxarFreio();
          cameras.zerar();
        }
        saltou();
        return true;
      },
    };
  }

  trocouDeCarro(m: Membro): void {
    const d = this.todos.get(m);
    if (!d) return;
    const { amigo } = d;
    if (amigo.trocarDeCarro()) {
      if (this.de === d) this.cair();
      d.carro.destruir();
      d.carro = this.carroDoAmigo(amigo, m);
      d.portas = null;
    } else d.carro.vestir(m.carro!);
    // o número dele só é certo depois de ele falar com todos
    const veste = JSON.stringify(m.veste);
    if (amigo.cor !== d.cor || veste !== d.veste) {
      d.cor = amigo.cor;
      d.veste = veste;
      d.boneco.destruir();
      d.boneco = this.novoBoneco(m, d.cor);
    }
    this.avisos.mudou();
  }

  buzina(m: Membro, liga: boolean): void {
    const d = this.todos.get(m);
    if (d) d.buzinando = liga;
  }

  fala(m: Membro, texto: string): void {
    const d = this.todos.get(m);
    if (!d) return;
    d.fala = { texto, ate: agora() + BALAO };
    this.avisos.falou(m.nome, d.cor, texto);
  }

  deitou(): void {
    const { quantos, de } = this.sala.deitados;
    if (quantos > 0 && quantos < de) this.jogo.hud.avisar(`${this.sala.deitado ? 'Você deitou. A' : 'Alguém deitou. A'} noite passa quando todos dormirem: ${quantos} de ${de}`, '', 5);
  }

  amanheceu(): void {
    this.cama = null;
    this.jogo.historia?.rotina.dormir();
  }

  falhou(porque: Falha): void {
    this.avisos.falhou(porque);
  }

  // o que vai para a sala

  /** O carro da vez, como os outros precisam dele: nada de quem ele é nem de onde mora. */
  private meuNaRede(): CarroNaRede {
    const { dele } = this.jogo.passeio;
    const { ficha: { id }, fabrica } = montarCarro(carroDe(dele.carro.ficha.id));
    const { cor, acabamento, roda } = visualNaRua(dele, lerVisuais());
    return { id, cor: cor ?? fabrica.cor, acabamento: acabamento ?? fabrica.acabamento, roda: roda ?? null, placa: dele.identidade.placa };
  }

  private contarCarro(t: number, andando: boolean): void {
    this.contei.carro = t;
    this.sala.mandar(meuCarro(this.jogo.passeio, t, andando, farolDoJogador.alta > 0));
  }

  private contarPessoa(t: number, andando: boolean): void {
    this.contei.pessoa = t;
    const { elements: e } = this.jogo.cameras.camera.matrixWorld;
    this.sala.mandar(euMesmo(this.jogo.aPe, t, andando, this.de?.m.ordem ?? null, Math.atan2(-e[8]!, -e[10]!), this.jogo.interiores.dentro));
  }

  /** Quem dirige conta do carro; quem anda, de si. O que está quieto vai de vez em quando, para quem acabou de chegar. */
  private contar(t: number, jogando: boolean, roda: boolean): void {
    const { aPe: { quem }, passeio } = this.jogo;
    const { contei } = this;
    const anda = passeio.dirigindo || Math.abs(passeio.carro.velocidade) > 0.05;
    if (t - contei.carro > (roda && anda ? CONTA.andando : CONTA.quieto) - FOLGA) this.contarCarro(t, roda);
    // o que ele faz na porta é contado na hora
    const modo = `${quem.modo} ${jogando} ${this.jogo.interiores.dentro}`;
    const aPe = quem.modo === 'aPe' || quem.modo === 'indo';
    // virar no lugar também é andar, e a hora em que ele para é contada para o amigo não passar do ponto
    const mexe = jogando && aPe && (quem.andante.rapidez > 0.02 || Math.abs(menorAngulo(quem.andante.rumo - contei.rumo)) > 0.02);
    if (modo === contei.modo && mexe === contei.mexia && t - contei.pessoa < (mexe ? CONTA.andando : CONTA.quieto) - FOLGA) return;
    contei.modo = modo;
    contei.mexia = mexe;
    contei.rumo = quem.andante.rumo;
    this.contarPessoa(t, jogando);
  }

  // o que o jogo chama

  /**
   * Uma vez por quadro, com o carro daqui já no lugar e antes da câmera. Com o jogo parado os amigos continuam andando.
   * `roda`: a física e a rua daqui andaram neste quadro, ainda que com o jogo em pausa.
   */
  quadro(dt: number, jogando: boolean, x: number, z: number, roda: boolean): void {
    const comeco = performance.now();
    const { jogo } = this;
    const { passeio, cameras: { camera } } = jogo;
    const t = agora();
    this.corpos.seguir(x, z, t, passeio.entrePassos * PASSO);
    jogo.vida?.acertarFarois(this.sala.relogio);
    if (this.minhasPortas?.modelo !== jogo.modelo) this.minhasPortas = { ficha: passeio.ficha, modelo: jogo.modelo, foto: () => passeio.foto() };
    this.ouvido.atualizar(camera);
    for (const d of this.todos.values()) {
      if (d.m.sumido) continue;
      d.amigo.rolar(dt);
      d.foto = d.amigo.foto(t, roda ? passeio.entrePassos : null);
      if (d.foto) this.desenharCarro(d, d.foto, camera.position, dt);
      this.ouvir(d);
    }
    // só com todos os carros no lugar: um pode estar sentado no do outro
    for (const d of this.todos.values()) {
      const e = d.amigo.pessoa.ultimo;
      const p = d.m.sumido || !e ? null : d.amigo.pessoa.em(t);
      if (e && p) d.boneco.desenhar(dt, e, p, this.carroDe(d, e), camera.position, d.dentro !== null);
      if (d.fala && d.fala.ate < t) d.fala = null;
    }
    this.dividir(dt, t, x, z, roda);
    this.vistos = [...this.ver(x, z, t), ...(this.rua?.vistos ?? [])];
    if ((this.olhar -= dt) <= 0) {
      this.olhar = 0.15;
      this.reparar();
    }
    this.acompanharCarona();
    this.contar(t, jogando, roda);
    this.custo += (performance.now() - comeco - this.custo) * 0.05;
  }

  /** A rua é a mesma para todos: os carros e a gente de um são os dos outros. */
  private dividir(dt: number, t: number, x: number, z: number, roda: boolean): void {
    const { jogo } = this;
    if (!jogo.vida) return;
    this.rua ??= new RuaDividida(jogo.vida, jogo.som, jogo.passeio, this.corpos, (dados, para) => this.sala.mandarBytes(dados, para));
    const amigos = [...this.todos.values()].flatMap((d) => {
      const pos = d.m.sumido ? null : this.onde(d);
      return pos ? [{ m: d.m, pos, olhar: d.amigo.pessoa.ultimo?.olhar ?? d.amigo.pessoa.ultimo?.rumo ?? 0 }] : [];
    });
    const comeco = performance.now();
    this.rua.quadro(dt, t, { x, z, ordem: this.sala.ordem }, amigos, roda ? jogo.passeio.entrePassos : null, jogo.cameras.camera);
    this.custoDaRua += (performance.now() - comeco - this.custoDaRua) * 0.05;
  }

  private desenharCarro(d: NaRua, foto: FotoCarro, olho: Vector3, dt: number): void {
    d.carro.desenhar(d.amigo, foto, olho, dt, this.jogo.noite.carros, d === this.de);
    const { inteiro, naTela } = d.carro;
    if (naTela === null || naTela !== inteiro) d.portas = null;
    else if (d.portas?.modelo !== inteiro) d.portas = { ficha: d.amigo.ficha, modelo: inteiro, foto: () => d.foto! };
  }

  private ouvir(d: NaRua): void {
    if (!d.foto) return;
    const [x, , z] = d.foto.pos;
    const o = this.ouvido.de(x, z);
    if (!o) return;
    // a buzina vai longe
    d.buzina.tocar(d.buzinando ? Math.min(1, o.volume * 3) * 0.5 : 0, o.lado);
    d.motor.tocar(d.amigo.tem(LUZ.ligado) ? (d.amigo.carro.ultimo?.rpm ?? 0) : 0, d === this.de ? 0.8 : o.volume > 1 / (1 + (OUVE / 7) ** 2) ? o.volume : 0, d === this.de ? 0 : o.lado);
  }

  /** De quem é o carro em que ele está ou vai entrar: o dele, o de outro amigo ou o meu. */
  private carroDe(d: NaRua, { carona }: EstadoDaPessoa): CarroComPortas | null {
    if (carona === null) return d.portas;
    if (carona === this.sala.ordem) return this.minhasPortas;
    return this.doNumero(carona)?.portas ?? null;
  }

  private doNumero(ordem: number): NaRua | undefined {
    return [...this.todos.values()].find((d) => d.m.ordem === ordem);
  }

  /** Onde ele está: no carro dele, no de quem lhe deu carona ou a pé. */
  private onde(d: NaRua): V3 | null {
    const e = d.amigo.pessoa.ultimo;
    if (e?.modo === 'aPe') return d.amigo.pessoa.em(agora())!.pos;
    // de carona, vale o carro de quem o leva
    const carro = e && e.carona !== null ? (e.carona === this.sala.ordem ? null : this.doNumero(e.carona)) : d;
    if (carro === null) return this.jogo.passeio.foto().pos;
    return carro?.amigo.naRua ? carro.amigo.carro.em(agora()).pos : (e?.pos ?? null);
  }

  /** O carro e a pessoa de cada um, para o trânsito e a gente daqui não passarem por cima deles. */
  private ver(x: number, z: number, t: number): CarroVisto[] {
    const lista: CarroVisto[] = [];
    for (const { m, amigo, foto, dentro } of this.todos.values()) {
      if (m.sumido) continue;
      const u = amigo.carro.ultimo;
      if (foto && u && Math.hypot(foto.pos[0] - x, foto.pos[2] - z) < ESTORVA) {
        const [e, d] = [amigo.tem(LUZ.ladoE), amigo.tem(LUZ.ladoD)];
        lista.push({ ...carroNaRua(amigo.ficha, foto.pos, rumoDe(foto.rot), ponto(u.vel, girar(foto.rot, [0, 0, 1]))), re: amigo.tem(LUZ.re), seta: e === d ? 0 : e ? 1 : -1, alerta: e && d });
      }
      const p = amigo.pessoa.ultimo?.modo === 'aPe' && !dentro ? amigo.pessoa.em(t) : null;
      if (p && Math.hypot(p.pos[0] - x, p.pos[2] - z) < ESTORVA) lista.push({ forma: { tipo: 'caixa', x: p.pos[0], z: p.pos[2], rumo: p.rumo, hx: 0.25, hz: 0.25 }, vx: p.vx, vz: p.vz });
    }
    return lista;
  }

  /** Os carros dos amigos no chão, e os da rua deles: ninguém para em cima. */
  get formas(): Forma2[] {
    return [...[...this.todos.values()].flatMap(({ amigo, foto }) => (foto ? [formaDoCarro(amigo.ficha, foto.pos[0], foto.pos[2], rumoDe(foto.rot))] : [])), ...(this.rua?.formas ?? [])];
  }

  /** O que não precisa ser visto a cada quadro. */
  private reparar(): void {
    const { quem } = this.jogo.aPe;
    const meu = this.meuNaRede();
    const { veste } = quem;
    const escrito = JSON.stringify([meu, veste]);
    if (this.meu && this.meu !== escrito) this.sala.mudar({ carro: meu, veste });
    this.meu = escrito;
    if (this.cama && Math.hypot(quem.x - this.cama[0], quem.z - this.cama[1]) > LEVANTOU) this.deitar(false);
    this.chegada.passo(agora());
    this.perto = this.aoAlcance();
    for (const d of this.todos.values()) this.entrouNumPredio(d);
  }

  /** O prédio em que ele entrou pode não estar aberto aqui: ele some na porta, e o nome espera ali. */
  private entrouNumPredio(d: NaRua): void {
    const { amigo: { pessoa }, m } = d;
    if (m.sumido || pessoa.ultimo?.modo !== 'aPe') return void (d.dentro = d.fora = null);
    const { pos } = pessoa.em(agora())!;
    d.dentro = pessoa.ultimo.noPredio ? atrasDaPorta(this.jogo, pos, d.fora) : null;
    if (!pessoa.ultimo.noPredio) d.fora = pos;
  }

  // a hora

  /** Em sala o relógio da parede é o de todos. Os dias, o dinheiro e o que há para fazer continuam de cada um. */
  dia(d: Dia, noTurno: boolean): Dia {
    return noTurno || !this.sala.certa ? d : { ...d, minutos: this.sala.minuto };
  }

  /** Segundos desde a última noite da sala. */
  get acordadoHa(): number {
    return this.sala.acordadoHa;
  }

  get deitado(): boolean {
    return this.sala.deitado;
  }

  /** Sozinho na sala, a noite passa na hora. */
  deitar(sim: boolean): void {
    const { quem } = this.jogo.aPe;
    this.cama = sim ? [quem.x, quem.z] : null;
    this.sala.deitar(sim);
  }

  // a carona

  private aoAlcance(): NaRua | null {
    const { aPe: { quem }, passeio } = this.jogo;
    if (quem.modo !== 'aPe' || quem.ocupado || this.jogo.interiores.dentro) return null;
    let melhor: NaRua | null = null;
    let menor: number = CARONA.alcance;
    for (const d of this.todos.values()) {
      if (!d.foto || !d.portas || d.m.sumido) continue;
      const [x, y, z] = d.foto.pos;
      if (Math.abs(y - quem.pe[1]) > 1.6) continue;
      const longe = distancia(formaDoCarro(d.amigo.ficha, x, z, rumoDe(d.foto.rot)), quem.x, quem.z).d;
      if (longe < menor) [melhor, menor] = [d, longe];
    }
    return melhor && !passeio.frota.perto(quem.x, quem.z, Math.max(0.05, menor), quem.pe[1]) ? melhor : null;
  }

  /** Vai sentado no carro de um amigo. */
  get sentado(): boolean {
    return this.de !== null && this.jogo.aPe.quem.modo === 'dentro';
  }

  /** O que a tecla F faz agora por causa de um amigo. */
  get dica(): string | null {
    if (this.sentado) return 'descer do carro';
    return !this.de && this.perto ? `ir de carona com ${this.perto.m.nome}` : null;
  }

  /** Tecla F. Verdadeiro: já cuidou dela. */
  porta(): boolean {
    const { jogo } = this;
    const { quem } = jogo.aPe;
    const parado = ({ amigo }: NaRua) => Math.hypot(...(amigo.carro.ultimo?.vel ?? [0, 0, 0])) < CARONA.parado;
    if (this.de) {
      if (quem.modo !== 'dentro') return true;
      if (!parado(this.de)) jogo.hud.avisar('Espere o carro parar para descer', 'ruim', 2);
      else if (quem.descerDaCarona()) this.filmar(null);
      return true;
    }
    const d = this.aoAlcance();
    if (!d) return false;
    if (!parado(d)) jogo.hud.avisar('Espere o carro parar', 'ruim', 2);
    else if ([...this.todos.values()].some((o) => o.amigo.pessoa.ultimo?.carona === d.m.ordem && o.amigo.pessoa.ultimo?.modo !== 'aPe')) jogo.hud.avisar('O banco do passageiro está ocupado', 'ruim', 2);
    else if (d.m.ordem !== null && quem.pegarCarona(d.portas!)) this.de = d;
    else jogo.hud.avisar('Não dá para abrir a porta aqui', 'ruim', 2);
    return true;
  }

  /** O corpo de quem vai de carona anda com o carro: é dali que se desce, e é ali que a partida fica guardada. */
  private acompanharCarona(): void {
    const { de, jogo } = this;
    if (!de) return;
    const { quem } = jogo.aPe;
    if (quem.modo === 'aPe') {
      // desceu, desistiu ou foi levado para outro lugar
      quem.largarCarona();
      this.largar();
    } else if (quem.modo === 'dentro' && de.foto) {
      if (!this.filmando) this.filmar(de);
      quem.andante.caminhante.colocar(de.foto.pos);
      quem.andante.parar(rumoDe(de.foto.rot));
    }
  }

  /** A câmera passa a ser a de quem vai no carro dele ou, sem ninguém, volta a ser a de quem anda. */
  private filmar(d: NaRua | null): void {
    const { aPe, cameras, passeio } = this.jogo;
    this.filmando = d !== null;
    cameras.ficha = d?.amigo.ficha ?? passeio.ficha;
    cameras.zerar();
    if (!d) aPe.camera.comecar(aPe.quem.naPorta?.rumo ?? aPe.quem.rumo);
    if (cameras.nome !== 'motorista') aPe.voar(cameras.camera);
  }

  private largar(): void {
    this.de = null;
    if (this.filmando) this.filmar(null);
  }

  /** O carro sumiu com ele dentro: aparece de pé ali do lado. */
  private cair(): void {
    const { de, jogo } = this;
    if (!de) return;
    const { quem } = jogo.aPe;
    const f = de.foto;
    if (f) {
      const [x, y, z] = soma(f.pos, girar(f.rot, [-de.amigo.ficha.largura / 2 - 0.6, 0, 0]));
      quem.porEm(x, z, rumoDe(f.rot), y + 1.2);
    } else quem.porEm(quem.x, quem.z, quem.rumo);
    quem.largarCarona();
    this.largar();
    jogo.hud.avisar(`O carro de ${de.m.nome} saiu da rua`, '', 3);
  }

  /** De carona, a câmera é a do carro do amigo. Devolve se cuidou dela. */
  enquadrar(dt: number): boolean {
    const { de, jogo } = this;
    const m = de?.carro.naTela;
    if (!this.sentado || !m) return false;
    const { cameras, entrada } = jogo;
    const { vel } = de!.amigo.carro.ultimo!;
    const v = ponto(vel, girar(de!.foto!.rot, [0, 0, 1]));
    cameras.atualizar(cameras.nome === 'motorista' ? vistoDoLado(m) : m, v, { esquerda: entrada.tecla('KeyZ'), direita: entrada.tecla('KeyX'), tras: entrada.tecla('KeyV') }, jogo.ajustes, { re: v < -0.3, lado: 0, vao: 9 }, dt);
    return true;
  }

  /** O carro em que se vai de carona. */
  get levando(): ModeloCarro | null {
    return this.sentado ? this.de!.carro.naTela : null;
  }

  /** Para que lado o mapa pequeno fica virado, de carona. */
  get rumo(): number | null {
    return this.sentado && this.de!.foto ? rumoDe(this.de!.foto.rot) : null;
  }

  // a tela

  buzinar(sim: boolean): void {
    if (sim === this.buzinei) return;
    this.buzinei = sim;
    this.sala.buzinar(sim);
  }

  /** O que cada um disse, em cima da cabeça. */
  get falantes(): Falante[] {
    return [...this.todos.values()].flatMap((d): Falante[] => (d.fala && !d.m.sumido ? [{ onde: soma(this.alto(d), [0, 0.32, 0]), texto: d.fala.texto, bravo: false, zonza: false }] : []));
  }

  private alto(d: NaRua): V3 {
    if (d.dentro) return d.dentro;
    if (d.boneco.visivel) return d.boneco.alto;
    return d.foto ? soma(d.foto.pos, [0, d.amigo.ficha.altura + 0.22, 0]) : [0, -1e3, 0];
  }

  /** Os nomes na tela, depois de a câmera parar no lugar dela. */
  escrever(camera: PerspectiveCamera, largura: number, altura: number): void {
    this.etiquetas.atualizar(this.nomes, camera, largura, altura);
  }

  private get nomes(): NomeNaTela[] {
    return [...this.todos.values()].flatMap((d): NomeNaTela[] => {
      if (d.m.sumido || !(d.foto || d.boneco.visivel || d.dentro) || d === this.de) return [];
      const { carona = null, modo } = d.amigo.pessoa.ultimo ?? {};
      const passageiro = carona !== null && modo !== 'aPe';
      // quem vai do lado de quem joga não precisa de nome na frente da rua
      if (passageiro && carona === this.sala.ordem && modo === 'dentro') return [];
      const [x, y, z] = this.alto(d);
      // os dois do mesmo carro não escrevem um em cima do outro
      return [{ nome: d.dentro ? `${d.m.nome}, lá dentro` : d.m.nome, cor: d.cor, onde: [x, passageiro ? y + 0.42 : y, z] }];
    });
  }

  /** Cada amigo no mapa. */
  get noMapa(): { id: string; nome: string; cor: string; x: number; z: number }[] {
    return [...this.todos.values()].flatMap((d) => {
      const p = d.m.sumido ? null : this.onde(d);
      return p ? [{ id: d.m.id, nome: d.m.nome, cor: d.cor, x: p[0], z: p[2] }] : [];
    });
  }

  /** Quem está na sala, para a página do menu. */
  get lista(): NaLista[] {
    const [x, z] = this.aqui;
    return this.sala.amigos.flatMap((m) => {
      const d = this.todos.get(m);
      if (!d) return [];
      const p = m.sumido ? null : this.onde(d);
      const longe = p ? Math.hypot(p[0] - x, p[2] - z) : 0;
      return [{ id: m.id, nome: m.nome, cor: d.cor, onde: m.sumido ? 'sem ligação' : !p ? 'chegando' : d === this.de ? 'você está no carro dele' : `a ${escreverMetros(longe)}`, ir: p !== null && longe > 25 && d !== this.de }];
    });
  }

  /** "Ir até ele": o que impede, ou nulo se já foi. */
  irAte(id: string): string | null {
    const l = this.noMapa.find((a) => a.id === id);
    return l ? this.jogo.irAte(l) : 'Ele não está na rua agora';
  }

  sair(): void {
    clearInterval(this.relogio);
    if (this.de) this.cair();
    if (this.sala.deitado) this.deitar(false);
    this.sala.sair();
    this.rua?.sair();
    for (const d of [...this.todos.values()]) {
      this.esconder(d);
      this.tirar(d);
    }
    this.corpos.destruir();
    this.etiquetas.raiz.remove();
  }
}
