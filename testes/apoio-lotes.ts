import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { CidadeDaHistoria } from '../src/historia/lugares';
import { cidadeInteira } from '../src/historia/malha';
import { maisPerto } from '../src/jogo/posto';
import { tipoDoPredio } from '../src/marcos/bloco';
import { ConsultaCidade } from '../src/real/consulta';
import { type Bloco, type Predio, lerBloco } from '../src/real/formato';
import type { BlocoGerado } from '../src/real/gerar';
import { type Inventado, MINIMO, area, frenteDe } from '../src/real/lotes-inventados';
import { lerRuas } from '../src/real/ruas';
import { CENTRO, gerar, lerCidade } from './apoio-real';

/** A que distância do restaurante o mercado ainda serve às missões, e a que distância de onde se começa fica o posto, em metros. */
const [ATE_O_MERCADO, ATE_O_POSTO] = [850, 300];
/** Quanto o terreno do mercado pode cair de um canto a outro, em metros. */
const CAI = 1;

const pasta = fileURLToPath(new URL('../public/cidade/', import.meta.url));
const { indice, relevo } = lerCidade({ i0: 0, j0: 0, i1: -1, j1: -1 });
const gravados = new Set((JSON.parse(readFileSync(`${pasta}indice.json`, 'utf8')) as typeof indice).blocos);
const lerSem = (i: number, j: number, inventados: readonly Inventado[]): Bloco | null =>
  gravados.has(`${i}_${j}`) ? lerBloco(JSON.parse(readFileSync(`${pasta}b_${i}_${j}.json`, 'utf8')), indice.lado, inventados) : null;

let ruas: CidadeDaHistoria | null = null;
const cidade = () => (ruas ??= cidadeInteira(lerRuas(JSON.parse(readFileSync(`${pasta}ruas.json`, 'utf8'))), new ConsultaCidade(indice, relevo)));

/** A altura do que se vê num ponto do bloco. */
export function alturaVista({ malhas, x0, z0 }: BlocoGerado): (x: number, z: number) => number {
  const chao = malhas.filter((m) => m.nome !== 'colisao');
  return (gx, gz) => {
    const [x, z] = [gx - x0, gz - z0];
    let alto = -Infinity;
    for (const { posicoes: p, indices } of chao) {
      for (let k = 0; k < indices.length; k += 3) {
        const [i, j, l] = [indices[k]! * 3, indices[k + 1]! * 3, indices[k + 2]! * 3];
        const [ax, az, bx, bz] = [p[i]! - p[l]!, p[i + 2]! - p[l + 2]!, p[j]! - p[l]!, p[j + 2]! - p[l + 2]!];
        const dobro = ax * bz - az * bx;
        if (Math.abs(dobro) < 1e-9) continue;
        const [dx, dz] = [x - p[l]!, z - p[l + 2]!];
        const [u, v] = [(dx * bz - dz * bx) / dobro, (ax * dz - az * dx) / dobro];
        if (u >= 0 && v >= 0 && u + v <= 1) alto = Math.max(alto, u * p[i + 1]! + v * p[j + 1]! + (1 - u - v) * p[l + 1]!);
      }
    }
    return alto;
  };
}

const queda = ({ contorno }: Predio): number => {
  const ys = contorno.map(([x, z]) => relevo.altura(x, z));
  return Math.max(...ys) - Math.min(...ys);
};

/** O que impede este lote de ser o posto ou o mercado da história; vazio se ele serve. */
export function defeitos(v: Inventado): string[] {
  const blocos = new Map<string, Bloco>();
  for (let j = v.j - 1; j <= v.j + 1; j++) for (let i = v.i - 1; i <= v.i + 1; i++) {
    const b = lerSem(i, j, [v]);
    if (b) blocos.set(`${i}_${j}`, b);
  }
  const b = blocos.get(`${v.i}_${v.j}`);
  const p = b?.predios.find((q) => q.uso === v.uso);
  if (!b || !p) return ['não há lote ali'];
  const saida: string[] = [];
  const reclamar = (ruim: boolean, texto: string) => void (ruim && saida.push(texto));
  const { x, z } = frenteDe(p);
  reclamar(!p.porRegra, 'há um lugar de verdade ali');
  reclamar(Math.hypot(x - v.x, z - v.z) > 2, 'o lote escolhido não é este');
  reclamar(tipoDoPredio(p) !== v.uso, 'pequeno demais');
  const baixas = b.vias.flatMap((q) => q.rebaixos.filter((r) => r.largura >= 8).map((r) => q.estacoes.reduce((m, e) => (Math.abs(e.s - r.s) < Math.abs(m.s - r.s) ? e : m))));
  reclamar(!baixas.some((e) => Math.hypot(e.x - x, e.z - z) < 20), 'sem guia rebaixada na frente');
  const l = cidade().junto(x, z, 18);
  reclamar(!l || Math.hypot(l.porta.x - x, l.porta.z - z) > 9, 'sem rua boa de parar na frente');
  if (v.uso === 'mercado') {
    reclamar(queda(p) > CAI, `cai ${queda(p).toFixed(2)} m`);
    return saida;
  }
  if (saida.length) return saida;
  const g = gerar({ indice, relevo, blocos }, v.i, v.j);
  const { paradas } = g;
  const ys = paradas.map((q) => q.y);
  reclamar(paradas.filter((q) => q.tipo === 'abastecer').length < 2 || !paradas.some((q) => q.tipo === 'calibrar'), 'faltam bombas ou calibrador');
  reclamar(Math.max(...ys) - Math.min(...ys) > 0.9, 'as bombas ficam em degraus');
  reclamar((maisPerto(paradas, indice.partida)?.distancia ?? Infinity) >= ATE_O_POSTO, 'longe de onde se começa');
  const altura = alturaVista(g);
  const fora = Math.max(0, ...paradas.flatMap((q) => [[1.3, 0.74], [1.3, -0.74], [-1.3, 0.74], [-1.3, -0.74]].map(([ao, lado]) => {
    const [s, k] = [Math.sin(q.rumo), Math.cos(q.rumo)];
    return Math.abs(altura(q.x + s * ao! + k * lado!, q.z + k * ao! - s * lado!) - q.y);
  })));
  reclamar(fora >= 0.075, `o piso fica ${(fora * 100).toFixed(0)} cm fora do que se vê`);
  return saida;
}

/** O lote de hoje, se ainda serve; senão, o mais plano que serve. */
export function escolher(hoje: Inventado, ocupados: readonly Inventado[]): Inventado {
  if (!defeitos(hoje).length) return hoje;
  const { uso } = hoje;
  const { lado, lotes } = indice;
  const meio = lotes!.restaurante!;
  const n = Math.ceil(ATE_O_MERCADO / lado);
  const [ci, cj] = [Math.floor(meio.x / lado), Math.floor(meio.z / lado)];
  const { i0, i1, j0, j1 } = uso === 'posto' ? CENTRO : { i0: ci - n, i1: ci + n, j0: cj - n, j1: cj + n };
  const candidatos: { v: Inventado; cai: number }[] = [];
  for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
    // num bloco só cabe um
    if (ocupados.some((o) => o.i === i && o.j === j)) continue;
    for (const p of lerSem(i, j, [])?.predios ?? []) {
      const { x, z, largura } = frenteDe(p);
      if (!p.porRegra || largura < MINIMO || area(p.contorno) / largura < MINIMO) continue;
      if (uso === 'mercado' && Math.hypot(x - meio.x, z - meio.z) > ATE_O_MERCADO) continue;
      candidatos.push({ v: { uso, i, j, x: Math.round(x * 10) / 10, z: Math.round(z * 10) / 10 }, cai: queda(p) });
    }
  }
  const melhor = candidatos.sort((a, b) => a.cai - b.cai).find(({ v }) => !defeitos(v).length);
  if (!melhor) throw new Error(`Nenhum lote vago serve para o ${uso}`);
  return melhor.v;
}
