import { limitar } from '../fisica/matematica';
import { malandro, type Pressoes } from './posses';

/** O preço que está no totem, por litro. */
export const PRECO_LITRO = 6.19;
/** Valores redondos da bomba, em reais. */
export const VALORES = [20, 50, 100] as const;
export type Pedido = number | 'completar';

/** Cinco litros num galão, com o vasilhame: ir buscar a pé ou pagar quem traz. */
export const GALAO = { litros: 5, preco: 45 } as const;
export const MOTOBOY = { litros: 5, preco: 65 } as const;

/** Faixa que o calibrador aceita, em libras. */
export const LIBRAS = { min: 15, max: 45 } as const;
/** Abaixo desta parte da pressão certa, o pneu está murcho: aparece na luz e na lataria baixa. */
export const MURCHO = 0.75;

/** Libras por minuto que cada pneu perde rodando; o malandro perde mais. */
const VAZA = [0.16, 0.24, 0.12, 0.2] as const;
const VAZA_MALANDRO = 0.55;
/** Vazio de tudo ele não fica: o aro segura. */
const PISO = 8;

/** Litros e libras por segundo que entram. Um tanque grande enche mais depressa, para ninguém esperar demais. */
const VAZAO = 4;
const MAXIMO_DE_ESPERA = 5;
const SOPRO = 9;

/** A que distância (m) da marca o meio do carro parado, ou quem está a pé, alcança a bomba. */
const ALCANCE = { carro: 3.4, aPe: 3.6 } as const;

interface Lugar {
  x: number;
  z: number;
}

/** A parada em que este carro está; com alguém a pé, ele também tem que estar ali. */
export function paradaDe<P extends Lugar>(paradas: Iterable<P>, carro: Lugar, aPe: Lugar | null = null): P | null {
  let [melhor, menor]: [P | null, number] = [null, ALCANCE.carro];
  for (const p of paradas) {
    const d = Math.hypot(p.x - carro.x, p.z - carro.z);
    if (d >= menor || (aPe && Math.hypot(p.x - aPe.x, p.z - aPe.z) > ALCANCE.aPe)) continue;
    [melhor, menor] = [p, d];
  }
  return melhor;
}

/** O mais perto, e a quantos metros. */
export function maisPerto<P extends Lugar>(paradas: Iterable<P>, de: Lugar): { parada: P; distancia: number } | null {
  let melhor: { parada: P; distancia: number } | null = null;
  for (const parada of paradas) {
    const distancia = Math.hypot(parada.x - de.x, parada.z - de.z);
    if (!melhor || distancia < melhor.distancia) melhor = { parada, distancia };
  }
  return melhor;
}

export const custo = (litros: number): number => Math.round(litros * PRECO_LITRO * 100) / 100;

/** Litros que entram: o que o dinheiro paga, até onde cabe. */
export const litrosDe = (p: Pedido, cabe: number): number => (p === 'completar' ? cabe : Math.min(cabe, p / PRECO_LITRO));

/** Uma ida à bomba: enche aos poucos e para no pedido, no tanque cheio ou quando soltam o gatilho. */
export class Abastecimento {
  posto = 0;
  readonly total: number;
  /** O pedido chega até a boca do tanque. */
  readonly enche: boolean;

  constructor(pedido: Pedido, cabe: number) {
    this.total = Math.max(0, litrosDe(pedido, cabe));
    this.enche = this.total >= cabe - 0.01;
  }

  get pronto(): boolean {
    return this.posto >= this.total;
  }

  get valor(): number {
    return custo(this.posto);
  }

  /** Litros que entraram agora. */
  passo(dt: number): number {
    const q = Math.min(this.total - this.posto, Math.max(VAZAO, this.total / MAXIMO_DE_ESPERA) * dt);
    this.posto = this.total - this.posto - q < 1e-9 ? this.total : this.posto + q;
    return q;
  }
}

/** Sopra ou esvazia um pneu por vez até as libras escolhidas para a frente e para trás. Verdadeiro quando os quatro estão certos. */
export function calibrar(pressao: Pressoes, [frente, tras]: readonly [number, number], dt: number): boolean {
  let folego = SOPRO * dt;
  for (let i = 0; i < 4; i++) {
    const alvo = limitar(i < 2 ? frente : tras, LIBRAS.min, LIBRAS.max);
    const falta = alvo - pressao[i]!;
    if (Math.abs(falta) > folego) {
      pressao[i] = pressao[i]! + Math.sign(falta) * folego;
      return false;
    }
    folego -= Math.abs(falta);
    pressao[i] = alvo;
  }
  return true;
}

/** O ar que se perde rodando por `minutos`. */
export function vazar(pressao: Pressoes, id: string, minutos: number): void {
  const fraco = malandro(id);
  for (let i = 0; i < 4; i++) pressao[i] = Math.min(pressao[i]!, Math.max(PISO, pressao[i]! - (i === fraco ? VAZA_MALANDRO : VAZA[i]!) * minutos));
}

/** O mais baixo dos quatro, em relação à pressão certa. */
export const maisMurcho = (pressao: Pressoes, certa: Pressoes): number => Math.min(...pressao.map((p, i) => p / certa[i]!));

const FALAS = {
  chegou: ['Opa! Quanto vai hoje?', 'Encosta aí, daí. É o de sempre ou o que dá?', 'Boa! Lavo o vidro ou tá bom com o borrão?', 'Fala, piá. Tem cafezinho ali dentro. Frio, mas tem.', 'Bah, esse aí bebe, hein? Vai quanto?'],
  seco: ['Chegou no cheiro, hein? Mais um metro e vinha no colo.', 'Capaz! Veio na fé e no embalo?', 'Esse ponteiro já tava embaixo do zero, daí.'],
  pouco: ['Vintão? Então não pisa, conversa com ele.', 'Pronto. O carro agradeceu, mas baixinho.', 'Dá pra ir até ali e pensar na vida.'],
  medio: ['Cinquentão! Já dá pra errar o caminho uma vez.', 'Feito. Teu limpador tá pedindo aposentadoria, hein.', 'Pronto. Na descida alivia o pé, que rende.'],
  muito: ['Aí sim! Até a bomba se emocionou.', 'Cem conto! Vai pra praia ou é só no mercado?', 'Pronto, patrão. Quer que chame de doutor?'],
  completou: ['Tanque cheio, bolso vazio. É a lei da física.', 'Até a boca! Cuidado na lombada que derrama.', 'Completou? Deixa eu tirar uma foto, faz tempo que não vejo.'],
  parou: ['Deu? Então tá, dedo leve também é virtude.', 'Paramos aqui. O troco é a amizade.'],
  cheio: ['Mais que isso, só se for no balde.', 'Tá cheio, homem! Quer levar no bolso?'],
  fiado: ['Anoto no caderninho. A letra é feia, mas a memória é boa.', 'Fica pendurado. O prego já tá torto de tanto nome.', 'Paga depois, daí. Esse carro eu conheço de longe.'],
  ar: ['O ar é de graça. O joelho no chão é por tua conta.', 'A libra certa tá na porta do carro. Ninguém nunca leu.', 'Pneu murcho é igual visita: vai ficando.'],
  calibrou: ['Agora sim, redondo de novo!', 'Pneu em dia. Até o volante endireitou.', 'Prontinho. Sente como ele anda faceiro.'],
  quicando: ['Desse jeito ele quica igual bola, hein.', 'Tá duro que nem pão de ontem. Você que sabe.'],
} as const;
export type Ocasiao = keyof typeof FALAS;

export const todasAsFalas = (): readonly string[] => Object.values(FALAS).flat();

/** Uma frase curta do frentista, nunca a mesma de agora há pouco. `sorte` vai de 0 a 1. */
export function fala(ocasiao: Ocasiao, sorte: number, antes = ''): string {
  const outras = FALAS[ocasiao].filter((f) => f !== antes);
  return outras[Math.min(outras.length - 1, Math.floor(sorte * outras.length))]!;
}

/** O que ele diz de quanto entrou. */
export function ocasiaoDe({ enche, pronto, valor, total }: Abastecimento): Ocasiao {
  if (total < 0.3) return 'cheio';
  if (!pronto) return 'parou';
  if (enche) return 'completou';
  return valor < 35 ? 'pouco' : valor < 80 ? 'medio' : 'muito';
}
