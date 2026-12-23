import { rumoDe } from '../fisica/matematica';
import { type Forma2, distancia } from '../pessoas/mente/plano';
import type { PlanoCalcadas } from './calcadas';
import type { PecaVia, Predio, UsoPredio } from './formato';
import { FROTA_DA_RUA, type Parado, TODAS_AS_HORAS, type Vaga, adiante, estacionado, noCentro, noPortao, ocupacao, paraNaRua, vagasDaRua } from './parados';
import { Pista } from './vias';

/*
 * Quem para na frente de quê, e a que horas. O comércio enche de dia e fica vazio quando fecha; o prédio de
 * apartamentos, a igreja e o restaurante enchem de noite; na frente do galpão, no horário dele, param caminhonete e
 * carreto. Cada carro sai daqui com as horas em que está ali (`horas`); quem mostra a rua escolhe pela hora do dia.
 */

interface Movimento {
  /** Quanto das vagas em frente ele enche na melhor hora, mesmo numa rua em que quase ninguém para. */
  cheio: number;
  /** Fora dos horários abaixo, a parte que fica. */
  resto: number;
  horas: readonly (readonly [de: number, ate: number, quanto: number])[];
}

const COMERCIO: Movimento = { cheio: 0.42, resto: 0.07, horas: [[7, 8, 0.45], [8, 18, 1], [18, 20, 0.35]] };
const MOVIMENTO: Partial<Record<UsoPredio, Movimento>> = {
  comercio: COMERCIO, loja: COMERCIO, farmacia: COMERCIO, banco: COMERCIO, escritorio: COMERCIO, publico: COMERCIO, posto: { ...COMERCIO, cheio: 0 },
  mercado: { cheio: 0.55, resto: 0.05, horas: [[8, 21, 1]] },
  predio: { cheio: 0.7, resto: 1, horas: [[7, 9, 0.7], [9, 17, 0.5], [17, 19, 0.75]] },
  hotel: { cheio: 0.6, resto: 1, horas: [[9, 18, 0.45]] },
  igreja: { cheio: 0.9, resto: 0.05, horas: [[18, 19, 0.6], [19, 21, 1], [21, 22, 0.4]] },
  restaurante: { cheio: 0.85, resto: 0.12, horas: [[11, 14, 1], [18, 19, 0.6], [19, 23, 1]] },
  escola: { cheio: 0.6, resto: 0.04, horas: [[7, 12, 1], [12, 13, 0.6], [13, 17, 1], [18, 22, 0.4]] },
  saude: { cheio: 0.65, resto: 0.35, horas: [[7, 19, 1]] },
  esporte: { cheio: 0.6, resto: 0.1, horas: [[18, 22, 1]] },
  galpao: { cheio: 0.36, resto: 0.08, horas: [[7, 18, 1]] },
};
/** Casa, terreno e frente nenhuma: de noite todos já voltaram. */
const DE_CASA: Movimento = { cheio: 0, resto: 1, horas: [[8, 18, 0.75]] };
/** No centro as casas têm garagem, e de noite a rua é de poucos. */
const CASA_DO_CENTRO: Movimento = { cheio: 0, resto: 0.4, horas: [] };
/** Das oito às seis o centro enche na frente de qualquer porta: quem não acha vaga diante da loja para mais adiante. */
const EXPEDIENTE = [8, 18] as const;

const naHora = (m: Movimento, h: number): number => m.horas.find(([de, ate]) => h >= de && h < ate)?.[2] ?? m.resto;

/** Em que horas um carro de número `vez` está ali, um bit para cada uma. `cheia` é a ocupação da quadra. */
export function horasDe(vez: number, uso: UsoPredio | null, cheia: number, centro = false): number {
  const m = (uso && MOVIMENTO[uso]) ?? (centro ? CASA_DO_CENTRO : DE_CASA);
  const quanto = (h: number) => (centro && h >= EXPEDIENTE[0] && h < EXPEDIENTE[1] ? 1 : naHora(m, h));
  let horas = 0;
  for (let h = 0; h < 24; h++) if (vez < Math.max(cheia, m.cheio) * quanto(h)) horas |= 1 << h;
  return horas;
}

/** Até onde se procura a frente do prédio, a partir da divisa da calçada, em metros. */
const EM_FRENTE = 11;

/** De quem é a calçada em cada ponto: o prédio cuja frente está mais perto. */
function frentes(predios: readonly Predio[]): (x: number, z: number) => UsoPredio | null {
  const lados = predios.filter((p) => p.uso !== 'terreno' && p.uso !== 'edicula').map((p) => {
    const [[ax, az], [bx, bz]] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
    return { uso: p.uso, ax, az, dx: bx - ax, dz: bz - az, l2: (bx - ax) ** 2 + (bz - az) ** 2 || 1 };
  });
  return (x, z) => {
    let [uso, menor]: [UsoPredio | null, number] = [null, EM_FRENTE ** 2];
    for (const q of lados) {
      const t = Math.min(1, Math.max(0, ((x - q.ax) * q.dx + (z - q.az) * q.dz) / q.l2));
      const d = (q.ax + q.dx * t - x) ** 2 + (q.az + q.dz * t - z) ** 2;
      if (d < menor) [uso, menor] = [q.uso, d];
    }
    return uso;
  };
}

/** Do meio de cada coisa da calçada até onde um carro pode chegar, em metros. */
const LARGAS: Partial<Record<string, number>> = { banca: 1.8, banco: 1, lixeira: 0.6, orelhao: 0.6, saco: 0.5 };

/** O que está plantado na calçada, para nenhum carro subir em cima. */
const plantados = (c: Pick<PlanoCalcadas, 'arvores' | 'postes' | 'coisas'>): { x: number; z: number; r: number }[] => [
  ...[...c.arvores, ...c.postes].map(({ x, z }) => ({ x, z, r: 0.45 })),
  ...c.coisas.map(({ nome, lugar: { x, z } }) => ({ x, z, r: LARGAS[nome] ?? 0.6 })),
];

const MEDIDAS = new Map(FROTA_DA_RUA.map((m) => [m.id, m]));
/** Um carro parado visto de cima. */
export const vistoDeCima = ({ ficha, x, z, rot }: Pick<Parado, 'ficha' | 'x' | 'z' | 'rot'>): Forma2 & { tipo: 'caixa' } => {
  const m = MEDIDAS.get(ficha)!;
  const rumo = rumoDe(rot);
  return { tipo: 'caixa', x: x + Math.sin(rumo) * adiante(m), z: z + Math.cos(rumo) * adiante(m), rumo, hx: m.largura / 2, hz: m.comprimento / 2 };
};

/** Dois carros do mesmo modelo nunca ficam mais perto que isto, em metros. */
const REPETE = 14;

/** Quem para nas ruas de um bloco, com as horas de cada um. */
export class HoraDaGuia {
  private readonly deQuem: (x: number, z: number) => UsoPredio | null;
  private readonly pes: { x: number; z: number; r: number }[];

  /** Sem `calcadas`, ninguém confere se há árvore ou poste embaixo do carro que subiu na calçada. */
  constructor(predios: readonly Predio[], calcadas?: Pick<PlanoCalcadas, 'arvores' | 'postes' | 'coisas'>) {
    this.deQuem = frentes(predios);
    this.pes = calcadas ? plantados(calcadas) : [];
  }

  private tropeca(c: Parado): boolean {
    const f = vistoDeCima(c);
    return this.pes.some((q) => Math.hypot(q.x - f.x, q.z - f.z) < 4.5 && distancia(f, q.x, q.z).d < q.r);
  }

  /** O carro desta vaga, se em alguma hora do dia há um. */
  private de(v: Vaga, p: Pista, cheia: number): Parado | null {
    const [x, , z] = p.em(v.s, v.lado * (v.via.g + v.via.calcada[v.lado > 0 ? 0 : 1]));
    const uso = this.deQuem(x, z);
    const frota = !v.parado && uso === 'galpao' ? { frota: 'trabalho' as const } : {};
    const carro = v.parado ?? estacionado(v, p, frota);
    const horas = horasDe(carro.vez, uso, cheia, noCentro(v.via));
    if (!horas) return null;
    return { ...(carro.jeito !== 'guia' && this.tropeca(carro) ? estacionado(v, p, { ...frota, soNaRua: true }) : carro), horas };
  }

  /** Os carros desta peça de rua. Quem está em `vagasDaRua` com carro sai igual, só com as horas acertadas. */
  parados(via: PecaVia): Parado[] {
    if (!paraNaRua(via)) return [];
    const [p, cheia] = [new Pista(via), ocupacao(via)];
    let saida: Parado[] = [];
    const deGalpao = new Set<Parado>();
    const iguais = (a: Parado, b: Parado) => a.ficha === b.ficha && Math.hypot(a.x - b.x, a.z - b.z) < REPETE;
    for (const v of vagasDaRua(via)) {
      const c = this.de(v, p, cheia);
      if (!c) continue;
      // a rua nunca repete um carro por perto; se a caminhonete do galpão repete, é ela que não fica
      if (v.parado) saida = saida.filter((o) => !deGalpao.has(o) || !iguais(o, c));
      else if (saida.some((o) => iguais(o, c))) continue;
      else deGalpao.add(c);
      saida.push(c);
    }
    for (const { parado } of noPortao(via)) {
      // um em cada três passa o dia ali; os outros só dormem na frente de casa
      const horas = parado.vez < 0.35 ? TODAS_AS_HORAS : HORAS_DE_DORMIR;
      if (!this.tropeca(parado) && !saida.some((o) => iguais(o, parado))) saida.push({ ...parado, horas });
    }
    return saida;
  }
}

/** Das seis da tarde às sete da manhã. */
const HORAS_DE_DORMIR = 0xfc007f;
