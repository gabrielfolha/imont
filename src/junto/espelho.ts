import type { FichaCarro } from '../carros';
import { criarComPortasAosPoucos } from '../carros/onibus';
import { emVolta, girar, juntar, limitar, somaVezes } from '../fisica/matematica';
import type { Passeio } from '../real/passeio';
import type { Vida } from '../real/vida';
import { BarulhoDoTransito } from '../transito/barulho';
import { carroVisto } from '../transito/convivio';
import type { Corpos } from '../transito/corpos';
import { type ModeloDaRua, TransitoNaTela } from '../transito/desenho';
import type { NaLinha } from '../transito/linha';
import type { Manobra } from '../transito/manobra';
import { jaMontado, modelosDaRua, montarLeve } from '../transito/modelos';
import type { Motorista } from '../transito/motorista';
import { type EmPe, emPe } from '../transito/postura';
import { Transito } from '../transito/transito';
import type { CarroVisto } from '../pessoas/mente/transito-perto';
import type { CorpoDoAmigo, CorposDosAmigos, Dono } from './corpo-do-amigo';
import type { CarroDeFora } from './de-fora';
import type { Pose } from './rastro';
import { NO_CARRO } from './remessa';

/** Quantos carros de fora se desenham ao mesmo tempo, e quantos ônibus. */
const CABEM = { carros: 60, onibus: 2 } as const;
/** De quão perto de quem joga um carro de fora tem corpo, em metros: o mesmo dos carros daqui. */
const PERTO = { entra: 42, sai: 54 } as const;
/** O chão é medido de novo quando o eixo anda tanto, em metros, de perto e de longe. */
const MEDE = { perto: 0.04, longe: 0.5, ate: 60 } as const;
/** Milissegundos por quadro para montar um carro de fora ou o ônibus. */
const MONTA = 2;

/** Quem segue o caminho que veio pela rede: só o que o desenho e o som perguntam a uma manobra. */
interface Caminho {
  re: boolean;
  presa: boolean;
  eixos(): [NaLinha, NaLinha];
}

/** Um carro da rua de um amigo, na rua daqui. */
export class Reflexo implements Dono {
  corpo: CorpoDoAmigo | null = null;
  readonly perto = PERTO;
  c: CarroDeFora | null = null;
  /** Ida e volta até quem o simula, em segundos. */
  demora = 0.1;
  /** Onde a tela o mostra. */
  naTela: EmPe = { pos: [0, -1e3, 0], rot: [0, 0, 0, 1], esterco: 0 };
  private pose: Pose = { pos: [0, -1e3, 0], rot: [0, 0, 0, 1], vel: [0, 0, 0], giro: [0, 0, 0] };
  private em = 0;
  private readonly eixos: [NaLinha, NaLinha] = [{ x: 0, z: 0, rumo: 0 }, { x: 0, z: 0, rumo: 0 }];
  private readonly chaos = [{ x: Infinity, z: 0, y: 0 }, { x: Infinity, z: 0, y: 0 }];
  readonly caminho: Caminho;

  constructor(readonly m: Motorista, readonly ficha: FichaCarro, readonly toca: Dono['toca'] & {}) {
    this.caminho = { re: false, presa: false, eixos: () => this.eixos };
    m.manobra = this.caminho as unknown as Manobra;
  }

  /** Põe o carro onde ele deve estar em `agora`. `entrePassos` é quanto do último passo da física já aparece; nulo com ela parada. */
  mover(c: CarroDeFora, agora: number, dt: number, entrePassos: number | null, chao: (x: number, z: number) => number, longe: number): void {
    const { m, eixos: [f, t] } = this;
    const { ultimo: u } = c;
    const p = c.em(agora);
    const v = c.v(agora);
    const { entreEixos } = m.veiculo;
    const [s, k] = [Math.sin(p.rumo), Math.cos(p.rumo)];
    Object.assign(t, p);
    Object.assign(f, { x: p.x + s * entreEixos, z: p.z + k * entreEixos, rumo: p.rumo + Math.atan(u.curva * entreEixos) });
    let q = 0;
    const medir = (x: number, z: number): number => {
      const a = this.chaos[q++]!;
      if (Math.hypot(x - a.x, z - a.z) > (longe < MEDE.ate ? MEDE.perto : MEDE.longe)) Object.assign(a, { x, z, y: chao(x, z) });
      return a.y;
    };
    const chaoDele = emPe(m, 0, medir);
    const { pos, rot } = u.deitado ? { pos: [chaoDele.pos[0], u.deitado.y, chaoDele.pos[2]] as const, rot: u.deitado.rot } : chaoDele;
    this.pose = { pos, rot, vel: v ? somaVezes([0, 0, 0], girar(chaoDele.rot, [0, 0, 1]), v) : [0, 0, 0], giro: [0, u.curva * v, 0] };
    this.em = agora;
    const b = u.bits;
    this.caminho.re = v < -0.05 || (b & NO_CARRO.re) !== 0;
    Object.assign(m, {
      v: Math.abs(v), a: v < 0 ? -u.a : v ? u.a : 0, freando: (b & NO_CARRO.freando) !== 0 || c.acabou, seta: b & NO_CARRO.setaE ? 1 : b & NO_CARRO.setaD ? -1 : 0,
      alerta: (b & NO_CARRO.alerta) !== 0, vazio: (b & NO_CARRO.vazio) !== 0, naVaga: (b & NO_CARRO.naVaga) !== 0, aguarda: (b & NO_CARRO.aguarda) !== 0, lampejo: b & NO_CARRO.lampejo ? Infinity : 0,
      rodou: m.rodou + v * dt,
    });
    if (m.linha) m.linha.portas = u.portas;
    else if (m.carro) m.carro.cor = u.cor;
    const foto = entrePassos === null ? null : (this.corpo?.foto(entrePassos) ?? null);
    this.naTela = { pos: foto?.pos ?? pos, rot: foto?.rot ?? rot, esterco: chaoDele.esterco };
  }

  /** Para quem cuida do corpo dele na física: a conta do quadro, levada adiante. */
  alvo(t: number): { pose: Pose; freando: boolean; demora: number } | null {
    if (!this.c) return null;
    const { pos, rot, vel, giro } = this.pose;
    const d = limitar(t - this.em, -0.12, 0.12);
    const pose: Pose = { pos: somaVezes(pos, vel, d), rot: giro[1] ? juntar(emVolta([0, 1, 0], giro[1] * d), rot) : rot, vel, giro };
    return { pose, freando: this.m.freando || this.m.v < 0.3, demora: this.demora };
  }

  soltar(): void {
    this.c = null;
    for (const a of this.chaos) a.x = Infinity;
  }
}

/**
 * Os carros da rua dos amigos na tela, na física e no som daqui. Usa o mesmo desenho do trânsito, no mesmo lote, com
 * motoristas que não dirigem: cada um só vai aonde a rede diz.
 */
export class Espelho {
  private readonly transito: Transito;
  private readonly tela: TransitoNaTela;
  private readonly barulho: BarulhoDoTransito;
  readonly todos: Reflexo[] = [];
  private readonly porM = new Map<Motorista, Reflexo>();
  private modelos: ReadonlyMap<string, ModeloDaRua> = new Map();
  private corpos: CorposDosAmigos | null = null;
  private onibus: ReturnType<typeof criarComPortasAosPoucos> | null = null;
  private gastou = 0;
  /** Para as medições: quantos se montaram, e o mais demorado de cada, em milissegundos. */
  readonly medidas = { montados: 0, carro: 0, onibus: 0 };

  constructor(private readonly vida: Vida, som: ConstructorParameters<typeof BarulhoDoTransito>[1], private passeio: Passeio) {
    this.transito = new Transito(vida.rede, 5);
    this.tela = new TransitoNaTela(this.transito, vida.chao, 5, vida.naTela);
    this.tela.corpos = { foto: () => null, emPe: (m: Motorista) => this.porM.get(m)!.naTela } as unknown as Corpos;
    this.barulho = new BarulhoDoTransito(this.transito, som);
    vida.grupo.add(this.tela.grupo);
    void modelosDaRua().then((l) => (this.modelos = new Map(l.map((q) => [q.ficha.id, q]))));
  }

  /** Começa uma sala: os corpos são da física de agora. */
  usar(corpos: CorposDosAmigos, passeio: Passeio): void {
    this.corpos = corpos;
    this.passeio = passeio;
    for (const r of this.todos) corpos.donos.add(r);
  }

  largarTudo(): void {
    for (const r of this.todos) {
      this.soltar(r);
      this.corpos?.tirar(r);
    }
    this.corpos = null;
    this.tela.atualizar(0);
  }

  comecarQuadro(): void {
    this.gastou = 0;
    this.transito.tempo = this.vida.transito.tempo;
    this.tela.noite = this.vida.naTela.noite;
  }

  /** Um desenho livre para este carro. Nulo: ainda não há, e na próxima vez pode haver. */
  pegar(c: CarroDeFora, demora: number): Reflexo | null {
    const { modelo, cara, cor, bits } = c.ultimo;
    const onibus = (bits & NO_CARRO.onibus) !== 0;
    const livres = this.todos.filter((r) => !r.c && (onibus ? r.m.linha !== null : r.m.carro?.ficha === modelo));
    const r = livres.find((q) => q.m.carro?.cara === cara) ?? (onibus ? livres[0] ?? this.maisUmOnibus() : this.maisUm(modelo, cor, cara) ?? livres[0]);
    if (!r) return null;
    r.c = c;
    r.demora = demora;
    r.m.rodou = 0;
    this.transito.entradas.fora.delete(r.m);
    return r;
  }

  private maisUm(id: string, cor: string, cara: number): Reflexo | null {
    const modelo = this.modelos.get(id);
    if (!modelo || this.gastou > MONTA || this.todos.length >= CABEM.carros) return null;
    const antes = performance.now();
    if (!jaMontado(modelo)) montarLeve(modelo);
    const r = this.guardar(this.tela.por(modelo, cor, cara));
    const ms = performance.now() - antes;
    this.gastou += ms;
    this.medidas.montados++;
    this.medidas.carro = Math.max(this.medidas.carro, ms);
    return r;
  }

  /** O ônibus é um modelo inteiro, e vem aos pedaços. */
  private maisUmOnibus(): Reflexo | null {
    if (this.todos.filter((r) => r.m.linha).length >= CABEM.onibus) return null;
    const montagem = (this.onibus ??= criarComPortasAosPoucos());
    let pronto: Reflexo | null = null;
    while (!pronto && this.gastou < MONTA) {
      const antes = performance.now();
      const p = montagem.next();
      if (p.done) {
        this.onibus = null;
        pronto = this.guardar(this.tela.porOnibus(p.value, []));
      }
      const ms = performance.now() - antes;
      this.gastou += ms;
      this.medidas.onibus = Math.max(this.medidas.onibus, ms);
    }
    return pronto;
  }

  private guardar(m: Motorista): Reflexo {
    const r = new Reflexo(m, this.tela.fichas.get(m)!, (outro) => outro === this.passeio.dele.carro);
    this.todos.push(r);
    this.porM.set(m, r);
    this.corpos?.donos.add(r);
    return r;
  }

  soltar(r: Reflexo): void {
    if (!r.c) return;
    r.soltar();
    this.corpos?.largar(r);
    this.transito.entradas.fora.add(r.m);
  }

  /** Com todos no lugar do quadro. */
  desenhar(dt: number, camera: Parameters<BarulhoDoTransito['atualizar']>[0]): void {
    this.tela.atualizar(dt);
    this.barulho.atualizar(camera);
  }

  /** Como o trânsito e a gente daqui os veem. */
  get vistos(): CarroVisto[] {
    return this.todos.flatMap(({ c, m, caminho }): CarroVisto[] => {
      if (!c) return [];
      const v = carroVisto(m);
      // parado no sinal ou na fila não é um carro largado: quem vem atrás espera, e não dá a volta
      if (m.v < 0.06 && !m.naVaga && !m.vazio && !m.alerta) Object.assign(v, { vx: Math.sin(v.forma.rumo) * 0.06, vz: Math.cos(v.forma.rumo) * 0.06 });
      return [{ ...v, re: caminho.re, seta: m.seta, alerta: m.alerta }];
    });
  }
}
