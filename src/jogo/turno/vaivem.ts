import type { CarroDaRua } from '../../fisica/frota';
import type { V3 } from '../../fisica/matematica';
import type { Pose } from '../../mapa/vaga';
import { contornoDe } from '../arredores';
import type { VagaMarcada } from '../../lugares/restaurante/vagas';
import { type Aceno, vagaNaMira } from './aceno';
import type { Ponto } from './caminho';
import { Chofer, caminhoBarrado } from './chofer';
import { Encalhados, contornoDaPose } from './encalhados';
import { FIM_DA_FAIXA, lugarNaFaixa, naFaixa } from './faixa';
import { comoObjeto } from './frota';
import { Indicado } from './indicado';
import { dentroDo, vagasLivres } from './lugar';
import type { MundoDoTurno } from './mundo';
import { cabeNaVaga } from './patio';
import type { Porta } from './porta';
import { ateAFaixa, naGuia, nascentes, ruaAfora, saindo } from './rua';
import type { Turno } from './turno';
import type { Visita } from './visita';

/** Mais perto que isto (m), quem está a pé vê o carro sumir. */
const DE_PERTO = 14;
/** O carro que chega espera até isto (s) para não aparecer do nada na frente de quem olha. */
const SEM_OLHAR = 6;
/** Do eixo de trás de quem aparece ao meio do cliente que vai na frente, no mínimo, em metros. */
const ATRAS_DELE = 9;
/** Do fim do caminho, os metros em que ele já está no lote, devagar. */
const DO_PORTAO = FIM_DA_FAIXA + 6;
/** Encostado na guia, chama com um toquinho; dali em diante, de tempos em tempos, cada vez mais bravo. */
const CHAMA = 12;
const DE_NOVO = 25;
/** Mais perto que isto (m) da curva do portão, já não dá para trocar de linha. */
const TROCA_DE_LINHA = 14;
/** Quanto espera na rua antes de reclamar de verdade, em segundos. */
export const RECLAMA = 75;
/** Por onde o manobrista sai com um carro para levar à porta: enquanto ele está ali, quem chega espera na guia. */
const SAINDO = { x0: -16.5, x1: -8.5, z0: -9, z1: 4.5 };
/** E por onde sai quem corta pelo portão de entrada, virado para a rua. Com ele manobrando aqui, seja para onde for, ninguém entra. */
const NA_ENTRADA = { x0: 6.3, x1: 13, z0: -7, z1: 15 };
/** Com o manobrista a menos disto (m), quem parou na faixa espera tantos segundos para ele dizer onde larga o carro. Quem ele chamou espera mais, e o primeiro do turno também: ainda há um aviso para ler. */
const [DO_LADO, ESPERA, ESPERA_CHAMADO] = [9.5, 3.5, 9];
/** De quão longe (m) o braço dele se vê. */
const VE_O_BRACO = 24;
/** Do portão para dentro (m) já dá para mandar parar. */
const DEPOIS_DO_PORTAO = 3.5;
/** De quanto em quanto tempo quem chega olha se a rua e a faixa estão livres, em segundos. */
const OLHA = 0.25;

export type Sinal = 'direita' | 'esquerda' | 'alerta';

interface Vindo {
  v: Visita;
  carro: CarroDaRua;
  chofer: Chofer;
  /** Para onde vai agora. */
  para: 'faixa' | 'guia' | 'vaga';
  /** A vaga que o manobrista apontou, e ele estacionando nela. */
  vaga: VagaMarcada | null;
  sozinho: Indicado | null;
  /** O manobrista acenou para ele vir, ou para largar o carro ali mesmo. */
  chamado: boolean;
  aqui: boolean;
  /** Segundos parado na faixa, olhando para o manobrista. */
  olha: number;
  /** Até onde da faixa vai o lugar dele, para quem vier depois. */
  ocupa: number;
  /** O meio dele na guia, em X. */
  naGuia: number;
  /** Quantas vezes já buzinou. */
  buzinou: number;
}

/** Os clientes ao volante: quem vem vindo pela rua até a faixa de entrega, quem espera na guia e quem vai embora. */
export class VaiVem {
  private readonly vindo: Vindo[] = [];
  private readonly saindo: { v: Visita; chofer: Chofer | null; carro: CarroDaRua }[] = [];
  /** O primeiro que perguntou onde larga o carro. */
  private primeiro: Visita | null = null;
  private olhou = 0;
  private readonly transito = new Encalhados();
  /** O que segura o próximo cliente, que já devia ter aparecido na rua. */
  segura: 'rua tomada' | 'faixa cheia' | 'à vista' | null = null;
  /** Há quanto tempo o próximo espera para aparecer sem ninguém ver. */
  private escondido = 0;
  /** Há lugar na faixa, mas um carro parado não deixa chegar até ela. */
  private fechado = false;
  /** Com `fechado`, o que o segura é um carro parado na passagem. */
  aoBuzinar: (v: Visita, carro: CarroDaRua, bravo: boolean, fechado: boolean) => void = () => undefined;
  /** Este vai esperar na rua: a faixa encheu ou, com `fechado`, há um carro na passagem. */
  aoEsperar: (v: Visita, fechado: boolean) => void = () => undefined;
  /** Este parou na faixa e olha para o manobrista: larga aqui ou numa vaga? */
  aoPerguntar: (v: Visita) => void = () => undefined;

  constructor(private readonly turno: Turno, private readonly porta: Porta, private readonly partida: MundoDoTurno) {}

  /** Os carros que já vão embora com o dono. */
  get indo(): readonly CarroDaRua[] {
    return this.saindo.map((s) => s.carro);
  }

  /** As luzes que os clientes ao volante estão usando agora. */
  get sinais(): { carro: CarroDaRua; sinal: Sinal }[] {
    return [
      ...this.vindo.flatMap(({ carro, chofer, para }): { carro: CarroDaRua; sinal: Sinal }[] => {
        if (para === 'guia') return [{ carro, sinal: chofer.parou ? 'alerta' : 'direita' }];
        return chofer.falta < DO_PORTAO + 16 && chofer.falta > 6 ? [{ carro, sinal: 'direita' }] : [];
      }),
      ...this.saindo.flatMap(({ carro, chofer }) => (chofer && !chofer.parou && carro.carro.velocidade < 3 ? [{ carro, sinal: 'esquerda' as const }] : [])),
    ];
  }

  /** Quem está parado na faixa, olhando para o manobrista, sem saber onde larga o carro. */
  get pergunta(): Visita | null {
    return this.vindo.find((o) => o.olha > 0 && !o.aqui && !o.vaga)?.v ?? null;
  }

  /** A vaga que o manobrista apontou para este, enquanto ele ainda está ao volante. */
  vagaDe(v: Visita): string | null {
    return this.vindo.find((o) => o.v === v)?.vaga?.nome ?? null;
  }

  private noMundo(c: readonly Ponto[]): Ponto[] {
    return c.map((p) => this.turno.sitio.ponto(p));
  }

  /** Os carros que ninguém está levando para lugar nenhum. */
  private get parados(): CarroDaRua[] {
    const { frota } = this.partida;
    return frota.carros.filter((c) => !this.vindo.some((o) => o.carro === c) && !this.saindo.some((o) => o.carro === c));
  }

  /** O meio do eixo de trás deste carro, no restaurante. */
  private eixo(c: CarroDaRua): Pose {
    const p = this.turno.sitio.poseDe(c);
    const meio = c.carro.ficha.entreEixos / 2;
    return { ...p, x: p.x - Math.sin(p.rumo) * meio, z: p.z - Math.cos(p.rumo) * meio };
  }

  /** Um lugar na faixa de entrega para este carro, vindo daqui. */
  private naFaixa(ficha: CarroDaRua['carro']['ficha'], de: Ponto, menos: Vindo | null = null) {
    const { turno: { sitio } } = this;
    const reservado = Math.max(0, ...this.vindo.filter((o) => o !== menos && o.para === 'faixa').map((o) => o.ocupa));
    const parados = this.parados.map((c) => ({ ficha: c.carro.ficha, pose: sitio.poseDe(c) }));
    return lugarNaFaixa(ateAFaixa(sitio, de, [...parados.map((p) => p.pose), ...this.encalhados]), ficha, parados, reservado, sitio.frente);
  }

  /** Os carros do trânsito que não saem do lugar, no restaurante. */
  private get encalhados(): Pose[] {
    return this.transito.parados.map((p) => this.turno.sitio.trazer(p));
  }

  /** O manobrista vem trazendo um carro para a rua, por um portão ou pelo outro. */
  get cruzando(): boolean {
    const { partida: { dirigindo, dele }, turno: { sitio } } = this;
    if (!dirigindo) return false;
    const { x, z, rumo, y } = sitio.poseDe(dele);
    if ((y ?? 0) > 1.4) return false;
    return dentroDo(SAINDO, x, z) || (dentroDo(NA_ENTRADA, x, z) && Math.cos(rumo) < -0.6);
  }

  /** Ninguém entra agora: alguém manobra na entrada, vem saindo por ela ou espera a vez de ir para a vaga que lhe apontaram. */
  private get ocupada(): boolean {
    const { partida: { dirigindo, dele }, turno: { sitio } } = this;
    if (this.cruzando || this.vindo.some((o) => o.sozinho || (o.vaga && o.chofer.parou))) return true;
    const { x, z, y } = sitio.poseDe(dele);
    return dirigindo && (y ?? 0) < 1.4 && dentroDo(NA_ENTRADA, x, z);
  }

  /** Quem está parado na rua ou na boca do portão. Os da faixa não contam: o lugar de quem chega já é atrás deles. */
  private get naRua(): (readonly [number, number])[][] {
    const { sitio } = this.turno;
    const daFrota = [...this.parados, ...this.indo].filter((c) => {
      const p = sitio.poseDe(c);
      return p.z < 4 && !naFaixa(p);
    }).map((c) => contornoDe(c.objeto));
    return [...daFrota, ...this.transito.parados.map(contornoDaPose)];
  }

  /** Um quadro. `pes` é onde o manobrista está, se está a pé. */
  passo(dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    for (const o of [...this.saindo]) this.despedir(o, dt, pes, aVista);
    const olha = (this.olhou += dt) >= OLHA;
    if (olha) {
      // quem procura o carro que chega o acha onde ele está, e não onde apareceu na rua
      for (const { v, carro } of this.vindo) v.carro.pose = this.turno.sitio.poseDe(carro);
      this.transito.olhar(this.olhou, this.partida.naRua ?? []);
      this.nascer(this.olhou, pes, aVista);
      this.desviar();
      this.olhou = 0;
    }
    for (const o of [...this.vindo]) this.chegar(o, dt, pes);
    this.turno.temFila = this.vindo.some((o) => o.para === 'guia' && o.chofer.parou);
  }

  /** O próximo cliente aparece no começo da rua, com ninguém olhando, se há para onde ir. */
  private nascer(dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { turno, partida } = this;
    const { sitio } = turno;
    const [v] = turno.porVir;
    this.segura = null;
    if (!v) return void (this.escondido = 0);
    const { ficha } = v.carro;
    const andando = [...this.vindo.map((o) => o.carro), ...this.indo, ...(partida.dirigindo ? [partida.dele] : [])].map((c) => sitio.poseDe(c));
    // nunca na frente de quem ainda vem pela rua: o lugar dele na faixa é antes
    const ultimo = Math.min(Infinity, ...this.vindo.map((o) => sitio.poseDe(o.carro)).filter((p) => p.z < 0).map((p) => p.x)) - ATRAS_DELE;
    const lugares = nascentes(sitio, [...this.parados.map((c) => sitio.poseDe(c)), ...this.encalhados], [...andando, ...this.transito.andando.map((p) => sitio.trazer(p))]).filter(([x]) => x < ultimo);
    if (!lugares.length) return void (this.segura = 'rua tomada');
    const meioDe = ([x, z]: Ponto): Pose => ({ x: x + ficha.entreEixos / 2, z, rumo: Math.PI / 2 });
    // de onde ninguém olha; sem lugar assim, depois de um tempo, do mais longe
    const de = lugares.find((l) => !aVista(sitio.noChao(meioDe(l), 0.5))) ?? lugares[0]!;
    const naFrente = this.vindo.filter((o) => o.para === 'guia');
    const direto = naFrente.length || this.ocupada ? null : this.naFaixa(ficha, de);
    const guia = this.lugarNaGuia(ficha, de);
    if (!direto && !guia) return void (this.segura = 'faixa cheia');
    if (aVista(sitio.noChao(meioDe(de), 0.5)) && (this.escondido += dt) < SEM_OLHAR) return void (this.segura = 'à vista');
    this.escondido = 0;
    v.carro.pose = meioDe(de);
    const carro = partida.chegar(comoObjeto(v.carro, sitio));
    const chofer = new Chofer(carro, this.noMundo((direto ?? guia)!.caminho), direto ? DO_PORTAO : 0, partida);
    const novo: Vindo = { v, carro, chofer, para: direto ? 'faixa' : 'guia', ocupa: direto?.ocupa ?? 0, naGuia: guia?.x ?? 0, buzinou: 0, vaga: null, sozinho: null, chamado: false, aqui: false, olha: 0 };
    this.vindo.push(novo);
    turno.chegou(v);
    // com ele a pé, o carro que chega já vem com as portas de verdade
    if (pes && !this.porta.passando) partida.escolher(carro);
    this.porta.vir(v, carro);
    if (!direto && !this.ocupada) this.aoEsperar(v, this.fechado);
  }

  /** O primeiro lugar livre na guia atrás de quem já espera, para quem vem daqui. Onde há trânsito ninguém para na rua: quem não cabe na faixa dá mais uma volta no quarteirão. */
  private lugarNaGuia(ficha: CarroDaRua['carro']['ficha'], de: Ponto, menos: Vindo | null = null) {
    const { turno: { sitio }, partida } = this;
    if (partida.naRua) return null;
    const ultimo = Math.min(Infinity, ...this.vindo.filter((o) => o !== menos && o.para === 'guia').map((o) => o.naGuia));
    const parados = this.parados.map((c) => sitio.poseDe(c));
    const encostado = -sitio.frente.guia - 1.2;
    return naGuia(sitio, ficha, de).find((g) => g.x < ultimo - 3 && !parados.some((p) => Math.abs(p.x - g.x) < 5 && Math.abs(p.z - encostado) < 1.6)) ?? null;
  }

  private chegar(o: Vindo, dt: number, pes: Pose | null): void {
    const { turno: { sitio }, porta } = this;
    const { v, carro, chofer } = o;
    chofer.passo(dt, pes);
    if (o.para === 'guia') {
      if (!chofer.parou) return;
      v.naRua += dt;
      if (v.naRua > (o.buzinou ? RECLAMA + (o.buzinou - 1) * DE_NOVO : CHAMA)) this.buzinar(o);
      return;
    }
    if (!chofer.parou) {
      if (chofer.preso > CHAMA + o.buzinou * DE_NOVO) this.buzinar(o);
      return;
    }
    if (o.vaga || o.sozinho) return this.estacionar(o, dt, pes);
    // o manobrista está logo ali: quem sabe ele quer o carro noutro lugar
    const { x, z } = sitio.poseDe(carro);
    const aqui = pes && sitio.trazer(pes);
    if (aqui && !o.aqui && Math.hypot(aqui.x - x, aqui.z - z) < DO_LADO && (o.olha += dt) < (o.chamado || this.primeiro === v ? ESPERA_CHAMADO : ESPERA)) {
      this.primeiro ??= v;
      if (o.olha <= dt) (porta.dizer(v, 'largoAqui'), this.aoPerguntar(v));
      return;
    }
    this.largar(o, pes);
  }

  /** Desce e larga a chave onde está. */
  private largar(o: Vindo, pes: Pose | null): void {
    const { turno: { sitio }, partida, porta } = this;
    const { v, carro } = o;
    // com ele a pé, o carro de quem chega é o que tem portas de verdade; e só uma pessoa por vez passa por elas
    if (pes && partida.dele !== carro) {
      if (porta.passando) return;
      partida.escolher(carro);
    }
    this.vindo.splice(this.vindo.indexOf(o), 1);
    v.carro.pose = sitio.poseDe(carro);
    if (o.sozinho) this.turno.sozinho(v);
    porta.chegar(v, carro);
  }

  /** Mandado para uma vaga: espera a entrada ficar livre, pensa e vai sozinho. */
  private estacionar(o: Vindo, dt: number, pes: Pose | null): void {
    const { turno: { sitio }, partida, porta } = this;
    const { v, carro } = o;
    if (!o.sozinho) {
      if (this.cruzando || this.vindo.some((q) => q !== o && (q.sozinho || (q.para === 'faixa' && !q.chofer.parou)))) return;
      o.sozinho = new Indicado(carro, o.vaga!, sitio, partida);
    }
    const { sozinho } = o;
    sozinho.passo(dt, pes);
    if (sozinho.preso > CHAMA + o.buzinou * DE_NOVO) this.buzinar(o);
    if (sozinho.como === 'manobrando') o.para = 'vaga';
    if (sozinho.como === 'desistiu') {
      porta.dizer(v, 'naoEntro');
      [o.vaga, o.sozinho, o.aqui] = [null, null, true];
    } else if (sozinho.como === 'parou') this.largar(o, pes);
  }

  /**
   * O que o braço do manobrista faria agora: apontar a vaga para onde ele olha a quem vem chegando ou acabou de parar, mandar
   * parar ali mesmo ou chamar quem ainda está na rua. Tudo em coordenadas do restaurante.
   */
  aceno(aqui: Pose, rumo: number): Aceno | null {
    const { turno: { sitio }, porta, partida: { frota } } = this;
    const longe = (o: Vindo) => ((p) => Math.hypot(p.x - aqui.x, p.z - aqui.z))(sitio.poseDe(o.carro));
    const [o] = this.vindo.filter((q) => q.para === 'faixa' && !q.vaga && !q.aqui && longe(q) < VE_O_BRACO).sort((a, b) => Number(b.chofer.parou) - Number(a.chofer.parou) || longe(a) - longe(b));
    if (!o) return null;
    const { v, chofer, carro } = o;
    const pose = sitio.poseDe(carro);
    const prometidas = this.vindo.map((q) => q.vaga);
    const vaga = vagaNaMira(aqui, rumo, vagasLivres(frota.carros.map((c) => sitio.poseDe(c))).filter((q) => !prometidas.includes(q)));
    if (vaga && cabeNaVaga(carro.carro.ficha, vaga)) {
      return { dica: `indicar a vaga ${vaga.nome}: ${v.dono}`, gesto: 'apontar', onde: sitio.levar(vaga.vaga), fazer: () => ((o.vaga = vaga), porta.dizer(v, 'aliSim')) };
    }
    const onde = sitio.levar(pose);
    if (chofer.parou) return { dica: `pode largar aqui: ${v.dono}`, gesto: 'parar', onde, fazer: () => void (o.aqui = true) };
    if (pose.z > DEPOIS_DO_PORTAO) return { dica: `mandar parar: ${v.dono}`, gesto: 'parar', onde, fazer: () => (chofer.deter(), void (o.aqui = true)) };
    return o.chamado ? null : { dica: `chamar: ${v.dono}`, gesto: 'chamar', onde, fazer: () => void (o.chamado = true) };
  }

  /** Quem vinha para a faixa e achou o caminho fechado vai para a guia, se ainda dá; e o primeiro da guia entra assim que abre lugar. */
  private desviar(): void {
    if (!this.vindo.length) return;
    const { naRua, ocupada: cruzando } = this;
    for (const o of this.vindo) {
      const { ficha } = o.carro.carro;
      if (o.para !== 'faixa' || o.chofer.parou || o.chofer.falta < DO_PORTAO + 4) continue;
      const barrado = o.chofer.barrado(naRua);
      if (!cruzando && !barrado) continue;
      const { x, z } = this.eixo(o.carro);
      const outro = !cruzando && o.chofer.falta > DO_PORTAO + TROCA_DE_LINHA ? this.naFaixa(ficha, [x, z], o) : null;
      if (outro && !caminhoBarrado(this.noMundo(outro.caminho), ficha, naRua)) {
        o.chofer.seguir(this.noMundo(outro.caminho), DO_PORTAO);
        continue;
      }
      const g = this.lugarNaGuia(ficha, [x, z], o);
      if (!g) continue;
      Object.assign(o, { para: 'guia', naGuia: g.x, ocupa: 0 });
      o.chofer.seguir(this.noMundo(g.caminho), 0);
      // atrás de um carro que está saindo pelo portão é só um instante, e ninguém precisa saber
      if (barrado) this.aoEsperar(o.v, (this.fechado = true));
    }
    const primeiro = this.vindo.find((o) => o.para === 'guia');
    if (!primeiro) return void (this.fechado = false);
    if (!primeiro.chofer.parou || cruzando) return;
    const { ficha } = primeiro.carro.carro;
    const { x, z } = this.eixo(primeiro.carro);
    const lugar = this.naFaixa(ficha, [x, z], primeiro);
    const caminho = lugar && this.noMundo(lugar.caminho);
    this.fechado = !!caminho && caminhoBarrado(caminho, ficha, naRua);
    if (!lugar || !caminho || this.fechado) return;
    Object.assign(primeiro, { para: 'faixa', ocupa: lugar.ocupa, buzinou: 0 });
    primeiro.chofer.seguir(caminho, DO_PORTAO);
  }

  private buzinar(o: Vindo): void {
    this.aoBuzinar(o.v, o.carro, o.buzinou > 0, this.fechado);
    o.buzinou++;
  }

  /** O dono está ao volante: sai pela rua, se o caminho dela está livre. */
  levar(v: Visita, carro: CarroDaRua): void {
    const { turno: { sitio }, partida } = this;
    const de = this.eixo(carro);
    const ate = ruaAfora(sitio, de, partida.frota.carros.filter((c) => c !== carro).map((c) => sitio.poseDe(c)));
    this.saindo.push({ v, carro, chofer: ate && new Chofer(carro, this.noMundo(saindo(de, ate)), 0, partida) });
  }

  /** Some no fim da rua, ou onde estiver quando ninguém está olhando. */
  private despedir(o: (typeof this.saindo)[number], dt: number, pes: Pose | null, aVista: (onde: V3) => boolean): void {
    const { partida: p } = this;
    const { v, carro, chofer } = o;
    chofer?.passo(dt, pes);
    const { pos } = carro.objeto;
    const longe = ({ objeto: { pos: q } }: CarroDaRua): number => (pes ? Math.hypot(pes.x - q[0], pes.z - q[2]) : Infinity);
    if (aVista(pos) || (chofer && !chofer.parou && longe(carro) < DE_PERTO)) return;
    if (carro === p.dele) {
      if (!pes || this.porta.passando) return;
      const [outro] = this.parados.sort((a, b) => longe(a) - longe(b));
      if (!outro) return;
      p.escolher(outro);
    }
    this.porta.despedir(v);
    p.tirar(carro);
    this.saindo.splice(this.saindo.indexOf(o), 1);
  }
}
