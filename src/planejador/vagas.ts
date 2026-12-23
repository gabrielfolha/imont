import type { FichaCarro } from '../carros';
import { geometriaDirecao } from '../fisica/direcao';
import type { Territorio } from '../jogo/palco';
import type { Objeto } from '../mapa/objetos';
import type { Pose } from '../mapa/vaga';
import { type AosPoucos, buscarAosPoucos, deUmaVez } from './busca';
import { Colisao } from './colisao';
import { type Trecho, inverter, juntarTrechos, recuar } from './plano';

/** Carro parado que se pode tirar do caminho. */
export interface Parado {
  id: string;
  objeto: Objeto;
}

export interface Viagem {
  mapa: Pick<Territorio, 'fixos' | 'altura' | 'rodavel'>;
  ficha: FichaCarro;
  /** Poses do meio do entre-eixos, como no resto do jogo. */
  de: Pose;
  ate: Pose;
  /** Por onde se é obrigado a passar, como o pé e o meio da rampa: uma fila de poses para cada jeito de passar, na ordem em que se tenta. */
  por?: readonly (readonly Pose[])[];
  parados: readonly Parado[];
  /** O que está ali e não sai: carros da rua, cones. */
  soltos?: readonly Objeto[];
  folga?: number;
  limite?: number;
  pressa?: number;
  /** Só em `irAosPoucos`: respira a cada tantos estados examinados. */
  porVez?: number;
}

/** Com menos que isto (m) sobrando em volta, o carro está num aperto. */
const APERTO = 0.5;

/** O raio que se pede ao planejador: um pouco mais que o do carro, para sobrar volante para corrigir. */
export const raioDe = (f: FichaCarro): number => geometriaDirecao(f).raioMinimo * 1.06;
const noEixo = (f: FichaCarro, p: Pose): Pose => ({ ...recuar(p, f.entreEixos / 2), ...(p.y !== undefined && { y: p.y }) });

/** Caminho de um lugar ao outro sem mexer em ninguém, ou nulo. Os trechos são do meio do eixo traseiro. */
export const ir = (v: Viagem): Trecho[] | null => deUmaVez(irAosPoucos(v));

/** O mesmo, em pedaços, para o jogo pensar sem travar a tela. */
export function* irAosPoucos({ mapa, ficha, de, ate, por, parados, soltos = [], folga = 0.1, limite, pressa, porVez }: Viagem): AosPoucos<Trecho[] | null> {
  const planta = new Colisao(ficha, [...mapa.fixos, ...soltos, ...parados.map((p) => p.objeto)], mapa);
  function* achar(inicio: Pose, fim: Pose): AosPoucos<Trecho[] | null> {
    const pedido = { planta, raio: raioDe(ficha), folga, ...(limite && { limite }), ...(pressa && { pressa }), ...(porVez && { porVez }) };
    // a busca parte do fim: quem sai de um aperto pensa a volta, e quem está preso descobre logo
    if (planta.livre(inicio, APERTO) || !planta.livre(fim, APERTO)) return yield* buscarAosPoucos({ ...pedido, inicio, fim });
    const volta = yield* buscarAosPoucos({ ...pedido, inicio: fim, fim: inicio });
    return volta && inverter(volta);
  }
  const [inicio, fim] = [noEixo(ficha, de), noEixo(ficha, ate)];
  if (!por?.length) return yield* achar(inicio, fim);
  // com pontos de passagem obrigatória são várias buscas curtas em vez de uma longa
  for (const fila of por) {
    const poses = [inicio, ...fila.map((p) => noEixo(ficha, p)), fim];
    const trechos: Trecho[] = [];
    let deu = true;
    for (let i = 1; deu && i < poses.length; i++) {
      const perna = yield* achar(poses[i - 1]!, poses[i]!);
      if (perna) trechos.push(...perna);
      deu = perna !== null;
    }
    if (deu) return juntarTrechos(trechos);
  }
  return null;
}

/**
 * Quem precisa sair da frente para esta viagem dar certo: ninguém, um ou dois carros, na ordem dos suspeitos.
 * Nulo se nem assim.
 */
export function quemMexer(v: Viagem, suspeitos: readonly string[]): { mexer: string[]; trechos: Trecho[] } | null {
  const sem = (fora: readonly string[]) => ir({ ...v, parados: v.parados.filter((p) => !fora.includes(p.id)) });
  const pares = suspeitos.flatMap((a, i) => suspeitos.slice(i + 1).map((b) => [a, b]));
  for (const mexer of [[], ...suspeitos.map((s) => [s]), ...pares]) {
    const trechos = sem(mexer);
    if (trechos) return { mexer, trechos };
  }
  return null;
}
