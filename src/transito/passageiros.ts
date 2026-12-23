import { type BufferGeometry, Group, Mesh } from 'three';
import { PORTAS } from '../carros/onibus/carroceria';
import { sorteio } from '../cenario/ruido';
import type { V3 } from '../fisica/matematica';
import { type Aparencia, sortearAparencia } from '../pessoas/aparencia';
import { materialPessoa, semMalha } from '../pessoas/corpo3d';
import type { Ato, Elenco, Personagem, Ponto } from '../pessoas/elenco';
import type { Motorista } from './motorista';
import type { Servico } from '../vida/servicos';
import { noBanco } from './passageiro';
import type { RedeViaria } from './rede';

/** Chão de dentro do ônibus, acima da rua. */
const PISO = 0.42;
/** Bancos que o passageiro pode ocupar, no chão embaixo do assento. */
const BANCOS: readonly V3[] = [[0.955, PISO, -1.05], [-0.955, PISO, 1.02], [0.505, PISO, -1.75], [-0.955, PISO, -1.0], [0.955, 0.74, -2.92], [-0.955, 0.74, -3.62], [0.9, 0.36, 3.05], [0.505, 0.74, -4.34]];
const meio = ([a, b]: readonly [number, number]): number => (a + b) / 2;
const [FRENTE, MEIO] = [meio(PORTAS[0] as [number, number]), meio(PORTAS[1] as [number, number])];
const LADO = -1.275;

interface Usuario {
  quem: Personagem;
  onde: 'ponto' | 'dentro' | 'rua';
  /** Via do ponto em que espera, ou em que vai descer. */
  via: string;
  banco: number;
  /** Que lugar da fila ocupa no ponto. */
  vez: number;
  /** A rede em que está a via dele: as ruas em volta podem mudar enquanto ele espera. */
  rede: RedeViaria;
  /** Ficou de uma volta que o ônibus não faz mais: assim que ninguém o vir, passa para a nova. */
  velho: boolean;
}

/** Quem pega o ônibus: espera no ponto, sobe pela frente, viaja sentado, desce pelo meio no ponto seguinte e segue a vida. */
export class Passageiros implements Ato {
  /** Os que estão sentados. Vai pendurado no ônibus. */
  readonly sentados = new Group();
  private readonly todos: Usuario[] = [];
  private pontos: readonly string[] = [];
  /** A volta que o ônibus fazia quando os lugares foram dados. */
  private volta: readonly string[] | null = null;
  private readonly sorte: () => number;
  private parou: string | null = null;

  /** `escondido` diz onde dá para alguém surgir no ponto sem ninguém ver. */
  constructor(elenco: Elenco, private readonly onibus: Motorista, public rede: RedeViaria, private readonly chao: (x: number, z: number) => number, private readonly escondido: (x: number, z: number) => boolean = () => true, quantos = 6, semente = 60) {
    this.sorte = sorteio(semente);
    for (let i = 0; i < quantos; i++) {
      const cara: Aparencia = sortearAparencia(semente + i * 7);
      this.todos.push({ quem: elenco.criar(`passageiro-${semente}-${i}`, cara), onde: 'dentro', via: '', banco: i, vez: 0, rede, velho: true });
      this.sentados.add(new Mesh<BufferGeometry>(semMalha(), materialPessoa()));
    }
    this.distribuir();
    this.todos.forEach((u, i) => this.colocar(u, i));
    onibus.linha!.segura = () => this.todos.some((u) => u.onde !== 'rua' && !u.quem.livre && this.parou === u.via);
  }

  zerar(): void {}

  /** Tece quem vai sentado, um por vez: até lá os bancos parecem vazios. */
  *tecer(): Servico {
    for (const u of this.todos) {
      (this.sentados.children[u.banco] as Mesh<BufferGeometry>).geometry = noBanco(BANCOS[u.banco % BANCOS.length]!, u.quem.p.aparencia);
      yield;
    }
  }

  /** O ônibus vai fazer outra volta: uns já estão dentro dele, os outros esperam nos pontos dela. */
  private distribuir(): void {
    const { vias } = this.onibus.linha!;
    this.volta = vias;
    this.parou = null;
    this.pontos = vias.filter((v) => this.rede.pontos?.has(v));
    for (const u of this.todos) u.velho = true;
  }

  private colocar(u: Usuario, i: number): void {
    u.velho = false;
    u.rede = this.rede;
    u.quem.parar().sumir();
    u.onde = 'dentro';
    u.via = this.pontos[i % this.pontos.length] ?? '';
    this.sentados.children[u.banco]!.visible = !!u.via;
    if (!u.via) return;
    u.vez = Math.floor(i / this.pontos.length);
    const [x, z] = this.lugar(u);
    if (i % 3 === 2 || !this.escondido(x, z)) return;
    u.onde = 'ponto';
    this.sentados.children[u.banco]!.visible = false;
    u.quem.aparecer(x, z, this.praRua(u));
    this.esperar(u);
  }

  passo(dt: number): void {
    if (this.onibus.linha!.vias !== this.volta) this.distribuir();
    this.todos.forEach((u, i) => {
      if (u.velho && (u.onde === 'dentro' || this.escondido(u.quem.p.x, u.quem.p.z))) this.colocar(u, i);
    });
    for (const u of this.todos) u.quem.passo(dt);
    const linha = this.onibus.linha!;
    const aqui = linha.aberto ? this.onibus.trecho(this.onibus.s).via.id : null;
    if (aqui && aqui !== this.parou) this.abriu(aqui);
    this.parou = aqui;
  }

  /** Altura do chão contando o piso do ônibus, para quem está subindo nele. */
  altura = (x: number, z: number): number => {
    // de portas fechadas ninguém pisa nele, e fora da rua ele nem tem lugar
    if (this.onibus.linha!.portas === 0) return this.chao(x, z);
    const { rumo, x: cx, z: cz } = this.centro();
    const [dx, dz] = [x - cx, z - cz];
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const [ao, lado] = [dx * s + dz * c, dx * c - dz * s];
    return Math.abs(lado) < 1.24 && Math.abs(ao) < 6 ? this.chao(cx, cz) + PISO : this.chao(x, z);
  };

  /** O meio entre os eixos, que é a origem do modelo. */
  private centro(): { x: number; z: number; rumo: number } {
    const { balanco, entreEixos } = this.onibus.veiculo;
    const [f, t] = [this.onibus.em(this.onibus.s - balanco), this.onibus.em(this.onibus.s - balanco - entreEixos)];
    return { x: (f.x + t.x) / 2, z: (f.z + t.z) / 2, rumo: Math.atan2(f.x - t.x, f.z - t.z) };
  }

  /** Um ponto dado no espaço do ônibus, no mundo. */
  private noMundo(lado: number, ao: number): Ponto {
    const { x, z, rumo } = this.centro();
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    return [x + c * lado + s * ao, z - s * lado + c * ao];
  }

  /** Na calçada do ponto, a `atras` metros de onde para a frente do ônibus e a `dentro` metros da guia. */
  private naCalcada({ via, rede }: Usuario, atras: number, dentro: number): Ponto {
    const v = rede.vias.get(via)!;
    const p = v.linha.em(rede.pontos!.get(via)! - atras, -v.guia - dentro);
    return [p.x, p.z];
  }

  private lugar(u: Usuario): Ponto {
    return this.naCalcada(u, [0.4, 3.2, 4.6, 5.6][u.vez % 4]!, [0.75, 1.35, 1.2, 0.8][u.vez % 4]!);
  }

  private praRua({ via, rede }: Usuario): number {
    return rede.vias.get(via)!.linha.em(rede.pontos!.get(via)!).rumo + Math.PI / 2;
  }

  private esperar(u: Usuario): void {
    const { quem } = u;
    const jeito = this.sorte();
    quem.chamar(() => void (u.onde = 'ponto'));
    if (jeito < 0.4) quem.fazer('relogio').chamar(() => quem.p.fazer('bracos', 600));
    else quem.chamar(() => quem.p.fazer(jeito < 0.75 ? 'celular' : 'cintura', 600));
  }

  private abriu(via: string): void {
    let n = 0;
    for (const u of this.todos) if (u.onde === 'dentro' && u.via === via) this.descer(u, n++);
    let fila = 0;
    for (const u of this.todos) if (u.onde === 'ponto' && u.via === via && u.quem.livre) this.subir(u, 0.6 + fila++ * 1.5);
  }

  private subir(u: Usuario, espera: number): void {
    const { quem } = u;
    quem.p.fazer('olharCarro');
    quem.esperar(espera)
      .irPor(() => [this.noMundo(LADO - 0.65, FRENTE)], null)
      .atravessar(...this.noMundo(LADO + 0.5, FRENTE))
      .atravessar(...this.noMundo(-0.05, FRENTE - 0.35))
      .chamar(() => this.sentar(u))
      .sumir();
  }

  private sentar(u: Usuario): void {
    u.onde = 'dentro';
    u.via = this.pontos[(this.pontos.indexOf(u.via) + 1) % this.pontos.length] ?? '';
    u.rede = this.rede;
    u.velho = false;
    this.sentados.children[u.banco]!.visible = true;
  }

  private descer(u: Usuario, n: number): void {
    const { quem } = u;
    const [de, porta, fora] = [this.noMundo(-0.2, MEIO), this.noMundo(LADO + 0.35, MEIO), this.noMundo(LADO - 0.9, MEIO)];
    const rumo = Math.atan2(fora[0] - de[0], fora[1] - de[1]);
    const longe = 9 + this.sorte() * 5;
    quem.esperar(0.5 + n * 1.3)
      .chamar(() => void (this.sentados.children[u.banco]!.visible = false))
      .aparecer(de[0], de[1], rumo)
      .atravessar(...porta)
      .atravessar(...fora)
      .chamar(() => void (u.onde = 'rua'))
      .irPor(() => [this.naCalcada(u, longe, 0.7)])
      .fazer('celular')
      .esperar(14 + this.sorte() * 12)
      .chamar(() => {
        u.vez = this.vaga(u.via);
        const [x, z] = this.lugar(u);
        quem.irAte(x, z, this.praRua(u));
        this.esperar(u);
      });
  }

  /** O primeiro lugar da fila que ninguém ocupa neste ponto. */
  private vaga(via: string): number {
    for (let i = 0; ; i++) if (!this.todos.some((u) => u.onde === 'ponto' && u.via === via && u.vez === i)) return i;
  }
}
