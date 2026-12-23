import type { Cruzamento, PecaVia, TipoVia } from '../real/formato';
import { type No, type Rua, montarBairro } from './bairro';
import type { P2 } from './linha';
import { pontoDaRua } from './ponto-da-rua';
import type { RedeAPe } from '../pessoas/mente/rede';
import type { Bairro, Via } from './rede';

/** O que o trânsito precisa saber da cidade: `ConsultaCidade` já responde a tudo. */
export interface MapaDaCidade {
  readonly vias: readonly PecaVia[];
  readonly cruzamentos: readonly Cruzamento[];
  altura(x: number, z: number): number;
}

export interface BairroReal extends Bairro {
  /** Voltas que um ônibus pode fazer, cada uma com ao menos um ponto. */
  linhas: readonly (readonly string[])[];
}

/** Em m/s: no centro anda-se devagar. */
const LIMITE: Record<TipoVia, number> = { rodovia: 13, avenida: 11.5, coletora: 10, rua: 8.3, servico: 4 };
/** Faixa da calçada que fica para os postes e as árvores. */
const POSTES = 1.05;
const CARRO_PARADO = 2.1;
/** Com carro parado dos dois lados e menos pista livre que isto, dois não se cruzam: o trânsito vai numa mão só. */
const DOIS_CRUZAM = 4.6;
const chave = (e: { x: number; z: number }): string => `${e.x},${e.z}`;

/** De que lado cabe carro parado sem fechar a rua, com a mesma conta de quem estaciona os carros. */
function vagasDe(v: PecaVia): [esquerda: number, direita: number] {
  const passagem = (v.maoUnica ? v.faixas : Math.max(1, v.faixas - 1)) * 2.7;
  if (v.tipo === 'servico' || v.tipo === 'rodovia' || v.piso === 'terra') return [0, 0];
  const cabe = (n: number) => v.g * 2 - CARRO_PARADO * n >= passagem;
  return [v.calcada[0] > 0 && cabe(2) ? CARRO_PARADO : 0, v.calcada[1] > 0 && cabe(1) ? CARRO_PARADO : 0];
}

/** Emenda as peças de cada trecho, de cruzamento a cruzamento. */
function trechos(vias: readonly PecaVia[]): PecaVia[][] {
  const por = new Map<number, PecaVia[]>();
  for (const v of vias) {
    if (v.tipo === 'servico') continue;
    const l = por.get(v.trecho);
    if (l) l.push(v);
    else por.set(v.trecho, [v]);
  }
  const saida: PecaVia[][] = [];
  for (const l of por.values()) {
    l.sort((a, b) => a.estacoes[0]!.s - b.estacoes[0]!.s);
    for (const v of l) {
      const ultimo = saida.at(-1);
      if (ultimo && ultimo[0]!.trecho === v.trecho && chave(ultimo.at(-1)!.estacoes.at(-1)!) === chave(v.estacoes[0]!)) ultimo.push(v);
      else saida.push([v]);
    }
  }
  return saida;
}

/** Quem chega por esta ponta espera a vez: há pare, ou é a entrada de uma rotatória. */
const espera = (p: PecaVia['pontas'][number]): boolean => p.linhaPare || p.cede;

/** As ruas da cidade, com faixas de carro, faróis, calçadas, travessias, pontos e linhas de ônibus. */
export function bairroReal(mapa: MapaDaCidade): BairroReal {
  const donoDaPonta = new Map<string, string>();
  const nos: No[] = mapa.cruzamentos.map((c, i) => {
    // o número do nó no grafo da cidade não muda quando a janela anda
    const id = `c${c.no >= 0 ? c.no : `x${i}`}`;
    for (const b of c.bracos) donoDaPonta.set(chave(b.estacao), id);
    return {
      id, x: c.x, z: c.z,
      // os faróis de uma rua abrem um depois do outro, no passo de quem vem andando
      ...(c.semaforo && { farol: { verde: 13, pes: 8, atraso: (c.x + c.z) / 9 } }),
      ...(c.tipo === 2 && { roda: { ilha: c.ilha!, raio: c.raio! } }),
    };
  });
  const meio = new Map(nos.map((n) => [n.id, n]));
  const pontos = new Map<string, number>();
  const ruas = trechos(mapa.vias).map((pecas): Rua => {
    const v = pecas[0]!;
    const [a, b] = [v.estacoes[0]!, pecas.at(-1)!.estacoes.at(-1)!];
    const no = (e: { x: number; z: number }): string => {
      const dono = donoDaPonta.get(chave(e));
      if (dono) return dono;
      // a rua sai do que foi gravado
      const id = `fim:${chave(e)}`;
      if (!meio.has(id)) meio.set(id, { id, x: e.x, z: e.z });
      return id;
    };
    const [de, ate] = [no(a), no(b)];
    const [n0, n1] = [meio.get(de)!, meio.get(ate)!];
    const pontas: [number, number] = [Math.hypot(a.x - n0.x, a.z - n0.z), Math.hypot(b.x - n1.x, b.z - n1.z)];
    const linha = pecas.flatMap((p, i) => p.estacoes.slice(i ? 1 : 0)).map((e): P2 => [e.x, e.z]);
    const id = `${v.trecho}:${Math.round(a.s)}`;
    for (const p of pecas) {
      const q = pontoDaRua(p);
      if (q) pontos.set(`${id}:ida`, q.s - a.s);
    }
    const vagas = vagasDe(v);
    const maoUnica = v.maoUnica || v.g * 2 - vagas[0] - vagas[1] < DOIS_CRUZAM;
    return {
      id, de, ate, meio: linha.slice(pontas[0] > 0.01 ? 0 : 1, pontas[1] > 0.01 ? undefined : -1), bocas: pontas,
      pista: v.g * 2, calcada: v.calcada, vagas, postes: POSTES, maoUnica, faixas: maoUnica && !v.maoUnica ? 1 : v.faixas, limite: LIMITE[v.tipo],
      preferencial: !!v.rotatoria || v.tipo === 'avenida' || v.tipo === 'coletora', pare: [espera(v.pontas[0]), espera(pecas.at(-1)!.pontas[1])],
    };
  });
  const b = montarBairro([...meio.values()], ruas, (x, z) => mapa.altura(x, z));
  const vias = semBecos(b.vias);
  for (const id of pontos.keys()) if (!vias.has(id)) pontos.delete(id);
  return { ...b, vias, pontos, aPe: foraDoAsfalto(b.aPe, mapa.vias), linhas: linhasDeOnibus(vias, pontos) };
}

/** Lado do quadrado em que as pistas são procuradas, em metros. */
const QUADRADO = 16;

/** Tira os caminhos a pé que caem na pista de outra rua: o lado de dentro das avenidas de duas pistas e das praças. */
function foraDoAsfalto(aPe: RedeAPe, vias: readonly PecaVia[]): RedeAPe {
  // cada quadrado do mapa sabe os pedaços de pista que passam por ele
  const grade = new Map<number, { x: number; z: number; dx: number; dz: number; l2: number; ate2: number }[]>();
  const casa = (i: number, j: number) => i * 65536 + j;
  for (const v of vias) {
    if (v.tipo === 'servico') continue;
    const r = v.g + 0.1;
    for (let k = 1; k < v.estacoes.length; k++) {
      const [a, b] = [v.estacoes[k - 1]!, v.estacoes[k]!];
      const [dx, dz] = [b.x - a.x, b.z - a.z];
      const p = { x: a.x, z: a.z, dx, dz, l2: dx * dx + dz * dz || 1, ate2: r * r };
      for (let j = Math.floor((Math.min(a.z, b.z) - r) / QUADRADO); j <= Math.floor((Math.max(a.z, b.z) + r) / QUADRADO); j++) {
        for (let i = Math.floor((Math.min(a.x, b.x) - r) / QUADRADO); i <= Math.floor((Math.max(a.x, b.x) + r) / QUADRADO); i++) {
          const l = grade.get(casa(i, j));
          if (l) l.push(p);
          else grade.set(casa(i, j), [p]);
        }
      }
    }
  }
  const noAsfalto = (x: number, z: number): boolean => (grade.get(casa(Math.floor(x / QUADRADO), Math.floor(z / QUADRADO))) ?? []).some((p) => {
    const t = Math.min(1, Math.max(0, ((x - p.x) * p.dx + (z - p.z) * p.dz) / p.l2));
    return (p.x + p.dx * t - x) ** 2 + (p.z + p.dz * t - z) ** 2 < p.ate2;
  });
  const passeios = aPe.passeios.filter((p) => !p.pontos.some(([x, , z]) => noAsfalto(x, z)));
  const ficam = new Set(passeios.map((p) => p.id));
  const ligadas = new Set(passeios.flatMap((p) => [...p.ligaInicio, ...p.ligaFim]));
  const travessias = aPe.travessias.filter((t) => ligadas.has(t.id));
  for (const t of travessias) ficam.add(t.id);
  const so = (ids: readonly string[]) => ids.filter((id) => ficam.has(id));
  return { passeios: passeios.map((p) => ({ ...p, ligaInicio: so(p.ligaInicio), ligaFim: so(p.ligaFim) })), travessias };
}

/** Tira do trânsito as ruas que só levam para fora do mapa: ninguém some no fim delas. */
function semBecos(vias: ReadonlyMap<string, Via>): Map<string, Via> {
  const vivas = new Set(vias.keys());
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (const id of vivas) {
      if (vias.get(id)!.depois.some((d) => vivas.has(d))) continue;
      vivas.delete(id);
      mudou = true;
    }
  }
  return new Map([...vivas].map((id) => {
    const v = vias.get(id)!;
    const { passa, aoLado } = v;
    const viva = (o: string | null) => (o && vivas.has(o) ? o : null);
    return [id, {
      ...v, depois: v.depois.filter((d) => vivas.has(d)),
      ...(aoLado && { aoLado: { ...aoLado, esquerda: viva(aoLado.esquerda), direita: viva(aoLado.direita) } }),
      ...(passa && { passa: { ...passa, cruza: passa.cruza.filter((q) => vivas.has(q.via)), junto: passa.junto.filter((q) => vivas.has(q.via)) } }),
    }];
  }));
}

/** Uma volta mais curta que isto, em metros, é dar a volta no quarteirão. */
const VOLTA_MINIMA = 450;
const LINHAS = 5;
/** Entre duas filas de carros parados, em metros. */
const ONIBUS_PASSA = 2.9;

/** Voltas que saem de cada ponto e tornam a ele, das que passam por mais pontos que as outras ainda não servem. */
function linhasDeOnibus(vias: ReadonlyMap<string, Via>, pontos: ReadonlyMap<string, number>): string[][] {
  const voltas = [...pontos.keys()].flatMap((p) => volta(vias, pontos, p) ?? []);
  const saida: string[][] = [];
  const servidos = new Set<string>();
  while (saida.length < LINHAS) {
    const nota = (v: readonly string[]) => v.filter((id) => pontos.has(id) && !servidos.has(id)).length;
    const melhor = voltas.reduce<string[] | null>((m, v) => (nota(v) > (m ? nota(m) : 0) ? v : m), null);
    if (!melhor) break;
    saida.push(melhor);
    for (const id of melhor) servidos.add(id);
  }
  return saida;
}

/** O caminho mais barato que sai desta rua e volta a ela, sem ser curto demais. Passar num ponto sai mais em conta. */
function volta(vias: ReadonlyMap<string, Via>, pontos: ReadonlyMap<string, number>, inicio: string): string[][] {
  interface Passo { id: string; custo: number; metros: number; veio: Passo | null }
  const fila: Passo[] = [{ id: inicio, custo: 0, metros: 0, veio: null }];
  const vistos = new Map<string, number>();
  for (let n = 0; fila.length && n < 4000; n++) {
    let k = 0;
    fila.forEach((p, i) => p.custo < fila[k]!.custo && (k = i));
    const [p] = fila.splice(k, 1) as [Passo];
    for (const passagem of vias.get(p.id)!.depois) {
      const q = vias.get(passagem)!;
      const prox = q.depois[0]!;
      const { livre } = vias.get(prox)!;
      if (livre && livre.esquerda + livre.direita < ONIBUS_PASSA) continue;
      const metros = p.metros + q.linha.total + vias.get(prox)!.linha.total;
      if (prox === inicio) {
        if (metros < VOLTA_MINIMA) continue;
        const saida: string[] = [];
        for (let x: Passo | null = p; x; x = x.veio) saida.unshift(x.id);
        return [saida];
      }
      const custo = p.custo + metros - p.metros + (q.passa!.vira ? 25 : 0) - (pontos.has(prox) ? 60 : 0);
      // cada rua entra por até dois caminhos de tamanhos diferentes: o curto pode dar numa volta curta demais
      const vezes = vistos.get(prox) ?? 0;
      let repete = false;
      for (let x: Passo | null = p; x && !repete; x = x.veio) repete = x.id === prox;
      if (repete || vezes >= 3) continue;
      vistos.set(prox, vezes + 1);
      fila.push({ id: prox, custo, metros, veio: p });
    }
  }
  return [];
}
