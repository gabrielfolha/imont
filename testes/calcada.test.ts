import { beforeAll, describe, expect, it } from 'vitest';
import type { FichaCarro } from '../src/carros';
import { ficha as onibus } from '../src/carros/onibus/ficha';
import type { Jolt } from '../src/fisica/jolt';
import { type Quat, type V3, girar } from '../src/fisica/matematica';
import { catalogo } from '../src/garagem/catalogo';
import { DT, Ensaio, jolt, malha } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

const GRAUS = 180 / Math.PI;
const frota: FichaCarro[] = [...catalogo.map((c) => c.ficha), onibus];
const ids = frota.map((f) => [f.id, f] as const);

/** Rua de um lado e calçada do outro, com a guia em z = 0 no perfil da cidade. */
const rua = (altura: number, meio: number) => {
  const perfil = (_x: number, z: number) => (z <= 0 ? 0 : z >= 0.024 ? altura : z >= 0.012 ? altura - 0.012 + z - 0.012 : ((altura - 0.012) * z) / 0.012);
  return malha(perfil, [-meio, 0, meio], [-40, -6, -1, 0, 0.012, 0.024, 1, 40]);
};
const virado = (rumo: number): Quat => [0, Math.sin(rumo / 2), 0, Math.cos(rumo / 2)];
const inclinacao = (e: Ensaio): number => Math.abs(Math.asin(girar(e.carro.foto().rot, [1, 0, 0])[1])) * GRAUS;

/** Sobe a guia no D, com o pé procurando `kmh`. `angulo` é o da frente do carro com a linha da guia. */
function subir(ficha: FichaCarro, altura: number, angulo: number, kmh: number) {
  // rumo 0 olha para +Z, de frente para a guia
  const rumo = ((90 - angulo) * Math.PI) / 180;
  const longe = ficha.entreEixos / 2 + 1.2;
  const pos: V3 = [-Math.sin(rumo) * longe, 0.02, -Math.cos(rumo) * longe - (ficha.largura / 2) * Math.sin(rumo)];
  const e = new Ensaio(J, rua(altura, 60), [], pos, virado(rumo), ficha);
  e.carro.pisoEm = (_x, z) => (z > 0.02 ? 'calcada' : 'asfaltoGasto');
  e.rodar(1, { marcha: 'P' });
  let [pe, maior, tranco, antes, segundos, raspou] = [0, 0, 0, 0, 0, 0];
  const v = kmh / 3.6;
  const emCima = () => e.carro.foto().rodas.every((r) => {
    const { pos: p, rot } = e.carro.foto();
    return p[2] + girar(rot, r.centro)[2] > 0.15;
  });
  while (!emCima() && segundos < 14) {
    const agora = e.carro.velocidade;
    // empacou, pisa mais; embalou, alivia
    pe = Math.max(0, Math.min(1, pe + (v - agora) * DT * 0.9));
    if (agora > 1.6 * v) pe = 0;
    maior = Math.max(maior, pe);
    e.rodar(DT, { marcha: 'D', acelerador: pe, freio: agora > 2 * v ? 0.2 : 0 });
    const y = e.carro.corpo.GetLinearVelocity().GetY();
    tranco = Math.max(tranco, Math.abs(y - antes) / DT);
    antes = y;
    raspou += Number(e.mundo.raspoes.length > 0);
    segundos += DT;
  }
  const subiu = emCima();
  e.fim();
  return { subiu, segundos, pe: maior, tranco: tranco / 9.81, raspou: raspou * DT };
}

/** Solto no N, de frente ou de lado para a guia: quantas rodas chegam em cima e com que velocidade, em km/h. */
function embalar(ficha: FichaCarro, altura: number, angulo: number, kmh: number) {
  const rumo = ((90 - angulo) * Math.PI) / 180;
  const longe = ficha.entreEixos / 2 + 1.2;
  const e = new Ensaio(J, rua(altura, 60), [], [-Math.sin(rumo) * longe, 0.02, -Math.cos(rumo) * longe - (ficha.largura / 2) * Math.sin(rumo)], virado(rumo), ficha);
  e.carro.pisoEm = (_x, z) => (z > 0.02 ? 'calcada' : 'asfaltoGasto');
  e.rodar(1, { marcha: 'P' });
  const v = kmh / 3.6;
  const vel = new J.Vec3(v * Math.sin(rumo), 0, v * Math.cos(rumo));
  e.mundo.corpos.SetLinearVelocity(e.carro.corpo.GetID(), vel);
  J.destroy(vel);
  for (const r of e.carro.rodas) r.omega = v / ficha.raioRoda;
  e.carro.pedais.marcha = 'N';
  const emCima = () => {
    const { pos, rot, rodas } = e.carro.foto();
    return rodas.filter((r) => pos[2] + girar(rot, r.centro)[2] > 0.15).length;
  };
  for (let t = 0; emCima() < 4 && t < 4; t += DT) e.rodar(DT);
  const r = { em: emCima(), sai: e.carro.velocidade * 3.6 };
  e.fim();
  return r;
}

/**
 * Parado com a guia no meio do carro, um eixo na rua e o outro na calçada: sai pisando cada vez mais, para a frente ou
 * de ré. `encostado`, ele antes rola na marcha lenta até a roda parar na guia, e começa dali, sem embalo nenhum.
 */
function sair(ficha: FichaCarro, altura: number, angulo: number, frenteEmCima: boolean, marcha: 'D' | 'R', encostado = false, teto = 1) {
  const rumo = ((90 - angulo + (frenteEmCima ? 0 : 180)) * Math.PI) / 180;
  const e = new Ensaio(J, rua(altura, 60), [], [0, altura + 0.02, 0], virado(rumo), ficha);
  e.carro.pisoEm = (_x, z) => (z > 0.02 ? 'calcada' : 'asfaltoGasto');
  e.rodar(1.5, { marcha: 'P' });
  const emCima = () => {
    const { pos, rot, rodas } = e.carro.foto();
    return rodas.filter((r) => pos[2] + girar(rot, r.centro)[2] > 0).length;
  };
  const comeco = emCima();
  const naGuia = () => e.carro.rodas.some((r) => r.naGuia);
  let quieto = 0;
  // quem tem mais força pode vencer a guia já na marcha lenta
  for (let t = 0; encostado && t < 6 && quieto < 0.4 && emCima() === 2; t += DT) {
    e.rodar(DT, { marcha, acelerador: naGuia() || t < 0.6 ? 0 : 0.08 });
    quieto = naGuia() && Math.abs(e.carro.velocidade) < 0.1 ? quieto + DT : 0;
  }
  let [segundos, raspou, pe] = [0, 0, 0];
  while (emCima() % 4 !== 0 && segundos < 8) {
    pe = Math.min(teto, 0.2 + 0.2 * segundos);
    e.rodar(DT, { marcha, acelerador: pe });
    raspou += Number(e.mundo.raspoes.length > 0) * DT;
    segundos += DT;
  }
  const saiu = emCima() % 4 === 0;
  const rodas = e.carro.rodas.map((r) => `${(r.carga / 1000).toFixed(1)}${r.naGuia ? 'g' : ''}`).join(' ');
  e.fim();
  return { saiu, segundos, pe, raspou, comeco, rodas };
}

/** Raspa a guia do lado de fora, solto em N, chegando nela a `angulo` graus. */
function raspar(ficha: FichaCarro, kmh: number, angulo: number) {
  const a = (angulo * Math.PI) / 180;
  // anda quase para +X, com a guia à direita dele (+Z)
  const rumo = Math.PI / 2 - a;
  const v = kmh / 3.6;
  const bico = (ficha.entreEixos / 2) * Math.sin(a) + (ficha.bitolaDianteira / 2 + ficha.larguraPneu / 2) * Math.cos(a);
  const e = new Ensaio(J, rua(0.13, 400), [], [-300, 0.02, -bico - 0.35], virado(rumo), ficha);
  e.carro.pisoEm = (_x, z) => (z > 0.02 ? 'calcada' : 'asfaltoGasto');
  e.rodar(0.5, { marcha: 'P' });
  const vel = new J.Vec3(v * Math.sin(rumo), 0, v * Math.cos(rumo));
  e.mundo.corpos.SetLinearVelocity(e.carro.corpo.GetID(), vel);
  J.destroy(vel);
  for (const r of e.carro.rodas) r.omega = v / ficha.raioRoda;
  Object.assign(e.carro.pedais, { marcha: 'N' });
  let [inclina, voando, pior, tocou, fundo] = [0, 0, 0, 0, 0];
  e.rodar(3, {}, () => {
    inclina = Math.max(inclina, inclinacao(e));
    const { rodas } = e.carro;
    const lado = (i: number, k: number) => rodas[i]!.carga === 0 && rodas[k]!.carga === 0;
    voando = lado(0, 2) || lado(1, 3) || lado(0, 1) || lado(2, 3) ? voando + DT : 0;
    pior = Math.max(pior, voando);
    tocou += Number(rodas.some((r) => r.naGuia)) * DT;
    const f = e.carro.foto();
    for (const r of f.rodas) fundo = Math.max(fundo, f.pos[2] + girar(f.rot, r.centro)[2] + ficha.larguraPneu / 2);
  });
  const fim = e.carro.velocidade * 3.6;
  const naRua = e.carro.foto().pos[1] < 0.06;
  e.fim();
  return { inclina, voando: pior, tocou, fundo, fim, naRua };
}

describe('calçada', () => {
  it.each(ids.filter(([id]) => id !== 'onibus'))('%s sobe guia de 12 e de 15 cm, de frente e a 30 graus da guia', (id, ficha) => {
    const baixo = ficha.vaoLivre < 0.19;
    for (const altura of [0.12, 0.15]) {
      for (const angulo of [90, 30]) {
        const s = subir(ficha, altura, angulo, baixo ? 7 : 5);
        console.log(`${id.padEnd(12)} guia ${altura * 100} cm a ${angulo} graus: ${s.subiu ? 'subiu' : 'NÃO SUBIU'} em ${s.segundos.toFixed(1)} s, pé até ${(s.pe * 100).toFixed(0)}%, tranco ${s.tranco.toFixed(1)} g, raspou ${s.raspou.toFixed(2)} s`);
        expect(s.subiu).toBe(true);
        expect(s.tranco).toBeLessThan(6);
      }
    }
  });

  it.each(ids.filter(([id]) => id !== 'onibus'))('%s parado com a guia entre os eixos sai de frente e de ré', (id, ficha) => {
    const presos: string[] = [];
    for (const altura of [0.13, 0.15]) {
      for (const angulo of [90, 45]) {
        for (const frenteEmCima of [true, false]) {
          for (const marcha of ['D', 'R'] as const) {
            const s = sair(ficha, altura, angulo, frenteEmCima, marcha);
            const conta = `${id.padEnd(12)} ${ficha.tracao}, guia ${altura * 100} cm a ${angulo} graus, ${frenteEmCima ? 'frente' : 'traseira'} em cima, no ${marcha}: ${s.saiu ? 'saiu' : 'PRESO'} em ${s.segundos.toFixed(1)} s, pé até ${(s.pe * 100).toFixed(0)}%, raspou ${s.raspou.toFixed(2)} s, peso nas rodas ${s.rodas} kN`;
            console.log(conta);
            expect(s.comeco).toBe(2);
            if (!s.saiu) presos.push(conta);
          }
        }
      }
    }
    expect(presos).toEqual([]);
  });

  it.each(ids.filter(([id]) => id !== 'onibus'))('%s com a roda já parada na guia vence sem precisar do pé no fundo', (id, ficha) => {
    const contas: string[] = [];
    const presos: string[] = [];
    for (const altura of [0.13, 0.15]) {
      for (const [frenteEmCima, marcha] of [[true, 'D'], [false, 'R']] as const) {
        const s = sair(ficha, altura, 90, frenteEmCima, marcha, true, 0.8);
        const conta = `${altura * 100} cm no ${marcha}: ${s.saiu ? `saiu em ${s.segundos.toFixed(1)} s com ${(s.pe * 100).toFixed(0)}% do pé` : 'PRESO'}`;
        contas.push(conta);
        if (!s.saiu) presos.push(conta);
      }
    }
    console.log(`${id.padEnd(12)} roda parada na guia: ${contas.join(' | ')}`);
    expect(presos).toEqual([]);
  });

  it.each(ids.filter(([id]) => id !== 'onibus'))('%s embalado a 20 km/h, sem pé, sobe a guia inteiro', (id, ficha) => {
    for (const altura of [0.13, 0.15]) {
      const conta = [90, 45].flatMap((angulo) => [12, 20, 30].map((kmh) => ({ angulo, kmh, ...embalar(ficha, altura, angulo, kmh) })));
      console.log(`${id.padEnd(12)} embalado na guia de ${altura * 100} cm: ${conta.map((c) => `${c.angulo} graus a ${c.kmh}, ${c.em} rodas em cima, a ${c.sai.toFixed(0)} km/h`).join(' | ')}`);
      for (const c of conta) if (c.kmh >= 20) expect(c.em, `${c.angulo} graus a ${c.kmh} km/h`).toBe(4);
    }
  });

  it.each(ids)('%s raspa a guia a 30, 50 e 70 km/h e continua em pé', (id, ficha) => {
    for (const kmh of [30, 50, 70]) {
      for (const angulo of [3, 6, 10]) {
        const r = raspar(ficha, kmh, angulo);
        console.log(`${id.padEnd(12)} raspa a ${kmh} km/h e ${angulo} graus: inclina ${r.inclina.toFixed(1)} graus, duas rodas no ar ${(r.voando * 1000).toFixed(0)} ms, encostou ${r.tocou.toFixed(2)} s, entrou ${(r.fundo * 100).toFixed(0)} cm, sai a ${r.fim.toFixed(0)} km/h${r.naRua ? '' : ', SUBIU'}`);
        expect(r.tocou).toBeGreaterThan(0);
        expect(r.inclina).toBeLessThan(8);
        expect(r.voando).toBeLessThan(0.05);
        expect(r.naRua).toBe(true);
      }
    }
  });
});
