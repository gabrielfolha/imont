import { Euler, Group, Mesh, Quaternion, Vector3 } from 'three';
import type { FabricaCarro, FichaCarro } from '../carros';
import { sorteio } from '../cenario/ruido';
import { ficha as fichaOnibus } from '../carros/onibus/ficha';
import { UNIFORMES, sortearAparencia } from '../pessoas/aparencia';
import { materialPessoa } from '../pessoas/corpo3d';
import type { Elenco } from '../pessoas/elenco';
import { type Lanternas, type Lataria, ModeloSo, type Postura } from './lataria';
import { anguloEntre } from './linha';
import { LoteDeCarros } from './lote';
import type { Motorista, Veiculo } from './motorista';
import { aoVolante } from './passageiro';
import { Passageiros } from './passageiros';
import type { Transito } from './transito';

/** Um modelo que anda na rua, na versão leve. */
export interface ModeloDaRua {
  ficha: FichaCarro;
  leve: FabricaCarro;
}

/** Cores que se veem de verdade na rua: muito branco, prata e preto, e uma ou outra alegre. */
const CORES = ['#e8e8e4', '#e8e8e4', '#dfe1e2', '#a9adb1', '#a9adb1', '#5c6064', '#16181a', '#16181a', '#8f1d1a', '#27446b', '#6b7a58', '#c9b48c'];
/** Caras diferentes ao volante de cada modelo. */
const CARAS = 3;
const PISCA = 0.72;

export const veiculoDe = (f: FichaCarro, pesado = false): Veiculo => ({
  comprimento: f.comprimento, largura: f.largura, balanco: f.balancoDianteiro, entreEixos: f.entreEixos, arranca: pesado ? 0.95 : 1.7, freia: pesado ? 1.5 : 2.2,
});

interface Desenhado {
  m: Motorista;
  lataria: Lataria;
  portas: { abrir(fracao: number): void } | null;
  /** Bico que mergulha ao frear e volta balançando. */
  mergulho: { a: number; v: number };
  luz: Lanternas;
}

/** Desenha os carros do trânsito e acende as lanternas deles. A conta de quem anda aonde é do `Transito`. */
export class TransitoNaTela {
  readonly grupo = new Group();
  private readonly lote = new LoteDeCarros();
  private readonly todos: Desenhado[] = [];
  private readonly sorte: () => number;
  private readonly gente = new Map<string, ReturnType<typeof aoVolante>>();
  private readonly p: Postura = { pos: new Vector3(), rot: new Quaternion(), giro: 0, esterco: 0, mergulho: 0 };
  private readonly e = new Euler(0, 0, 0, 'YXZ');

  constructor(private readonly transito: Transito, private readonly altura: (x: number, z: number) => number, semente = 7) {
    this.sorte = sorteio(semente);
    this.grupo.add(this.lote.grupo);
  }

  /** Mais um carro na rua, com alguém dirigindo. */
  por({ ficha, leve }: ModeloDaRua, cor = CORES[Math.floor(this.sorte() * CORES.length)]!): Motorista {
    const cara = Math.floor(this.sorte() * CARAS);
    const chave = `${ficha.id} ${cara}`;
    let geometria = this.gente.get(chave);
    if (!geometria) this.gente.set(chave, (geometria = aoVolante(ficha, leve(ficha), sortearAparencia(cara * 13 + 5))));
    return this.novo(this.transito.por(veiculoDe(ficha)), this.lote.por(ficha, leve, cor, { geometria, material: materialPessoa() }));
  }

  /** O ônibus tem modelo próprio, porque abre as portas. */
  porOnibus(modelo: ConstructorParameters<typeof ModeloSo>[1] & { portas: { abrir(fracao: number): void } }, linhas: readonly (readonly string[])[]): Motorista {
    modelo.grupo.add(new Mesh(aoVolante(fichaOnibus, modelo, UNIFORMES.motorista), materialPessoa()));
    this.grupo.add(modelo.grupo);
    return this.novo(this.transito.porOnibus(veiculoDe(fichaOnibus, true), linhas), new ModeloSo(fichaOnibus, modelo), modelo.portas);
  }

  /** Gente que espera no ponto, sobe e desce deste ônibus. Precisa ser posta para andar pelo elenco. */
  passageiros(m: Motorista, elenco: Elenco, escondido?: (x: number, z: number) => boolean): Passageiros {
    const p = new Passageiros(elenco, m, this.transito.rede, this.altura, escondido);
    (this.todos.find((d) => d.m === m)!.lataria as ModeloSo).modelo.grupo.add(p.sentados);
    return elenco.encenar(p);
  }

  private novo(m: Motorista, lataria: Lataria, portas: Desenhado['portas'] = null): Motorista {
    this.todos.push({ m, lataria, portas, mergulho: { a: 0, v: 0 }, luz: { freio: 0, re: 0, farol: 0, setaEsquerda: 0, setaDireita: 0 } });
    return m;
  }

  /** Uma vez por quadro. */
  atualizar(dt: number): void {
    const { transito, p } = this;
    for (const d of this.todos) {
      const { m, lataria } = d;
      const aqui = transito.naRua(m);
      lataria.mostrar(aqui);
      if (!aqui) continue;
      this.postura(m);
      p.giro = (m.s + m.v * transito.resto) / lataria.ficha.raioRoda;
      p.mergulho = this.balancar(d, dt);
      lataria.mover(p);
      lataria.acender(this.luzes(d, dt));
      d.portas?.abrir(m.linha!.portas);
    }
  }

  /** Os dois eixos em cima do caminho, no chão dali. */
  private postura(m: Motorista): void {
    const { p, altura } = this;
    const { balanco, entreEixos } = m.veiculo;
    const s = m.s + m.v * this.transito.resto - balanco;
    const [f, t] = [m.em(s), m.em(s - entreEixos)];
    const [yf, yt] = [altura(f.x, f.z), altura(t.x, t.z)];
    const rumo = Math.atan2(f.x - t.x, f.z - t.z);
    p.pos.set(f.x - (Math.sin(rumo) * entreEixos) / 2, (yf + yt) / 2, f.z - (Math.cos(rumo) * entreEixos) / 2);
    p.rot.setFromEuler(this.e.set(-Math.atan2(yf - yt, entreEixos), rumo, 0));
    p.esterco = Math.max(-0.62, Math.min(0.62, anguloEntre(rumo, f.rumo)));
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
    ir('freio', m.freando ? 1 : 0.16);
    ir('farol', 0.3);
    ir('setaEsquerda', m.seta > 0 && pisca ? 1 : 0);
    ir('setaDireita', m.seta < 0 && pisca ? 1 : 0);
    return luz;
  }
}
