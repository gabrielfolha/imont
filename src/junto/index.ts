import { gaveta } from '../jogo/gaveta';
import type { JogoReal } from '../real/jogo-real';
import { chavesDe, codigoDe, enderecoDa, sortear } from './codigo';
import type { Fio, RedeRuim } from './local';
import { LETRAS, limpar } from './mensagens';
import type { NaCidade } from './na-cidade';
import { Conversa, type FaseDaSala, PaginaDaSala } from './tela';
import { CABEM, type Falha, type Transporte } from './transporte';

/** Onde fica o apelido, só neste navegador. */
const APELIDO = 'junto';
/** O sorteio que diz que é a mesma pessoa depois de recarregar a página. */
const SESSAO = 'imont.sessao';
/** De quanto em quanto tempo a lista da página se refaz, em segundos. */
const LISTAR = 0.5;

const DIZ: Record<Falha, string> = {
  cheia: `A sala está cheia: cabem ${CABEM} pessoas.`,
  'sem-caminho': 'Alguém da sala não conseguiu se ligar a você: a rede de um dos dois não deixa. Tentem por outra internet, como a do celular.',
  'sem-ajuda': 'Não achei quem ajude vocês a se encontrarem. Confira a internet; vou continuar tentando.',
};

/** O que esta parte pede ao menu e ao jogo. */
export interface AcoesDoJunto {
  jogar(): void;
  /** Mostra a página da sala. */
  abrir(): void;
  voltar(): void;
  contar(quantos: number): void;
}

/** Guardado só enquanto a página não está aberta: uma aba duplicada não pode levar o mesmo. */
function minhaSessao(): string {
  try {
    const s = sessionStorage.getItem(SESSAO) ?? sortear(9);
    sessionStorage.removeItem(SESSAO);
    addEventListener('pagehide', () => sessionStorage.setItem(SESSAO, s));
    return s;
  } catch {
    return sortear(9);
  }
}

/** Jogar junto: a sala, o link e a conversa. Nada de rede é baixado nem aberto antes de alguém criar uma sala ou entrar numa. */
export class Junto {
  readonly pagina: PaginaDaSala;
  private readonly conversa: Conversa;
  private fase: FaseDaSala = 'fora';
  private codigo: string | null = null;
  private cidade: NaCidade | null = null;
  private sessao: string | null = null;
  private recado = '';
  private listou = 0;

  constructor(private readonly jogo: JogoReal, private readonly acoes: AcoesDoJunto) {
    this.pagina = new PaginaDaSala({
      criar: (nome) => this.criar(nome),
      entrar: (nome) => void this.entrar(nome, false),
      sair: () => this.sair(''),
      irAte: (id) => this.irAte(id),
      voltar: () => acoes.voltar(),
    });
    this.conversa = new Conversa((texto) => this.falar(texto), (aberta) => jogo.soltarPonteiro(aberta));
    jogo.hud.raiz.append(this.conversa.raiz);
    addEventListener('hashchange', () => this.lerEndereco());
  }

  /** Com o menu já na tela: quem veio por um link cai direto na página da sala. */
  comecar(): void {
    this.mostrar();
    this.lerEndereco();
  }

  private lerEndereco(): void {
    const codigo = codigoDe(location.hash);
    if (!codigo || codigo === this.codigo) return;
    if (this.fase !== 'fora') this.sair('');
    this.codigo = codigo;
    this.passar('convite', '');
    this.acoes.abrir();
  }

  private passar(fase: FaseDaSala, recado: string): void {
    this.fase = fase;
    this.recado = recado;
    this.mostrar();
  }

  private get explica(): string {
    if (this.recado) return this.recado;
    if (this.fase === 'convite') return 'Um amigo chamou você para a cidade dele. Cada um com o seu carro, na mesma rua e na mesma hora.';
    if (this.fase === 'abrindo') return 'Abrindo a sala.';
    if (this.fase === 'dentro') return `Mande este link a quem você quer chamar. Cabem ${CABEM} pessoas, e a sala existe enquanto houver alguém nela.`;
    return 'Você cria a sala, manda o link, e o amigo aparece na mesma cidade: dá para se ver, se bater, pegar carona e conversar. O seu dia, o seu dinheiro e a sua partida continuam só seus.';
  }

  private mostrar(): void {
    this.pagina.mostrar(this.fase, this.apelido, this.codigo ? enderecoDa(this.codigo, location.href) : '', this.explica);
    this.acoes.contar(this.cidade ? this.cidade.sala.amigos.length + 1 : 0);
  }

  private get apelido(): string {
    const g = gaveta.ler(APELIDO) as { nome?: unknown } | null;
    return typeof g?.nome === 'string' ? limpar(g.nome, LETRAS.nome) : '';
  }

  private criar(nome: string): void {
    this.codigo = sortear();
    history.replaceState(null, '', enderecoDa(this.codigo, location.href));
    void this.entrar(nome, true);
    // já no clique: depois o navegador não deixa mais copiar
    void this.pagina.copiarLink();
  }

  private async entrar(digitado: string, criou: boolean): Promise<void> {
    const { codigo } = this;
    if (!codigo || this.fase === 'abrindo' || this.fase === 'dentro') return;
    const nome = limpar(digitado, LETRAS.nome) || 'Convidado';
    gaveta.gravar(APELIDO, { nome });
    this.passar('abrindo', '');
    try {
      const [{ NaCidade }, { ligar }] = await Promise.all([import('./na-cidade'), this.meio(codigo)]);
      // desistiu enquanto abria
      if (this.codigo !== codigo) return;
      const c = new NaCidade(this.jogo, { sessao: (this.sessao ??= minhaSessao()), nome }, criou, {
        mudou: () => this.mostrar(),
        falou: (quem, cor, texto) => this.conversa.disse(quem, cor, texto),
        falhou: (porque) => this.falhou(porque),
      });
      c.sala.ligar(ligar(c));
      this.cidade = this.jogo.junto = c;
      this.passar('dentro', '');
      if (!criou) this.acoes.jogar();
    } catch (erro) {
      console.warn('A sala não abriu', erro);
      if (this.codigo === codigo) this.sair('Não deu para abrir a sala. Confira a internet e tente de novo.');
    }
  }

  /** A ligação de verdade ou, com `?local` no endereço, a de teste, entre abas do mesmo navegador. */
  private async meio(codigo: string): Promise<{ ligar: (c: NaCidade) => Transporte }> {
    const chaves = await chavesDe(codigo);
    const consulta = new URLSearchParams(location.search);
    if (!consulta.has('local')) {
      const { abrirDireto } = await import('./direto');
      return { ligar: (c) => abrirDireto(chaves, c.sala.naRede) };
    }
    const { abrirLocal, REDE_BOA } = await import('./local');
    const ruim: RedeRuim = consulta.get('rede') === 'ruim' ? { atraso: 0.075, treme: 0.02, perde: 0.05 } : REDE_BOA;
    return { ligar: (c) => abrirLocal(sortear(9), new BroadcastChannel(`imont-${chaves.sala}`) as unknown as Fio, c.sala.naRede, ruim) };
  }

  private falhou(porque: Falha): void {
    if (porque === 'cheia' && !this.cidade?.sala.amigos.length) {
      this.sair(DIZ.cheia);
      return this.acoes.abrir();
    }
    this.recado = DIZ[porque];
    this.mostrar();
    this.jogo.hud.avisar(DIZ[porque], 'ruim', 6);
  }

  private sair(recado: string): void {
    this.conversa.abrir(false);
    this.jogo.junto = null;
    this.cidade?.sair();
    this.cidade = this.codigo = null;
    if (codigoDe(location.hash)) history.replaceState(null, '', location.pathname + location.search);
    this.passar('fora', recado);
  }

  private irAte(id: string): void {
    const { cidade, jogo } = this;
    if (!cidade) return;
    this.acoes.jogar();
    const impede = cidade.irAte(id);
    if (impede) jogo.hud.avisar(impede, 'ruim', 4);
  }

  /** Tecla Y. */
  conversar(): void {
    if (!this.cidade) return this.jogo.hud.avisar('Você está sozinho. Aperte I para chamar um amigo', '', 3);
    // só depois de a tecla passar: senão a letra dela já entra escrita
    setTimeout(() => this.conversa.abrir(true), 0);
  }

  private falar(texto: string): void {
    const { sala } = this.cidade ?? {};
    const dito = sala?.falar(texto);
    if (dito) this.conversa.disse(sala!.eu.nome, 'var(--texto)', dito);
  }

  quadro(dt: number): void {
    if (!this.cidade || (this.listou -= dt) > 0) return;
    this.listou = LISTAR;
    if (this.jogo.tela !== 'jogando') this.pagina.listar(this.cidade.lista, this.cidade.sala.eu.nome);
  }
}
