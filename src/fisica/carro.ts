import type { FichaCarro } from '../carros';
import { ATRITO, type PisoEm, pisoDaRua } from '../mapa/pisos';
import { type Diferencial, aberto, forcaPorEixo } from './diferencial';
import { type Geometria, esterco, geometriaDirecao } from './direcao';
import { formaCarro } from './forma';
import { CAMADA, type JoltModulo } from './jolt';
import type { ContatoPneu, Mundo } from './mundo';
import {
  type Quat, type V3, cruz, emVolta, girar, juntar, limitar, misturarQuat, ponto, soma, somaVezes, sub, unitario, vezes,
} from './matematica';
import { calcularPneu } from './pneu';
import { type AjustesTrem, type Marcha, RESISTENCIA_ROLAGEM, TremDeForca } from './trem';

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
}

interface Roda {
  /** Ponto fixo da suspensão no carro (a roda em repouso fica embaixo dele). */
  x: number;
  z: number;
  dianteira: boolean;
  forma: JoltModulo.Shape;
  cargaNominal: number;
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
}

const G = 9.81;
const DENSIDADE_AR = 1.2;
/** Carga por roda até onde servem os valores de carro de passeio; acima dela roda, pneu e batente crescem juntos. */
const CARGA_LEVE = 4100;
const MASSA_RODA = 30;
const INERCIA_RODA = 1.1;
const RIGIDEZ_PNEU_VERTICAL = 185_000;
const AMORT_PNEU_VERTICAL = 900;
const CURSO_SOBE = 0.085;
const CURSO_DESCE = 0.09;
const BATENTE = 160_000;
const FREIO_MAXIMO_G = 1;
/** Quase tudo na frente: freando forte o peso vai para lá, e a traseira não pode travar primeiro. */
const FREIO_NA_FRENTE = 0.82;
/** Por roda, em Nm. Carro pesado tem freio de mão e trava maiores: o segundo número é fração do peso. */
const TORQUE_FREIO_MAO = [1500, 0.35] as const;
const TORQUE_P = [2200, 0.5] as const;

export class Carro {
  readonly geometria: Geometria;
  readonly corpo: JoltModulo.Body;
  readonly trem: TremDeForca;
  readonly rodas: Roda[];
  /** Velocidade para a frente, m/s. */
  velocidade = 0;
  pedais: Pedais = { marcha: 'P', acelerador: 0, freio: 0, freioMao: 0, volante: 0 };
  ajustes: AjustesFisica = { ...AJUSTES_FISICA };
  /** Peças trocáveis: diferencial de cada eixo e o piso debaixo das rodas. */
  diferencial: Diferencial = aberto;
  pisoEm: PisoEm = pisoDaRua;
  private readonly tracao: { dianteiro: number; traseiro: number };
  private readonly forma: JoltModulo.Shape;
  private readonly centroMassa: V3;
  private readonly temp;

  constructor(private readonly mundo: Mundo, readonly ficha: FichaCarro, pos: V3, rot: Quat, retrovisores?: V3[]) {
    const f = ficha;
    this.geometria = geometriaDirecao(f);
    this.tracao = forcaPorEixo(f.tracao, f.transmissao.divisaoFrente);
    this.trem = new TremDeForca(f);
    this.centroMassa = [0, f.alturaCG, f.entreEixos * (f.pesoDianteiro - 0.5)];
    const J = mundo.J;
    this.forma = formaCarro(J, f, retrovisores);
    this.corpo = this.criarCorpo(pos, rot);
    this.rodas = [0, 1, 2, 3].map((i) => this.criarRoda(i));
    this.temp = { forca: new J.Vec3(), torque: new J.Vec3(), pos: new J.RVec3(), rot: new J.Quat(0, 0, 0, 1) };
  }

  private criarCorpo(pos: V3, rot: Quat): JoltModulo.Body {
    const J = this.mundo.J;
    const f = this.ficha;
    const c = this.forma.GetCenterOfMass();
    const desvio = new J.Vec3(this.centroMassa[0] - c.GetX(), this.centroMassa[1] - c.GetY(), this.centroMassa[2] - c.GetZ());
    const forma = new J.OffsetCenterOfMassShape(this.forma, desvio);
    const p = new J.RVec3(...pos);
    const q = new J.Quat(...rot);
    const cfg = new J.BodyCreationSettings(forma, p, q, J.EMotionType_Dynamic, CAMADA.carro);
    // inércia de caixa com o tamanho do carro, um pouco reduzida porque a cabine é oca
    const caixa = (a: number, b: number) => (f.massa * (a * a + b * b) * 0.92) / 12;
    const diag = new J.Vec3(caixa(f.altura, f.comprimento), caixa(f.largura, f.comprimento), caixa(f.largura, f.altura));
    cfg.mOverrideMassProperties = J.EOverrideMassProperties_MassAndInertiaProvided;
    cfg.mMassPropertiesOverride.mMass = f.massa;
    cfg.mMassPropertiesOverride.mInertia = J.Mat44.prototype.sScaleVec3(diag);
    cfg.mLinearDamping = 0;
    cfg.mAngularDamping = 0.05;
    cfg.mAllowSleeping = false;
    cfg.mFriction = 0.3;
    cfg.mRestitution = 0;
    cfg.mNumVelocityStepsOverride = 12;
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
    const w = 2 * Math.PI * (dianteira ? 1.45 : 1.6);
    const cargaNominal = massa * G;
    // o pneu amassa com o peso; o cilindro é maior para a roda desenhada encostar certinho no chão
    const porte = Math.max(1, cargaNominal / CARGA_LEVE);
    const raio = f.raioRoda + cargaNominal / (RIGIDEZ_PNEU_VERTICAL * porte);
    const forma = new this.mundo.J.CylinderShape(f.larguraPneu / 2, raio, 0.03);
    forma.AddRef();
    return {
      x: (lado * (dianteira ? f.bitolaDianteira : f.bitolaTraseira)) / 2,
      z: ((dianteira ? 1 : -1) * f.entreEixos) / 2,
      dianteira, forma, cargaNominal, porte,
      mola: massa * w * w,
      amortecedor: 2 * 0.36 * massa * w,
      subida: 0, velocidade: 0, omega: 0, giro: 0, estica: [0, 0, 0], esterco: 0, carga: cargaNominal, uso: 0, naGuia: false,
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

    const { de, dd } = esterco(f, this.geometria, this.pedais.volante);
    const { torques, inercias } = this.motor(dt);

    let total: V3 = vezes(b.vel, -0.5 * DENSIDADE_AR * f.arrasto * Math.hypot(...b.vel));
    let torque: V3 = [0, 0, 0];
    const aplicar = (forcaV: V3, onde: V3) => {
      total = soma(total, forcaV);
      torque = soma(torque, cruz(sub(onde, cm), forcaV));
    };

    this.rodas.forEach((r, i) => {
      r.esterco = i === 0 ? de : i === 1 ? dd : 0;
      const base: V3 = [r.x, f.raioRoda + r.subida, r.z];
      const centro = soma(b.pos, girar(b.rot, base));
      const rotRoda = r.esterco === 0 ? b.rot : juntar(b.rot, emVolta([0, 1, 0], r.esterco));
      const eixo = girar(rotRoda, [1, 0, 0]);
      // o cilindro do Jolt fica em pé no eixo Y; deita no eixo da roda
      const contatos = this.mundo.contatosPneu(r.forma, centro, juntar(rotRoda, DEITAR), eixo);
      const velCorpo = velEm(centro);
      const velCentro = somaVezes(velCorpo, cima, r.velocidade - ponto(velCorpo, cima));

      const doChao = this.forcasDoChao(r, contatos, centro, velCentro, b.ang, eixo, {
        dt,
        torqueMotor: torques[i]!,
        inercia: inercias[i]!,
        atrito: ATRITO[this.pisoEm(centro[0], centro[2])],
        torqueFreio: this.torqueFreio(r),
      });
      // a parte da força no eixo da suspensão empurra a roda; o resto vai direto para o carro
      let naRoda = 0;
      for (const { forca: fc, onde } of doChao) {
        const v = ponto(fc, cima);
        naRoda += v;
        aplicar(somaVezes(fc, cima, -v), onde);
      }
      const susp = this.forcaSuspensao(r, this.rodas[i ^ 1]!, ponto(velCorpo, cima));
      aplicar(vezes(cima, susp), centro);
      r.velocidade += ((naRoda - susp) / (MASSA_RODA * r.porte)) * dt;
      r.subida = limitar(r.subida + (r.velocidade - ponto(velCorpo, cima)) * dt, -CURSO_DESCE, CURSO_SOBE + 0.03);
      if (r.subida <= -CURSO_DESCE) r.velocidade = Math.max(r.velocidade, ponto(velCorpo, cima));
      r.giro += r.omega * dt;
    });

    this.temp.forca.Set(...total);
    this.temp.torque.Set(...torque);
    this.corpo.AddForce(this.temp.forca);
    this.corpo.AddTorque(this.temp.torque);
  }

  /** Motor -> câmbio -> eixos -> diferenciais -> rodas. Roda sem tração não recebe nada. */
  private motor(dt: number): { torques: number[]; inercias: number[] } {
    const [de, dd, te, td] = this.rodas.map((r) => r.omega) as [number, number, number, number];
    const { dianteiro, traseiro } = this.tracao;
    const { marcha, acelerador, freio } = this.pedais;
    const omega = ((de + dd) * dianteiro + (te + td) * traseiro) / 2;
    const { torque, inercia } = this.trem.passo({ marcha, acelerador, freio, omega, velocidade: this.velocidade, ajustes: this.ajustes, dt });
    return {
      torques: [...this.diferencial(torque * dianteiro, de, dd), ...this.diferencial(torque * traseiro, te, td)],
      inercias: this.rodas.map((r) => INERCIA_RODA * r.porte * Math.max(1, this.ficha.raioRoda / 0.34) ** 2 + (inercia * (r.dianteira ? dianteiro : traseiro)) / 2),
    };
  }

  private trava([minimo, fracao]: readonly [number, number]): number {
    return Math.max(minimo, fracao * this.ficha.massa * G * this.ficha.raioRoda);
  }

  private torqueFreio(r: Roda): number {
    const f = this.ficha;
    const p = this.pedais;
    const v = Math.abs(this.velocidade);
    // alivia o pedal no fim da freada, como um motorista cuidadoso; parado, segura firme
    const alivio = v < 0.03 ? 1 : 0.42 + 0.58 * limitar(v / 0.9, 0, 1);
    const pe = p.freio ** 1.25 * alivio * this.ajustes.freio;
    const totalFreio = pe * FREIO_MAXIMO_G * f.massa * G * f.raioRoda;
    let t = (totalFreio * (r.dianteira ? FREIO_NA_FRENTE : 1 - FREIO_NA_FRENTE)) / 2;
    if (!r.dianteira) t = Math.max(t, p.freioMao * this.trava(TORQUE_FREIO_MAO));
    if (p.marcha === 'P' && (r.dianteira ? this.tracao.dianteiro : this.tracao.traseiro) > 0) t = Math.max(t, this.trava(TORQUE_P));
    return t + RESISTENCIA_ROLAGEM * r.carga * f.raioRoda;
  }

  private forcaSuspensao(r: Roda, vizinha: Roda, velCima: number): number {
    const k = r.mola * this.ajustes.suspensao;
    const c = r.amortecedor * Math.sqrt(this.ajustes.suspensao);
    let forca = r.cargaNominal + k * r.subida + c * (r.velocidade - velCima);
    forca += k * 0.35 * (r.subida - vizinha.subida);
    if (r.subida > CURSO_SOBE) forca += (r.subida - CURSO_SOBE) * BATENTE * r.porte;
    return Math.max(0, forca);
  }

  /** Força normal e atrito em cada ponto de contato da roda. */
  private forcasDoChao(
    r: Roda, contatos: ContatoPneu[], centro: V3, velCentro: V3, ang: V3, eixo: V3,
    e: { dt: number; torqueMotor: number; inercia: number; torqueFreio: number; atrito: number },
  ): { forca: V3; onde: V3 }[] {
    const saida: { forca: V3; onde: V3 }[] = [];
    const banda: { carga: number; normal: V3; onde: V3; vel: V3 }[] = [];
    r.naGuia = false;
    for (const c of contatos) {
      const vel = soma(velCentro, cruz(ang, sub(c.onde, centro)));
      const carga = Math.max(0, r.porte * (RIGIDEZ_PNEU_VERTICAL * c.profundidade - AMORT_PNEU_VERTICAL * ponto(vel, c.normal)));
      if (carga === 0) continue;
      saida.push({ forca: vezes(c.normal, carga), onde: c.onde });
      if (Math.abs(ponto(c.normal, eixo)) < 0.6) banda.push({ carga, normal: c.normal, onde: c.onde, vel });
      else r.naGuia = true;
      if (c.normal[1] < 0.9) r.naGuia = true;
    }
    const carga = banda.reduce((s, c) => s + c.carga, 0);
    let normal: V3 = [0, 0, 0];
    for (const c of banda) normal = somaVezes(normal, c.normal, c.carga);
    normal = carga > 0 ? unitario(normal) : [0, 1, 0];
    const frenteMedia = unitario(cruz(eixo, normal));
    const ladoMedio = cruz(normal, frenteMedia);
    let velFrente = 0;
    let velLado = 0;
    const direcoes = banda.map((c) => {
      const frente = unitario(cruz(eixo, c.normal));
      const lado = cruz(c.normal, frente);
      velFrente += (ponto(c.vel, frente) * c.carga) / carga;
      velLado += (ponto(c.vel, lado) * c.carga) / carga;
      return { frente, lado };
    });
    const p = calcularPneu({
      ...e, carga, velFrente, velLado,
      esticaFrente: ponto(r.estica, frenteMedia),
      esticaLado: ponto(r.estica, ladoMedio),
      omega: r.omega,
      raio: this.ficha.raioRoda,
      cargaNominal: r.cargaNominal,
    });
    // guardado no mundo: girar o volante parado não empurra o carro
    r.estica = soma(vezes(frenteMedia, p.esticaFrente), vezes(ladoMedio, p.esticaLado));
    r.omega = p.omega;
    r.uso = p.uso;
    r.carga = carga;
    banda.forEach((c, i) => {
      const parte = c.carga / carga;
      const d = direcoes[i]!;
      saida.push({ forca: soma(vezes(d.frente, p.forcaFrente * parte), vezes(d.lado, p.forcaLado * parte)), onde: c.onde });
    });
    return saida;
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
    return { pos, rot, rodas: rodas as FotoCarro['rodas'] };
  }

  /** Põe o carro parado numa posição nova. */
  colocar(pos: V3, rot: Quat): void {
    const J = this.mundo.J;
    this.temp.pos.Set(...pos);
    this.temp.rot.Set(...rot);
    this.temp.forca.Set(0, 0, 0);
    this.mundo.corpos.SetPositionAndRotation(this.corpo.GetID(), this.temp.pos, this.temp.rot, J.EActivation_Activate);
    this.mundo.corpos.SetLinearAndAngularVelocity(this.corpo.GetID(), this.temp.forca, this.temp.forca);
    for (const r of this.rodas) Object.assign(r, { subida: 0, velocidade: 0, omega: 0, giro: 0, estica: [0, 0, 0], uso: 0 });
    this.trem.zerar();
    this.velocidade = 0;
  }
}

const DEITAR: Quat = emVolta([0, 0, 1], -Math.PI / 2);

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
  };
}
