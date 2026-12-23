import type { Scene } from 'three';
import type { ComandoAPe } from './andante';
import { UNIFORMES } from './aparencia';
import { type NomeGesto, type Objeto } from './anim/gestos';
import { Ator } from './ator';
import type { Atendente } from './elenco';
import type { Vizinho } from './mente/desvio';

export type Avisar = (texto: string, tipo?: 'ruim' | 'bom' | '') => void;

/** De quão longe do carro a tecla de entrar funciona, em metros. */
const ALCANCE = 2.4;

/** O personagem do jogador: dirige sentado ao volante, desce, anda, corre e volta para o carro. */
export class Manobrista extends Ator implements Atendente {
  /** Uma cena curta em que o jogador não manda nele: entregar a chave, receber a gorjeta. */
  ocupado = false;

  constructor(cena: Scene, private readonly avisar: Avisar) {
    super(cena, UNIFORMES.manobrista, 41);
    this.modo = 'dentro';
  }

  get aPe(): boolean {
    return this.modo === 'aPe';
  }

  get x(): number {
    return this.aPe ? this.andante.x : this.porta.onde.x;
  }

  get z(): number {
    return this.aPe ? this.andante.z : this.porta.onde.z;
  }

  get rumo(): number {
    return this.andante.rumo;
  }

  get rapidez(): number {
    return this.andante.rapidez;
  }

  virar(dt: number, rumo: number): void {
    this.andante.virar(dt, rumo);
  }

  fazer(nome: NomeGesto, objeto?: Objeto): void {
    this.animador.fazer(nome, objeto);
  }

  /** O carro está parado e preso pelo freio de mão. */
  get podeDescer(): boolean {
    const { carro } = this.bordo.partida;
    return Math.abs(carro.velocidade) <= 0.25 && carro.pedais.freioMao >= 0.5;
  }

  /** O carro está ao alcance da tecla de entrar. */
  get pertoDoCarro(): boolean {
    return this.modo === 'aPe' && this.ateOCarro < ALCANCE;
  }

  sair(): void {
    const { carro } = this.bordo.partida;
    if (Math.abs(carro.velocidade) > 0.25) return this.avisar('Pare o carro antes de descer', 'ruim');
    if (!this.podeDescer) return this.avisar('Puxe o freio de mão antes de descer: Espaço', 'ruim');
    const lado = this.descer();
    if (!lado) this.avisar('Sem espaço para abrir a porta: ajeite o carro', 'ruim');
    else if (lado === 'D') this.avisar('Porta do motorista sem espaço: saindo pelo outro lado');
  }

  entrar(): void {
    if (this.ateOCarro > ALCANCE) return this.avisar('Chegue perto do carro para entrar');
    if (!this.subir()) this.avisar('Sem espaço para abrir a porta deste carro', 'ruim');
  }

  /** Move tudo. `comando` só vale a pé. */
  passo(dt: number, comando: ComandoAPe, camera: number, gente: readonly Vizinho[]): void {
    if (this.modo === 'aPe') {
      if (this.ocupado) this.andante.esperar(dt, gente);
      else this.andante.mandar(dt, comando, camera, gente);
    } else if (this.modo === 'indo') this.irParaAPorta(dt, comando, gente);
    else this.embarcar(dt);
  }

  private irParaAPorta(dt: number, comando: ComandoAPe, gente: readonly Vizinho[]): void {
    const { ha } = this.caminho!;
    // mexeu nas teclas: desistiu de entrar
    if (ha > 0.35 && Math.hypot(comando.frente, comando.lado) > 0.5) return this.desistir();
    if (ha > 7) {
      this.avisar('Não deu para chegar na porta', 'ruim');
      return this.desistir();
    }
    this.aproximar(dt, comando.correr, gente);
  }

  override sentarJa(): void {
    super.sentarJa();
    this.ocupado = false;
  }
}
