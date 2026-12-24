import { geometriaDirecao } from '../src/fisica/direcao';
import { limitar, rumoDe } from '../src/fisica/matematica';
import { PASSO } from '../src/fisica/passo';
import { type Tocada, trilho } from '../src/historia/ensaio';
import type { CidadeDaHistoria } from '../src/historia/lugares';
import type { PontoRota } from '../src/historia/ruas';
import type { Lugar } from '../src/historia/tipos';
import type { ComandoCompleto } from '../src/jogo/partida';
import { type Objeto, SEM_GIRO } from '../src/mapa/objetos';
import type { Pose } from '../src/mapa/vaga';
import { Colisao, type Piso2D } from '../src/planejador/colisao';
import { recuar } from '../src/planejador/plano';
import { ir } from '../src/planejador/vagas';
import type { ConsultaCidade } from '../src/real/consulta';
import type { Passeio } from '../src/real/passeio';
import { Piloto, seguir } from './piloto';

/*
 * Alguém que dirige o carro do jogador pela cidade de ponta a ponta, só com volante, pedais e freio de mão: sai da vaga,
 * segue a rua na mão certa, para no sinal e atrás de quem está na frente, encosta para quem vem de frente passar, acha vaga
 * e para. Se toca em alguma coisa, dá ré e espera. Serve às provas do dia inteiro.
 */

/** Alguém ou algo no chão, visto como um disco. Um carro são três. */
export interface Vivo {
  x: number;
  z: number;
  vx: number;
  vz: number;
  raio: number;
  /** Para onde aponta, se é um carro do trânsito. */
  rumo?: number;
  /** É de um carro parado que o planejador já conhece pela forma. */
  daGuia?: true;
}

/** O que ele enxerga. */
export interface Rua {
  readonly passeio: Passeio;
  readonly cidade: CidadeDaHistoria;
  readonly consulta: ConsultaCidade;
  /** Quem anda por ali e os carros parados, menos o dele. */
  vivos(): Vivo[];
  /** Onde parar agora, com o sinal fechado para quem vai neste rumo. */
  fechados(): { x: number; z: number; rumo: number }[];
}

type Fase = 'pensando' | 'rodando' | 'manobrando' | 're' | 'cedendo' | 'encostado' | 'desistiu';
type Ordem = Partial<ComandoCompleto>;
type NoTrilho = PontoRota & { rumo: number };
/** O que limita a velocidade dele agora, e em que metro do trilho. */
interface Freio {
  livre: number;
  quem: 'sinal' | 'carro' | null;
  m: number;
  /** O carro ou a pessoa, quando é um. */
  vivo?: Vivo;
}

/** Dirige como gente com hora para chegar: um pouco mais solto que a tocada calma das missões. */
/** Com a vaga a menos disto, em metros, liga a seta. */
const DA_SETA = 30;
const TOCADA: Tocada = { ate: 44, acelera: 2, freia: 2, curva: 2 };
/** Quanto se passa num cruzamento, em m/s. */
const NA_ESQUINA = 6.5;
/** O trilho encosta na guia nestes últimos metros. */
const ENCOSTA = 18;
/** Com vizinho a menos disto, de meio a meio, encostar é baliza, em metros. */
const FOLGADA = 9;
/** Segundos frente a frente com alguém antes de encostar para ele passar, e quanto espera encostado. */
const [CEDE, ATE_PASSAR] = [10, 35];
/** Segundos antes de dar a volta em quem está parado na frente: um carro largado na rua, um que ainda pode andar, a fila da esquina. */
const PACIENCIA = { largado: 6, carro: 18, fila: 75 };
/** Segundos que quem vem de frente leva para notar que não passa e parar. */
const REAGE = 2;
/** Atrás de alguém: segundos até o pé achar o freio, quanto o da frente pode frear (m/s²) e os metros que sobram quando os dois param. */
const ATRAS = { demora: 0.8, freia: 4.5, sobra: 2 };
/** Tantos metros antes da esquina, quem está parado está na fila dela. */
const FILA = 45;
/** Rés seguidas, sem rodar estes metros entre uma e outra, até desistir. */
const [RES, SOLTO] = [8, 60];
const FREIA: Ordem = { frente: 0, tras: 0.35, freioMao: 0 };
const SEGURA: Ordem = { frente: 0, tras: 0, freioMao: 1, emJogo: true };
const volta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Onde o pneu pode pisar: qualquer pista, cruzamento junto. As respostas ficam guardadas, que a busca pergunta milhares de vezes. */
function pistaDe({ consulta }: Rua): Piso2D {
  const sabe = new Map<number, boolean>();
  return {
    altura: (x, z) => consulta.altura(x, z),
    rodavel(x, z) {
      const k = Math.round(x * 20) * 1e6 + Math.round(z * 20);
      let r = sabe.get(k);
      if (r === undefined) {
        const p = consulta.piso(x, z);
        sabe.set(k, (r = p !== 'calcada' && p !== 'grama'));
      }
      return r;
    },
  };
}

/** As vagas de rua em volta de um lugar, da melhor para a pior: perto, na mesma rua e com folga para entrar. */
export function vagasPerto(cidade: CidadeDaHistoria, alvo: { x: number; z: number }, aoMenos = 0, ate = 120): Lugar[] {
  const { ruas } = cidade;
  const rua = ruas.nome(cidade.naRua(alvo).peca);
  const notas = new Map<string, { l: Lugar; nota: number }>();
  for (let raio = 0; raio <= ate; raio += 6) {
    const n = Math.max(1, Math.round(raio / 3));
    for (let k = 0; k < n; k++) {
      const a = (2 * Math.PI * k) / n;
      const l = cidade.junto(alvo.x + Math.sin(a) * raio, alvo.z + Math.cos(a) * raio, 6);
      if (!l) continue;
      const [longe, chave] = [Math.hypot(l.x - alvo.x, l.z - alvo.z), `${Math.round(l.x)},${Math.round(l.z)}`];
      if (longe < aoMenos || longe > ate || notas.has(chave)) continue;
      const vizinho = cidade.vizinho(l);
      notas.set(chave, { l, nota: longe + (vizinho < FOLGADA ? 45 : 0) + (vizinho < 5.2 ? 400 : 0) + (l.rua === rua ? 0 : 50) });
    }
  }
  return [...notas.values()].sort((a, b) => a.nota - b.nota).map((v) => v.l);
}

/** Em que ponto do trilho ele volta pela mesma rua num raio que carro nenhum faz; -1 se não volta. */
const ondeVolta = (pontos: readonly NoTrilho[]): number =>
  pontos.findIndex((p, k) => {
    const la = pontos[k + 5] ?? p;
    return k > 0 && p.m > 2 && Math.cos(la.rumo - pontos[k - 1]!.rumo) < -0.8 && Math.hypot(la.x - p.x, la.z - p.z) < 5;
  });

export class Motorista {
  fase: Fase = 'pensando';
  /** Por que desistiu, ou o que o segura agora. */
  porque = '';
  /** O chão da frente ainda não chegou: quem apressa o relógio precisa esperar a rede. */
  semChao = false;
  readonly conta = { metros: 0, segundos: 0, esperou: 0, manobras: 0, res: 0, cedeu: 0, vagas: 0 };
  /** O que ele decidiu por último: a velocidade que quer, a que o da frente deixa e quantos metros há até ele. */
  readonly olha = { alvo: 0, livre: Infinity, metros: Infinity };
  vaga: Lugar;
  /** Há carro parado no caminho da guia: vai pela faixa até o lado da vaga e entra de lá. */
  private aoLado = false;
  private vagas: Lugar[];
  private pontos: NoTrilho[] = [];
  private limite: number[] = [];
  private k = 0;
  /** Até que metro do trilho ele vai: o fim, ou antes de uma meia-volta. */
  private fim = 0;
  /** Depois da meia-volta no fim da rua, que se faz manobrando. */
  private retorno: NoTrilho | null = null;
  private conferida = false;
  private escolhida = false;
  private esperando = 0;
  private preso = 0;
  private quieto = 0;
  private ha = 0;
  /** Rés sem ter saído do aperto, e em que metro da viagem foi a última. */
  private seguidas = 0;
  private ultimaRe = 0;
  /** Segundos parado antes de tentar de novo, para quem está em volta se resolver. */
  private folego = 0;
  /** Há quanto tempo não vem ninguém de frente, com ele encostado. */
  private limpo = 0;
  private passo = 0;
  private refez = { x: Infinity, z: Infinity };
  private ordem: Ordem = FREIA;
  private manobra: { piloto: Piloto; ultima: Ordem; depois: Fase; esperou: number; firme: boolean; preso: number; marco: { x: number; z: number }; sabia: Vivo[] } | null = null;
  private antes: Pose;
  /** Quanto o pé aperta a mais na subida, devagar, até o carro parar de escorregar para trás. */
  private calco = 0;
  /** A seta que está ligada foi ele que ligou, para estacionar. */
  private sinaliza = false;

  constructor(private readonly rua: Rua, private readonly destino: { x: number; z: number }, private readonly aoMenos = 0, private readonly tocada = TOCADA) {
    this.vagas = vagasPerto(rua.cidade, destino, aoMenos);
    const primeira = this.escolher();
    if (!primeira) throw new Error('não há vaga perto do destino');
    this.vaga = primeira;
    this.antes = this.aqui;
  }

  get pronto(): boolean {
    return this.fase === 'encostado' && this.quieto > 0.5;
  }

  get desistiu(): boolean {
    return this.fase === 'desistiu';
  }

  get aqui(): Pose {
    const { pos, rot } = this.rua.passeio.foto();
    return { x: pos[0], z: pos[2], rumo: rumoDe(rot) };
  }

  /** Metros de rua até a vaga. */
  get falta(): number {
    return (this.pontos.at(-1)?.m ?? 0) - (this.pontos[this.k]?.m ?? 0);
  }

  get resumo(): string {
    const { metros, segundos, esperou, manobras, res, cedeu, vagas } = this.conta;
    return `${this.fase}${this.porque && ` (${this.porque})`}, ${metros.toFixed(0)} m em ${segundos.toFixed(0)} s, ${esperou.toFixed(0)} s esperando, faltam ${this.falta.toFixed(0)} m, ${manobras} manobras, ${res} rés, cedeu ${cedeu}, ${vagas} vagas trocadas`;
  }

  /** Parado rente à guia e direito com ela: qualquer um diria que está estacionado. */
  get juntoDaGuia(): boolean {
    const { cidade: { ruas }, passeio: { ficha } } = this.rua;
    const { x, z, rumo } = this.aqui;
    const r = this.rua.cidade.naRua({ x, z });
    const guia = ruas.via(r.peca).g - Math.abs(r.fora) - ficha.largura / 2;
    return this.quieto > 0.3 && guia > 0 && guia < 0.9 && Math.abs(Math.sin(rumo - ruas.eixo(r.peca, r.s).rumo)) < 0.12;
  }

  /** Chamado a cada passo da física. */
  comando(): Ordem {
    const v = Math.abs(this.rua.passeio.carro.velocidade);
    this.conta.segundos += PASSO;
    this.conta.metros += v * PASSO;
    this.quieto = v < 0.05 ? this.quieto + PASSO : 0;
    if (this.tocou) this.largar();
    this.darSeta();
    if (this.fase === 'manobrando') return this.naManobra();
    // decide sessenta vezes por segundo
    if (this.passo++ % 4 === 0) this.ordem = this.decidir(4 * PASSO);
    return this.ordem;
  }

  /** Seta para o lado da vaga desde que chega perto dela até encostar: é por ela que quem vem atrás sabe esperar ou passar. */
  private darSeta(): void {
    const { setas } = this.rua.passeio;
    const chegando = !this.retorno && (this.fase === 'manobrando' ? this.manobra?.depois === 'encostado' : this.fase !== 'encostado' && this.fase !== 'desistiu' && this.pontos.length > 0 && this.falta < DA_SETA);
    if (!chegando) {
      if (this.sinaliza && setas.lado) setas.alternar(setas.lado);
      this.sinaliza = false;
      return;
    }
    const { x, z, rumo } = this.aqui;
    const paraEsquerda = (this.vaga.x - x) * Math.cos(rumo) - (this.vaga.z - z) * Math.sin(rumo);
    const lado = Math.abs(paraEsquerda) < 0.5 ? (setas.lado ?? 'direita') : paraEsquerda > 0 ? 'esquerda' : 'direita';
    if (setas.lado !== lado) setas.alternar(lado);
    this.sinaliza = true;
  }

  private decidir(dt: number): Ordem {
    if (this.fase === 'pensando') {
      if (this.quieto < 0.3 || (this.folego -= dt) > 0) return SEGURA;
      this.sair();
    }
    if (this.fase === 'rodando') return this.rodar(dt);
    if (this.fase === 're') return this.deRe(dt);
    if (this.fase === 'cedendo') return this.esperarPassar(dt);
    return Math.abs(this.rua.passeio.carro.velocidade) > 0.1 ? FREIA : { frente: 0, tras: 0, freioMao: 1 };
  }

  private desistir(porque: string): void {
    this.fase = 'desistiu';
    this.porque = porque;
  }

  /** A próxima vaga da lista: de preferência do lado da mão em que ele chega, e sem meia-volta no caminho. */
  private escolher(): Lugar | undefined {
    const { rua: { cidade }, tocada, vagas } = this;
    const notas = vagas.slice(0, 14).map((l) => {
      const pontos = trilho(cidade, this.aqui, l, tocada)?.pontos ?? [];
      const naMao = Math.cos((pontos.at(-1)?.rumo ?? NaN) - l.rumo) > 0;
      return naMao ? 1 + Number(ondeVolta(pontos) < 0) : 0;
    });
    return vagas.splice(Math.max(0, notas.indexOf(Math.max(...notas))), 1)[0];
  }

  /** O caminho daqui até a vaga, mais devagar nas esquinas. */
  private tracar(): boolean {
    const t = trilho(this.rua.cidade, this.aqui, this.vaga, this.tocada);
    if (!t || t.pontos.length < 4) return false;
    const { pontos, limite } = t;
    pontos.forEach((p, i) => {
      if (i && p.peca !== pontos[i - 1]!.peca) for (let j = Math.max(0, i - 5); j < Math.min(limite.length, i + 5); j++) limite[j] = Math.min(limite[j]!, NA_ESQUINA);
    });
    for (let i = limite.length - 2; i >= 0; i--) limite[i] = Math.min(limite[i]!, Math.sqrt(limite[i + 1]! ** 2 + 2 * this.tocada.freia * (pontos[i + 1]!.m - pontos[i]!.m)));
    [this.pontos, this.limite, this.k, this.fim, this.conferida, this.aoLado, this.retorno] = [pontos, limite, 0, pontos.at(-1)!.m, false, false, null];
    this.refez = this.aqui;
    this.acharRetorno();
    return true;
  }

  /** Onde o caminho volta pela mesma rua num raio que carro nenhum faz: para antes e vira em quantas vezes precisar. */
  private acharRetorno(): void {
    const { pontos } = this;
    const i = ondeVolta(pontos);
    const volta = i < 0 ? undefined : pontos.find((p) => p.m > pontos[i]!.m + 11);
    if (!volta) return;
    this.retorno = volta;
    this.fim = Math.max(pontos[this.k]!.m, pontos[i]!.m - 3);
    for (let k = i; k >= 0; k--) this.limite[k] = Math.min(this.limite[k]!, Math.sqrt(2 * this.tocada.freia * Math.max(0.05, pontos[i]!.m - pontos[k]!.m)));
  }

  /** Tira do fim do trilho a parte que encosta: junto dos carros parados ele não teria como manobrar. */
  private irAoLado(): void {
    const { cidade: { ruas } } = this.rua;
    const ultimo = this.pontos.at(-1)!;
    this.aoLado = true;
    for (const p of this.pontos) {
      if (p.m < ultimo.m - ENCOSTA || p.peca !== ultimo.peca) continue;
      const r = ruas.perto(p.x, p.z, (i) => i === p.peca);
      if (!r) continue;
      const { rumo } = ruas.eixo(r.peca, r.s);
      const { x, z } = ruas.ponto({ ...r, fora: ruas.faixa(r.peca, Math.cos(p.rumo - rumo) >= 0 ? 1 : -1) });
      Object.assign(p, { x, z });
    }
  }

  /** Bateu ou raspou em alguma coisa agora, andando. */
  private get tocou(): boolean {
    const { mundo, dele, carro, cambio } = this.rua.passeio;
    // no começo da ré ele ainda está encostado no que tocou
    if (this.fase !== 'rodando' && this.fase !== 'manobrando' && !(this.fase === 're' && cambio.marcha === 'R' && this.ha > 1)) return false;
    return Math.abs(carro.velocidade) > 0.1 && mundo.impactos.some((i) => i.quem === dele.objeto || i.em === dele.objeto);
  }

  /** Tocou em algo ou não sai do lugar: larga o que fazia, sai de perto para o lado contrário e espera um pouco. */
  private largar(): void {
    const deRe = this.rua.passeio.cambio.marcha === 'R';
    this.manobra = null;
    this.recuarUmPouco();
    if (deRe && this.fase === 're') this.fase = 'pensando';
  }

  /** Quem anda pela rua e está parado agora, para o planejador passar ao largo. */
  private get quietos(): Vivo[] {
    const { x, z } = this.aqui;
    return this.rua.vivos().filter((v) => !v.daGuia && Math.hypot(v.vx, v.vz) < 0.05 && Math.hypot(v.x - x, v.z - z) < 45);
  }

  private comoObjeto = ({ x, z, raio }: Vivo): Objeto => ({ nome: 'cone', forma: { tipo: 'cilindro', raio: raio + 0.15, altura: 1.5 }, pos: [x, this.rua.consulta.altura(x, z) + 0.75, z], rot: SEM_GIRO });

  private get parados() {
    const { passeio } = this.rua;
    const { x, z } = this.aqui;
    return passeio.frota.carros.filter((c) => c !== passeio.dele && Math.hypot(c.objeto.pos[0] - x, c.objeto.pos[2] - z) < 45).map((c) => c.objeto);
  }

  /** O trilho entre estes metros passa entre os carros parados, com um palmo de sobra? */
  private desimpedido(m0: number, m1: number): boolean {
    const { ficha } = this.rua.passeio;
    const planta = new Colisao(ficha, this.parados, pistaDe(this.rua));
    return this.pontos.filter((p) => p.m >= m0 && p.m <= m1).every((p) => planta.livre(recuar(p, ficha.entreEixos / 2), 0.25));
  }

  /** Vai devagar até esta pose pelo planejador, com ré se precisar. Falso se não há caminho. */
  private manobrar(ate: Pose, depois: Fase): boolean {
    const { passeio: { ficha }, consulta } = this.rua;
    const de = this.aqui;
    const mapa = { fixos: [], ...pistaDe(this.rua) };
    const sabia = this.quietos;
    const soltos = [...this.parados, ...sabia.map(this.comoObjeto)];
    for (const folga of [0.15, 0.05]) {
      const trechos = ir({ mapa, ficha, de, ate, parados: [], soltos, folga, limite: 25_000 });
      if (!trechos) continue;
      const [s, c] = [Math.sin(de.rumo), Math.cos(de.rumo)];
      const ladeira = Math.abs(consulta.altura(de.x + s, de.z + c) - consulta.altura(de.x - s, de.z - c)) / 2 > 0.025;
      const l = ficha.entreEixos;
      const eixo = recuar(de, l / 2);
      const piloto = new Piloto((p) => seguir(p, eixo, trechos, l, geometriaDirecao(ficha).estercoMaximo, () => ladeira), PASSO, true);
      this.manobra = { piloto, ultima: SEGURA, depois, esperou: 0, firme: false, preso: 0, marco: de, sabia };
      this.fase = 'manobrando';
      this.conta.manobras++;
      return true;
    }
    return false;
  }

  private naManobra(): Ordem {
    const m = this.manobra!;
    const { carro, ficha, cambio } = this.rua.passeio;
    if (this.alguemNo(cambio.marcha === 'R' ? -1 : 1, m.esperou > 25 ? 0.4 : 1.4, m.sabia)) {
      this.conta.esperou += PASSO;
      this.porque = 'esperando passar para manobrar';
      // a rua parou atrás dele: libera, e encosta mais adiante
      if (m.depois === 'encostado' && Math.floor(m.esperou / 8) > Math.floor((m.esperou - PASSO) / 8) && this.colados && this.passarAdiante()) return SEGURA;
      // ninguém sai da frente: pensa outro caminho com eles onde estão
      if ((m.esperou += PASSO) > 45) {
        this.manobra = null;
        this.pensar(1);
      }
      return { ...SEGURA, volante: m.ultima.volante ?? 0 };
    }
    this.porque = '';
    // com o carro ainda rolando a ré não entraria: segura até ele ir para P
    if (!(m.firme ||= cambio.marcha === 'P')) return SEGURA;
    // pede para andar e não sai do lugar, ou vai empurrando alguém: encostou
    const { x, z } = this.aqui;
    if (Math.hypot(x - m.marco.x, z - m.marco.z) > 0.25) [m.marco, m.preso] = [{ x, z }, 0];
    else if (Math.max(m.ultima.frente ?? 0, m.ultima.tras ?? 0) > 0.25 && !m.ultima.freioMao) m.preso += PASSO;
    if (m.preso > 5) {
      this.largar();
      return SEGURA;
    }
    // manobra é a passo de gente
    if (Math.abs(carro.velocidade) > 1.9) return { ...FREIA, volante: m.ultima.volante ?? 0 };
    m.ultima = m.piloto.comando({ ...recuar(this.aqui, ficha.entreEixos / 2), velocidade: carro.velocidade });
    if (!m.piloto.pronto) return m.ultima;
    this.manobra = null;
    this.fase = m.depois;
    if (m.depois === 'rodando' && !this.tracar()) this.desistir('não há caminho até a vaga');
    return SEGURA;
  }

  /** Alguém que se mexe, ou que parou ali depois do plano, está a menos de `folga` metros do para-choque para onde ele vai. */
  private alguemNo(sentido: 1 | -1, folga: number, sabia: readonly Vivo[] = []): boolean {
    const { ficha: { comprimento, largura } } = this.rua.passeio;
    const { x, z, rumo } = this.aqui;
    const [s, c] = [Math.sin(rumo) * sentido, Math.cos(rumo) * sentido];
    return this.rua.vivos().some((v) => {
      // de quem já estava parado o planejador cuidou
      if (Math.hypot(v.vx, v.vz) < 0.05 && (v.daGuia || sabia.some((q) => Math.hypot(q.x - v.x, q.z - v.z) < 0.5))) return false;
      const [dx, dz] = [v.x - x, v.z - z];
      const longe = dx * s + dz * c;
      return longe > 0 && longe < comprimento / 2 + folga + v.raio && Math.abs(dx * c - dz * s) < largura / 2 + v.raio + 0.15;
    });
  }

  private sair(): void {
    if (!this.tracar()) return Math.hypot(this.vaga.x - this.aqui.x, this.vaga.z - this.aqui.z) < 9 ? this.ajeitar() : this.desistir('não há caminho até a vaga');
    this.fase = 'rodando';
    this.esperando = 0;
    if (this.desimpedido(0, 18)) return;
    for (const m of [10, 13, 16, 20]) {
      const p = this.pontos.find((q) => q.m >= m);
      if (p && this.manobrar(p, 'rodando')) return;
    }
    // sem saída limpa, vai assim mesmo: se encostar, dá ré e tenta de novo
  }

  private rodar(dt: number): Ordem {
    const { passeio } = this.rua;
    const { carro, cambio, ficha } = passeio;
    const v = carro.velocidade;
    if (cambio.marcha === 'R') {
      if (!cambio.esperando) cambio.alternarRe(v);
      return FREIA;
    }
    const { x, z, rumo } = this.aqui;
    const d = (i: number) => Math.hypot(this.pontos[i]!.x - x, this.pontos[i]!.z - z);
    while (this.k < this.pontos.length - 1 && d(this.k + 1) <= d(this.k)) this.k++;
    if (d(this.k) > 4.5) {
      if (!this.tracar()) this.desistir('saiu do caminho e não achou outro');
      return FREIA;
    }
    this.reverRota(x, z, rumo);
    const { k, pontos, limite, tocada: { freia } } = this;
    const { m: m0 } = pontos[k]!;
    if (!this.conferida && !this.retorno && this.falta < 26) {
      this.conferida = true;
      if (!this.desimpedido(m0, Infinity)) this.irAoLado();
    }
    // com o fim do caminho já ao lado, ou mais para o lado do que o volante alcança, ele chegou: daria voltas atrás do último metro
    const ultimo = pontos.at(-1)!;
    const [dx, dz] = [ultimo.x - x, ultimo.z - z];
    const passou = !this.retorno && this.fim - m0 < 4 && dx * Math.sin(rumo) + dz * Math.cos(rumo) < Math.max(0.5, Math.abs(dx * Math.cos(rumo) - dz * Math.sin(rumo)));
    const resta = passou ? 0 : this.fim - m0;
    if ((resta < 0.5 || k === pontos.length - 1) && Math.abs(v) < 0.2) return this.chegar();
    const longe = pontos.find((p) => p.m > m0 + 32) ?? pontos.at(-1)!;
    this.semChao = !passeio.firme(longe.x, longe.z);
    const freio = this.adiante(v);
    const alvo = this.semChao ? 0 : Math.min(limite[Math.min(limite.length - 1, k + 1)]!, Math.sqrt(2 * freia * Math.max(0, resta - 0.3)), freio.livre);
    Object.assign(this.olha, { alvo, livre: freio.livre, metros: freio.quem ? freio.m - m0 - ficha.comprimento / 2 : Infinity });
    this.vigiar(dt, v, alvo, freio);
    if (this.fase !== 'rodando') return FREIA;
    // descendo a ladeira, um toque leve no pedal não segura o carro: ele iria escorregando até encostar no da frente
    if (alvo < 0.15) {
      this.calco = 0;
      return { frente: 0, tras: limitar(v * 0.2, 0.3, 0.8), freioMao: 0, volante: this.ordem.volante ?? 0 };
    }
    const mira = pontos.find((p, i) => i > k && p.m >= m0 + 3.2 + Math.abs(v) * 0.5) ?? pontos.at(-1)!;
    const dobra = (2 * Math.sin(volta(Math.atan2(mira.x - x, mira.z - z) - rumo))) / Math.max(1, Math.hypot(mira.x - x, mira.z - z));
    const erro = alvo - v;
    this.calco = Math.abs(v) < 2 && erro < 1.5 ? limitar(this.calco + erro * 0.5 * dt, 0, 0.6) : this.calco * Math.max(0, 1 - dt);
    return {
      frente: limitar(0.14 + erro * 0.45 + this.calco, 0, 0.95), tras: limitar(-erro * 0.24 - 0.03, 0, 0.8), freioMao: 0,
      volante: limitar(Math.atan(ficha.entreEixos * dobra) / carro.geometria.estercoMaximo, -1, 1),
    };
  }

  /** A rua chega aos poucos, com a forma medida: de tempos em tempos, numa reta, o caminho se refaz. Perto do fim, a vaga também. */
  private reverRota(x: number, z: number, rumo: number): void {
    const { cidade } = this.rua;
    const perto = !this.escolhida && this.falta < 110;
    if (!perto && (Math.hypot(x - this.refez.x, z - this.refez.z) < 90 || this.falta < 60)) return;
    const r = cidade.naRua({ x, z });
    // no cruzamento a rua mais perto pode ser outra, até a pista de volta
    if (this.retorno || r.peca !== this.pontos[this.k]!.peca) return;
    const { tamanho } = cidade.ruas.pecas[r.peca]!;
    if (r.s < 14 || r.s > tamanho - 14 || Math.abs(Math.sin(cidade.ruas.eixo(r.peca, r.s).rumo - rumo)) > 0.12) return;
    if (perto) {
      this.escolhida = true;
      this.vagas = vagasPerto(cidade, this.destino, this.aoMenos);
      this.vaga = this.escolher() ?? this.vaga;
    }
    this.tracar();
  }

  /** Até que velocidade dá para ir com o que há na frente. */
  private adiante(v: number): Freio {
    const { ficha } = this.rua.passeio;
    const { x, z } = this.aqui;
    const { freia } = this.tocada;
    const [frente, meia] = [ficha.comprimento / 2, ficha.largura / 2];
    const alcance = 9 + v * 1.2 + (v * v) / (2 * freia);
    const m0 = this.pontos[this.k]!.m;
    const adiante = this.pontos.slice(this.k + 1).filter((p) => p.m - m0 < alcance + frente);
    let saida: Freio = { livre: Infinity, quem: null, m: 0 };
    const segura = (m: number, sobra: number, dele: number, quem: 'sinal' | 'carro', vivo?: Vivo) => {
      const falta = Math.max(0, m - m0 - frente - sobra);
      const perde = vivo ? freia * ATRAS.demora : 0;
      // quem vai na frente para em menos chão do que ele: conta com isso e com a demora do próprio pé
      const livre = Math.max(0, Math.sqrt(2 * freia * falta + dele * dele * (freia / ATRAS.freia) + perde * perde) - perde);
      if (livre < saida.livre) saida = { livre, quem, m, ...(vivo && { vivo }) };
    };
    for (const q of this.rua.vivos()) {
      if (Math.hypot(q.x - x, q.z - z) > alcance + 12) continue;
      const rapidez = Math.hypot(q.vx, q.vz);
      for (const p of adiante) {
        const junto = rapidez * Math.cos(Math.atan2(q.vx, q.vz) - p.rumo);
        // quem cruza é visto também onde vai estar daqui a pouco
        const quando = rapidez > 0.5 && Math.abs(junto) < rapidez * 0.8 && p.m - m0 < 16 ? [0, 0.6, 1.2, 1.8] : [0];
        if (!quando.some((t) => Math.hypot(q.x + q.vx * t - p.x, q.z + q.vz * t - p.z) < meia + q.raio + 0.2)) continue;
        // quem vem de encontro ainda anda um tanto até parar
        segura(p.m + Math.min(0, junto) * REAGE, ATRAS.sobra, Math.max(0, junto), 'carro', q);
        break;
      }
    }
    for (const f of this.rua.fechados()) {
      if (Math.hypot(f.x - x, f.z - z) > alcance + 12 || !adiante.length) continue;
      const ate = (p: NoTrilho) => Math.hypot(p.x - f.x, p.z - f.z);
      const p = adiante.reduce((a, b) => (ate(a) <= ate(b) ? a : b));
      if (p === adiante.at(-1) || ate(p) > 5.5 || Math.cos(p.rumo - f.rumo) < 0.7) continue;
      // em cima da linha já não dá para parar
      if (p.m - m0 - frente - 1 > (v * v) / 8 - 0.5) segura(p.m, 1, 0, 'sinal');
    }
    return saida;
  }

  /** Conta há quanto tempo não anda e por culpa de quem, e toma uma atitude. */
  private vigiar(dt: number, v: number, alvo: number, { quem, m, vivo }: Freio): void {
    if (Math.abs(v) > 0.6) {
      this.esperando = this.preso = 0;
      this.porque = '';
      return;
    }
    if (this.semChao) return void (this.porque = 'esperando a rua carregar');
    if (alvo > 0.6) {
      // quer andar e não anda: encostou em alguma coisa
      if ((this.preso += dt) > 4) this.largar();
      return;
    }
    if (!quem) return;
    this.conta.esperou += dt;
    this.porque = quem === 'sinal' ? 'no sinal' : 'esperando quem está na frente';
    if (quem === 'sinal') return;
    const antes = this.esperando;
    this.esperando += dt;
    const { rumo } = this.aqui;
    const deFrente = vivo?.rumo !== undefined && Math.cos(vivo.rumo - rumo) < -0.5;
    if (deFrente && Math.floor(this.esperando / CEDE) > Math.floor(antes / CEDE) && this.ceder()) return;
    // parado demais: dá a volta em quem está no caminho, e tenta de novo a cada doze segundos
    const limite = vivo?.rumo === undefined ? PACIENCIA.largado : !deFrente && this.naFila(m) ? PACIENCIA.fila : PACIENCIA.carro;
    if (this.esperando > limite && Math.floor((this.esperando - limite) / 12) > Math.floor((antes - limite) / 12)) this.contornar(m);
    if (this.esperando > 240) this.desistir('a fila não anda');
  }

  /** Quem está parado neste metro do caminho espera a esquina que vem logo depois. */
  private naFila(m: number): boolean {
    const nele = this.pontos.find((p) => p.m >= m);
    return !!nele && this.pontos.some((p) => p.m > m && p.m < m + FILA && p.peca !== nele.peca);
  }

  /** Passa por quem está parado neste metro do caminho, se couber. */
  private contornar(m: number): boolean {
    return [9, 13, 18].some((mais) => {
      const p = this.pontos.find((q) => q.m > m + mais);
      return !!p && this.manobrar(p, 'rodando');
    });
  }

  /**
   * Frente a frente numa rua em que os dois não se cruzam: encosta à direita onde o outro consiga passar, de ré até o
   * primeiro vão. Falso se já está no canto ou se não há vão.
   */
  private ceder(): boolean {
    const { passeio: { ficha }, cidade: { ruas } } = this.rua;
    const r = this.rua.cidade.naRua(this.aqui);
    const { via, tamanho } = ruas.pecas[r.peca]!;
    const sentido = Math.cos(this.aqui.rumo - ruas.eixo(r.peca, r.s).rumo) >= 0 ? 1 : -1;
    const canto = -sentido * (via.g - ficha.largura / 2 - 0.3);
    const pista = pistaDe(this.rua);
    const [dosParados, deTodos] = [this.parados, [...this.parados, ...this.quietos.map(this.comoObjeto)]].map((o) => new Colisao(ficha, o, pista)) as [Colisao, Colisao];
    const em = (s: number, fora: number): Pose => ({ ...ruas.ponto({ peca: r.peca, s, fora }), rumo: ruas.eixo(r.peca, s).rumo + (sentido > 0 ? 0 : Math.PI) });
    const cabe = (planta: Colisao, p: Pose, folga: number) => planta.livre(recuar(p, ficha.entreEixos / 2), folga);
    // o outro é mais ou menos do tamanho dele
    const passam = (s: number) => [-5, 0, 5].every((d) => s + d < 0 || s + d > tamanho || cabe(dosParados, em(s + d, canto + sentido * (ficha.largura + 0.6)), 0));
    if (Math.abs(r.fora - canto) < 0.4 && passam(r.s)) return false;
    let tentou = 0;
    // o vão pode começar logo atrás: de metro em metro e pouco, que um vão entre dois carros tem poucos metros de folga
    for (let mais = 4; mais < 48; mais += mais < 12 ? 1.2 : 3) {
      const s = r.s - sentido * mais;
      if (s < 4 || s > tamanho - 4) continue;
      const p = em(s, canto);
      if (!cabe(deTodos, p, 0.15) || !passam(s)) continue;
      if (this.manobrar(p, 'cedendo')) {
        this.conta.cedeu++;
        this.ha = this.limpo = 0;
        return true;
      }
      if (++tentou > 5) break;
    }
    return false;
  }

  /** Encostado, com o freio de mão puxado, até quem vinha de frente passar. */
  private esperarPassar(dt: number): Ordem {
    const { x, z, rumo } = this.aqui;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const vem = this.rua.vivos().some((v) => {
      if (v.rumo === undefined || Math.cos(v.rumo - rumo) > -0.5) return false;
      const [longe, lado] = [(v.x - x) * s + (v.z - z) * c, (v.x - x) * c - (v.z - z) * s];
      return longe > -4 && longe < 22 && Math.abs(lado) < 4.5;
    });
    this.porque = 'encostado para o outro passar';
    this.conta.esperou += dt;
    this.ha += dt;
    this.limpo = vem ? 0 : this.limpo + dt;
    if (this.limpo > 1.5 || this.ha > ATE_PASSAR) this.pensar(0);
    return SEGURA;
  }

  private pensar(folego: number): void {
    this.porque = '';
    this.folego = folego;
    this.fase = 'pensando';
  }

  private recuarUmPouco(): void {
    this.preso = this.ha = 0;
    if (this.conta.metros - this.ultimaRe > SOLTO) this.seguidas = 0;
    this.ultimaRe = this.conta.metros;
    this.conta.res++;
    if (++this.seguidas > RES) return this.desistir('preso em alguma coisa');
    this.folego = 2 + this.seguidas * 2;
    this.antes = this.aqui;
    this.fase = 're';
  }

  private deRe(dt: number): Ordem {
    const { carro, cambio } = this.rua.passeio;
    const { x, z } = this.aqui;
    this.ha += dt;
    // a cada vez seguida vai um pouco mais para trás, que do mesmo lugar daria no mesmo
    const ate = 2 + this.seguidas;
    if (Math.hypot(x - this.antes.x, z - this.antes.z) > ate || this.ha > 4 + ate || this.alguemNo(-1, 0.6)) {
      this.fase = 'pensando';
      return FREIA;
    }
    if (cambio.marcha !== 'R') {
      if (!cambio.esperando) cambio.alternarRe(carro.velocidade);
      return FREIA;
    }
    return { frente: limitar(0.3 + (1.4 + carro.velocidade) * 0.3, 0, 0.6), tras: 0, freioMao: 0, volante: 0 };
  }

  /** O fim do trilho: está na vaga, ou ao lado dela para entrar manobrando. */
  private chegar(): Ordem {
    if (this.quieto < 0.3) return SEGURA;
    if (this.retorno) {
      if (!this.manobrar(this.retorno, 'rodando')) this.desistir('não coube a meia-volta');
    } else if (!this.aoLado && Math.hypot(this.vaga.x - this.aqui.x, this.vaga.z - this.aqui.z) < 1.2) this.fase = 'encostado';
    else this.ajeitar();
    return FREIA;
  }

  /** Está ao lado da vaga, no meio da rua: entra nela, a não ser que haja fila atrás. Aí libera a rua primeiro. */
  private ajeitar(): void {
    if (this.juntoDaGuia) this.fase = 'encostado';
    else if (!(this.colados && this.passarAdiante()) && !this.manobrar(this.vaga, 'encostado') && !this.passarAdiante()) this.outraVaga();
  }

  /** Há carro do trânsito logo atrás, esperando por ele. */
  private get colados(): boolean {
    const { x, z, rumo } = this.aqui;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    return this.rua.vivos().some((v) => {
      const longe = (v.x - x) * s + (v.z - z) * c;
      return !v.daGuia && v.rumo !== undefined && Math.cos(v.rumo - rumo) > 0.5 && longe < 0 && longe > -16 && Math.abs((v.x - x) * c - (v.z - z) * s) < 2;
    });
  }

  /** Segue para um lugar mais à frente em que se encosta sem ré. Falso se não há. */
  private passarAdiante(): boolean {
    const { x, z, rumo } = this.aqui;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const aFrente = (l: Lugar) => (l.x - x) * s + (l.z - z) * c;
    const la = vagasPerto(this.rua.cidade, this.aqui, 9, 70).filter((l) => Math.cos(l.rumo - rumo) > 0.8 && aFrente(l) > 9).sort((a, b) => aFrente(a) - aFrente(b));
    const antes = this.vaga;
    for (const l of la.slice(0, 8)) {
      this.vaga = l;
      if (!this.tracar() || this.falta > 90 || !this.desimpedido(0, Infinity)) continue;
      this.manobra = null;
      this.fase = 'rodando';
      this.escolhida = this.conferida = true;
      this.esperando = 0;
      this.conta.vagas++;
      return true;
    }
    this.vaga = antes;
    return false;
  }

  private outraVaga(): void {
    const outra = this.escolher();
    if (!outra || ++this.conta.vagas > 6) return this.desistir('não coube em vaga nenhuma');
    this.vaga = outra;
    if (!this.tracar()) this.desistir('não há caminho até a outra vaga');
  }
}
