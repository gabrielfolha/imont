/** O nome da única chave que o jogo usa no navegador. */
const CHAVE = 'imont';
/** Antes cada parte tinha a sua chave, com este começo. */
const PREFIXO = 'imont.';
/** Partes que já foram chaves soltas e são trazidas para dentro na primeira leitura. */
const SOLTAS = ['ajustes', 'opcoes', 'garagem', 'progresso', 'sabe.re', 'falas', 'historia'];

type Guarda = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;
type Tudo = Record<string, unknown>;

const objeto = (v: unknown): Tudo => (typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Tudo) : {});
const parteDe = (chave: string): string => (chave.startsWith(PREFIXO) ? chave.slice(PREFIXO.length) : chave);

/**
 * Tudo que o jogo lembra, num lugar só deste navegador, dividido em partes: opções, ajustes, garagem, o dia e onde o carro ficou.
 * Cada um cuida do conteúdo da sua parte e confere o que lê. Nada daqui vai para registro, relatório ou servidor: o dia
 * sabe onde o jogador escolheu morar, e isso é só dele.
 */
export class Gaveta {
  private trazidas = false;
  private trancada = false;
  /** O que vale quando o navegador não deixa guardar: dura até fechar a página. */
  private memoria: Tudo = {};

  constructor(private readonly guarda: () => Guarda | null) {}

  ler(chave: string): unknown {
    return this.tudo()[parteDe(chave)] ?? null;
  }

  gravar(chave: string, valor: unknown): void {
    if (this.trancada) return;
    // relê antes de escrever: outra aba aberta pode ter guardado outra parte
    this.por({ ...this.tudo(), [parteDe(chave)]: valor });
  }

  /** Apaga estas partes e não aceita mais nada até a página abrir de novo: o que ainda está na memória do jogo não pode voltar para cá. */
  esquecer(...chaves: string[]): void {
    const tudo = { ...this.tudo() };
    for (const c of chaves) delete tudo[parteDe(c)];
    this.por(tudo);
    this.trancada = true;
  }

  /** Com os nomes do armazenamento do navegador, para quem já lê e escreve texto por conta própria. */
  readonly comoArmazenamento: Pick<Storage, 'getItem' | 'setItem'> = {
    getItem: (chave) => {
      const v = this.ler(chave);
      return v === null ? null : JSON.stringify(v);
    },
    setItem: (chave, texto) => this.gravar(chave, JSON.parse(texto)),
  };

  private tudo(): Tudo {
    const lido = this.lido();
    if (this.trazidas) return lido;
    this.trazidas = true;
    return this.trazer(lido);
  }

  private lido(): Tudo {
    try {
      const texto = this.guarda()?.getItem(CHAVE);
      return texto ? objeto(JSON.parse(texto)) : this.memoria;
    } catch {
      return this.memoria;
    }
  }

  private por(tudo: Tudo): boolean {
    this.memoria = tudo;
    try {
      const g = this.guarda();
      g?.setItem(CHAVE, JSON.stringify(tudo));
      return g !== null;
    } catch {
      // navegação privada ou armazenamento cheio: o jogo segue, só não lembra
      return false;
    }
  }

  /** Junta as chaves soltas das versões antigas. Elas só somem depois de tudo estar no lugar novo. */
  private trazer(lido: Tudo): Tudo {
    const g = this.guarda();
    const velhas: Tudo = {};
    for (const p of SOLTAS) {
      try {
        const texto = g?.getItem(PREFIXO + p);
        if (texto) velhas[p] = JSON.parse(texto);
      } catch {
        // dado estragado: fica para trás
      }
    }
    if (!Object.keys(velhas).length) return lido;
    const tudo = { ...velhas, ...lido };
    if (this.por(tudo)) for (const p of Object.keys(velhas)) g?.removeItem(PREFIXO + p);
    return tudo;
  }
}

export const gaveta = new Gaveta(() => {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
});
