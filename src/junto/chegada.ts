import type { FichaCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import type { Pose } from '../mapa/vaga';
import { type Forma2, distancia } from '../pessoas/mente/plano';
import { type ConsultaCidade, dentroDoContorno } from '../real/consulta';
import { calcadaPerto, vagaPerto } from '../real/destino';
import { seCobrem } from './corpo-do-amigo';

/** Por quantos segundos, depois de achar os amigos, quem chegou ainda pode ser posto noutro lugar. */
const CHEGANDO = 25;
/** De quanto em quanto se procura ao longo da calçada, e mais perto que quanto um está dentro do outro, em metros. */
const [AO_LADO, DENTRO] = [1.2, 1];
/** Folga entre quem está de pé e o que houver em volta, em metros, e quantos passos se procura para cada lado. */
const [FOLGA, PASSOS] = [0.4, 14];
/** Andou mais que isto, em metros: já está no lugar que escolheu. */
const ANDOU = 0.35;

type NoLugar = Pick<FotoCarro, 'pos' | 'rot'>;

/** Um amigo, como quem chega o vê: a pessoa, só se está de pé e quieta na rua, e o carro. */
export interface JaEstava {
  ordem: number | null;
  pessoa: { x: number; z: number } | null;
  ficha: FichaCarro;
  carro: NoLugar | null;
}

/** O que a chegada precisa do jogo de quem chegou. */
export interface QuemChega {
  readonly mapas: ConsultaCidade;
  /** O número de chegada na sala; nulo enquanto não se sabe. */
  readonly ordem: number | null;
  /** De pé na rua; nulo no carro ou num prédio. */
  readonly pessoa: Pose | null;
  readonly carro: NoLugar & { ficha: FichaCarro; andando: boolean };
  amigos(): JaEstava[];
  /** Tudo em que não se pode ficar em cima, em volta deste ponto; sem o carro dele, se é o carro que vai mudar de lugar. */
  coisas(onde: { x: number; z: number }, semOCarro: boolean): Forma2[];
  porDePe(p: Pose): boolean;
  estacionar(p: Pose): boolean;
}

/** Na mesma calçada, um passo ou mais para o lado, sem encostar em ninguém. Sem calçada ali, na mais perto. Nulo se não há onde. */
export function aoLado(mapas: ConsultaCidade, coisas: readonly Forma2[], pessoas: readonly { x: number; z: number }[], { x, z, rumo }: Pose): Pose | null {
  const rua = mapas.ruaPerto(x, z);
  const livre = (px: number, pz: number): boolean => {
    const r = mapas.ruaPerto(px, pz);
    return r?.onde === 'calcada' && r.lado === rua!.lado && !pessoas.some((o) => Math.hypot(o.x - px, o.z - pz) < AO_LADO - 0.05)
      && !mapas.prediosPerto(px, pz, 1).some((p) => dentroDoContorno(px, pz, p.contorno)) && !coisas.some((o) => distancia(o, px, pz).d < FOLGA);
  };
  for (let k = 1; rua && k <= PASSOS; k++) {
    for (const lado of [1, -1]) {
      const [px, pz] = [x + Math.sin(rua.rumo) * AO_LADO * k * lado, z + Math.cos(rua.rumo) * AO_LADO * k * lado];
      if (livre(px, pz)) return { x: px, z: pz, rumo };
    }
  }
  const p = calcadaPerto(mapas, [...coisas, ...pessoas.map((o): Forma2 => ({ tipo: 'circulo', x: o.x, z: o.z, r: AO_LADO - FOLGA }))], { x, z });
  return p && { ...p, rumo };
}

/**
 * Quem começa uma partida nova nasce sempre no mesmo lugar da cidade. Numa sala, quem chegou por último dá um passo para o
 * lado, e o carro dele vai para a vaga seguinte da rua. O número de cada um pode demorar a chegar, e outro pode estar
 * mudando de lugar ao mesmo tempo: por isso se olha de novo enquanto ele não saiu dali por conta própria.
 */
export class Chegada {
  private desde: number | null = null;
  private pe: { x: number; z: number } | null = null;
  private readonly saiu = { pessoa: false, carro: false };

  constructor(private readonly eu: QuemChega) {}

  passo(agora: number): void {
    const { eu, saiu } = this;
    const { pessoa, carro } = eu;
    if (pessoa) {
      this.pe ??= pessoa;
      if (Math.hypot(pessoa.x - this.pe.x, pessoa.z - this.pe.z) > ANDOU) saiu.pessoa = true;
    }
    if (carro.andando) saiu.carro = true;
    if ((saiu.pessoa && saiu.carro) || eu.ordem === null) return;
    const todos = eu.amigos();
    const antes = todos.filter((a) => a.ordem !== null && a.ordem < eu.ordem!);
    if (antes.length === 0) return;
    this.desde ??= agora;
    if (agora - this.desde > CHEGANDO) return void Object.assign(saiu, { pessoa: true, carro: true });
    // primeiro o carro: a pessoa não pode ficar onde ele vai parar
    if (!saiu.carro && antes.some((a) => a.carro && seCobrem(carro.ficha, carro, a.ficha, a.carro, 0.3))) this.mudarOCarro();
    if (!saiu.pessoa && pessoa) this.mudarAPessoa(pessoa, antes, todos);
  }

  private mudarOCarro(): void {
    const { eu } = this;
    const [x, , z] = eu.carro.pos;
    const vaga = vagaPerto(eu.mapas, eu.coisas({ x, z }, true), eu.carro.ficha, { x, z });
    if (vaga) eu.estacionar(vaga);
  }

  private mudarAPessoa(pessoa: Pose, antes: readonly JaEstava[], todos: readonly JaEstava[]): void {
    const { eu } = this;
    const dePe = (l: readonly JaEstava[]) => l.flatMap((a) => a.pessoa ?? []);
    if (!dePe(antes).some((o) => Math.hypot(o.x - pessoa.x, o.z - pessoa.z) < DENTRO)) return;
    const p = aoLado(eu.mapas, eu.coisas(pessoa, false), dePe(todos), pessoa);
    if (p && eu.porDePe(p)) this.pe = p;
  }
}
