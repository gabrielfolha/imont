import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import { carros, hatch91 } from '../src/carros';
import type { FichaCarro } from '../src/carros';
import { Frota, type NovoCarro, type ObjetoCarro } from '../src/fisica/frota';
import type { Jolt, JoltModulo } from '../src/fisica/jolt';
import { type V3, girar } from '../src/fisica/matematica';
import { type Plantada, raioDoTronco } from '../src/mapa/arvores';
import { type NomeObjeto, type Objeto, SEM_GIRO } from '../src/mapa/objetos';
import { pontas } from '../src/fisica/forma';
import { decidir } from '../src/quebra/impacto';
import { type Impacto, type Mexido, Quebra, foraDePrumo, peDe } from '../src/quebra/quebra';
import { MURO, energiaParaSoltar, reacaoDe } from '../src/quebra/reacoes';
import { Mundo } from '../src/fisica/mundo';
import { DT, Ensaio, NADA, jolt, novaPartida, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

const cilindro = (nome: NomeObjeto, x: number, z: number, raio: number, altura: number): Objeto => ({ nome, forma: { tipo: 'cilindro', raio, altura }, pos: [x, altura / 2, z], rot: SEM_GIRO });
const caixa = (nome: NomeObjeto, x: number, z: number, meia: V3): Objeto => ({ nome, forma: { tipo: 'caixa', meia }, pos: [x, meia[1], z], rot: SEM_GIRO });

const lixeira = (x: number, z: number) => caixa('lixeira', x, z, [0.35, 0.52, 0.21]);
const cone = (x: number, z: number) => caixa('cone', x, z, [0.18, 0.35, 0.18]);
const arvore = (qual: Plantada) => (x: number, z: number): Objeto => ({ ...cilindro('arvore', x, z, raioDoTronco(qual), 2.4), arvore: qual });
const arvoreNova = arvore({ especie: 'extremosa', porte: 1 });
const arvoreGrande = arvore({ especie: 'sibipiruna', porte: 1 });
const placa = (x: number, z: number) => cilindro('placa', x, z, 0.03, 2.3);
const poste = (x: number, z: number) => cilindro('poste', x, z, 0.15, 7.6);
const pesado = carros.map((c) => c.ficha).reduce((a, b) => (b.massa > a.massa ? b : a));

/** Um carro que chega a `kmh` num objeto logo à frente do para-choque, no plano. */
class Batida {
  readonly e: Ensaio;
  readonly quebra: Quebra;
  readonly impactos: Impacto[] = [];
  readonly frente: number;

  constructor(readonly objetos: Objeto[], kmh: number, readonly ficha: FichaCarro = hatch91) {
    this.e = new Ensaio(J, planoInclinado(0), objetos, [0, 0.02, 0], undefined, ficha);
    this.quebra = new Quebra(this.e.mundo, () => 0);
    this.quebra.ouvir((i) => this.impactos.push(i));
    this.frente = pontas(ficha).frente;
    this.lancar(kmh);
  }

  lancar(kmh: number): void {
    const v = new J.Vec3(0, 0, kmh / 3.6);
    this.e.carro.corpo.SetLinearVelocity(v);
    J.destroy(v);
    this.e.carro.pedais.marcha = 'N';
    for (const r of this.e.carro.rodas) r.omega = kmh / 3.6 / this.ficha.raioRoda;
  }

  passo(): void {
    this.e.passo();
    this.quebra.passo(DT);
  }

  rodar(segundos: number, aCada?: () => void): this {
    for (let i = 0; i < segundos / DT; i++) {
      this.passo();
      aCada?.();
    }
    return this;
  }

  /** O que a quebra sabe do objeto que o teste pôs em `i`. */
  mexido(i = 0): Mexido | undefined {
    return this.quebra.mexidos.get(this.objetos[i]!);
  }

  get energia(): number {
    const v = this.e.carro.corpo.GetLinearVelocity();
    const w = this.e.carro.corpo.GetAngularVelocity();
    const iw = this.e.carro.corpo.GetMotionProperties().GetInverseInertiaDiagonal();
    const [ix, iy, iz] = [iw.GetX(), iw.GetY(), iw.GetZ()];
    return (this.ficha.massa * (v.GetX() ** 2 + v.GetY() ** 2 + v.GetZ() ** 2) + w.GetX() ** 2 / ix + w.GetY() ** 2 / iy + w.GetZ() ** 2 / iz) / 2;
  }

  fim(): void {
    this.quebra.destruir();
    this.e.fim();
  }
}

const abertas: Batida[] = [];
const batida = (...a: ConstructorParameters<typeof Batida>): Batida => {
  const b = new Batida(...a);
  abertas.push(b);
  return b;
};
afterEach(() => abertas.splice(0).forEach((b) => b.fim()));
/** Onde pôr o objeto para o carro chegar nele em seguida. */
const PERTO = pontas(hatch91).frente + 0.4;

describe('decidir', () => {
  const golpe = (massa: number, kmh: number) => ({ massa, velocidade: kmh / 3.6, empurrao: 0 });

  it('a energia que some do carro é a da base mais a que virou movimento e calor', () => {
    const r = reacaoDe(arvoreNova(0, 0));
    const g = golpe(945, 40);
    const d = decidir(g, r);
    expect(d.efeito).toBe('solta');
    expect(d.naBase).toBeCloseTo(energiaParaSoltar(r), 3);
    const antes = (g.massa * g.velocidade ** 2) / 2;
    const depois = (g.massa * d.carro ** 2) / 2 + (r.massa * d.objeto ** 2) / 2;
    expect(antes - depois).toBeGreaterThan(d.naBase);
    expect(d.perdida).toBeCloseTo(antes - (g.massa * d.carro ** 2) / 2, 3);
    // nada ganha energia na conta
    expect(depois + d.naBase).toBeLessThanOrEqual(antes + 1e-6);
  });

  it('quanto mais pesado o carro, menos velocidade ele precisa para derrubar', () => {
    const minimo = (massa: number, o: Objeto) => {
      let v = 1;
      while (decidir(golpe(massa, v), reacaoDe(o)).efeito !== 'solta') v += 0.5;
      return v;
    };
    console.log('derruba a partir de (km/h)', Object.fromEntries([['árvore nova', arvoreNova], ['árvore grande', arvoreGrande], ['placa', placa], ['poste', poste]].map(([n, f]) => [n, [945, 1400, 2200].map((m) => `${m} kg: ${minimo(m, (f as typeof placa)(0, 0))}`)])));
    for (const f of [arvoreNova, arvoreGrande, poste]) expect(minimo(2200, f(0, 0))).toBeLessThan(minimo(945, f(0, 0)));
    expect(minimo(945, arvoreGrande(0, 0))).toBeGreaterThan(50);
  });
});

describe('a 5 km/h', () => {
  it('a lixeira voa', () => {
    const b = batida([lixeira(0, PERTO + 0.21)], 5);
    b.rodar(1.2);
    const m = b.mexido()!;
    expect(m.solto !== null).toBe(true);
    expect(m.agora.pos[2] - m.pe[2]).toBeGreaterThan(0.2);
  });

  it.each([['hatch', hatch91], ['mais pesado', pesado]] as const)('a árvore grande nem balança com o %s', (_n, ficha) => {
    const b = batida([arvoreGrande(0, pontas(ficha).frente + 0.4)], 5, ficha);
    b.rodar(1.2);
    expect(b.impactos.map((i) => i.efeito)).toEqual(['aguenta']);
    expect(b.quebra.mexidos.size).toBe(0);
    expect(Math.abs(b.e.carro.velocidade)).toBeLessThan(0.3);
  });

  it('o poste não cai nem inclina', () => {
    const b = batida([poste(0, PERTO + 0.1)], 5);
    b.rodar(1.2);
    expect(b.quebra.mexidos.size).toBe(0);
  });
});

describe('a 40 km/h', () => {
  it.each([[0, 0], [0.35, 0], [-0.35, 0]])('a árvore nova quebra e cai para a frente do carro (pega em x = %s)', (x) => {
    const b = batida([arvoreNova(x, PERTO)], 40);
    let maior = 0;
    b.rodar(2.5, () => {
      const m = b.mexido();
      if (m?.solto) maior = Math.max(maior, foraDePrumo(m.agora.rot));
    });
    const m = b.mexido()!;
    expect(m.solto !== null).toBe(true);
    const eixo = girar(m.agora.rot, [0, 1, 0]);
    console.log(`árvore nova em x=${x}: eixo final ${eixo.map((v) => v.toFixed(2))}, pé em ${m.agora.pos.map((v) => v.toFixed(1))}, tombo ${maior.toFixed(2)}`);
    expect(maior).toBeGreaterThan(1.1);
    expect(eixo[2]).toBeGreaterThan(0.6);
  });

  it('a energia perdida pelo carro é a que a árvore levou', () => {
    const b = batida([arvoreNova(0, PERTO)], 40);
    let antes = b.energia;
    while (b.impactos.length === 0) {
      antes = b.energia;
      b.passo();
    }
    const [i] = b.impactos as [Impacto];
    const perdeu = antes - b.energia;
    console.log(`energia: tinha ${(antes / 1000).toFixed(1)} kJ, perdeu ${(perdeu / 1000).toFixed(1)}, a conta dizia ${(i.energia / 1000).toFixed(1)}, base ${(energiaParaSoltar(reacaoDe(arvoreNova(0, 0))) / 1000).toFixed(1)}`);
    expect(perdeu).toBeGreaterThan(energiaParaSoltar(reacaoDe(arvoreNova(0, 0))));
    expect(Math.abs(perdeu - i.energia) / i.energia).toBeLessThan(0.05);
  });

  it('a placa arranca e o carro quase não sente; o poste segura e inclina', () => {
    const p = batida([placa(0, PERTO)], 40);
    p.rodar(0.5);
    expect(p.mexido()!.solto !== null).toBe(true);
    expect(p.e.carro.velocidade * 3.6).toBeGreaterThan(30);
    const c = batida([poste(0, PERTO + 0.1)], 40);
    c.rodar(0.6);
    const m = c.mexido()!;
    expect(m.solto === null).toBe(true);
    expect(m.tombo[1]).toBeGreaterThan(0.01);
    expect(c.e.carro.velocidade).toBeLessThan(1.5);
  });
});

it('a cancela aguenta um encosto e tomba para a frente a 20 km/h', () => {
  const cancela = (z: number) => caixa('cancela', 0, z, [0.14, 0.75, 0.14]);
  const devagar = batida([cancela(PERTO + 0.14)], 5);
  devagar.rodar(1.2);
  expect(!devagar.mexido()?.solto).toBe(true);
  const b = batida([cancela(PERTO + 0.14)], 20);
  let maior = 0;
  b.rodar(3, () => {
    const m = b.mexido();
    if (m?.solto) maior = Math.max(maior, foraDePrumo(m.agora.rot));
  });
  expect(b.mexido()!.solto !== null).toBe(true);
  expect(maior).toBeGreaterThan(1.1);
});

describe('o que é pesado', () => {
  it('a árvore grande cai com pancada forte de carro pesado e deixa um toco que segura', () => {
    const b = batida([arvoreGrande(0, pontas(pesado).frente + 0.5)], 75, pesado);
    b.rodar(5);
    const m = b.mexido()!;
    expect(m.solto !== null).toBe(true);
    expect(foraDePrumo(m.agora.rot)).toBeGreaterThan(1.1);
    const resta = b.quebra.resta(m.objeto);
    console.log('sobra da árvore grande', resta.map((o) => `${o.forma.tipo} em ${o.pos.map((v) => v.toFixed(1))}`));
    expect(resta[0]!.forma).toMatchObject({ tipo: 'cilindro', altura: 0.5 });
    expect(b.e.mundo.corpoDe(b.objetos[0]!) !== undefined).toBe(true);
  });

  it('o poste vem abaixo a 90 km/h e fica atravessado', () => {
    const b = batida([poste(0, PERTO + 0.1)], 95);
    b.rodar(6);
    const m = b.mexido()!;
    expect(m.solto !== null).toBe(true);
    expect(foraDePrumo(m.agora.rot)).toBeGreaterThan(1.1);
    expect(m.reacao.fica).toBe(true);
  });

  it('o assoalho que raspa no pé do poste não esconde a pancada do para-choque no mesmo passo', () => {
    const b = batida([poste(0, PERTO + 0.1)], 95);
    const { mundo, carro } = b.e;
    // subindo a guia: o carro também vai para cima
    const v = new J.Vec3(0, 2, 95 / 3.6);
    carro.corpo.SetLinearVelocity(v);
    J.destroy(v);
    const v3 = ([x, y, z]: V3) => ({ GetX: () => x, GetY: () => y, GetZ: () => z });
    const ajustes = new J.ContactSettings();
    /** O Jolt avisando que a lataria encostou no poste em `onde`, empurrando para `normal`. */
    const encostar = (normal: V3, onde: V3) => {
      const pontos = { size: () => 1, at: () => v3([0, 0, 0]) };
      const contato = { mWorldSpaceNormal: v3(normal), mBaseOffset: v3(onde), mPenetrationDepth: 0.02, mRelativeContactPointsOn1: pontos, mRelativeContactPointsOn2: pontos };
      return mundo.aoEncostar!(carro.corpo, mundo.corpoDe(b.objetos[0]!)!, contato as unknown as JoltModulo.ContactManifold, J.getPointer(ajustes));
    };
    expect(encostar([0, 1, 0], [0, 0.25, b.frente])).toBe(false);
    expect(encostar([0, 0, 1], [0, 0.5, b.frente])).toBe(true);
    // depois da forte, o que mais encostar neste passo também passa
    expect(encostar([0, 1, 0], [0, 0.25, b.frente])).toBe(true);
    b.quebra.passo(DT);
    J.destroy(ajustes);
    expect(b.mexido()!.solto !== null).toBe(true);
    expect(b.impactos.length).toBe(1);
    expect(b.impactos[0]!.velocidade * 3.6).toBeCloseTo(95, 0);
  });

  it('muro de quem não diz o que há atrás não sai do lugar em velocidade nenhuma, mas avisa onde pegou', () => {
    const b = batida([caixa('muro', 0, PERTO + 0.15, [3, 1.2, 0.15])], 60);
    b.rodar(0.5);
    expect(b.quebra.mexidos.size).toBe(0);
    const [i] = b.impactos as [Impacto];
    expect(i).toMatchObject({ efeito: 'aguenta', materia: 'reboco' });
    expect(i.objeto.nome).toBe('muro');
    expect(i.onde[2]).toBeCloseTo(PERTO, 1);
    // nas medidas do carro: na frente dele, empurrando para trás
    expect(i.noCarro!.onde[2]).toBeCloseTo(b.frente, 1);
    expect(i.noCarro!.para[2]).toBeLessThan(-0.9);
    expect(i.forca).toBeGreaterThan(1e5);
  });
});

describe('portão e muro de frente de casa', () => {
  const portao = (perto = PERTO) => caixa('portao', 0, perto + 0.05, [1.45, 1, 0.045]);
  const muro = (x0: number, x1: number, perto = PERTO): Objeto => ({ ...caixa('muro', (x0 + x1) / 2, perto + 0.15, [(x1 - x0) / 2, 1.2, 0.15]), reacao: MURO });
  const velocidade = (b: Batida) => b.e.carro.corpo.GetLinearVelocity().GetZ() * 3.6;

  it('a 12 km/h o portão entorta e segura o carro; a 25 cai inteiro e deixa o vão aberto', () => {
    const fraca = batida([portao()], 12);
    fraca.rodar(0.6);
    expect(fraca.mexido()?.solto ?? null).toBeNull();
    expect(fraca.mexido()!.tombo[1]).toBeGreaterThan(0.01);
    expect(velocidade(fraca)).toBeLessThan(4);

    const forte = batida([portao()], 25);
    forte.rodar(0.12);
    expect(forte.impactos[0]!.velocidade * 3.6).toBeCloseTo(25, 0);
    expect(forte.mexido()!.solto !== null).toBe(true);
    expect(velocidade(forte)).toBeGreaterThan(8);
    forte.rodar(3);
    expect(foraDePrumo(forte.mexido()!.agora.rot)).toBeGreaterThan(1.1);
  });

  it('todo carro, até o mais leve, derruba o portão a 25 km/h e abre o muro a 40', () => {
    for (const { ficha } of carros) {
      const perto = pontas(ficha).frente + 0.4;
      const p = batida([portao(perto)], 25, ficha);
      p.rodar(0.1);
      expect(p.mexido()?.solto !== null, `${ficha.id} no portão`).toBe(true);
      const m = batida([muro(-4, 4, perto)], 40, ficha);
      m.rodar(0.1);
      expect(m.mexido()?.rombos.length, `${ficha.id} no muro`).toBe(1);
      abertas.splice(0).forEach((x) => x.fim());
    }
  });

  it('a 42 km/h o muro abre só onde o carro passa, com tijolo no chão, e o carro sofre mais que ele', () => {
    const b = batida([muro(-5, 5)], 42);
    const antes = b.energia;
    b.rodar(0.1);
    const { rombos: [r] } = b.mexido()!;
    const { buraco, cacos } = r!;
    const largo = buraco.colunas.at(-1)! - buraco.colunas[0]!;
    expect(largo).toBeGreaterThan(hatch91.largura);
    expect(largo).toBeLessThan(hatch91.largura + 1);
    // o que fica em pé são as duas pontas, e nenhuma está na frente do carro
    const emPe = b.quebra.resta(b.objetos[0]!);
    expect(emPe.length).toBe(2);
    for (const o of emPe) if (o.forma.tipo === 'caixa') expect(Math.abs(o.pos[0]) - o.forma.meia[0]).toBeGreaterThan(hatch91.largura / 2 + 0.1);
    expect(velocidade(b)).toBeLessThan(42 * 0.5);
    expect(b.impactos[0]!.energia).toBeGreaterThan(antes * 0.7);
    b.rodar(4);
    const deitados = cacos.filter((c) => c.mexido.solto && c.mexido.agora.pos[1] < 0.6);
    console.log(`buraco de ${largo.toFixed(2)} m, ${cacos.length} pedaços (${cacos.filter((c) => c.painel === null).length} tijolos), ${deitados.length} no chão, ${cacos.filter((c) => c.mexido.parado).length} parados`);
    expect(cacos.filter((c) => c.painel === null).length).toBeGreaterThan(9);
    expect(deitados.length).toBeGreaterThan(cacos.length * 0.9);
    for (const { mexido: c } of cacos) if (c.solto) expect(c.solto.GetCenterOfMassPosition().GetY()).toBeGreaterThan(-0.02);
  });

  it('a 25 km/h o muro só racha; a segunda pancada igual no mesmo lugar derruba', () => {
    const b = batida([muro(-4, 4)], 27);
    b.rodar(0.4);
    expect(b.mexido()!.rombos.length).toBe(0);
    expect(b.mexido()!.cedido).toBeGreaterThan(0.3);
    for (let i = 0; i < 3 && b.mexido()!.rombos.length === 0; i++) {
      b.e.carro.colocar([0, 0.02, 0], [0, 0, 0, 1]);
      b.lancar(27);
      b.rodar(0.4);
    }
    expect(b.mexido()!.rombos.length).toBe(1);
  });

  it('perto da ponta o resto do muro cai junto e leva o portão vizinho; reposto, tudo volta', () => {
    const linha: Objeto[] = [];
    const [m, p] = [muro(-5, 0.6), { ...caixa('portao', 2.05, PERTO + 0.05, [1.45, 1, 0.045]) }];
    linha.push(Object.assign(m, { linha }), Object.assign(p, { linha }));
    const b = batida(linha, 45);
    b.rodar(0.1);
    expect(b.mexido(0)!.rombos.length).toBe(1);
    expect(b.mexido(1)!.solto !== null).toBe(true);
    expect(b.quebra.resta(m).length).toBe(1);
    b.quebra.repor();
    expect(b.quebra.mexidos.size).toBe(0);
    expect(b.quebra.resta(m)[0]).toBe(m);
    expect(b.e.mundo.corpoDe(p) !== undefined).toBe(true);
  });
});

it('empurrar devagar uma placa entorta aos poucos até arrancar', () => {
  const b = batida([placa(0, pontas(hatch91).frente + 0.05)], 0);
  Object.assign(b.e.carro.pedais, { marcha: 1, acelerador: 0.9 });
  let torta = 0;
  b.rodar(4, () => {
    const m = b.mexido();
    if (m && !m.solto) torta = Math.max(torta, m.tombo[1]);
  });
  expect(torta).toBeGreaterThan(0.1);
  expect(b.mexido()!.solto !== null).toBe(true);
});

describe('trinta de uma vez', () => {
  const muitos = () => Array.from({ length: 30 }, (_, i) => (i % 3 === 0 ? lixeira : i % 3 === 1 ? cone : placa)(-0.7 + (i % 5) * 0.35, PERTO + 0.3 + Math.floor(i / 5) * 0.75));

  it('nada atravessa o chão, e tudo para quieto', () => {
    const b = batida(muitos(), 55);
    let fundo = 0;
    const olhar = () => {
      for (const m of b.quebra.mexidos.values()) if (m.solto) fundo = Math.min(fundo, m.solto.GetCenterOfMassPosition().GetY());
    };
    b.rodar(3, olhar);
    b.e.carro.pedais.freio = 1;
    b.rodar(5, olhar);
    const soltos = [...b.quebra.mexidos.values()].filter((m) => m.solto);
    console.log(`${soltos.length} soltos, centro mais baixo ${fundo.toFixed(3)}, parados ${soltos.filter((m) => m.parado).length}`);
    expect(soltos.length).toBe(30);
    expect(fundo).toBeGreaterThan(-0.02);
    expect(soltos.filter((m) => m.parado).length).toBeGreaterThan(24);
  });

  it('a física não passa de 2 ms por passo', () => {
    const b = batida(muitos(), 55);
    b.rodar(0.1);
    const tempos: number[] = [];
    for (let i = 0; i < 480; i++) {
      const t = performance.now();
      b.passo();
      tempos.push(performance.now() - t);
    }
    tempos.sort((x, y) => x - y);
    const media = tempos.reduce((s, x) => s + x, 0) / tempos.length;
    console.log(`30 soltos: média ${media.toFixed(3)} ms, 95% ${tempos[456]!.toFixed(3)} ms, pior ${tempos.at(-1)!.toFixed(3)} ms`);
    expect(tempos[456]!).toBeLessThan(2);
  });
});

it('repor devolve tudo: corpo no lugar, nada solto, e bate de novo igual', () => {
  const b = batida([arvoreNova(0, PERTO), lixeira(0.4, PERTO + 1)], 40);
  b.rodar(1);
  expect(b.quebra.mexidos.size).toBe(2);
  const voltaram: Objeto[] = [];
  b.quebra.ouvirReposicao((i) => voltaram.push(...i));
  b.quebra.repor();
  expect(voltaram.map((o) => o.nome).sort()).toEqual(['arvore', 'lixeira']);
  expect(b.quebra.mexidos.size).toBe(0);
  expect(b.e.mundo.corpoDe(b.objetos[0]!)!.GetPosition().GetZ()).toBeCloseTo(PERTO, 5);
  b.e.carro.colocar([0, 0.02, 0], SEM_GIRO);
  b.lancar(40);
  b.rodar(1);
  expect(b.mexido()!.solto !== null).toBe(true);
});

it('um pedaço do mapa que sai leva o que estava caído, e o resto continua', () => {
  const b = batida([lixeira(0, PERTO + 0.21), cone(0.3, PERTO + 1)], 30);
  b.rodar(1);
  b.quebra.esquecer(b.objetos[0]!);
  expect(b.mexido(0) === undefined).toBe(true);
  expect(b.mexido(1)!.solto !== null).toBe(true);
  b.rodar(0.5);
});

describe('com outros carros na rua', () => {
  /** A árvore nova entre um carro que chega e outro estacionado: ela cai em cima do segundo. */
  const cena = (kmh: number) => {
    const alvo = arvoreNova(0, PERTO);
    const mundo = new Mundo(J, planoInclinado(0), [alvo]);
    const frota = new Frota(mundo, []);
    const quebra = new Quebra(mundo, () => 0);
    const por = (z: number, novo: NovoCarro) => {
      const objeto: ObjetoCarro = { nome: 'carro', forma: { tipo: 'carro', ficha: hatch91, cor: '#888888' }, pos: [0, 0, z], rot: SEM_GIRO };
      return frota.por(objeto, novo);
    };
    const [vem, parado] = [por(0, { freioMao: 0, marcha: 'N' }), por(PERTO + 4.4, { freioMao: 1, marcha: '1' })];
    const estado = vem.carro.guardar();
    vem.carro.repor({ ...estado, vel: [0, 0, kmh / 3.6], rodas: estado.rodas.map((r) => ({ ...r, omega: kmh / 3.6 / hatch91.raioRoda })), dormindo: false });
    return { mundo, frota, quebra, vem, parado, alvo };
  };

  it('a batida entra na lista do mundo com quem bateu, e os dois carros ficam marcados', () => {
    const c = cena(40);
    const nomes: string[] = [];
    let deQuem = 0;
    for (let t = 0; t < 3; t += DT) {
      if (c.quebra.mexidos.size) c.vem.carro.pedais.freio = 1;
      c.frota.passo(DT);
      for (const i of c.mundo.impactos) {
        if (i.em !== c.alvo) continue;
        nomes.push(i.quem === c.vem.objeto ? 'vem' : i.quem === c.parado.objeto ? 'parado' : 'outro');
        if (i.quem === c.vem.objeto) deQuem += i.energia;
      }
      c.quebra.passo(DT);
    }
    console.log(`bateram na árvore: ${[...new Set(nomes)].join(', ')}; energia ${(deQuem / 1000).toFixed(1)} kJ; marcas ${c.vem.batidas.length} e ${c.parado.batidas.length}`);
    expect(nomes[0]).toBe('vem');
    expect(nomes).toContain('parado');
    expect(nomes).not.toContain('outro');
    expect(c.vem.batidas.length).toBeGreaterThan(0);
    expect(c.parado.batidas.length).toBeGreaterThan(0);
    c.quebra.destruir();
    c.mundo.destruir();
  });

  it('com a árvore caída em cima, o carro parado volta a dormir, e ela também', () => {
    const c = cena(40);
    let dormiu = Infinity;
    for (let t = 0; t < 14 && dormiu === Infinity; t += DT) {
      if (c.quebra.mexidos.size) Object.assign(c.vem.carro.pedais, { freio: 1, freioMao: 1 });
      c.frota.passo(DT);
      c.quebra.passo(DT);
      // os carros podem dormir enquanto ela ainda cai: vale quando ela também parou
      if (t > 1 && c.frota.acordados.length === 0 && !c.quebra.mexidos.get(c.alvo)!.solto!.IsActive()) dormiu = t;
    }
    console.log(`todos dormindo em ${dormiu.toFixed(1)} s`);
    expect(dormiu).toBeLessThan(14);
    let acordou = 0;
    for (let t = 0; t < 2; t += DT) {
      c.frota.passo(DT);
      c.quebra.passo(DT);
      acordou += c.frota.acordados.length;
    }
    expect(acordou).toBe(0);
    expect(c.quebra.mexidos.get(c.alvo)!.solto!.IsActive()).toBe(false);
    c.quebra.destruir();
    c.mundo.destruir();
  });
});

describe('na partida', () => {
  it('derrubar uma árvore e bater no toco dela é um toque só', () => {
    const p = novaPartida(J, pesado);
    const o = p.obstaculos.find((x) => x.nome === 'arvore' && x.arvore?.especie === 'ligustro' && x.pos[0] > 0)!;
    const nomes: string[] = [];
    p.aoBater = (e) => nomes.push(e.nome);
    p.carro.colocar([o.pos[0], peDe(o)[1] + 0.05, o.pos[2] - pontas(pesado).frente - 0.6], SEM_GIRO);
    const v = new J.Vec3(0, 0, 17);
    p.carro.corpo.SetLinearVelocity(v);
    J.destroy(v);
    for (let t = 0; t < 1.2; t += DT) p.avancar(DT, () => NADA);
    console.log('tocou em', nomes.join(', '));
    expect(p.quebra.mexidos.get(o)!.solto !== null).toBe(true);
    expect(nomes.filter((n) => n === 'arvore')).toHaveLength(1);
    p.destruir();
  });

  it('derrubar conta um toque só, some da sonda e volta ao recomeçar', () => {
    const p = novaPartida(J);
    const o = p.obstaculos.find((x) => x.nome === 'lixeira')!;
    const nomes: string[] = [];
    p.aoBater = (e) => nomes.push(e.nome);
    p.carro.colocar([o.pos[0], o.pos[1] - 0.4, o.pos[2] - 3], SEM_GIRO);
    const v = new J.Vec3(0, 0, 6);
    p.carro.corpo.SetLinearVelocity(v);
    J.destroy(v);
    for (let t = 0; t < 0.6; t += DT) p.avancar(DT, () => NADA);
    expect(nomes.filter((n) => n === 'lixeira')).toHaveLength(1);
    expect(p.quebra.mexidos.get(o)!.solto !== null).toBe(true);
    expect(p.obstaculos.includes(o)).toBe(false);
    p.comecar(0);
    expect(p.obstaculos.includes(o)).toBe(true);
    expect(p.quebra.mexidos.size).toBe(0);
    p.destruir();
  });
});
