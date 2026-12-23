import { beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import { conjuntos } from '../src/carros/conjuntos';
import { suspensoes } from '../src/carros/suspensoes';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, girar, rumoDe } from '../src/fisica/matematica';
import { type Piso, PISOS } from '../src/fisica/pisos';
import { buraco, degrau, lombada, tampaAfundada, valeta } from '../src/fisica/relevo';
import type { MalhaFaixa } from '../src/mapa/malha';
import { DT, Ensaio, cortes, jolt, malha, planoInclinado } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

const GRAUS = 180 / Math.PI;
/** Carrocerias de teste: as medidas finais são de quem modela cada carro. */
const norte: FichaCarro = {
  ...lumiar4, ...conjuntos.norte, id: 'norte', lataria: undefined, massa: 1660, comprimento: 4.404, largura: 1.82, altura: 1.64, entreEixos: 2.636, balancoDianteiro: 0.885,
  bitolaDianteira: 1.55, bitolaTraseira: 1.55, raioRoda: 0.352, larguraPneu: 0.225, vaoLivre: 0.205, alturaCG: 0.65, pesoDianteiro: 0.59,
};
const tufao: FichaCarro = {
  ...lumiar4, ...conjuntos.tufao, id: 'tufao', lataria: undefined, massa: 2205, comprimento: 5.36, largura: 1.87, altura: 1.8, entreEixos: 3.13, balancoDianteiro: 0.95,
  bitolaDianteira: 1.57, bitolaTraseira: 1.57, raioRoda: 0.388, larguraPneu: 0.265, vaoLivre: 0.222, alturaCG: 0.72, pesoDianteiro: 0.57,
};
const sterna: FichaCarro = {
  ...lumiar4, ...conjuntos.sterna, id: 'sterna', lataria: undefined, massa: 1615, comprimento: 4.686, entreEixos: 2.84, balancoDianteiro: 0.79,
  raioRoda: 0.33, larguraPneu: 0.235, vaoLivre: 0.115, alturaCG: 0.5, pesoDianteiro: 0.52,
};

const plano = planoInclinado(0, 1500);
const novo = (ficha: FichaCarro = lumiar4, terreno: MalhaFaixa[] = plano, z = 0): Ensaio => {
  const e = new Ensaio(J, terreno, [], [0, 0, z], undefined, ficha);
  e.rodar(1, { marcha: 'P' });
  return e;
};
/** Põe o carro já andando reto, em ponto morto. */
function embalar(e: Ensaio, kmh: number): void {
  const v = new J.Vec3(0, 0, kmh / 3.6);
  e.mundo.corpos.SetLinearVelocity(e.carro.corpo.GetID(), v);
  J.destroy(v);
  for (const r of e.carro.rodas) r.omega = kmh / 3.6 / e.carro.ficha.raioRoda;
  Object.assign(e.carro.pedais, { marcha: 'N', acelerador: 0, freio: 0 });
}
/** Pé de quem manobra: procura uma velocidade baixa com acelerador e freio. */
const manobrar = (e: Ensaio, ms: number, pe: { valor: number }) => () => {
  const v = Math.abs(e.carro.velocidade);
  pe.valor = Math.max(0, Math.min(1, pe.valor + (ms - v) * DT * 0.6));
  Object.assign(e.carro.pedais, { acelerador: v > 2 * ms ? 0 : pe.valor, freio: Math.max(0, Math.min(0.6, (v - 2 * ms) * 0.6)) });
};
const posicao = (e: Ensaio): V3 => e.carro.foto().pos;
const rumo = (e: Ensaio): number => rumoDe(e.carro.foto().rot) * GRAUS;

/** Mede o que a carroceria e as rodas sentem enquanto o carro anda. */
class Medidor {
  carga = 0;
  subida = 0;
  tranco = 0;
  alto = -Infinity;
  baixo = Infinity;
  soltas = 0;
  /** Quanto a roda entrou na malha além do que o pneu amassa, em metros. */
  atravessou = 0;
  private soma = 0;
  private n = 0;
  private antes: number;

  constructor(private readonly e: Ensaio, private readonly altura: (x: number, z: number) => number = () => 0) {
    this.antes = this.noBanco();
  }

  /** Velocidade vertical onde o motorista senta. */
  private noBanco(): number {
    const { corpo } = this.e.carro;
    return corpo.GetLinearVelocity().GetY() + 0.36 * corpo.GetAngularVelocity().GetZ() + 0.4 * corpo.GetAngularVelocity().GetX();
  }

  ler = (): void => {
    const { carro } = this.e;
    const agora = this.noBanco();
    const a = Math.abs(agora - this.antes) / DT;
    this.antes = agora;
    this.soma += a * a;
    this.n++;
    this.tranco = Math.max(this.tranco, a);
    const foto = carro.foto();
    this.alto = Math.max(this.alto, foto.pos[1]);
    this.baixo = Math.min(this.baixo, foto.pos[1]);
    carro.rodas.forEach((r, i) => {
      this.carga = Math.max(this.carga, r.carga);
      this.subida = Math.max(this.subida, r.subida);
      if (r.carga === 0) this.soltas++;
      const c = girar(foto.rot, foto.rodas[i]!.centro);
      const chao = this.altura(foto.pos[0] + c[0], foto.pos[2] + c[2]);
      this.atravessou = Math.max(this.atravessou, chao - (foto.pos[1] + c[1] - carro.ficha.raioRoda));
    });
  };

  /** Tremida média no banco, em m/s². */
  get tremida(): number {
    return Math.sqrt(this.soma / this.n);
  }
}

describe('pisos', () => {
  const freada = (piso: Piso, molhado: number) => {
    const e = novo();
    e.carro.pisoEm = () => piso;
    e.carro.molhadoEm = () => molhado;
    embalar(e, 40);
    e.rodar(6, { freio: 1 });
    const metros = posicao(e)[2];
    e.fim();
    return metros;
  };

  it('cada piso freia diferente, e molhado sempre freia pior', () => {
    const duros: Piso[] = ['asfalto', 'concreto', 'asfaltoGasto', 'calcada', 'paralelepipedo', 'pedra'];
    const moles: Piso[] = ['cascalho', 'terra', 'grama'];
    const m = Object.fromEntries([...duros, ...moles].map((p) => [p, [freada(p, 0), freada(p, 1)] as const]));
    console.log(`freada de 40 km/h, seco / molhado: ${Object.entries(m).map(([p, [s, c]]) => `${p} ${s.toFixed(1)}/${c.toFixed(1)} m`).join(', ')}`);
    for (const [seco, chuva] of Object.values(m)) expect(chuva).toBeGreaterThan(seco);
    duros.slice(1).forEach((p, i) => expect(m[p]![0]).toBeGreaterThan(m[duros[i]!]![0]));
    for (const p of moles) expect(m[p]![0]).toBeGreaterThan(m.pedra![0] * 1.1);
  });

  it('piso ruim segura mais o carro solto', () => {
    const rola = (piso: Piso) => {
      const e = novo();
      e.carro.pisoEm = () => piso;
      embalar(e, 25);
      e.rodar(90);
      const z = posicao(e)[2];
      e.fim();
      return z;
    };
    const [a, p, t, l] = [rola('asfalto'), rola('paralelepipedo'), rola('terra'), rola('lama')];
    console.log(`solto a 25 km/h: asfalto ${a.toFixed(0)} m, paralelepípedo ${p.toFixed(0)} m, terra ${t.toFixed(0)} m, lama ${l.toFixed(0)} m`);
    expect(a).toBeGreaterThan(p * 1.15);
    expect(p).toBeGreaterThan(t * 1.15);
    expect(t).toBeGreaterThan(l * 1.5);
  });

  it.each([1, -1])('um lado na terra puxa o carro para ela; freando, o sem ABS vira para o asfalto e o com ABS segue quase reto (lado %i)', (lado) => {
    const meio = (freio: number, segundos: number, ficha = lumiar4) => {
      const e = novo(ficha);
      e.carro.pisoEm = (x) => (x * lado > 0 ? 'terra' : 'asfalto');
      embalar(e, 40);
      e.rodar(segundos, { freio });
      const r = { rumo: rumo(e) * lado, x: posicao(e)[0] * lado };
      e.fim();
      return r;
    };
    const [solto, freando, comAbs] = [meio(0, 2), meio(1, 3, hatch91), meio(1, 3)];
    console.log(`meio a meio: solto vira ${solto.rumo.toFixed(1)} graus e sai ${solto.x.toFixed(2)} m para a terra; freando vira ${(-freando.rumo).toFixed(1)} para o asfalto, com ABS ${(-comAbs.rumo).toFixed(1)}`);
    expect(solto.rumo).toBeGreaterThan(2);
    expect(solto.x).toBeGreaterThan(0.4);
    expect(freando.rumo).toBeLessThan(-5);
    expect(Math.abs(comAbs.rumo)).toBeLessThan(5);
  });
});

describe('rua irregular', () => {
  const andar = (piso: Piso, kmh: number) => {
    const e = novo();
    e.carro.pisoEm = () => piso;
    embalar(e, kmh);
    e.rodar(0.5);
    const m = new Medidor(e);
    e.rodar(2.5, {}, m.ler);
    const fim = posicao(e);
    e.fim();
    return { tremida: m.tremida, carga: m.carga, fim };
  };

  it('a tremida cresce do asfalto à pedra e é sempre igual no mesmo lugar', () => {
    const ordem: Piso[] = ['asfalto', 'asfaltoGasto', 'paralelepipedo', 'pedra'];
    const t = ordem.map((p) => andar(p, 30).tremida);
    console.log(`tremida no banco a 30 km/h: ${ordem.map((p, i) => `${p} ${t[i]!.toFixed(2)}`).join(', ')} m/s²`);
    t.slice(1).forEach((v, i) => expect(v).toBeGreaterThan(t[i]! * 1.5));
    expect(t[0]).toBeLessThan(0.1);
    expect(t[3]).toBeGreaterThan(0.6);
    expect(andar('pedra', 30)).toEqual(andar('pedra', 30));
  });

  it.each(Object.keys(PISOS) as Piso[])('parado em %s o carro não treme nem anda', (piso) => {
    const e = novo();
    e.carro.pisoEm = () => piso;
    e.rodar(3);
    const a = posicao(e);
    e.rodar(10);
    const b = posicao(e);
    expect(Math.hypot(a[0] - b[0], a[2] - b[2])).toBeLessThan(0.0005);
    // no chão mole ele ainda assenta um pouco
    expect(Math.abs(a[1] - b[1])).toBeLessThan(0.002);
    e.fim();
  });

  it('emenda de triângulos não dá salto: rampa e morro em malha fina', () => {
    const rampa = (x: number, z: number) => 0.06 * z + 0.03 * x;
    const morro = (x: number, z: number) => 0.4 * Math.sin(z / 6) + 0.05 * Math.sin(x / 3 + z / 9);
    const passar = (altura: typeof rampa, passo: number) => {
      const e = new Ensaio(J, malha(altura, cortes(-8, 8, passo), cortes(-12, 60, passo)), [], [0, altura(0, 0) + 0.05, 0], undefined, lumiar4);
      e.rodar(1.5, { marcha: 'P', freio: 1 });
      embalar(e, 30);
      e.rodar(0.8);
      const m = new Medidor(e, altura);
      e.rodar(3, {}, m.ler);
      e.fim();
      return m;
    };
    const [inteira, r, fina, larga] = [passar(rampa, 100), passar(rampa, 0.23), passar(morro, 0.25), passar(morro, 1)];
    console.log(`emendas a 30 km/h: rampa inteira tranco ${inteira.tranco.toFixed(2)}, picada ${r.tranco.toFixed(2)}, morro fino ${fina.tranco.toFixed(2)}, morro de 1 m ${larga.tranco.toFixed(2)} m/s²`);
    expect(r.tranco).toBeLessThan(inteira.tranco + 0.1);
    expect(r.carga).toBeLessThan(inteira.carga * 1.02);
    expect(fina.tranco).toBeLessThan(3);
    expect(larga.tranco).toBeLessThan(3);
    expect(fina.soltas + larga.soltas).toBe(0);
    expect(fina.atravessou).toBeLessThan(0.02);
  });

  it.each([[hatch91, 0.24, 16, 33], [hatch91, 0.16, 9, 35], [lumiar4, 0.06, 10, 19]] as const)('malha de 6 cm não engole a roda nem dá coice (%#)', (ficha, alto, onda, kmh) => {
    const altura = (x: number, z: number) => alto * Math.sin((2 * Math.PI * z) / onda) + 0.05 * z + 0.3 * alto * Math.sin(x / 2 + z / 5);
    const e = new Ensaio(J, malha(altura, cortes(-1.5, 1.5, 0.06), cortes(-4, 16, 0.06)), [], [0, altura(0, 0) + 0.03, 0], undefined, ficha);
    e.rodar(1.2, { marcha: 'P', freio: 1 });
    embalar(e, kmh);
    e.rodar(0.4);
    const m = new Medidor(e, altura);
    while (posicao(e)[2] < 12) e.rodar(DT, {}, m.ler);
    expect(m.atravessou).toBeLessThan(0.05);
    expect(m.carga).toBeLessThan(4 * e.carro.rodas[0]!.cargaNominal);
    e.fim();
  });

  /** Passa solto por um obstáculo em z = 0. */
  const passar = (altura: (x: number, z: number) => number, kmh: number, ficha = lumiar4, xs = [-4, 4]) => {
    const e = novo(ficha, malha(altura, xs, cortes(-14, 40, 4, [[0, 2, 0.05]])), -5);
    embalar(e, kmh);
    const m = new Medidor(e, altura);
    e.rodar(10 / (kmh / 3.6), {}, m.ler);
    e.rodar(3, { freio: 0.5 });
    const y = posicao(e)[1];
    e.fim();
    return Object.assign(m, { fim: y });
  };

  it('lombada e valeta: devagar balança, depressa dá pancada, e o carro volta ao lugar', () => {
    const quebra = (_x: number, z: number) => lombada(z);
    const vala = (_x: number, z: number) => valeta(z);
    for (const [nome, altura] of [['lombada', quebra], ['valeta', vala]] as const) {
      const [lento, rapido] = [passar(altura, 12), passar(altura, 50)];
      console.log(`${nome}: a 12 km/h tranco ${(lento.tranco / 9.81).toFixed(1)} g e carga ${(lento.carga / 1000).toFixed(1)} kN; a 50, ${(rapido.tranco / 9.81).toFixed(1)} g e ${(rapido.carga / 1000).toFixed(1)} kN`);
      expect(rapido.tranco).toBeGreaterThan(lento.tranco * 1.3);
      for (const m of [lento, rapido]) {
        expect(Math.abs(m.fim)).toBeLessThan(0.005);
        expect(m.atravessou).toBeLessThan(0.05);
      }
    }
    // devagar nenhum passo solto pode dar um coice
    for (const kmh of [6, 8, 10, 12, 15]) expect(Math.max(passar(quebra, kmh).carga, passar(vala, kmh).carga)).toBeLessThan(9000);
    expect(passar(quebra, 12).alto).toBeGreaterThan(0.03);
    expect(passar(vala, 12).baixo).toBeLessThan(-0.02);
  });

  const naRoda = (perfil: (d: number) => number) => (x: number, z: number) => perfil(Math.hypot(x - lumiar4.bitolaDianteira / 2, z));
  const xsRoda = cortes(-4, 4, 4, [[lumiar4.bitolaDianteira / 2, 0.8, 0.05]]);

  it('tampa afundada só bate; buraco engole a roda, e o carro sai com o pé', () => {
    const tampa = passar(naRoda(tampaAfundada), 30, lumiar4, xsRoda);
    const cova = passar(naRoda((d) => buraco(d)), 30, lumiar4, xsRoda);
    expect(tampa.tranco).toBeGreaterThan(1);
    expect(cova.carga).toBeGreaterThan(tampa.carga * 1.2);
    expect(Math.abs(cova.fim)).toBeLessThan(0.005);

    const fundo = naRoda((d) => buraco(d, 0.6, 0.16));
    const e = novo(lumiar4, malha(fundo, xsRoda, cortes(-14, 40, 4, [[0, 0.8, 0.05]])), -lumiar4.entreEixos / 2);
    const foto = e.carro.foto();
    const roda = (i: number) => foto.pos[1] + girar(foto.rot, foto.rodas[i]!.centro)[1] - lumiar4.raioRoda;
    console.log(`buraco de 16 cm: a roda desceu ${(-roda(0) * 100).toFixed(1)} cm, a vizinha ${(-roda(1) * 100).toFixed(1)} cm`);
    expect(roda(0)).toBeLessThan(-0.1);
    expect(roda(1)).toBeGreaterThan(-0.03);
    const pe = { valor: 0.2 };
    e.rodar(8, { marcha: '1' }, manobrar(e, 1, pe));
    expect(posicao(e)[2]).toBeGreaterThan(1);
    expect(Math.abs(posicao(e)[1])).toBeLessThan(0.01);
    e.fim();
  });

  describe('guia de 13 cm', () => {
    const guia = (_x: number, z: number) => degrau(z);
    const terreno = malha(guia, [-4, 4], [-14, -4, 0, 0.015, 8, 60]);

    it.each([lumiar4, hatch91, tufao])('$id sobe devagar com o pé, sem atravessar', (ficha) => {
      const e = novo(ficha, terreno, -ficha.entreEixos / 2 - 0.7);
      const m = new Medidor(e);
      const pe = { valor: 0 };
      e.rodar(12, { marcha: '1' }, () => {
        manobrar(e, 0.8, pe)();
        m.ler();
      });
      console.log(`${ficha.id} na guia: tranco ${(m.tranco / 9.81).toFixed(1)} g, carga ${(m.carga / 1000).toFixed(1)} kN`);
      expect(posicao(e)[2]).toBeGreaterThan(ficha.entreEixos / 2 + 0.3);
      expect(posicao(e)[1]).toBeCloseTo(0.13, 2);
      expect(m.baixo).toBeGreaterThan(-0.02);
      expect(m.alto).toBeLessThan(0.18);
      e.fim();
    });

    it('sem pé, bem devagar, a roda encosta e para; depressa, bate forte e passa', () => {
      const encosta = novo(lumiar4, terreno, -3);
      embalar(encosta, 4);
      encosta.rodar(6);
      expect(posicao(encosta)[2]).toBeLessThan(-lumiar4.entreEixos / 2);
      encosta.fim();
      const [medio, rapido] = [passar(guia, 20), passar(guia, 50)];
      console.log(`guia solta: a 20 km/h carga ${(medio.carga / 1000).toFixed(0)} kN, a 50 km/h ${(rapido.carga / 1000).toFixed(0)} kN`);
      expect(rapido.carga).toBeGreaterThan(medio.carga * 1.3);
      expect(rapido.fim).toBeCloseTo(0.13, 2);
      expect(medio.fim).toBeCloseTo(0.13, 2);
    });
  });
});

describe('suspensão', () => {
  /** Quanto a carroceria inclina na mesma curva, em graus. */
  const inclina = (suspensao: FichaCarro['suspensao']) => {
    const e = novo({ ...lumiar4, suspensao: suspensao! });
    embalar(e, 30);
    e.rodar(2.5, { volante: 0.4 });
    const { rot } = e.carro.foto();
    const lado = Math.abs(Math.asin(girar(rot, [1, 0, 0])[1])) * GRAUS;
    e.fim();
    return lado;
  };

  it('esportivo inclina menos que passeio, e passeio menos que popular', () => {
    const [s, p, o] = [inclina(suspensoes.esportivo), inclina(suspensoes.passeio), inclina(suspensoes.popular)];
    console.log(`inclinação na curva a 30 km/h: esportivo ${s.toFixed(2)}, passeio ${p.toFixed(2)}, popular ${o.toFixed(2)} graus`);
    expect(s).toBeLessThan(p * 0.8);
    expect(p).toBeLessThan(o * 0.97);
    const semBarra = { dianteira: { ...suspensoes.passeio.dianteira, barra: 0 }, traseira: { ...suspensoes.passeio.traseira, barra: 0 } };
    expect(inclina(semBarra)).toBeGreaterThan(p * 1.15);
  });

  it('curso curto bate no batente onde o comprido absorve', () => {
    const eixo = { ...suspensoes.passeio.dianteira, sobe: 0.03 };
    const altura = (_x: number, z: number) => lombada(z, 1.5, 0.1);
    const terreno = malha(altura, [-4, 4], cortes(-14, 40, 4, [[0, 1, 0.05]]));
    const [normal, curta] = [suspensoes.passeio, { dianteira: eixo, traseira: eixo }].map((suspensao) => {
      const e = novo({ ...lumiar4, suspensao }, terreno, -5);
      embalar(e, 40);
      const m = new Medidor(e, altura);
      e.rodar(1.2, {}, m.ler);
      e.fim();
      return m;
    });
    console.log(`lombada de 10 cm a 40 km/h: curso normal ${(normal!.tranco / 9.81).toFixed(1)} g, curso de 3 cm ${(curta!.tranco / 9.81).toFixed(1)} g`);
    expect(curta!.tranco).toBeGreaterThan(normal!.tranco * 1.3);
  });

  it('raspa o fundo conforme o vão livre e os balanços', () => {
    const raspa = (ficha: FichaCarro, rampa: number, onde: 'pé' | 'crista') => {
      const altura = (_x: number, z: number) => rampa * (onde === 'pé' ? Math.max(0, z) : Math.min(0, z));
      // sobe de frente no pé da rampa e desce de ré na crista
      const e = novo(ficha, malha(altura, [-4, 4], [-60, 0, 60]), onde === 'pé' ? -4 : 3);
      const pontos: number[] = [];
      const pe = { valor: 0.4 };
      e.rodar(8, { marcha: onde === 'pé' ? '1' : 'R' }, () => {
        manobrar(e, 1, pe)();
        for (const r of e.mundo.raspoes) pontos.push(Math.abs(r.onde[2] - posicao(e)[2]));
      });
      e.fim();
      return pontos;
    };
    const linha = (f: FichaCarro) => [0.15, 0.25, 0.3].map((g) => `${raspa(f, g, 'pé').length}/${raspa(f, g, 'crista').length}`).join(' ');
    console.log(`passos raspando no pé/na crista de rampa de 15, 25 e 30%: ${[sterna, lumiar4, norte, tufao].map((f) => `${f.id} ${linha(f)}`).join('; ')}`);
    for (const f of [sterna, lumiar4, norte, tufao]) expect(raspa(f, 0.15, 'pé').length + raspa(f, 0.15, 'crista').length).toBe(0);
    for (const f of [norte, tufao]) expect(raspa(f, 0.3, 'pé').length + raspa(f, 0.3, 'crista').length).toBe(0);
    const [ponta, meio] = [raspa(sterna, 0.25, 'pé'), raspa(sterna, 0.25, 'crista')];
    expect(ponta.length).toBeGreaterThan(raspa(lumiar4, 0.25, 'pé').length);
    // no pé da rampa raspa a ponta; na crista, o meio
    expect(Math.min(...ponta)).toBeGreaterThan(sterna.entreEixos / 2);
    expect(Math.max(...meio)).toBeLessThan(sterna.entreEixos / 2);
  });
});

describe('lama', () => {
  const atolar = (ficha: FichaCarro, segundos: number, acelerador: number, preparo?: (e: Ensaio) => void) => {
    const e = novo(ficha);
    e.carro.pisoEm = () => 'lama';
    preparo?.(e);
    e.rodar(segundos, { marcha: '1', acelerador });
    const r = {
      metros: posicao(e)[2],
      afunda: Math.max(...e.carro.rodas.map((x) => x.afundada)),
      patina: Math.max(...e.carro.rodas.map((x) => x.omega * ficha.raioRoda - e.carro.velocidade)),
    };
    e.fim();
    return r;
  };

  it('a dianteira patina, cava e atola; a integral com reduzida passa', () => {
    const [frente, quatro] = [atolar(lumiar4, 8, 0.6), atolar(tufao, 8, 0.6, (e) => void (e.carro.trem.reduzida = true))];
    console.log(`8 s na lama: dianteira ${frente.metros.toFixed(1)} m, patina ${frente.patina.toFixed(1)} m/s e afunda ${(frente.afunda * 100).toFixed(0)} cm; integral com reduzida ${quatro.metros.toFixed(1)} m, afunda ${(quatro.afunda * 100).toFixed(0)} cm`);
    expect(frente.metros).toBeLessThan(2);
    expect(frente.patina).toBeGreaterThan(3);
    expect(frente.afunda).toBeGreaterThan(0.1);
    expect(quatro.metros).toBeGreaterThan(15);
    expect(quatro.afunda).toBeLessThan(0.08);
  });

  it('atolado, o carro leva a cova junto: a ré também patina', () => {
    const e = novo();
    e.carro.pisoEm = () => 'lama';
    e.rodar(5, { marcha: '1', acelerador: 1 });
    const z = posicao(e)[2];
    e.rodar(5, { marcha: 'R', acelerador: 1 });
    expect(Math.abs(posicao(e)[2] - z)).toBeLessThan(1);
    // de volta ao asfalto a roda sobe e o carro anda
    e.carro.pisoEm = () => 'asfalto';
    e.rodar(3, { marcha: '1', acelerador: 0.5 });
    expect(posicao(e)[2] - z).toBeGreaterThan(3);
    expect(Math.max(...e.carro.rodas.map((r) => r.afundada))).toBeLessThan(0.005);
    e.fim();
  });

  it('um lado na lama: diferencial aberto patina, bloqueio e freio na roda resolvem', () => {
    const semControle = { ...sterna, transmissao: { ...sterna.transmissao, controleTracao: false } };
    const sair = (ficha: FichaCarro, trava: boolean) => {
      const e = novo(ficha);
      e.carro.pisoEm = (x) => (x > 0 ? 'asfalto' : 'lama');
      e.carro.travas.traseira = trava;
      let sobra = 0;
      e.rodar(2, { marcha: '1', acelerador: 0.5 }, () => {
        sobra = Math.max(sobra, Math.abs(e.carro.rodas[2]!.omega - e.carro.rodas[3]!.omega));
      });
      const z = posicao(e)[2];
      e.fim();
      return { z, sobra };
    };
    const [aberto, travado, controle] = [sair(semControle, false), sair(semControle, true), sair(sterna, false)];
    console.log(`um lado na lama, 2 s: aberto ${aberto.z.toFixed(2)} m, travado ${travado.z.toFixed(2)} m, controle de tração ${controle.z.toFixed(2)} m; diferença entre as rodas ${aberto.sobra.toFixed(1)}, ${travado.sobra.toFixed(1)} e ${controle.sobra.toFixed(1)} rad/s`);
    expect(aberto.sobra).toBeGreaterThan(5);
    expect(travado.sobra).toBeLessThan(0.1);
    expect(travado.z).toBeGreaterThan(aberto.z * 1.5);
    expect(controle.z).toBeGreaterThan(aberto.z * 1.5);
  });
});

describe('pressão do pneu', () => {
  type Pressoes = [number, number, number, number];
  const com = (p: number, terreno?: MalhaFaixa[], z = 0) => {
    const e = new Ensaio(J, terreno ?? plano, [], [0, 0, z], undefined, lumiar4);
    e.carro.pressao = e.carro.pressao.map((x) => x * p) as Pressoes;
    e.rodar(1, { marcha: 'P' });
    return e;
  };

  it('murcho pesa e gasta mais curso; cheio demais quica', () => {
    const altura = (_x: number, z: number) => lombada(z);
    const terreno = malha(altura, [-4, 4], cortes(-14, 40, 4, [[0, 1, 0.05]]));
    const medir = (p: number) => {
      const solto = com(p);
      embalar(solto, 25);
      solto.rodar(90);
      const rola = posicao(solto)[2];
      solto.fim();
      const e = com(p, terreno, -5);
      embalar(e, 40);
      const m = new Medidor(e);
      let amassa = 0;
      e.rodar(1.4, {}, () => {
        m.ler();
        amassa = Math.max(amassa, ...e.carro.rodas.map((r) => r.amassado));
      });
      e.fim();
      return { rola, amassa, tranco: m.tranco, soltas: m.soltas };
    };
    const [murcho, certo, cheio] = [medir(0.4), medir(1), medir(1.5)];
    for (const [nome, r] of [['murcho', murcho], ['certo', certo], ['cheio demais', cheio]] as const) {
      console.log(`${nome}: rola ${r.rola.toFixed(0)} m, amassa ${(r.amassa * 100).toFixed(1)} cm, tranco ${(r.tranco / 9.81).toFixed(2)} g, rodas no ar em ${r.soltas} passos`);
    }
    expect(murcho.rola).toBeLessThan(certo.rola * 0.7);
    expect(murcho.amassa).toBeGreaterThan(certo.amassa * 1.4);
    expect(cheio.tranco).toBeGreaterThan(certo.tranco * 1.08);
    expect(cheio.soltas).toBeGreaterThan(certo.soltas);
    expect(murcho.soltas).toBeLessThan(certo.soltas);
  });

  it.each([[0, 1], [1, -1]] as const)('um pneu murcho na frente puxa para o lado dele (roda %i)', (roda, lado) => {
    const e = com(1);
    e.carro.pressao[roda] *= 0.4;
    embalar(e, 40);
    e.rodar(3);
    console.log(`pneu murcho: em 3 s a 40 km/h sai ${(posicao(e)[0] * lado).toFixed(2)} m`);
    expect(posicao(e)[0] * lado).toBeGreaterThan(0.5);
    e.fim();
  });
});
