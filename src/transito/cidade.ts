import { rumoDe } from '../fisica/matematica';
import { encostados } from '../pessoas/mente/transito-perto';
import type { Cruzamento, PecaVia, TipoVia } from '../real/formato';
import { VAGA, ladosCheios, naVaga, paraNaRua, vagasDaRua } from '../real/parados';
import { eixoPintado } from '../real/pintura';
import { Pista } from '../real/vias';
import { type Servico, ateOFim } from '../vida/servicos';
import { MEIA_VOLTA, type No, type Rua, tecerBairro } from './bairro';
import { type P2, anguloEntre } from './linha';
import { type Caixa, retornar } from './manobra';
import { pontoDaRua } from './ponto-da-rua';
import type { Passeio, RedeAPe } from '../pessoas/mente/rede';
import type { Bairro, Via } from './rede';

/** O que o trânsito precisa saber da cidade: `ConsultaCidade` já responde a tudo. */
export interface MapaDaCidade {
  readonly vias: readonly PecaVia[];
  readonly cruzamentos: readonly Cruzamento[];
}

/** O pedaço da cidade em volta de quem joga: só as ruas que chegam a `raio` metros dele. */
export interface Janela {
  x: number;
  z: number;
  raio: number;
}

export interface BairroReal extends Bairro {
  /** Voltas que um ônibus pode fazer, cada uma com ao menos um ponto. */
  linhas: readonly (readonly string[])[];
}

/** Em m/s: no centro anda-se devagar. */
const LIMITE: Record<TipoVia, number> = { rodovia: 13, avenida: 11.5, coletora: 10, rua: 8.3, servico: 4 };
/** Faixa da calçada que fica para os postes e as árvores. */
const POSTES = 1.05;
const chave = (e: { x: number; z: number }): string => `${e.x},${e.z}`;
/** A tantos metros da beira da janela, para dentro, já não se vê quem sai da cidade. */
const BEIRA = 150;

/** Quanto da pista fica para os carros parados de cada lado. */
function vagasDe(v: PecaVia): [esquerda: number, direita: number] {
  const lados = paraNaRua(v) ? ladosCheios(v) : [];
  return [lados.includes(1) ? VAGA.largura : 0, lados.includes(-1) ? VAGA.largura : 0];
}

/** Emenda as peças de cada trecho, de cruzamento a cruzamento. Do trecho que sai da janela e volta fica só o pedaço mais perto. */
function trechos(vias: readonly PecaVia[], janela: Janela | undefined): PecaVia[][] {
  const por = new Map<number, PecaVia[]>();
  for (const v of vias) {
    if (v.tipo === 'servico') continue;
    const l = por.get(v.trecho);
    if (l) l.push(v);
    else por.set(v.trecho, [v]);
  }
  const longe = (l: readonly PecaVia[]) => Math.min(...l.flatMap((v) => v.estacoes.map((e) => Math.hypot(e.x - (janela?.x ?? 0), e.z - (janela?.z ?? 0)))));
  return [...por.values()].map((l) => {
    l.sort((a, b) => a.estacoes[0]!.s - b.estacoes[0]!.s);
    const partes: PecaVia[][] = [];
    for (const v of l) {
      const ultima = partes.at(-1);
      if (ultima && chave(ultima.at(-1)!.estacoes.at(-1)!) === chave(v.estacoes[0]!)) ultima.push(v);
      else partes.push([v]);
    }
    return partes.length === 1 ? partes[0]! : partes.reduce((a, b) => (longe(b) < longe(a) ? b : a));
  });
}

/** Quem chega por esta ponta espera a vez: há pare, ou é a entrada de uma rotatória. */
const espera = (p: PecaVia['pontas'][number]): boolean => p.linhaPare || p.cede;

/** As ruas da cidade, com faixas de carro, faróis, calçadas, travessias, pontos e linhas de ônibus. */
export const bairroReal = (mapa: MapaDaCidade, janela?: Janela): BairroReal => ateOFim(tecerBairroReal(mapa, janela));

/** O mesmo, aos pedaços. A mesma rua e a mesma passagem têm sempre o mesmo nome, seja qual for a janela. */
export function* tecerBairroReal(mapa: MapaDaCidade, janela?: Janela): Servico<BairroReal> {
  const perto = (p: { x: number; z: number }): boolean => !janela || Math.hypot(p.x - janela.x, p.z - janela.z) < janela.raio;
  const pecasDaqui = mapa.vias.filter((v) => v.estacoes.some(perto));
  yield;
  const donoDaPonta = new Map<string, string>();
  const nos: No[] = mapa.cruzamentos.filter((c) => perto(c) || c.bracos.some((b) => perto(b.estacao))).map((c) => {
    const id = `c${c.no >= 0 ? c.no : chave(c)}`;
    for (const b of c.bracos) donoDaPonta.set(chave(b.estacao), id);
    return {
      id, x: c.x, z: c.z,
      // os faróis de uma rua abrem um depois do outro, no passo de quem vem andando
      ...(c.semaforo && { farol: { verde: 13, pes: 8, atraso: (c.x + c.z) / 9 } }),
      ...(c.tipo === 2 && { roda: { ilha: c.ilha!, raio: c.raio! } }),
      ...(c.largo && { largo: true }),
    };
  });
  const meio = new Map(nos.map((n) => [n.id, n]));
  const pontos = new Map<string, number>();
  // longe de quem joga, a rua que passa da beira da janela continua: o carro que vai por ela some lá fora
  const abertas = new Set<string>();
  const longe = (e: { x: number; z: number }): boolean => !!janela && Math.hypot(e.x - janela.x, e.z - janela.z) > janela.raio - BEIRA;
  yield;
  const pecasDe = new Map<string, PecaVia[]>();
  const ruas = trechos(pecasDaqui, janela).map((pecas): Rua => {
    const v = pecas[0]!;
    pecasDe.set(String(v.trecho), pecas);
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
    const id = String(v.trecho);
    if (ate.startsWith('fim') && longe(b)) abertas.add(`${id}:ida`);
    if (de.startsWith('fim') && longe(a)) abertas.add(`${id}:volta`);
    for (const p of pecas) {
      const q = pontoDaRua(p);
      if (q) pontos.set(`${id}:ida`, q.s - a.s);
    }
    return {
      id, de, ate, meio: linha.slice(pontas[0] > 0.01 ? 0 : 1, pontas[1] > 0.01 ? undefined : -1), bocas: pontas,
      pista: v.g * 2, calcada: v.calcada, vagas: vagasDe(v), postes: POSTES, maoUnica: v.maoUnica, faixas: v.faixas, limite: LIMITE[v.tipo],
      preferencial: !!v.rotatoria || v.tipo === 'avenida' || v.tipo === 'coletora', pare: [espera(v.pontas[0]), espera(pecas.at(-1)!.pontas[1])],
      placa: [v.pontas[0].linhaPare, pecas.at(-1)!.pontas[1].linhaPare],
    };
  });
  yield;
  const b = yield* tecerBairro([...meio.values()], ruas);
  const aberta = (v: Via) => abertas.has(v.id.replace(/\d+$/, ''));
  const vias = semBecos(yield* comRetorno(yield* comBocas(b.vias, pecasDe), pecasDe, aberta), aberta);
  yield;
  for (const id of pontos.keys()) if (!vias.has(id)) pontos.delete(id);
  const aPe = yield* foraDoAsfalto(b.aPe, pecasDaqui, nos);
  return { ...b, vias, pontos, aPe, linhas: yield* linhasDeOnibus(vias, pontos) };
}

/** Lado do quadrado em que as pistas são procuradas, em metros. */
const QUADRADO = 16;

/** Tira os caminhos a pé que caem na pista de outra rua, ou numa rotatória: o lado de dentro das avenidas de duas pistas e das praças. */
function* foraDoAsfalto(aPe: RedeAPe, vias: readonly PecaVia[], nos: readonly No[]): Servico<RedeAPe> {
  // cada quadrado do mapa sabe os pedaços de pista que passam por ele
  const grade = new Map<number, { x: number; z: number; dx: number; dz: number; l2: number; ate2: number }[]>();
  const casa = (i: number, j: number) => i * 65536 + j;
  for (const v of vias) {
    if (v.tipo === 'servico') continue;
    yield;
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
  const rodas = nos.filter((n) => n.roda);
  const noAsfalto = (x: number, z: number): boolean => rodas.some((n) => Math.hypot(x - n.x, z - n.z) < n.roda!.raio - 0.3) || (grade.get(casa(Math.floor(x / QUADRADO), Math.floor(z / QUADRADO))) ?? []).some((p) => {
    const t = Math.min(1, Math.max(0, ((x - p.x) * p.dx + (z - p.z) * p.dz) / p.l2));
    return (p.x + p.dx * t - x) ** 2 + (p.z + p.dz * t - z) ** 2 < p.ate2;
  });
  const passeios: Passeio[] = [];
  for (const p of aPe.passeios) {
    if (!p.pontos.some(([x, , z]) => noAsfalto(x, z))) passeios.push(p);
    yield;
  }
  const ficam = new Set(passeios.map((p) => p.id));
  const ligadas = new Set(passeios.flatMap((p) => [...p.ligaInicio, ...p.ligaFim]));
  const travessias = aPe.travessias.filter((t) => ligadas.has(t.id));
  for (const t of travessias) ficam.add(t.id);
  const so = (ids: readonly string[]) => ids.filter((id) => ficam.has(id));
  return { passeios: passeios.map((p) => ({ ...p, ligaInicio: so(p.ligaInicio), ligaFim: so(p.ligaFim) })), travessias };
}

/** Uma guia rebaixada mais larga que isto, em metros, é de estacionamento, posto ou mercado: por ela se entra vindo dos dois lados. */
const ENTRADA_LARGA = 4;

/** A quanto se passa por uma lombada e por uma valeta, em m/s. */
const NO_BAQUE = { lombada: 4.4, valeta: 5 };

/** Põe em cada faixa as entradas de garagem que dão nela, as lombadas e as valetas, e se a rua diz a mão. */
function* comBocas(vias: ReadonlyMap<string, Via>, pecasDe: ReadonlyMap<string, readonly PecaVia[]>): Servico<Map<string, Via>> {
  const saida = new Map(vias);
  for (const v of vias.values()) {
    if (v.passa) continue;
    const lado = v.id.includes(':volta') ? 1 : -1;
    const pecas = pecasDe.get(v.id.slice(0, v.id.indexOf(':')))!;
    const baques = pecas.flatMap((p) => p.defeitos.flatMap((d) => {
      if (d.tipo !== 'lombada' && d.tipo !== 'valeta') return [];
      const [x, , z] = new Pista(p).em(d.s, 0);
      const { s, longe } = v.linha.achar(x, z);
      return longe < p.g + 1 ? [{ s, meia: d.a / 2, v: NO_BAQUE[d.tipo] }] : [];
    }));
    const diz = pecas.every((p) => p.maoUnica || eixoPintado(p) !== null);
    const bocas = pecas.flatMap((p) => {
      const minhas = p.rebaixos.filter((r) => r.largura > ENTRADA_LARGA || (r.lado === lado && v.aoLado?.direita == null));
      if (!minhas.length) return [];
      const pista = new Pista(p);
      return minhas.flatMap((r) => {
        const [x, , z] = pista.em(r.s, 0);
        const { s, longe } = v.linha.achar(x, z);
        return longe < p.g + 1 ? [{ s, meia: r.largura / 2 + 0.3 }] : [];
      });
    });
    if (bocas.length || baques.length || diz) saida.set(v.id, { ...v, ...(diz && { diz }), ...(baques.length && { baques }), ...(bocas.length && { bocas: bocas.sort((a, b) => a.s - b.s) }) });
    yield;
  }
  return saida;
}

/** Uma rua sem saída mais curta que isto, em metros, ninguém pega. */
const VALE_ENTRAR = 24;

/** No fim da rua sem saída de mão dupla dá-se a volta e sai-se pela outra faixa, onde os carros parados deixam espaço. */
function* comRetorno(vias: ReadonlyMap<string, Via>, pecasDe: ReadonlyMap<string, readonly PecaVia[]>, aberta: (v: Via) => boolean): Servico<Map<string, Via>> {
  const saida = new Map(vias);
  for (const v of vias.values()) {
    const outra = vias.get(v.aoLado?.mesmoSentido ? '' : (v.aoLado?.esquerda ?? ''));
    if (v.depois.length || v.passa || !outra || v.linha.total < VALE_ENTRAR || aberta(v)) continue;
    const pecas = pecasDe.get(v.id.slice(0, v.id.indexOf(':')))!;
    const naIda = v.id.endsWith(':ida');
    // cada vaga conta como cheia: quem não está ali agora pode chegar
    const cheias = (naIda ? pecas.slice(-2) : pecas.slice(0, 2)).flatMap(vagasDaRua).map((q): Caixa => {
      const { x, z, rot } = naVaga(q, 1.85);
      return { tipo: 'caixa', x, z, rumo: rumoDe(rot), hx: 0.93, hz: 2.3 };
    });
    const retorno = retornar(v, outra, (c) => cheias.some((f) => Math.hypot(f.x - c.x, f.z - c.z) < 6 && encostados(c, f, 0.1)));
    if (retorno) saida.set(v.id, { ...v, depois: [outra.id], retorno });
    yield;
  }
  return saida;
}

/** Tira do trânsito as ruas que só levam para fora do mapa, em que ninguém some no fim, e as que não se ligam a outra: ali se iria de uma ponta à outra para sempre. */
function semBecos(vias: ReadonlyMap<string, Via>, aberta: (v: Via) => boolean): Map<string, Via> {
  const volta = (v: Via) => (v.retorno ? vias.get(v.depois[0]!) : undefined);
  const vivas = new Set([...vias.values()].filter((v) => !volta(v) || volta(volta(v)!) !== v).map((v) => v.id));
  const saidas = new Set([...vias.values()].filter((v) => !v.depois.length && aberta(v)).map((v) => v.id));
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (const id of vivas) {
      if (saidas.has(id) || vias.get(id)!.depois.some((d) => vivas.has(d))) continue;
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
function* linhasDeOnibus(vias: ReadonlyMap<string, Via>, pontos: ReadonlyMap<string, number>): Servico<string[][]> {
  const voltas: string[][] = [];
  for (const p of pontos.keys()) voltas.push(...(yield* volta(vias, pontos, p)));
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
function* volta(vias: ReadonlyMap<string, Via>, pontos: ReadonlyMap<string, number>, inicio: string): Servico<string[][]> {
  interface Passo { id: string; custo: number; metros: number; veio: Passo | null }
  const fila: Passo[] = [{ id: inicio, custo: 0, metros: 0, veio: null }];
  const vistos = new Map<string, number>();
  for (let n = 0; fila.length && n < 4000; n++) {
    yield;
    let k = 0;
    fila.forEach((p, i) => p.custo < fila[k]!.custo && (k = i));
    const [p] = fila.splice(k, 1) as [Passo];
    for (const passagem of vias.get(p.id)!.depois) {
      const q = vias.get(passagem)!;
      // um ônibus não dá a volta no fim da rua, nem de uma pista da avenida para a outra
      if (!q.passa || Math.abs(anguloEntre(q.linha.em(0).rumo, q.linha.em(q.linha.total).rumo)) > MEIA_VOLTA) continue;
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
      const custo = p.custo + metros - p.metros + (q.passa.vira ? 25 : 0) - (pontos.has(prox) ? 60 : 0);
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
