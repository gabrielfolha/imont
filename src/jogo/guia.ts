import type { FichaCarro } from '../carros';
import type { Marcha } from '../fisica/trem';
import type { Missao } from '../mapa/missoes';
import { ANGULO_ACEITO, type Encaixe } from './avaliacao';
import type { Manobra } from './manobra';

export type Icone = 'frente' | 're' | 'reDireita' | 'reEsquerda' | 'pare' | 'mao' | 'certo';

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
  x: number;
  z: number;
  /** Radianos. */
  rumo: number;
  velocidade: number;
  marcha: Marcha;
  manual: boolean;
  encaixe: Encaixe;
  parada: number | null;
  certo: boolean;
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
  if (m.id === 'baliza' && e.desvio > 50) return `Para 3 estrelas: ${e.sobra.frente > e.sobra.tras ? 'avance' : 'volte'} ${cm(e.desvio / 2)}`;
  return 'Está ótimo assim';
}

export function instruir(s: Situacao): Instrucao {
  const ladeira = s.missao.parada ? subida(s) : null;
  const antes = s.missao.parada ? 2 : 0;
  const i = ladeira ?? (s.missao.entrada === 'reta' ? reta(s) : paralela(s));
  return { ...i, etapa: i.etapa + (ladeira ? 0 : antes), total: 4 + antes };
}

type Passo = Omit<Instrucao, 'total'>;

/** Faixa amarela no meio da ladeira: parar, esperar e sair sem voltar. */
function subida(s: Situacao): Passo | null {
  const { vaga, segundos } = s.missao.parada!;
  if (s.parada === null) return null;
  if (s.parada < 1) {
    if (s.parada > 0) return { etapa: 1, icone: 'pare', texto: `Segure parado: ${Math.ceil((1 - s.parada) * segundos)}`, nota: 'Mantenha o pé no freio ou puxe o freio de mão' };
    const meio = (vaga.z0 + vaga.z1) / 2;
    if (s.z > meio + 1) return { etapa: 1, icone: 're', texto: 'Passou da faixa amarela: volte de ré', nota: 'O carro inteiro tem de ficar dentro dela' };
    const falta = meio - s.z;
    return { etapa: 1, icone: falta < 1 ? 'pare' : 'frente', texto: 'Suba e pare dentro da faixa amarela', nota: falta < 1 ? 'Pare agora' : `Faltam ${metros(falta)}` };
  }
  if (s.z > vaga.z1 - 0.6) return null;
  return { etapa: 2, icone: 'frente', texto: 'Saia sem deixar o carro voltar', nota: 'Segure Espaço, acelere com W e só então solte o Espaço' };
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
    const nota = deLado > 0.9 ? 'Chegue mais para a direita, perto dos carros parados' : deLado < -0.5 ? 'Afaste-se um pouco dos carros parados' : `Faltam ${metros(falta)}`;
    return { etapa: 1, icone: 'frente', texto: onde, nota };
  }
  if (falta < -1.6) return { etapa: 1, icone: 're', texto: `Passou do ponto: volte reto ${metros(-falta)}`, nota: 'Volante reto' };
  return null;
}

const engatar = (s: Situacao): Passo => ({ etapa: 2, icone: 're', texto: 'Pare e engate a ré', nota: s.manual ? RE.manual : RE.automatico });

function paralela(s: Situacao): Passo {
  const { encaixe: e, manobra: m, missao } = s;
  if (s.certo) return fim(s);
  const a = (s.rumo - missao.rumo) * GRAU;
  const naRua = s.x > missao.vaga.x1 - 0.1;
  const passar = missao.id === 'baliza' ? `Siga e pare ao lado do ${missao.referencia}` : 'Passe um pouco da vaga e pare';
  if (naRua && Math.abs(a) < 9) {
    const ida = atePare(s, passar);
    if (ida) return ida;
    if (s.marcha !== 'R') return engatar(s);
    return { etapa: 2, icone: 'reDireita', texto: 'Dê ré com o volante todo para a direita', nota: 'Segure D e vá devagar' };
  }
  if (a <= -9) return { etapa: naRua ? 1 : 3, icone: 'pare', texto: 'O bico está virado para a calçada', nota: 'Endireite o carro com a rua' };
  if (e.perto && (a < m.sobra * GRAU + 1.5 || e.sobra.tras < 12)) {
    if (a >= ANGULO_ACEITO && e.sobra.frente > 25) return { etapa: 3, icone: 'frente', texto: 'Vá para a frente com o volante para a direita', nota: `Falta endireitar ${Math.round(a)}°` };
    return naVaga(s);
  }
  // quanto o eixo de trás ainda precisa entrar antes de desvirar
  const eixo = s.x - (Math.sin(s.rumo) * s.ficha.entreEixos) / 2;
  const eixoCerto = m.fim.x + m.raio * (2 * Math.cos(m.sobra) - 1 - Math.cos(s.rumo));
  if (eixo - eixoCerto > 0.08) {
    if (a < m.angulo * GRAU - 5) return { etapa: 2, icone: 'reDireita', texto: 'Continue de ré, volante todo para a direita', nota: `Até o carro ficar a uns ${Math.round(m.angulo * GRAU)}° da rua. Agora: ${Math.round(a)}°` };
    return { etapa: 2, icone: 're', texto: 'Endireite o volante e siga de ré', nota: 'Até a roda de trás chegar perto do meio-fio' };
  }
  return { etapa: 3, icone: 'reEsquerda', texto: 'Agora o volante todo para a esquerda, ainda de ré', nota: 'Segure A. O bico entra na vaga' };
}

function reta(s: Situacao): Passo {
  const { encaixe: e, missao } = s;
  if (s.certo) return fim(s);
  const a = s.rumo * GRAU;
  if (Math.abs(a) < 9 && s.x > missao.vaga.x1 + 4) {
    const ida = atePare(s, `Passe do ${missao.referencia} e pare`);
    if (ida) return ida;
    if (s.marcha !== 'R') return engatar(s);
    return { etapa: 2, icone: 'reDireita', texto: 'Dê ré com o volante todo para a direita', nota: 'Segure D. A traseira vai para dentro do portão' };
  }
  if (a <= -9) return { etapa: 1, icone: 'pare', texto: 'O bico está virado para o lado errado', nota: 'Endireite o carro com a rua' };
  if (a < 80) return { etapa: 2, icone: 'reDireita', texto: 'Continue de ré, volante todo para a direita', nota: `Até ficar de frente para a rua. Faltam ${Math.round(90 - a)}°` };
  if (a > 100) return { etapa: 3, icone: 'frente', texto: 'Girou demais: vá um pouco para a frente', nota: 'E endireite antes de entrar' };
  if (e.perto || e.sobra.tras < 60) return naVaga(s);
  return { etapa: 3, icone: 're', texto: 'Endireite o volante e entre devagar', nota: `Cuide dos pilares nos dois espelhos. Faltam ${metros(e.sobra.frente < 0 ? -e.sobra.frente / 100 : 0.5)}` };
}
