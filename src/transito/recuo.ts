import type { Forma2 } from '../pessoas/mente/plano';
import { encostados } from '../pessoas/mente/transito-perto';
import { type NaLinha, anguloEntre } from './linha';
import { type Caixa, caixaNoEixo } from './manobra';
import type { Motorista, Trecho } from './motorista';

/*
 * A ré de quem dá passagem: volta pela rua por onde veio, chegando para o canto, até onde nada atrapalha.
 */

/** Entre duas poses do caminho, em metros. */
const PASSO = 0.25;
/** Menos que isto não adianta, em metros. */
export const RE_MINIMA = 1.2;
/** Folga até o que está parado, em metros. */
const FOLGA = 0.08;

export interface Re {
  poses: NaLinha[];
  metros: number;
}

/** Metros para dentro da esquina de trás, no máximo. */
const NA_ESQUINA = 7;

/** Quanto dá para voltar sem entrar no cruzamento que ficou para trás, ou só um pouco, na `esquina` livre; com `atravessa`, até a rua de onde veio. */
export function fundo(m: Motorista, esquina: Trecho | null = null, atravessa = false): number {
  const tras = m.s - m.veiculo.comprimento;
  const t = m.trecho(tras);
  if (esquina && atravessa) return Math.max(0, tras - m.rota[0]!.ini - 0.3);
  // ainda no meio do cruzamento que é dele: volta por onde entrou, até a rua de onde veio
  if (t.via.passa && m.passes.has(t)) return Math.max(0, tras - (m.rota[m.rota.indexOf(t) - 1] ?? t).ini - 0.3);
  if (esquina) return Math.max(0, Math.min(tras - esquina.ini, tras - esquina.ini - esquina.via.linha.total + NA_ESQUINA));
  return t.via.passa ? 0 : Math.max(0, tras - t.ini - 0.3);
}

/** O caminho do eixo de trás, de ré, chegando para o canto da faixa ou, se `reto`, sem sair do lado em que está. */
function caminho(m: Motorista, metros: number, reto: boolean): NaLinha[] {
  const { balanco, entreEixos } = m.veiculo;
  const [frente, tras] = m.eixos();
  const rumo = Math.atan2(frente.x - tras.x, frente.z - tras.z);
  const s0 = m.s - balanco - entreEixos;
  const canto = (s: number) => {
    const t = m.trecho(s);
    return m.trilha(t.via)?.lado(s - t.ini, true) ?? 0;
  };
  // onde o eixo está agora, e para que lado vai se o volante ficar como está
  const aqui = m.em(s0, 0);
  const lado = (tras.x - aqui.x) * Math.cos(aqui.rumo) - (tras.z - aqui.z) * Math.sin(aqui.rumo);
  const vira = -Math.tan(Math.max(-0.7, Math.min(0.7, anguloEntre(aqui.rumo, rumo))));
  const alvo = (d: number) => (reto ? lado : canto(s0 - d));
  const falta = lado - alvo(0);
  const some = Math.max(5, 4 * Math.abs(falta), 14 * Math.abs(vira));
  const n = Math.max(4, Math.ceil(metros / PASSO));
  const poses = Array.from({ length: n + 1 }, (_, i): NaLinha => {
    const d = (i / n) * metros;
    const u = Math.min(1, d / some);
    // começa no lado e no rumo em que está, e chega macio ao canto
    const resto = falta * (1 - u * u * (3 - 2 * u)) + vira * some * u * (1 - u) ** 2;
    return m.em(s0 - d, alvo(d) + resto);
  });
  return poses.map((p, i) => {
    const [a, b] = [poses[Math.max(0, i - 1)]!, poses[Math.min(n, i + 1)]!];
    return { x: p.x, z: p.z, rumo: i === 0 ? rumo : Math.atan2(a.x - b.x, a.z - b.z) };
  });
}

/** Já encosta nela, e ela está à frente ou do lado: a ré só o tira dali. */
const larga = (c: Caixa, f: Forma2): boolean => encostados(c, f, 0) && (f.x - c.x) * Math.sin(c.rumo) + (f.z - c.z) * Math.cos(c.rumo) > -c.hz * 0.3;

/** A ré mais comprida que cabe, até `metros`; nula se não há como sair dali. Com `soReto`, não vai para o canto. */
export function planejarRe(m: Motorista, metros: number, estorva: readonly Forma2[], esquina: Trecho | null = null, soReto = false): Re | null {
  const quer = Math.min(metros, fundo(m, esquina, soReto));
  if (quer < RE_MINIMA) return null;
  let melhor: Re | null = null;
  for (const reto of soReto ? [true] : [false, true]) {
    const poses = caminho(m, quer, reto);
    const aqui = caixaNoEixo(m.veiculo, poses[0]!, FOLGA);
    const perto = estorva.filter((f) => !larga(aqui, f));
    const bate = poses.findIndex((p, i) => i > 0 && perto.some((f) => encostados(caixaNoEixo(m.veiculo, p, FOLGA), f, 0)));
    const ate = bate < 0 ? poses.length - 1 : Math.max(0, bate - 3);
    const d = (ate / (poses.length - 1)) * quer;
    if (d >= RE_MINIMA && d > (melhor?.metros ?? 0) + 0.5) melhor = { poses: poses.slice(0, ate + 1), metros: d };
    if (melhor && melhor.metros > quer - 0.5) return melhor;
  }
  return melhor;
}
