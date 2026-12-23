import type { FichaCarro } from '../../carros';
import type { CarroDaRua } from '../../fisica/frota';
import { ehRestaurante } from '../../lugares/restaurante/frente';
import { type VagaMarcada, centrado } from '../../lugares/restaurante/vagas';
import { Mapa } from '../../mapa/mapa';
import { type Objeto, assentar } from '../../mapa/objetos';
import { NO_LUGAR } from '../../mapa/pedaco';
import type { Pose } from '../../mapa/vaga';
import type { AosPoucos } from '../../planejador/busca';
import type { Trecho } from '../../planejador/plano';
import { type Viagem, irAosPoucos } from '../../planejador/vagas';
import { ENTRADA, PATIO, dentroDo } from './lugar';
import { Manobra } from './manobra';
import type { MundoDoTurno } from './mundo';
import type { Sitio } from './sitio';

/** Quanto de cada quadro a conta pode gastar, em ms, e de quantos em quantos passos ela olha o relógio: assim não atrasa o desenho. */
const [CABE, POR_VEZ] = [3, 6];
/** Quanto insiste em cada jeito de entrar, e com quantos metros entre a lata dele e o resto: primeiro o que sai fácil, depois o que der. */
const INSISTE = [[2_500, 0.19], [8_000, 0.12]] as const;
/** E no mínimo tantos entre o para-choque e a parede do fundo da vaga. */
const DO_FUNDO = 0.2;
/** Ninguém para igualzinho: até tantos metros para o lado e tantos radianos torto. */
const [DE_LADO, TORTO] = [0.12, 0.045];
/** Vezes que ele pensa de novo, perdido no meio da manobra ou com alguém que não sai da frente há tantos segundos. */
const [DE_NOVO, CANSOU] = [2, 9];
/** E com alguém na frente por tantos, larga o carro ali mesmo. */
const DESISTE = 50;
/** O portão de entrada, para quem ainda está com a traseira nele. */
const PORTAO = { x0: ENTRADA.x - 1.85, x1: ENTRADA.x + 1.85, z0: -3.5, z1: 0.5 };

const lotes = new WeakMap<Sitio, Viagem['mapa']>();
/** O lote sem rumo nem altura, só do muro para dentro: quem estaciona sozinho não volta à rua para acertar. */
function loteDe(sitio: Sitio): Viagem['mapa'] {
  let m = lotes.get(sitio);
  if (!m) {
    const pedaco = sitio.mapa.pecas.map((p) => p.pedaco).find(ehRestaurante)!;
    const lote = new Mapa('lote', '', [{ pedaco, lugar: NO_LUGAR }]);
    m = {
      fixos: lote.fixos,
      altura: (x, z, y) => (dentroDo(PATIO, x, z) ? lote.altura(x, z, y) : 0),
      rodavel: (x, z, y) => (dentroDo(PATIO, x, z) ? lote.rodavel(x, z, y) : dentroDo(PORTAO, x, z)),
    };
    lotes.set(sitio, m);
  }
  return m;
}

/** O jeito de cada um, sempre o mesmo: sai da placa. */
function capricho(placa: string): { deRe: boolean; lado: number; torto: number } {
  const n = [...placa].reduce((s, c) => (s * 31 + c.charCodeAt(0)) % 9973, 11);
  return { deRe: n % 3 === 0, lado: ((n % 17) / 8 - 1) * DE_LADO, torto: ((n % 23) / 11 - 1) * TORTO };
}

/** Onde ele pode querer parar nesta vaga, do jeito dele ao jeito que der. */
function lugares({ vaga }: VagaMarcada, f: FichaCarro, placa: string): Pose[] {
  const { deRe, lado, torto } = capricho(placa);
  // o comprido fica com a ponta um palmo para fora, que o fundo é parede
  const sai = Math.max(0, (f.comprimento - vaga.comprimento) / 2 + DO_FUNDO);
  const meio = { ...vaga, x: vaga.x + Math.sin(vaga.rumo) * sai, z: vaga.z + Math.cos(vaga.rumo) * sai };
  const [re, frente] = [centrado(meio, f), centrado({ ...meio, rumo: vaga.rumo + Math.PI }, f)];
  const seu = deRe ? re : frente;
  return [{ ...seu, x: seu.x + Math.cos(seu.rumo) * lado, z: seu.z - Math.sin(seu.rumo) * lado, rumo: seu.rumo + torto }, seu, deRe ? frente : re];
}

/** O cliente que foi mandado para uma vaga e estaciona sozinho: olha, pensa o caminho aos poucos e vai. */
export class Indicado {
  como: 'pensando' | 'manobrando' | 'parou' | 'desistiu' = 'pensando';
  private conta: AosPoucos<Trecho[] | null>;
  private manobra: Manobra | null = null;
  private vezes = 0;

  constructor(readonly carro: CarroDaRua, readonly vaga: VagaMarcada, private readonly sitio: Sitio, private readonly mundo: Pick<MundoDoTurno, 'frota'>) {
    this.conta = this.pensar();
  }

  /** Segundos parado no meio da manobra por causa de alguém. */
  get preso(): number {
    return this.manobra?.preso ?? 0;
  }

  private *pensar(): AosPoucos<Trecho[] | null> {
    const { carro, vaga, sitio, mundo: { frota } } = this;
    const { ficha } = carro.carro;
    const mapa = loteDe(sitio);
    const soltos = frota.carros.filter((c) => c !== carro).flatMap((c): Objeto[] => {
      const { x, z, rumo, y } = sitio.poseDe(c);
      const { forma } = c.objeto;
      return dentroDo(PATIO, x, z, 6) ? [{ nome: 'carro', forma, ...assentar(c.carro.ficha, x, z, rumo, (a, b) => mapa.altura(a, b, y)) }] : [];
    });
    const { y: _, ...de } = sitio.poseDe(carro);
    const onde = lugares(vaga, ficha, carro.identidade.placa);
    for (const [limite, folga] of INSISTE) {
      for (const ate of onde) {
        const t = yield* irAosPoucos({ mapa, ficha, de, ate, parados: [], soltos, folga, limite, pressa: 1.6, porVez: POR_VEZ });
        if (t) return t;
      }
    }
    return null;
  }

  /** Um quadro. `pes` é o manobrista, se está de pé na rua. */
  passo(dt: number, pes: Pose | null): void {
    if (this.como === 'pensando') {
      const acaba = performance.now() + CABE;
      let passo = this.conta.next();
      while (!passo.done && performance.now() < acaba) passo = this.conta.next();
      const { done, value } = passo;
      if (!done) return;
      if (!value) return void (this.como = 'desistiu');
      this.manobra = new Manobra(this.carro, value, this.mundo);
      this.como = 'manobrando';
    }
    const { manobra } = this;
    if (this.como !== 'manobrando' || !manobra) return;
    manobra.passo(dt, pes);
    const perdido = manobra.parou && manobra.perdido;
    if ((perdido || manobra.preso > CANSOU) && this.vezes < DE_NOVO) {
      this.vezes++;
      manobra.largar();
      this.conta = this.pensar();
      this.como = 'pensando';
    } else if (manobra.preso > DESISTE) manobra.largar();
    if (this.como === 'manobrando' && manobra.parou) this.como = 'parou';
  }
}
