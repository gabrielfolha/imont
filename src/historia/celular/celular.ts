import './celular.css';
import type { Predio } from '../../real/formato';
import { botao, el } from '../../tela/dom';
import { relacao } from '../caderno';
import { RECEITAS, contar } from '../coisas';
import { TOTAL, type Correio } from '../correio';
import { ELENCO } from '../elenco';
import type { CidadeDaHistoria } from '../lugares';
import type { Motor } from '../motor';
import type { Rotina } from '../rotina';
import type { Missao } from '../tipos';
import { corDe, dinheiro, respostas, rosto } from './avisos';
import { MapaDoCelular, type NoMapa } from './mapa';

/** Como a pessoa está, em palavras de gente. */
const animo = (humor: number): [texto: string, cor: string] =>
  humor >= 0.72 ? ['na boa', 'var(--verde)'] : humor >= 0.5 ? ['reparando', 'var(--amarelo)'] : humor >= 0.28 ? ['perdendo a paciência', 'var(--amarelo)'] : ['por um fio', 'var(--vermelho)'];
/** Mensagens mostradas na conversa. */
const ULTIMAS = 30;
type Pagina = 'agora' | 'contatos';

/** O celular do personagem: o mapa, o que está combinado e as mensagens numa tela só. Abre com Tab e o mundo não para. */
export class Celular {
  aberto = false;
  aoMexer: (aberto: boolean) => void = () => undefined;
  private readonly mapa: MapaDoCelular;
  private readonly saldo = el('b');
  private readonly relogio = el('span');
  private readonly missao = el('section', { class: 'combinado' });
  private readonly conversa = el('section', { class: 'conversa' });
  private readonly contatos = el('section', { class: 'contatos', hidden: '' });
  private readonly abas = new Map<Pagina, HTMLButtonElement>();
  private readonly longe = el('span', { class: 'longe' });
  readonly raiz: HTMLElement;
  private pagina: Pagina = 'agora';
  /** O que cada tecla de número faz agora. */
  private teclas: (() => void)[] = [];
  private velho = true;
  private vivos: { e: HTMLElement; ler: () => string }[] = [];

  constructor(private readonly motor: Motor, private readonly correio: Correio, cidade: CidadeDaHistoria, predios: readonly Predio[], private readonly rotina: Pick<Rotina, 'relogio' | 'agenda' | 'casa'>) {
    this.mapa = new MapaDoCelular(cidade, predios);
    const aba = (p: Pagina, nome: string) => {
      const b = botao(nome, () => this.virar(p), 'aba');
      this.abas.set(p, b);
      return b;
    };
    this.raiz = el('aside', { class: 'celular', 'aria-label': 'Celular', inert: '' },
      el('header', {}, this.saldo, this.relogio),
      this.mapa.raiz, this.missao, this.conversa, this.contatos,
      el('nav', {}, aba('agora', 'Agora'), aba('contatos', 'Contatos')),
    );
    this.virar('agora');
  }

  alternar(sim = !this.aberto): void {
    this.aberto = this.motor.celularAberto = sim;
    this.raiz.classList.toggle('aberto', sim);
    this.raiz.toggleAttribute('inert', !sim);
    if (sim) this.motor.caderno.naoLidos = 0;
    this.velho = true;
    this.aoMexer(sim);
  }

  private virar(p: Pagina): void {
    this.pagina = p;
    for (const [n, b] of this.abas) b.setAttribute('aria-pressed', String(n === p));
    this.missao.hidden = this.conversa.hidden = p !== 'agora';
    this.contatos.hidden = p !== 'contatos';
    this.velho = true;
  }

  /** Algo mudou na história: a tela se refaz no próximo quadro em que estiver à vista. */
  mudou(): void {
    this.velho = true;
  }

  /** Tecla de número. Devolve se ela fez alguma coisa. */
  numero(n: number): boolean {
    const f = this.teclas[n - 1];
    if (f) f();
    return !!f;
  }

  quadro(dt: number, noMapa: NoMapa, metros: number | null): void {
    if (!this.aberto) return;
    if (this.velho) this.refazer();
    this.mapa.desenhar(noMapa, dt);
    this.longe.textContent = metros === null ? '' : metros < 60 ? 'é aqui' : metros < 950 ? `${Math.round(metros / 10) * 10} m` : `${(metros / 1000).toFixed(1).replace('.', ',')} km`;
    const { relogio } = this.rotina;
    if (this.relogio.textContent !== relogio) this.relogio.textContent = relogio;
    for (const { e, ler } of this.vivos) {
      const t = ler();
      if (e.textContent !== t) e.textContent = t;
    }
  }

  private refazer(): void {
    this.velho = false;
    this.teclas = [];
    this.vivos = [];
    const c = this.motor.caderno;
    c.naoLidos = 0;
    this.saldo.textContent = dinheiro(c.dinheiro);
    if (this.pagina === 'contatos') return this.listarContatos();
    this.contarMissao();
    this.contarConversa();
  }

  private contarMissao(): void {
    const { motor } = this;
    const { ativa: a, atual: m } = motor;
    if (motor.emMissao && a && m) {
      const levando: HTMLElement[] = [];
      for (const [id, tipo] of Object.entries(m.coisas ?? {})) {
        if (!a.coisas[id]?.abordo) continue;
        const r = RECEITAS[tipo];
        levando.push(el('li', {}, r.nome, this.vivo(() => (r.partes > 1 ? `${contar(tipo, a.coisas[id]?.vale ?? 0)} de ${r.partes}` : ''))));
      }
      for (const [id, p] of Object.entries(a.pessoas)) {
        if (p.onde !== 'abordo') continue;
        const estado = this.vivo(() => {
          const [texto, cor] = animo(p.animo.humor);
          estado.style.color = cor;
          return texto;
        });
        levando.push(el('li', {}, motor.nome(id), estado));
      }
      this.missao.replaceChildren(
        el('h2', {}, m.nome),
        el('p', {}, motor.texto(m.cenas[a.cena]!.assunto)),
        el('p', { class: 'onde' }, a.destinos.map((d) => a.lugares[d]!.nome ?? a.lugares[d]!.rua).filter((v, i, l) => l.indexOf(v) === i).slice(0, 2).join(' e '), this.longe),
        levando.length ? el('ul', {}, ...levando) : '',
        el('div', { class: 'fila' }, botao('Deixar para depois', () => motor.largar(), 'miudo'), botao('Desistir', () => motor.desistir(m.id), 'miudo')),
      );
      return;
    }
    const paradas = motor.caderno.paradas.flatMap((p) => this.correio.missaoDe(p.missao) ?? []);
    this.missao.replaceChildren(
      el('h2', {}, 'Hoje'),
      el('p', {}, this.vivo(() => this.rotina.agenda), paradas.length ? ' E tem coisa que ficou pela metade:' : ''),
      ...paradas.map((m) => el('div', { class: 'parada' }, el('span', {}, m.nome), botao('Retomar', () => motor.retomar(m.id), 'miudo claro'))),
    );
  }

  private vivo(ler: () => string): HTMLElement {
    const e = el('em', {}, '');
    this.vivos.push({ e, ler });
    return e;
  }

  private contarConversa(): void {
    const { motor } = this;
    const { recados } = motor.caderno;
    const abertos = new Map(this.correio.abertos(motor).map((m) => [m.id, m]));
    const q = motor.ativa?.pergunta ?? null;
    const linhas: HTMLElement[] = [];
    let antes = '';
    for (const [i, r] of recados.slice(-ULTIMAS).entries()) {
      const deQuem = r.minha ? 'eu' : r.de;
      if (!r.minha && deQuem !== antes) linhas.push(el('div', { class: 'quem' }, rosto(r.de, this.nome(r.de)), this.nome(r.de)));
      antes = deQuem;
      linhas.push(el('p', { class: r.minha ? 'balao meu' : 'balao' }, r.texto));
      const convite = r.missao && r.texto === abertos.get(r.missao)?.convite ? abertos.get(r.missao)! : null;
      if (convite && !recados.slice(-ULTIMAS).slice(i + 1).some((s) => s.missao === r.missao && s.texto === r.texto)) linhas.push(this.convite(convite, !q));
    }
    if (q) {
      const f = (id: string) => motor.responder(id);
      linhas.push(respostas(q, f));
      if (q.falta !== null) linhas.push(el('p', { class: 'vazio' }, this.vivo(() => `Espera a resposta por mais ${Math.ceil(q.falta ?? 0)} s`)));
      this.teclas = q.opcoes.map((o) => () => f(o.id));
    }
    if (!linhas.length) linhas.push(el('p', { class: 'vazio' }, 'Nenhuma mensagem ainda.'));
    this.conversa.replaceChildren(...linhas);
    this.conversa.scrollTop = this.conversa.scrollHeight;
  }

  private convite(m: Missao, comTecla: boolean): HTMLElement {
    const aceitar = () => this.motor.comecar(m.id);
    if (comTecla) this.teclas.push(aceitar);
    const b = el('button', { type: 'button' }, comTecla ? el('kbd', {}, String(this.teclas.length)) : null, this.motor.emMissao ? 'Largar o resto e ir' : 'Tô indo');
    b.addEventListener('click', aceitar);
    return el('div', { class: 'respostas' }, b, botao('Agora não', () => this.correio.recusar(this.motor, m.id), 'miudo'));
  }

  private nome(id: string): string {
    return ELENCO[id]?.nome ?? this.motor.nome(id);
  }

  private listarContatos(): void {
    const c = this.motor.caderno;
    const conhecidos = Object.entries(ELENCO).filter(([id]) => id in c.relacoes || c.recados.some((r) => r.de === id && id !== 'chamarrao'));
    this.contatos.replaceChildren(
      ...conhecidos.map(([id, p]) => {
        const v = relacao(c, id);
        return el('div', { class: 'contato' }, rosto(id, p.nome), el('div', {}, el('b', {}, p.nome), el('small', {}, p.papel), el('u', { role: 'img', 'aria-label': `Relação: ${Math.round(v)} de 100` }, el('i', { style: `width:${v}%;background:${corDe(id)}` }))));
      }),
      conhecidos.length ? '' : el('p', { class: 'vazio' }, 'Ninguém te conhece ainda.'),
      el('p', { class: 'linha' }, 'Histórias vividas', el('span', {}, `${this.correio.feitas(this.motor)} de ${TOTAL}`)),
      c.aplicativo.corridas ? el('p', { class: 'app' }, el('b', {}, 'Chamarrão'), `${c.aplicativo.corridas} corridas, ${(c.aplicativo.estrelas / c.aplicativo.corridas).toFixed(1).replace('.', ',')} estrelas`) : '',
      c.extrato.length ? el('h3', {}, 'Carteira') : '',
      ...c.extrato.slice(-6).reverse().map((x) => el('p', { class: 'linha' }, x.por, el('span', { class: x.valor > 0 ? 'entrou' : 'saiu' }, dinheiro(x.valor, true)))),
    );
  }
}
