import type { Sentido } from './sentidos';
import type { TipoCoisa } from './tipos';

export interface Receita {
  nome: string;
  /** Em quantas partes ela se conta: ovos na bandeja, fatias, copos. */
  partes: number;
  parte: string;
  /** Até onde aguenta sem estragar, em m/s²: curva, freada (ou arrancada) e solavanco. */
  curva: number;
  freada: number;
  pulo: number;
  /** Quanto se perde por segundo no dobro do limite, de 0 a 1. */
  pressa: number;
  /** Quanto se perde por m/s de batida. */
  pancada: number;
  quilos: number;
}

/** Na boa, uma esquina puxa uns 2 m/s² e uma freada normal também. Tudo aqui aguenta isso. */
export const RECEITAS: Record<TipoCoisa, Receita> = {
  ovos: { nome: 'Bandeja de ovos', partes: 30, parte: 'ovos', curva: 3.4, freada: 3.6, pulo: 6.5, pressa: 0.55, pancada: 0.3, quilos: 2 },
  bolo: { nome: 'Bolo de três andares', partes: 40, parte: 'fatias', curva: 3, freada: 3.2, pulo: 6, pressa: 0.5, pancada: 0.4, quilos: 6 },
  panela: { nome: 'Panela de feijão', partes: 20, parte: 'conchas', curva: 2.8, freada: 2.8, pulo: 7, pressa: 0.35, pancada: 0.25, quilos: 9 },
  louca: { nome: 'Caixa de louça da vó', partes: 24, parte: 'pratos', curva: 3.6, freada: 3.8, pulo: 5.5, pressa: 0.6, pancada: 0.45, quilos: 14 },
  farinha: { nome: 'Sacos de farinha', partes: 10, parte: 'sacos', curva: 4.6, freada: 4.6, pulo: 9, pressa: 0.35, pancada: 0.15, quilos: 380 },
  planta: { nome: 'Muda de araucária', partes: 6, parte: 'galhos', curva: 4, freada: 4, pulo: 7.5, pressa: 0.4, pancada: 0.3, quilos: 8 },
  aquario: { nome: 'Aquário com peixe', partes: 30, parte: 'litros', curva: 2.7, freada: 2.7, pulo: 6, pressa: 0.4, pancada: 0.5, quilos: 34 },
  gaita: { nome: 'Gaita de oito baixos', partes: 8, parte: 'baixos', curva: 4.2, freada: 4.2, pulo: 8, pressa: 0.35, pancada: 0.35, quilos: 7 },
  pinhao: { nome: 'Saco de pinhão aberto', partes: 50, parte: 'punhados', curva: 3.2, freada: 3.4, pulo: 7, pressa: 0.45, pancada: 0.2, quilos: 12 },
  televisao: { nome: 'Televisão de tubo', partes: 4, parte: 'canais', curva: 4, freada: 4, pulo: 7, pressa: 0.5, pancada: 0.5, quilos: 28 },
  documento: { nome: 'Envelope', partes: 1, parte: 'envelope', curva: 99, freada: 99, pulo: 99, pressa: 0, pancada: 0, quilos: 0 },
  compras: { nome: 'Compras do mês', partes: 12, parte: 'sacolas', curva: 4, freada: 4, pulo: 8, pressa: 0.35, pancada: 0.2, quilos: 22 },
  maionese: { nome: 'Travessa de maionese', partes: 16, parte: 'porções', curva: 3.2, freada: 3.4, pulo: 6.5, pressa: 0.45, pancada: 0.35, quilos: 4 },
  marmita: { nome: 'Marmitas do Ivo', partes: 3, parte: 'marmitas', curva: 3.4, freada: 3.6, pulo: 7, pressa: 0.45, pancada: 0.3, quilos: 3 },
};

/** Quanto sobra da coisa depois de `dt` segundos sentindo isto. */
export function gastar(tipo: TipoCoisa, vale: number, s: Sentido, dt: number): number {
  const r = RECEITAS[tipo];
  const passou = (v: number, limite: number) => Math.max(0, Math.abs(v) / limite - 1);
  const e = passou(s.curva, r.curva) + passou(s.freada, r.freada) + passou(s.pulo, r.pulo);
  return Math.max(0, vale - r.pressa * e * dt);
}

export const bater = (tipo: TipoCoisa, vale: number, velocidade: number): number => Math.max(0, vale - RECEITAS[tipo].pancada * Math.max(0, velocidade - 0.25));

/** Partes inteiras que sobraram. Só conta a perda quando uma parte inteira se foi. */
export const contar = (tipo: TipoCoisa, vale: number): number => Math.ceil(vale * RECEITAS[tipo].partes - 1e-6);
