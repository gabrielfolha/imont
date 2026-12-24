import { Group, Mesh, Quaternion, Vector3 } from 'three';
import type { FabricaCarro, FichaCarro } from '../carros';
import { sorteio } from '../cenario/ruido';
import { ficha as fichaOnibus } from '../carros/onibus/ficha';
import { type Aparencia, UNIFORMES } from '../pessoas/aparencia';
import { NA_LISTA, doPovo } from '../pessoas/povo';
import { materialPessoa } from '../pessoas/corpo3d';
import { type Quat, type V3, girar, soma } from '../fisica/matematica';
import { type LuzDosCarros, lampadas } from '../noite/carros';
import { relogio } from '../noite/relogio';
import { vozDe } from '../pessoas/barulho';
import type { Elenco } from '../pessoas/elenco';
import { type Lanternas, type Lataria, ModeloSo, type Postura } from './lataria';
import { LoteDeCarros } from './lote';
import type { Corpos } from './corpos';
import type { Motorista } from './motorista';
import { aoVolante } from './passageiro';
import { Passageiros } from './passageiros';
import { emPe } from './postura';
import type { Transito } from './transito';
import { veiculoDe } from './veiculo';

/** Um modelo que anda na rua, na versão leve. */
export interface ModeloDaRua {
  ficha: FichaCarro;
  leve: FabricaCarro;
}

/** Cores que se veem de verdade na rua: muito branco, prata e preto, e uma ou outra alegre. */
const CORES = ['#e8e8e4', '#e8e8e4', '#dfe1e2', '#a9adb1', '#a9adb1', '#5c6064', '#16181a', '#16181a', '#8f1d1a', '#27446b', '#6b7a58', '#c9b48c'];
/** Caras que se veem ao volante, e quantas delas em cada modelo. */
export const CARAS = 10;
const POR_MODELO = 3;
/** Quem é cada cara. */
export const quemDirige = (cara: number): Aparencia => doPovo(NA_LISTA.volante + cara);
const PISCA = 0.72;

interface Desenhado {
  m: Motorista;
  lataria: Lataria;
  /** Outro desenho que aparece no lugar deste por uns instantes. */
  duble: Lataria | null;
  cor: string;
  portas: { abrir(fracao: number): void } | null;
  /** Bico que mergulha ao frear e volta balançando. */
  mergulho: { a: number; v: number };
  luz: Lanternas;
}

/** Desenha os carros do trânsito e acende as lanternas deles. A conta de quem anda aonde é do `Transito`. */
export class TransitoNaTela {
  readonly grupo = new Group();
  private readonly lote: LoteDeCarros;
  private readonly todos: Desenhado[] = [];
  /** O modelo de cada um. */
  readonly fichas = new Map<Motorista, FichaCarro>();
  private readonly sorte: () => number;
  private readonly gente: Map<string, ReturnType<typeof aoVolante>>;
  private readonly modelos: string[] = [];
  private readonly p: Postura = { pos: new Vector3(), rot: new Quaternion(), giro: 0, esterco: 0, mergulho: 0, rodas: null };
  /** Os carros que estão na física, quando há física. */
  corpos: Corpos | null = null;
  /** De noite, a luz que cada carro ligado joga na rua. */
  noite: LuzDosCarros | null = null;

  /** Com `junto`, os carros vão no mesmo lote do outro desenho: mais carros, e nem uma chamada a mais. */
  constructor(private readonly transito: Transito, private readonly altura: (x: number, z: number) => number, semente = 7, junto: TransitoNaTela | null = null) {
    this.sorte = sorteio(semente);
    this.lote = junto?.lote ?? new LoteDeCarros();
    this.gente = junto?.gente ?? new Map();
    if (!junto) this.grupo.add(this.lote.grupo);
  }

  /** Mais um carro na rua, com alguém dirigindo. */
  por({ ficha, leve }: ModeloDaRua, cor = CORES[Math.floor(this.sorte() * CORES.length)]!, quem?: number): Motorista {
    if (!this.modelos.includes(ficha.id)) this.modelos.push(ficha.id);
    const cara = quem ?? (this.modelos.indexOf(ficha.id) * POR_MODELO + Math.floor(this.sorte() * POR_MODELO)) % CARAS;
    const chave = `${ficha.id} ${cara}`;
    let geometria = this.gente.get(chave);
    const aparencia = quemDirige(cara);
    if (!geometria) this.gente.set(chave, (geometria = aoVolante(ficha, leve(ficha), aparencia)));
    const m = this.novo(this.transito.por(veiculoDe(ficha)), this.lote.por(ficha, leve, cor, { geometria, material: materialPessoa() }));
    m.voz = vozDe({ aparencia, id: m.id });
    m.carro = { ficha: ficha.id, cor, cara };
    return m;
  }

  /** O ônibus tem modelo próprio, porque abre as portas. */
  porOnibus(modelo: ConstructorParameters<typeof ModeloSo>[1] & { portas: { abrir(fracao: number): void } }, linhas: readonly (readonly string[])[]): Motorista {
    modelo.grupo.add(new Mesh(aoVolante(fichaOnibus, modelo, UNIFORMES.motorista), materialPessoa()));
    this.grupo.add(modelo.grupo);
    return this.novo(this.transito.porOnibus(veiculoDe(fichaOnibus, true), linhas), new ModeloSo(fichaOnibus, modelo), modelo.portas);
  }

  /** Gente que espera no ponto, sobe e desce deste ônibus. Precisa ser posta para andar pelo elenco, e quem vai sentado ainda está por tecer. */
  passageiros(m: Motorista, elenco: Elenco, escondido?: (x: number, z: number) => boolean): Passageiros {
    const p = new Passageiros(elenco, m, this.transito.rede, this.altura, escondido);
    (this.todos.find((d) => d.m === m)!.lataria as ModeloSo).modelo.grupo.add(p.sentados);
    return elenco.encenar(p);
  }

  private novo(m: Motorista, lataria: Lataria, portas: Desenhado['portas'] = null): Motorista {
    this.fichas.set(m, lataria.ficha);
    this.todos.push({ m, lataria, duble: null, cor: '', portas, mergulho: { a: 0, v: 0 }, luz: { freio: 0, re: 0, farol: 0, setaEsquerda: 0, setaDireita: 0 } });
    return m;
  }

  /** Uma vez por quadro. `u` é quanto do último passo da física já apareceu na tela. */
  atualizar(dt: number, u = 1): void {
    const { transito, p } = this;
    for (const d of this.todos) {
      const { m } = d;
      const aqui = transito.naRua(m);
      d.lataria.mostrar(aqui && !d.duble);
      if (!aqui) continue;
      const lataria = d.duble ?? d.lataria;
      if (m.carro && m.carro.cor !== d.cor) d.lataria.pintar((d.cor = m.carro.cor));
      d.lataria.ocupar(!m.vazio);
      this.postura(m, u);
      p.mergulho = this.balancar(d, dt);
      lataria.mover(p);
      const luz = this.luzes(d, dt);
      lataria.acender(luz);
      if (relogio.noite.value > 0 && !m.vazio) this.noite?.por(p.pos, p.rot, d.lataria.ficha, lampadas(luz));
      d.portas?.abrir(m.linha!.portas);
    }
  }

  /** Este desenho faz as vezes do carro dele; nulo devolve o de sempre. */
  dublar(m: Motorista, lataria: Lataria | null): void {
    const d = this.todos.find((q) => q.m === m)!;
    d.duble?.mostrar(false);
    d.duble = lataria;
    if (!lataria) return;
    lataria.pintar(m.carro!.cor);
    lataria.mostrar(true);
    // já no lugar: quem senta nele é desenhado antes dos carros
    this.postura(m, 1);
    lataria.mover(this.p);
  }

  /** O chão embaixo do meio do carro e o giro dele, agora. */
  onde(m: Motorista): { pos: V3; rot: Quat } {
    return this.corpos?.foto(m) ?? this.corpos?.emPe(m) ?? emPe(m, m.s + m.v * this.transito.resto, this.altura);
  }

  /** Os dois eixos em cima do caminho, ou onde a batida deixou o carro. */
  private postura(m: Motorista, u: number): void {
    const { p, corpos } = this;
    const foto = corpos?.foto(m, u) ?? null;
    const { pos, rot, esterco } = foto ? { ...foto, esterco: 0 } : (corpos?.emPe(m) ?? emPe(m, m.s + m.v * this.transito.resto, this.altura));
    p.pos.set(...pos);
    p.rot.set(...rot);
    p.esterco = esterco;
    p.giro = (m.s + m.rodou + m.anda * this.transito.resto) / this.fichas.get(m)!.raioRoda;
    p.rodas = foto?.rodas ?? null;
  }

  /** Em cima do banco de quem dirige, no alto do carro. */
  teto(m: Motorista): V3 {
    const { pos, rot } = this.onde(m);
    return soma(pos, girar(rot, [0.3, this.fichas.get(m)!.altura - 0.1, 0]));
  }

  private balancar({ m, mergulho: b }: Desenhado, dt: number): number {
    const quer = Math.max(-0.016, Math.min(0.032, -m.a * 0.0075)) * (m.v > 0.03 ? 1 : 0);
    for (let t = dt; t > 0; t -= 1 / 120) {
      const h = Math.min(t, 1 / 120);
      b.v += ((quer - b.a) * 95 - b.v * 6.5) * h;
      b.a += b.v * h;
    }
    return b.a;
  }

  private luzes({ m, luz }: Desenhado, dt: number): Lanternas {
    const pisca = (this.transito.tempo + m.id * 0.31) % PISCA < PISCA / 2;
    // lâmpada de filamento: não acende nem apaga de estalo
    const k = 1 - Math.exp(-dt / 0.03);
    const ir = (o: keyof Lanternas, ate: number) => (luz[o] += (ate - luz[o]) * k);
    // desligado, só o pisca-alerta acende
    const ligado = !m.vazio;
    const noite = relogio.noite.value;
    ir('freio', ligado ? (m.freando && !m.naVaga ? 1 : 0.16 + 0.26 * noite) : 0);
    ir('re', ligado && m.manobra?.re && !m.naVaga ? 1 : 0);
    ir('farol', !ligado ? 0 : 2.4 * noite + (this.transito.tempo < m.lampejo && (m.lampejo - this.transito.tempo) % 0.36 < 0.2 ? 1 : 0.3));
    ir('setaEsquerda', (m.seta > 0 || m.alerta || m.aguarda) && pisca ? 1 : 0);
    ir('setaDireita', (m.seta < 0 || m.alerta || m.aguarda) && pisca ? 1 : 0);
    return luz;
  }
}
