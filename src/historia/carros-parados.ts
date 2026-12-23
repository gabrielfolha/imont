import type { FichaCarro } from '../carros';
import type { CarroDaRua, Volta } from '../fisica/frota';
import { rumoDe } from '../fisica/matematica';
import { DO_JOGADOR } from '../jogo/partida';
import { assentar } from '../mapa/objetos';
import type { Pose } from '../mapa/vaga';
import type { AoVolante, CarrosDaMissao } from './mundo-fisico';
import { topo } from './topo';
import type { CarroDaMissao } from './tipos';

/** Um carro que a história conhece: o do jogador ou um de missão. */
interface Posto {
  readonly id: string;
  readonly dono: string | null;
  ficha: FichaCarro;
  readonly cor: string;
  /** Nula até ele aparecer na rua pela primeira vez. */
  placa: string | null;
  /** O último lugar em que se soube dele. */
  onde: Pose;
  /** Nulo enquanto ele está longe demais para existir na física. */
  carro: CarroDaRua | null;
  /** Como estava quando saiu da física. */
  volta: Volta | null;
  /** A missão acabou: some quando o jogador não estiver mais por perto. */
  sobrando: boolean;
}

/** O que a missão pede para sumir só some a esta distância do jogador, em metros. */
const LONGE = 55;
/** A menos disto do jogador o carro existe na física, e a mais disto ele sai, antes de o chão dali sair, em metros. */
const [ENTRA, SAI] = [140, 170];

/** De onde sai a placa do carro com este nome: sempre a mesma. */
const documentoDe = (id: string): number => [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 900_000, 7) + 100_000;
const doJogador = (c: CarroDaRua): boolean => c.identidade.dono.id === DO_JOGADOR.id;
/** Este carro está onde o outro ia ficar. */
function ocupa({ objeto: { pos }, carro: { ficha } }: CarroDaRua, { x, z, rumo }: Pose, outra: FichaCarro): boolean {
  const [dx, dz, s, c] = [pos[0] - x, pos[2] - z, Math.sin(rumo), Math.cos(rumo)];
  return Math.abs(dx * s + dz * c) < (ficha.comprimento + outra.comprimento) / 2 + 0.2 && Math.abs(dx * c - dz * s) < (ficha.largura + outra.largura) / 2 + 0.2;
}
const ondeEsta = ({ objeto: { pos, rot } }: CarroDaRua): Required<Pose> => ({ x: pos[0], y: pos[1], z: pos[2], rumo: rumoDe(rot) });

/**
 * Os carros da história no meio dos outros da rua: o do jogador, onde quer que ele o tenha deixado, e os que uma
 * missão pede. Quem está longe vira só um dado e volta como estava.
 */
export class CarrosParados implements CarrosDaMissao {
  private readonly postos = new Map<string, Posto>();
  /** Onde o jogador está, a pé ou não. */
  jogador: () => { x: number; z: number } = () => ondeEsta(this.passeio.dele);
  /** Um carro novo vai aparecer: dá tempo de baixar o modelo dele. */
  aoPedir: (ficha: FichaCarro) => void = () => undefined;

  constructor(private readonly passeio: AoVolante, private readonly fichaDe: (id: string | undefined) => FichaCarro) {
    const carro = passeio.frota.carros.find(doJogador) ?? passeio.dele;
    this.postos.set('meu', { id: 'meu', dono: null, ficha: carro.carro.ficha, cor: '#ffffff', placa: carro.identidade.placa, onde: ondeEsta(carro), carro, volta: null, sobrando: false });
  }

  private de(c: CarroDaRua): Posto | null {
    for (const p of this.postos.values()) if (p.carro === c) return p;
    return null;
  }

  private get posto(): Posto {
    const p = this.postos.get('meu')!;
    const { dele } = this.passeio;
    // veio outro da garagem no lugar dele
    if (p.carro !== dele && doJogador(dele)) Object.assign(p, { carro: dele, ficha: dele.carro.ficha, volta: null });
    return p;
  }

  /** Id do carro em uso: `meu` é o do jogador, e `outro` é um da rua que não é de missão nenhuma. */
  get aoVolante(): string {
    const { dele } = this.passeio;
    if (dele === this.posto.carro) return 'meu';
    return this.de(dele)?.id ?? 'outro';
  }

  get onde(): Readonly<Record<string, Pose>> {
    const saida: Record<string, Pose> = {};
    for (const p of this.postos.values()) if (p.id !== 'meu' && !p.sobrando) saida[p.id] = this.lugar(p);
    return saida;
  }

  /** Onde está o carro do jogador, com ele dentro ou não. */
  get meu(): Pose {
    return this.lugar(this.posto);
  }

  /** Este carro da história, se está por perto a ponto de existir na rua. */
  carro(id: string): CarroDaRua | null {
    return (id === 'meu' ? this.posto : this.postos.get(id))?.carro ?? null;
  }

  /** De quem é este carro, se é da história. */
  donoDe(c: CarroDaRua): string | null {
    return c === this.posto.carro ? 'o seu' : (this.de(c)?.dono ?? null);
  }

  /** O último lugar em que o carro em uso estava no chão. */
  private firme: Required<Pose> | null = null;

  private lugar({ carro, onde }: Posto): Pose {
    if (!carro) return onde;
    const agora = ondeEsta(carro);
    return carro === this.passeio.dele && this.firme && agora.y < this.firme.y - 30 ? this.firme : agora;
  }

  private chao(p: Pose): number | null {
    return this.passeio.mundo.alturaAbaixo(p.x, topo(p), p.z, 800);
  }

  /** Longe de quem joga, o chão debaixo do carro sai da física e ele despenca. Quando o chão volta, ele volta para onde estava. */
  private segurar(): void {
    const { passeio, firme } = this;
    const agora = ondeEsta(passeio.dele);
    if (this.chao(agora) !== null) this.firme = agora;
    else if (firme && this.chao(firme) !== null) {
      passeio.colocar(firme.x, firme.z, firme.rumo, topo(firme));
      passeio.cambio.estacionar();
    }
  }

  /** Traz o carro do jogador para um lugar, esteja ele parado ou com o jogador dentro. Falso se há outro carro ali ou o chão não carregou. */
  levarMeu(onde: Pose): boolean {
    const { passeio, posto: p } = this;
    if (passeio.frota.carros.some((c) => c !== p.carro && ocupa(c, onde, p.ficha))) return false;
    if (p.carro === passeio.dele) return passeio.colocar(onde.x, onde.z, onde.rumo, topo(onde));
    this.guardar(p);
    this.mudar(p, onde);
    return true;
  }

  /** O turno acabou, e o carro do jogador volta a ser o da vez, esteja onde estiver. Longe, espera o chão de lá chegar. */
  devolverMeu(): CarroDaRua {
    const p = this.posto;
    if (!p.carro) {
      this.trazer(p, true);
      this.firme = { ...ondeEsta(p.carro!), ...p.onde };
    }
    return p.carro!;
  }

  /** O jogador escolheu outro carro na garagem. Falso se o dele não está parado, e sim em uso. */
  trocarMeu(ficha: FichaCarro): boolean {
    const p = this.posto;
    if (p.carro === this.passeio.dele) return false;
    this.guardar(p);
    p.ficha = ficha;
    this.mudar(p, p.onde);
    return true;
  }

  private mudar(p: Posto, { x, y, z, rumo }: Pose): void {
    p.onde = { x, z, rumo, ...(y !== undefined && { y }) };
    p.volta = null;
    this.trazer(p);
  }

  por(id: string, carro: CarroDaMissao, onde: Pose): void {
    const antes = this.postos.get(id);
    // a missão recomeçou com ele ao volante deste carro
    if (antes?.carro === this.passeio.dele) return void (antes.sobrando = false);
    this.recolher(id);
    const p: Posto = { id, dono: carro.dono, ficha: this.fichaDe(carro.modelo), cor: carro.cor ?? '#8d9296', placa: null, onde, carro: null, volta: null, sobrando: false };
    this.postos.set(id, p);
    this.aoPedir(p.ficha);
    this.conferir();
  }

  tirar(id: string): void {
    const p = this.postos.get(id);
    if (p) p.sobrando = true;
    this.conferir();
  }

  /** De vez em quando: põe na rua quem esperava o chão carregar e recolhe quem ficou longe. */
  conferir(): void {
    this.segurar();
    const { x, z } = this.jogador();
    for (const p of [...this.postos.values()]) {
      if (p.carro === this.passeio.dele) continue;
      const onde = this.lugar(p);
      const d = Math.hypot(onde.x - x, onde.z - z);
      if (p.sobrando && d > LONGE) this.recolher(p.id);
      else if (p.carro && (d > SAI || this.chao(onde) === null)) this.guardar(p);
      else if (!p.carro && d < ENTRA) this.trazer(p);
    }
  }

  private trazer(p: Posto, semChao = false): void {
    const { passeio } = this;
    const { x, z, rumo } = p.onde;
    if (!semChao && this.chao(p.onde) === null) return;
    const { pos, rot } = p.volta?.estado ?? assentar(p.ficha, x, z, rumo, (a, b) => passeio.mundo.alturaAbaixo(a, topo(p.onde), b, 800) ?? 0);
    const dono = p.id === 'meu' ? DO_JOGADOR : ({ tipo: 'pessoa', id: `historia-${p.id}` } as const);
    p.carro = passeio.chegar(
      { nome: 'carro', forma: { tipo: 'carro', ficha: p.ficha, cor: p.cor, ...(p.placa && { placa: p.placa }) }, pos, rot },
      { dono, documento: documentoDe(p.id), freioMao: 1, ...(p.volta && { volta: p.volta }) },
    );
    p.placa = p.carro.identidade.placa;
    p.volta = null;
  }

  /** Sai da física e fica anotado como estava. */
  private guardar(p: Posto): void {
    const { carro } = p;
    if (!carro) return;
    p.onde = this.lugar(p);
    p.volta = { estado: { ...carro.carro.guardar(), vel: [0, 0, 0], ang: [0, 0, 0], dormindo: true }, batidas: structuredClone(carro.batidas), posto: carro.objeto.pos };
    p.carro = null;
    this.passeio.tirar(carro);
  }

  private recolher(id: string): void {
    const p = this.postos.get(id);
    if (!p) return;
    this.guardar(p);
    this.postos.delete(id);
  }
}
