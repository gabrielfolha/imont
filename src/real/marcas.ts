import { hora } from '../tela/relogio-dia';
import type { Gaveta } from '../jogo/gaveta';

/** Um lugar que quem joga marcou, para contar depois o que viu ali. */
export interface Marca {
  x: number;
  y: number;
  z: number;
  /** Para onde ele ou o carro estava virado, e para onde a câmera olhava, em graus. */
  rumo: number;
  olhar: number;
  /** Vazio onde o mapa não tem nome. */
  rua: string;
  /** Nulo é a pé. */
  carro: string | null;
  kmh: number;
  dia: number;
  minutos: number;
}

const PARTE = 'marcas';
export const LIMITE = 40;
const NUMEROS = ['x', 'y', 'z', 'rumo', 'olhar', 'kmh', 'dia', 'minutos'] as const;

const inteira = (v: unknown): v is Marca => {
  if (typeof v !== 'object' || v === null) return false;
  const m = v as Partial<Marca>;
  return NUMEROS.every((n) => Number.isFinite(m[n])) && typeof m.rua === 'string' && (m.carro === null || typeof m.carro === 'string');
};

export const nomeDaRua = (m: Marca): string => m.rua || 'Rua sem nome no mapa';

const emLinha = (m: Marca, i: number): string =>
  `${i + 1}. ${nomeDaRua(m)}: x ${m.x.toFixed(1)}, y ${m.y.toFixed(1)}, z ${m.z.toFixed(1)}, rumo ${m.rumo.toFixed(0)}°, olhar ${m.olhar.toFixed(0)}°, ${m.carro ?? 'a pé'}, ${m.kmh.toFixed(0)} km/h, dia ${m.dia}, ${hora(m.minutos)}`;

/** Os lugares marcados. Só existem neste navegador, e só saem dele pela mão de quem joga: podem ser perto da casa dele. Nada daqui vai para console, rede ou porta de teste. */
export class Marcas {
  private readonly marcas: Marca[];

  constructor(private readonly gaveta: Pick<Gaveta, 'ler' | 'gravar'>) {
    const lido = gaveta.ler(PARTE);
    this.marcas = Array.isArray(lido) ? lido.filter(inteira).slice(0, LIMITE) : [];
  }

  get lista(): readonly Marca[] {
    return this.marcas;
  }

  /** Falso se já não cabe: nenhuma antiga some sem ele mandar. */
  marcar(m: Marca): boolean {
    if (this.marcas.length >= LIMITE) return false;
    this.marcas.push(m);
    this.gaveta.gravar(PARTE, this.marcas);
    return true;
  }

  limpar(): void {
    this.marcas.length = 0;
    this.gaveta.gravar(PARTE, this.marcas);
  }

  /** Uma linha por lugar. */
  get texto(): string {
    return this.marcas.map(emLinha).join('\n');
  }
}
