import type { FichaCarro } from '../carros';
import { Carro } from '../fisica/carro';
import { formaCarro } from '../fisica/forma';
import { CAMADA } from '../fisica/jolt';
import { type Quat, type V3, rumoDe } from '../fisica/matematica';
import { assentar } from '../mapa/objetos';
import { type Forma2, distancia, formaDoCarro } from '../pessoas/mente/plano';
import type { AoVolante, CarrosDaMissao } from './mundo-fisico';
import type { Pose } from '../mapa/vaga';
import { topo } from './topo';
import type { CarroDaMissao } from './tipos';

/** Um carro sem ninguém dentro: um corpo parado na física e uma versão leve na tela. */
export interface Posto {
  readonly id: string;
  ficha: FichaCarro;
  /** Sem cor, é o do jogador, com a pintura que ele escolheu. */
  readonly cor: string | null;
  onde: Pose;
  /** Nulo enquanto o chão dali não carregou. */
  assentado: { pos: V3; rot: Quat; corpo: number } | null;
  /** A missão acabou: some quando o jogador não estiver mais por perto. */
  sobrando: boolean;
}

/** O que a missão pede para sumir só some a esta distância do jogador, em metros. */
const LONGE = 55;

/**
 * Substituto da frota do ramo mundo: os carros da missão ficam parados na rua e o jogador assume o que quiser.
 * Não andam com pancada; o resto (chave, dono, freio de mão, amassado) é de lá.
 */
export class CarrosParados implements CarrosDaMissao {
  aoVolante = 'meu';
  readonly postos = new Map<string, Posto>();
  /** Algum entrou, saiu ou mudou de lugar. */
  aoMudar: () => void = () => undefined;
  /** O carro em que o jogador está não é mais de missão nenhuma. */
  private emprestado = false;

  constructor(private readonly passeio: AoVolante, private readonly fichaDe: (id: string | undefined) => FichaCarro) {}

  get onde(): Readonly<Record<string, Pose>> {
    const saida: Record<string, Pose> = {};
    for (const p of this.postos.values()) if (p.id !== 'meu' && !p.sobrando) saida[p.id] = p.onde;
    if (this.aoVolante !== 'meu' && !this.emprestado) saida[this.aoVolante] = this.deAgora();
    return saida;
  }

  /** Onde está o carro do jogador, com ele dentro ou não. */
  get meu(): Pose {
    return this.postos.get('meu')?.onde ?? this.deAgora();
  }

  /** O último lugar em que o carro em uso estava no chão. */
  private firme: Required<Pose> | null = null;

  /** Longe de quem joga, o chão debaixo do carro sai da física e ele despenca. Quando o chão volta, ele volta para onde estava. */
  private segurar(): void {
    const { passeio, firme } = this;
    const chao = (p: Pose) => passeio.mundo.alturaAbaixo(p.x, topo(p), p.z, 800);
    const { pos, rot } = passeio.carro.foto();
    const agora = { x: pos[0], y: pos[1], z: pos[2], rumo: rumoDe(rot) };
    if (chao(agora) !== null) this.firme = agora;
    else if (firme && chao(firme) !== null) {
      passeio.colocar(firme.x, firme.z, firme.rumo, topo(firme));
      passeio.cambio.estacionar();
    }
  }

  /** Traz o carro do jogador para um lugar, esteja ele parado ou com o jogador dentro. Falso se há outro carro ali ou o chão não carregou. */
  levarMeu(onde: Pose): boolean {
    const { passeio } = this;
    const outros = [...this.postos.values()].filter((p) => p.id !== 'meu').map((p) => p.onde);
    if (this.aoVolante !== 'meu') outros.push(this.deAgora());
    if (outros.some((o) => Math.hypot(o.x - onde.x, o.z - onde.z) < 5.5)) return false;
    const p = this.postos.get('meu');
    if (!p) return passeio.colocar(onde.x, onde.z, onde.rumo, topo(onde));
    this.soltar(p);
    p.onde = { x: onde.x, z: onde.z, rumo: onde.rumo, ...(onde.y !== undefined && { y: onde.y }) };
    this.assentar(p);
    this.aoMudar();
    return true;
  }

  /** O jogador escolheu outro carro na garagem. Falso se o dele não está parado, e sim em uso. */
  trocarMeu(ficha: FichaCarro): boolean {
    const p = this.postos.get('meu');
    if (!p) return false;
    this.soltar(p);
    p.ficha = ficha;
    this.assentar(p);
    this.aoMudar();
    return true;
  }

  private deAgora(): Pose {
    const { pos, rot } = this.passeio.carro.foto();
    return this.firme && pos[1] < this.firme.y - 30 ? this.firme : { x: pos[0], y: pos[1], z: pos[2], rumo: rumoDe(rot) };
  }

  por(id: string, carro: CarroDaMissao, onde: Pose): void {
    if (this.aoVolante === id) {
      // a missão recomeçou com ele ao volante deste carro
      this.emprestado = false;
      return;
    }
    this.recolher(id);
    this.postos.set(id, { id, ficha: this.fichaDe(carro.modelo), cor: carro.cor ?? '#8d9296', onde, assentado: null, sobrando: false });
    this.conferir();
  }

  tirar(id: string): void {
    if (this.aoVolante === id) this.emprestado = true;
    const p = this.postos.get(id);
    if (p) p.sobrando = true;
    this.conferir();
  }

  /** De vez em quando: põe no chão quem esperava a rua carregar e recolhe quem sobrou longe da vista. */
  conferir(): void {
    this.segurar();
    const { x, z } = this.deAgora();
    for (const p of [...this.postos.values()]) {
      if (p.sobrando && Math.hypot(p.onde.x - x, p.onde.z - z) > LONGE) this.recolher(p.id);
      else if (!p.assentado) this.assentar(p);
    }
  }

  private assentar(p: Posto): void {
    const { mundo } = this.passeio;
    const { x, z, rumo } = p.onde;
    const chao = (a: number, b: number) => mundo.alturaAbaixo(a, topo(p.onde), b, 800);
    if (chao(x, z) === null) return;
    const { pos, rot } = assentar(p.ficha, x, z, rumo, (a, b) => chao(a, b) ?? 0);
    this.fincar(p, pos, rot);
  }

  private fincar(p: Posto, pos: V3, rot: Quat): void {
    const { mundo } = this.passeio;
    p.assentado = { pos, rot, corpo: mundo.corpoEstatico(formaCarro(mundo.J, p.ficha), pos, rot, CAMADA.obstaculo, 0.3) };
    this.aoMudar();
  }

  private soltar(p: Posto): void {
    if (!p.assentado) return;
    const { J, corpos } = this.passeio.mundo;
    const id = new J.BodyID(p.assentado.corpo);
    corpos.RemoveBody(id);
    corpos.DestroyBody(id);
    J.destroy(id);
    p.assentado = null;
  }

  private recolher(id: string): void {
    const p = this.postos.get(id);
    if (!p) return;
    this.soltar(p);
    this.postos.delete(id);
    this.aoMudar();
  }

  /** Os carros parados vistos de cima, para quem anda a pé e para a porta que precisa de espaço. */
  formas(): Forma2[] {
    return [...this.postos.values()].map((p) => formaDoCarro(p.ficha, p.onde.x, p.onde.z, p.onde.rumo));
  }

  /** O carro parado mais perto de quem está a pé, até `alcance` metros da lataria. */
  perto(x: number, z: number, alcance: number): string | null {
    let melhor: string | null = null;
    for (const p of this.postos.values()) {
      const { d } = distancia(formaDoCarro(p.ficha, p.onde.x, p.onde.z, p.onde.rumo), x, z);
      if (p.assentado && d < alcance) [melhor, alcance] = [p.id, d];
    }
    return melhor;
  }

  /** O jogador fica com este carro, e o que ele usava fica parado onde está. Quem chama cuida do desenho e do banco. */
  assumir(id: string, corDeAntes: string | null, retrovisores?: V3[]): Posto | null {
    const p = this.postos.get(id);
    if (!p?.assentado) return null;
    const { passeio } = this;
    const velho = passeio.carro;
    const { pos, rot } = velho.foto();
    const { pos: aqui, rot: assim } = p.assentado;
    this.soltar(p);
    this.postos.delete(id);
    const novo = new Carro(passeio.mundo, p.ficha, aqui, assim, retrovisores);
    [novo.pisoEm, novo.molhadoEm] = [velho.pisoEm, velho.molhadoEm];
    passeio.mundo.tirar(velho.corpo);
    const deixado: Posto = { id: this.aoVolante, ficha: velho.ficha, cor: corDeAntes, onde: { x: pos[0], y: pos[1], z: pos[2], rumo: rumoDe(rot) }, assentado: null, sobrando: this.emprestado };
    this.postos.set(deixado.id, deixado);
    passeio.assumir(novo);
    this.aoVolante = id;
    this.emprestado = p.sobrando;
    this.fincar(deixado, pos, rot);
    return p;
  }
}
