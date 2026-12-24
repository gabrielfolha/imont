import type { PerspectiveCamera } from 'three';
import type { V3 } from '../fisica/matematica';
import type { Vida } from '../real/vida';
import type { Visao } from '../real/visao';
import type { Forma2 } from '../pessoas/mente/plano';
import type { CarroVisto } from '../pessoas/mente/transito-perto';
import type { Som } from '../som/som';
import { anguloEntre } from '../transito/linha';
import type { Motorista } from '../transito/motorista';
import type { Via } from '../transito/rede';
import type { Passeio } from '../real/passeio';
import type { CorposDosAmigos } from './corpo-do-amigo';
import { type CarroDeFora, RuaDeFora } from './de-fora';
import { Espelho, type Reflexo } from './espelho';
import { GenteDeFora } from './gente-de-fora';
import { lerRemessa } from './remessa';
import { NAO_VE, Remetente } from './remetente';
import type { Membro } from './sala';

/** Em volta de quem joga, em metros: até onde os carros e a gente são daquele que chegou primeiro, e de onde em diante cada um tem os seus. */
const REPARTE = { carros: { todos: 60, nenhum: 230 }, gente: { todos: 25, nenhum: 105 } } as const;
/** Os que chegam por conta de um amigo contam na lotação daqui a menos disto, em metros: o mesmo raio em que os daqui vivem. */
const CONTA = { carros: 135, gente: 58 } as const;
/** De mais longe que isto, em metros, ninguém nota quem some. */
const NOTA = { carros: 150, gente: 85 } as const;
/** Uma remessa para quem está a mais que isto daqui não é para mim. */
const PARA_MIM = 420;
/** O amigo olha para onde a câmera dele aponta; a dele pode virar antes de eu saber. */
const ABERTURA = 1.35;
/** Este jogo está parado há mais que isto, em segundos: os amigos passam a cuidar da rua que era dele. */
const PAROU = 1.2;
/** Para um carro daqui assumir o lugar de um de fora: longe da faixa, torto para ela, e perto de outro. */
const ASSUME = { longe: 2.6, torto: 0.7, outro: 5 } as const;
/** Um carro parado do mapa a menos disto do meio de um de fora, em metros, é o mesmo carro. */
const MESMO = 1.5;

export interface AmigoNaRua {
  m: Membro;
  pos: V3;
  /** Para onde olha a câmera dele. */
  olhar: number;
}

/** Quanto do movimento em volta daqui é por conta de um amigo a `longe` metros: 1 é todo. */
export const quantoDele = (longe: number, { todos, nenhum }: { todos: number; nenhum: number }): number => Math.min(1, Math.max(0, (nenhum - longe) / (nenhum - todos)));

/** O mesmo para o último da lista, que está em ordem de chegada. Quem também recebe de alguém conta só pelo que ele mesmo põe na rua. */
export function deQuemEAntes(todos: readonly { x: number; z: number }[], faixa: { todos: number; nenhum: number }): number {
  const poe: number[] = [];
  for (const [k, a] of todos.entries()) poe.push(1 - Math.max(0, ...todos.slice(0, k).map((b, j) => quantoDele(Math.hypot(a.x - b.x, a.z - b.z), faixa) * poe[j]!)));
  return 1 - poe.at(-1)!;
}

/** O que já se montou para uma rua serve para a próxima sala. */
const montados = new WeakMap<Vida, { espelho: Espelho; gente: GenteDeFora }>();

/**
 * A mesma rua para todos. Quem chegou primeiro na sala simula os carros e a gente, e conta aos amigos os que estão perto
 * deles; os outros só mostram. Cada carro e cada pessoa tem um dono, do começo ao fim: quando dois jogadores se
 * encontram, o que cada um já tinha segue sendo dele até sair de vista, e o que é novo nasce só na rua do primeiro. Se o
 * dono some, o que está à vista passa a ser daqui e continua andando.
 */
export class RuaDividida {
  private readonly de = new Map<Membro, RuaDeFora>();
  private readonly reflexos = new Map<CarroDeFora, Reflexo>();
  private readonly olhos = new WeakMap<Membro, Visao>();
  private readonly espelho: Espelho;
  private readonly gente: GenteDeFora;
  private readonly remetente: Remetente;
  /** Quando a rua daqui andou pela última vez, e se já foi entregue aos amigos. */
  private andou = -1;
  private entregue = false;
  private olhar = 0;
  private dele = { carros: 0, gente: 0 };
  private recebidos = { carros: 0, gente: 0 };
  /** Carros e pessoas de amigos na tela, os que viraram daqui e os que foram contados, para as medições. */
  readonly contas = { assumidos: 0, seguiram: 0, vagas: 0 };

  constructor(private readonly vida: Vida, som: Som, passeio: Passeio, corpos: CorposDosAmigos, mandar: (dados: Uint8Array, para: string) => void) {
    let m = montados.get(vida);
    if (!m) montados.set(vida, (m = { espelho: new Espelho(vida, som, passeio), gente: new GenteDeFora(vida) }));
    ({ espelho: this.espelho, gente: this.gente } = m);
    this.espelho.usar(corpos, passeio);
    const { gente } = this;
    this.remetente = new Remetente({
      transito: vida.transito, pessoas: () => gente.daqui(), onde: (q) => vida.naTela.onde(q),
      *vazias() {
        const { vagas } = vida.visitas;
        if (vagas.foram.size === 0) return;
        for (const v of vagas.lista) {
          if (!vagas.foram.has(v.id)) continue;
          const [x, z] = vagas.ponto(v, 0, -1);
          yield { id: v.id, x, z };
        }
      },
    }, mandar);
    vida.repartir = ({ carros, gente: g }) => ({
      carros: Math.max(0, Math.min(Math.round(carros * (1 - this.dele.carros)), carros - this.recebidos.carros)),
      gente: Math.max(0, Math.min(Math.round(g * (1 - this.dele.gente)), g - this.recebidos.gente)),
    });
  }

  /** Chegou uma remessa. Devolve falso se ela não é uma. */
  receber(m: Membro, dados: ArrayBuffer, agora: number, eu: { x: number; z: number }): boolean {
    const r = lerRemessa(dados);
    if (!r) return false;
    if (r.tipo !== 'vagas' && r.itens.length > 0 && Math.hypot(r.x - eu.x, r.z - eu.z) > PARA_MIM) return true;
    let rua = this.de.get(m);
    if (!rua) this.de.set(m, (rua = new RuaDeFora(m.relogios)));
    rua.chegou(r, agora);
    return true;
  }

  /** Ele saiu, ou parou de responder. */
  sumiu(m: Membro): void {
    this.de.get(m)?.acabar();
  }

  /** Uma vez por quadro, com o trânsito daqui já no lugar. `entrePassos` é nulo com a física e a rua daqui paradas. */
  quadro(dt: number, agora: number, eu: { x: number; z: number; ordem: number | null }, amigos: readonly AmigoNaRua[], entrePassos: number | null, camera: PerspectiveCamera): void {
    const { vida, espelho } = this;
    const perto = amigos.filter((a) => Math.hypot(a.pos[0] - eu.x, a.pos[2] - eu.z) < NAO_VE);
    if ((this.olhar -= dt) <= 0) {
      this.olhar = 0.4;
      this.reparar(agora, eu, perto);
      if (vida.pronta) this.gente.aprontar();
    }
    this.enxergar(perto);
    if (!vida.pronta) return this.esperar(agora);
    if (entrePassos !== null) {
      this.andou = agora;
      if (this.entregue) this.recolher(perto);
      this.entregue = false;
    }
    espelho.comecarQuadro();
    this.recebidos = { carros: 0, gente: 0 };
    for (const [m, rua] of this.de) {
      rua.passo(agora);
      for (const [id, c] of rua.carros) if (!this.carro(c, m, agora, dt, entrePassos, eu)) rua.carros.delete(id);
      for (const [id, p] of rua.gente) {
        const { x, z } = p.em(agora);
        const longe = Math.hypot(x - eu.x, z - eu.z);
        if (p.acabou) {
          const aVista = longe < NOTA.gente && !vida.visao.naoVe(x, z);
          if (aVista && this.gente.todas.has(p)) this.contas.seguiram++;
          this.gente.soltar(p, aVista);
          rua.gente.delete(id);
          continue;
        }
        this.gente.mover(p, agora, dt);
        if (longe < CONTA.gente) this.recebidos.gente++;
      }
      if (!rua.simula(agora) && rua.carros.size + rua.gente.size === 0) this.de.delete(m);
    }
    espelho.desenhar(dt, camera);
    // com a rua daqui parada não há o que contar: quem está perto cuida do que era dela
    if (entrePassos !== null) this.remetente.passo(agora, perto.map(({ m, pos }) => ({ id: m.id, x: pos[0], z: pos[2] })));
  }

  /** De tempos em tempos, ainda que não haja quadro: com a aba escondida ou a tela coberta, ninguém fica olhando para carros parados. */
  conferir(agora: number): void {
    if (this.entregue || this.andou < 0 || agora - this.andou < PAROU) return;
    this.entregue = true;
    this.remetente.despedir(agora);
  }

  /** O jogo daqui ainda não começou: guarda o que chega, e a rua daqui não nasce em cima da deles. */
  private esperar(agora: number): void {
    for (const rua of this.de.values()) {
      rua.passo(agora);
      if (rua.simula(agora)) this.vida.nuncaVista = false;
      for (const todos of [rua.carros, rua.gente]) for (const [id, d] of todos) if (d.acabou) todos.delete(id);
    }
  }

  /** Mostra um carro de fora. Devolve falso quando não há mais o que mostrar. */
  private carro(c: CarroDeFora, m: Membro, agora: number, dt: number, entrePassos: number | null, eu: { x: number; z: number }): boolean {
    const { espelho, vida } = this;
    let r = this.reflexos.get(c) ?? null;
    if (!r && c.acabou) return false;
    if (!r) {
      if (!(r = espelho.pegar(c, m.demora + 0.25))) return true;
      this.reflexos.set(c, r);
    }
    const { x, z } = r.m.pose;
    const longe = c.visto === 0 ? 0 : Math.hypot(x - eu.x, z - eu.z);
    // o que ninguém mais simula some escondido, ou passa a ser daqui; o que não pode virar daqui espera parado
    if (c.acabou && (longe > NOTA.carros || vida.visao.naoVe(x, z) || this.assumir(r, c, agora))) {
      espelho.soltar(r);
      this.reflexos.delete(c);
      return false;
    }
    r.mover(c, agora, dt, entrePassos, vida.chao, longe);
    if (longe < CONTA.carros && !r.m.naVaga && !r.m.linha) this.recebidos.carros++;
    return true;
  }

  /** Um motorista de folga, com um carro igual, segue dali como se fosse o mesmo. */
  private assumir(r: Reflexo, c: CarroDeFora, agora: number): boolean {
    const { transito } = this.vida;
    if (r.m.linha || r.m.naVaga || r.m.vazio || c.ultimo.deitado || r.caminho.re) return false;
    const livre = [...transito.entradas.fora].find((m) => !m.linha && m.carro?.ficha === r.ficha.id);
    if (!livre) return false;
    const [f, t] = r.caminho.eixos();
    const rumo = Math.atan2(f.x - t.x, f.z - t.z);
    const p = r.m.pose;
    if (transito.motoristas.some((o) => transito.naRua(o) && Math.hypot(o.pose.x - p.x, o.pose.z - p.z) < ASSUME.outro)) return false;
    let melhor: { via: Via; s: number; nota: number } | null = null;
    for (const via of transito.rede.vias.values()) {
      const [a] = via.linha.pontos;
      if (Math.hypot(a![0] - f.x, a![1] - f.z) > via.linha.total + ASSUME.longe) continue;
      const { s, longe } = via.linha.achar(f.x, f.z);
      const torto = Math.abs(anguloEntre(via.linha.em(s).rumo, rumo));
      const nota = longe + torto * 2;
      if (longe < ASSUME.longe && torto < ASSUME.torto && nota < (melhor?.nota ?? Infinity)) melhor = { via, s: s + livre.veiculo.balanco, nota };
    }
    if (!melhor) return false;
    // a velocidade de antes de se perder a notícia dele
    const v = Math.min(14, Math.abs(c.ultimo.v));
    this.tomarPosse(livre, melhor.via, melhor.s, [f.x, f.z], [t.x, t.z], agora - c.visto < 1.5 ? v : 0);
    livre.carro!.cor = c.ultimo.cor;
    this.contas.assumidos++;
    return true;
  }

  private tomarPosse(m: Motorista, via: Via, s: number, frente: readonly [number, number], tras: readonly [number, number], v: number): void {
    const { transito } = this.vida;
    m.largar(via.id, s);
    m.retomar(s, [...frente], [...tras]);
    m.v = v;
    // já no meio de um cruzamento, acaba de passar por ele
    if (via.passa) m.passes.add(m.rota[0]!);
    transito.entradas.fora.delete(m);
  }

  /** O que não precisa ser visto a cada quadro: de quem é o movimento daqui, e as vagas que se esvaziaram. */
  private reparar(agora: number, eu: { x: number; z: number; ordem: number | null }, perto: readonly AmigoNaRua[]): void {
    const { vida } = this;
    const antes = this.dele;
    const antesDeMim = perto.filter(({ m }) => (m.ordem ?? 1e6) < (eu.ordem ?? 1e6) && this.de.get(m)?.simula(agora)).sort((a, b) => a.m.ordem! - b.m.ordem!).map(({ pos }) => ({ x: pos[0], z: pos[2] }));
    this.dele = { carros: deQuemEAntes([...antesDeMim, eu], REPARTE.carros), gente: deQuemEAntes([...antesDeMim, eu], REPARTE.gente) };
    vida.transito.entradas.comOnibus = this.dele.carros < 0.5;
    if (Math.abs(antes.carros - this.dele.carros) + Math.abs(antes.gente - this.dele.gente) > 0.05 || this.de.size > 0) vida.recontar();
    this.esvaziar();
  }

  /** O carro que o mapa deixou parado e que um amigo já viu ir embora não está mais ali. */
  private esvaziar(): void {
    const { vagas } = this.vida.visitas;
    const saindo = [...this.reflexos.values()].filter(({ m }) => m.naVaga || m.v < 1.5).map(({ m }) => m.pose);
    const foram = [...this.de.values()].filter((r) => r.vagas.size > 0);
    if (!saindo.length && !foram.length) return;
    for (const v of vagas.lista) {
      const contada = foram.some((r) => r.vagas.has(v.id));
      if (!contada && !saindo.length) continue;
      const c = vagas.em(v);
      if (!c) continue;
      if (!saindo.some((p) => Math.hypot(p.x - c.x, p.z - c.z) < MESMO) && !(contada && this.vida.visao.naoVe(c.x, c.z))) continue;
      if (vagas.levar(v)) this.contas.vagas++;
    }
  }

  /** O que surge e some na rua daqui também não pode ser visto por eles. */
  private enxergar(perto: readonly AmigoNaRua[]): void {
    const { visao } = this.vida;
    visao.outros = perto.map(({ m, pos, olhar }) => {
      let v = this.olhos.get(m);
      if (!v) this.olhos.set(m, (v = visao.outra()));
      v.apontar(pos[0], pos[2], olhar, ABERTURA, pos[1] + 2.2);
      return v;
    });
  }

  /** Voltei, e os amigos já seguiram com a rua que era minha: a que eu tinha perto deles não existe mais. */
  private recolher(perto: readonly AmigoNaRua[]): void {
    const { vida: { transito, passantes, missoes } } = this;
    const deles = (x: number, z: number, ate: number) => perto.some(({ pos }) => Math.hypot(pos[0] - x, pos[2] - z) < ate);
    for (const m of transito.motoristas) if (transito.naRua(m) && !m.solto && deles(m.pose.x, m.pose.z, 200)) transito.entradas.fora.add(m);
    for (const p of passantes) if (p.guia !== 'fora' && !p.caida && !missoes.emprestadas.has(p) && deles(p.x, p.z, 85)) missoes.aguardar(p);
  }

  get vistos(): readonly CarroVisto[] {
    return this.espelho.vistos;
  }

  get formas(): Forma2[] {
    return this.espelho.vistos.map((v) => v.forma);
  }

  /** Quantos carros e quantas pessoas de amigos estão na tela, para as medições. */
  get naTela(): { carros: number; gente: number } {
    return { carros: this.reflexos.size, gente: this.gente.todas.size };
  }

  sair(): void {
    const { vida } = this;
    for (const rua of this.de.values()) {
      for (const c of rua.carros.values()) {
        const r = this.reflexos.get(c);
        // a rua não esvazia de repente porque a sala acabou
        if (r && !vida.visao.naoVe(r.m.pose.x, r.m.pose.z)) this.assumir(r, c, c.visto);
      }
    }
    this.gente.largarTudo();
    this.espelho.largarTudo();
    this.reflexos.clear();
    this.de.clear();
    vida.visao.outros = [];
    vida.repartir = (cabem) => cabem;
    vida.transito.entradas.comOnibus = true;
    vida.recontar();
  }
}
