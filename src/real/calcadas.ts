import { acabamento } from '../cenario/camadas';
import { mancha } from '../cenario/chao';
import { chance, entre, escolher } from '../cenario/construcao/paleta';
import type { Malha, P3 } from '../cenario/malha';
import { type Especie, type Sorte, araucaria, bola, copaSolta, raioDaCopa } from '../cenario/plantas/arvores';
import { caidas, capim } from '../cenario/plantas/jardim';
import { type Pe, ligarPostes, posteDeLonge, puxarRamal } from '../cenario/rua/postes';
import type { Feitio, NomeCoisa } from '../mapa/coisas';
import { ESPESSURA_MURO } from '../mapa/pedacoRua';
import { sorteio } from '../mapa/sorteio';
import { contornoDeFora } from './cruzamentos';
import type { Bloco, Estacao, PecaVia, Predio, UsoPredio } from './formato';
import { type LuzDoPoste, luzDaVia } from '../noite/poste-aceso';
import { noCentro } from './centro';
import type { NomeMalha, Tecelao } from './malha';
import { levantarCalcada } from './raiz';
import { desenharSolta } from './soltas';
import type { Chao } from './terreno';
import { type Trecho, VAO, daRua, semente, trechosDe } from './trechos';
import type { Pista } from './vias';
import { type ArvoreDeQuintal, type Fecho, desenharFecho, planejarVazios } from './vazios';

/*
 * O que fica em pé na calçada: árvore, poste com a fiação, lixeira, orelhão, banco, banca. E, na linha
 * dela, os muros dos terrenos sem prédio (vazios.ts).
 * Os dados abertos não têm nada disso, então é tudo por regra, sorteado pela semente do trecho de rua: o mesmo lugar
 * sai igual toda vez e em qualquer bloco que o gere. Tudo cabe na faixa junto à guia, fora das entradas de carro.
 */

interface ArvorePlantada extends Pe {
  especie: Especie;
  porte: number;
  /** Quanto o chão sobe por metro andando para (-dz, dx), ao longo da rua. */
  rampa: number;
  /** Largura da terra em volta do pé; abaixo de meio metro não há cova aberta. */
  terra: number;
}

/** Um poste da rede, com a luz que ele tem. */
export interface PosteDaRua extends Pe {
  ordem: number;
  /** Sem dizer, LED. */
  luz?: LuzDoPoste;
  avenida?: boolean;
}

export interface PlanoCalcadas {
  arvores: ArvorePlantada[];
  postes: PosteDaRua[];
  /** Vãos de fiação, de poste a poste. */
  fios: [Pe, Pe][];
  /** De que poste para que fachada desce o ramal. */
  ramais: [Pe, P3][];
  /** (dx, dz) aqui é o comprido da coisa. */
  coisas: { nome: NomeCoisa; lugar: Pe & Feitio }[];
  mato: P3[];
  /** A terra entre as duas pistas da avenida, de guia a guia: fileiras de pares de pontos. */
  canteiros: [P3, P3][][];
  /** Muros e grades onde nenhum prédio chega na calçada, e as árvores dos quintais. */
  fechos: Fecho[];
  quintal: ArvoreDeQuintal[];
}

/** O plano de um bloco em que não passa rua. */
export const semRua = (): PlanoCalcadas => ({ arvores: [], postes: [], fios: [], ramais: [], coisas: [], mato: [], canteiros: [], fechos: [], quintal: [] });

/** De quanto em quanto se sorteia o que há na calçada. */
const VAGA = 6.5;
const COMERCIO: ReadonlySet<UsoPredio> = new Set(['comercio', 'loja', 'farmacia', 'restaurante', 'banco', 'mercado', 'posto', 'hotel', 'escritorio', 'predio']);

/** Distância de um ponto à frente de um prédio. */
function ateFrente(p: Predio, x: number, z: number): number {
  const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
  const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
  const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f);
}

/** Metade do comprido de cada coisa, mais a folga até a vizinha. */
const MEIA: Partial<Record<NomeCoisa, number>> = { lixeira: 0.6, orelhao: 0.6, banco: 1, banca: 1.6, saco: 0.5 };

/** O que vai nas calçadas de `bloco`. `vizinhos` são os blocos em volta que existem, com ele próprio, `chao` é o terreno deles e `lado` o tamanho do bloco, como em `gerarBloco`. */
export function planejarCalcadas(bloco: Bloco, vizinhos: readonly Bloco[], chao: Pick<Chao, 'medir' | 'ateLote'>, lado: number): PlanoCalcadas {
  const trechos = trechosDe(vizinhos);
  const predios = vizinhos.flatMap((b) => b.predios);
  const plano: PlanoCalcadas = { ...semRua(), ...planejarVazios(bloco, trechos, predios, chao, lado) };
  for (const [id, t] of trechos) {
    const postes = t.postes();
    postes.forEach((p, i) => {
      const { pista: { via }, bloco: dele } = t.peca(p.s)!;
      if (dele !== bloco) return;
      plano.postes.push({ ...p.pe, ordem: p.ordem, luz: luzDaVia(via, daRua(via), noCentro(p.pe.x, p.pe.z)), avenida: via.tipo === 'avenida' });
      const outro = postes[i + 1];
      if (outro && outro.s - p.s < VAO * 2) plano.fios.push([p.pe, outro.pe]);
    });
    for (const { pista, bloco: dono } of t.pecas) {
      if (dono !== bloco) continue;
      for (const mao of [1, -1] as const) {
        encherCanteiro(plano, t, pista, mao);
        for (let k = Math.floor(pista.s0 / VAGA); (k + 0.5) * VAGA < pista.s1; k++) {
          const meio = (k + 0.5) * VAGA;
          if (t.peca(meio)?.pista !== pista) continue;
          naVaga(plano, t, pista.via, mao, k, meio, sorteio(semente(id, k, mao)), predios, postes);
        }
      }
    }
  }
  foraDosCruzamentos(plano, vizinhos);
  ligarEsquinas(plano, bloco, trechos);
  puxarRamais(plano, bloco, trechos);
  return plano;
}

/** O quanto a terra do canteiro entra por baixo da ponta que o cruzamento desenha. */
const PALMO = 0.2;

/**
 * Nada plantado dentro de cruzamento. O canteiro de uma avenida é medido pela pista de um lado só: onde a outra pista
 * tem um cruzamento que esta não tem, a fila de árvores e a terra do canteiro seguiam reto por cima do asfalto dele, na
 * linha de quem dirige. Aqui sai toda árvore que cair dentro do contorno de algum cruzamento ou a um metro dele. A terra
 * vai até entrar um palmo no contorno: parando antes, sobrava um buraco entre ela e a ponta que o cruzamento desenha.
 */
function foraDosCruzamentos(plano: PlanoCalcadas, vizinhos: readonly Bloco[]): void {
  const pracas = vizinhos.flatMap((b) => b.cruzamentos).map((c) => {
    const pts = contornoDeFora(c);
    return { c, pts, raio: Math.max(...pts.map((p) => Math.hypot(p[0] - c.x, p[1] - c.z))) + 1 };
  });
  /** Quantos metros para dentro do contorno de um cruzamento o ponto está; do lado de fora é negativo, e longe de todos, menos infinito. */
  const fundo = (x: number, z: number): number => Math.max(-Infinity, ...pracas.map(({ c, pts, raio }) => {
    if (Math.hypot(x - c.x, z - c.z) > raio) return -Infinity;
    let sim = false;
    let perto = Infinity;
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [a, b] = [pts[i]!, pts[j]!];
      if (a[1] > z !== b[1] > z && x < ((b[0] - a[0]) * (z - a[1])) / (b[1] - a[1]) + a[0]) sim = !sim;
      const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
      const f = Math.min(1, Math.max(0, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1)));
      perto = Math.min(perto, Math.hypot(x - a[0] - dx * f, z - a[1] - dz * f));
    }
    return sim ? perto : -perto;
  }));
  plano.arvores = plano.arvores.filter((a) => fundo(a.x, a.z) <= -1);
  type Par = [P3, P3];
  const entra = ([a, b]: Par): boolean => fundo((a[0] + b[0]) / 2, (a[2] + b[2]) / 2) > PALMO;
  const reta = (a: P3, b: P3, f: number): P3 => [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
  /** De `fora` para `dentro`, até onde a terra vai. Cada beirada para no seu ponto: a ponta do canteiro é torta. */
  const beira = (fora: Par, dentro: Par): Par => {
    const ate = (p: P3, q: P3): P3 => {
      let [a, b] = [0, 1];
      if (fundo(q[0], q[2]) <= PALMO) return q;
      for (let n = 0; n < 6; n++) {
        const f = (a + b) / 2;
        const [x, , z] = reta(p, q, f);
        if (fundo(x, z) > PALMO) b = f;
        else a = f;
      }
      return reta(p, q, a);
    };
    return [ate(fora[0], dentro[0]), ate(fora[1], dentro[1])];
  };
  /** A fila acaba na boca da rua, e a ponta do cruzamento pode começar adiante: dois metros a mais, se caem dentro dele. */
  const adiante = (antes: Par, ultimo: Par): Par[] => {
    const f = 1 + 2 / (Math.hypot(ultimo[0][0] - antes[0][0], ultimo[0][2] - antes[0][2]) || 1);
    const mais: Par = [reta(antes[0], ultimo[0], f), reta(antes[1], ultimo[1], f)];
    return !entra(ultimo) && entra(mais) ? [mais] : [];
  };
  plano.canteiros = plano.canteiros.flatMap((curta) => {
    const fila = [...adiante(curta[1]!, curta[0]!), ...curta, ...adiante(curta.at(-2)!, curta.at(-1)!)];
    const pedacos: Par[][] = [];
    let atual: Par[] = [];
    fila.forEach((par, i) => {
      const [aqui, antes] = [entra(par), i > 0 && entra(fila[i - 1]!)];
      if (i > 0 && aqui !== antes) atual.push(aqui ? beira(fila[i - 1]!, par) : beira(par, fila[i - 1]!));
      if (!aqui) return void atual.push(par);
      if (atual.length > 1) pedacos.push(atual);
      atual = [];
    });
    if (atual.length > 1) pedacos.push(atual);
    return pedacos;
  });
}

/** O que há em cada seis metros e meio de calçada. */
function naVaga(plano: PlanoCalcadas, t: Trecho, via: PecaVia, lado: 1 | -1, k: number, meio: number, r: Sorte, predios: readonly Predio[], postes: readonly { s: number }[]): void {
  const calcada = t.calcada(meio, lado);
  if (calcada < 1.2) return k % 2 ? undefined : noCanteiro(plano, t, via, lado, meio, r);
  const s = meio + entre(r, -1.3, 1.3);
  if (!t.peca(s)) return;
  const [qual, outra] = [r(), r()];
  if (outra < 0.3 && t.livre(s + 0.6, lado, 0, 0)) {
    const p = t.pe(s + 0.6, lado, r() < 0.6 ? 0.17 : calcada - 0.06);
    plano.mato.push([p.x, p.y, p.z]);
  }
  const aqui = t.pe(s, lado, 0.7);
  if (!t.solto(aqui)) return;
  const fiacao = t.ladoDaFiacao(s) === lado;
  const cabe = (nome: NomeCoisa, onde = s) => t.livre(onde, lado, MEIA[nome]!, nome === 'banca' ? 12 : 5) && (!fiacao || postes.every((p) => Math.abs(p.s - onde) > MEIA[nome]! + 0.35));
  /** `vira`: de frente para as casas em vez da pista. */
  const por = (nome: NomeCoisa, dentro: number, onde = s, vira = false) => {
    const pe = t.pe(onde, lado, dentro);
    if (!t.solto(pe)) return;
    const { x, y, z, dx, dz } = pe;
    plano.coisas.push({ nome, lugar: { x, y, z, dx: vira ? dz : -dz, dz: vira ? -dx : dx } });
  };
  const perto = predios.reduce<{ p: Predio | null; d: number }>((a, p) => { const d = ateFrente(p, aqui.x, aqui.z); return d < a.d ? { p, d } : a; }, { p: null, d: 9 });
  const comercio = perto.p !== null && COMERCIO.has(perto.p.uso);
  const larga = via.tipo === 'avenida' || via.tipo === 'coletora';

  // uma banca a cada 330 m, só onde sobra passagem atrás; o ponto de ônibus é do trânsito (transito/ponto-da-rua.ts)
  const vez = semente(via.trecho, lado) % 40;
  if (larga && comercio && (k + 13) % 50 === vez && calcada >= 2.8 && cabe('banca')) return por('banca', 0.7);
  if (qual < 0.13) {
    if (!cabe('lixeira')) return;
    por('lixeira', 0.42);
    if (r() < 0.45 && cabe('saco', s + 0.75)) por('saco', 0.45, s + 0.75);
    return;
  }
  if (qual < 0.145) return cabe('orelhao') ? por('orelhao', 0.55) : undefined;
  if (qual < 0.175 && larga && calcada >= 2) return cabe('banco') ? por('banco', 0.5, s, true) : undefined;
  if (calcada < 1.5 || qual > (comercio ? 0.46 : via.tipo === 'avenida' ? 0.74 : 0.68)) return;
  if (!t.livre(s, lado, 0.5, 6) || (fiacao && postes.some((p) => Math.abs(p.s - s) < 2.6))) return;
  // a rua tem uma espécie que manda; debaixo do fio e onde a calçada é estreita só vai árvore baixa
  const manda = (['ligustro', 'sibipiruna', 'extremosa'] as const)[daRua(via) % 3]!;
  let especie: Especie = r() < 0.7 ? manda : escolher(r, ['ligustro', 'extremosa', 'ipe', 'ipe', 'sibipiruna', 'jeriva'] as const);
  if ((fiacao || calcada < 2.6 || comercio) && (especie === 'sibipiruna' || especie === 'jeriva')) especie = daRua(via) % 5 < 3 ? 'ligustro' : 'extremosa';
  // podada para não entrar pela janela de quem mora em frente
  if (perto.d < raioDaCopa(especie) * 0.7) especie = 'extremosa';
  const porte = Math.min((perto.d + 0.2) / raioDaCopa(especie), entre(r, 0.82, 1.15) * (fiacao && especie !== 'extremosa' ? 0.8 : 1) * (especie === 'sibipiruna' ? 0.88 : 1));
  plano.arvores.push({ ...aqui, especie, porte, rampa: rampaEm(t, s, lado), terra: 0.84 });
}

/** Quanto a terra do meio passa por cima da beirada das pistas, em metros: rente por baixo, a parede escura da beirada aparecia num risco preto. */
const POR_CIMA = 0.006;

/** Cobre o vão entre as duas pistas de uma avenida, que o terreno, em grade larga, deixaria afundado. */
function encherCanteiro(plano: PlanoCalcadas, t: Trecho, pista: Pista, lado: 1 | -1): void {
  if (t.calcada((pista.s0 + pista.s1) / 2, lado) > 1.2) return;
  const n = Math.ceil((pista.s1 - pista.s0) / 2);
  const calcada = pista.via.calcada[lado > 0 ? 0 : 1];
  /** O vão neste ponto da rua, de beirada a beirada; nulo onde não há, ou onde quem o cobre é a outra pista. */
  const em = (s: number): { par: [P3, P3]; vao: number } | null => {
    // perto da praça uma pista abre da outra, e o vão, medido reto a partir desta, é mais comprido
    const c = t.canteiroCentral(s, lado, 0.4);
    // as duas pistas têm a mesma beirada
    const vao = c ? (c.largura - calcada * 2) / Math.sqrt(1 - c.traves ** 2) : 0;
    if (!c || vao < 0.05) return null;
    const [a, b] = [t.pe(s, lado, calcada - 0.12), t.pe(s, lado, calcada + vao + 0.12)];
    return { par: [[a.x, a.y + POR_CIMA, a.z], [b.x, c.y + POR_CIMA, b.z]], vao };
  };
  /** Entre um ponto com vão e um sem, onde ele acaba de verdade: senão ficavam até dois metros sem chão. */
  const beira = (com: number, sem: number): [P3, P3] => {
    for (let k = 0; k < 6; k++) {
      const s = (com + sem) / 2;
      if (em(s)) com = s;
      else sem = s;
    }
    return em(com)!.par;
  };
  let fila: [P3, P3][] = [];
  const fechar = () => {
    if (fila.length > 1) plano.canteiros.push(fila);
    fila = [];
  };
  const onde = (i: number) => pista.s0 + ((pista.s1 - pista.s0) * i) / n;
  let antes: ReturnType<typeof em> = null;
  for (let i = 0; i <= n; i++) {
    const aqui = em(onde(i));
    if (i > 0 && !aqui !== !antes) fila.push(aqui ? beira(onde(i), onde(i - 1)) : beira(onde(i - 1), onde(i)));
    antes = aqui;
    if (!aqui) {
      fechar();
      continue;
    }
    const { par: [a, b], vao } = aqui;
    fila.push(aqui.par);
    const r = sorteio(semente(t.id, i, pista.s0));
    if (vao > 0.4 && chance(r, 0.55)) {
      const f = r();
      plano.mato.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f - 0.02, a[2] + (b[2] - a[2]) * f]);
    }
  }
  fechar();
}

function rampaEm(t: Trecho, s: number, lado: 1 | -1): number {
  // mede dentro da peça em que `s` cai: de um trecho comprido só se conhecem as peças dos blocos em volta, e entre a
  // primeira e a última pode faltar uma (a rua sai da vizinhança e volta)
  const p = t.peca(s);
  if (!p) return 0;
  const [a, b] = [Math.max(s - 0.5, p.pista.s0), Math.min(s + 0.5, p.pista.s1)];
  if (b - a < 0.05) return 0;
  return ((t.pe(b, lado, 0.7).y - t.pe(a, lado, 0.7).y) / (b - a)) * -lado;
}

/** Fila de árvores no canteiro do meio da avenida, a mesma espécie de ponta a ponta. */
function noCanteiro(plano: PlanoCalcadas, t: Trecho, via: PecaVia, lado: 1 | -1, s: number, r: Sorte): void {
  if (!t.livre(s, lado, 0.5, 9)) return;
  const largura = t.canteiroCentral(s, lado)?.largura ?? 0;
  if (largura < 0.9 || chance(r, 0.12)) return;
  const especie: Especie = daRua(via) % 2 ? 'jeriva' : 'extremosa';
  plano.arvores.push({ ...t.pe(s, lado, largura / 2), especie, porte: entre(r, 0.88, 1.08), rampa: rampaEm(t, s, lado), terra: Math.min(0.84, largura - t.calcada(s, lado) * 2) });
}

/** Leva a linha de uma quadra para a outra: no cruzamento, quem é a mesma rua ou sai de frente. */
function ligarEsquinas(plano: PlanoCalcadas, bloco: Bloco, trechos: ReadonlyMap<number, Trecho>): void {
  const mesma = (a: Estacao, b: Estacao) => Math.abs(a.x - b.x) < 0.02 && Math.abs(a.z - b.z) < 0.02;
  for (const c of bloco.cruzamentos) {
    const pontas = c.bracos.flatMap((q) => {
      for (const t of trechos.values()) {
        const [a, b] = [t.pecas[0]!.pista.via.estacoes[0]!, t.pecas.at(-1)!.pista.via.estacoes.at(-1)!];
        const poste = mesma(a, q.estacao) ? t.postes()[0] : mesma(b, q.estacao) ? t.postes().at(-1) : undefined;
        if (!poste) continue;
        const l = Math.hypot(q.estacao.x - c.x, q.estacao.z - c.z) || 1;
        return [{ nome: q.nome, pe: poste.pe, ux: (q.estacao.x - c.x) / l, uz: (q.estacao.z - c.z) / l, livre: true }];
      }
      return [];
    });
    const pares = pontas.flatMap((a, i) => pontas.slice(i + 1).map((b) => ({ a, b, d: Math.hypot(a.pe.x - b.pe.x, a.pe.z - b.pe.z), reto: -(a.ux * b.ux + a.uz * b.uz) })))
      .filter(({ d, reto }) => d > 3 && d < VAO * 1.9 && reto > 0.7)
      .sort((p, q) => q.reto - p.reto);
    for (const { a, b } of pares) {
      if (!a.livre || !b.livre) continue;
      a.livre = b.livre = false;
      plano.fios.push([a.pe, b.pe]);
    }
  }
}

function puxarRamais(plano: PlanoCalcadas, bloco: Bloco, trechos: ReadonlyMap<number, Trecho>): void {
  const postes = [...trechos.values()].flatMap((t) => t.postes());
  for (const p of bloco.predios) {
    if (p.uso === 'edicula') continue;
    const r = sorteio(p.semente + 71);
    const [a, b] = [p.contorno[p.frente]!, p.contorno[(p.frente + 1) % p.contorno.length]!];
    const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const f = entre(r, 0.2, 0.8);
    // um dedo para fora da parede, no alto do primeiro ou do segundo andar
    const casa: P3 = [a[0] + (b[0] - a[0]) * f - ((b[1] - a[1]) / l) * 0.06, p.yFrente + (p.andares > 1 ? 4.7 : 2.75), a[1] + (b[1] - a[1]) * f + ((b[0] - a[0]) / l) * 0.06];
    let perto: { pe: Pe; d: number } | null = null;
    for (const { pe } of postes) {
      const d = Math.hypot(pe.x - casa[0], pe.z - casa[2]);
      if (d < (perto?.d ?? 24)) perto = { pe, d };
    }
    if (perto) plano.ramais.push([perto.pe, casa]);
  }
}

/** Os muros para a física, em `malha`, que é obstáculo, e a terra dos canteiros em `terra`, que é chão. O que o carro derruba tem corpo próprio (soltas.ts). */
export function tecerCalcadas(t: Tecelao, plano: PlanoCalcadas, malha: NomeMalha, terra: NomeMalha): void {
  const parede = (cantos: readonly (readonly [number, number])[], ys: readonly number[], alto: number, meio: readonly [number, number]) => {
    const [pe, topo] = [-0.3, alto].map((h) => cantos.map(([x, z], i) => t.ponto(malha, [x, ys[i]! + h, z]))) as [number[], number[]];
    cantos.forEach(([x, z], i) => {
      const j = (i + 1) % cantos.length;
      const fora: P3 = [(x + cantos[j]![0]) / 2 - meio[0], 0, (z + cantos[j]![1]) / 2 - meio[1]];
      t.tri(malha, pe[i]!, pe[j]!, topo[i]!, fora);
      t.tri(malha, pe[j]!, topo[j]!, topo[i]!, fora);
      if (i > 1) t.tri(malha, topo[0]!, topo[i - 1]!, topo[i]!);
    });
  };
  for (const f of plano.canteiros) t.fita(terra, f.map(([a]) => a), f.map(([, b]) => b));
  for (const { a, b } of plano.fechos) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
    // para trás da linha, longe da rua
    const [nx, nz] = [((b[2] - a[2]) / l) * ESPESSURA_MURO, (-(b[0] - a[0]) / l) * ESPESSURA_MURO];
    parede([[a[0], a[2]], [b[0], b[2]], [b[0] + nx, b[2] + nz], [a[0] + nx, a[2] + nz]], [a[1], b[1], b[1], a[1]], 2.2, [(a[0] + b[0] + nx) / 2, (a[2] + b[2] + nz) / 2]);
  }
}

const CANTEIRO = acabamento('terra', '#d6bfae', { baixo: 'grama', falha: 0.35 });
const TRONCO = acabamento('casca', '#c9bfb2');
/** Altura da copa e onde ela começa, no porte 1, para a versão de longe. */
const DE_LONGE: Record<Exclude<Especie, 'araucaria'>, readonly [tronco: number, copa: number]> = {
  ligustro: [1.9, 3.5], sibipiruna: [2.4, 5.2], extremosa: [1.5, 3], ipe: [2.1, 4.4], jeriva: [5.6, 2.6], bananeira: [0.8, 2.6],
};

/** Até quantas árvores de quintal e pasto por bloco ganham a copa de meia distância. */
const COPAS_SOLTAS = 120;

function deLonge(m: Malha, { x, y, z }: { x: number; y: number; z: number }, especie: Especie, porte: number, r: Sorte, solta = false): void {
  if (especie === 'araucaria') return m.em({ x, y, z, dx: 1, dz: 0 }, () => araucaria(m, porte, r, true));
  const [tronco, copa] = DE_LONGE[especie];
  m.tubo([x, y - 0.2, z], [x, y + (tronco + 0.5) * porte, z], 0.12 * porte, TRONCO, 4, 0.09 * porte);
  if (solta && especie !== 'jeriva' && especie !== 'bananeira') copaSolta(m, x, y + tronco * porte, z, copa * porte, r, especie);
  else bola(m, x, y + tronco * porte, z, copa * porte, r, especie);
}

/**
 * Desenha o plano na malha do cenário. Com `m.simples`, só o que se vê de longe: a silhueta das árvores e os postes.
 * O que o carro derruba vai na ordem de `soltasDe`: é por ela que se sabe que trecho de malha é de quem.
 */
export function desenharCalcadas(m: Malha, plano: PlanoCalcadas): void {
  for (const a of plano.arvores) {
    const r = sorteio(semente(a.x * 10, a.z * 10));
    if (m.simples) {
      m.peca('arvore', a.x, a.z, () => deLonge(m, a, a.especie, a.porte, r));
      continue;
    }
    m.em(a, () => {
      // o chão em volta do pé, na base da árvore: x para as casas, z ao longo da rua
      const chao = (x: number, z: number) => a.rampa * z + 0.012 * x;
      if (a.terra > 0.5) m.com({ classe: 'tinta' }, () => m.calado(() => mancha(m, chao, a.terra < 0.84 ? 0 : -0.04, 0, a.terra, 0.95, CANTEIRO, r, 9, 0.008)));
      for (let k = 0; k < 4; k++) {
        const [x, z] = [entre(r, -0.3, 0.3), entre(r, -0.4, 0.4)];
        capim(m, x, chao(x, z), z, entre(r, 0.13, 0.26), r);
      }
      if (a.terra > 0.5) {
        const s = sorteio(semente(a.x * 10 + 3, a.z * 10 + 5));
        levantarCalcada(m, a, chao, s);
        // o que a copa largou, só em cima da calçada: a guia e o asfalto ficam em outra altura
        const cabe = (x: number, _z: number, l: number) => x - l * 0.55 > -0.42 && x + l * 0.55 < 0.95;
        if (a.especie !== 'jeriva') caidas(m, chao, 0.2, 0, 2.1 * a.porte, a.especie === 'ipe' ? 22 : 9, a.especie === 'ipe', cabe, s);
      }
    });
    desenharSolta(m, { nome: 'arvore', ...a });
  }
  for (const p of plano.postes) {
    if (m.simples) m.peca('poste', p.x, p.z, () => posteDeLonge(m, p));
    else desenharSolta(m, { nome: 'poste', ...p });
  }
  for (const f of plano.fechos) desenharFecho(m, f);
  // na mata fechada uma copa esconde a outra; solta no pasto ou no quintal, cada uma aparece inteira
  const soltas = !m.simples && plano.quintal.length <= COPAS_SOLTAS;
  for (const q of plano.quintal) {
    const r = sorteio(semente(q.x * 10, q.z * 10));
    const longe = () => m.com({ simples: true }, () => deLonge(m, q, q.especie, q.porte, r, soltas));
    if (!q.cheia) longe();
    else if (m.simples) m.peca('arvore', q.x, q.z, longe);
    else desenharSolta(m, { nome: 'arvore', ...q, dx: 1, dz: 0 });
  }
  if (m.simples) return;
  for (const [a, b] of plano.fios) ligarPostes(m, a, b);
  for (const [pe, casa] of plano.ramais) puxarRamal(m, pe, casa, sorteio(semente(casa[0] * 10, casa[2] * 10)));
  for (const c of plano.coisas) desenharSolta(m, { nome: c.nome, ...c.lugar });
  for (const [x, y, z] of plano.mato) {
    const r = sorteio(semente(x * 10, z * 10));
    capim(m, x, y, z, entre(r, 0.09, 0.2), r);
    if (chance(r, 0.4)) capim(m, x + 0.12, y, z + 0.1, entre(r, 0.08, 0.14), r);
  }
}
