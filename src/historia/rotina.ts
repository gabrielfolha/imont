import { mexerDinheiro, mexerRelacao } from './caderno';
import { type Aviso, type Dia, RITMO, type ResultadoDoTurno, acabarTurno, andar, comecarTurno, dormir, hora, horarioDe, largarTurno } from './dia';
import { falar } from './falas';
import type { CidadeDaHistoria } from './lugares';
import type { Motor } from './motor';
import type { Pose } from '../mapa/vaga';
import { hora as noRelogio } from '../tela/relogio-dia';
import type { Trabalho } from './trabalho';
import type { Lugar } from './tipos';

/** A casa em que se entra: quem mora nela dorme na cama, e não no portão. */
export interface CasaPorDentro {
  /** Ele está ao lado da cama, olhando para ela. */
  readonly naCama: boolean;
  /** Onde se acorda. */
  readonly acorda: Pose;
  /** Onde o carro amanhece quando alguém teve de buscá-lo. */
  readonly vaga: Pose;
  /** Um dia novo: o que se quebrou nela aparece consertado. */
  amanhecer(): void;
}

/** O que o dia pede ao jogo. Quem tem o personagem, os carros e a tela implementa. */
export interface JogoDoDia {
  /** Onde ele está a pé, livre para fazer alguma coisa; nulo ao volante ou no meio de uma cena. */
  readonly andando: { x: number; z: number } | null;
  /** Metros até o carro mais perto em que ele pode entrar. */
  readonly ateUmCarro: number;
  /** A primeira casa por dentro, se este mapa a tem. */
  readonly interior?: CasaPorDentro | null;
  /** O carro dele, esteja ele dentro ou não. */
  readonly meuCarro: Pose;
  /** Traz o carro dele para cá. Falso se o lugar está ocupado. */
  levarCarro(onde: Pose): boolean;
  /** Ele aparece de pé aqui. */
  porDePe(onde: Pose): void;
  /** Cobre a tela, troca o que for preciso no escuro e descobre. */
  noEscuro(texto: string, trocar: () => void): void;
  /** Jogando junto, a hora é de todos: a noite só passa quando todos dormem. */
  readonly sala?: { readonly acordadoHa: number; readonly deitado: boolean; deitar(sim: boolean): void } | null;
  /** O resumo do turno, na hora de ir embora. */
  cartao(titulo: string, texto: string, nota: number, saldo: number): void;
}

/** De quão perto se alcança o portão, em metros. */
const NO_PORTAO = 1.3;
/** Tão perto da própria porta ninguém se muda para a do vizinho: em terreno estreito os dois portões quase se encostam. */
const DA_PORTA = 4;
/** Dormiu com o carro mais longe que isto: alguém busca. */
const LONGE = 90;
/** Metros ao longo da rua, a partir do portão, em que se tenta deixar o carro quando a frente está tomada. */
const OUTRAS_VAGAS = [6.5, -6.5, 13, -13, 20, -20];
/** Quem acabou de acordar não tem sono, em minutos do jogo. */
const DESPERTO = 25;

interface Aqui {
  dica: string;
  longe: number;
  fazer(): void;
}

/** De que lado da calçada fica a rua, para quem sai de casa olhar para o carro. */
export const olhandoOCarro = (casa: Lugar): number => Math.atan2(casa.x - casa.porta.x, casa.z - casa.porta.z);

/** O dia dentro do jogo: o relógio anda, o patrão chama, e o F a pé trabalha, dorme e muda de casa. Nada disto é obrigatório. */
export class Rotina {
  private aqui: Aqui | null = null;
  private olhar = 0;
  private readonly primeira: Lugar;

  constructor(private readonly jogo: JogoDoDia, private readonly motor: Motor, private readonly cidade: CidadeDaHistoria, private readonly trabalho: Trabalho) {
    this.primeira = cidade.casa();
    trabalho.aoAcabar = (r) => this.saiuDoTurno(r);
  }

  /** Quem fechou a página no meio do turno ainda o tem por fazer. Chame depois de o trabalho entregar o que tinha. */
  abrir(): void {
    largarTurno(this.dia);
  }

  get dia(): Dia {
    return this.motor.caderno.dia;
  }

  get casa(): Lugar {
    return this.motor.caderno.casa!;
  }

  /** A casa por dentro, se é nela que ele mora. */
  private get interior(): CasaPorDentro | null {
    return this.motor.caderno.mudou ? null : (this.jogo.interior ?? null);
  }

  /** "Segunda, 10:24", como no relógio da tela. */
  get relogio(): string {
    return `${horarioDe(this.dia.n).nome}, ${noRelogio(this.dia.minuto)}`;
  }

  /** Uma linha para quem pergunta ao celular o que há para hoje. */
  get agenda(): string {
    const { dia } = this;
    const { turno } = horarioDe(dia.n);
    if (!turno) return 'Folga. O Panela Torta não abre aos domingos.';
    if (dia.turno === 'feito') return 'Turno feito. O resto do dia é seu.';
    return dia.minuto < turno.entra ? `Turno às ${hora(turno.entra)} no Panela Torta.` : 'O turno no Panela Torta espera por você.';
  }

  passo(dt: number): void {
    // em sala o dia dele espera, a não ser no meio do turno: ninguém chega atrasado por estar com os amigos
    const espera = this.jogo.sala && this.dia.turno !== 'dentro';
    for (const a of andar(this.dia, espera ? 0 : dt)) this.avisar(a);
    if ((this.olhar -= dt) > 0) return;
    this.olhar = 0.12;
    this.aqui = this.procurar();
  }

  /** O que a tecla F faz aqui, a pé, se o portão ou o quadro de chaves está mais perto que o carro. */
  get dica(): string | null {
    return this.aqui?.dica ?? null;
  }

  /** Tecla F. Devolve se cuidou dela. */
  agir(): boolean {
    this.aqui = this.procurar();
    const { aqui } = this;
    this.aqui = null;
    aqui?.fazer();
    return aqui !== null;
  }

  private procurar(): Aqui | null {
    const p = this.jogo.andando;
    if (!p) return null;
    const { dia, casa, interior, jogo: { sala } } = this;
    if (sala?.deitado) return { dica: 'levantar', longe: 0, fazer: () => sala.deitar(false) };
    const comSono = dia.minuto - horarioDe(dia.n).acorda > DESPERTO || (!!sala && sala.acordadoHa * RITMO.rua > DESPERTO);
    const deitar = () => (sala ? sala.deitar(true) : this.dormir());
    if (interior?.naCama) return comSono ? { dica: 'dormir', longe: 0, fazer: deitar } : null;
    if (dia.turno === 'antes' && this.trabalho.pertoDoQuadro(p.x, p.z)) return { dica: 'começar o turno', longe: 0, fazer: () => this.trabalhar() };
    const ate = (l: Lugar) => Math.hypot(l.porta.x - p.x, l.porta.z - p.z);
    const perto = (l: Lugar): boolean => ate(l) < Math.min(NO_PORTAO, this.jogo.ateUmCarro);
    if (perto(casa)) return comSono && !interior ? { dica: 'dormir', longe: ate(casa), fazer: deitar } : null;
    if (ate(casa) < DA_PORTA) return null;
    // o lote em que ele começou é reservado, e não está entre os prédios
    const outra = [...this.cidade.moradiasPerto(p.x, p.z, NO_PORTAO), this.primeira].filter(perto).sort((a, b) => ate(a) - ate(b))[0];
    return outra ? { dica: 'morar aqui', longe: ate(outra), fazer: () => this.mudar(outra) } : null;
  }

  private dizer(de: string, chave: string): void {
    const { motor, dia } = this;
    const { turno } = horarioDe(dia.n);
    const texto = falar(chave, motor.caderno.usadas).replace('{hora}', turno ? `às ${hora(turno.entra)}` : '').replace(/^às/, 'Às');
    motor.contar(de, texto);
  }

  private avisar(a: Aviso): void {
    const { n, faltas } = this.dia;
    if (a === 'chama') this.dizer('ivo', n === 1 ? 'ivo.primeiro' : 'ivo.chama');
    // de quem anda faltando ele já não espera pontualidade
    else if (faltas === 0) this.dizer('ivo', 'ivo.atrasou');
  }

  private trabalhar(): void {
    const p = comecarTurno(this.dia);
    if (!p) return;
    // o combinado com os outros espera: dá para retomar depois
    this.motor.largar();
    this.motor.ouvintes.mudou();
    this.trabalho.comecar(p);
  }

  private saiuDoTurno(r: ResultadoDoTurno): void {
    const c = this.motor.caderno;
    const a = acabarTurno(this.dia, r);
    mexerDinheiro(c, a.gorjeta, 'Gorjetas do turno');
    mexerDinheiro(c, a.diaria, 'Diária do Panela Torta');
    mexerRelacao(c, 'ivo', a.ivo);
    this.jogo.cartao('Fim do turno', `Seu Ivo: “${falar(a.fala, c.usadas)}”`, r.estrelas, a.gorjeta + a.diaria);
    this.motor.ouvintes.mudou();
  }

  /** A noite passa e ele acorda em casa. */
  dormir(): void {
    const { motor, jogo } = this;
    motor.largar();
    const noMeio = this.dia.turno === 'dentro';
    const comenta = dormir(this.dia);
    jogo.noEscuro(this.relogio, () => {
      const { casa, interior } = this;
      if (noMeio) this.trabalho.largar();
      const { x, z } = jogo.meuCarro;
      if (Math.hypot(x - casa.x, z - casa.z) > LONGE && [...(interior ? [interior.vaga] : []), ...this.lugaresNaFrente()].some((l) => jogo.levarCarro(l))) this.dizer('nanda', 'casa.carro');
      jogo.interior?.amanhecer();
      jogo.porDePe(interior?.acorda ?? { ...casa.porta, rumo: olhandoOCarro(casa) });
      if (comenta) this.dizer('ivo', comenta);
      motor.ouvintes.mudou();
    });
  }

  /** Onde o carro dele pode amanhecer: em frente ao portão ou, com outro carro ali, um pouco para lá ou para cá na mesma rua. */
  private lugaresNaFrente(): Pose[] {
    const { casa, cidade } = this;
    return [casa, ...OUTRAS_VAGAS.flatMap((m) => cidade.junto(casa.x + Math.sin(casa.rumo) * m, casa.z + Math.cos(casa.rumo) * m, 8) ?? [])];
  }

  private mudar(casa: Lugar): void {
    this.motor.morarEm(casa);
    this.dizer('nanda', 'casa.nova');
  }
}
