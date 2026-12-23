import { Euler } from 'three';
import { describe, expect, it } from 'vitest';
import type { Carro } from '../src/fisica/carro';
import { type V3, emVolta, soma, vezes } from '../src/fisica/matematica';
import type { BalancoCamera } from '../src/jogo/ajustes';
import { Balanco } from '../src/tela/balanco';
import { Embalo, Presa } from '../src/tela/embalo';

const G = 9.81;
const QUADRO = 1 / 60;
const graus = (rad: number) => (rad * 180) / Math.PI;

/** Um carro de mentira, que só tem o que a câmera sente: velocidade, giro e rumo. */
class Anda {
  pos: V3 = [0, 0, 0];
  vel: V3 = [0, 0, 0];
  ang: V3 = [0, 0, 0];
  rumo = 0;
  absAgindo = false;
  readonly balanco = new Balanco();

  constructor(private readonly escolha: BalancoCamera = 'normal') {}

  get velocidade(): number {
    return this.vel[0] * Math.sin(this.rumo) + this.vel[2] * Math.cos(this.rumo);
  }

  readonly corpo = {
    GetPosition: () => this.ler(this.pos),
    GetLinearVelocity: () => this.ler(this.vel),
    GetAngularVelocity: () => this.ler(this.ang),
    GetRotation: () => {
      const [x, y, z, w] = emVolta([0, 1, 0], this.rumo);
      return { ...this.ler([x, y, z]), GetW: () => w };
    },
  } as unknown as Carro['corpo'];

  private ler([x, y, z]: V3) {
    return { GetX: () => x, GetY: () => y, GetZ: () => z };
  }

  /** Anda `segundos` com esta força, em g nos eixos do carro (esquerda, cima, frente). */
  andar(segundos: number, [lado, cima, frente]: V3 = [0, 0, 0], aCada: () => void = () => undefined): this {
    for (let t = 0; t < segundos - 1e-6; t += QUADRO) {
      const [s, c] = [Math.sin(this.rumo), Math.cos(this.rumo)];
      this.vel = soma(this.vel, vezes([lado * c + frente * s, cima, -lado * s + frente * c], G * QUADRO));
      this.pos = soma(this.pos, vezes(this.vel, QUADRO));
      this.balanco.sentir(this, this.escolha, QUADRO);
      aCada();
    }
    return this;
  }

  /** Quanto a cabeça foi, em cm (esquerda, cima, frente), e para onde ela tombou, em graus (queixo para baixo, para a direita). */
  get cabeca() {
    const { sai, giro } = this.balanco.daCabeca();
    const e = new Euler().setFromQuaternion(giro);
    return { lado: sai.x * 100, alto: sai.y * 100, frente: sai.z * 100, queixo: graus(e.x), tomba: graus(e.z) };
  }
}

describe('a cabeça de quem dirige', () => {
  it('freando forte vai uns 5 cm para a frente e abaixa 2 graus; solto o freio, volta sem balançar', () => {
    const c = new Anda();
    c.vel = [0, 0, 28];
    c.andar(1).andar(1.5, [0, 0, -0.95]);
    const { frente, queixo, lado } = c.cabeca;
    console.log(`freando a 0,95 g: ${frente.toFixed(1)} cm e ${queixo.toFixed(1)} graus`);
    expect(frente).toBeGreaterThan(4);
    expect(frente).toBeLessThan(6.5);
    expect(queixo).toBeGreaterThan(1.5);
    expect(queixo).toBeLessThan(3);
    expect(Math.abs(lado)).toBeLessThan(0.01);
    let [antes, passou] = [frente, 0];
    c.andar(1.5, [0, 0, 0], () => {
      const agora = c.cabeca.frente;
      passou = Math.max(passou, agora - antes, -agora);
      antes = agora;
    });
    expect(passou).toBeLessThan(0.1);
    expect(Math.abs(antes)).toBeLessThan(0.05);
  });

  it('acelerando encosta no banco, menos que ao frear', () => {
    const c = new Anda().andar(1.5, [0, 0, 0.35]);
    expect(c.cabeca.frente).toBeLessThan(-1);
    expect(c.cabeca.frente).toBeGreaterThan(-3);
  });

  it('na curva para a esquerda vai para a direita e tomba para lá, com o carro em qualquer rumo', () => {
    for (const rumo of [0, 2.3]) {
      const c = new Anda();
      c.rumo = rumo;
      c.vel = [Math.sin(rumo) * 15, 0, Math.cos(rumo) * 15];
      c.andar(0.5).andar(1.2, [0.7, 0, 0]);
      const { lado, frente, tomba } = c.cabeca;
      expect(lado).toBeLessThan(-2.5);
      expect(lado).toBeGreaterThan(-6);
      expect(tomba).toBeGreaterThan(1);
      expect(tomba).toBeLessThan(3);
      expect(Math.abs(frente)).toBeLessThan(0.05);
    }
  });

  it('batida leva até o fim do curso, sem atravessar o vidro; a lombada mexe para cima', () => {
    const c = new Anda();
    c.vel = [0, 0, 14];
    c.andar(1);
    let longe = 0;
    c.vel = [0, 0, 0];
    c.andar(1, [0, 0, 0], () => (longe = Math.max(longe, c.cabeca.frente)));
    expect(longe).toBeGreaterThan(5.5);
    expect(longe).toBeLessThan(7.6);
    c.vel = [0, 1, 0];
    let baixo = 0;
    c.andar(0.3, [0, 0, 0], () => (baixo = Math.min(baixo, c.cabeca.alto)));
    expect(baixo).toBeLessThan(-0.8);
    expect(baixo).toBeGreaterThan(-3.1);
  });

  it('posto noutro lugar não sente tranco; desligado, não sai do lugar', () => {
    const c = new Anda();
    c.vel = [0, 0, 20];
    c.andar(1);
    [c.pos, c.vel] = [[300, 4, 90], [0, 0, 0]];
    c.andar(0.1);
    expect(Math.abs(c.cabeca.frente)).toBeLessThan(0.01);
    const d = new Anda('desligado');
    d.absAgindo = true;
    d.vel = [0, 0, 20];
    d.andar(1, [0.4, 0.2, -0.8]);
    expect(Object.values(d.cabeca).every((v) => Math.abs(v) < 1e-6)).toBe(true);
    expect(Object.values(d.balanco.deFora(1)).every((v) => Math.abs(v) < 1e-9)).toBe(true);
  });
});

describe('a câmera de trás', () => {
  it('chega perto freando, se afasta acelerando, deita para dentro da curva e abre pouco a lente', () => {
    const freia = new Anda();
    freia.vel = [0, 0, 28];
    freia.andar(1.5, [0, 0, -0.9]);
    const [perto, daFrente] = [freia.balanco.deFora(1).perto, freia.balanco.deFora(-1).perto];
    const longe = new Anda().andar(1.5, [0, 0, 0.35]).balanco.deFora(1).perto;
    const curva = new Anda().andar(1.5, [0.7, 0, 0]).balanco.deFora(1).deita;
    console.log(`freando chega ${perto.toFixed(2)} m, acelerando se afasta ${(-longe).toFixed(2)} m, na curva deita ${graus(curva).toFixed(1)} graus`);
    expect(perto).toBeGreaterThan(0.35);
    expect(perto).toBeLessThan(0.8);
    expect(daFrente).toBeCloseTo(-perto, 5);
    expect(longe).toBeLessThan(-0.2);
    expect(longe).toBeGreaterThan(-0.8);
    expect(graus(curva)).toBeGreaterThan(0.7);
    expect(graus(curva)).toBeLessThan(2);
    const abre = (kmh: number) => {
      const c = new Anda();
      c.vel = [0, 0, kmh / 3.6];
      return c.andar(0.1).balanco.deFora(1).abre;
    };
    expect(abre(20)).toBeLessThan(0.5);
    expect(abre(60)).toBeGreaterThan(1.5);
    expect(abre(180)).toBeLessThan(9);
  });

  it('numa subida constante ela acompanha o carro: só o pulo aparece', () => {
    const c = new Anda();
    c.vel = [0, 2.5, 16];
    c.andar(3);
    expect(Math.abs(c.balanco.deFora(1).sobe)).toBeLessThan(0.01);
    c.vel = [0, 3.3, 16];
    c.andar(0.1);
    expect(c.balanco.deFora(1).sobe).toBeLessThan(-0.03);
  });
});

it('quadro demorado não faz a mola estourar, e a força medida é a do carro', () => {
  const p = new Presa(13, 0.07);
  for (let k = 0; k < 40; k++) p.passar(-0.9 * G * 0.1, 0.1);
  expect(p.saiu).toBeGreaterThan(0.02);
  expect(p.saiu).toBeLessThan(0.07);
  const e = new Embalo();
  const c = new Anda();
  c.vel = [0, 0, 25];
  c.andar(1, [0.3, 0, -0.6], () => e.medir(c, QUADRO));
  expect(e.g[0]).toBeCloseTo(0.3, 1);
  expect(e.g[2]).toBeCloseTo(-0.6, 1);
});
