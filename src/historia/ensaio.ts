import { type Caderno, cadernoNovo } from './caderno';
import type { CidadeDaHistoria } from './lugares';
import { type Fim, Motor } from './motor';
import type { PontoRota } from './ruas';
import { capacidadeDe, gasto } from '../fisica/tanque';
import { litrosPara } from './tanque';
import type { Condicao, Leitura, Lugar, Missao, MundoDaHistoria, RodaNome } from './tipos';

/*
 * Piloto de ensaio: joga uma missão sozinho, sem física nem tela, andando pelas ruas como carro num trilho.
 * Serve para provar que uma missão tem como dar certo (o gerador usa) e que dirigir mal muda o final (os testes usam).
 */

/** Como o piloto dirige. */
export interface Tocada {
  /** km/h na reta. */
  ate: number;
  /** m/s² de arrancada, de freada e de lado na curva. */
  acelera: number;
  freia: number;
  curva: number;
  /** Metros entre uma batida e outra. */
  bate?: number;
  /** Solavanco, em m/s²: quem não desvia de buraco. */
  pulo?: number;
}

export const TOCADAS = {
  calma: { ate: 38, acelera: 1.3, freia: 1.5, curva: 1.5 },
  esperta: { ate: 52, acelera: 2.6, freia: 3, curva: 2.6 },
  bruta: { ate: 80, acelera: 5.5, freia: 8.5, curva: 7, bate: 160, pulo: 5 },
} as const satisfies Record<string, Tocada>;

/** Resposta escolhida para cada pergunta: recebe as opções e devolve o id, ou nulo para deixar o tempo passar. */
export type Responde = (opcoes: readonly { id: string; texto: string }[]) => string | null;

export interface Plano {
  tocada?: Tocada;
  responde?: Responde;
  caderno?: Caderno;
  /** Onde o carro começa; sem isto, na frente de casa. */
  em?: Lugar;
  dt?: number;
  /** Passa no posto quando o combustível não dá para o caminho. */
  abastece?: boolean;
}

interface Pose { x: number; z: number; rumo: number }

const volta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const degrau = (v: number) => v * v * (3 - 2 * v);
const A_PE = 1.7;
/** O carro do ensaio: litros que cabem e com quantos ele começa. */
const FICHA = { massa: 1275, tanque: 47 };
const CABEM = capacidadeDe(FICHA);
const COMECA_COM = 0.45 * CABEM;
/** Com uma nota de vinte entram estes litros. */
const DE_VINTE = 3.2;

export class Ensaio implements MundoDaHistoria {
  readonly motor: Motor;
  tocada: Tocada;
  responde: Responde;
  fim: Fim | null = null;
  /** Tudo que foi dito e escrito, na ordem. */
  readonly conversa: { quem: string; texto: string }[] = [];
  tempo = 0;
  metros = 0;
  toques = 0;
  pe: { x: number; z: number } | null = null;
  volante = 'meu';
  peso = 0;
  /** Litros no carro dele. */
  tanque = COMECA_COM;
  readonly carros: Record<string, Pose> = {};
  private readonly dt: number;
  private readonly abastece: boolean;
  private y = 0;
  private v = 0;
  private aceleracao = 0;
  private pancada = 0;
  private batida = 0;
  private pulo = 0;
  private pressao: [number, number, number, number] = [1, 1, 1, 1];

  constructor(readonly cidade: CidadeDaHistoria, missaoDe: (id: string) => Missao | null, plano: Plano = {}) {
    this.dt = plano.dt ?? 0.1;
    this.abastece = plano.abastece ?? false;
    this.tocada = plano.tocada ?? TOCADAS.calma;
    this.responde = plano.responde ?? ((o) => o[0]!.id);
    this.motor = new Motor(plano.caderno ?? cadernoNovo(), cidade, this, missaoDe);
    const l = plano.em ?? this.motor.caderno.casa!;
    this.carros.meu = { x: l.x, z: l.z, rumo: l.rumo };
    this.motor.ouvintes = {
      falou: (quem, texto) => void this.conversa.push({ quem, texto }),
      recado: (quem, texto) => void this.conversa.push({ quem, texto }),
      acabou: (f) => void (this.fim = f),
      mudou: () => undefined,
    };
    this.passo();
  }

  porPressao(roda: RodaNome | 'todos', relacao: number): void {
    (['de', 'dd', 'te', 'td'] as const).forEach((r, i) => (roda === r || roda === 'todos') && (this.pressao[i] = relacao));
  }

  porPeso(kg: number): void {
    this.peso = kg;
  }

  porTanque(litros: number): void {
    this.tanque = litros;
  }

  porTanquePara(metros: number): void {
    this.tanque = litrosPara(metros, FICHA);
  }

  /** O dos outros anda sempre. */
  get ligado(): boolean {
    return this.volante !== 'meu' || this.tanque > 0;
  }

  porCarro(id: string, _carro: unknown, onde: Pose): void {
    this.carros[id] = { ...onde };
  }

  tirarCarro(id: string): void {
    // quem está dentro do carro que some continua a pé, ao lado do dele
    if (this.volante === id) {
      this.volante = 'meu';
      this.v = 0;
    }
    delete this.carros[id];
  }

  get aqui(): Pose {
    return this.carros[this.volante]!;
  }

  private passo(): void {
    const c = this.aqui;
    this.tempo += this.dt;
    if (this.volante === 'meu' && !this.pe && this.tanque > 0) this.tanque = Math.max(0, this.tanque - gasto(3500 + Math.abs(this.v) * (400 + 1000 * Math.max(0, this.aceleracao)), this.dt, FICHA));
    const { meu: _, ...carros } = this.carros;
    const l: Leitura = {
      dt: this.dt, x: c.x, y: this.y, z: c.z, rumo: c.rumo, velocidade: this.v, acelerador: this.v > 0.2 ? Math.max(0, Math.min(1, this.aceleracao / 4 + 0.08 + this.v * this.v * 0.0014)) : 0, marcha: this.v < 0 ? 'R' : 'D', freioMao: false,
      toques: this.toques, pancada: this.pancada, pulo: this.v > 4 ? this.pulo : 0, pe: this.pe, carro: this.volante, carros, tanque: this.volante === 'meu' ? this.tanque : COMECA_COM, pressao: [...this.pressao],
    };
    this.motor.passo(l);
  }

  /** Fica parado até a condição valer; falso se o tempo acabou antes. */
  esperar(ate: () => boolean, segundos: number): boolean {
    this.v = this.aceleracao = 0;
    for (let t = 0; t < segundos; t += this.dt) {
      if (this.fim || ate()) return true;
      this.passo();
    }
    return ate();
  }

  /** Dirige até o lugar e encosta. Para no caminho se `muda` avisar ou se a missão acabar. */
  ir(l: Pose, muda: () => boolean = () => false): boolean {
    const caminho = trilho(this.cidade, this.aqui, l, this.tocada);
    if (!caminho) return false;
    const { pontos, limite } = caminho;
    const total = pontos.at(-1)!.m;
    this.pulo = this.tocada.pulo ?? 0.4;
    let [m, k] = [0, 1];
    let parou = false;
    this.v = 0;
    while (m < total - 0.05) {
      if (this.fim || muda()) {
        // solta o que ia fazer: freia na boa e deixa quem manda decidir
        parou = true;
        break;
      }
      while (k < pontos.length - 1 && pontos[k]!.m < m) k++;
      const [a, b] = [pontos[k - 1]!, pontos[k]!];
      const f = Math.min(1, Math.max(0, (m - a.m) / (b.m - a.m || 1)));
      // olha um passo à frente para já estar freando quando o limite cai
      const alvo = this.ligado ? Math.min(limite[k - 1]! + (limite[k]! - limite[k - 1]!) * f, Math.sqrt(2 * this.tocada.freia * Math.max(0.01, total - m))) : 0;
      const nova = Math.max(0.15, Math.min(alvo, this.v + this.tocada.acelera * this.dt));
      this.aceleracao = (nova - this.v) / this.dt;
      if (!this.ligado && this.v < 0.3) {
        parou = !this.esperar(() => this.ligado, 60);
        if (parou) break;
        continue;
      }
      this.v = this.ligado ? nova : Math.max(0, this.v - 1.2 * this.dt);
      m += this.v * this.dt;
      this.metros += this.v * this.dt;
      const c = this.aqui;
      c.x = a.x + (b.x - a.x) * f;
      c.z = a.z + (b.z - a.z) * f;
      this.y = a.y + (b.y - a.y) * f;
      c.rumo = a.rumo + volta(b.rumo - a.rumo) * f;
      this.pancada = 0;
      this.batida += this.v * this.dt;
      if (this.tocada.bate && this.batida > this.tocada.bate) {
        this.batida = 0;
        this.toques++;
        this.pancada = 3;
      }
      this.passo();
    }
    while (parou && this.v > 0 && !this.fim) {
      const c = this.aqui;
      this.v = Math.max(0, this.v - this.tocada.freia * this.dt);
      c.x += Math.sin(c.rumo) * this.v * this.dt;
      c.z += Math.cos(c.rumo) * this.v * this.dt;
      this.passo();
    }
    this.v = this.aceleracao = this.pancada = 0;
    return !parou;
  }

  descer(): void {
    const c = this.aqui;
    this.pe = { x: c.x + Math.cos(c.rumo) * 1.4, z: c.z - Math.sin(c.rumo) * 1.4 };
    this.v = 0;
    this.passo();
  }

  andar(l: { x: number; z: number }, muda: () => boolean = () => false): boolean {
    if (!this.pe) this.descer();
    for (;;) {
      if (this.fim || muda()) return false;
      const p = this.pe!;
      const d = Math.hypot(l.x - p.x, l.z - p.z);
      if (d < 0.8) return true;
      const f = Math.min(1, (A_PE * this.dt) / d);
      p.x += (l.x - p.x) * f;
      p.z += (l.z - p.z) * f;
      this.passo();
    }
  }

  /** Vai a pé até o carro e assume o volante dele. */
  pegar(id: string): boolean {
    const c = this.carros[id];
    if (!c || !this.andar({ x: c.x + Math.cos(c.rumo) * 1.4, z: c.z - Math.sin(c.rumo) * 1.4 })) return false;
    this.volante = id;
    this.pe = null;
    this.passo();
    return true;
  }

  /** Joga a missão até o fim ou até o tempo acabar, só com o que o jogador também sabe: a cena, o destino e as perguntas. */
  jogar(id: string, segundos = 900): Fim | null {
    this.motor.comecar(id);
    return this.seguir(segundos);
  }

  seguir(segundos = 900): Fim | null {
    const ate = this.tempo + segundos;
    const estado = () => `${this.motor.ativa?.cena}|${this.motor.ativa?.destinos.join()}|${this.motor.ativa?.pergunta?.n ?? ''}`;
    let feito = '';
    while (!this.fim && this.tempo < ate) {
      const a = this.motor.ativa!;
      const agora = estado();
      const mudou = () => estado() !== agora || this.tempo >= ate;
      if (a.pergunta) {
        this.esperar(() => false, 1.5);
        const o = this.motor.ativa?.pergunta && this.responde(this.motor.ativa.pergunta.opcoes);
        if (o) this.motor.responder(o);
        else this.esperar(() => !this.motor.ativa?.pergunta || this.tempo >= ate, 60);
        continue;
      }
      const outro = carroPedido(this.motor.atual?.cenas[a.cena]?.acontece.map((x) => x.quando) ?? []);
      const alvo = this.maisPerto();
      if (this.abastece && alvo && this.volante === 'meu' && this.tanque < litrosPara(this.cidade.metros(this.aqui, alvo), FICHA) * 1.3 + 0.2) this.abastecer();
      if (alvo && Math.hypot(alvo.x - this.aqui.x, alvo.z - this.aqui.z) > 5) {
        if (!this.ir(alvo, mudou) && !mudou()) return null;
        continue;
      }
      if (alvo && feito !== agora && this.naBomba(alvo)) {
        feito = agora;
        continue;
      }
      if (this.esperar(mudou, 12)) continue;
      if (outro && outro !== this.volante) {
        this.pegar(outro);
        continue;
      }
      if (feito === agora) {
        // já fez tudo que havia para fazer aqui: resta ver o tempo passar
        this.esperar(mudou, 30);
        continue;
      }
      feito = agora;
      if (alvo && this.andar(alvo.porta, mudou)) this.esperar(mudou, 6);
      this.pegar(this.volante);
    }
    return this.fim;
  }

  /** Vai ao posto e completa, como qualquer um faria. */
  private abastecer(): void {
    if (this.ir(this.cidade.marco('posto'))) this.encher(true);
  }

  /** Se o destino é o posto, põe gasolina: tudo, vinte reais ou nada, conforme quem responde. */
  private naBomba(l: Lugar): boolean {
    const posto = this.cidade.marco('posto');
    if (this.volante !== 'meu' || Math.hypot(l.x - posto.x, l.z - posto.z) > 5) return false;
    const pedido = this.responde([{ id: 'cheio', texto: 'Completa' }, { id: 'vinte', texto: 'Põe vinte reais' }, { id: 'nada', texto: 'Só parei para olhar' }]);
    if (pedido !== 'cheio' && pedido !== 'vinte') return false;
    this.encher(pedido === 'cheio');
    return true;
  }

  private encher(tudo: boolean): void {
    this.tanque = tudo ? CABEM : Math.min(CABEM, this.tanque + DE_VINTE);
    this.motor.servido({ tipo: 'abastecer', encheu: tudo });
    this.esperar(() => false, 1);
  }

  private maisPerto(): Lugar | null {
    const c = this.aqui;
    const l = this.motor.destinos.map((v) => ({ v, d: this.cidade.metros(c, v) })).sort((a, b) => a.d - b.d);
    return l[0]?.v ?? null;
  }
}

/** A linha a seguir pela rua de um lugar a outro, já alisada, com o rumo e a maior velocidade de cada ponto. */
export function trilho(cidade: CidadeDaHistoria, c: Pose, l: Pose, t: Tocada): { pontos: (PontoRota & { rumo: number })[]; limite: number[] } | null {
  const { ruas } = cidade;
  const de = cidade.naRua(c);
  const r = ruas.rota(de, cidade.naRua(l), Math.cos(c.rumo - ruas.eixo(de.peca, de.s).rumo) >= 0 ? 1 : -1) ?? ruas.rota(de, cidade.naRua(l));
  if (!r) return null;
  let p = ruas.pontos(r, 1).map((v) => ({ ...v, rumo: 0 }));
  if (p.length < 3) p = [0, 0.25, 0.5, 0.75, 1].map((f) => ({ x: c.x + (l.x - c.x) * f, z: c.z + (l.z - c.z) * f, y: p[0]!.y, m: 0, peca: p[0]!.peca, rumo: 0 }));
  // sai da guia e volta para ela aos poucos
  const n = p.length;
  const sai = Math.min(16, Math.floor(n / 2));
  const [dx0, dz0] = [c.x - p[0]!.x, c.z - p[0]!.z];
  const [dx1, dz1] = [l.x - p[n - 1]!.x, l.z - p[n - 1]!.z];
  // os últimos metros são retos, já junto à guia
  const s = (v: number) => (v >= sai ? 0 : 1 - degrau(Math.max(0, v - 4) / Math.max(1, sai - 4)));
  p.forEach((q, i) => {
    const [f0, f1] = [s(i), s(n - 1 - i)];
    q.x += dx0 * f0 + dx1 * f1;
    q.z += dz0 * f0 + dz1 * f1;
  });
  // o eixo gravado tem quinas pequenas que um carro de verdade não faz
  for (let vez = 0; vez < 6; vez++) p = p.map((q, i) => (i === 0 || i === n - 1 ? q : { ...q, x: (p[i - 1]!.x + 2 * q.x + p[i + 1]!.x) / 4, z: (p[i - 1]!.z + 2 * q.z + p[i + 1]!.z) / 4 }));
  p.forEach((q, i) => {
    const [a, b] = [p[Math.max(0, i - 1)]!, p[Math.min(n - 1, i + 1)]!];
    q.rumo = Math.atan2(b.x - a.x, b.z - a.z);
    q.m = i === 0 ? 0 : p[i - 1]!.m + Math.hypot(q.x - p[i - 1]!.x, q.z - p[i - 1]!.z);
  });
  const limite = p.map((q, i) => {
    const [a, b] = [p[Math.max(0, i - 2)]!, p[Math.min(n - 1, i + 2)]!];
    const dobra = Math.abs(volta(b.rumo - a.rumo)) / Math.max(0.5, b.m - a.m);
    return i === n - 1 ? 0.3 : Math.max(1.2, Math.min(t.ate / 3.6, Math.sqrt(t.curva / Math.max(1e-4, dobra))));
  });
  for (let i = n - 2; i >= 0; i--) limite[i] = Math.min(limite[i]!, Math.sqrt(limite[i + 1]! ** 2 + 2 * t.freia * (p[i + 1]!.m - p[i]!.m)));
  return { pontos: p, limite };
}

/** Qual carro a cena está esperando que o jogador pegue, se algum. */
function carroPedido(condicoes: readonly Condicao[]): string | null {
  for (const c of condicoes) {
    if ('volante' in c && c.volante !== 'meu') return c.volante;
    const dentro = 'e' in c ? carroPedido(c.e) : 'ou' in c ? carroPedido(c.ou) : null;
    if (dentro) return dentro;
  }
  return null;
}
