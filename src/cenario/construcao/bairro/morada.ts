import { type Acabamento, acabamento } from '../../camadas';
import type { Malha, P3 } from '../../malha';
import { ESPECIES, type EspeciePlantada, raioDoTronco } from '../../../mapa/arvores';
import { plantar } from '../../plantas/arvores';
import { capim, cercaViva, moita } from '../../plantas/jardim';
import { sorteio } from '../../ruido';
import { type TipoPortao, enrolar, janela, porta, portao } from '../aberturas';
import { PADRAO, PILAR, type TipoFrente, altoDoPortao, degrausDoMuro, fechar, lugarDoPadrao } from '../frentes';
import { antena, arCondicionado, caixaDagua, chamine, descida, guardaCorpo, interfone, placasSolares, varal, vaso } from '../miudezas';
import { CIMENTO_VELHO, CONCRETO, FIBROCIMENTO, MADEIRA_CRUA, type Sorte, TIJOLO, chance, entre, escolher, sortearIdade } from '../paleta';
import { type Ponto, type Vao, parede, retangulo, volume } from '../paredes';
import { FORRO, type Rente, type Telhado, cobertura, duasAguas, platibanda, quatroAguas } from '../telhados';
import { type Modelo, type Pintura, type Tipo, modeloEm, pintar, tipoEm } from './modelo';
import { AREIA, BRITA, type Caixa, type Monte, type TipoColuna, abrigo, coluna, corpoDaLixeira, corpoDoMotor, degraus, encosta, escoras, guardaCorpoVidro, janelaChapada, lambrequim, lixeira, mataJunta, monte, motor, paredesTortas, pilarete, pilha, planejarDegraus, planejarMonte, planejarPilha, tapete, tapume, torre, umaAgua, vitro } from './pecas';
import { Regiao, type Ret, areaRet, noLote } from './regiao';

/*
 * A casa de bairro inteira num lote qualquer da cidade, do jeito do sudoeste do Paraná: madeira com mata-junta e
 * lambrequim, alvenaria de telha de barro, sobrado de platibanda, puxadinho, reforma pela metade e obra.
 *
 * Primeiro se planeja (`planejar`: só contas, sempre iguais para o mesmo lote) e depois se desenha, de perto ou de longe.
 * O que é sólido sai do plano, e não do contorno do mapa: a parede em que o carro encosta é a que se vê, recuada do beiral.
 *
 * Quadro da casa: x ao longo da frente, da esquerda para a direita de quem olha da rua; z negativo entra no lote.
 */

export interface Lote {
  /** Contorno do telhado no mapa, anti-horário visto de cima, e o lado dele que dá para a rua. */
  contorno: readonly Ponto[];
  frente: number;
  andares: number;
  semente: number;
  edicula: boolean;
  /** Altura do terreno e distância até a calçada em qualquer ponto do mapa. */
  chao(x: number, z: number): number;
  borda(x: number, z: number): number;
  /** Altura do piso assente ali: nunca por baixo dos triângulos com que o terreno é desenhado. */
  assente(x: number, z: number): number;
  /** Lados do contorno que são parede de divisa, colada no vizinho: sem beiral, sem janela e sem nada que passe dela. */
  divisas?: readonly number[];
  /** Já tem outra construção neste ponto. */
  ocupado(x: number, z: number): boolean;
  /** Onde a guia é rebaixada, perto daqui. */
  entradas: readonly Ponto[];
}

/** Volume em que não se entra, no mapa. */
export interface Caixote {
  contorno: readonly Ponto[];
  base: number;
  topo: number;
}

/** Carro na garagem: o eixo de trás e o da frente no chão, e a semente dele. */
export interface Guardado {
  tras: P3;
  frente: P3;
  semente: number;
}

export interface Morada {
  tipo: Tipo;
  modelo: Modelo;
  solidos: Caixote[];
  /** Piso de cimento por cima do terreno, em quadros de quatro cantos: é nele que a roda pisa. */
  pisos: P3[][];
  carros: Guardado[];
  /** Onde fica, na calçada, quem chega a pé ao portão. */
  porta: readonly [x: number, z: number];
  desenhar(m: Malha): void;
}

const PE = 2.75;
const tampa = (r: Ret, y: number): P3[] => [[r.x0, y, r.z1], [r.x1, y, r.z1], [r.x1, y, r.z0], [r.x0, y, r.z0]];
/** Meia largura de cada coluna na altura do para-choque. */
const MEIA_COLUNA: Record<TipoColuna, number> = { esteio: 0.06, quadrada: 0.12, redonda: 0.12, pedra: 0.16 };
const PISO_GARAGEM = acabamento('cimentado', '#c9c2b6', { baixo: 'cimentadoVelho', falha: 0.35 });
const VERMELHAO = acabamento('cimentado', '#a3543f', { aspereza: 0.6 });
const ESCURO = acabamento('liso', '#2a2622', { aspereza: 1 });
const TELHA_VELHA = acabamento('telha', '#a07a66', { baixo: 'mofo', falha: 0.35 });
const CONCRETO_CRU = acabamento('concreto', '#b5b1a6', { sujeira: 0.6, baixo: 'mofo', falha: 0.25 });

type Quina = 'esquerda' | 'direita';
interface Lado {
  a: Ponto;
  b: Ponto;
  l: number;
  /** Para onde a parede olha. */
  olha: 'rua' | 'fundo' | Quina;
  /** Faz parte do canto aberto da varanda ou da garagem. */
  noVao: boolean;
  /** A parede da frente da casa, a maior das que olham para a rua. */
  principal: boolean;
}

export interface Frontal { x0: number; x1: number; z: number }

/** A parede virada para a rua que mais aparece: comprida e perto dela. */
export function frontal(voltas: readonly Ponto[][]): Frontal | null {
  let melhor: Frontal | null = null;
  let nota = -Infinity;
  for (const c of voltas) c.forEach((a, i) => {
    const b = c[(i + 1) % c.length]!;
    if (b[0] - a[0] < 1.6) return;
    const v = Math.min(b[0] - a[0], 9) + a[1] * 0.8;
    if (v > nota) [nota, melhor] = [v, { x0: a[0], x1: b[0], z: a[1] }];
  });
  return melhor;
}

function lados(voltas: readonly Ponto[][], vao: Ret | null): Lado[] {
  const f = frontal(voltas);
  return voltas.flatMap((c) => c.map((a, i): Lado => {
    const b = c[(i + 1) % c.length]!;
    const [dx, dz] = [b[0] - a[0], b[1] - a[1]];
    const olha = dx > 0.01 ? 'rua' : dx < -0.01 ? 'fundo' : dz < 0 ? 'direita' : 'esquerda';
    const [mx, mz] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    const noVao = vao !== null && mx > vao.x0 - 0.05 && mx < vao.x1 + 0.05 && mz > vao.z0 - 0.05 && mz < vao.z1 - 0.05;
    return { a, b, l: Math.hypot(dx, dz), olha, noVao, principal: f !== null && olha === 'rua' && Math.abs(a[0] - f.x0) < 0.01 && Math.abs(a[1] - f.z) < 0.01 };
  }));
}

/** O que falta para a casa ser fechada: vãos recortados e janelas coladas de um lado. */
interface Abertas {
  vaos: Vao[];
  chapadas: { x: number; l: number; y: number; a: number; banheiro?: boolean }[];
}

const TELHADOS_DE_TELHA: ReadonlySet<Tipo> = new Set(['antiga', 'madeira', 'garagem', 'meia', 'telhado', 'mista']);
/** Beiral mais perto do chão que isto pega no carro. */
const LIVRE = 1.6;
/** Janela mais perto do chão que isto é vidro na altura do para-choque: no barranco não se abre uma. */
const PEITORIL = 0.8;
const juntos = (a: Rente, b: Rente): Rente => ({ frente: !!(a.frente || b.frente), fundo: !!(a.fundo || b.fundo), esquerda: !!(a.esquerda || b.esquerda), direita: !!(a.direita || b.direita) });
const LARGURA_GARAGEM = 3.0;
const FUNDURA_GARAGEM = 5.1;

interface Contexto {
  chao(x: number, z: number): number;
  assente(x: number, z: number): number;
  recuo: number;
  entradaX: number | null;
  mo: Modelo;
  tipo: Tipo;
  semente: number;
  andares: number;
  /** Lados da casa que são divisa. */
  rente: Rente;
  /** Metade direita de uma geminada: as mesmas cores, com a garagem do outro lado. */
  espelhada?: boolean;
}

interface Casa {
  solidos: { r?: Ret; volta?: Ponto[]; base: number; topo: number }[];
  pisos: { r: Ret; a: Acabamento; quadros: P3[][] }[];
  /** Onde se pisa sem ser piso desenhado à parte: o alto dos degraus e o da varanda. */
  apoios: P3[][];
  carros: { x: number; z: number; semente: number }[];
  p: Pintura;
  idade: number;
  /** Meio da garagem e a linha da boca dela. */
  garagem: { x: number; z: number; larga: boolean } | null;
  /** Por onde se chega a pé: o meio da porta ou da varanda e onde acabam os degraus. */
  entrada: { x: number; z: number };
  frente: Frontal;
  piso: number;
  desenhar(m: Malha): void;
}

/** Planeja uma casa numa região de quinas retas. */
function planejarCasa(teto: Regiao, x: Contexto): Casa | null {
  const { tipo, chao, mo, rente } = x;
  const temDivisa = Object.values(rente).some(Boolean);
  const inteira = teto.caixa;
  /** Os lados de um corpo da casa que estão na divisa. */
  const naDivisa = (q: Ret): Rente => ({ esquerda: !!rente.esquerda && q.x0 < inteira.x0 + 0.03, direita: !!rente.direita && q.x1 > inteira.x1 - 0.03, fundo: !!rente.fundo && q.z0 < inteira.z0 + 0.03 });
  /** Os lados em que o telhado de beirada na altura `y` passaria pela altura do carro: ali o terreno sobe pela parede, e ele acaba nela. */
  const enterrado = (q: Ret, y: number, sai: number): Rente => {
    const sobe = (x0: number, z0: number, x1: number, z1: number): boolean => [0, 0.25, 0.5, 0.75, 1].some((t) => chao(x0 + (x1 - x0) * t, z0 + (z1 - z0) * t) > y - LIVRE);
    const [a, b, c, e] = [q.x0 - sai, q.x1 + sai, q.z0 - sai, q.z1 + sai];
    return { esquerda: sobe(a, c, a, e), direita: sobe(b, c, b, e), fundo: sobe(a, c, b, c), frente: sobe(a, e, b, e) };
  };
  const deDivisa = (q: Lado): boolean => q.olha !== 'rua' && !!naDivisa({ x0: q.a[0], x1: q.a[0], z0: q.a[1], z1: q.a[1] })[q.olha];
  const r = sorteio(x.semente * 7919 + 13);
  const d = sorteio(x.semente * 131 + 7);
  const novinha = tipo === 'novo' || tipo === 'caixote';
  const idade = tipo === 'obra' ? 0.7 : tipo === 'simples' || tipo === 'edicula' ? entre(r, 0.3, 0.9) : tipo === 'reforma' ? entre(r, 0.35, 0.7) : sortearIdade(r) * (novinha ? 0.35 : 0.65 + (1 - mo.epoca) * 0.5);
  const p = pintar(mo, Math.min(1, idade), tipo === 'madeira', r);
  const tabua = pintar({ ...mo, parede: (mo.parede + 7) % 18 }, Math.min(1, idade + 0.1), true, r);
  const deTelha = TELHADOS_DE_TELHA.has(tipo) || ((tipo === 'geminada' || tipo === 'reforma' || tipo === 'edicula' || tipo === 'armazem') && chance(r, tipo === 'armazem' ? 0.3 : 1 - mo.epoca * 0.7));
  const deFibro = !deTelha && (tipo === 'simples' || tipo === 'edicula');

  // o contorno do mapa é a beirada do telhado: a parede fica debaixo dela
  let beiral = 0;
  let base: Regiao = teto;
  if (deTelha || deFibro) for (const b of tipo === 'edicula' ? [0.3, 0.15] : [entre(r, 0.55, 0.75), 0.45, 0.3, 0.15]) {
    const menor = teto.encolher(b, rente);
    const f = menor && frontal(menor.contornos());
    if (!menor || !f || f.x1 - f.x0 < 2.6 || menor.area < 9) continue;
    [base, beiral] = [menor, b];
    break;
  }
  const f0 = frontal(base.contornos());
  if (!f0) return null;

  // o que é da casa e o que foi crescendo em volta dela
  const pedacos = base.corpos();
  const maior = pedacos[0];
  if (!maior) return null;
  interface Anexo { r: Ret; alto: number; a: Acabamento; telhado: 'fibro' | 'telha' | 'laje'; madeira: boolean }
  const anexos: Anexo[] = [];
  let corpo = base;
  const cabeNaFrente = maior.x0 < f0.x0 + 0.05 && maior.x1 > f0.x1 - 0.05 && maior.z1 > f0.z - 0.05;
  const restos = pedacos.length > 1 && areaRet(maior) > base.area * 0.5 && cabeNaFrente ? base.menos(maior).corpos() : [];
  const [largura, fundura] = [maior.x1 - maior.x0, maior.z1 - maior.z0];
  if (x.andares === 1 && restos.length && ['antiga', 'madeira', 'simples', 'reforma', 'garagem'].includes(tipo) && chance(r, 0.55) && restos.every((q) => Math.min(q.x1 - q.x0, q.z1 - q.z0) > 1.2)) {
    corpo = Regiao.doRet(maior);
    for (const q of restos) anexos.push({ r: q, alto: entre(r, 2.3, 2.6), a: chance(r, 0.4) ? TIJOLO : chance(r, 0.5) ? p.cru : p.parede, telhado: chance(r, 0.75) ? 'fibro' : 'laje', madeira: false });
  } else if (x.andares === 1 && pedacos.length === 1 && fundura > 8.6 && (tipo === 'meia' || (['antiga', 'madeira', 'simples', 'reforma'].includes(tipo) && chance(r, 0.4)))) {
    // metade nova na frente, metade de tábua atrás; ou o puxadinho no fundo
    const meia = tipo === 'meia';
    const corte = maior.z0 + (meia ? fundura * 0.5 : entre(r, 2.4, 3.2));
    corpo = Regiao.doRet({ ...maior, z0: corte });
    anexos.push({ r: { ...maior, z1: corte, x1: chance(r, 0.4) ? maior.x1 - Math.min(2.5, largura * 0.25) : maior.x1 }, alto: meia ? 2.55 : entre(r, 2.2, 2.45), a: meia ? tabua.parede : chance(r, 0.45) ? TIJOLO : p.cru, telhado: meia ? 'telha' : 'fibro', madeira: meia });
  }
  // no sobrado, às vezes só um pedaço tem o andar de cima e o resto vira terraço ou telhado baixo
  const cheio = corpo;
  const soMaior = x.andares > 1 && restos.length > 0 && chance(r, 0.5);

  // canto aberto: a garagem debaixo do telhado, ou a varanda
  const f = frontal(corpo.contornos())!;
  const fw = f.x1 - f.x0;
  const naCalcada = x.recuo < 1.3;
  const quer: Record<Tipo, number> = { antiga: 0.3, madeira: 0, caixote: 0.9, garagem: 1, meia: 0.2, simples: 0.15, novo: 0.92, telhado: 0.7, mista: 0.35, armazem: 0, geminada: 1, reforma: 0.45, obra: 0, edicula: 0 };
  let vao: Ret | null = null;
  let tipoVao: 'garagem' | 'varanda' | null = null;
  const abrir = (w: number, prof: number, deLado: Quina, solto: number | null): Ret | null => {
    const meio = solto === null ? null : Math.min(f.x1 - w / 2, Math.max(f.x0 + w / 2, solto));
    let [x0, x1] = deLado === 'direita' ? [f.x1 - w, f.x1] : [f.x0, f.x0 + w];
    if (meio !== null) [x0, x1] = [meio - w / 2, meio + w / 2];
    // canto de parede fina não existe: encosta de uma vez
    if (x0 - f.x0 < 1.5) [x0, x1] = [f.x0, f.x0 + w];
    if (f.x1 - x1 < 1.5) [x0, x1] = [f.x1 - w, f.x1];
    if (f.x1 - f.x0 - w < 0.6) [x0, x1] = [f.x0, f.x1];
    const q = { x0, x1, z0: f.z - prof, z1: f.z };
    if (!corpo.tem((x0 + x1) / 2, f.z - prof + 0.05) || !corpo.tem(x0 + 0.05, f.z - prof * 0.5) || !corpo.tem(x1 - 0.05, f.z - prof * 0.5)) return null;
    const sobra = corpo.menos({ ...q, z1: f.z + 9 });
    if (sobra.contornos().length !== 1 || sobra.area < corpo.area * 0.42) return null;
    return q;
  };
  const lado: Quina = x.entradaX !== null ? (x.entradaX > (f.x0 + f.x1) / 2 ? 'direita' : 'esquerda') : x.espelhada ?? chance(r, 0.5) ? 'direita' : 'esquerda';
  const dupla = novinha && fw > 9.6 && chance(r, 0.6);
  if (chance(r, quer[tipo]) && fw > 5.4) {
    vao = abrir(dupla ? 5.4 : Math.min(LARGURA_GARAGEM + 0.3, Math.max(2.75, fw * 0.45)), FUNDURA_GARAGEM, lado, x.entradaX);
    if (vao) tipoVao = 'garagem';
  }
  if (!vao && ['antiga', 'madeira', 'meia', 'mista', 'telhado', 'garagem', 'simples'].includes(tipo) && !naCalcada && fw > 3.6 && chance(r, tipo === 'simples' ? 0.35 : 0.88)) {
    const inteira = chance(r, tipo === 'madeira' ? 0.55 : 0.3);
    vao = abrir(inteira ? fw : fw * entre(r, 0.42, 0.62), entre(r, 1.5, 2.1), lado === 'direita' ? 'esquerda' : 'direita', null);
    if (vao) tipoVao = 'varanda';
  }
  const terreo = vao ? corpo.menos({ ...vao, z1: f.z + 9 }) : corpo;

  // alturas: a frente fica um degrau acima do quintal; em lote que sobe, a casa sobe junto até um metro
  const quinas = cheio.contornos().flat().map((q) => chao(q[0], q[1]));
  const naFrente = chao((f.x0 + f.x1) / 2, f.z + 0.3);
  const degrau = tipo === 'madeira' ? entre(r, 0.4, 0.65) : tipo === 'armazem' || naCalcada ? 0.08 : entre(r, 0.15, 0.35);
  // a escada da porta tem de caber antes do muro
  const cabeEscada = Math.max(0, (x.recuo + beiral - 0.9) / 0.3) * 0.17;
  const piso = Math.max(naFrente + degrau, Math.min(Math.max(...quinas) + 0.1, naFrente + degrau + (naCalcada || tipoVao === 'garagem' ? 0.45 : 0.95), naFrente + cabeEscada));
  const fundo = Math.min(naFrente, ...quinas, ...anexos.flatMap((q) => [chao(q.r.x0, q.r.z0), chao(q.r.x1, q.r.z0)])) - 0.35;
  const pe = tipo === 'armazem' ? 3.35 : tipo === 'madeira' ? 2.7 : tipo === 'antiga' ? 2.9 : tipo === 'simples' || tipo === 'edicula' ? 2.5 : novinha ? 2.95 : PE;
  const peAlto = 2.8;
  const meio = piso + pe;
  const topo = meio + (x.andares - 1) * (peAlto + 0.12);

  // andar de cima: com a sacada recortada nele, em cima da garagem ou do outro lado
  const alto0 = soMaior ? Regiao.doRet(maior) : corpo;
  let sacada: Ret | null = null;
  if (x.andares > 1 && ['novo', 'telhado', 'geminada', 'reforma'].includes(tipo) && chance(r, 0.82)) {
    const fa = frontal(alto0.contornos())!;
    const wa = fa.x1 - fa.x0;
    const w = Math.min(wa, vao && chance(r, 0.6) ? Math.max(2.4, vao.x1 - vao.x0) : entre(r, 2.4, 4.2));
    const naDireita = vao ? (vao.x0 + vao.x1) / 2 > (fa.x0 + fa.x1) / 2 : chance(r, 0.5);
    const q = wa - w < 1.4 ? { x0: fa.x0, x1: fa.x1, z0: fa.z - 1.25, z1: fa.z } : { x0: naDireita ? fa.x1 - w : fa.x0, x1: naDireita ? fa.x1 : fa.x0 + w, z0: fa.z - 1.25, z1: fa.z };
    if (alto0.menos({ ...q, z1: fa.z + 9 }).contornos().length === 1) sacada = q;
  }
  const alto = sacada ? alto0.menos({ ...sacada, z1: sacada.z1 + 9 }) : alto0;

  const colunas: TipoColuna = tipo === 'madeira' ? 'esteio' : novinha ? 'quadrada' : escolher(r, ['quadrada', 'pedra', 'redonda', 'quadrada']);
  const pes: Ponto[] = [];
  if (vao) {
    const [vx0, vx1] = [vao.x0, vao.x1];
    const pontas = [vx0 < f.x0 + 0.05 ? [vx0 + 0.14] : [], vx1 > f.x1 - 0.05 ? [vx1 - 0.14] : []].flat();
    for (const q of pontas) pes.push([q, vao.z1 - 0.14]);
    if (tipoVao === 'varanda' && vx1 - vx0 > 4.4) for (let i = 1; i < Math.round((vx1 - vx0) / 2.7); i++) pes.push([vx0 + ((vx1 - vx0) * i) / Math.round((vx1 - vx0) / 2.7), vao.z1 - 0.14]);
    if (tipoVao === 'garagem' && deTelha && pontas.length) pes.push([pontas[0]!, vao.z1 - FUNDURA_GARAGEM * 0.52]);
  }

  // por onde se entra a pé: na varanda, no lado da garagem ou no meio da frente
  const principalLivre = vao ? (vao.x0 - f.x0 > f.x1 - vao.x1 ? [f.x0, vao.x0] : [vao.x1, f.x1]) as [number, number] : ([f.x0, f.x1] as [number, number]);
  const portaX = tipoVao === 'varanda' ? (vao!.x1 - vao!.x0 > 4 ? vao!.x0 + (vao!.x1 - vao!.x0) * entre(r, 0.35, 0.65) : (vao!.x0 + vao!.x1) / 2) : tipoVao === 'garagem' ? (vao!.x0 + vao!.x1) / 2 : principalLivre[0] + (principalLivre[1] - principalLivre[0]) * (fw > 7 ? entre(r, 0.4, 0.6) : 0.3);
  const portaNaFrente = tipoVao === null;
  const zPorta = f.z;
  const chaoPorta = chao(portaX, zPorta + 0.4);

  const solidos: Casa['solidos'] = terreo.contornos().map((volta) => ({ volta, base: fundo, topo }));
  if (soMaior) solidos.push({ r: maior, base: meio, topo });
  for (const q of anexos) solidos.push({ r: q.r, base: fundo, topo: piso + q.alto });
  const mc = MEIA_COLUNA[colunas];
  // a garagem e a varanda encostadas na divisa ganham a parede dela
  const cegas = vao ? (['esquerda', 'direita'] as const).filter((k) => naDivisa(vao)[k]).map((k): Ret => ({ ...vao, ...(k === 'esquerda' ? { x1: vao.x0 + 0.13 } : { x0: vao.x1 - 0.13 }) })) : [];
  for (const q of cegas) solidos.push({ r: q, base: fundo, topo: meio });
  for (const [px, pz] of pes) solidos.push({ r: { x0: px - mc, x1: px + mc, z0: pz - mc, z1: pz + mc }, base: fundo, topo: meio });
  // degraus da porta até o quintal
  const lances = piso - chaoPorta > 0.12 && tipoVao !== 'garagem' && tipo !== 'armazem' ? planejarDegraus(portaX - 0.65, portaX + 0.65, chaoPorta, piso, f.z) : [];
  for (const c of lances) solidos.push({ r: c, base: c.y0, topo: c.y1 });
  const apoios = lances.map((c) => tampa(c, c.y1));
  if (tipoVao === 'varanda') {
    solidos.push({ r: vao!, base: fundo, topo: piso });
    apoios.push(tampa(vao!, piso));
  }
  // o painel que desce até o chão numa ponta da casa nova
  const painel: Ret | null = novinha && x.andares === 1 && vao ? { ...(vao.x1 > f.x1 - 0.1 ? { x0: f.x1 - 0.3, x1: f.x1 } : { x0: f.x0, x1: f.x0 + 0.3 }), z0: f.z - 0.75, z1: f.z + 0.02 } : null;
  if (painel) solidos.push({ r: painel, base: fundo, topo: topo - 0.3 });
  const pisos: Casa['pisos'] = [];
  const carros: Casa['carros'] = [];
  if (tipoVao === 'garagem') {
    pisos.push({ r: vao!, a: PISO_GARAGEM, quadros: tapete(vao!, x.assente) });
    // o portão da boca, onde ele é desenhado
    if (naCalcada) solidos.push({ r: { ...vao!, z0: vao!.z1 - 0.12, z1: vao!.z1 - 0.07 }, base: fundo, topo: meio });
    const n = vao!.x1 - vao!.x0 > 5 ? 2 : 1;
    for (let i = 0; i < n; i++) if (chance(r, 0.52)) carros.push({ x: vao!.x0 + ((vao!.x1 - vao!.x0) * (i + 0.5)) / n, z: vao!.z0 + 2.5, semente: Math.floor(r() * 1e9) });
  }

  // cor de cada parede: na reforma parada só a frente foi rebocada
  const naRua = p.parede;
  const deLado = tipo === 'obra' || tipo === 'reforma' ? TIJOLO : tipo === 'simples' ? p.cru : p.parede;
  const emCima = tipo === 'mista' ? tabua.parede : tipo === 'reforma' && x.andares > 1 ? TIJOLO : undefined;
  const acab = (q: Lado, andar: number): Acabamento => (andar > 0 && emCima ? emCima : tipo === 'obra' ? TIJOLO : q.olha === 'rua' || q.noVao ? naRua : deLado);
  const estilo = { tipo: p.janela, grade: !novinha && tipo !== 'madeira' && chance(r, 0.35), l: novinha ? entre(r, 1.8, 2.6) : entre(r, 1.3, 1.9), a: novinha ? entre(r, 1.2, 1.5) : entre(r, 1.05, 1.25), vitro: p.acabado.esquadria === 'ferro' && !novinha && chance(r, 0.6) };
  const buraco = (m: Malha, v: Vao): void => m.com({ luz: 0.12 }, () => m.placa(v.x0 - 0.5, v.x1 + 0.5, v.y0 - 0.4, v.y1 + 0.4, -1.2, ESCURO));

  /** Portas e janelas de uma parede, num andar de piso `y`. */
  const abrirLado = (q: Lado, y: number, andar: number, peAndar: number, s: Sorte): Abertas => {
    const o: Abertas = { vaos: [], chapadas: [] };
    const livre = (cx: number, y0: number): boolean => andar > 0 || chao(q.a[0] + ((q.b[0] - q.a[0]) * cx) / q.l, q.a[1] + ((q.b[1] - q.a[1]) * cx) / q.l) < y0 - PEITORIL;
    const jan = (cx: number, l: number, a = estilo.a, peitoril = 1.0): void => {
      const deTabua = andar > 0 && emCima === tabua.parede;
      const feitio = deTabua ? 'madeira' : estilo.tipo;
      // as folhas de madeira abrem contra a parede, cada uma com meia janela: têm de caber antes da quina
      const w = Math.min(l, q.l - 0.5, feitio === 'madeira' && !estilo.vitro ? Math.min(cx, q.l - cx) - 0.02 : Infinity);
      if (w < 0.5) return;
      const v: Vao = { x0: cx - w / 2, x1: cx + w / 2, y0: y + peitoril, y1: Math.min(y + peitoril + a, y + peAndar - 0.35), recuo: 0.11, desenhar: tipo === 'obra' ? buraco : estilo.vitro ? vitro(p, s) : janela(deTabua ? tabua : p, s, feitio, { grade: estilo.grade && andar === 0, fechada: chance(s, 0.12) }) };
      if (livre(cx - w / 2, v.y0) && livre(cx + w / 2, v.y0)) o.vaos.push(v);
    };
    const por = (cx: number, l = 0.95): void => void o.vaos.push({ x0: cx - l / 2, x1: cx + l / 2, y0: y + 0.02, y1: y + 2.14, recuo: 0.08, desenhar: porta(p, s) });
    if (q.olha === 'rua' && !q.noVao && (q.principal || q.l > 2)) {
      if (andar === 0 && tipo === 'armazem' && q.principal) {
        const subida = q.l > 5.5 ? 1.35 : 0;
        const n = Math.max(1, Math.round((q.l - subida - 0.4) / 3));
        const w = (q.l - subida - 0.4) / n;
        const aco = acabamento('enrolar', ['#a3a6a5', '#8d9390', '#b9b6ab', '#6f8a93', '#8a4a3c'][mo.acabado % 5]!, { sujeira: 0.3 + idade * 0.5 });
        for (let i = 0; i < n; i++) o.vaos.push({ x0: 0.2 + w * i + 0.16, x1: 0.2 + w * (i + 1) - 0.16, y0: y, y1: y + 2.6, recuo: 0.07, desenhar: enrolar(aco, chance(s, 0.15) ? 0.3 : 0, ESCURO) });
        if (subida) por(q.l - 0.75);
        return o;
      }
      const comPorta = andar === 0 && q.principal && portaNaFrente && tipo !== 'obra';
      const px = portaX - q.a[0];
      const trechos: [number, number][] = comPorta ? [[0, px - 0.6], [px + 0.6, q.l]] : [[0, q.l]];
      if (comPorta) por(px, novinha ? 1.1 : 0.95);
      for (const [t0, t1] of trechos) {
        const n = Math.max(t1 - t0 > 1.5 ? 1 : 0, Math.floor((t1 - t0) / (estilo.l + 1.5)));
        for (let i = 0; i < n; i++) jan(t0 + ((t1 - t0) * (i + 0.5)) / n, Math.min(estilo.l, (t1 - t0) / n - 0.55));
      }
      return o;
    }
    if (q.noVao && tipo !== 'obra') {
      const raso = andar > 0 || tipoVao === 'varanda';
      if (raso && q.olha === 'rua') {
        // fundo da varanda ou da sacada: porta e, se couber, janela
        if (andar > 0) o.vaos.push({ x0: q.l / 2 - Math.min(1.1, q.l / 2 - 0.3), x1: q.l / 2 + Math.min(1.1, q.l / 2 - 0.3), y0: y + 0.05, y1: y + 2.15, recuo: 0.1, desenhar: janela(p, s, 'correr') });
        else {
          const px = Math.min(q.l - 0.65, Math.max(0.65, portaX - q.a[0]));
          por(px);
          for (const [t0, t1] of [[0, px - 0.6], [px + 0.6, q.l]] as const) if (t1 - t0 > 1.4) jan((t0 + t1) / 2, Math.min(1.5, t1 - t0 - 0.5));
        }
      } else if (!raso && q.olha !== 'rua' && q.l > 2) por(q.olha === 'direita' ? Math.min(1.5, q.l - 0.7) : Math.max(0.7, q.l - 1.5));
      else if (!raso && q.olha === 'rua' && q.l > 2.4 && chance(s, 0.5)) por(q.l / 2, 0.8);
      return o;
    }
    // de lado e de fundo: janela pequena, colada, e o banheiro de vez em quando
    if (q.l < 1.8 || deDivisa(q)) return o;
    const n = Math.max(1, Math.floor(q.l / (q.olha === 'fundo' ? 3.2 : 3.6)));
    for (let i = 0; i < n; i++) {
      const cx = (q.l * (i + 0.5)) / n + entre(s, -0.3, 0.3);
      if ((i + andar) % 3 === 1) o.chapadas.push({ x: cx, l: 0.65, y: y + 1.55, a: 0.55, banheiro: true });
      else if (chance(s, 0.85)) o.chapadas.push({ x: cx, l: entre(s, 1.0, 1.5), y: y + 1.0, a: 1.1 });
    }
    o.chapadas = o.chapadas.filter((c) => livre(c.x - c.l / 2, c.y) && livre(c.x + c.l / 2, c.y));
    return o;
  };

  const lt = lados(terreo.contornos(), vao);
  const la = x.andares > 1 ? lados(alto.contornos(), sacada) : [];
  // as aberturas são do plano: de perto e de longe caem no mesmo lugar
  const abertas = lt.map((q) => abrirLado(q, piso, 0, pe, d));
  const abertasAlto = Array.from({ length: x.andares - 1 }, (_, k) => la.map((q) => abrirLado(q, meio + 0.12 + k * (peAlto + 0.12), k + 1, peAlto, d)));

  const quatro = tipo === 'madeira' || tipo === 'mista' ? 0.12 : tipo === 'telhado' ? 0.75 : 0.58;
  const deQuatro = chance(r, quatro) && !temDivisa;
  const deitada = chance(r, 0.5);
  const caimento = tipo === 'madeira' || tipo === 'mista' ? entre(r, 0.48, 0.62) : entre(r, 0.3, 0.42);
  const claro = p.acabado.claro;
  const telhado: Telhado = {
    telha: p.telha, beiral: Math.max(beiral, 0.06), caimento, soFrente: true,
    beirada: tipo === 'madeira' || tipo === 'mista' ? tabua.detalhe : claro ? acabamento('madeira', '#d6d1c4', { sujeira: 0.5 }) : acabamento('madeira', '#6f5239', { sujeira: 0.4 }),
    forro: claro ? FORRO : acabamento('madeira', '#7d6248'), calha: chance(r, 0.3) ? acabamento('liso', '#a3a49f', { aspereza: 0.6, sujeira: 0.3 }) : undefined,
  };
  const altoPlat = novinha ? entre(r, 0.55, 1.05) : entre(r, 0.35, 0.7);
  const sorteCoisas = Array.from({ length: 12 }, () => r());

  const desenhar = (m: Malha): void => {
    const s = sorteio(x.semente * 17 + 3);
    const deMadeira = (andar: number) => (andar === 0 ? tipo === 'madeira' : tipo === 'mista');
    const levantar = (voltas: Lado[], ab: Abertas[], y: number, h: number, andar: number): void => voltas.forEach((q, i) => {
      const o = ab[i]!;
      const a = acab(q, andar);
      m.entre(q.a, q.b, (l) => {
        const solo = Math.min(chao(q.a[0], q.a[1]), chao(q.b[0], q.b[1]));
        m.com({ solo }, () => {
          if (andar === 0 && (m.simples || deDivisa(q))) m.placa(0, l, fundo, y, 0, a);
          parede(m, 0, l, y, y + h, o.vaos, a, y + h);
          for (const c of o.chapadas) {
            if (tipo === 'obra') m.placa(c.x - c.l / 2, c.x + c.l / 2, c.y, c.y + c.a, 0.01, ESCURO);
            else janelaChapada(m, c.x - c.l / 2, c.x + c.l / 2, c.y, c.y + c.a, deMadeira(andar) ? tabua : p, c.banheiro ? 'basculante' : deMadeira(andar) ? 'madeira' : estilo.tipo, s);
          }
          if (m.simples) return;
          if (andar === 0 && !deDivisa(q)) {
            // embasamento: tijolo na casa de tábua, massa escura nas outras
            const pe0 = tipo === 'madeira' ? acabamento('tijolinho', '#ffffff', { sujeira: 0.5 }) : tipo === 'obra' || tipo === 'reforma' ? CONCRETO_CRU : { ...p.detalhe, sujeira: 0.7 };
            m.caixa(-0.02, l + 0.02, fundo, y + 0.04, 0, 0.025, pe0, 'fcd');
            if (p.barrado && (q.olha === 'rua' || q.noVao) && tipo !== 'obra') {
              let de = 0;
              for (const v of [...o.vaos.filter((w) => w.y0 < y + 0.3).sort((b, c) => b.x0 - c.x0), { x0: l, x1: l }]) {
                if (v.x0 - de > 0.1) m.caixa(de, v.x0, y + 0.04, y + p.altoBarrado, 0, 0.018, p.barrado, 'fcd');
                de = v.x1;
              }
            }
          }
          if (deMadeira(andar)) mataJunta(m, l, y, y + h, [...o.vaos, ...o.chapadas.map((c) => ({ x0: c.x - c.l / 2, x1: c.x + c.l / 2, y0: c.y - 0.05, y1: c.y + c.a + 0.05 }))], a, q.olha === 'rua');
        });
      });
    });

    levantar(lt, abertas, piso, pe, 0);
    abertasAlto.forEach((ab, k) => levantar(la, ab, meio + 0.12 + k * (peAlto + 0.12), peAlto, k + 1));

    // laje entre os andares
    for (let k = 0; k < x.andares - 1; k++) {
      const y = meio + k * (peAlto + 0.12);
      const voltas = k === 0 ? cheio.contornos() : alto0.contornos();
      const faixa = tipo === 'obra' || tipo === 'reforma' ? CONCRETO_CRU : tipo === 'armazem' ? CONCRETO : p.detalhe;
      for (const c of voltas) c.forEach((a, i) => m.entre(a, c[(i + 1) % c.length]!, (l) => m.caixa(0, l, y - (novinha ? 0.1 : 0), y + 0.13, -0.05, 0.03, faixa, m.simples ? 'f' : 'fcb')));
      if (sacada) m.piso(sacada.x0, sacada.x1, y + 0.13, sacada.z0, sacada.z1, novinha ? acabamento('liso', '#cfcac0', { aspereza: 0.5 }) : VERMELHAO);
    }
    // o que ficou só com o andar de baixo ganha laje ou telhado próprio, encostado na parede do outro
    if (soMaior) for (const q of cheio.menos(maior).corpos()) {
      if (deTelha && temDivisa) duasAguas(m, q.x0, q.x1, q.z0, q.z1, meio + 0.05, telhado, 'x', p.parede, naDivisa(q));
      else if (deTelha) quatroAguas(m, retangulo(q.x0, q.x1, q.z0, q.z1), meio + 0.05, telhado);
      else {
        const c = retangulo(q.x0, q.x1, q.z0, q.z1);
        volume(m, c, meio, meio + 0.95, p.parede, () => [], meio + 0.95);
        platibanda(m, c, meio, 0.95, p.parede, CONCRETO);
        m.piso(q.x0, q.x1, meio + 0.14, q.z0, q.z1, acabamento('cimentado', '#b9b2a6'));
      }
    }

    if (vao) {
      const forroY = x.andares > 1 ? meio : topo;
      if (!m.simples) {
        m.com({ luz: 0.5 }, () => m.piso(vao.x0, vao.x1, forroY - 0.02, vao.z0, vao.z1, x.andares > 1 || !deTelha ? p.detalhe : FORRO, true));
        m.caixa(vao.x0, vao.x1, forroY - 0.28, forroY, vao.z1 - 0.18, vao.z1, tipo === 'madeira' ? p.detalhe : p.parede, 'ftb');
      }
      for (const q of cegas) m.caixa(q.x0, q.x1, fundo, forroY, q.z0, q.z1, p.parede, 'fted', { topo: forroY });
      for (const [cx, cz] of pes) coluna(m, cx, cz, tipoVao === 'varanda' ? piso : chao(cx, cz) - 0.2, forroY - (cz > vao.z1 - 0.2 ? 0.2 : 0), colunas, p);
      if (tipoVao === 'varanda') {
        m.com({ solo: naFrente }, () => m.caixa(vao.x0, vao.x1, fundo, piso, vao.z0, vao.z1, p.detalhe, 'fed'));
        m.com({ luz: 0.8 }, () => m.piso(vao.x0, vao.x1, piso + 0.005, vao.z0, vao.z1, tipo === 'madeira' ? acabamento('madeira', '#75593f') : VERMELHAO));
        if (!m.simples && (tipo === 'madeira' || sorteCoisas[0]! < 0.45)) {
          const jeito = tipo === 'madeira' ? 'madeira' : sorteCoisas[1]! < 0.5 ? 'ferro' : 'alvenaria';
          for (const [a, b] of [[vao.x0 + 0.25, portaX - 0.65], [portaX + 0.65, vao.x1 - 0.25]] as const) if (b - a > 0.5) guardaCorpo(m, a, b, piso, vao.z1 - 0.08, p, jeito);
        }
      } else if (naCalcada) {
        // garagem na linha da calçada: portão fechando a boca
        const [c0, c1] = [chao(vao.x0, vao.z1), chao(vao.x1, vao.z1)];
        portao(m, vao.x0 + 0.02, vao.x1 - 0.02, Math.min(c0, c1) + 0.04, forroY - 0.28, vao.z1 - 0.06, novinha ? 'ripado' : escolher(s, ['chapa', 'lambril', 'tubos'] as const), p.ferro);
      }
    }
    if (sacada && x.andares > 1) for (let k = 0; k < x.andares - 1; k++) {
      const y = meio + 0.12 + k * (peAlto + 0.12);
      const fecho = (a: number, b: number, z: number) => (novinha || (tipo === 'geminada' && !deTelha) ? guardaCorpoVidro(m, a, b, y, z, mo.acabado % 2 === 0) : guardaCorpo(m, a, b, y, z, p, sorteCoisas[1]! < 0.4 ? 'alvenaria' : 'ferro'));
      if (m.simples) m.placa(sacada.x0, sacada.x1, y, y + 0.95, sacada.z1, novinha ? acabamento('liso', '#9db4ad', { aspereza: 0.12 }) : p.detalhe);
      else {
        fecho(sacada.x0 + 0.02, sacada.x1 - 0.02, sacada.z1 - 0.02);
        const fa = frontal(alto0.contornos())!;
        for (const [px, solta] of [[sacada.x0, sacada.x0 < fa.x0 + 0.05], [sacada.x1, sacada.x1 > fa.x1 - 0.05]] as const) if (solta) {
          m.em({ x: px + (px === sacada.x0 ? 0.02 : -0.02), z: sacada.z0, dx: 0, dz: 1 }, () => fecho(0, 1.2, px === sacada.x0 ? 0.03 : 0.12));
          coluna(m, px + (px === sacada.x0 ? 0.15 : -0.15), sacada.z1 - 0.15, y, y + peAlto, colunas === 'pedra' ? 'quadrada' : colunas, p);
        }
        m.com({ luz: 0.6 }, () => m.piso(sacada.x0, sacada.x1, y + peAlto - 0.02, sacada.z0, sacada.z1, p.detalhe, true));
        m.caixa(sacada.x0, sacada.x1, y + peAlto - 0.22, y + peAlto, sacada.z1 - 0.15, sacada.z1, p.parede, 'ftb');
        if (chance(s, 0.4)) vaso(m, sacada.x0 + 0.4, y, sacada.z1 - 0.4, 0.8);
        if (!novinha && chance(s, 0.3)) varal(m, sacada.x0 + 0.2, sacada.x1 - 0.2, y + 1.7, sacada.z1 - 0.6, s);
      }
    }
    if (!m.simples) degraus(m, lances, novinha ? CONCRETO : CIMENTO_VELHO);

    // telhado
    const cobertos = alto0.corpos();
    const eCasaDeTabua = tipo === 'madeira' || tipo === 'mista';
    const empena = x.andares > 1 && emCima ? emCima : p.parede;
    let cume = topo;
    const rentes = cobertos.map((q) => juntos(naDivisa(q), enterrado(q, topo, telhado.beiral)));
    const semAba = rentes.some((q) => Object.values(q).some(Boolean));
    if (deTelha) {
      cobertos.forEach((q, i) => {
        const deComprido = q.x1 - q.x0 > q.z1 - q.z0;
        if (deQuatro && !semAba) cume = Math.max(cume, quatroAguas(m, retangulo(q.x0, q.x1, q.z0, q.z1), topo, telhado));
        else {
          const eixo = i > 0 ? (deComprido ? 'x' : 'z') : cobertos.length > 1 ? (deComprido ? 'x' : 'z') : semAba ? 'x' : eCasaDeTabua ? (deitada && deComprido ? 'x' : 'z') : deitada ? 'x' : 'z';
          const colado = rentes[i]!;
          const c = duasAguas(m, q.x0, q.x1, q.z0, q.z1, topo, telhado, eixo, empena, colado);
          cume = Math.max(cume, c);
          if (eCasaDeTabua && !m.simples && !colado.frente && Math.abs(q.z1 - f.z) < 0.1) {
            const [e0, e1] = [colado.esquerda ? 0 : 1, colado.direita ? 0 : 1];
            const [bx0, bx1, yb, zf] = [q.x0 - telhado.beiral * e0, q.x1 + telhado.beiral * e1, topo + 0.12, q.z1 + Math.min(0.45, telhado.beiral) + 0.012];
            if (eixo === 'z') {
              const mx = (q.x0 + q.x1) / 2;
              lambrequim(m, [bx0, yb + (e0 ? 0 : telhado.beiral * caimento), zf], [mx, c - 0.03, zf], telhado.beirada);
              lambrequim(m, [mx, c - 0.03, zf], [bx1, yb + (e1 ? 0 : telhado.beiral * caimento), zf], telhado.beirada);
              // óculo de ventilação do forro
              m.placa(mx - 0.3, mx + 0.3, topo + 0.55, topo + 1.0, q.z1 + 0.02, { ...tabua.detalhe, camada: 'enrolar' });
            } else lambrequim(m, [q.x0 - 0.4 * e0, yb, q.z1 + telhado.beiral + 0.012], [q.x1 + 0.4 * e1, yb, q.z1 + telhado.beiral + 0.012], telhado.beirada);
          }
        }
      });
    } else if (deFibro) {
      for (const [i, q] of cobertos.entries()) {
        const sobe = (q.z1 - q.z0) * 0.11;
        paredesTortas(m, q, topo, topo, sobe, deLado, 'frente');
        umaAgua(m, q, topo, sobe, Math.max(0.12, beiral), FIBROCIMENTO, 'frente', rentes[i]!);
      }
      cume = topo + 0.8;
    } else if (tipo === 'obra') {
      const aba = temDivisa ? 0.01 : 0.08;
      for (const c of alto0.contornos()) {
        c.forEach((a, i) => m.entre(a, c[(i + 1) % c.length]!, (l) => m.caixa(-aba, l + aba, topo, topo + 0.13, -0.3, aba, CONCRETO_CRU, 'fedcb', { topo: topo + 0.13 })));
        cobertura(m, c, topo + 0.12, CONCRETO_CRU, 0);
      }
    } else {
      for (const c of alto0.contornos()) {
        const pl = tipo === 'novo' || tipo === 'caixote' ? p.parede : acab({ olha: 'rua', noVao: false } as Lado, x.andares - 1);
        volume(m, c, topo, topo + altoPlat, pl, () => [], topo + altoPlat);
        if (!m.simples) platibanda(m, c, topo, altoPlat, pl, CONCRETO);
        cobertura(m, c, topo + 0.1, FIBROCIMENTO, 0.04);
      }
      cume = topo + altoPlat;
    }

    // a moldura e o painel que dão cara de projeto à casa nova
    if (novinha) {
      const [a, b] = vao ? [vao.x0, vao.x1] : principalLivre;
      const fa = frontal(alto0.contornos())!;
      if (painel) {
        const [px0, px1] = [Math.max(f.x0, a - 0.35), Math.min(f.x1, b + 0.35)];
        m.caixa(px0, px1, topo - 0.32, cume + 0.35, vao!.z0 + 0.4, f.z + 0.28, p.painel, 'ftedcb', { topo: cume + 0.35 });
        m.caixa(painel.x0, painel.x1, chao(painel.x0, f.z) - 0.3, topo - 0.3, painel.z0, painel.z1, p.painel, 'fted');
      } else {
        // faixa de alto a baixo do lado da garagem, sem cobrir janela
        const w = Math.min(1.5, (fa.x1 - fa.x0) * 0.16);
        const livre = la.length ? la.findIndex((q) => q.principal) : -1;
        const q = la[livre];
        if (q && w > 0.5) {
          const ocup = abertasAlto.flatMap((ab) => ab[livre]!.vaos).concat(abertas[lt.findIndex((k) => k.principal)]?.vaos ?? []);
          const cand = [q.a[0], q.b[0] - w].find((c) => !ocup.some((v) => q.a[0] + v.x1 > c - 0.1 && q.a[0] + v.x0 < c + w + 0.1));
          if (cand !== undefined) m.caixa(cand, cand + w, meio + 0.13, cume + 0.25, fa.z - 0.2, fa.z + 0.1, p.painel, 'fedtcb', { topo: cume + 0.25 });
        }
        m.caixa(fa.x0 - 0.02, fa.x1 + 0.02, meio - 0.12, meio + 0.16, fa.z - 0.1, fa.z + 0.22, p.detalhe, 'fedcb');
      }
    }
    if (tipo === 'armazem' && !m.simples) {
      m.caixa(f.x0, f.x1, meio - 0.02, meio + 0.1, f.z, f.z + 0.95, CONCRETO, 'fedcb', { topo: meio + 0.1 });
      const fim = f.x1 - (fw > 5.5 ? 1.5 : 0.15);
      m.caixa(f.x0 + 0.15, fim, piso + 2.66, meio - 0.06, f.z, f.z + 0.09, p.painel, 'fedcb');
    }

    // puxadinhos
    for (const q of anexos) {
      const yb = piso + q.alto;
      const c = retangulo(q.r.x0, q.r.x1, q.r.z0, q.r.z1);
      const colado = naDivisa(q.r);
      const rente0 = juntos(colado, enterrado(q.r, yb, 0.35));
      const alto = ([x0, z0]: Ponto, [x1, z1]: Ponto): number => chao((x0 + x1) / 2, (z0 + z1) / 2);
      const cega = (i: number): boolean => !!(i === 1 ? colado.direita : i === 2 ? colado.fundo : i === 3 && colado.esquerda);
      c.forEach((a, i) => m.entre(a, c[(i + 1) % 4]!, (l) => m.com({ solo: Math.min(chao(...a), chao(...c[(i + 1) % 4]!)) }, () => {
        m.placa(0, l, fundo, yb, 0, q.a, { topo: yb });
        if (i !== 0 || q.r.z1 < f.z - 0.3) if (l > 1.8 && !cega(i) && alto(a, c[(i + 1) % 4]!) < piso + 1.05 - PEITORIL) janelaChapada(m, l / 2 - 0.5, l / 2 + 0.5, piso + 1.05, piso + 1.95, q.madeira ? tabua : p, q.madeira ? 'madeira' : 'basculante', s);
        if (q.madeira && !m.simples) mataJunta(m, l, piso, yb, [{ x0: l / 2 - 0.55, x1: l / 2 + 0.55, y0: piso + 1, y1: piso + 2 }], q.a, false);
      })));
      if (q.telhado === 'telha') duasAguas(m, q.r.x0, q.r.x1, q.r.z0, q.r.z1, yb, { ...telhado, telha: TELHA_VELHA, beiral: 0.35, calha: undefined }, q.r.x1 - q.r.x0 > q.r.z1 - q.r.z0 ? 'x' : 'z', q.a, rente0);
      else if (q.telhado === 'fibro') {
        paredesTortas(m, q.r, yb, yb, 0.22, q.a);
        umaAgua(m, q.r, yb, 0.22, 0.25, FIBROCIMENTO, 'frente', rente0);
      } else {
        cobertura(m, c, yb + 0.02, CONCRETO, 0);
        if (!m.simples) for (const [i, a] of c.entries()) if (!cega(i)) m.entre(a, c[(i + 1) % 4]!, (l) => m.caixa(-0.06, l + 0.06, yb - 0.1, yb + 0.03, 0, 0.06, CONCRETO, 'fedcb'));
      }
    }

    if (m.simples) return;
    // o que cada morador foi pondo em cima
    const q = maior;
    const [mx, mz] = [(q.x0 + q.x1) / 2, (q.z0 + q.z1) / 2];
    const emCimaDaTelha = (px: number) => Math.min(cume, topo + Math.max(0.2, Math.min(px - q.x0, q.x1 - px) * caimento));
    if (deTelha) {
      if (sorteCoisas[2]! < (tipo === 'madeira' ? 0.75 : 0.42)) chamine(m, q.x0 + (q.x1 - q.x0) * 0.22, topo, cume + 0.35, q.z0 + Math.min(2, fundura * 0.2), s);
      if (sorteCoisas[3]! < 0.5) antena(m, mx + (q.x1 - q.x0) * 0.2, emCimaDaTelha(mx + (q.x1 - q.x0) * 0.2), mz, s);
      if (sorteCoisas[4]! < 0.13 + mo.epoca * 0.15 && q.x1 - q.x0 > 7.5 && ((deQuatro && !semAba) || (deitada && !eCasaDeTabua && cobertos.length === 1)) && !sacada) placasSolares(m, mx - 1.5, topo + 0.15 + (0.9 + telhado.beiral) * caimento, q.z1 - 0.9, 3, 1, caimento);
      else if (sorteCoisas[4]! > 0.86 && idade > 0.25) {
        torre(m, mx, q.z0 + 1.6, topo - 0.4, cume + 0.2, CIMENTO_VELHO);
        caixaDagua(m, mx, cume + 0.3, q.z0 + 1.6, s);
      }
      if (telhado.calha && !naCalcada) descida(m, lado === 'direita' ? f.x0 + 0.12 : f.x1 - 0.12, chao(lado === 'direita' ? f.x0 : f.x1, f.z), topo, f.z, telhado.beiral);
    } else if (tipo === 'obra') {
      const ferrugem = acabamento('liso', '#5a3322', { aspereza: 1 });
      // a ponta do ferro entorta para qualquer lado, menos para dentro do vizinho
      const limites = [[rente.esquerda ? inteira.x0 + 0.02 : -Infinity, rente.direita ? inteira.x1 - 0.02 : Infinity], [-Infinity, Infinity], [rente.fundo ? inteira.z0 + 0.02 : -Infinity, Infinity]] as const;
      const deCa = (v: number, eixo: number): number => Math.min(limites[eixo]![1], Math.max(limites[eixo]![0], v));
      m.com({ classe: 'miudo' }, () => {
        for (const c of alto0.contornos()) for (const [px, pz] of c) {
          // onde o barranco sobe até a laje o ferro fica na altura do carro: ali ele não abre para fora do pilar
          const abre = chao(px, pz) > topo - LIVRE ? 1 : 2.2;
          for (const [dx, dz] of [[-0.06, -0.06], [0.06, -0.06], [-0.06, 0.06], [0.06, 0.06]] as const) m.tubo([px + dx, topo, pz + dz].map(deCa) as unknown as P3, [px + dx * entre(s, 0.6, abre), topo + entre(s, 0.7, 1.0), pz + dz * entre(s, 0.6, abre)].map(deCa) as unknown as P3, 0.008, ferrugem, 3);
        }
      });
      // pilar e viga à mostra na frente
      m.entre([f.x0, f.z], [f.x1, f.z], (l) => {
        for (const px of [0, l / 2 - 0.09, l - 0.18]) m.caixa(px, px + 0.18, fundo, topo, 0, 0.02, CONCRETO_CRU, 'fed', { topo });
        for (let k = 1; k <= x.andares; k++) m.caixa(0, l, piso + k * pe - 0.24, piso + k * pe, 0, 0.024, CONCRETO_CRU, 'fcb');
      });
      escoras(m, { x0: f.x0 + 0.4, x1: f.x1 - 0.4, z0: f.z - 2.2, z1: f.z - 0.2 }, topo + 0.12, topo + 0.9, MADEIRA_CRUA);
    } else {
      if (sorteCoisas[2]! < (deFibro ? 0.55 : 0.5)) caixaDagua(m, mx + entre(s, -1, 1), cume - (deFibro ? 0.1 : altoPlat - 0.25), q.z0 + Math.min(2.2, fundura * 0.3), s);
      if (sorteCoisas[3]! < 0.55) antena(m, mx - 1.2, cume - 0.3, mz, s);
      if (sorteCoisas[4]! < 0.25 && !deFibro && fundura > 7) placasSolares(m, mx - 1.5, topo + 0.45, mz + 1.2, 3, 1, 0.12);
    }
    if (sorteCoisas[5]! < 0.4 && tipo !== 'obra' && tipo !== 'edicula') {
      // condensadora na parede do lado, perto da frente, ou debaixo da janela de cima
      const de = lado === 'direita' ? 'esquerda' : 'direita';
      const w = (x.andares > 1 ? la : lt).find((k) => k.olha === de && k.l > 3 && !deDivisa(k) && Math.max(k.a[1], k.b[1]) > f.z - 4);
      const y = (x.andares > 1 ? meio + 0.12 : piso) + 1.95;
      if (w) m.entre(w.a, w.b, (l) => arCondicionado(m, de === 'direita' ? 0.5 : l - 1.4, y, 0));
    }
    if (tipoVao === 'varanda' && sorteCoisas[6]! < 0.6) vaso(m, vao!.x0 + 0.5, piso, vao!.z1 - 0.5, entre(s, 0.9, 1.3));
  };

  return { solidos, pisos, apoios, carros, p, idade, garagem: tipoVao === 'garagem' ? { x: (vao!.x0 + vao!.x1) / 2, z: vao!.z1, larga: vao!.x1 - vao!.x0 > 5 } : null, entrada: { x: portaX, z: f.z + Math.max(0, Math.ceil((piso - chaoPorta) / 0.18) - 1) * 0.3 }, frente: f, piso, desenhar };
}

export type Fechamento = TipoFrente | 'aberta' | 'tapume';

/** A linha da frente de um lote: x ao longo dela, da esquerda para a direita de quem olha da rua, e z para a rua. */
export interface Linha {
  comeco: Ponto;
  fim: Ponto;
  l: number;
  /** Um ponto dela no quadro da casa. */
  em(x: number, z: number): Ponto;
}
export const linhaDe = (comeco: Ponto, fim: Ponto): Linha => {
  const l = Math.hypot(fim[0] - comeco[0], fim[1] - comeco[1]);
  const [dx, dz] = [(fim[0] - comeco[0]) / l, (fim[1] - comeco[1]) / l];
  return { comeco, fim, l, em: (x, z) => [comeco[0] + x * dx - z * dz, comeco[1] + x * dz + z * dx] };
};

/** O que fica solto no quintal e na calçada de um lote, no quadro da linha da frente. Tudo aqui se vê e segura o carro. */
interface Trecos {
  pilarete?: Caixa;
  lixeira?: P3;
  motor?: Caixa;
  monte?: { forma: Monte; a: Acabamento };
  pilha?: Caixa[];
  arvore?: { especie: EspeciePlantada; porte: number; pe: P3 };
}

interface Quintal {
  f: Fechamento;
  tipo: Tipo;
  epoca: number;
  carro?: readonly [number, number] | undefined;
  gente?: readonly [number, number] | undefined;
  linha: Linha;
  /** As pontas da linha que são divisa colada. */
  coladas: Rente;
  /** Da linha até a parede da casa. */
  espaco: number;
  chao(x: number, z: number): number;
}

function planejarTrecos({ f, tipo, epoca, carro, gente, linha, coladas, espaco, chao }: Quintal, r: Sorte): Trecos {
  const w = linha.l;
  const alt = (x: number, z = -0.2): number => chao(...linha.em(x, z));
  const livre = (x: number, folga: number): boolean => ![carro, gente].some((v) => v && x + folga > v[0] && x - folga < v[1]) && x > folga && x < w - folga;
  const t: Trecos = {};
  if (f === 'aberta' && gente && chance(r, 0.5)) {
    // sem muro, o padrão de luz e o correio ficam num pilarete sozinho, do lado em que o carro não passa
    const x = [gente[1] + 0.5, gente[0] - 0.5].find((q) => livre(q, 0.2));
    if (x !== undefined) t.pilarete = { x0: x - 0.2, x1: x + 0.2, y0: alt(x) - 0.3, y1: alt(x) + 1.55, z0: -0.3, z1: 0 };
  }
  if (carro && f !== 'aberta' && f !== 'tapume' && epoca > 0.4) t.motor = corpoDoMotor(carro[0] - 0.32, alt(carro[0] - 0.17, -0.4) - 0.02);
  if (chance(r, 0.38)) {
    const x = (carro ? [carro[0] - 0.7, carro[1] + 0.7] : [w * 0.2, w * 0.8]).find((q) => livre(q, 0.4));
    if (x !== undefined) t.lixeira = [x, alt(x, 0.55), 0.55];
  }
  if (tipo === 'obra' && espaco > 2.6) {
    const z = -espaco * 0.45;
    t.monte = { forma: planejarMonte(w * 0.28, z, Math.min(1.3, espaco * 0.35), 0.75, alt, r), a: AREIA };
    t.pilha = planejarPilha(w * 0.62, z, alt(w * 0.62, z), r);
  } else if (tipo === 'reforma' && espaco > 2.4) {
    const x = [w * 0.25, w * 0.75].find((q) => livre(q, 1.2));
    if (x !== undefined) t.monte = { forma: planejarMonte(x, -espaco * 0.4, 0.9, 0.5, alt, r), a: chance(r, 0.6) ? AREIA : BRITA };
  }
  if (tipo !== 'obra' && espaco > 3.6 && chance(r, 0.3)) {
    const especie = escolher<EspeciePlantada>(r, ['extremosa', 'jeriva', 'ligustro', 'ipe', 'extremosa', 'araucaria']);
    const porte = especie === 'araucaria' ? 0.6 : entre(r, 0.65, 0.85);
    // na divisa colada nem o galho passa para o vizinho
    const copa = ESPECIES[especie].copa * porte * 1.25;
    const x = [w * 0.18, w * 0.82, w * 0.5].find((q) => livre(q, 0.8));
    if (x !== undefined && (!coladas.esquerda || x > copa) && (!coladas.direita || w - x > copa)) t.arvore = { especie, porte, pe: [x, alt(x, -espaco * 0.5), -espaco * 0.5] };
  }
  return t;
}

/** Até onde um carro alto alcança um tronco. */
const TRONCO = 2.6;
/** O corpo de cada treco, no quadro da linha: caixas em que se bate e quadros em que se sobe. */
function corposDosTrecos({ pilarete: p, lixeira: l, motor: k, monte: b, pilha: q, arvore: a }: Trecos): { caixas: Caixa[]; quadros: P3[][] } {
  const caixas = [...(p ? [p] : []), ...(l ? corpoDaLixeira(...l) : []), ...(k ? [k] : []), ...(q ?? [])];
  if (a) {
    const [[x, y, z], raio] = [a.pe, raioDoTronco(a) * 0.92];
    caixas.push({ x0: x - raio, x1: x + raio, y0: y - 0.3, y1: y + TRONCO, z0: z - raio, z1: z + raio });
  }
  return { caixas, quadros: b ? encosta(b.forma) : [] };
}
function escolherFrente(tipo: Tipo, epoca: number, r: Sorte): Fechamento {
  const v = r();
  if (tipo === 'obra') return v < 0.6 ? 'tapume' : v < 0.8 ? 'tijolo' : 'aberta';
  if (tipo === 'madeira') return v < 0.4 ? 'cerca' : v < 0.62 ? 'aberta' : v < 0.8 ? 'mureta' : 'gradeBaixa';
  if (tipo === 'simples' || tipo === 'reforma') return v < 0.25 ? 'tijolo' : v < 0.45 ? 'cerca' : v < 0.65 ? 'aberta' : v < 0.85 ? 'mureta' : 'gradeBaixa';
  if (tipo === 'caixote' || tipo === 'novo' || tipo === 'geminada') return v < 0.36 ? 'aberta' : v < 0.66 ? 'muroAlto' : v < 0.9 ? 'gradeBaixa' : 'pedra';
  return v < 0.4 - epoca * 0.1 ? 'gradeBaixa' : v < 0.6 ? 'mureta' : v < 0.72 ? 'pedra' : v < 0.86 ? 'aberta' : 'muroAlto';
}

const ALTURA_FRENTE: Record<Fechamento, readonly [number, number]> = { gradeBaixa: [0.35, 0.8], muroAlto: [1.85, 2.35], pedra: [0.5, 0.9], cerca: [0.12, 0.12], mureta: [0.75, 1.05], tijolo: [1.8, 2.2], aberta: [0, 0], tapume: [2.1, 2.1] };
/** Topo do que segura o carro em cada fecho, acima do chão. */
const topoFrente = (f: Fechamento, h: number) => (f === 'gradeBaixa' || f === 'pedra' ? h + 0.7 : f === 'cerca' ? 1.1 : h);

/** Quanto cada fecho tem de fundo, da linha da rua para dentro. Portão, ripa e tapume são finos, e quem sai de dentro também encosta. */
const FUNDO_DO_FECHO: Record<Exclude<Fechamento, 'aberta'>, number> = { gradeBaixa: 0.16, muroAlto: 0.16, pedra: 0.16, mureta: 0.16, tijolo: 0.16, cerca: 0.08, tapume: 0.09 };
const FUNDO_DO_PORTAO = 0.08;

/** O corpo do que `fechar` e `tapume` desenham na frente do lote, no quadro da linha: muro em degraus, portões, os pilares deles e o do padrão de luz. */
export function corposDoFecho(f: Exclude<Fechamento, 'aberta'>, h: number, padrao: 'esquerda' | 'direita' | null, { linha, carro, gente, chao }: Pick<Quintal, 'linha' | 'carro' | 'gente' | 'chao'>): Caixa[] {
  const alt = (x: number): number => chao(...linha.em(x, -0.2));
  const caixas: Caixa[] = [];
  const por = (x0: number, x1: number, y0: number, y1: number, fundo: number): void => void caixas.push({ x0, x1, y0, y1, z0: -fundo, z1: 0 });
  const vaos = f === 'tapume' ? [] : [carro, gente].filter((v) => v !== undefined).sort((a, b) => a[0] - b[0]);
  let x = 0;
  for (const v of [...vaos, [linha.l, linha.l] as const]) {
    const n = v[0] - x > 0.05 ? (f === 'tapume' ? Math.max(1, Math.round(linha.l / 2.5)) : degrausDoMuro(v[0] - x, alt(x) - alt(v[0]))) : 0;
    for (let i = 0; i < n; i++) {
      const [a, b] = [x + ((v[0] - x) * i) / n, x + ((v[0] - x) * (i + 1)) / n];
      por(a, b, Math.min(alt(a), alt(b)) - 0.4, Math.max(alt(a), alt(b)) + topoFrente(f, h), FUNDO_DO_FECHO[f]);
    }
    x = v[1];
    if (v[1] === v[0]) continue;
    const [baixo, cima] = [Math.min(alt(v[0]), alt(v[1])), Math.max(alt(v[0]), alt(v[1]))];
    const topo = cima + altoDoPortao(f as TipoFrente, h, v === carro);
    por(v[0], v[1], baixo, topo, FUNDO_DO_PORTAO);
    for (const q of [v[0] - PILAR, v[1]]) if (q >= -0.01 && q + PILAR <= linha.l + 0.01) por(q, q + PILAR, baixo - 0.4, topo + 0.08, PILAR);
  }
  const p = f === 'tapume' || !padrao ? null : lugarDoPadrao(linha.l, vaos, padrao);
  if (p !== null) caixas.push({ x0: p - PADRAO.meio, x1: p + PADRAO.meio, y0: alt(p) - 0.4, y1: alt(p) + PADRAO.alto, z0: PADRAO.z0, z1: PADRAO.z1 });
  return caixas;
}

/** Recuo a partir da calçada em que a casa tem quintal na frente e o fecho dele é dela. */
export const temQuintal = (bordaA: number, bordaB: number): boolean => bordaA > 1.2 && bordaB > 1.2 && bordaA < 10 && bordaB < 10;

/** Pensa a casa inteira de um lote: construção, fecho, garagem, muros de divisa. Nulo quando o contorno não é de quinas retas. */
export function planejar(l: Lote): Morada | null {
  const lugar = noLote(l.contorno, l.frente);
  if (!lugar) return null;
  const { q, c, local, mapa } = lugar;
  const teto = Regiao.de(l.contorno.map(local));
  if (!teto || teto.area < 7) return null;
  const chao = (x: number, z: number): number => l.chao(...mapa(x, z));
  const borda = (x: number, z: number): number => l.borda(...mapa(x, z));
  const alturaPiso = (x: number, z: number): number => l.assente(...mapa(x, z));
  const cx = teto.caixa;
  const mo = modeloEm(...mapa((cx.x0 + cx.x1) / 2, (cx.z0 + cx.z1) / 2));
  const r = sorteio(l.semente * 4919 + 29);
  const [larga, funda] = [cx.x1 - cx.x0, cx.z1 - cx.z0];
  const [ra, rb] = [borda(0, 0), borda(c, 0)];
  const quintal = temQuintal(ra, rb) && !l.edicula;
  const recuo = Math.min(ra, rb);

  let tipo: Tipo = l.edicula ? 'edicula' : tipoEm(mo, l.andares);
  const inteira = areaRet(teto.corpos(1)[0]!) > teto.area * 0.9;
  if (tipo === 'geminada' && (!inteira || larga < 9.6 || funda < 6)) tipo = l.andares > 1 ? (mo.epoca > 0.5 ? 'novo' : 'telhado') : mo.epoca > 0.5 ? 'caixote' : 'garagem';
  if (tipo === 'armazem' && recuo > 2.4) tipo = 'telhado';
  if ((larga < 5 || funda < 4.5) && l.andares === 1 && tipo !== 'edicula') tipo = 'simples';

  // os lados de divisa: na casa, tudo acaba neles
  const divisa: Rente = {};
  for (const k of l.divisas ?? []) {
    const [a, b] = [local(l.contorno[k]!), local(l.contorno[(k + 1) % l.contorno.length]!)];
    const [x, z] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
    if (Math.abs(b[1] - a[1]) > Math.abs(b[0] - a[0])) {
      if (Math.abs(x - cx.x0) < 0.3) divisa.esquerda = true;
      else if (Math.abs(x - cx.x1) < 0.3) divisa.direita = true;
    } else if (Math.abs(z - cx.z0) < 0.3) divisa.fundo = true;
  }

  // a linha do fecho, um palmo para dentro da calçada, um pouco mais larga que a casa
  const sobraLado = Math.min(1, c * 0.08);
  const [pa, pb]: [Ponto, Ponto] = [[divisa.esquerda ? cx.x0 : -sobraLado, ra - 0.2], [divisa.direita ? cx.x1 : c + sobraLado, rb - 0.2]];
  const naLinha = (x: number) => pa[1] + ((pb[1] - pa[1]) * (x - pa[0])) / (pb[0] - pa[0]);
  const entradas = l.entradas.map(local).filter(([x, z]) => x > 1.2 && x < c - 1.2 && z > -1 && z < Math.max(ra, rb) + 5);

  const partes: { x0: number; x1: number; casa: Casa }[] = [];
  const cortes = tipo === 'geminada' ? [cx.x0, (cx.x0 + cx.x1) / 2, cx.x1] : [cx.x0, cx.x1];
  for (let i = 0; i + 1 < cortes.length; i++) {
    const [x0, x1] = [cortes[i]!, cortes[i + 1]!];
    const pedaco = cortes.length > 2 ? teto.so({ x0, x1, z0: cx.z0 - 1, z1: cx.z1 + 1 }) : teto;
    const e = entradas.find(([x]) => x > x0 && x < x1);
    const casa = planejarCasa(pedaco, { chao, assente: alturaPiso, recuo, entradaX: e ? e[0] : null, mo, tipo, semente: l.semente, andares: l.andares, rente: { ...divisa, ...(i > 0 && { esquerda: true }), ...(i + 2 < cortes.length && { direita: true }) }, ...(cortes.length > 2 && { espelhada: i === 1 }) });
    if (!casa) return null;
    partes.push({ x0: i === 0 ? pa[0] : x0, x1: i + 2 === cortes.length ? pb[0] : x1, casa });
  }

  const solidos: Caixote[] = [];
  const pisos: P3[][] = [];
  const carros: Guardado[] = [];
  const noMapa = (x: Ret): Ponto[] => retangulo(x.x0, x.x1, x.z0, x.z1).map(([u, v]): Ponto => mapa(u, v));
  const guardar = (px: number, pz: number, alto: (x: number, z: number) => number, semente: number, deRe: boolean): void => {
    const eixo = (z: number): P3 => { const [u, v] = mapa(px, z); return [u, alto(px, z), v]; };
    carros.push(deRe ? { tras: eixo(pz - 1.25), frente: eixo(pz + 1.25), semente } : { tras: eixo(pz + 1.25), frente: eixo(pz - 1.25), semente });
  };
  for (const { casa } of partes) {
    for (const s of casa.solidos) solidos.push({ contorno: s.volta ? s.volta.map(([u, v]): Ponto => mapa(u, v)) : noMapa(s.r!), base: s.base, topo: s.topo });
    for (const s of casa.carros) guardar(s.x, s.z, alturaPiso, s.semente, s.semente % 5 < 2);
  }

  // ---- o quintal da frente e o que fecha o lote
  const frentes: { f: Fechamento; h: number; carro?: readonly [number, number]; gente?: readonly [number, number]; portao: TipoPortao; padrao: 'esquerda' | 'direita'; x0: number; x1: number; sem: number; casa: Casa; linha: Linha; trecos: Trecos }[] = [];
  const caminhos: { r: Ret; a: Acabamento; quadros: P3[][] }[] = [];
  const apoios: P3[][] = partes.flatMap((p) => p.casa.apoios);
  const abrigos: { r: Ret; topo: number; a: Acabamento }[] = [];
  const trechosDivisa: { de: Ponto; ate: Ponto; h: number }[] = [];
  const f0 = escolherFrente(tipo, mo.epoca, r);
  const duro = escolher(r, [PISO_GARAGEM, acabamento('bloquete'), acabamento('lajota'), acabamento('cimentado'), acabamento('petitPave'), acabamento('pedraIrregular')]);
  const calcar = (q0: Ret, a: Acabamento): void => {
    if (q0.z1 - q0.z0 < 0.3 || q0.x1 - q0.x0 < 0.3) return;
    const quadros = tapete(q0, alturaPiso);
    caminhos.push({ r: q0, a, quadros });
  };
  if (quintal) {
    const todoCalcado = tipo !== 'madeira' && tipo !== 'obra' && chance(r, tipo === 'simples' ? 0.15 : 0.32);
    for (const { x0, x1, casa } of partes) {
      const h = entre(r, ...ALTURA_FRENTE[f0]);
      const zMeio = naLinha((x0 + x1) / 2);
      const w = x1 - x0;
      // onde o carro entra: na garagem, ou na vaga do quintal quando cabe um carro nele
      const naEntrada = entradas.find(([x]) => x > x0 + 1.7 && x < x1 - 1.7);
      let gx = casa.garagem?.x ?? null;
      const larg = casa.garagem?.larga ? 5 : 3;
      const espaco = zMeio - casa.frente.z;
      if (gx === null && w > 6 && (naEntrada || chance(r, 0.4))) gx = naEntrada ? naEntrada[0] : casa.entrada.x > (x0 + x1) / 2 ? x0 + 1.9 : x1 - 1.9;
      if (gx !== null) gx = Math.min(x1 - larg / 2 - 0.3, Math.max(x0 + larg / 2 + 0.3, gx));
      const carro = gx === null ? undefined : ([gx - larg / 2 - pa[0], gx + larg / 2 - pa[0]] as const);
      let ex = Math.min(x1 - 0.8, Math.max(x0 + 0.8, casa.entrada.x));
      if (gx !== null && Math.abs(ex - gx) < larg / 2 + 0.85) ex = gx + (ex >= gx ? 1 : -1) * (larg / 2 + 0.85);
      if (ex > x1 - 0.75 || ex < x0 + 0.75) ex = gx !== null ? gx + (ex > x1 - 0.75 ? -1 : 1) * (larg / 2 + 0.85) : (x0 + x1) / 2;
      const gente = ex > x0 + 0.7 && ex < x1 - 0.7 ? ([ex - 0.5 - pa[0], ex + 0.5 - pa[0]] as const) : undefined;
      const portao = mo.epoca > 0.45 && f0 !== 'cerca' ? escolher(r, ['ripado', 'lambril', 'chapa', 'ripado'] as const) : escolher(r, ['tubos', 'tubos', 'ripado', 'chapa'] as const);
      const sem = Math.floor(r() * 1e9);
      const linha = linhaDe([x0, naLinha(x0)], [x1, naLinha(x1)]);
      const mover = (v?: readonly [number, number]) => v && ([v[0] + pa[0] - x0, v[1] + pa[0] - x0] as const);
      // sorteio à parte: o que fica solto não muda o resto do lote
      const trecos = planejarTrecos({ f: f0, tipo, epoca: mo.epoca, carro: mover(carro), gente: mover(gente), linha, coladas: { esquerda: !!divisa.esquerda && x0 === pa[0], direita: !!divisa.direita && x1 === pb[0] }, espaco, chao }, sorteio(sem + 101));
      const padrao = chance(sorteio(sem + 307), 0.5) ? 'esquerda' : 'direita';
      frentes.push({ f: f0, h, ...(carro && { carro }), ...(gente && { gente }), portao, padrao, x0, x1, sem, casa, linha, trecos });
      const corpos = corposDosTrecos(trecos);
      const fecho = f0 === 'aberta' ? [] : corposDoFecho(f0, h, padrao, { linha, carro: mover(carro), gente: mover(gente), chao });
      for (const k of [...fecho, ...corpos.caixas]) solidos.push({ contorno: retangulo(k.x0, k.x1, k.z0, k.z1).map(([u, v]): Ponto => mapa(...linha.em(u, v))), base: k.y0, topo: k.y1 });
      for (const k of corpos.quadros) apoios.push(k.map(([u, y, v]): P3 => { const [a, b] = linha.em(u, v); return [a, y, b]; }));

      const zf = (x: number) => naLinha(x) - 0.12;
      if (todoCalcado) calcar({ x0: x0 + 0.1, x1: x1 - 0.1, z0: casa.frente.z, z1: Math.min(zf(x0), zf(x1)) }, duro);
      else {
        if (gx !== null) {
          const boca = casa.garagem?.z ?? Math.max(casa.frente.z, zMeio - 5.2);
          if (casa.garagem && chance(r, 0.35)) for (const s of [-1, 1]) calcar({ x0: gx + s * 0.75 - 0.32, x1: gx + s * 0.75 + 0.32, z0: boca, z1: zf(gx) }, CONCRETO);
          else calcar({ x0: gx - larg / 2 + 0.1, x1: gx + larg / 2 - 0.1, z0: boca, z1: zf(gx) }, duro);
        }
        if (gente && zf(ex) - casa.entrada.z > 0.5) calcar({ x0: ex - 0.5, x1: ex + 0.5, z0: casa.entrada.z, z1: zf(ex) }, duro);
      }
      // carro ou cobertura no quintal
      if (gx !== null && !casa.garagem && espaco > 5.1 && tipo !== 'obra') {
        const vaga: Ret = { x0: gx - 1.35, x1: gx + 1.35, z0: zMeio - 5.3, z1: zMeio - 0.5 };
        if (chance(r, 0.4)) abrigos.push({ r: vaga, topo: Math.max(chao(gx, vaga.z0), chao(gx, vaga.z1)) + 2.35, a: chance(r, 0.5) ? FIBROCIMENTO : acabamento('enrolar', '#c3c7c8', { sujeira: 0.3 }) });
        // onde a escada da porta avança pela vaga não fica carro
        const semEscada = Math.abs(gx - casa.entrada.x) > 1.8 || vaga.z0 > casa.entrada.z;
        if (chance(r, 0.55) && semEscada) guardar(gx, (vaga.z0 + vaga.z1) / 2, alturaPiso, Math.floor(r() * 1e9), chance(r, 0.3));
      } else if (gx !== null && casa.garagem && espaco > 5.4 && chance(r, 0.22)) guardar(gx, casa.frente.z + 2.7, alturaPiso, Math.floor(r() * 1e9), false);

    }
    // divisas: do fecho até o fundo, onde não houver outra casa nem rua
    if (f0 !== 'aberta' || chance(r, 0.4)) {
      const zFundo = cx.z0 - 1.3;
      const h = entre(r, 1.6, 2.0);
      const livre = (x: number, z: number) => !l.ocupado(...mapa(x, z)) && borda(x, z) > 0.5;
      const corrida = (de: Ponto, ate: Ponto): void => {
        const k = Math.max(1, Math.round(Math.hypot(ate[0] - de[0], ate[1] - de[1]) / 3));
        const em = (t: number): Ponto => [de[0] + (ate[0] - de[0]) * t, de[1] + (ate[1] - de[1]) * t];
        for (let i = 0; i < k; i++) {
          const [u, v] = [em(i / k), em((i + 1) / k)];
          if ([u, v, em((i + 0.5) / k)].every(([x, z]) => livre(x, z))) trechosDivisa.push({ de: u, ate: v, h });
        }
      };
      // na divisa colada o muro começa na frente da casa e fica todo do lado de cá
      const zCasa = Math.max(...partes.map((q) => q.casa.frente.z));
      const [ea, eb] = [divisa.esquerda ? pa[0] + 0.08 : pa[0], divisa.direita ? pb[0] - 0.08 : pb[0]];
      corrida([ea, divisa.esquerda ? zCasa : zFundo], [ea, naLinha(pa[0]) - 0.2]);
      // do lado direito só quando não há vizinho perto: o muro da esquerda dele já serve aos dois
      if (![2.2, 4].some((k) => [0.3, 0.7].some((t) => l.ocupado(...mapa(pb[0] + k, cx.z0 * t))))) corrida([eb, naLinha(pb[0]) - 0.2], [eb, divisa.direita ? zCasa : zFundo]);
      if (!divisa.fundo) corrida([eb, zFundo], [ea, zFundo]);
      for (const t of trechosDivisa) {
        const [y0, y1] = [chao(...t.de), chao(...t.ate)];
        const k = Math.hypot(t.ate[0] - t.de[0], t.ate[1] - t.de[1]);
        const [nx, nz] = [-(t.ate[1] - t.de[1]) / k, (t.ate[0] - t.de[0]) / k];
        const e = 0.07;
        solidos.push({ contorno: ([[t.de[0] + nx * e, t.de[1] + nz * e], [t.ate[0] + nx * e, t.ate[1] + nz * e], [t.ate[0] - nx * e, t.ate[1] - nz * e], [t.de[0] - nx * e, t.de[1] - nz * e]] as Ponto[]).map(([u, v]): Ponto => mapa(u, v)), base: Math.min(y0, y1) - 0.4, topo: Math.max(y0, y1) + t.h });
      }
    }
    for (const g of abrigos) for (const px of [g.r.x0 + 0.06, g.r.x1 - 0.06]) for (const pz of [g.r.z0 + 0.06, g.r.z1 - 0.06]) solidos.push({ contorno: noMapa({ x0: px - 0.05, x1: px + 0.05, z0: pz - 0.05, z1: pz + 0.05 }), base: chao(px, pz) - 0.2, topo: g.topo });
  }
  for (const k of [...[...caminhos, ...partes.flatMap((p) => p.casa.pisos)].flatMap((c0) => c0.quadros), ...apoios]) pisos.push(k.map(([x, y, z]): P3 => { const [u, v] = mapa(x, z); return [u, y, v]; }));

  const desenhar = (m: Malha): void => m.em(q, () => m.com({ semente: (mo.parede * 18 + mo.acabado) / 324 }, () => {
    m.marcar('casa');
    for (const p of partes) p.casa.desenhar(m);
    m.marcar('quintal');
    m.com({ classe: m.simples ? 'longe' : 'chao' }, () => {
      for (const c0 of [...caminhos, ...partes.flatMap((p) => p.casa.pisos)]) for (const k of c0.quadros) m.face(k, c0.a);
    });
    for (const g of abrigos) abrigo(m, g.r, chao, g.topo, g.a, partes[0]!.casa.p.ferro);
    const divisa = partes[0]!.casa.idade < 0.12 ? { ...partes[0]!.casa.p.detalhe, sujeira: 0.25 } : partes[0]!.casa.p.cru;
    m.marcar('muro');
    for (const t of trechosDivisa) {
      const [y0, y1] = [chao(...t.de), chao(...t.ate)];
      const topo = Math.max(y0, y1) + t.h;
      m.com({ solo: (y0 + y1) / 2 }, () => m.entre(t.de, t.ate, (k) => m.caixa(0, k, Math.min(y0, y1) - 0.4, topo, -0.07, 0.07, divisa, 'ftedc', { topo })));
    }
    for (const g of frentes) {
      const { p, idade } = g.casa;
      const deslocar = g.x0 - pa[0];
      const rs = sorteio(g.sem);
      const { pilarete: solto, lixeira: cesto, motor: eletrico, monte: terra, pilha: tijolos, arvore } = g.trecos;
      m.entre(g.linha.comeco, g.linha.fim, (w) => {
        const alt = (a0: number) => chao(g.x0 + ((g.x1 - g.x0) * a0) / w, naLinha(g.x0 + ((g.x1 - g.x0) * a0) / w) - 0.2);
        const mover = (v?: readonly [number, number]) => v && ([v[0] - deslocar, v[1] - deslocar] as const);
        const [carro, gente] = [mover(g.carro), mover(g.gente)];
        if (g.f === 'tapume') tapume(m, w, alt, gente && (gente[0] + gente[1]) / 2, rs);
        else if (g.f !== 'aberta') {
          if (m.simples) {
            const n = Math.abs(alt(0) - alt(w)) > 0.4 ? 2 : 1;
            const cor = g.f === 'tijolo' ? TIJOLO : g.f === 'pedra' ? CONCRETO : g.f === 'cerca' ? p.detalhe : p.parede;
            for (let i = 0; i < n; i++) m.caixa((w * i) / n, (w * (i + 1)) / n, Math.min(alt((w * i) / n), alt((w * (i + 1)) / n)) - 0.3, (alt((w * i) / n) + alt((w * (i + 1)) / n)) / 2 + topoFrente(g.f, g.h) * 0.9, -0.16, 0, cor, 'ftc');
          } else {
            m.com({ semente: m.semente + 0.31 }, () => fechar(m, { tipo: g.f as TipoFrente, largura: w, chao: alt, quintal: -Infinity, altura: g.h, ...(carro && { carro }), ...(gente && { gente }), portao: g.portao, padrao: g.padrao }, p, rs));
          }
        }
        if (m.simples) return;
        if (eletrico) motor(m, eletrico);
        if (solto) {
          pilarete(m, solto, p.detalhe);
          interfone(m, solto.x0 + 0.12, solto.y0 + 0.3, 0);
        }
        if (cesto) lixeira(m, ...cesto, p.ferro);
        if (terra) monte(m, terra.forma, terra.a);
        if (tijolos) pilha(m, tijolos, TIJOLO);
        m.calado(() => {
          // o verde: moita encostada no muro e na casa, gramado com capim onde ninguém cuida
          const livre = (x: number) => ![carro, gente].some((v) => v && x > v[0] - 0.45 && x < v[1] + 0.45);
          const espaco = naLinha((g.x0 + g.x1) / 2) - g.casa.frente.z;
          const calcado = caminhos.some((c0) => c0.r.x1 - c0.r.x0 > w * 0.8);
          if (tipo === 'obra') {
            for (let i = 0; i < 14; i++) capim(m, entre(rs, 0.4, w - 0.4), alt(w / 2), -entre(rs, 0.4, Math.max(0.8, espaco - 0.4)), entre(rs, 0.25, 0.6), rs);
            return;
          }
          if (!calcado) {
            const sebe = g.f !== 'muroAlto' && chance(rs, idade < 0.35 ? 0.2 : 0.08);
            const n = Math.round(w * (idade < 0.35 ? 0.5 : 0.35));
            for (let i = 0; i < n; i++) {
              const x = (w * (i + 0.5)) / n;
              if (!livre(x)) continue;
              const juntoDaCasa = espaco > 2.2 && i % 2 === 0;
              const z = juntoDaCasa ? -espaco + entre(rs, 0.4, 0.6) : -entre(rs, 0.5, 0.85);
              const y = chao(g.x0 + x, naLinha(g.x0 + x) + z);
              if (sebe && !juntoDaCasa) cercaViva(m, x - w / n / 2 + 0.1, x + w / n / 2 - 0.1, y, -0.3, 0.8, 0.45, rs);
              else moita(m, x, y, z, entre(rs, 0.3, 0.5), entre(rs, 0.45, 1.0), escolher(rs, ['larga', 'miuda', 'canteiro', 'samambaia', 'canteiro'] as const), rs, 6);
            }
            if (idade > 0.3) for (let i = 0; i < 6; i++) { const x = entre(rs, 0.3, w - 0.3); const z = -entre(rs, 0.3, Math.max(0.6, espaco - 0.4)); if (livre(x)) capim(m, x, chao(g.x0 + x, naLinha(g.x0 + x) + z), z, entre(rs, 0.12, 0.3), rs); }
          }
          if (arvore) plantar(m, arvore.especie, ...arvore.pe, arvore.porte, rs);
        });
      });
    }
  }));
  // no portão de gente; sem fecho, em frente à porta. Sempre um passo para fora da divisa
  const gente = frentes[0]?.gente;
  const px = gente ? (gente[0] + gente[1]) / 2 + pa[0] : partes[0]!.casa.entrada.x;
  const porta = mapa(px, (quintal ? naLinha(px) + 0.2 : Math.max(0, borda(px, 0))) + 0.6);
  return { tipo, modelo: mo, solidos, pisos, carros, porta, desenhar };
}
