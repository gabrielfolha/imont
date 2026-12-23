import type { Scene } from 'three';
import { type Aparencia, UNIFORMES, sortearAparencia, sortearCliente } from '../pessoas/aparencia';
import { Ator, type CarroDoAtor } from '../pessoas/ator';
import type { Forma2 } from '../pessoas/mente/plano';
import type { Parados } from '../pessoas/pela-porta';
import type { Presenca } from './caderno';
import { ELENCO } from './elenco';
import { type Motor, sementeDe } from './motor';

/** Só existe no mundo quem está a esta distância do carro, em metros. */
const PERTO = 85;
/** Quem já se despediu fica por ali este tempo, em segundos, ou até o jogador se afastar. */
const DESPEDIDA = 9;
const AFASTOU = 28;
/** Com o carro andando mais que isto (m/s), a porta fecha e quem estava nela já está sentado ou de pé. */
const ARRANCOU = 0.7;

const APARENCIAS: Readonly<Record<string, Aparencia>> = {
  frentista: UNIFORMES.frentista,
  borracheiro: UNIFORMES.borracheiro,
  vo: { ...sortearAparencia(12), silhueta: 'f', idade: 'idoso', cabelo: 'coque', corCabelo: '#d8d4cc', barba: 'nenhuma', chapeu: 'nenhum', altura: 1.55 },
  neide: { ...sortearAparencia(18), silhueta: 'f', idade: 'idoso', cabelo: 'chanel', corCabelo: '#b9b2a8', barba: 'nenhuma', chapeu: 'nenhum', altura: 1.58 },
  nanda: { ...sortearAparencia(11), silhueta: 'f', idade: 'jovem', cabelo: 'rabo', corCabelo: '#2a1a13', barba: 'nenhuma', chapeu: 'nenhum', altura: 1.66 },
  marli: { ...sortearAparencia(15), silhueta: 'f', idade: 'adulto', cabelo: 'coque', barba: 'nenhuma', chapeu: 'nenhum', avental: '#d08d7c', altura: 1.63 },
  valmor: { ...sortearCliente(16), silhueta: 'm', idade: 'adulto', cima: 'social', baixo: 'calca', bolsa: null, estampa: 'lisa' },
  bira: { ...sortearAparencia(14), silhueta: 'm', idade: 'adulto', barba: 'rala', chapeu: 'bone', corChapeu: '#5f93b8' },
  ivo: { ...sortearCliente(13), silhueta: 'm', idade: 'idoso', cabelo: 'curto', barba: 'bigode', cima: 'social', baixo: 'calca', bolsa: null },
};

const aparenciaDe = (id: string, missao: string): Aparencia => APARENCIAS[id] ?? sortearAparencia(ELENCO[id]?.semente ?? (sementeDe(`${missao}:${id}`) % 900) + 40);

/** Alguém da missão, de carne e osso: anda, abre a porta do passageiro, senta e desce. */
class Figurante extends Ator {
  /** Segundos desde que a história não fala mais dele. */
  largado = 0;
  private aceno = 0;

  constructor(cena: Scene, readonly id: string, missao: string) {
    super(cena, aparenciaDe(id, missao), sementeDe(id) % 997, 0);
    this.porta.banco = 'D';
  }

  get x(): number {
    return this.modo === 'aPe' ? this.andante.x : this.porta.onde.x;
  }

  get z(): number {
    return this.modo === 'aPe' ? this.andante.z : this.porta.onde.z;
  }

  get passando(): boolean {
    return this.modo === 'indo' || this.modo === 'entrando';
  }

  sentar(): void {
    this.sentarJa();
  }

  /** Faz o que a história diz. `p` nulo é quem já saiu dela. */
  viver(dt: number, p: Presenca | null, carro: { x: number; z: number; velocidade: number }): void {
    const andando = Math.abs(carro.velocidade) > ARRANCOU;
    if (this.modo === 'aPe') this.naCalcada(dt, p, carro);
    else if (this.modo === 'indo') {
      if (andando || p?.onde === 'espera') this.desistir();
      else this.aproximar(dt, false, []);
    } else if (this.modo !== 'dentro') {
      // com o carro saindo não dá para terminar a cena da porta
      if (andando) this.sentarJa();
      else this.embarcar(dt);
    } else if (p?.onde !== 'abordo' && !andando && !this.descer()) {
      const { x, z, rumo } = this.porta.onde;
      const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
      this.porEm(x - c * 1.5, z + s * 1.5, rumo - Math.PI / 2);
    }
    if (p?.onde === 'abordo' && this.modo === 'aPe') this.sentarJa();
  }

  private naCalcada(dt: number, p: Presenca | null, carro: { x: number; z: number; velocidade: number }): void {
    const { andante, animador } = this;
    const [dx, dz] = [carro.x - this.x, carro.z - this.z];
    const d = Math.hypot(dx, dz);
    if (p?.onde === 'vindo') {
      if (d < 9 ? !this.subir() : true) this.irAte(dt, carro.x, carro.z);
      return;
    }
    if (p?.onde === 'espera') {
      andante.esperar(dt, []);
      andante.virar(dt, Math.atan2(dx, dz), 4);
      animador.olhar = d < 30 ? [carro.x, this.pe[1] + 1.1, carro.z] : null;
      // vê o carro chegando e levanta a mão
      if ((this.aceno -= dt) < 0) {
        this.aceno = 4 + (this.id.length % 3);
        animador.fazer(d < 45 && d > 6 && Math.abs(carro.velocidade) > 1 ? 'chamar' : d < 60 ? 'relogio' : 'celular');
      }
      return;
    }
    animador.olhar = null;
    if (p && Math.hypot(p.x - this.x, p.z - this.z) > 0.7) this.irAte(dt, p.x, p.z);
    else andante.esperar(dt, []);
  }

  private irAte(dt: number, x: number, z: number): void {
    this.andante.irAte(dt, x, z, true, []);
  }
}

/** A gente das missões na rua: o motor sabe onde cada um está na história, e aqui isso vira corpo. */
export class GenteDaHistoria {
  private readonly todos = new Map<string, Figurante>();
  private missao = '';

  constructor(private readonly cena: Scene, private carro: CarroDoAtor, private readonly parados: () => readonly Forma2[], private readonly chaoDaRua: (x: number, z: number) => number | null) {}

  private readonly perto: Parados = () => this.parados();

  /** O jogador trocou de carro: quem estava sentado fica no que ele largou, isto é, some; os outros seguem a pé. */
  assumir(carro: CarroDoAtor): void {
    this.carro = carro;
    for (const f of [...this.todos.values()]) {
      if (f.modo !== 'aPe') this.tirar(f);
      else {
        f.largar();
        f.assumir(carro, this.perto);
      }
    }
  }

  /** Quem ainda não acabou de passar pela porta. */
  passando(): string[] {
    return [...this.todos.values()].filter((f) => f.passando).map((f) => f.id);
  }

  atualizar(dt: number, motor: Motor): void {
    const { ativa } = motor;
    const { pos } = this.carro.partida.foto();
    const carro = { x: pos[0], z: pos[2], velocidade: this.carro.partida.carro.velocidade };
    if (ativa && ativa.missao !== this.missao) this.missao = ativa.missao;
    const gente = ativa?.pessoas ?? {};
    let banco = false;
    for (const [id, p] of Object.entries(gente)) {
      if (this.todos.has(id) || p.onde === 'foi' || Math.hypot(p.x - carro.x, p.z - carro.z) > PERTO) continue;
      const y = this.chaoDaRua(p.x, p.z);
      if (y === null) continue;
      const f = new Figurante(this.cena, id, this.missao);
      f.assumir(this.carro, this.perto);
      if (p.onde === 'abordo') f.sentar();
      else f.porEm(p.x, p.z, Math.atan2(carro.x - p.x, carro.z - p.z), y + 1.5);
      this.todos.set(id, f);
    }
    for (const f of [...this.todos.values()]) {
      const p = gente[f.id] ?? null;
      const longe = Math.hypot(f.x - carro.x, f.z - carro.z);
      f.largado = p && p.onde !== 'foi' ? 0 : f.largado + dt;
      if (longe > PERTO + 15 || (f.modo === 'aPe' && f.largado > 0 && (longe > AFASTOU || f.largado > DESPEDIDA))) {
        this.tirar(f);
        continue;
      }
      f.viver(dt, p, carro);
      // só há um banco ao lado: o segundo passageiro vai atrás, onde não se vê
      const sentado = f.modo === 'dentro';
      f.corpo.malha.visible = !(sentado && banco);
      banco ||= sentado;
    }
  }

  desenhar(dt: number): void {
    for (const f of this.todos.values()) if (f.corpo.malha.visible) f.posar(dt);
  }

  private tirar(f: Figurante): void {
    f.destruir();
    this.todos.delete(f.id);
  }

  destruir(): void {
    for (const f of [...this.todos.values()]) this.tirar(f);
  }
}
