import type { FichaCarro } from '../carros';
import { type Dobras, anguloDobrado } from '../carros/comum/espelhos';
import type { Objeto } from '../mapa/objetos';
import { suspensoes } from '../carros/suspensoes';
import type { EixoSuspensao, Trava } from '../carros/tipos';
import { pisoDaRua } from '../mapa/pisos';
import { type EfeitoPressao, efeitoPressao } from './calibragem';
import { type ContatoPneu, type MedidaPneu, RASPA, encostar, repartir, subindo } from './chao-pneu';
import { eixo as girarEixo, forcaPorEixo, travar } from './diferencial';
import { type Geometria, esterco, geometriaDirecao } from './direcao';
import { retrovisoresDe } from './forma';
import { CAMADA, type JoltModulo } from './jolt';
import type { Movel, Mundo } from './mundo';
import {
  type Quat, type V3, cruz, emVolta, girar, juntar, limitar, misturarQuat, ponto, soma, somaVezes, sub, unitario, vezes,
} from './matematica';
import { type Chao, type MolhadoEm, PISOS, type PisoEm, aspereza, misturar, semChuva } from './pisos';
import { type EntradaPneu, PNEU, type SaidaPneu, calcularPneu } from './pneu';
import { capacidadeDe, gasto } from './tanque';
import { type AjustesTrem, type Marcha, TremDeForca, relacaoTotal } from './trem';

/*
 * Por que não o WheeledVehicle do Jolt: foi testado antes (120 Hz, curvas de atrito padrão e plana).
 * Freado numa ladeira de 20% ele desceu 430 mm em 60 s, e a freada alternava entre 2,4 e 4,2 m/s² a cada
 * passo. Aqui o carro é um corpo do Jolt (colisão e integração), mas suspensão, pneu e freio são nossos.
 */

export interface AjustesFisica extends AjustesTrem {
  /** Multiplica a rigidez da suspensão. */
  suspensao: number;
}

export const AJUSTES_FISICA: AjustesFisica = { acelerador: 1, freio: 1, marchaLenta: 6, suspensao: 1 };

/** O que chega dos pedais e do volante, já decidido pelo câmbio. */
export interface Pedais {
  marcha: Marcha;
  /** 0 a 1. */
  acelerador: number;
  freio: number;
  freioMao: number;
  /** -1 (batente à direita) a 1 (batente à esquerda). */
  volante: number;
}

export interface FotoRoda {
  centro: V3;
  /** Quanto a roda subiu em relação à posição de repouso, no eixo do carro. */
  subida: number;
  esterco: number;
  giro: number;
}

/** Estado desenhável do carro num instante. */
export interface FotoCarro {
  pos: V3;
  rot: Quat;
  rodas: [FotoRoda, FotoRoda, FotoRoda, FotoRoda];
  /** Quanto cada retrovisor de fora está dobrado, em rad. */
  espelhos: Dobras;
}

interface Roda {
  /** Ponto fixo da suspensão no carro (a roda em repouso fica embaixo dele). */
  x: number;
  z: number;
  dianteira: boolean;
  medida: MedidaPneu;
  cargaNominal: number;
  suspensao: EixoSuspensao;
  mola: number;
  amortecedor: number;
  /** Quantas vezes a roda é mais pesada e dura que a de um carro de passeio. */
  porte: number;
  /** Subida da roda em relação ao repouso e velocidade vertical própria. */
  subida: number;
  velocidade: number;
  omega: number;
  giro: number;
  estica: V3;
  esterco: number;
  carga: number;
  uso: number;
  naGuia: boolean;
  /** A banda está em cima de um degrau: daqui ela termina de subir, mesmo que a roda vire. */
  subindo: boolean;
  /** Há quanto ela força contra uma quina com o pé no acelerador, sem sair do lugar, de 0 a 1. */
  insiste: number;
  /** Quanto a roda está enterrada no chão mole, em metros, e quanto ela já cavou, de 0 a 1. */
  afundada: number;
  cavado: number;
  /** Freio que o controle de tração pôs nesta roda, em Nm. */
  freioTracao: number;
  /** Quanto do freio o ABS está tirando desta roda, de 0 a 1. */
  alivioAbs: number;
  /** Freio que o controle de estabilidade pôs nesta roda, em Nm. */
  freioEstavel: number;
  /** Força do chão nesta roda no passo passado, para a frente do carro, em newtons. */
  forca: number;
  /** Velocidade da roda subindo contra a carroceria, em m/s. */
  curso: number;
  /** Quanto o pneu está amassado, em metros. */
  amassado: number;
  /** Quanto o chão segura esta roda rolando, em newtons. */
  arrasta: number;
  /** Quanto a guia empurra a lateral desta roda, em newtons, positivo para a esquerda. */
  empurra: number;
}

/** O que muda numa roda de um passo para o outro. */
const DA_RODA = ['subida', 'velocidade', 'omega', 'giro', 'estica', 'esterco', 'carga', 'afundada', 'cavado', 'amassado', 'subindo', 'insiste'] as const;

/** Tudo que é preciso para deixar um carro exatamente como ele estava. */
export interface EstadoCarro {
  pos: V3;
  rot: Quat;
  vel: V3;
  ang: V3;
  pedais: Pedais;
  pressao: [number, number, number, number];
  tanque: number;
  travas: Record<Trava, boolean>;
  rodas: Pick<Roda, (typeof DA_RODA)[number]>[];
  /** Para que lado cada retrovisor de fora ficou dobrado. */
  espelhos: [Dobra, Dobra];
  dormindo: boolean;
}

/** Retrovisor de fora: 0 aberto, 1 dobrado para trás e -1 para a frente. */
export type Dobra = 0 | 1 | -1;

/** A roda no chão neste passo: o que segura o peso e o que falta para calcular o atrito. */
interface Apoio {
  centro: V3;
  velCorpo: V3;
  /** Peso e resistência do chão mole, já como forças no mundo. */
  forcas: { forca: V3; onde: V3 }[];
  banda: { carga: number; normal: V3; onde: V3; vel: V3 }[];
  direcoes: { frente: V3; lado: V3 }[];
  frente: V3;
  lado: V3;
  entrada: Omit<EntradaPneu, 'torqueMotor' | 'torqueFreio'>;
  freada: Freada;
}

/** O que segura uma roda, em Nm: o freio que a eletrônica consegue aliviar, o que prende de vez e a rolagem. */
interface Freada {
  pedal: number;
  preso: number;
  rolagem: number;
}

const G = 9.81;
const NEUTRA = { lateral: 1, abre: 0, firmeza: 1 } as const;
const DENSIDADE_AR = 1.2;
/** Carga por roda até onde servem os valores de carro de passeio; acima dela roda, pneu e batente crescem juntos. */
const CARGA_LEVE = 4100;
const MASSA_RODA = 30;
const INERCIA_RODA = 1.1;
const RIGIDEZ_PNEU_VERTICAL = 185_000;
const AMORT_PNEU_VERTICAL = 900;
/** Depois do batente a borracha acaba e a suspensão encosta no metal, em metros. */
const FOLGA_BATENTE = 0.03;
/** Sem ninguém dentro e quase quieto, até `ate` m/s, o atrito seco dos amortecedores prende o balanço que sobra. */
const PRENDE = { amortecimento: 0.6, ate: 0.05 } as const;
/** O aro encosta no chão quando o pneu amassa mais que esta fração da largura dele. */
const FLANCO = 0.5;
const RIGIDEZ_ARO = 700_000;
/**
 * Quina de guia ou de buraco, na banda: o pneu amassa em volta dela, então cede mais que no chão e a borracha `morde`.
 * É isto que faz a roda subir 13 cm quase parada. Sem pé no acelerador e devagar ela `para` ali, freada por esta parte
 * da carga. Já encostada, sem embalo, faltaria força a quase todo carro de passeio: com o pé embaixo e o carro mais
 * lento que `parada`, em m/s, o empurrão `dobra` para cima ao longo de `demora` segundos, até a roda vencer.
 */
const QUINA = { cede: 0.4, morde: 0.7, para: 0.25, dobra: 1.3, parada: 0.2, demora: 0.4 } as const;
/** A lateral do pneu na guia: cede até o aro, que quase não cede, mata o embalo sem quicar e esfrega. */
const LATERAL = { borracha: 0.025, aro: 700_000, teto: 4, amortece: 24_000, esfrega: 0.25 } as const;
/** Correndo, a roda precisa chegar mais de frente para subir: seno do ângulo de 50 km/h em diante. */
const RASPA_CORRENDO = 0.34;
const RASPA_SUBINDO = 0.07;
/** Metros patinando para a roda cavar tudo, e metros andando para sair da própria cova. */
const PATINA_ATE_CAVAR = 6;
const ANDA_ATE_SAIR = 0.7;
/** Resistência do chão mole: fração do peso por fração do raio enterrada. */
const EMPURRA_LAMA = 1.35;
/** Quanto a roda da frente mais presa puxa o volante, em rad por newton, e o máximo que ele cede, em rad. */
const PUXA_VOLANTE = 2.2e-4;
const PUXAO_MAXIMO = 0.035;
/** A guia pega na frente do pneu e vira a roda para longe dela, em rad por newton. */
const ENDIREITA = 8e-6;
/**
 * Quanto os freios seguram, em vezes o peso do carro. Com ABS, o fim do curso do pedal ganha um reforço:
 * pé no fundo sempre passa do que o melhor pneu aguenta, e quem decide é o ABS.
 */
const FREIO_FUNDO = { comAbs: 1.25, reforco: 0.45, semAbs: 1.05 } as const;
/** Sem ABS a divisão é fixa, quase tudo na frente: freando forte o peso vai para lá, e a traseira não pode travar primeiro. */
const FREIO_NA_FRENTE = 0.82;
/**
 * ABS: segura cada roda escorregando `alem` vezes o ponto em que o pneu agarra mais, entre `menor` e
 * `maior`. Um pouco depois do pico quase não perde freio, e sobra pneu para o volante. Abaixo de
 * `minima`, em m/s, o sistema dorme e a roda pode travar, como no carro de verdade.
 */
const ABS = { alem: 1.3, menor: 0.05, maior: 0.2, minima: 1.6 } as const;
/**
 * Controle de estabilidade, acima de `minima` (m/s). Compara o giro do carro com o que o volante pede e o
 * que o chão deixa; passou da folga, ou o eixo de trás escorregou mais que `deriva` (rad), ele corrige com o freio
 * de um lado só. `tempo` e `volta` dizem a força: em quantos segundos quer zerar o erro e quanto a deriva pesa.
 */
const ESTAVEL = { minima: 5, folga: 0.06, parte: 0.1, tempo: 0.12, deriva: 0.07, volta: 10, atraso: 0.08, corte: 3 } as const;
/** Segundos que a luz fica acesa depois do último acerto. */
const LUZ_ESTAVEL = 0.25;
/** Freio de mão de botão, puxado andando: freada de emergência nas quatro rodas, em vezes o peso. */
const EMERGENCIA = 0.66;
/**
 * O que o pneu perde arrastando depressa. Quem puxa a alavanca dosa no limite de travar: a roda de trás
 * para, solta a lateral e a traseira sai na curva, mas o freio não perde força com a velocidade.
 */
const PERDE = { solto: 0.3, naAlavanca: 0 } as const;
/** Por roda, em Nm. Carro pesado tem freio de mão e trava maiores: o segundo número é fração do peso. */
const TORQUE_FREIO_MAO = [1500, 0.35] as const;
const TORQUE_P = [2200, 0.5] as const;
/** Motor desligado e engatado: quantas vezes o atrito dele na lenta os cilindros seguram antes de girar. */
const COMPRESSAO = 4;
/** Quem empurra: parte do peso do carro que os braços movem, até que velocidade (m/s) as pernas acompanham e o máximo, em newtons. */
const BRACOS = 0.045;
const PASSO_DE_GENTE = 1.35;
const BRACOS_NO_MAXIMO = 1200;
/** O carro gira um pouco mais fácil que uma caixa cheia: a cabine é oca. */
const OCO = 0.92;
export const AMORTECE_GIRO = 0.05;
/** Rapidez do retrovisor dobrando num empurrão e sendo aberto, em rad/s. */
const FECHA = 14;
const ABRE = 3;

/**
 * Um carro do mundo, dirigido ou parado. Os dois são o mesmo corpo, com a mesma suspensão e o mesmo pneu:
 * por isso entrar num carro parado ou largar o que se dirige não mexe nele nem um milímetro. O que muda é
 * `ocupado`: sem ninguém, o motor fica desligado e o carro dorme, sem custo, até alguma coisa tocar nele.
 */
export class Carro implements Movel {
  readonly geometria: Geometria;
  readonly corpo: JoltModulo.Body;
  readonly trem: TremDeForca;
  readonly rodas: Roda[];
  /** Velocidade para a frente, m/s. */
  velocidade = 0;
  pedais: Pedais = { marcha: 'P', acelerador: 0, freio: 0, freioMao: 0, volante: 0 };
  ajustes: AjustesFisica = { ...AJUSTES_FISICA };
  /** O chão debaixo de cada roda, lido em (x, z) do mundo. */
  pisoEm: PisoEm = pisoDaRua;
  molhadoEm: MolhadoEm = semChuva;
  /** Pressão de agora em cada pneu, em libras: frente esquerda, frente direita, trás esquerda, trás direita. */
  pressao: [number, number, number, number];
  /** Litros no tanque. */
  tanque: number;
  /** Alguém no volante. O motor está ligado, se houver gasolina. */
  ocupado = true;
  /** Sem gasolina e com gente empurrando: o acelerador vira a força dos braços. */
  empurrado = false;
  /** O maior dos movimentos da carroceria no último passo, em m/s ou rad/s. */
  agito = 0;
  /** Diferenciais travados agora. Quem oferece o botão olha `ficha.transmissao.travas`. */
  travas: Record<Trava, boolean> = { dianteira: false, central: false, traseira: false };
  private readonly tracao: { dianteiro: number; traseiro: number };
  private readonly forma: JoltModulo.Shape;
  private readonly centroMassa: V3;
  private readonly temp;
  readonly calibragem: readonly [number, number];
  /** Quanto o acoplamento do meio está fechado, de 0 a 1. */
  private acoplado = 0;
  /** Ângulo que o chão põe a mais nas rodas da frente, em rad. */
  private puxao = 0;
  /** O volante como as rodas já o sentem, de -1 a 1. */
  private coluna = 0;
  /** Giro que o volante pede, em rad/s, e quanto o chão agarra de lado, para o controle de estabilidade. */
  private giroPedido = 0;
  private agarra = 1;
  /** Parte do motor que o controle de estabilidade tira agora, e segundos que faltam para a luz apagar. */
  private corteEstavel = 0;
  private luzEstavel = 0;
  private dorme = false;
  /** Para onde cada retrovisor de fora vai e onde ele está, em rad: esquerdo e direito. */
  private dobras: [Dobra, Dobra] = [0, 0];
  private angulos: [number, number] = [0, 0];
  /** Quanto cada eixo do corpo cede a um torque, em 1/(kg·m²). */
  private readonly giroCede: V3;
  /** Meio do vidro de cada retrovisor de fora, no espaço do carro: esquerdo e direito. */
  readonly centros: readonly V3[];
  /** O carro para quem só quer saber onde ele está. */
  readonly objeto: Objeto;

  constructor(private readonly mundo: Mundo, readonly ficha: FichaCarro, pos: V3, rot: Quat, retrovisores?: V3[], objeto?: Objeto) {
    const f = ficha;
    this.objeto = objeto ?? { nome: 'carro', forma: { tipo: 'carro', ficha, cor: '#8d9396' }, pos, rot };
    this.geometria = geometriaDirecao(f);
    this.tracao = forcaPorEixo(f.tracao, f.transmissao.divisaoFrente);
    this.trem = new TremDeForca(f);
    this.calibragem = f.calibragem ?? [32, 32];
    this.pressao = [this.calibragem[0], this.calibragem[0], this.calibragem[1], this.calibragem[1]];
    this.tanque = 0.6 * capacidadeDe(f);
    this.centroMassa = [0, f.alturaCG, f.entreEixos * (f.pesoDianteiro - 0.5)];
    const J = mundo.J;
    this.forma = mundo.formaDe(f, retrovisores);
    this.centros = retrovisores ?? retrovisoresDe(f);
    // inércia de caixa com o tamanho do carro
    const caixa = (a: number, b: number) => (f.massa * (a * a + b * b) * OCO) / 12;
    const inercia: V3 = [caixa(f.altura, f.comprimento), caixa(f.largura, f.comprimento), caixa(f.largura, f.altura)];
    this.giroCede = [1 / inercia[0], 1 / inercia[1], 1 / inercia[2]];
    this.corpo = this.criarCorpo(pos, rot, inercia);
    mundo.seguir(this.corpo, this);
    this.rodas = [0, 1, 2, 3].map((i) => this.criarRoda(i));
    this.temp = { forca: new J.Vec3(), torque: new J.Vec3(), pos: new J.RVec3(), rot: new J.Quat(0, 0, 0, 1) };
  }

  private criarCorpo(pos: V3, rot: Quat, inercia: V3): JoltModulo.Body {
    const J = this.mundo.J;
    const f = this.ficha;
    const c = this.forma.GetCenterOfMass();
    const desvio = new J.Vec3(this.centroMassa[0] - c.GetX(), this.centroMassa[1] - c.GetY(), this.centroMassa[2] - c.GetZ());
    const forma = new J.OffsetCenterOfMassShape(this.forma, desvio);
    const p = new J.RVec3(...pos);
    const q = new J.Quat(...rot);
    const cfg = new J.BodyCreationSettings(forma, p, q, J.EMotionType_Dynamic, CAMADA.carro);
    const diag = new J.Vec3(...inercia);
    cfg.mOverrideMassProperties = J.EOverrideMassProperties_MassAndInertiaProvided;
    cfg.mMassPropertiesOverride.mMass = f.massa;
    cfg.mMassPropertiesOverride.mInertia = J.Mat44.prototype.sScaleVec3(diag);
    cfg.mLinearDamping = 0;
    cfg.mAngularDamping = AMORTECE_GIRO;
    cfg.mAllowSleeping = false;
    cfg.mFriction = 0.3;
    cfg.mRestitution = 0;
    cfg.mNumVelocityStepsOverride = 12;
    // raspando o fundo, a emenda entre dois triângulos do chão não pode virar um degrau
    cfg.mEnhancedInternalEdgeRemoval = true;
    const corpo = this.mundo.corpos.CreateBody(cfg);
    this.mundo.corpos.AddBody(corpo.GetID(), J.EActivation_Activate);
    for (const o of [cfg, desvio, p, q, diag]) J.destroy(o);
    return corpo;
  }

  private criarRoda(i: number): Roda {
    const f = this.ficha;
    const dianteira = i < 2;
    const lado = i % 2 === 0 ? 1 : -1;
    const massa = (f.massa * (dianteira ? f.pesoDianteiro : 1 - f.pesoDianteiro)) / 2;
    const suspensao = (f.suspensao ?? suspensoes.passeio)[dianteira ? 'dianteira' : 'traseira'];
    const w = 2 * Math.PI * suspensao.rigidez;
    const cargaNominal = massa * G;
    // o pneu amassa com o peso; a medida é maior para a roda desenhada encostar certinho no chão
    const porte = Math.max(1, cargaNominal / CARGA_LEVE);
    const raio = f.raioRoda + cargaNominal / (RIGIDEZ_PNEU_VERTICAL * porte);
    return {
      x: (lado * (dianteira ? f.bitolaDianteira : f.bitolaTraseira)) / 2,
      z: ((dianteira ? 1 : -1) * f.entreEixos) / 2,
      dianteira, cargaNominal, porte, suspensao,
      medida: { raio, meiaLargura: f.larguraPneu / 2 },
      mola: massa * w * w,
      amortecedor: 2 * suspensao.amortecimento * massa * w,
      subida: 0, velocidade: 0, omega: 0, giro: 0, estica: [0, 0, 0], esterco: 0, carga: cargaNominal, uso: 0, naGuia: false, subindo: false, insiste: 0,
      afundada: 0, cavado: 0, freioTracao: 0, alivioAbs: 0, freioEstavel: 0, forca: 0, curso: 0, amassado: 0, arrasta: 0, empurra: 0,
    };
  }

  /** Calcula as forças do passo. Deve ser chamado antes de `mundo.passo`. */
  aplicarForcas(dt: number): void {
    const f = this.ficha;
    const b = this.lerCorpo(dt);
    const frente = girar(b.rot, [0, 0, 1]);
    const cima = girar(b.rot, [0, 1, 0]);
    const cm = soma(b.pos, girar(b.rot, this.centroMassa));
    const velEm = (p: V3): V3 => soma(b.vel, cruz(b.ang, sub(p, cm)));
    this.velocidade = ponto(b.vel, frente);
    this.agito = Math.max(Math.hypot(...b.vel), Math.hypot(...b.ang));

    const { atraso = 0 } = f.direcao ?? {};
    this.coluna += (this.pedais.volante - this.coluna) * (atraso > 0 ? 1 - Math.exp(-dt / atraso) : 1);
    const { de, dd } = esterco(f, this.geometria, this.coluna);
    let total: V3 = vezes(b.vel, -0.5 * DENSIDADE_AR * f.arrasto * Math.hypot(...b.vel));
    let torque: V3 = [0, 0, 0];
    const aplicar = (forcaV: V3, onde: V3) => {
      total = soma(total, forcaV);
      torque = soma(torque, cruz(sub(onde, cm), forcaV));
    };

    if (this.empurrado && this.ocupado && !this.ligado) total = soma(total, vezes(frente, this.empurrao()));
    this.puxarVolante(dt);
    const apoios = this.rodas.map((r, i) => {
      r.esterco = i === 0 ? de + this.puxao : i === 1 ? dd + this.puxao : 0;
      const centro = soma(b.pos, girar(b.rot, [r.x, f.raioRoda + r.subida, r.z]));
      const rotRoda = r.esterco === 0 ? b.rot : juntar(b.rot, emVolta([0, 1, 0], r.esterco));
      const velCorpo = velEm(centro);
      r.curso = r.velocidade - ponto(velCorpo, cima);
      const velCentro = somaVezes(velCorpo, cima, r.curso);
      return { ...this.apoiar(r, i, centro, rotRoda, velCentro, b.ang, dt), centro, velCorpo };
    });
    this.estabilizar(ponto(b.ang, cima), ponto(b.vel, girar(b.rot, [1, 0, 0])), dt);
    const pneus = this.transmitir(apoios, dt);

    this.rodas.forEach((r, i) => {
      const { centro, velCorpo, forcas, banda, direcoes, frente: paraFrente, lado, entrada } = apoios[i]!;
      const p = pneus[i]!;
      // guardado no mundo: girar o volante parado não empurra o carro
      r.estica = soma(vezes(paraFrente, p.esticaFrente), vezes(lado, p.esticaLado));
      r.omega = p.omega;
      r.uso = p.uso;
      r.forca = p.forcaFrente;
      r.carga = entrada.carga;
      const doAtrito = banda.map((c, n) => {
        const parte = c.carga / entrada.carga;
        const d = direcoes[n]!;
        return { forca: soma(vezes(d.frente, p.forcaFrente * parte), vezes(d.lado, p.forcaLado * parte)), onde: c.onde };
      });
      // a parte da força no eixo da suspensão empurra a roda; o resto vai direto para o carro
      let naRoda = 0;
      for (const { forca: fc, onde } of [...forcas, ...doAtrito]) {
        const v = ponto(fc, cima);
        naRoda += v;
        aplicar(somaVezes(fc, cima, -v), onde);
      }
      aplicar(vezes(cima, this.mexerSuspensao(r, this.rodas[i ^ 1]!, naRoda, ponto(velCorpo, cima), dt)), centro);
      r.giro += r.omega * dt;
    });

    this.temp.forca.Set(...total);
    this.temp.torque.Set(...torque);
    this.corpo.AddForce(this.temp.forca);
    this.corpo.AddTorque(this.temp.torque);
  }

  /** Uma roda da frente no barro, na grama ou murcha segura mais que a outra e puxa a direção para o lado dela. */
  private puxarVolante(dt: number): void {
    const [e, d] = [this.rodas[0]!, this.rodas[1]!];
    const andando = limitar(this.velocidade / 1.5, -1, 1);
    const alvo = limitar((e.arrasta - d.arrasta) * PUXA_VOLANTE + (e.empurra + d.empurra) * ENDIREITA, -PUXAO_MAXIMO, PUXAO_MAXIMO) * andando;
    this.puxao += (alvo - this.puxao) * (1 - Math.exp(-dt / 0.15));
  }

  /**
   * Controle de estabilidade. `giro` é a guinada e `deLado` a velocidade do centro de massa, positivos para a
   * esquerda. Rodando demais, freia a roda da frente do lado de fora; abrindo a curva, a de trás do lado de
   * dentro. Os dois cortam o motor. A alavanca puxada desliga: quem puxou quer a traseira solta.
   */
  private estabilizar(giro: number, deLado: number, dt: number): void {
    const f = this.ficha;
    const v = this.velocidade;
    this.luzEstavel = Math.max(0, this.luzEstavel - dt);
    for (const r of this.rodas) r.freioEstavel = 0;
    const naAlavanca = this.pedais.freioMao > 0.5 && !f.freioEletrico;
    const pede = (Math.max(0, v) * Math.tan((this.rodas[0]!.esterco + this.rodas[1]!.esterco) / 2)) / f.entreEixos;
    const deixa = (0.95 * this.agarra * G) / Math.max(1, v);
    this.giroPedido += (limitar(pede, -deixa, deixa) - this.giroPedido) * (1 - Math.exp(-dt / ESTAVEL.atraso));
    this.corteEstavel *= Math.exp(-dt / 0.1);
    if (!f.estabilidade || !this.ligado || naAlavanca || v < ESTAVEL.minima) return;
    const passa = (x: number, folga: number) => Math.sign(x) * Math.max(0, Math.abs(x) - folga);
    const erro = passa(giro - this.giroPedido, ESTAVEL.folga + ESTAVEL.parte * Math.abs(this.giroPedido));
    // para que lado o eixo de trás escorrega: numa curva apertada e devagar ele segue reto e isto é zero
    const deriva = Math.atan2(deLado - giro * f.entreEixos * f.pesoDianteiro, v);
    // aceleração de guinada que falta, em rad/s²
    const falta = -erro / ESTAVEL.tempo + ESTAVEL.volta * passa(deriva, ESTAVEL.deriva);
    if (Math.abs(falta) < 0.2) return;
    const momento = Math.abs(falta) / this.giroCede[1];
    const lado = falta > 0 ? 0 : 1;
    const naFrente = falta * giro < 0 ? 0.75 : 0.2;
    for (const [i, parte, bitola] of [[lado, naFrente, f.bitolaDianteira], [lado + 2, 1 - naFrente, f.bitolaTraseira]] as const) {
      this.rodas[i]!.freioEstavel = Math.min((2 * momento * parte) / bitola, 1.1 * this.rodas[i]!.carga) * f.raioRoda;
    }
    this.corteEstavel = Math.max(this.corteEstavel, 0.9 * Math.min(1, Math.abs(falta) / ESTAVEL.corte));
    this.luzEstavel = LUZ_ESTAVEL;
  }

  /** O carro tem controle de estabilidade? */
  get temEstabilidade(): boolean {
    return !!this.ficha.estabilidade;
  }

  /** O controle de estabilidade ou o de tração está freando uma roda ou cortando o motor agora? Serve para a luz do painel. */
  get estabilidadeAgindo(): boolean {
    return this.temEstabilidade && this.ligado && (this.luzEstavel > 0 || this.trem.cortando || this.rodas.some((r) => r.freioTracao > 60));
  }

  /** O motor está funcionando. */
  get ligado(): boolean {
    return this.ocupado && this.tanque > 0;
  }

  /** Quanto do tanque está cheio, de 0 a 1. */
  get nivel(): number {
    return this.tanque / capacidadeDe(this.ficha);
  }

  /** Os braços vencem o plano e uma rampinha, em passo de caminhada. */
  private empurrao(): number {
    const sentido = this.pedais.marcha === 'R' ? -1 : 1;
    const folego = limitar(1 - (this.velocidade * sentido) / PASSO_DE_GENTE, 0, 1);
    return sentido * this.pedais.acelerador * folego * Math.min(BRACOS_NO_MAXIMO, BRACOS * this.ficha.massa * G);
  }

  /** Motor -> câmbio -> eixos -> diferenciais -> rodas. Roda sem tração não recebe motor. */
  private transmitir(apoios: Apoio[], dt: number): SaidaPneu[] {
    // sem ninguém, o motor está desligado e a marcha só segura: ela já entrou na conta do freio
    if (!this.ligado) {
      if (this.ocupado) this.trem.apagar(dt);
      return this.rodas.map((r, i) => {
        const inercia = this.inerciaDaRoda(r);
        return calcularPneu({ ...apoios[i]!.entrada, inercia, torqueMotor: 0, torqueFreio: this.frear(r, apoios[i]!, inercia, 0, dt) });
      });
    }
    if (this.trem.apagado) this.trem.zerar();
    this.empurrado = false;
    const [de, dd, te, td] = this.rodas.map((r) => r.omega) as [number, number, number, number];
    const { dianteiro, traseiro } = this.tracao;
    const { marcha } = this.pedais;
    const { acelerador, freio } = this.pesNoMotor();
    const omega = ((de + dd) * dianteiro + (te + td) * traseiro) / 2;
    this.agarra = apoios.reduce((s, { entrada: e }) => s + (e.atrito * e.lado) / 4, 0);
    const { torque, inercia } = this.trem.passo({ marcha, acelerador, freio, omega, velocidade: this.velocidade, ajustes: this.ajustes, dt });
    this.tanque = Math.max(0, this.tanque - gasto(this.trem.queima, dt, this.ficha));
    this.frearQuemPatina(apoios, dt);

    const rodas = this.rodas.map((r, i) => {
      const { entrada } = apoios[i]!;
      const parte = (r.dianteira ? dianteiro : traseiro) / 2;
      const total = this.inerciaDaRoda(r) + inercia * parte;
      const e = { ...entrada, inercia: total, torqueFreio: this.frear(r, apoios[i]!, total, torque * parte, dt) + r.freioTracao };
      return (t: number) => calcularPneu({ ...e, torqueMotor: t });
    });
    // mais torque que isto nenhum pneu segura: é o mesmo que uma trava de aço
    const aco = 1.5 * this.ficha.massa * G * this.ficha.raioRoda;
    const frente = (t: number) => girarEixo(rodas[0]!, rodas[1]!, t, this.travas.dianteira ? aco : 0);
    const tras = (t: number) => girarEixo(rodas[2]!, rodas[3]!, t, this.travas.traseira ? aco : 0);
    // na reduzida o eixo da frente e o de trás ficam presos um no outro, como na caixa de verdade
    const reduzida = this.trem.reduzida && this.ficha.transmissao.reduzida !== undefined;
    const meio = this.travas.central || reduzida ? aco : this.acoplar(((de + dd - te - td) / 2) * this.ficha.raioRoda, dt);
    return travar(this.ficha.tracao === 'integral' ? meio : 0, (t) => {
      const saida = [...frente(torque * dianteiro - t), ...tras(torque * traseiro + t)];
      return { sobra: (saida[0]!.omega + saida[1]!.omega - saida[2]!.omega - saida[3]!.omega) / 2, saida };
    });
  }

  private inerciaDaRoda(r: Roda): number {
    return INERCIA_RODA * r.porte * Math.max(1, this.ficha.raioRoda / 0.34) ** 2;
  }

  /** Acoplamento do meio da integral: fecha sozinho quando um eixo gira mais que o outro. Devolve o torque que ele aguenta. */
  private acoplar(sobra: number, dt: number): number {
    const limite = this.ficha.transmissao.acoplamento ?? 0;
    const alvo = limitar((Math.abs(sobra) - 0.25) / 0.6, 0, 1);
    this.acoplado += (alvo - this.acoplado) * (1 - Math.exp(-dt / (alvo > this.acoplado ? 0.05 : 0.6)));
    return limite * this.acoplado;
  }

  /** Controle de tração por freio: segura a roda que dispara, e o diferencial aberto passa a força para a outra. */
  private frearQuemPatina(apoios: Apoio[], dt: number): void {
    if (!this.ficha.transmissao.controleTracao) return;
    const maximo = 0.22 * this.ficha.massa * G * this.ficha.raioRoda * limitar(2 - Math.abs(this.velocidade) / 12, 0, 1);
    const sobras = this.rodas.map((r, i) => Math.abs(r.omega * this.ficha.raioRoda) - Math.abs(apoios[i]!.entrada.velFrente));
    this.rodas.forEach((r, i) => {
      const puxa = (r.dianteira ? this.tracao.dianteiro : this.tracao.traseiro) > 0;
      const alvo = puxa ? maximo * limitar((sobras[i]! - Math.max(0, sobras[i ^ 1]!) - 0.3) / 0.8, 0, 1) : 0;
      r.freioTracao += (alvo - r.freioTracao) * (1 - Math.exp(-dt / (alvo > r.freioTracao ? 0.04 : 0.15)));
    });
  }

  /**
   * Os pés como o motor os sente. Puxar o freio de mão pisa na embreagem ou tira o empurrão do
   * automático: a marcha lenta não briga com o freio. O de botão, andando, corta também o acelerador.
   */
  private pesNoMotor(): { acelerador: number; freio: number } {
    const { freio, freioMao } = this.pedais;
    const acelerador = this.pedais.acelerador * (1 - this.corteEstavel);
    // quase parado a alavanca segura sozinha, e a embreagem já fica no ponto de quem vai sair na ladeira
    if (freioMao < 0.1 || Math.abs(this.velocidade) < 0.25) return { acelerador, freio };
    const pe = this.ficha.freioEletrico && Math.abs(this.velocidade) > 1 ? 0 : acelerador;
    return { acelerador: pe, freio: pe < 0.1 ? 1 : freio };
  }

  /** O freio que chega a esta roda agora, em Nm, já com o ABS. `motor` é o torque que vem do câmbio para ela. */
  private frear(r: Roda, { entrada, freada }: Apoio, inercia: number, motor: number, dt: number): number {
    const { pedal, preso, rolagem } = freada;
    const passa = this.ficha.semAbs ? pedal : Math.min(pedal + r.freioEstavel, this.limiteAbs(r, entrada, inercia, motor, dt));
    r.alivioAbs = pedal > 0 ? Math.max(0, 1 - passa / pedal) : 0;
    return Math.max(passa, preso) + rolagem;
  }

  /** Mais freio que isto, em Nm, e a roda passaria do ponto em que o pneu ainda freia bem e obedece ao volante. */
  private limiteAbs(r: Roda, e: Apoio['entrada'], inercia: number, motor: number, dt: number): number {
    const chao = Math.abs(e.velFrente);
    if (chao < ABS.minima) return Infinity;
    const sentido = Math.sign(e.velFrente);
    const pico = (e.atrito * e.cargaNominal) / (e.rigidez * (PNEU.rigidez * PNEU.relaxLongo + PNEU.amortecimento * chao));
    const escorrega = limitar(ABS.alem * pico, ABS.menor, ABS.maior);
    // quanto a roda ainda pode perder de giro; o resto é o que o chão e o motor já fazem nela
    const sobra = r.omega * sentido - (chao * (1 - escorrega)) / e.raio;
    return Math.max(0, sentido * (motor - e.raio * r.forca) + ((sobra > 0 ? 1.5 : 0.5) * inercia * sobra) / dt);
  }

  /** O ABS está trabalhando agora? Serve para o som e para a luz do painel. */
  get absAgindo(): boolean {
    return this.rodas.some((r) => r.alivioAbs > 0.02);
  }

  private trava([minimo, fracao]: readonly [number, number]): number {
    return Math.max(minimo, fracao * this.ficha.massa * G * this.ficha.raioRoda);
  }

  private pisar(r: Roda, carga: number, rolagem: number): Freada {
    const f = this.ficha;
    const p = this.pedais;
    const v = Math.abs(this.velocidade);
    // alivia o pedal no fim da freada, como um motorista cuidadoso; parado, segura firme
    const alivio = v < 0.03 ? 1 : 0.42 + 0.58 * limitar(v / 0.9, 0, 1);
    const pe = p.freio ** 1.25 * alivio * this.ajustes.freio;
    // com ABS vem junto a divisão eletrônica: cada roda freia conforme o peso que está nela
    let pedal = f.semAbs
      ? (pe * FREIO_FUNDO.semAbs * f.massa * G * f.raioRoda * (r.dianteira ? FREIO_NA_FRENTE : 1 - FREIO_NA_FRENTE)) / 2
      : pe * (FREIO_FUNDO.comAbs + FREIO_FUNDO.reforco * limitar((p.freio - 0.8) / 0.2, 0, 1)) * carga * f.raioRoda;
    // o de botão, com alguém dirigindo, freia as quatro; quase parado, prende as de trás como a alavanca
    const deBotao = !!f.freioEletrico && this.ocupado;
    if (deBotao) pedal = Math.max(pedal, p.freioMao * EMERGENCIA * limitar((v - 0.3) / 0.7, 0, 1) * carga * f.raioRoda);
    let preso = r.dianteira || (deBotao && v > 1) ? 0 : p.freioMao * this.trava(TORQUE_FREIO_MAO);
    const puxa = r.dianteira ? this.tracao.dianteiro : this.tracao.traseiro;
    if (p.marcha === 'P' && puxa > 0) preso = Math.max(preso, this.trava(TORQUE_P));
    else if (!this.ocupado) preso = Math.max(preso, (puxa * this.compressao(p.marcha)) / 2);
    return { pedal, preso, rolagem: rolagem * carga * f.raioRoda };
  }

  /** Quanto o motor desligado segura as rodas pela marcha que ficou engatada, em Nm. */
  private compressao(marcha: Marcha): number {
    if (marcha === 'N' || marcha === 'P') return 0;
    const engatada = marcha === 'R' ? -1 : marcha === 'D' ? 1 : Number(marcha);
    return COMPRESSAO * this.ficha.motor.freioMotor[0] * Math.abs(relacaoTotal(this.ficha, engatada));
  }

  /** Move a roda para cima e para baixo e devolve a força que chega à carroceria. */
  private mexerSuspensao(r: Roda, vizinha: Roda, naRoda: number, velCima: number, dt: number): number {
    const { sobe, desce, barra, batente, firma = 0 } = r.suspensao;
    const massa = MASSA_RODA * r.porte;
    const k = r.mola * this.ajustes.suspensao;
    const seco = this.ocupado ? 0 : limitar(2 - this.agito / PRENDE.ate, 0, 1) * Math.max(0, PRENDE.amortecimento / r.suspensao.amortecimento - 1);
    const c = r.amortecedor * (1 + seco) * Math.sqrt(this.ajustes.suspensao);
    const passou = Math.max(0, r.subida - sobe);
    let forca = r.cargaNominal + k * r.subida + c * (r.velocidade - velCima);
    forca += k * barra * (r.subida - vizinha.subida);
    // só inclinando: as duas rodas do eixo em sentidos opostos
    forca += 0.5 * c * firma * (r.curso - vizinha.curso);
    // a borracha do batente endurece conforme amassa
    forca += passou * r.mola * batente * (1 + (3 * passou) / FOLGA_BATENTE);
    forca = Math.max(0, forca);
    r.velocidade += ((naRoda - forca) / massa) * dt;
    r.subida += (r.velocidade - velCima) * dt;
    // no fim do curso a roda e a carroceria seguem juntas: a pancada passa inteira
    const fim = limitar(r.subida, -desce, sobe + FOLGA_BATENTE);
    if (r.subida !== fim) {
      r.subida = fim;
      if (fim > 0 ? r.velocidade > velCima : r.velocidade < velCima) {
        forca += (massa * (r.velocidade - velCima)) / dt;
        r.velocidade = velCima;
      }
    }
    return forca;
  }

  /** Onde o pneu encosta, quanto peso cada ponto segura e como o chão reage: tremida, atrito, lama. */
  private apoiar(
    r: Roda, i: number, centro: V3, rotRoda: Quat, velCentro: V3, ang: V3, dt: number,
  ): Omit<Apoio, 'centro' | 'velCorpo'> {
    const eixo = girar(rotRoda, [1, 0, 0]);
    const nome = this.pisoEm(centro[0], centro[2]);
    const piso: Chao = PISOS[nome];
    const molhado = this.molhadoEm(centro[0], centro[2]);
    const pressao = efeitoPressao(this.pressao[i]! / this.calibragem[r.dianteira ? 0 : 1]);
    const altura = aspereza(nome, centro[0], centro[2]) - r.afundada;

    r.medida.raspa = r.subindo ? RASPA_SUBINDO : RASPA + (RASPA_CORRENDO - RASPA) * limitar((Math.abs(this.velocidade) - 5.5) / 8, 0, 1);
    const pe = centro[1] - r.medida.raio;
    const contatos = encostar(this.mundo.chao.contatos(r.medida, centro, eixo), pe)
      .map((c) => ({ ...c, profundidade: c.profundidade + altura * Math.max(0, c.normal[1]) }))
      .filter((c) => c.profundidade > 0);
    r.subindo = subindo(contatos, pe);
    repartir(contatos);
    const forcas: Apoio['forcas'] = [];
    const banda: Apoio['banda'] = [];
    let [empurra, morde, prende] = [0, 0, 0];
    // quem chega na quina só na marcha lenta para nela, como no bate-rodas; para subir, pisa
    const devagar = limitar(2 - Math.abs(this.velocidade) / 1.5, 0, 1);
    const para = QUINA.para * devagar * limitar(1 - 10 * this.pedais.acelerador, 0, 1);
    // presa na quina com o pé embaixo, a cada instante ela agarra mais, até passar
    const dobra = QUINA.dobra * r.insiste * devagar * limitar((this.pedais.acelerador - 0.1) / 0.3, 0, 1);
    let forcando = false;
    r.naGuia = false;
    for (const c of contatos) {
      if (c.profundidade < 1e-7) continue;
      const vel = soma(velCentro, cruz(ang, sub(c.onde, centro)));
      if (c.parede !== undefined) {
        // é pelo cubo que a pancada entra na carroceria: no pé do pneu ela derrubaria o carro de lado
        const aperta = this.cargaDeLado(r, c.profundidade, ponto(vel, c.normal));
        const ao = unitario(cruz(c.normal, [0, 1, 0]));
        const v = ponto(vel, ao);
        empurra += aperta * ponto(c.normal, eixo);
        forcas.push({ forca: soma(vezes(c.normal, aperta), vezes(ao, (-LATERAL.esfrega * aperta * v) / Math.max(Math.abs(v), 0.3))), onde: somaVezes(c.onde, [0, 1, 0], centro[1] - c.onde[1]) });
        r.naGuia = true;
        continue;
      }
      const quina = limitar((0.93 - c.normal[1]) / 0.2, 0, 1);
      const carga = (1 - QUINA.cede * quina) * this.cargaNoPonto(r, c, pressao, ponto(vel, c.normal));
      if (carga === 0) continue;
      morde += QUINA.morde * quina * carga;
      prende += para * quina * carga;
      const naBanda = Math.abs(ponto(c.normal, eixo)) < 0.6;
      const normal = naBanda && quina * dobra > 0 ? unitario(somaVezes(c.normal, [0, 1, 0], dobra * quina)) : c.normal;
      forcando ||= naBanda && quina > 0 && this.pedais.acelerador > 0.1;
      forcas.push({ forca: vezes(normal, carga), onde: c.onde });
      if (naBanda) banda.push({ carga, normal, onde: c.onde, vel });
      else r.naGuia = true;
      if (c.normal[1] < 0.9) r.naGuia = true;
    }
    r.insiste = limitar(r.insiste + (!forcando ? -1 : Math.abs(this.velocidade) < QUINA.parada ? 1 : 0) * (dt / QUINA.demora), 0, 1);
    const carga = banda.reduce((s, c) => s + c.carga, 0);
    let normal: V3 = [0, 0, 0];
    for (const c of banda) normal = somaVezes(normal, c.normal, c.carga);
    normal = carga > 0 ? unitario(normal) : [0, 1, 0];
    const frente = unitario(cruz(eixo, normal));
    const lado = cruz(normal, frente);
    let velFrente = 0;
    let velLado = 0;
    const direcoes = banda.map((c) => {
      const d = { frente: unitario(cruz(eixo, c.normal)), lado: [0, 0, 0] as V3 };
      d.lado = cruz(c.normal, d.frente);
      velFrente += (ponto(c.vel, d.frente) * c.carga) / carga;
      velLado += (ponto(c.vel, d.lado) * c.carga) / carga;
      return d;
    });
    this.afundar(r, misturar(piso.fundura, molhado) * pressao.afunda, carga, velFrente, velLado, dt);
    const rolagem = piso.rolagem * pressao.rolagem;
    const lama = r.afundada > 0.001 ? carga * EMPURRA_LAMA * (r.afundada / this.ficha.raioRoda) ** 1.3 : 0;
    r.amassado = contatos.reduce((m, c) => Math.max(m, c.profundidade), 0);
    r.arrasta = rolagem * carga + lama;
    r.empurra = empurra;
    if (lama > 0) {
      const resiste = lama / Math.max(Math.hypot(velFrente, velLado), 0.15);
      forcas.push({ forca: soma(vezes(frente, -resiste * velFrente), vezes(lado, -resiste * velLado)), onde: centro });
    }
    const amassado = r.cargaNominal / (RIGIDEZ_PNEU_VERTICAL * r.porte);
    const { lateral, abre, firmeza } = this.ficha.direcao ?? NEUTRA;
    const parte = r.dianteira ? 1 - abre : 1 + abre;
    return {
      forcas, banda, direcoes, frente, lado,
      entrada: {
        dt, carga, velFrente, velLado,
        esticaFrente: ponto(r.estica, frente),
        esticaLado: ponto(r.estica, lado),
        omega: r.omega,
        // pneu murcho roda com o raio menor
        raio: this.ficha.raioRoda - 0.35 * amassado * (1 / pressao.dureza - 1),
        inercia: INERCIA_RODA,
        cargaNominal: r.cargaNominal,
        rigidez: r.porte * pressao.firmeza,
        atrito: misturar(piso.atrito, molhado) * pressao.atrito * this.borracha(piso) * (carga > 0 ? 1 + morde / carga : 1),
        lado: lateral * parte,
        firme: firmeza * parte,
        perde: this.ocupado && !r.dianteira && !this.ficha.freioEletrico && this.pedais.freioMao > 0.5 ? PERDE.naAlavanca : PERDE.solto,
      },
      freada: this.pisar(r, carga, rolagem + (carga > 0 ? prende / carga : 0)),
    };
  }

  private cargaNoPonto(r: Roda, c: ContatoPneu, pressao: EfeitoPressao, velNormal: number): number {
    const mola = RIGIDEZ_PNEU_VERTICAL * pressao.dureza * c.profundidade;
    const aro = RIGIDEZ_ARO * Math.max(0, c.profundidade - FLANCO * this.ficha.larguraPneu);
    return Math.max(0, r.porte * (mola + aro - AMORT_PNEU_VERTICAL * velNormal));
  }

  /** A lateral do pneu espremida contra a guia, em newtons. */
  private cargaDeLado(r: Roda, fundo: number, velNormal: number): number {
    const mola = RIGIDEZ_PNEU_VERTICAL * fundo + LATERAL.aro * Math.max(0, fundo - LATERAL.borracha);
    // quem para a pancada é o amortecedor; com teto na mola, o carro posto em cima da guia sai dela sem coice
    return Math.max(0, Math.min(LATERAL.teto * r.cargaNominal, r.porte * mola) - r.porte * (LATERAL.amortece * Math.min(1, fundo / 0.01) * velNormal));
  }

  private borracha(piso: Chao): number {
    const { pneuMisto, aderencia = 1 } = this.ficha;
    if (piso.fundura[0] > 0) return pneuMisto ? 1.25 : 1;
    return aderencia * (pneuMisto ? 0.96 : 1);
  }

  /** No chão mole a roda desce com o peso, cava quando patina e sai da cova quando anda. */
  private afundar(r: Roda, fundura: number, carga: number, velFrente: number, velLado: number, dt: number): void {
    const patina = Math.abs(r.omega * this.ficha.raioRoda - velFrente);
    const anda = Math.hypot(velFrente, velLado);
    r.cavado = limitar((r.cavado + (patina * dt) / PATINA_ATE_CAVAR) * Math.exp((-anda * dt) / ANDA_ATE_SAIR), 0, 1);
    const alvo = fundura * (0.3 + 0.7 * r.cavado) * limitar(carga / r.cargaNominal, 0, 1.4);
    r.afundada += limitar(alvo - r.afundada, -(0.1 + 0.5 * anda) * dt, 0.2 * dt);
  }

  private lerCorpo(dt = 1): { pos: V3; rot: Quat; vel: V3; ang: V3 } {
    const c = this.corpo;
    const p = c.GetPosition();
    const pos: V3 = [p.GetX(), p.GetY(), p.GetZ()];
    const q = c.GetRotation();
    const rot: Quat = [q.GetX(), q.GetY(), q.GetZ(), q.GetW()];
    const v = c.GetLinearVelocity();
    const vel: V3 = [v.GetX(), v.GetY(), v.GetZ()];
    const w = c.GetAngularVelocity();
    // o Jolt ignora giros menores que 1e-6 rad por passo; se a conta usasse esse giro que não
    // acontece, o carro parado na ladeira andaria uns 3 mm por minuto
    const giraMesmo = w.Length() * dt > 1e-6;
    return { pos, rot, vel, ang: giraMesmo ? [w.GetX(), w.GetY(), w.GetZ()] : [0, 0, 0] };
  }

  foto(): FotoCarro {
    const { pos, rot } = this.lerCorpo();
    const rodas = this.rodas.map((r): FotoRoda => ({
      centro: [r.x, this.ficha.raioRoda + r.subida, r.z], subida: r.subida, esterco: r.esterco, giro: r.giro,
    }));
    return { pos, rot, rodas: rodas as FotoCarro['rodas'], espelhos: [...this.angulos] };
  }

  /** Para que lado cada retrovisor de fora está dobrado: esquerdo e direito. */
  get espelhos(): readonly [Dobra, Dobra] {
    return this.dobras;
  }

  /** Empurra um retrovisor. O que já está dobrado fica como está; 0 abre. Devolve se mudou alguma coisa. */
  dobrarEspelho(lado: 0 | 1, para: Dobra): boolean {
    if (this.dobras[lado] === para || (para !== 0 && this.dobras[lado] !== 0)) return false;
    this.dobras[lado] = para;
    return true;
  }

  /** Leva os retrovisores para onde eles vão: num estalo ao dobrar, com calma ao abrir. Falso quando já chegaram. */
  moverEspelhos(dt: number): boolean {
    this.angulos = this.angulos.map((a, i) => {
      const alvo = anguloDobrado(this.dobras[i]!);
      const passo = (alvo === 0 ? ABRE : FECHA) * dt;
      return a + limitar(alvo - a, -passo, passo);
    }) as [number, number];
    return this.angulos.some((a, i) => a !== anguloDobrado(this.dobras[i]!));
  }

  cede(onde: V3, direcao: V3): number {
    const { pos, rot } = this.lerCorpo();
    const cm = soma(pos, girar(rot, this.centroMassa));
    // o giro que o empurrão dá, nos eixos do carro
    const g = girar([-rot[0], -rot[1], -rot[2], rot[3]], cruz(sub(onde, cm), direcao));
    return 1 / this.ficha.massa + g[0] ** 2 * this.giroCede[0] + g[1] ** 2 * this.giroCede[1] + g[2] ** 2 * this.giroCede[2];
  }

  /** Ainda dorme? Quem acorda o carro é o Jolt, quando outro corpo encosta nele. */
  get dormindo(): boolean {
    if (this.dorme && this.corpo.IsActive()) this.dorme = false;
    return this.dorme;
  }

  /** Congela o carro como está. A suspensão e os pneus ficam guardados e voltam a segurar no mesmo ponto. */
  dormir(): void {
    for (const r of this.rodas) r.velocidade = r.omega = 0;
    this.velocidade = this.agito = 0;
    this.mundo.corpos.DeactivateBody(this.corpo.GetID());
    this.dorme = true;
  }

  acordar(): void {
    this.mundo.corpos.ActivateBody(this.corpo.GetID());
    this.dorme = false;
  }

  guardar(): EstadoCarro {
    const { pos, rot, vel, ang } = this.lerCorpo();
    return {
      pos, rot, vel, ang, pedais: { ...this.pedais }, pressao: [...this.pressao], tanque: this.tanque, travas: { ...this.travas }, espelhos: [...this.dobras], dormindo: this.dormindo,
      rodas: this.rodas.map((r) => Object.fromEntries(DA_RODA.map((k) => [k, r[k]])) as unknown as EstadoCarro['rodas'][number]),
    };
  }

  /** Deixa o carro como estava quando `guardar` foi chamado. */
  repor(e: EstadoCarro): void {
    this.colocar(e.pos, e.rot);
    const J = this.mundo.J;
    const [v, w] = [new J.Vec3(...e.vel), new J.Vec3(...e.ang)];
    this.mundo.corpos.SetLinearAndAngularVelocity(this.corpo.GetID(), v, w);
    J.destroy(v);
    J.destroy(w);
    this.pedais = { ...e.pedais };
    this.coluna = e.pedais.volante;
    this.pressao = [...e.pressao];
    this.tanque = e.tanque;
    this.travas = { ...e.travas };
    this.dobras = [...e.espelhos];
    this.angulos = [anguloDobrado(e.espelhos[0]), anguloDobrado(e.espelhos[1])];
    this.rodas.forEach((r, i) => Object.assign(r, e.rodas[i]));
    if (e.dormindo) this.dormir();
  }

  /** Amortece o corpo inteiro, para o carro assentar depressa antes de alguém ver. */
  amortecer(linear: number, angular: number): void {
    const m = this.corpo.GetMotionProperties();
    m.SetLinearDamping(linear);
    m.SetAngularDamping(angular);
  }

  /** Tira o carro do mundo para sempre. */
  destruir(): void {
    this.mundo.tirar(this.corpo);
  }

  /** Põe o carro parado numa posição nova. */
  colocar(pos: V3, rot: Quat): void {
    const J = this.mundo.J;
    this.temp.pos.Set(...pos);
    this.temp.rot.Set(...rot);
    this.temp.forca.Set(0, 0, 0);
    this.mundo.corpos.SetPositionAndRotation(this.corpo.GetID(), this.temp.pos, this.temp.rot, J.EActivation_Activate);
    this.mundo.corpos.SetLinearAndAngularVelocity(this.corpo.GetID(), this.temp.forca, this.temp.forca);
    for (const r of this.rodas) Object.assign(r, { subida: 0, velocidade: 0, omega: 0, giro: 0, estica: [0, 0, 0], uso: 0, subindo: false, afundada: 0, cavado: 0, freioTracao: 0, alivioAbs: 0, freioEstavel: 0, forca: 0, curso: 0, amassado: 0, arrasta: 0, empurra: 0 });
    this.acoplado = 0;
    this.puxao = this.giroPedido = this.corteEstavel = this.luzEstavel = 0;
    this.coluna = this.pedais.volante;
    this.trem.zerar();
    this.velocidade = 0;
    this.dorme = false;
  }
}

/** Mistura duas fotos para desenhar entre dois passos da física. */
export function misturarFotos(a: FotoCarro, b: FotoCarro, t: number): FotoCarro {
  const m = (x: number, y: number) => x + (y - x) * t;
  const mv = (x: V3, y: V3): V3 => [m(x[0], y[0]), m(x[1], y[1]), m(x[2], y[2])];
  return {
    pos: mv(a.pos, b.pos),
    rot: misturarQuat(a.rot, b.rot, t),
    rodas: a.rodas.map((r, i) => {
      const s = b.rodas[i]!;
      return { centro: mv(r.centro, s.centro), subida: m(r.subida, s.subida), esterco: m(r.esterco, s.esterco), giro: m(r.giro, s.giro) };
    }) as FotoCarro['rodas'],
    espelhos: [m(a.espelhos[0], b.espelhos[0]), m(a.espelhos[1], b.espelhos[1])],
  };
}
