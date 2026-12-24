import type { Scene } from 'three';
import type { Comando } from '../jogo/cambio';
import type { ComandoAPe } from './andante';
import { UNIFORMES } from './aparencia';
import { type NomeGesto, type Objeto } from './anim/gestos';
import { Ator } from './ator';
import type { Atendente } from './elenco';
import type { Veste } from './eu';
import type { Vizinho } from './mente/desvio';

export type Avisar = (texto: string, tipo?: 'ruim' | 'bom' | '') => void;

/** De quão longe do carro a tecla de entrar funciona, em metros. */
export const ALCANCE = 2.4;
/** Até esta velocidade (uns 15 km/h), a tecla de descer vai parando o carro sozinha, em m/s. */
const DEVAGAR = 4.2;
const PARADO = 0.25;
/** Segundos tentando chegar na porta; passou disso, há algo no caminho. */
const DEMORA = 5;
/** Ou este tempo sem sair do lugar: outro carro fecha a passagem. */
const EMPACOU = 1;

/** O personagem do jogador: dirige sentado ao volante, desce, anda, corre e volta para o carro. */
export class Manobrista extends Ator implements Atendente {
  /** Uma cena curta em que o jogador não manda nele: entregar a chave, receber a gorjeta. */
  ocupado = false;
  /** Pediu para descer com o carro andando ou solto: ele freia, puxa o freio de mão e só então abre a porta. */
  querDescer = false;
  /** O que ele veste, se quem joga já escolheu alguma coisa: é o que os amigos veem. */
  veste: Veste | null = null;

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
    return Math.abs(carro.velocidade) <= PARADO && carro.pedais.freioMao >= 0.5;
  }

  /** O carro está ao alcance da tecla de entrar. */
  get pertoDoCarro(): boolean {
    return this.modo === 'aPe' && this.ateOCarro < ALCANCE;
  }

  sair(): void {
    const { carro } = this.bordo.partida;
    if (Math.abs(carro.velocidade) > DEVAGAR) return this.avisar('Rápido demais para descer', 'ruim');
    if (!this.podeDescer) return void (this.querDescer = !this.querDescer);
    this.querDescer = false;
    const lado = this.descer();
    if (!lado && this.escapar()) this.avisar('Porta presa: você saiu pela janela');
    else if (!lado) this.avisar('Não há onde pisar em volta do carro', 'ruim');
    else if (lado === 'D') this.avisar('Porta do motorista sem espaço: saindo pelo outro lado');
  }

  /** Desce do carro em que ia de carona. Falso se não há onde pisar. */
  descerDaCarona(): boolean {
    if (this.descer() || this.escapar()) return true;
    this.avisar('Não há onde pisar em volta do carro', 'ruim');
    return false;
  }

  /** O que o carro recebe dos pés dele. Quem pediu para descer para o carro; acelerar desiste. */
  pedais<C extends Comando>(c: C): C {
    if (!this.querDescer) return c;
    if (c.frente > 0.3) this.querDescer = false;
    if (!this.querDescer) return c;
    const parado = Math.abs(this.bordo.partida.carro.velocidade) <= PARADO;
    return { ...c, frente: 0, tras: Math.max(c.tras, 0.35), freioMao: parado ? 1 : c.freioMao, emJogo: false };
  }

  entrar(): void {
    if (this.ateOCarro > ALCANCE) return this.avisar('Chegue perto do carro para entrar');
    if (!this.subir()) this.pelaJanela();
  }

  /** Apertado demais para a porta: ninguém fica a pé por causa disso. */
  private pelaJanela(): void {
    this.sentarJa();
    this.avisar('Porta presa: você entrou pela janela');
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
    const { ha, parado } = this.caminho!;
    // mexeu nas teclas: desistiu de entrar
    if (ha > 0.35 && Math.hypot(comando.frente, comando.lado) > 0.5) return this.desistir();
    if (ha > DEMORA || parado > EMPACOU) return this.pelaJanela();
    this.aproximar(dt, comando.correr, gente);
  }

  override sentarJa(): void {
    super.sentarJa();
    this.ocupado = this.querDescer = false;
  }
}
