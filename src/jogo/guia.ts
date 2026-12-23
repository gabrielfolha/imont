import type { FichaCarro } from '../carros';
import type { Marcha } from '../fisica/trem';
import type { Missao } from '../mapa/missoes';
import { ANGULO_ACEITO, type Encaixe, centralizar } from './avaliacao';
import type { Manobra } from './manobra';

export type Icone = 'frente' | 're' | 'reDireita' | 'reEsquerda' | 'pare' | 'mao';

/** O que o jogador deve fazer agora. */
export interface Instrucao {
  /** De 1 a `total`. */
  etapa: number;
  total: number;
  texto: string;
  /** Detalhe em uma linha: quanto falta, qual tecla. */
  nota: string;
  icone: Icone;
}

/** Tudo que a guia olha. Ela não guarda memória: se o jogador errar, a próxima dica já parte de onde ele está. */
export interface Situacao {
  missao: Missao;
  ficha: FichaCarro;
  manobra: Manobra;
  /** Onde o carro está e para onde aponta, nas medidas da via da manobra. */
  x: number;
  z: number;
  rumo: number;
  velocidade: number;
  marcha: Marcha;
  /** A ré só entra pela tecla R: tudo, menos o automático com os pedais como em jogo. */
  manual: boolean;
  /** Volante e pedais no trackpad. */
  dedo: boolean;
  encaixe: Encaixe;
  parada: number | null;
  certo: boolean;
  /** A seta para o lado da vaga ainda não foi ligada. */
  faltaSeta: boolean;
}

const GRAU = 180 / Math.PI;
const metros = (m: number): string => (m >= 10 ? `${Math.round(m)} m` : `${(Math.round(m * 2) / 2).toString().replace('.', ',')} m`);
const cm = (v: number): string => (v >= 97 ? metros(v / 100) : `${Math.max(5, Math.round(v / 5) * 5)} cm`);

const RE = { automatico: 'Tecla R, ou solte tudo e aperte S', manual: 'Tecla R' };

/** O que ainda falta para o carro caber na vaga, do mais grave ao mais leve. */
export function faltas(m: Missao, e: Encaixe): string[] {
  const { frente, tras, esquerda, direita } = e.sobra;
  const saida: string[] = [];
  if (tras < -3) saida.push(`Avance ${cm(-tras)}`);
  if (frente < -3) saida.push(`Volte ${cm(-frente)}`);
  if (esquerda < -3) saida.push(m.guia ? `Mais ${cm(-esquerda)} para o meio-fio` : `Chegue ${cm(-esquerda)} para a direita`);
  if (direita < -3) saida.push(m.guia ? 'Saia de cima da calçada' : `Chegue ${cm(-direita)} para a esquerda`);
  if (e.angulo > ANGULO_ACEITO) saida.push(`Torto ${Math.round(e.angulo)}°: bico para a ${e.torto > 0 ? 'direita' : 'esquerda'}`);
  return saida;
}

/** Já vale, mas dá para caprichar. */
export function capricho(m: Missao, e: Encaixe): string {
  if (e.guia !== null && e.guia > 25) return `Para 3 estrelas: mais ${cm(e.guia - 18)} para o meio-fio`;
  if (e.angulo > 1.5) return `Para 3 estrelas: endireite ${e.angulo.toFixed(0)}°`;
  if (centralizar(m, e)) return `Para 3 estrelas: ${e.sobra.frente > e.sobra.tras ? 'avance' : 'volte'} ${cm(e.desvio / 2)}`;
  return 'Está ótimo assim';
}

/** Palavras do lado da vaga e do lado de fora: o mesmo texto serve à vaga da direita e à da esquerda. */
const lados = (s: Situacao) =>
  s.manobra.via.lado === 1
    ? { dela: 'direita', fora: 'esquerda', teclaDela: 'D', teclaFora: 'A', teclaSeta: 'ponto (.)', reDela: 'reDireita', reFora: 'reEsquerda' } as const
    : { dela: 'esquerda', fora: 'direita', teclaDela: 'A', teclaFora: 'D', teclaSeta: 'vírgula (,)', reDela: 'reEsquerda', reFora: 'reDireita' } as const;

const girar = (s: Situacao, lado: string, tecla: string) => (s.dedo ? `Deslize o dedo para a ${lado}` : `Segure ${tecla}`);

export function instruir(s: Situacao): Instrucao {
  const espera = s.missao.parada ? aFaixa(s) : null;
  const antes = s.missao.parada ? 2 : 0;
  const i = espera ?? (s.certo ? fim(s) : aVaga(s));
  return { ...i, etapa: i.etapa + (espera ? 0 : antes), total: 4 + antes };
}

type Passo = Omit<Instrucao, 'total'>;

function aVaga(s: Situacao): Passo {
  switch (s.missao.entrada) {
    case 'reta': return reta(s);
    case 'paralela': return paralela(s);
    default: return livre(s);
  }
}

/** Faixa amarela no meio da ladeira: parar, esperar e sair sem voltar. */
function aFaixa(s: Situacao): Passo | null {
  const { vaga, segundos } = s.missao.parada!;
  const { z0, z1 } = s.manobra.via.extensao(vaga);
  if (s.parada === null) return null;
  if (s.parada < 1) {
    if (s.parada > 0) return { etapa: 1, icone: 'pare', texto: `Segure parado: ${Math.ceil((1 - s.parada) * segundos)}`, nota: 'Mantenha o pé no freio ou puxe o freio de mão' };
    const falta = (z0 + z1) / 2 - s.z;
    if (falta < -1) return { etapa: 1, icone: 're', texto: 'Passou da faixa amarela: volte de ré', nota: 'O carro inteiro tem de ficar dentro dela' };
    return { etapa: 1, icone: falta < 1 ? 'pare' : 'frente', texto: 'Suba e pare dentro da faixa amarela', nota: falta < 1 ? 'Pare agora' : `Faltam ${metros(falta)}` };
  }
  if (s.z > z1 - 0.6) return null;
  return { etapa: 2, icone: 'frente', texto: 'Saia sem deixar o carro voltar', nota: `Com o freio de mão puxado, acelere${s.dedo ? '' : ' com W'} e só então solte: Espaço` };
}

const naVaga = (s: Situacao): Passo => {
  const lista = faltas(s.missao, s.encaixe);
  const icone: Icone = s.encaixe.sobra.tras < -3 ? 'frente' : s.encaixe.sobra.frente < -3 ? 're' : 'pare';
  return { etapa: 3, icone, texto: lista[0] ?? 'Pare o carro', nota: lista.slice(1).join('. ') || 'As linhas em vermelho mostram por onde o carro sai da vaga' };
};

const fim = (s: Situacao): Passo => ({ etapa: 4, icone: 'mao', texto: 'Na vaga! Puxe o freio de mão: Espaço', nota: capricho(s.missao, s.encaixe) });

/** Primeira parte das duas entradas: ir até o ponto de parada. Nulo quando já é hora da ré. */
function atePare(s: Situacao, onde: string): Passo | null {
  const { pare } = s.manobra;
  const falta = pare.z - s.z;
  if (s.marcha === 'R' && falta > -1.6) return falta > 2.5 ? { etapa: 1, icone: 'frente', texto: 'Ainda não: vá mais para a frente', nota: `${onde}. Faltam ${metros(falta)}` } : null;
  if (falta > 0.7) {
    const deLado = s.x - pare.x;
    const nota = deLado > 0.9 ? `Chegue mais para a ${lados(s).dela}, perto da vaga` : deLado < -0.5 ? 'Afaste-se um pouco da vaga' : `Faltam ${metros(falta)}${s.faltaSeta && falta < 12 ? `. Dê seta: tecla ${lados(s).teclaSeta}` : ''}`;
    return { etapa: 1, icone: 'frente', texto: onde, nota };
  }
  if (falta < -1.6) return { etapa: 1, icone: 're', texto: `Passou do ponto: volte reto ${metros(-falta)}`, nota: 'Volante reto' };
  return null;
}

/** Já no ponto de parada: engatar a ré e virar todo para o lado da vaga. */
function comecarRe(s: Situacao): Passo {
  if (s.marcha !== 'R') return { etapa: 2, icone: 're', texto: 'Pare e engate a ré', nota: s.manual ? RE.manual : RE.automatico };
  const l = lados(s);
  return { etapa: 2, icone: l.reDela, texto: `Dê ré com o volante todo para a ${l.dela}`, nota: `${girar(s, l.dela, l.teclaDela)} e vá devagar` };
}

/** Sem receita de manobra (sair da vaga, entrar de frente): aponta o lugar e depois acerta o encaixe. */
function livre(s: Situacao): Passo {
  if (s.encaixe.perto) return naVaga(s);
  const falta = Math.hypot(s.x, s.z);
  const aFrente = -(s.x * Math.sin(s.rumo) + s.z * Math.cos(s.rumo)) > 0;
  return { etapa: falta > 6 ? 1 : 2, icone: aFrente ? 'frente' : 're', texto: s.missao.instrucao, nota: `Faltam ${metros(falta)}` };
}

function paralela(s: Situacao): Passo {
  const { encaixe: e, manobra: m, missao } = s;
  const l = lados(s);
  const a = s.rumo * GRAU;
  const naRua = s.x > m.borda - 0.1;
  if (naRua && Math.abs(a) < 9) return atePare(s, missao.referencia === 'vaga' ? 'Passe um pouco da vaga e pare' : `Siga e pare ao lado do ${missao.referencia}`) ?? comecarRe(s);
  if (a <= -9) return { etapa: naRua ? 1 : 3, icone: 'pare', texto: `O bico está virado para a ${missao.guia ? 'calçada' : l.dela}`, nota: 'Endireite o carro com a rua' };
  if (e.perto && (a < m.sobra * GRAU + 1.5 || e.sobra.tras < 12)) {
    if (a >= ANGULO_ACEITO && e.sobra.frente > 25) return { etapa: 3, icone: 'frente', texto: `Vá para a frente com o volante para a ${l.dela}`, nota: `Falta endireitar ${Math.round(a)}°` };
    return naVaga(s);
  }
  // quanto o eixo de trás ainda precisa entrar antes de desvirar
  const eixo = s.x - (Math.sin(s.rumo) * s.ficha.entreEixos) / 2;
  const eixoCerto = m.fim.x + m.raio * (2 * Math.cos(m.sobra) - 1 - Math.cos(s.rumo));
  if (eixo - eixoCerto > 0.08) {
    if (a < m.angulo * GRAU - 5) return { etapa: 2, icone: l.reDela, texto: `Continue de ré, volante todo para a ${l.dela}`, nota: `Até o carro ficar a uns ${Math.round(m.angulo * GRAU)}° da rua. Agora: ${Math.round(a)}°` };
    return { etapa: 2, icone: 're', texto: 'Endireite o volante e siga de ré', nota: `Até a roda de trás chegar perto ${missao.guia ? 'do meio-fio' : 'da linha'}` };
  }
  return { etapa: 3, icone: l.reFora, texto: `Agora o volante todo para a ${l.fora}, ainda de ré`, nota: `${girar(s, l.fora, l.teclaFora)}. O bico entra na vaga` };
}

function reta(s: Situacao): Passo {
  const { encaixe: e, missao, manobra: m } = s;
  const l = lados(s);
  const a = s.rumo * GRAU;
  const giro = m.angulo * GRAU;
  if (Math.abs(a) < 9 && s.x > m.borda) return atePare(s, `Passe ${missao.referencia === 'vaga' ? 'da vaga' : `do ${missao.referencia}`} e pare`) ?? comecarRe(s);
  if (a <= -9) return { etapa: 1, icone: 'pare', texto: 'O bico está virado para o lado errado', nota: 'Endireite o carro com a rua' };
  if (a < giro - 10) return { etapa: 2, icone: l.reDela, texto: `Continue de ré, volante todo para a ${l.dela}`, nota: `Até ficar na linha da vaga. Faltam ${Math.round(giro - a)}°` };
  if (a > giro + 10) return { etapa: 3, icone: 'frente', texto: 'Girou demais: vá um pouco para a frente', nota: 'E endireite antes de entrar' };
  if (e.perto || e.sobra.tras < 60) return naVaga(s);
  return { etapa: 3, icone: 're', texto: 'Endireite o volante e entre devagar', nota: `Olhe os dois espelhos. Faltam ${metros(e.sobra.frente < 0 ? -e.sobra.frente / 100 : 0.5)}` };
}
