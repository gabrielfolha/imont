import { type Andamento, type Caderno, type Presenca, anotarRecado, eOLote, mexerDinheiro, mexerRelacao, relacao } from './caderno';
import { RECEITAS, bater, contar, gastar } from './coisas';
import { turnosFeitos } from './dia';
import { ELENCO } from './elenco';
import { falar } from './falas';
import type { CidadeDaHistoria } from './lugares';
import { COMUM, VIDA } from './missoes/vida';
import { avaliarParada } from './parada';
import { type Reparo, animoNovo, estrelas, viajar } from './passageiro';
import { type Sentido, Sentidos } from './sentidos';
import type { Servido } from '../cuidado';
import type { Acontecimento, Condicao, Efeito, Final, Leitura, Lugar, Missao, MundoDaHistoria, Parada, PessoaDaMissao } from './tipos';

/** De quão longe a pessoa vem a pé até o carro parado, e de quão longe ela aceita descer. */
const VEM_ATE = 45;
const DESCE_ATE = 38;
const DESCE_BRAVO = 110;
const PASSO_A_PE = 1.5;
/** Tempo de abrir a porta, sentar e pôr o cinto. Quem desenha pode pedir mais, até `DEMORA`. */
const SENTAR = 1.6;
const DEMORA = 12;
const NUNCA = 1e9;

export interface Fim {
  missao: Missao;
  id: string;
  final: Final;
  texto: string;
  /** Dinheiro que entrou e saiu na missão. */
  saldo: number;
}

/** O que o jogador vê e ouve. A tela liga aqui. */
export interface Ouvintes {
  /** Alguém do lado falou. */
  falou(quem: string, texto: string): void;
  recado(de: string, texto: string): void;
  acabou(fim: Fim): void;
  /** Algo mudou que vale salvar e redesenhar. */
  mudou(): void;
}

const MUDO: Ouvintes = { falou: () => undefined, recado: () => undefined, acabou: () => undefined, mudou: () => undefined };

/** Roda uma missão de cada vez em cima do que o mundo conta. Não sabe de tela, de física nem de rede. */
export class Motor {
  ouvintes: Ouvintes = MUDO;
  /** O celular está na mão: passageiro repara. */
  celularAberto = false;
  /** Medidas do carro em uso, para dizer como ele ficou parado. */
  medidas = { largura: 1.75, comprimento: 4.2 };
  sentido: Sentido = { freada: 0, curva: 0, pulo: 0, tranco: 0, andou: 0 };
  parado = 0;
  private missao: Missao | null = null;
  private readonly sentidos = new Sentidos();
  private toques: number | null = null;
  private leitura: Leitura | null = null;
  private jeito: Set<Parada> = new Set();
  /** Aqui ele está trabalhando: ninguém reclama de carro na entrada do próprio serviço. */
  noTrabalho: (x: number, z: number) => boolean = () => false;

  constructor(readonly caderno: Caderno, readonly cidade: CidadeDaHistoria, private readonly mundo: MundoDaHistoria, private readonly missaoDe: (id: string) => Missao | null) {
    caderno.casa = this.conferirCasa(caderno.casa);
    if (caderno.ativa) this.assumir(caderno.ativa);
    if (!this.ativa) this.viver();
  }

  /** Sem missão, a cidade continua atendendo: posto, borracheiro, vizinho bravo. */
  private viver(): void {
    this.abrir(VIDA, sementeDe(VIDA.id));
  }

  /** A casa guardada só vale se foi ele quem a escolheu e ainda há rua ali: o mapa pode ter mudado. */
  private conferirCasa(casa: Lugar | null): Lugar {
    const r = casa && this.caderno.mudou && this.cidade.ruas.perto(casa.x, casa.z, (i) => this.cidade.ruas.ligadas.has(i));
    return r && r.longe < 1 ? casa! : this.cidade.casa();
  }

  /** O jogador escolheu este portão; o da primeira casa o põe de volta nela. O que já estava combinado na casa velha continua lá. */
  morarEm(casa: Lugar): void {
    this.caderno.casa = casa;
    this.caderno.mudou = !eOLote(casa, this.cidade.casa().porta);
    this.ouvintes.mudou();
  }

  get ativa(): Andamento | null {
    return this.caderno.ativa;
  }

  get atual(): Missao | null {
    return this.missao;
  }

  /** Uma missão de verdade está em curso, e não só a vida de todo dia. */
  get emMissao(): boolean {
    return this.missao !== null && this.missao.id !== VIDA.id;
  }

  get destinos(): Lugar[] {
    const a = this.ativa;
    return a ? a.destinos.flatMap((d) => a.lugares[d] ?? []) : [];
  }

  /** O carro que esta cena espera que ele pegue, se espera algum. */
  get carroEsperado(): string | null {
    const pedido = (c: Condicao): string | null => {
      if ('volante' in c) return c.volante;
      for (const d of 'e' in c ? c.e : 'ou' in c ? c.ou : []) {
        const id = pedido(d);
        if (id) return id;
      }
      return null;
    };
    for (const { quando } of this.missao?.cenas[this.ativa?.cena ?? '']?.acontece ?? []) {
      const id = quando && pedido(quando);
      if (id) return id;
    }
    return null;
  }

  private assumir(a: Andamento): void {
    const m = this.achar(a.missao);
    if (!m || !m.cenas[a.cena]) {
      // missão que não existe mais nesta versão
      this.caderno.ativa = null;
      this.missao = null;
      return;
    }
    this.missao = m;
    this.arrumarPeso();
    for (const [id, onde] of Object.entries(a.carros)) if (m.carros?.[id]) this.mundo.porCarro(id, m.carros[id]!, onde);
  }

  private achar(id: string): Missao | null {
    return id === VIDA.id ? VIDA : this.missaoDe(id);
  }

  /** Começa (ou recomeça) uma missão. A que estava em curso fica guardada. */
  comecar(id: string, semente = 0): void {
    const m = this.achar(id);
    if (!m) throw new Error(`Missão desconhecida: ${id}`);
    this.guardar();
    this.caderno.paradas = this.caderno.paradas.filter((p) => p.missao !== id);
    this.abrir(m, semente || (m.semente ?? sementeDe(id)));
  }

  private abrir(m: Missao, semente: number): void {
    const lugares = this.cidade.resolver({ ...COMUM.lugares, ...m.lugares }, semente, this.caderno.casa!);
    this.caderno.ativa = {
      missao: m.id, cena: m.comeca, durou: 0, passou: 0, feitos: {}, marcas: {}, lugares, destinos: [], previsto: 0, desde: 0,
      coisas: Object.fromEntries(Object.keys(m.coisas ?? {}).map((c) => [c, { vale: 1, abordo: false }])),
      pessoas: {}, carros: {}, pergunta: null, batidas: 0, saldo: 0, recuo: 0, maiorRecuo: 0, metros: 0, pico: 0, sujeira: this.caderno.sujeira,
    };
    this.missao = m;
    this.toques = null;
    this.entrar(m.comeca);
  }

  /** Deixa para depois, do jeito que está. */
  largar(): void {
    if (!this.emMissao) return;
    this.guardar();
    this.viver();
    this.ouvintes.mudou();
  }

  private guardar(): void {
    const a = this.caderno.ativa;
    if (a && this.emMissao) this.caderno.paradas.push(a);
    this.sair();
  }

  desistir(id: string): void {
    if (this.ativa?.missao === id) {
      this.sair();
      this.viver();
    }
    this.caderno.paradas = this.caderno.paradas.filter((p) => p.missao !== id);
    this.ouvintes.mudou();
  }

  retomar(id: string): void {
    const a = this.caderno.paradas.find((p) => p.missao === id);
    if (!a) return;
    this.guardar();
    this.caderno.paradas = this.caderno.paradas.filter((p) => p !== a);
    this.caderno.ativa = a;
    this.toques = null;
    this.assumir(a);
    this.ouvintes.mudou();
  }

  private sair(): void {
    for (const id of Object.keys(this.ativa?.carros ?? {})) this.mundo.tirarCarro(id);
    this.caderno.ativa = null;
    this.missao = null;
    this.mundo.porPeso(0);
  }

  private entrar(cena: string): void {
    const [a, m] = [this.ativa!, this.missao!];
    const c = m.cenas[cena];
    if (!c) throw new Error(`Cena ${cena} não existe em ${m.id}`);
    a.cena = cena;
    a.passou = 0;
    for (const k of Object.keys(a.feitos)) if (!k.startsWith('*')) delete a.feitos[k];
    this.fazer(c.entra ?? []);
    this.ouvintes.mudou();
  }

  passo(l: Leitura): void {
    this.leitura = l;
    this.sentido = this.sentidos.passo(l);
    this.parado = Math.abs(l.velocidade) < 0.25 ? this.parado + l.dt : 0;
    const novas = this.toques === null ? 0 : Math.max(0, l.toques - this.toques);
    this.toques = l.toques;
    this.sujar(l);
    const a = this.ativa;
    if (!a || !this.missao) return;
    a.durou += l.dt;
    a.passou += l.dt;
    a.desde += l.dt;
    a.metros += this.sentido.andou;
    a.pico = Math.max(a.pico, Math.abs(l.velocidade));
    a.batidas += novas;
    // carro que anda para trás sem ser de ré está voltando na ladeira
    a.recuo = l.marcha !== 'R' && l.velocidade < -0.05 ? a.recuo - l.velocidade * l.dt : l.velocidade > 0.5 ? 0 : a.recuo;
    a.maiorRecuo = Math.max(a.maiorRecuo, a.recuo);
    // de meio em meio segundo parado, olha de novo como ele ficou
    if (this.parado > 0.4 && Math.floor((this.parado + 0.1) * 2) !== Math.floor((this.parado + 0.1 - l.dt) * 2)) this.jeito = this.noTrabalho(l.x, l.z) ? new Set() : avaliarParada(this.cidade.ruas, l.x, l.z, l.rumo, this.medidas);
    for (const [id, c] of Object.entries(l.carros)) if (a.carros[id]) a.carros[id] = c;
    const pancada = novas > 0 ? Math.max(0.4, l.pancada) : 0;
    this.levarCoisas(a, l.dt, pancada);
    this.cuidarDaGente(a, l, pancada);
    this.esperarResposta(a, l.dt);
    this.acontecer(a);
  }

  /** O posto atendeu o carro em uso: vale `abasteceu` ou `calibrou`, e como foi. */
  servido(o: Servido): void {
    const marcas = this.ativa?.marcas;
    if (!marcas) return;
    const como = o.tipo === 'abastecer' ? ['abasteceu', o.encheu ? 'posto:cheio' : ''] : ['calibrou', o.duro ? 'posto:duro' : ''];
    for (const m of como) if (m) marcas[m] = (marcas[m] ?? 0) + 1;
  }

  /** Rua suja o carro aos poucos; valeta e buraco depressa sujam mais. */
  private sujar(l: Leitura): void {
    const soma = this.sentido.andou * 0.00006 + (this.sentido.pulo > 4 ? 0.02 * l.dt : 0);
    if (this.ativa) this.ativa.sujeira = Math.min(1, this.ativa.sujeira + soma);
    if (l.carro === 'meu') this.caderno.sujeira = Math.min(1, this.caderno.sujeira + soma);
  }

  private levarCoisas(a: Andamento, dt: number, pancada: number): void {
    for (const [id, c] of Object.entries(a.coisas)) {
      if (!c.abordo) continue;
      const tipo = this.missao!.coisas![id]!;
      c.vale = gastar(tipo, c.vale, this.sentido, dt);
      if (pancada) c.vale = bater(tipo, c.vale, pancada);
    }
  }

  private arrumarPeso(): void {
    const quilos = Object.entries(this.ativa?.coisas ?? {}).reduce((s, [id, c]) => s + (c.abordo ? RECEITAS[this.missao!.coisas![id]!].quilos : 0), 0);
    const gente = Object.values(this.ativa?.pessoas ?? {}).filter((p) => p.onde === 'abordo').length * 68;
    this.mundo.porPeso(quilos + gente);
  }

  private pessoa(id: string): PessoaDaMissao {
    return this.missao?.pessoas?.[id] ?? {};
  }

  private cuidarDaGente(a: Andamento, l: Leitura, pancada: number): void {
    for (const [id, p] of Object.entries(a.pessoas)) {
      if (p.onde === 'espera' || p.onde === 'vindo') this.esperarCarro(a, id, p, l);
      else if (p.onde === 'abordo') this.levarGente(a, id, p, l, pancada);
      else if (p.onde === 'saindo') {
        const porta = a.lugares[p.lugar]!.porta;
        const d = Math.hypot(porta.x - p.x, porta.z - p.z);
        const f = Math.min(1, (PASSO_A_PE * l.dt) / (d || 1));
        p.x += (porta.x - p.x) * f;
        p.z += (porta.z - p.z) * f;
        if (d < 0.6) p.onde = 'foi';
      }
    }
  }

  /** Quem espera vem até o carro que parou por perto, onde quer que ele tenha parado. */
  private esperarCarro(a: Andamento, id: string, p: Presenca, l: Leitura): void {
    const d = Math.hypot(l.x - p.x, l.z - p.z);
    if (this.parado < 0.6 || l.pe) {
      if (p.onde === 'vindo') {
        p.onde = 'espera';
        p.esperando = 0;
        this.falou(id, '@embarque.fugiu');
      }
      return;
    }
    if (p.onde === 'espera') {
      if (d <= VEM_ATE) {
        p.onde = 'vindo';
        p.esperando = 0;
        if (d > 24) this.falou(id, '@embarque.andar');
      } else if (d < 130 && (p.esperando += l.dt) > 5) {
        p.esperando = -20;
        this.ligou(id, '@embarque.longe');
      }
      return;
    }
    if (d > 1.7) {
      const passo = Math.min(d - 1.6, PASSO_A_PE * l.dt);
      p.x += ((l.x - p.x) / d) * passo;
      p.z += ((l.z - p.z) / d) * passo;
      p.andou += passo;
      return;
    }
    if ((p.esperando += l.dt) < SENTAR || (p.esperando < DEMORA && l.passando?.includes(id))) return;
    p.onde = 'abordo';
    // andar muito até o carro custa um pouco de boa vontade
    p.animo.humor = Math.max(0.05, p.animo.humor - Math.max(0, p.andou - 18) * 0.004);
    if (this.jeito.has('faixa') || this.jeito.has('meio')) this.falou(id, '@embarque.torto');
    a.marcas[`entrou:${id}`] = 1;
    for (const c of p.com) if (a.coisas[c]) a.coisas[c]!.abordo = true;
    this.arrumarPeso();
    this.ouvintes.mudou();
  }

  private levarGente(a: Andamento, id: string, p: Presenca, l: Leitura, pancada: number): void {
    [p.x, p.z] = [l.x, l.z];
    const alvo = p.para ? a.lugares[p.para]! : null;
    const ate = alvo ? Math.hypot(alvo.porta.x - l.x, alvo.porta.z - l.z) : null;
    const t = this.pessoa(id).temperamento;
    // com outra pessoa a deixar antes, a volta é dela: ninguém desconfia do caminho até ficar sozinho com o motorista
    const dividida = Object.values(a.pessoas).some((o) => o !== p && o.onde === 'abordo' && o.para && o.para !== p.para);
    if (dividida) p.animo.maisPerto = NUNCA;
    const reparos = t ? viajar(t, p.animo, l, this.sentido, pancada, dividida ? null : ate, this.celularAberto) : pancada ? (['batida'] as Reparo[]) : [];
    for (const r of reparos) if (r !== 'conversa' || this.pessoa(id).puxaAssunto !== false) this.falou(id, t && falar.tem(`corrida.${t}.${r}`) ? `@corrida.${t}.${r}` : `@corrida.${r}`);
    if (ate === null || l.pe) return;
    const longe = ate > DESCE_ATE;
    // parou longe do lugar: espera um pouco para ver se o motorista se toca e desce assim mesmo
    if (this.parado < (longe ? 9 : 0.9) || ate > DESCE_BRAVO) return;
    if (longe) {
      p.animo.humor = Math.max(0, p.animo.humor - 0.18);
      this.falou(id, '@desembarque.longe');
      a.marcas[`longe:${id}`] = 1;
    } else if (this.jeito.has('meio') || this.jeito.has('faixa')) this.falou(id, '@desembarque.meio');
    p.onde = 'saindo';
    p.lugar = p.para!;
    a.marcas[`desceu:${id}`] = 1;
    for (const c of p.com) if (a.coisas[c]) a.coisas[c]!.abordo = false;
    this.arrumarPeso();
    this.ouvintes.mudou();
  }

  private esperarResposta(a: Andamento, dt: number): void {
    const q = a.pergunta;
    if (!q || q.falta === null || (q.falta -= dt) > 0) return;
    if (q.senao) this.responder(q.senao, false);
    else a.pergunta = null;
    this.ouvintes.mudou();
  }

  /** O jogador escolheu uma resposta no celular (ou o tempo escolheu por ele). */
  responder(id: string, dele = true): void {
    const a = this.ativa;
    const q = a?.pergunta;
    const o = q?.opcoes.find((v) => v.id === id);
    if (!a || !q || !o) return;
    a.pergunta = null;
    a.marcas[`escolheu:${id}`] = 1;
    if (dele) anotarRecado(this.caderno, { de: q.de, texto: o.texto, minha: true, missao: a.missao });
    // os efeitos ficam na missão; o progresso salvo só guarda qual pergunta está aberta
    this.fazer(perguntasDe(this.missao!)[q.n]?.opcoes.find((v) => v.id === id)?.faz ?? []);
    this.ouvintes.mudou();
  }

  private acontecer(a: Andamento): void {
    const m = this.missao!;
    const olhar = (l: readonly Acontecimento[], prefixo: string): boolean => {
      for (const [i, x] of l.entries()) {
        const k = `${prefixo}${i}`;
        const relogio = prefixo.startsWith('*') ? a.durou : a.passou;
        if ((a.feitos[k] ?? -1) > relogio || !this.vale(x.quando)) continue;
        a.feitos[k] = x.repete ? relogio + x.repete : NUNCA;
        const cena = a.cena;
        this.fazer(x.faz);
        if (this.ativa !== a || a.cena !== cena) return true;
      }
      return false;
    };
    if (olhar(m.sempre ?? [], '*')) return;
    if (olhar(m.cenas[a.cena]!.acontece, '')) return;
    // uma pergunta de cada vez: o frentista espera a sua resposta à irmã
    if (!a.pergunta) olhar(COMUM.sempre, '*c');
  }

  private perto(x: number, z: number, lugar: string, raio: number): boolean {
    const l = this.ativa!.lugares[lugar];
    if (!l) throw new Error(`Lugar ${lugar} não existe em ${this.missao!.id}`);
    return Math.min(Math.hypot(l.x - x, l.z - z), Math.hypot(l.porta.x - x, l.porta.z - z)) <= raio;
  }

  vale(c: Condicao): boolean {
    const a = this.ativa!;
    const l = this.leitura!;
    const entre = (v: number, { min = -Infinity, max = Infinity }: { min?: number; max?: number }) => v >= min && v <= max;
    if ('e' in c) return c.e.every((v) => this.vale(v));
    if ('ou' in c) return c.ou.some((v) => this.vale(v));
    if ('nao' in c) return !this.vale(c.nao);
    if ('carro' in c) {
      const onde = a.carros[c.carro];
      if (!onde) return false;
      return 'perto' in c ? this.perto(onde.x, onde.z, c.perto, c.raio ?? 25) : !this.perto(onde.x, onde.z, c.longe, c.raio);
    }
    if ('perto' in c) return this.perto(l.x, l.z, c.perto, c.raio ?? 25);
    if ('longe' in c) return !this.perto(l.x, l.z, c.longe, c.raio);
    if ('aPePerto' in c) return l.pe !== null && this.perto(l.pe.x, l.pe.z, c.aPePerto, c.raio ?? 6);
    if ('aPe' in c) return (l.pe !== null) === c.aPe;
    if ('parado' in c) return this.parado >= c.parado;
    if ('parou' in c) return this.parado > 0.4 && (Array.isArray(c.parou) ? c.parou : [c.parou]).some((p: Parada) => this.jeito.has(p));
    if ('passou' in c) return a.passou >= c.passou;
    if ('durou' in c) return a.durou >= c.durou;
    if ('marca' in c) return (c.marca.startsWith('global:') ? (this.caderno.marcas[c.marca.slice(7)] ?? 0) : (a.marcas[c.marca] ?? 0)) >= (c.min ?? 1);
    if ('coisa' in c) return entre(this.inteira(c.coisa), c);
    if ('abordo' in c) return a.pessoas[c.abordo]?.onde === 'abordo' || a.coisas[c.abordo]?.abordo === true;
    if ('humor' in c) return a.pessoas[c.humor] !== undefined && entre(a.pessoas[c.humor]!.animo.humor, c);
    if ('bateu' in c) return a.batidas >= c.bateu;
    if ('tanque' in c) return entre(l.tanque, c.tanque);
    if ('pneu' in c) {
      const pior = l.pressao.reduce((p, v) => (Math.abs(v - 1) > Math.abs(p - 1) ? v : p), 1);
      return c.pneu === (pior < 0.86 ? 'murcho' : pior > 1.14 ? 'cheio' : 'certo');
    }
    if ('correndo' in c) return Math.abs(l.velocidade) * 3.6 >= c.correndo;
    if ('voltou' in c) return a.maiorRecuo >= c.voltou;
    if ('rodou' in c) return a.metros >= c.rodou;
    if ('atrasou' in c) return a.destinos.length > 0 && a.desde > a.previsto * c.atrasou + 20;
    if ('volante' in c) return l.carro === c.volante && !l.pe;
    if ('dinheiro' in c) return this.caderno.dinheiro >= c.dinheiro;
    return a.sujeira >= c.sujo;
  }

  /** De 0 a 1, contada em partes inteiras: um ovo é um ovo. */
  private inteira(id: string): number {
    const tipo = this.missao!.coisas?.[id];
    if (!tipo) throw new Error(`Coisa ${id} não existe em ${this.missao!.id}`);
    return contar(tipo, this.ativa!.coisas[id]!.vale) / RECEITAS[tipo].partes;
  }

  private fazer(lista: readonly Efeito[]): void {
    for (const e of lista) {
      if (!this.ativa) return;
      this.efeito(e);
    }
  }

  private efeito(e: Efeito): void {
    const a = this.ativa!;
    const m = this.missao!;
    const c = this.caderno;
    if ('diz' in e) this.falou(e.diz, e.fala);
    else if ('recado' in e) this.ligou(e.de, e.recado);
    else if ('pergunta' in e) {
      const texto = this.texto(e.pergunta);
      a.pergunta = { n: perguntasDe(m).indexOf(e), de: e.de, texto, opcoes: e.opcoes.map((o) => ({ id: o.id, texto: this.texto(o.texto) })), falta: e.prazo ?? null, senao: e.senao ?? null };
      this.ligou(e.de, texto);
    } else if ('cena' in e) this.entrar(e.cena);
    else if ('destino' in e) this.marcar(a, typeof e.destino === 'string' ? [e.destino] : [...e.destino]);
    else if ('troca' in e) {
      a.lugares[e.troca] = a.lugares[e.por]!;
      if (a.destinos.includes(e.troca)) this.marcar(a, a.destinos);
    } else if ('marca' in e) a.marcas[e.marca] = (a.marcas[e.marca] ?? 0) + (e.soma ?? 1);
    else if ('espera' in e) {
      const { x, z } = a.lugares[e.em]!.porta;
      a.pessoas[e.espera] = { onde: 'espera', x, z, lugar: e.em, com: [...(e.com ?? [])], andou: 0, esperando: 0, para: null, animo: animoNovo(this.pessoa(e.espera).humor) };
    } else if ('desce' in e) {
      const p = a.pessoas[e.desce];
      if (!p) return;
      p.para = e.em;
      p.animo.maisPerto = NUNCA;
    } else if ('some' in e) delete a.pessoas[e.some];
    else if ('poe' in e || 'tira' in e) {
      a.coisas['poe' in e ? e.poe : e.tira]!.abordo = 'poe' in e;
      this.arrumarPeso();
    } else if ('gasta' in e) a.coisas[e.gasta]!.vale = Math.max(0, a.coisas[e.gasta]!.vale - e.quanto);
    else if ('humor' in e) {
      const p = a.pessoas[e.humor];
      if (p) p.animo.humor = Math.min(1, Math.max(0, p.animo.humor + e.soma));
    } else if ('relacao' in e) mexerRelacao(c, e.relacao, e.soma);
    else if ('dinheiro' in e) this.pagar(e.dinheiro, e.por);
    else if ('paga' in e) this.acertarCorrida(a, m, e.de);
    else if ('tanque' in e) this.mundo.porTanque(e.tanque);
    else if ('tanquePara' in e) this.mundo.porTanquePara(this.viagem(a.lugares[e.tanquePara]!).metros * e.folga);
    else if ('pneu' in e) this.mundo.porPressao(e.pneu, e.em);
    else if ('peso' in e) this.mundo.porPeso(e.peso);
    else if ('sujeira' in e) {
      a.sujeira = e.sujeira;
      if (this.leitura?.carro === 'meu') c.sujeira = e.sujeira;
    } else if ('poeCarro' in e) this.porCarro(a, m, e.poeCarro, e.em);
    else if ('tiraCarro' in e) {
      delete a.carros[e.tiraCarro];
      this.mundo.tirarCarro(e.tiraCarro);
    } else if ('julga' in e) {
      const j = e.julga.find((v) => !v.quando || this.vale(v.quando));
      if (j) this.fazer(j.faz);
    } else this.terminar(e.fim);
  }

  /** Metros e segundos de rua do carro até um lugar. */
  private viagem(ate: Lugar): { metros: number; segundos: number } {
    const { ruas } = this.cidade;
    const de = this.leitura && ruas.perto(this.leitura.x, this.leitura.z, (i) => ruas.ligadas.has(i));
    const r = ruas.rota(de ?? this.cidade.naRua(this.caderno.casa!), this.cidade.naRua(ate));
    return r ?? { metros: 600, segundos: 90 };
  }

  private marcar(a: Andamento, destinos: string[]): void {
    a.destinos = destinos;
    a.desde = 0;
    a.previsto = destinos.reduce((s, d) => s + this.viagem(a.lugares[d]!).segundos, 0);
  }

  private porCarro(a: Andamento, m: Missao, id: string, em: string): void {
    const carro = m.carros?.[id];
    const l = a.lugares[em]!;
    if (!carro) throw new Error(`Carro ${id} não existe em ${m.id}`);
    const [frente, esquerda, giro = 0] = carro.desvio ?? [0, 0];
    const [s, k] = [Math.sin(l.rumo), Math.cos(l.rumo)];
    const onde = { x: l.x + frente * s + esquerda * k, z: l.z + frente * k - esquerda * s, rumo: l.rumo + giro };
    a.carros[id] = onde;
    this.mundo.porCarro(id, carro, onde);
  }

  private pagar(valor: number, por: string): void {
    mexerDinheiro(this.caderno, valor, this.texto(por));
    if (this.ativa) this.ativa.saldo += valor;
  }

  /** O aplicativo cobra a tarifa; a estrela e a gorjeta são de quem viajou. */
  private acertarCorrida(a: Andamento, m: Missao, quem: string): void {
    const humor = a.pessoas[quem]?.animo.humor ?? 0.5;
    const n = estrelas(humor);
    const tarifa = m.tarifa ?? 10;
    a.marcas.estrelas = n;
    this.caderno.aplicativo.corridas++;
    this.caderno.aplicativo.estrelas += n;
    this.pagar(tarifa, `Corrida: ${this.nome(quem)}`);
    if (n === 5) this.pagar(Math.max(2, Math.round(tarifa * 0.2)), `Gorjeta: ${this.nome(quem)}`);
  }

  private terminar(id: string): void {
    const [a, m] = [this.ativa!, this.missao!];
    const final = m.finais[id];
    if (!final) throw new Error(`Final ${id} não existe em ${m.id}`);
    if (final.dinheiro) this.pagar(final.dinheiro, m.nome);
    for (const [q, v] of Object.entries(final.relacao ?? {})) mexerRelacao(this.caderno, q, v);
    if (final.lembra) this.caderno.marcas[final.lembra] = 1;
    const antes = this.caderno.feitas[m.id];
    this.caderno.feitas[m.id] = { final: id, nota: Math.max(final.nota, antes?.nota ?? 0), vezes: (antes?.vezes ?? 0) + 1 };
    const fim: Fim = { missao: m, id, final, texto: this.texto(final.texto), saldo: a.saldo };
    this.caderno.sujeira = this.leitura?.carro === 'meu' ? a.sujeira : this.caderno.sujeira;
    this.sair();
    this.viver();
    this.ouvintes.acabou(fim);
    this.ouvintes.mudou();
  }

  nome(quem: string): string {
    return this.missao?.pessoas?.[quem]?.nome ?? ELENCO[quem]?.nome ?? quem;
  }

  private falou(quem: string, fala: string): void {
    this.ouvintes.falou(quem, this.texto(fala));
  }

  /** Um recado fora de missão: o patrão, a irmã. */
  contar(de: string, texto: string): void {
    anotarRecado(this.caderno, { de, texto });
    this.ouvintes.recado(de, texto);
    this.ouvintes.mudou();
  }

  private ligou(de: string, recado: string): void {
    const texto = this.texto(recado);
    anotarRecado(this.caderno, { de, texto, ...(this.ativa && { missao: this.ativa.missao }) });
    this.ouvintes.recado(de, texto);
  }

  /** Troca @chave por uma fala do banco e {tipo:id} pelos valores do momento. */
  texto(t: string): string {
    const cru = t.startsWith('@') ? falar(t.slice(1), this.caderno.usadas) : t;
    return cru.replace(/\{(\w+)(?::([\w-]+))?\}/g, (tudo, tipo: string, id?: string) => {
      const a = this.ativa;
      const m = this.missao;
      if (tipo === 'nome' && id) return this.nome(id);
      if (tipo === 'saldo') return `R$ ${this.caderno.dinheiro}`;
      if (!a || !m) return tudo;
      if (tipo === 'rua') return a.lugares[id ?? a.destinos[0] ?? '']?.rua ?? 'ali';
      if (tipo === 'lugar') return a.lugares[id ?? a.destinos[0] ?? '']?.nome ?? a.lugares[id ?? a.destinos[0] ?? '']?.rua ?? 'ali';
      if (tipo === 'conta' && id) return String(contar(m.coisas![id]!, a.coisas[id]!.vale));
      if (tipo === 'perdeu' && id) return String(RECEITAS[m.coisas![id]!].partes - contar(m.coisas![id]!, a.coisas[id]!.vale));
      if (tipo === 'total' && id) return String(RECEITAS[m.coisas![id]!].partes);
      if (tipo === 'tarifa') return `R$ ${m.tarifa ?? 0}`;
      if (tipo === 'estrelas') return String(a.marcas.estrelas ?? 0);
      if (tipo === 'batidas') return String(a.batidas);
      if (tipo === 'minutos') return String(Math.max(1, Math.round(a.durou / 60)));
      return tudo;
    });
  }

  /** Missões que o jogador pode começar agora, na ordem do catálogo. */
  disponiveis(catalogo: readonly Missao[]): Missao[] {
    const c = this.caderno;
    return catalogo.filter((m) => {
      if (c.feitas[m.id] || c.ativa?.missao === m.id || c.paradas.some((p) => p.missao === m.id)) return false;
      const { feitas = [], marca, relacao: minimo = {}, dias, turnos = 0 } = m.pede ?? {};
      if ((dias && !dias.includes((c.dia.n - 1) % 7)) || turnosFeitos(c.dia) < turnos) return false;
      return feitas.every((f) => c.feitas[f]) && (!marca || c.marcas[marca]) && Object.entries(minimo).every(([q, v]) => relacao(c, q) >= v);
    });
  }
}

type Pergunta = Extract<Efeito, { pergunta: string }>;

/** Todas as perguntas que podem aparecer numa missão, sempre na mesma ordem. */
function perguntasDe(m: Missao): Pergunta[] {
  const saida: Pergunta[] = [];
  const olhar = (l: readonly Efeito[]): void => {
    for (const e of l) {
      if ('pergunta' in e) {
        saida.push(e);
        for (const o of e.opcoes) olhar(o.faz ?? []);
      } else if ('julga' in e) for (const j of e.julga) olhar(j.faz);
    }
  };
  for (const c of Object.values(m.cenas)) for (const l of [c.entra ?? [], ...c.acontece.map((x) => x.faz)]) olhar(l);
  for (const x of [...(m.sempre ?? []), ...COMUM.sempre]) olhar(x.faz);
  return saida;
}

/** Número fixo de cada id: os lugares de uma missão saem iguais toda vez. */
export function sementeDe(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}
