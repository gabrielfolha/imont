import type { FichaCarro } from '../carros/tipos';
import { capacidadeDe } from '../fisica/tanque';
import { gravar, ler } from './ajustes';

/** Libras em cada pneu: frente esquerda, frente direita, trás esquerda, trás direita. */
export type Pressoes = [number, number, number, number];

/** O que sobrou num carro dele: litros no tanque e libras nos pneus. */
export interface Sobra {
  tanque: number;
  pressao: Pressoes;
}

type Medidas = Pick<FichaCarro, 'id' | 'tanque' | 'calibragem'>;

export const PARTE = 'imont.posses';
/** O que ele tem no bolso no primeiro dia, em reais. */
export const COMECO = 150;
/** Um carro que ele nunca usou: parte do tanque, que dá para ir ao trabalho e voltar, e da pressão certa, com um pneu mais baixo que os outros. */
const NOVO = { tanque: 0.7, pneus: 0.98, malandro: 0.84 };

const numero = (v: unknown, min: number, max: number): number | null => (typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null);
const objeto = (v: unknown): Record<string, unknown> => (typeof v === 'object' && v !== null ? (v as Record<string, unknown>) : {});

/** O pneu que sempre perde mais ar, em cada carro um. */
export const malandro = (id: string): number => [...id].reduce((s, c) => s + c.charCodeAt(0), 0) % 4;

export const calibragemDe = ({ calibragem: [f, t] = [32, 32] }: Pick<FichaCarro, 'calibragem'>): Pressoes => [f, f, t, t];

/** Quem está com o dinheiro. */
export interface Bolso {
  /** Em reais. Abaixo de zero é o que ele deve no posto. */
  dinheiro: number;
}

/** O bolso e os carros do personagem, que passam de uma partida para a outra. Ficam só neste navegador. */
export class Posses {
  /** Onde se paga e se recebe. Com a história aberta, é o caderno dela. */
  bolso: Bolso;
  private readonly carros = new Map<string, Sobra>();

  constructor(bruto: unknown = null, private readonly guarda: (v: unknown) => void = () => undefined) {
    const { dinheiro, carros } = objeto(bruto);
    this.bolso = { dinheiro: numero(dinheiro, -1e5, 1e7) ?? COMECO };
    for (const [id, c] of Object.entries(objeto(carros))) {
      const { tanque, pressao } = objeto(c);
      const litros = numero(tanque, 0, 1e3);
      const libras = Array.isArray(pressao) && pressao.length === 4 ? pressao.map((p) => numero(p, 1, 80)) : [];
      if (litros !== null && libras.length === 4 && libras.every((p) => p !== null)) this.carros.set(id, { tanque: litros, pressao: libras as Pressoes });
    }
  }

  static abrir(): Posses {
    return new Posses(ler(PARTE), (v) => gravar(PARTE, v));
  }

  get dinheiro(): number {
    return this.bolso.dinheiro;
  }

  set dinheiro(v: number) {
    this.bolso.dinheiro = v;
  }

  carro(f: Medidas): Sobra {
    const cabe = capacidadeDe(f);
    const g = this.carros.get(f.id);
    if (g) return { tanque: Math.min(cabe, g.tanque), pressao: [...g.pressao] };
    const fraco = malandro(f.id);
    return { tanque: NOVO.tanque * cabe, pressao: calibragemDe(f).map((p, i) => p * (i === fraco ? NOVO.malandro : NOVO.pneus)) as Pressoes };
  }

  usou(id: string, { tanque, pressao }: Sobra): void {
    this.carros.set(id, { tanque, pressao: [...pressao] });
  }

  guardar(): void {
    const duas = (v: number) => Math.round(v * 100) / 100;
    this.guarda({ dinheiro: duas(this.dinheiro), carros: Object.fromEntries([...this.carros].map(([id, c]) => [id, { tanque: duas(c.tanque), pressao: c.pressao.map(duas) }])) });
  }
}
