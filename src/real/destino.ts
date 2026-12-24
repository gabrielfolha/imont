import type { FichaCarro } from '../carros';
import type { Pose } from '../mapa/vaga';
import { type Forma2, distancia, formaDoCarro } from '../pessoas/mente/plano';
import { type ConsultaCidade, dentroDoContorno } from './consulta';
import type { PecaVia } from './formato';

/*
 * Onde aparece quem escolheu "Ir agora" no mapa: o carro parado na beira da rua mais perto do lugar, na mão certa e
 * alinhado, sem tocar em nada; a pessoa em pé na calçada em frente. Conta pura, sem tela nem física: serve em teste.
 */

/** Folga entre a lataria e o que estiver em volta, e entre a lataria e a guia, em metros. */
const [FOLGA, DA_GUIA] = [0.35, 0.22];
/** Raio de quem está em pé, com a folga. */
const PESSOA = 0.4;
/** Até onde do lugar se procura, e de quanto em quanto ao longo da rua, em metros. */
const [ALCANCE, PASSO] = [140, 1.5];
/** Parar no meio da faixa vale o mesmo que encostar isto mais longe, em metros. */
const NA_FAIXA = 6;
/** Longe da esquina e da faixa de pedestre, em metros, como quem estaciona de verdade. */
const [DA_ESQUINA, DA_FAIXA] = [6, 9];

type Caixa = Forma2 & { tipo: 'caixa' };
interface Candidato extends Pose {
  nota: number;
}

/** Pontos na beira de uma caixa, a no máximo meio metro um do outro. */
function beira({ x, z, rumo, hx, hz }: Caixa): [number, number][] {
  const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
  const saida: [number, number][] = [];
  const por = (l: number, q: number) => saida.push([x + l * c + q * s, z - l * s + q * c]);
  const [nl, nq] = [Math.ceil(hx * 4), Math.ceil(hz * 4)];
  for (let i = 0; i <= nl; i++) for (const q of [-hz, hz]) por(-hx + (2 * hx * i) / nl, q);
  for (let i = 1; i < nq; i++) for (const l of [-hx, hx]) por(l, -hz + (2 * hz * i) / nq);
  return saida;
}

/** A caixa toca a coisa, ou fica a menos de `folga` dela. */
export function encostam(a: Caixa, b: Forma2, folga = FOLGA): boolean {
  if (Math.hypot(a.x - b.x, a.z - b.z) > Math.hypot(a.hx, a.hz) + (b.tipo === 'circulo' ? b.r : Math.hypot(b.hx, b.hz)) + folga) return false;
  if (b.tipo === 'circulo') return distancia(a, b.x, b.z).d < b.r + folga;
  return beira(a).some(([x, z]) => distancia(b, x, z).d < folga) || beira(b).some(([x, z]) => distancia(a, x, z).d < folga);
}

const emPredio = (mapas: ConsultaCidade, x: number, z: number): boolean => mapas.prediosPerto(x, z, 1).some((p) => dentroDoContorno(x, z, p.contorno));

/** A rua em que se pode parar: nem a de serviço nem a rodovia. */
const serve = (v: PecaVia): boolean => v.tipo !== 'servico' && v.tipo !== 'rodovia';

/** Os pontos do eixo das ruas em volta, de `PASSO` em `PASSO`, longe de esquina, faixa, lombada e valeta. */
function* aoLongo(mapas: ConsultaCidade, alvo: { x: number; z: number }, ponta: number): Generator<{ via: PecaVia; x: number; z: number; rumo: number }> {
  for (const via of mapas.vias) {
    if (!serve(via)) continue;
    const e = via.estacoes;
    const longe = (p: PecaVia['pontas'][number]) => (!p.cruzamento ? 0 : p.faixaPedestre ? DA_FAIXA : DA_ESQUINA) + ponta;
    const [de, ate] = [e[0]!.s + longe(via.pontas[0]), e.at(-1)!.s - longe(via.pontas[1])];
    let k = 1;
    for (let s = de; s <= ate; s += PASSO) {
      while (k < e.length - 1 && e[k]!.s < s) k++;
      const [a, b] = [e[k - 1]!, e[k]!];
      const t = Math.min(1, Math.max(0, (s - a.s) / (b.s - a.s || 1)));
      const [x, z] = [a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t];
      if (Math.hypot(x - alvo.x, z - alvo.z) > ALCANCE) continue;
      if (via.defeitos.some((d) => (d.tipo === 'lombada' || d.tipo === 'valeta') && Math.abs(d.s - s) < 3.5)) continue;
      yield { via, x, z, rumo: Math.atan2(b.x - a.x, b.z - a.z) };
    }
  }
}

/** A lataria inteira no asfalto, fora de prédio e sem tocar em nada. */
export function carroLivre(mapas: ConsultaCidade, coisas: readonly Forma2[], ficha: FichaCarro, { x, z, rumo }: Pose): boolean {
  const caixa = formaDoCarro(ficha, x, z, rumo);
  if (beira(caixa).some(([px, pz]) => mapas.ruaPerto(px, pz)?.onde !== 'pista' || emPredio(mapas, px, pz))) return false;
  return !coisas.some((o) => encostam(caixa, o));
}

const primeiro = (l: Candidato[], vale: (c: Candidato) => boolean): Pose | null => {
  const c = l.sort((a, b) => a.nota - b.nota).find(vale);
  return c ? { x: c.x, z: c.z, rumo: c.rumo } : null;
};

/** Onde parar o carro, o mais perto possível de `alvo`: encostado à direita de quem segue, ou na faixa da direita. Nulo se não há onde. */
export function vagaPerto(mapas: ConsultaCidade, coisas: readonly Forma2[], ficha: FichaCarro, alvo: { x: number; z: number }): Pose | null {
  const candidatos: Candidato[] = [];
  for (const { via, x: ex, z: ez, rumo: eixo } of aoLongo(mapas, alvo, ficha.comprimento / 2)) {
    const encostado = via.g - ficha.largura / 2 - DA_GUIA;
    const faixa = Math.min(via.g - 1.3, 1.7);
    for (const sentido of via.maoUnica ? [1] : [1, -1]) {
      const rumo = sentido > 0 ? eixo : eixo + Math.PI;
      // `fora`: metros para a direita de quem segue
      for (const [fora, pior] of [[encostado, 0], [faixa, NA_FAIXA]] as const) {
        if (fora < 0) continue;
        const [x, z] = [ex - Math.cos(rumo) * fora, ez + Math.sin(rumo) * fora];
        candidatos.push({ x, z, rumo, nota: Math.hypot(x - alvo.x, z - alvo.z) + pior });
      }
    }
  }
  return primeiro(candidatos, (c) => carroLivre(mapas, coisas, ficha, c));
}

/** Onde ficar de pé: na calçada, o mais perto de `alvo`, de costas para a rua. Nulo se não há onde. */
export function calcadaPerto(mapas: ConsultaCidade, coisas: readonly Forma2[], alvo: { x: number; z: number }): Pose | null {
  const candidatos: Candidato[] = [];
  for (const { via, x: ex, z: ez, rumo } of aoLongo(mapas, alvo, 0)) {
    for (const lado of [1, -1]) {
      const calcada = via.calcada[lado > 0 ? 0 : 1];
      // sem calçada (rua de bairro sem obra), na beirada da rua
      const fora = calcada >= 0.8 ? via.g + Math.min(calcada / 2, 1.4) : via.g - 0.5;
      // a esquerda de quem segue as estações é (cos, -sin)
      const [dx, dz] = [Math.cos(rumo) * lado, -Math.sin(rumo) * lado];
      const [x, z] = [ex + dx * fora, ez + dz * fora];
      candidatos.push({ x, z, rumo: Math.atan2(dx, dz), nota: Math.hypot(x - alvo.x, z - alvo.z) + (calcada >= 0.8 ? 0 : NA_FAIXA) });
    }
  }
  return primeiro(candidatos, ({ x, z }) => {
    const r = mapas.ruaPerto(x, z);
    if (!r || (r.onde !== 'calcada' && r.via.calcada[r.lado > 0 ? 0 : 1] >= 0.8) || emPredio(mapas, x, z)) return false;
    return !coisas.some((o) => distancia(o, x, z).d < PESSOA);
  });
}
