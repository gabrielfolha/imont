import { describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import type { FotoCarro } from '../src/fisica/carro';
import { type CarroDaRua, Frota, type NovoCarro, type ObjetoCarro } from '../src/fisica/frota';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, cruz, deEixos, girar, rumoDe, unitario } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import type { Objeto } from '../src/mapa/objetos';
import { DT, NADA, distancia, jolt, novaPartida, planoInclinado } from './apoio';

/** Um plano com inclinação constante e carros parados nele, cada um em (x, z) com o seu rumo. */
class Patio {
  readonly mundo: Mundo;
  readonly frota: Frota;

  constructor(J: Jolt, readonly inclinacao = 0, fixos: Objeto[] = []) {
    this.mundo = new Mundo(J, planoInclinado(inclinacao), fixos);
    this.frota = new Frota(this.mundo, []);
  }

  por(ficha: FichaCarro, x: number, z: number, rumo = 0, novo: NovoCarro = { freioMao: 1, marcha: '1' }): CarroDaRua {
    const cima = unitario([0, 1, -this.inclinacao]);
    const frente = unitario([Math.sin(rumo), this.inclinacao * Math.cos(rumo), Math.cos(rumo)]);
    const objeto: ObjetoCarro = { nome: 'carro', forma: { tipo: 'carro', ficha, cor: '#888888' }, pos: [x, z * this.inclinacao, z], rot: deEixos(cruz(cima, frente), cima, frente) };
    const c = this.frota.por(objeto, novo);
    return c;
  }

  rodar(segundos: number, aCada?: () => void): void {
    for (let i = 0, n = Math.round(segundos / DT); i < n; i++) {
      this.frota.passo(DT);
      aCada?.();
    }
  }

  /** Espera todos dormirem. */
  sossegar(): void {
    for (let t = 0; t < 6 && this.frota.acordados.length > 0; t += 0.1) this.rodar(0.1);
    expect(this.frota.acordados).toHaveLength(0);
  }

  /** Joga o carro para a frente nesta velocidade, em km/h, solto. */
  lancar(c: CarroDaRua, kmh: number): void {
    const v = girar(c.objeto.rot, [0, 0, kmh / 3.6]);
    c.carro.pedais = { ...c.carro.pedais, marcha: 'N', freioMao: 0 };
    const e = c.carro.guardar();
    c.carro.repor({ ...e, vel: v, rodas: e.rodas.map((r) => ({ ...r, omega: kmh / 3.6 / c.carro.ficha.raioRoda })), dormindo: false });
  }

  fim(): void {
    this.mundo.destruir();
  }
}

const onde = (c: CarroDaRua): V3 => c.objeto.pos;
const velocidade = (c: CarroDaRua): number => c.carro.velocidade * 3.6;
/** Distância entre os para-choques de dois carros enfileirados, encostados, para medir a partir do toque. */
const fila = (atras: FichaCarro, frente: FichaCarro, folga: number): number =>
  atras.entreEixos / 2 + atras.balancoDianteiro + folga + (frente.comprimento - frente.entreEixos / 2 - frente.balancoDianteiro);

describe('carro parado', () => {
  it('sessenta dormindo custam menos de 0,2 ms por passo', async () => {
    const J = await jolt();
    const custo = (quantos: number): number => {
      const p = new Patio(J);
      const dirigido = p.por(lumiar4, 0, -50, 0, { freioMao: 0, marcha: 'D' });
      dirigido.carro.ocupado = true;
      for (let i = 0; i < quantos; i++) p.por(i % 3 ? hatch91 : lumiar4, -20 + (i % 10) * 4, -20 + Math.floor(i / 10) * 7);
      p.rodar(3);
      expect(p.frota.acordados).toHaveLength(1);
      // o melhor de vários trechos: o resto é o computador fazendo outra coisa
      let melhor = Infinity;
      for (let k = 0; k < 12; k++) {
        const t = performance.now();
        p.rodar(0.25);
        melhor = Math.min(melhor, (performance.now() - t) / 60);
      }
      p.fim();
      return melhor;
    };
    custo(1);
    const [so, cheio] = [custo(0), custo(60)];
    console.log(`um carro andando: ${so.toFixed(4)} ms por passo; com mais 60 dormindo: ${cheio.toFixed(4)} ms`);
    expect(cheio - so).toBeLessThan(0.2);
  });

  it.each([hatch91, lumiar4])('na rampa de 20 por cento não treme nem escorrega, só com o freio de mão ou só engatado ($id)', async (ficha) => {
    const J = await jolt();
    const p = new Patio(J, 0.2);
    const carros = [
      p.por(ficha, 0, 0, 0, { freioMao: 1, marcha: 'N' }), p.por(ficha, 6, 0, Math.PI, { freioMao: 1, marcha: 'N' }),
      p.por(ficha, 12, 0, 0, { freioMao: 0, marcha: '1' }), p.por(ficha, 18, 0, Math.PI / 2, { freioMao: 1, marcha: '1' }),
    ];
    p.sossegar();
    // acordado o tempo todo, para provar que não é o sono que segura
    const inicio = carros.map(onde);
    let maior = 0;
    p.rodar(1);
    p.rodar(30, () => {
      for (const c of carros) {
        if (c.carro.dormindo) c.carro.acordar();
        maior = Math.max(maior, c.carro.agito);
      }
    });
    const andou = carros.map((c, i) => distancia(onde(c), inicio[i]!) * 1000);
    console.log(`${ficha.id}: em 30 s andou ${andou.map((a) => a.toFixed(2)).join(' / ')} mm; maior movimento ${(maior * 1000).toFixed(3)} mm/s`);
    expect(Math.max(...andou)).toBeLessThan(0.5);
    expect(maior).toBeLessThan(0.004);
    p.sossegar();
    p.fim();
  });

  it('encostar a 2 km/h só balança: não solta o freio de mão, e o carro volta a dormir', async () => {
    const J = await jolt();
    const p = new Patio(J);
    const [bate, parado] = [p.por(lumiar4, 0, 0), p.por(hatch91, 0, fila(lumiar4, hatch91, 0.3))];
    p.sossegar();
    const antes = onde(parado);
    p.lancar(bate, 2);
    let pico = 0;
    p.rodar(3, () => (pico = Math.max(pico, distancia(onde(parado), antes))));
    console.log(`a 2 km/h o parado balançou ${(pico * 1000).toFixed(1)} mm e ficou a ${(distancia(onde(parado), antes) * 1000).toFixed(1)} mm de onde estava`);
    expect(pico).toBeGreaterThan(0.001);
    expect(distancia(onde(parado), antes)).toBeLessThan(0.03);
    expect(parado.carro.pedais).toMatchObject({ freioMao: 1, marcha: '1' });
    p.sossegar();
    p.fim();
  });

  it.each([{ a: lumiar4, b: hatch91 }, { a: hatch91, b: lumiar4 }, { a: hatch91, b: hatch91 }])('a 25 km/h sai do lugar conforme as massas ($a.id em $b.id)', async ({ a, b }) => {
    const J = await jolt();
    const p = new Patio(J);
    const [bate, parado] = [p.por(a, 0, 0), p.por(b, 0, fila(a, b, 0.5), 0, { freioMao: 1, marcha: '1', cabo: 9 })];
    p.sossegar();
    const antes = onde(parado);
    p.lancar(bate, 25);
    let maior = 0;
    let conta = 0;
    p.rodar(6, () => {
      maior = Math.max(maior, velocidade(parado));
      conta ||= p.mundo.impactos[0]?.impulso ?? 0;
    });
    // sem voltar como mola, os dois saem juntos com a velocidade da conta de quantidade de movimento
    const juntos = (24.6 * a.massa) / (a.massa + b.massa);
    const andou = distancia(onde(parado), antes);
    console.log(`${a.id} em ${b.id}: o parado chegou a ${maior.toFixed(1)} km/h (conta ${juntos.toFixed(1)}) e andou ${andou.toFixed(2)} m; empurrão ${conta.toFixed(0)} N.s; `);
    expect(maior).toBeGreaterThan(juntos * 0.85);
    expect(maior).toBeLessThan(juntos * 1.1);
    expect(conta).toBeGreaterThan(((juntos / 3.6) * b.massa) * 0.8);
    expect(conta).toBeLessThan(((juntos / 3.6) * b.massa) * 1.25);
    expect(andou).toBeGreaterThan(0.5);
    expect(andou).toBeLessThan(8);
    p.sossegar();
    p.fim();
  });

  it('a pancada aparece inteira, caia onde cair no passo em que os dois se tocam', async () => {
    const J = await jolt();
    // a 25 km/h um passo são 3 cm: a folga varre esse tanto, e com ela os 5 mm em que o Jolt freia antes de encostar
    for (let folga = 0.5; folga < 0.53; folga += 0.002) {
      const p = new Patio(J);
      const [bate] = [p.por(hatch91, 0, 0), p.por(hatch91, 0, fila(hatch91, hatch91, folga))];
      p.sossegar();
      p.lancar(bate, 25);
      let primeira = 0;
      p.rodar(0.3, () => void (primeira ||= p.mundo.impactos[0]?.velocidade ?? 0));
      expect(primeira * 3.6, `folga de ${folga.toFixed(3)} m`).toBeGreaterThan(23);
      p.fim();
    }
  });

  it('empurrão devagar vence o atrito aos poucos', async () => {
    const J = await jolt();
    const p = new Patio(J);
    const [empurra, parado] = [p.por(lumiar4, 0, 0), p.por(hatch91, 0, fila(lumiar4, hatch91, 0.05), 0, { freioMao: 1, marcha: 'N' })];
    p.sossegar();
    const antes = onde(parado);
    empurra.carro.ocupado = true;
    empurra.carro.acordar();
    const andou: number[] = [];
    for (const acelerador of [0.15, 0.3, 0.6, 1]) {
      empurra.carro.pedais = { marcha: '1', acelerador, freio: 0, freioMao: 0, volante: 0 };
      p.rodar(1.5);
      andou.push(distancia(onde(parado), antes));
    }
    console.log('empurrando com mais e mais pé, o parado andou', andou.map((a) => `${a.toFixed(2)} m`).join(' / '));
    expect(andou[0]!).toBeLessThan(0.05);
    expect(andou[3]!).toBeGreaterThan(0.5);
    expect(parado.carro.pedais.freioMao).toBe(1);
    p.fim();
  });

  it('na ladeira, pancada forte solta o freio de mão e ele desce até bater em algo', async () => {
    const J = await jolt();
    const muro: Objeto = { nome: 'muro', forma: { tipo: 'caixa', meia: [6, 3, 0.2] }, pos: [0, -4, -20], rot: [0, 0, 0, 1] };
    const p = new Patio(J, 0.2, [muro]);
    // o que bate vem descendo de cima e fica atravessado
    const parado = p.por(hatch91, 0, 0, 0, { freioMao: 1, marcha: 'N', cabo: 3 });
    const bate = p.por(lumiar4, 0, 6, Math.PI);
    p.sossegar();
    let soltou = 0;
    p.frota.aoSoltarFreio = (c) => (soltou += Number(c === parado));
    p.lancar(bate, 25);
    let maior = 0;
    p.rodar(12, () => (maior = Math.max(maior, -velocidade(parado))));
    console.log(`desceu ${distancia(onde(parado), [0, 0, 0]).toFixed(1)} m, até ${maior.toFixed(0)} km/h, e parou encostado em z ${onde(parado)[2].toFixed(1)}`);
    expect(soltou).toBe(1);
    expect(parado.carro.pedais.freioMao).toBe(0);
    expect(onde(parado)[2]).toBeLessThan(-15);
    expect(onde(parado)[2]).toBeGreaterThan(-20);
    expect(Math.abs(velocidade(parado))).toBeLessThan(0.2);
    p.fim();
  });

  it('bater num carro empurra o do lado, e a pancada fica marcada na lataria dos três', async () => {
    const J = await jolt();
    const p = new Patio(J);
    const passo = fila(hatch91, hatch91, 0.15);
    const [a, b, c] = [p.por(hatch91, 0, 0), p.por(hatch91, 0, passo + 0.4), p.por(hatch91, 0, 2 * passo + 0.4)];
    p.sossegar();
    const antes = onde(c);
    p.lancar(a, 25);
    p.rodar(4);
    expect(distancia(onde(c), antes)).toBeGreaterThan(0.1);
    expect([a, b, c].map((x) => x.batidas.length > 0)).toEqual([true, true, true]);
    const [naFrente, atras] = [a.batidas[0]!, b.batidas[0]!];
    console.log('batida', JSON.stringify(naFrente, (_, v) => (typeof v === 'number' ? Number(v.toFixed(2)) : v)));
    expect(naFrente.onde[2]).toBeCloseTo(hatch91.entreEixos / 2 + hatch91.balancoDianteiro, 1);
    expect(naFrente.direcao[2]).toBeLessThan(-0.9);
    expect(atras.onde[2]).toBeLessThan(0);
    expect(naFrente.velocidade * 3.6).toBeGreaterThan(20);
    p.fim();
  });
});

/** Quanto o carro pulou de um passo para o outro: lugar, giro e rodas. */
function salto(a: FotoCarro, b: FotoCarro): number {
  // quem está virado para trás passa de pi a -pi sem ter girado nada
  const rumo = rumoDe(a.rot) - rumoDe(b.rot);
  const giro = Math.abs(Math.atan2(Math.sin(rumo), Math.cos(rumo))) * 2;
  return Math.max(distancia(a.pos, b.pos), giro, ...a.rodas.map((r, i) => Math.abs(r.subida - b.rodas[i]!.subida)));
}

describe('assumir e largar', () => {
  it('dez carros seguidos, sem salto maior que 1 cm e sem recomeçar a missão', async () => {
    const p = novaPartida(await jolt(), lumiar4);
    p.avancar(DT, () => NADA);
    const { carros } = p.frota;
    // todos os do mapa e mais o da missão
    expect(carros.length).toBe(p.palco.soltos.filter((o) => o.forma.tipo === 'carro').length + 1);
    let maior = 0;
    let deriva = 0;
    const tempo = () => p.tempo;
    // anda um pouco para a missão estar valendo
    for (let t = 0; t < 1; t += DT) p.avancar(DT, () => ({ ...NADA, frente: t > 0.05 ? 0.3 : 0 }));
    for (let t = 0; t < 2; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    const [vaga, corrido] = [p.missao.vaga, tempo()];
    for (let k = 1; k <= 10; k++) {
      const quem = carros[(k * 7) % carros.length]!;
      const saiu = p.dele;
      const [antes, dela] = [p.foto(quem), p.foto(saiu)];
      const { volante, freioMao } = p.assumir(quem);
      expect(p.carro).toBe(quem.carro);
      let ultima = antes;
      let daOutra = dela;
      for (let t = 0; t < 0.8; t += DT) {
        p.avancar(DT, () => ({ ...NADA, volante, freioMao }));
        maior = Math.max(maior, salto(ultima, p.foto()), salto(daOutra, p.foto(saiu)));
        [ultima, daOutra] = [p.foto(), p.foto(saiu)];
      }
      deriva = Math.max(deriva, salto(antes, p.foto()), salto(dela, p.foto(saiu)));
      expect(saiu.carro.ocupado).toBe(false);
    }
    console.log(`maior salto entre dois passos: ${(maior * 1000).toFixed(3)} mm; maior deriva em 0,8 s: ${(deriva * 1000).toFixed(2)} mm`);
    expect(maior).toBeLessThan(0.001);
    expect(deriva).toBeLessThan(0.01);
    expect(p.missao.vaga).toBe(vaga);
    expect(tempo()).toBeGreaterThan(corrido + 7);
    expect([p.toques, p.resultado]).toEqual([0, null]);
    p.destruir();
  });

  it('o largado fica com marcha, freio de mão, volante e pressão; quem volta acha tudo igual', async () => {
    const p = novaPartida(await jolt(), lumiar4);
    const meu = p.dele;
    p.carro.pressao = [20, 32, 32, 32];
    for (let t = 0; t < 2; t += DT) p.avancar(DT, () => ({ ...NADA, volante: 0.6, freioMao: 1 }));
    const como = p.foto();
    p.largar();
    expect([p.dirigindo, p.naMissao]).toEqual([false, false]);
    // a pé, os comandos não mexem no carro
    for (let t = 0; t < 2; t += DT) p.avancar(DT, () => ({ ...NADA, frente: 1, volante: -1 }));
    expect(meu.carro.dormindo).toBe(true);
    expect(salto(como, p.foto(meu))).toBeLessThan(0.002);
    expect(p.foto(meu).rodas[0].esterco).toBeCloseTo(como.rodas[0].esterco, 3);
    p.assumir(p.frota.carros[0]!);
    for (let t = 0; t < 0.5; t += DT) p.avancar(DT, () => NADA);
    expect(p.assumir(meu)).toEqual({ volante: 0.6, freioMao: 1 });
    expect(p.carro.pressao[0]).toBe(20);
    expect(p.naMissao).toBe(true);
    p.destruir();
  });

  it('dirigir o carro dos outros funciona, e a vaga só vale com o carro da missão', async () => {
    const p = novaPartida(await jolt(), lumiar4);
    // o prata do outro lado da rua, que tem espaço para sair
    const outro = p.frota.carros[4]!;
    p.assumir(outro);
    const antes = outro.objeto.pos;
    for (let t = 0; t < 3; t += DT) p.avancar(DT, () => ({ ...NADA, frente: t > 0.05 ? 0.5 : 0, volante: 0.35 }));
    expect(distancia(antes, outro.objeto.pos)).toBeGreaterThan(1.5);
    expect(p.obstaculos).toContain(p.daMissao.objeto);
    expect(p.obstaculos).not.toContain(outro.objeto);
    const v = p.missao.vaga;
    p.carro.colocar([(v.x0 + v.x1) / 2, 0, (v.z0 + v.z1) / 2], [0, 0, 0, 1]);
    for (let t = 0; t < 2; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    expect(p.resultado).toBeNull();
    // recomeçar devolve cada um ao seu lugar e o jogador ao carro da missão
    p.comecar(0);
    expect(p.dele).toBe(p.daMissao);
    expect(distancia(outro.objeto.pos, antes)).toBeLessThan(1e-6);
    expect(p.frota.acordados).toEqual([p.daMissao]);
    p.destruir();
  });

  it('diz de que lado dá para abrir a porta', async () => {
    const p = novaPartida(await jolt(), hatch91);
    const livre = p.portas();
    expect([livre.E.livre, livre.D.livre]).toEqual([true, true]);
    // encosta o lado direito no carro bege, pela rua: do outro lado há calçada, com orelhão
    const { pos, rot } = p.frota.carros[0]!.objeto;
    p.carro.colocar([pos[0] + hatch91.largura + 0.3, pos[1], pos[2]], rot);
    p.avancar(DT, () => NADA);
    const presa = p.portas();
    console.log('portas', JSON.stringify(presa));
    expect([presa.E.livre, presa.D.livre]).toEqual([true, false]);
    expect(presa.D.folga).toBeCloseTo(0.3, 1);
    expect(p.portas(p.frota.carros[0]!).E.livre).toBe(false);
    p.destruir();
  });
});
