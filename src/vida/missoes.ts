import type { PontoDeGente } from '../marcos/conhecidos/marco';
import { NA_FRENTE } from '../pessoas/assento';
import type { Missoes as DaMultidao, Multidao } from '../pessoas/mente/multidao';
import type { Pessoa } from '../pessoas/mente/pessoa';
import { distancia } from '../pessoas/mente/plano';
import { type Caminhos, type Lugar, passeiosPerto, trajetoLivre } from '../pessoas/mente/rede';
import type { Porta } from '../real/portas';
import type { P2 } from '../transito/linha';
import { PERTO_DA_CALCADA, type Relogio, type Roteiro, esperar, ocupada, paraDentro, reto, seguir, sumir, virar } from './andar';

/** O que a física sabe do chão. Nulo: ainda não carregou ali. */
export interface Terreno {
  /** Altura do chão logo abaixo deste ponto. */
  abaixo(x: number, y: number, z: number): number | null;
  /** Dá para andar reto de um ponto ao outro? */
  livre(de: P2, ate: P2): boolean | null;
}

/** Da calçada até o banco, no máximo, em metros. */
const ATE_O_BANCO = 14;
/** Ninguém surge sentado mais perto do que isto de quem joga. */
const COLADO = 14;
/** Quem joga anda tanto, em metros, até as portas de perto serem escolhidas de novo. */
const MUDOU = 12;
/** Segundos para sentar, e para levantar. */
const SENTA = 1.1;
/** Em até tantos segundos sai quem esperava lá dentro: não vêm todos de uma vez. */
const SAEM = 20;
/** Com tantos lugares livres por perto, dois terços de quem chega já aparecem num deles. */
const FARTURA = 16;

/** Quanto da gente vai acompanhada, quanto demora a vez de cada um falar, de que longe um conhecido vem se juntar e a que distância um já se perdeu do outro. */
const DUPLAS = { parte: 0.3, vez: [2.5, 4], chama: 9, larga: 3 } as const;
const DE_PROSA: ReadonlySet<Pessoa['gesto']> = new Set([null, 'conversar', 'ouvir', 'celular', 'telefone']);

/** Os lugares de ir: a porta de uma loja, um banco da praça, uma vitrine. Cada pessoa da rua tem sempre um. */
export class Missoes implements DaMultidao {
  portas: readonly Porta[] = [];
  /** Bancos e cantos em que cabe gente. */
  lugares: readonly PontoDeGente[] = [];
  /** Quantos ficam na rua. Os outros esperam a vez dentro de algum lugar. */
  limite = Infinity;
  /** Alguém apareceu de uma vez noutro lugar: o desenho dele tem de ir junto. */
  aoSurgir: (p: Pessoa) => void = () => undefined;
  /** Quantos já entraram numa porta, sentaram num banco (ou ficaram num canto da praça) e olharam uma vitrine. */
  readonly contas = { portas: 0, bancos: 0, vitrines: 0, prosas: 0 };
  terreno: Terreno = { abaixo: () => null, livre: () => true };
  /** Este ponto fica no asfalto? Ninguém corta a rua fora da faixa para chegar a um banco. */
  naPista: (x: number, z: number) => boolean = () => false;
  private readonly roteiros = new Map<Pessoa, Roteiro>();
  /** Quem está na rua por conta de outro. */
  readonly emprestadas = new Set<Pessoa>();
  private readonly ocupados = new Set<PontoDeGente>();
  /** Quem já tem companhia, ou a espera, e quem é ela. */
  private readonly chamados = new Map<Pessoa, Pessoa>();
  private readonly r: Relogio = { dt: 0, daMultidao: true };
  private caminhos: Caminhos;
  /** O caminho da calçada até cada lugar; nulo se não há. */
  private readonly acessos = new Map<PontoDeGente, { de: Lugar; pontos: P2[] } | null>();
  /** O pedaço de calçada em frente a cada porta. */
  private emFrente = new WeakMap<Porta, Lugar | null>();
  private olhou: { x: number; z: number; portas: readonly Porta[]; lista: readonly Porta[] } = { x: Infinity, z: 0, portas: [], lista: [] };
  /** Achar caminho é uma conta grande: um por passo. */
  private vez = true;

  constructor(private readonly gente: Multidao) {
    this.caminhos = gente.caminhos;
  }

  passo(dt: number, gente: Iterable<Pessoa>): void {
    if (this.caminhos !== this.gente.caminhos) {
      this.caminhos = this.gente.caminhos;
      this.acessos.clear();
      this.emFrente = new WeakMap();
      this.olhou.x = Infinity;
    }
    this.r.dt = dt;
    this.vez = true;
    for (const p of gente) {
      if (p.guia === 'cena') Object.assign(p.antes, { x: p.x, z: p.z, rumo: p.rumo });
      // quem ainda não entrou na vida da rua não tem o que fazer
      this.roteiros.get(p)?.next();
    }
  }

  /**
   * Foi parar noutro lugar da calçada sem ninguém ver, ou acaba de entrar na vida da rua (`aVista`): larga o que fazia
   * e, se há bancos por ali, já aparece num deles. Quem passa da conta espera dentro de algum lugar.
   */
  recomecar(p: Pessoa, aVista = false): void {
    this.interromper(p);
    p.guia = 'mente';
    if (this.naRua(p) >= this.limite) return this.aguardar(p);
    const l = this.lugarPronto(p, aVista);
    if (l) this.instalar(p, l);
    const o = !l && p.sorte() < 0.6 ? this.companhia(p, (q) => aVista || !!this.gente.arredor?.escondido(q.x, q.z)) : null;
    if (o) this.porJunto(p, o);
    this.roteiros.set(p, this.viver(p, l ? this.ocupar(p, l, true) : o && this.acompanhar(p, o)));
  }

  /** Está dentro de algum lugar, e logo sai por uma porta perto de quem joga, se couber mais alguém na rua. */
  aguardar(p: Pessoa): void {
    this.emprestadas.delete(p);
    this.interromper(p);
    sumir(p);
    this.roteiros.set(p, this.viver(p, this.sair(p, null, p.sorte() * SAEM)));
  }

  /** Deixa de viver por conta própria: quem chama é que a leva. */
  emprestar(p: Pessoa): void {
    this.interromper(p);
    this.roteiros.delete(p);
    this.emprestadas.add(p);
    p.guia = 'cena';
  }

  /** Volta a viver por conta própria daqui de onde está, à vista de todos. */
  seguirDaqui(p: Pessoa): void {
    this.emprestadas.delete(p);
    p.guia = 'mente';
    this.roteiros.set(p, this.viver(p, null));
  }

  /** Larga o que fazia. Quem ia se juntar a alguém pode nem ter começado. */
  private interromper(p: Pessoa): void {
    this.roteiros.get(p)?.return();
    for (const [o, q] of this.chamados) if (q === p) this.chamados.delete(o);
  }

  /** Quantas pessoas se veem na rua, sem contar esta. */
  private naRua(menos: Pessoa): number {
    let n = 0;
    for (const p of this.roteiros.keys()) if (p !== menos && p.guia !== 'fora') n++;
    return n;
  }

  private *viver(p: Pessoa, comeco: Roteiro | null): Roteiro {
    if (comeco) yield* comeco;
    for (;;) {
      yield* this.escolher(p);
      yield;
    }
  }

  /** Alguém que vai sozinho pela calçada, se ainda cabe mais uma dupla na rua. */
  private companhia(p: Pessoa, serve: (o: Pessoa) => boolean): Pessoa | null {
    const naRua = [...this.roteiros.keys()].filter((o) => o.guia !== 'fora');
    if ((this.chamados.size + 1) * 2 > naRua.length * DUPLAS.parte) return null;
    const deDupla = new Set([...this.chamados].flat());
    const o = naRua.find((o) => o !== p && o.guia === 'mente' && !o.caida && !o.parada && !o.esperando && !o.naPista && !deDupla.has(o) && serve(o)) ?? null;
    if (o) this.chamados.set(o, p);
    return o;
  }

  /** Aparece na calçada um passo atrás desta pessoa. */
  private porJunto(p: Pessoa, o: Pessoa): void {
    const a = this.caminhos.achar(o.x, o.z);
    const metros = a.metros > 1.2 ? a.metros - 0.9 : Math.min(this.caminhos.metros(a.passeio), a.metros + 0.9);
    const e = this.caminhos.ir({ ...a, metros }, { ...a, metros: metros + 0.01 })!.em(0);
    p.largar(e.x, e.z, o.rumo);
  }

  /** Vai ao lado de um conhecido, de conversa, até ele chegar aonde ia. */
  private *acompanhar(p: Pessoa, o: Pessoa): Roteiro {
    const { r } = this;
    const dele = o.ritmo;
    try {
      for (let t = 0; !o.trajeto && t < 8; t += r.dt) yield;
      p.par = o;
      o.ritmo = Math.min(p.ritmo, dele);
      o.distraida = o.chamada = p.distraida = p.chamada = false;
      let [vez, falta, longe, junto] = [0, 0, 0, false];
      while (o.trajeto && o.guia === 'mente' && p.guia === 'mente' && !o.caida && !p.caida && longe < (junto ? 1 : 8)) {
        const d = Math.hypot(o.x - p.x, o.z - p.z);
        junto ||= d < 1.4;
        longe = d > (junto ? DUPLAS.larga : 1.4) ? longe + r.dt : 0;
        if (d < 2.2 && DE_PROSA.has(p.gesto) && DE_PROSA.has(o.gesto)) {
          if ((falta -= r.dt) <= 0) {
            vez = 1 - vez;
            falta = DUPLAS.vez[0] + p.sorte() * DUPLAS.vez[1];
            const [fala, ouve] = vez ? [p, o] : [o, p];
            fala.fazer('conversar', falta);
            ouve.fazer('ouvir', falta);
            this.contas.prosas++;
          }
          // no começo da vez, um olha para o outro; depois, para o caminho
          if (falta % 3 > 1.4) for (const [a, b] of [[p, o], [o, p]] as const) a.fitar([b.x, b.cabeca[1], b.z], 0.1);
        }
        yield;
      }
    } finally {
      if (p.par && !p.caida && !p.gesticulando) p.fazer('acenar');
      p.par = null;
      o.ritmo = dele;
      this.chamados.delete(o);
    }
  }

  private escolher(p: Pessoa): Roteiro {
    const u = p.sorte();
    // na mesma calçada: ninguém atravessa a rua por fora da faixa para dizer oi
    const { passeio } = this.caminhos.achar(p.x, p.z);
    const amigo = u > 0.45 && u < 0.7 && this.companhia(p, (o) => !!o.trajeto && o.trajeto.total - o.s > 25 && Math.hypot(o.x - p.x, o.z - p.z) < DUPLAS.chama && this.caminhos.achar(o.x, o.z).passeio === passeio);
    if (amigo) return this.acompanhar(p, amigo);
    const banco = u < 0.25 && this.bancoLivre(p);
    if (banco) return this.irAoBanco(p, banco);
    const portas = this.portasPerto().filter((q) => Math.hypot(q.x - p.x, q.z - p.z) > 15);
    const loja = um(p, portas.filter((q) => q.tipo !== 'casa' && q.tipo !== 'predio'));
    if (loja && u < 0.42) return this.verVitrine(p, loja);
    const porta = loja && p.sorte() < 0.7 ? loja : um(p, portas);
    if (porta && u < 0.86) return this.entrar(p, porta);
    return this.passar(p);
  }

  /** Vai pela calçada até um lugar, um caminho por passo de cada vez. */
  private *ir(p: Pessoa, ate: Lugar): Roteiro<boolean> {
    while (!this.vez) yield;
    this.vez = false;
    // cada um no seu canto da calçada, e um ou outro no celular
    p.lado = (p.sorte() < 0.5 ? -1 : 1) * (0.3 + p.sorte() * 0.6);
    const u = p.sorte();
    p.distraida = u < 0.16;
    p.chamada = u > 0.92;
    const chegou = yield* seguir(p, () => this.caminhos.ir(this.caminhos.achar(p.x, p.z), ate));
    p.distraida = p.chamada = false;
    return chegou;
  }

  /** De passagem: vai longe, e às vezes para um pouco quando chega. */
  private *passar(p: Pessoa): Roteiro {
    if (!this.caminhos.rede.passeios.length || !(yield* this.ir(p, this.gente.lugar(p)))) return yield* esperar(this.r, 2);
    if (p.sorte() < 0.4) yield* this.parar(p, 4 + p.sorte() * 9, p.sorte() < 0.6 ? 'celular' : 'cintura', p.rumo + (p.sorte() - 0.5) * 2.4);
  }

  private *parar(p: Pessoa, segundos: number, gesto: Pessoa['gesto'], rumo: number): Roteiro {
    p.ficar(segundos, gesto, rumo);
    while (p.parada) yield;
  }

  /** Para em frente a uma loja, de um lado da porta, e olha para dentro. */
  private *verVitrine(p: Pessoa, porta: Porta): Roteiro {
    const { passeio, metros } = this.naCalcada(porta)!;
    const ate = metros + (p.sorte() < 0.5 ? -1 : 1) * (1.4 + p.sorte());
    const l = { passeio, metros: Math.min(this.caminhos.metros(passeio) - 0.2, Math.max(0.2, ate)) };
    if (!(yield* this.ir(p, l))) return;
    this.contas.vitrines++;
    yield* this.parar(p, 5 + p.sorte() * 8, p.sorte() < 0.4 ? 'bracos' : null, porta.rumo + Math.PI);
  }

  /** Entra, faz o que tinha de fazer e volta à rua. */
  private *entrar(p: Pessoa, porta: Porta): Roteiro {
    if (!(yield* this.ir(p, this.naCalcada(porta)!))) return;
    yield* reto(this.r, p, [[porta.x, porta.z], paraDentro(porta)]);
    sumir(p);
    this.contas.portas++;
    yield* this.sair(p, porta, 15 + p.sorte() * 75);
  }

  /** Está lá dentro. Sai pela porta por que entrou ou, se quem joga já foi embora dali, por outra perto dele. */
  private *sair(p: Pessoa, veio: Porta | null, segundos: number): Roteiro {
    yield* esperar(this.r, segundos);
    for (;; yield* esperar(this.r, 0.5 + p.sorte())) {
      if (this.naRua(p) >= this.limite) continue;
      const portas = this.portasPerto();
      const porta = veio && portas.includes(veio) ? veio : um(p, portas);
      if (porta && this.impedida(porta)) continue;
      const onde = porta ? ([...paraDentro(porta), porta.rumo] as const) : this.gente.arredor?.lugar(this.gente.foco!);
      if (!onde) continue;
      p.largar(...onde);
      p.guia = 'cena';
      p.sacolas = { E: porta && porta.tipo !== 'casa' && porta.tipo !== 'predio' && p.sorte() < 0.4 ? 1 : 0, D: 0 };
      this.aoSurgir(p);
      if (porta) yield* reto(this.r, p, [[porta.x, porta.z]]);
      p.guia = 'mente';
      return;
    }
  }

  /** Tem alguém ou um carro bem na frente da porta. */
  private impedida({ x, z }: Porta): boolean {
    return this.gente.pessoas.some((o) => Math.hypot(o.x - x, o.z - z) < 0.9) || this.gente.carros.some((c) => distancia(c.forma, x, z).d < 0.5);
  }

  /** As portas em volta de quem joga em que se entra a pé, direto da calçada. */
  private portasPerto(): readonly Porta[] {
    const { x, z, raio } = this.gente.foco!;
    if (this.olhou.portas !== this.portas || Math.hypot(x - this.olhou.x, z - this.olhou.z) > MUDOU) {
      const lista = this.portas.filter((p) => !p.aberto && Math.hypot(p.x - x, p.z - z) < raio + MUDOU && this.naCalcada(p));
      this.olhou = { x, z, portas: this.portas, lista };
    }
    return this.olhou.lista;
  }

  private naCalcada(p: Porta): Lugar | null {
    let l = this.emFrente.get(p);
    if (l === undefined) {
      const a = passeiosPerto(this.caminhos.rede, p.x, p.z, PERTO_DA_CALCADA).size ? this.caminhos.achar(p.x, p.z) : null;
      this.emFrente.set(p, (l = a && a.longe < PERTO_DA_CALCADA ? a : null));
    }
    return l;
  }

  /** Os bancos e os cantos vazios em volta de quem joga. Onde se brinca é de criança, e não há criança na rua. */
  private vazios(): PontoDeGente[] {
    const { x, z, raio } = this.gente.foco!;
    return this.lugares.filter((l) => l.tipo !== 'brincar' && !this.ocupados.has(l) && Math.hypot(l.x - x, l.z - z) < raio);
  }

  /** Um lugar vazio em que alguém pode aparecer já sentado sem ninguém ver, ou nada. */
  private lugarPronto(p: Pessoa, aVista: boolean): PontoDeGente | null {
    const vazios = this.vazios();
    if (p.sorte() > Math.min(0.66, vazios.length / FARTURA)) return null;
    const { x, z } = this.gente.foco!;
    for (let i = 0; i < 6; i++) {
      const l = um(p, vazios);
      if (l && (aVista || (Math.hypot(l.x - x, l.z - z) > COLADO && this.gente.arredor?.escondido(l.x, l.z)))) return l;
    }
    return null;
  }

  /** Um lugar vazio aonde dá para ir da calçada. */
  private bancoLivre(p: Pessoa): PontoDeGente | null {
    const vazios = this.vazios();
    for (let i = 0; i < 3; i++) {
      const l = um(p, vazios);
      if (l && this.acesso(l)) return l;
    }
    return null;
  }

  private acesso(l: PontoDeGente): { de: Lugar; pontos: P2[] } | null {
    const tem = this.acessos.get(l);
    if (tem !== undefined) return tem;
    const fim = emPe(l);
    const { longe, ...de } = this.caminhos.achar(...fim);
    if (longe < ATE_O_BANCO) {
      const { x, z } = this.caminhos.ir(de, { ...de, metros: de.metros + 0.01 })!.em(0);
      // reto, ou dando a volta por um lado do banco
      for (const volta of [[], [ponto(l, 1.5, 0.7)], [ponto(l, -1.5, 0.7)]]) {
        const pontos: P2[] = [[x, z], ...volta, fim];
        if (pontos.slice(1).some((q, i) => this.cortaARua(pontos[i]!, q))) continue;
        const passa = pontos.slice(1).map((q, i) => this.terreno.livre(pontos[i]!, q));
        if (passa.includes(null)) return null;
        if (!passa.every(Boolean)) continue;
        const a = { de, pontos };
        this.acessos.set(l, a);
        return a;
      }
    }
    this.acessos.set(l, null);
    return null;
  }

  /** Um lugar vazio a menos de `raio` metros daqui, aonde se vai a pé pela calçada sem dar uma volta grande. */
  bancoPerto(x: number, z: number, raio: number, sorte: () => number): PontoDeGente | null {
    const vazios = this.lugares.filter((l) => l.tipo !== 'brincar' && !this.ocupados.has(l) && Math.hypot(l.x - x, l.z - z) < raio);
    const daqui = this.caminhos.achar(x, z);
    // a calçada dali não está na rede de quem anda
    if (daqui.longe > PERTO_DA_CALCADA) return null;
    for (let i = 0; i < 3 && vazios.length; i++) {
      const l = vazios[Math.floor(sorte() * vazios.length)]!;
      const a = this.acesso(l);
      if (a && (this.caminhos.ir(daqui, a.de)?.total ?? Infinity) < raio * 2) return l;
    }
    return null;
  }

  /** Quem veio de carro anda até este lugar, fica nele `segundos` e volta à calçada. O lugar já é dele desde que saiu de casa. */
  *passarUmTempo(p: Pessoa, l: PontoDeGente, r: Relogio, segundos: number): Roteiro {
    const a = this.acesso(l);
    const chegou = a && (yield* seguir(p, () => this.caminhos.ir(this.caminhos.achar(p.x, p.z), a.de))) && (yield* seguir(p, () => trajetoLivre([[p.x, p.z], ...a.pontos.slice(1)])));
    if (!chegou) return void this.ocupados.delete(l);
    this.contas.bancos++;
    yield* this.ocupar(p, l, false, r, segundos);
  }

  /** Marca o lugar para quem ainda vem, ou o devolve. */
  guardar(l: PontoDeGente, sim: boolean): void {
    if (sim) this.ocupados.add(l);
    else this.ocupados.delete(l);
  }

  private cortaARua([x, z]: P2, [a, b]: P2): boolean {
    const n = Math.ceil(Math.hypot(a - x, b - z) / 0.6);
    return Array.from({ length: n }, (_, i) => (i + 1) / n).some((u) => this.naPista(x + (a - x) * u, z + (b - z) * u));
  }

  private *irAoBanco(p: Pessoa, l: PontoDeGente): Roteiro {
    this.ocupados.add(l);
    try {
      const { de, pontos } = this.acesso(l)!;
      if (!(yield* this.ir(p, de)) || !(yield* seguir(p, () => trajetoLivre([[p.x, p.z], ...pontos.slice(1)])))) return;
      this.contas.bancos++;
      yield* this.ocupar(p, l, false);
    } finally {
      this.ocupados.delete(l);
    }
  }

  /** Põe a pessoa no lugar de uma vez, como quem já estava ali. */
  private instalar(p: Pessoa, l: PontoDeGente): void {
    this.ocupados.add(l);
    p.largar(...emPe(l), l.rumo);
    this.acomodar(p, l, 1);
  }

  private acomodar(p: Pessoa, l: PontoDeGente, u: number): void {
    const [x, z] = emPe(l);
    if (l.tipo === 'sentar') {
      // sem saber do chão dali, vale a altura de um banco
      const piso = Math.max(this.terreno.abaixo(x, l.y, z) ?? -Infinity, l.y - 0.47);
      Object.assign(p, { guia: 'cena', piso, assento: { x: l.x, y: l.y, z: l.z, rumo: l.rumo, piso, u } });
      return;
    }
    p.guia = 'mente';
    p.piso = l.y;
    p.ficar(Infinity, null, l.rumo);
    Object.assign(p.parada!, { x, z });
  }

  /** Fica no lugar por um tempo; se um carro a derrubar, volta para ele. De onde não se sai a pé, fica até quem joga ir embora. */
  private *ocupar(p: Pessoa, l: PontoDeGente, jaEstava: boolean, r = this.r, segundos = jaEstava && !this.acesso(l) ? Infinity : 40 + p.sorte() * 140): Roteiro {
    try {
      let muda = p.sorte() * 4;
      for (let t = 0; t < segundos; t += r.dt) {
        if (ocupada(p)) {
          yield;
          continue;
        }
        if (l.tipo === 'sentar' ? !p.assento : !p.parada) {
          if (l.tipo === 'sentar') {
            yield* reto(r, p, [emPe(l)]);
            yield* virar(r, p, l.rumo);
          }
          this.acomodar(p, l, 0);
        }
        if (p.assento && p.assento.u < 1) p.assento.u = Math.min(1, p.assento.u + r.dt / SENTA);
        else if ((muda -= r.dt) <= 0) muda = this.distrair(p);
        yield;
      }
      p.gesto = p.olhar = null;
      while (p.assento && (p.assento.u -= r.dt / SENTA) > 0) yield;
      p.assento = p.parada = p.piso = null;
    } finally {
      this.ocupados.delete(l);
    }
    const saida = this.acesso(l)?.pontos;
    if (saida) yield* seguir(p, () => trajetoLivre([[p.x, p.z], ...saida.slice(0, -1).reverse()]));
  }

  /** Quem está parado conversa com quem está do lado, mexe no celular, olha quem passa. Devolve por quantos segundos. */
  private distrair(p: Pessoa): number {
    const u = p.sorte();
    const tempo = 3 + p.sorte() * 6;
    const longe = (o: Pessoa) => (o === p || o.guia === 'fora' ? Infinity : Math.hypot(o.x - p.x, o.z - p.z));
    const doLado = this.gente.pessoas.find((o) => longe(o) < 1.6 && (o.assento || o.parada));
    p.olhar = null;
    if (doLado && u < 0.65) {
      p.fazer(doLado.gesto === 'conversar' ? 'ouvir' : 'conversar', tempo);
      p.fitar([doLado.x, doLado.assento ? 1.15 : doLado.cabeca[1], doLado.z], tempo);
      return tempo;
    }
    if (u < 0.35) {
      p.fazer('celular', tempo * 2.5);
      return tempo * 2.5;
    }
    if (u < 0.45) p.fazer(p.sorte() < 0.5 ? 'relogio' : 'cocar');
    const passa = this.gente.pessoas.find((o) => longe(o) < 12 && o.trajeto && (o.x - p.x) * Math.sin(p.rumo) + (o.z - p.z) * Math.cos(p.rumo) > 1);
    if (passa) p.fitar([passa.x, passa.cabeca[1], passa.z], 2.5);
    return passa ? 2.5 : tempo;
  }
}

function um<T>(p: Pessoa, l: readonly T[]): T | undefined {
  return l[Math.floor(p.sorte() * l.length)];
}

/** Um ponto em volta do lugar: para a esquerda e para a frente de quem está nele. */
const ponto = (l: PontoDeGente, lado: number, frente: number): P2 => [l.x + Math.cos(l.rumo) * lado + Math.sin(l.rumo) * frente, l.z - Math.sin(l.rumo) * lado + Math.cos(l.rumo) * frente];
/** Onde se fica em pé: no próprio lugar, ou na frente do banco. */
const emPe = (l: PontoDeGente): P2 => ponto(l, 0, l.tipo === 'sentar' ? NA_FRENTE : 0);
