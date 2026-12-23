import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import { ficha as onibus } from '../src/carros/onibus/ficha';
import { catalogo } from '../src/garagem/catalogo';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, girar, limitar, rumoDe } from '../src/fisica/matematica';
import type { Piso } from '../src/fisica/pisos';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { FreioDeMao } from '../src/jogo/freio-mao';
import { Pedais } from '../src/jogo/pedais';
import { VolanteTeclado, jeitoDoVolante } from '../src/jogo/volante';
import { DT, Ensaio, distancia, jolt } from './apoio';

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

const GRAUS = 180 / Math.PI;
const frota: FichaCarro[] = [...catalogo.map((c) => c.ficha), onibus];
const ids = frota.map((f) => [f.id, f] as const);

/** O carro já andando reto no D, assentado, com o pé só segurando a velocidade. */
function embalado(ficha: FichaCarro, kmh: number, { rampa = 0, piso = 'asfalto' as Piso } = {}): Ensaio {
  const e = Ensaio.naLadeira(J, rampa, ficha, 900);
  e.carro.pisoEm = () => piso;
  e.rodar(1, { marcha: 'P' });
  const v = kmh / 3.6;
  const c = Math.hypot(1, rampa);
  const vel = new J.Vec3(0, (v * rampa) / c, v / c);
  e.mundo.corpos.SetLinearVelocity(e.carro.corpo.GetID(), vel);
  J.destroy(vel);
  for (const r of e.carro.rodas) r.omega = v / ficha.raioRoda;
  e.rodar(1.5, { marcha: 'D' }, () => segurar(e, v));
  e.carro.pedais.acelerador = 0;
  return e;
}

/** O pé só no tanto de manter a velocidade. */
const segurar = (e: Ensaio, v: number) => void (e.carro.pedais.acelerador = limitar(0.1 + (v - e.carro.velocidade) * 0.8, 0, 1));

/** Metros da tecla apertada até quase parar, e quanto o carro virou no caminho, em graus. */
function parar(ficha: FichaCarro, kmh: number, com: 'pedal' | 'mao', { rampa = 0, piso = 'asfalto' as Piso, volante = 0 } = {}): { metros: number; virou: number; segundos: number } {
  const e = embalado(ficha, kmh, { rampa, piso });
  // o embalo pode sobrar ou faltar um pouco: a conta volta para a velocidade pedida
  const v0 = e.carro.velocidade;
  const [pe, mao] = [new Pedais(), new FreioDeMao()];
  mao.eletrico = !!ficha.freioEletrico;
  const rumo0 = rumoDe(e.carro.foto().rot);
  let [metros, segundos, virou] = [0, 0, 0];
  let antes: V3 = e.carro.foto().pos;
  // atravessado, o carro ainda anda mesmo sem velocidade para a frente
  while (e.carro.agito > 0.15 && segundos < 20) {
    const v = e.carro.velocidade;
    const { freio } = pe.passo({ acelerador: 0, freio: com === 'pedal' ? 1 : 0 }, false, false, { tempoFreio: 1, meioPe: 0.5 }, DT, v, ficha.assistenteFreio);
    e.rodar(DT, { freio, freioMao: Number(mao.passo(com === 'mao', v, DT)), volante });
    const agora = e.carro.foto();
    metros += distancia(antes, agora.pos);
    antes = agora.pos;
    segundos += DT;
    const d = rumoDe(agora.rot) - rumo0;
    virou = Math.max(virou, Math.abs(Math.atan2(Math.sin(d), Math.cos(d))) * GRAUS);
  }
  e.fim();
  return { metros: metros * (kmh / 3.6 / v0) ** 2, virou, segundos };
}

/** Metros de 60 a 0 com o pé no fundo, do que cada tipo de carro faz em teste de revista. */
const PEDAL: Record<string, readonly [number, number]> = {
  sterna: [12.5, 13.5], 'lumiar-s5': [13.4, 14.5], vertice: [13.4, 14.5], norte: [13.4, 14.5], major: [13.9, 15], lumiar4: [13.9, 15], cerrado: [13.9, 15],
  tufao: [15, 16.5], carreto: [15, 17], picolo: [15.5, 17], hatch91: [18, 22], quadradinho: [18, 22], onibus: [20, 27],
};
const tabela: string[] = [];
const cabe = (m: number, [a, b]: readonly [number, number], folga = 0) => {
  expect(m).toBeGreaterThan(a - folga);
  expect(m).toBeLessThan(b + folga);
};

describe('freio de cada carro', () => {
  it.each(ids)('%s: pé no fundo a 60 e a 100, no asfalto bom e no gasto', (id, ficha) => {
    const [bom, gasto, cem] = [parar(ficha, 60, 'pedal'), parar(ficha, 60, 'pedal', { piso: 'asfaltoGasto' }), parar(ficha, 100, 'pedal')];
    tabela.push(`${id.padEnd(12)} pedal 60-0 ${bom.metros.toFixed(1)} m, gasto ${gasto.metros.toFixed(1)} m (+${((gasto.metros / bom.metros - 1) * 100).toFixed(0)}%), 100-0 ${cem.metros.toFixed(1)} m`);
    console.log(tabela.at(-1));
    cabe(bom.metros, PEDAL[id]!);
    expect(gasto.metros).toBeLessThan(bom.metros * 1.15);
    for (const p of [bom, gasto, cem]) expect(p.virou).toBeLessThan(2);
  });

  it.each(ids)('%s: freio de mão a 60, no plano e na descida de 7%', (id, ficha) => {
    const [plano, descida, virando] = [parar(ficha, 60, 'mao'), parar(ficha, 60, 'mao', { rampa: -0.07 }), parar(ficha, 50, 'mao', { volante: 0.15 })];
    tabela.push(`${id.padEnd(12)} mão ${ficha.freioEletrico ? 'botão   ' : 'alavanca'} plano ${plano.metros.toFixed(1)} m em ${plano.segundos.toFixed(1)} s (virou ${plano.virou.toFixed(1)}), descida ${descida.metros.toFixed(1)} m, virando gira ${virando.virou.toFixed(0)} graus`);
    console.log(tabela.at(-1));
    if (ficha.freioEletrico) {
      cabe(plano.metros, [20, 26]);
      expect(plano.virou).toBeLessThan(1);
      expect(descida.metros).toBeLessThan(30);
    } else {
      cabe(plano.metros, id === 'onibus' ? [30, 60] : [35, 45], 1.5);
      expect(descida.metros).toBeLessThan(plano.metros * 1.6);
    }
  });

  it('alavanca puxada na curva: a traseira do carro velho sai; o de botão segue o volante', () => {
    const norte = frota.find((f) => f.id === 'norte')!;
    const [velho, medio, novo] = [hatch91, lumiar4, norte].map((f) => parar(f, 50, 'mao', { volante: 0.15 }).virou) as [number, number, number];
    console.log(`mão puxada a 50 virando: velho gira ${velho.toFixed(0)} graus, alavanca ${medio.toFixed(0)}, botão ${novo.toFixed(0)}`);
    expect(velho).toBeGreaterThan(novo * 1.5);
    expect(medio).toBeGreaterThan(novo * 1.5);
  });

  it('assistente de emergência: em carro novo, acima de 30 km/h, a tecla enche o freio em 0,1 s', () => {
    const cheioEm = (kmh: number, assistente: boolean) => {
      const pe = new Pedais();
      let t = 0;
      while (pe.freio.valor < 1 && t < 3) {
        pe.passo({ acelerador: 0, freio: 1 }, false, false, { tempoFreio: 1, meioPe: 0.5 }, DT, kmh / 3.6, assistente);
        t += DT;
      }
      return t;
    };
    expect(cheioEm(60, true)).toBeLessThan(0.101);
    expect(cheioEm(60, false)).toBeGreaterThan(0.2);
    expect(cheioEm(5, true)).toBeCloseTo(cheioEm(5, false), 6);
  });
});

/** O que o carro faz agora: guinada em rad/s, inclinação em graus (positiva para fora numa curva à esquerda) e escorregão do eixo de trás em graus. */
function agora(e: Ensaio): { x: number; z: number; rumo: number; giro: number; inclina: number; escapa: number } {
  const { ficha, corpo } = e.carro;
  const { pos, rot } = e.carro.foto();
  const w = corpo.GetAngularVelocity().GetY();
  const v = corpo.GetLinearVelocity();
  const [frente, lado] = [girar(rot, [0, 0, 1]), girar(rot, [1, 0, 0])];
  const [vx, vz] = [v.GetX(), v.GetZ()];
  const deLado = vx * lado[0] + vz * lado[2] - w * ficha.entreEixos * ficha.pesoDianteiro;
  return {
    x: pos[0], z: pos[2], rumo: rumoDe(rot) * GRAUS, giro: w, inclina: Math.asin(lado[1]) * GRAUS,
    escapa: Math.abs(Math.atan2(deLado, Math.abs(vx * frente[0] + vz * frente[2]))) * GRAUS,
  };
}

/** Volante abrindo devagar a 70 km/h: o máximo de lado que o pneu dá, em g, e quanto a carroceria inclina a cada g. */
function curvaMaxima(ficha: FichaCarro): { g: number; inclinaPorG: number } {
  const v = 70 / 3.6;
  const e = embalado(ficha, 70);
  const fundo = Math.min(1, (3 * Math.atan((ficha.entreEixos * 9.81) / v ** 2)) / e.carro.geometria.estercoMaximo);
  let [g, media, inclina, porG] = [0, 0, 0, 0];
  for (let t = 0; t < 6; t += DT) {
    segurar(e, v);
    e.rodar(DT, { volante: (fundo * t) / 6 });
    const a = agora(e);
    media += (((e.carro.velocidade * a.giro) / 9.81) - media) * (DT / 0.2);
    inclina += (a.inclina - inclina) * (DT / 0.2);
    if (media > g) [g, porG] = [media, inclina / media];
  }
  e.fim();
  return { g, inclinaPorG: porG };
}

/** Volante virado de uma vez a 70 km/h, para uns 0,4 g: segundos até 90% do giro, e quanto ainda balança 0,8 s depois de endireitar. */
function resposta(ficha: FichaCarro): { demora: number; sobra: number } {
  const v = 70 / 3.6;
  const e = embalado(ficha, 70);
  const volante = Math.atan((ficha.entreEixos * 0.4 * 9.81) / v ** 2) / e.carro.geometria.estercoMaximo;
  const giros: number[] = [];
  e.rodar(2.5, { volante }, () => {
    segurar(e, v);
    giros.push(agora(e).giro);
  });
  const firme = giros.slice(-240).reduce((s, x) => s + x, 0) / 240;
  const deitado = Math.abs(agora(e).inclina);
  e.rodar(0.8, { volante: 0 }, () => segurar(e, v));
  let sobra = 0;
  e.rodar(1.5, {}, () => {
    segurar(e, v);
    sobra = Math.max(sobra, Math.abs(agora(e).inclina));
  });
  e.fim();
  return { demora: giros.findIndex((x) => x >= 0.9 * firme) * DT, sobra: sobra / deitado };
}

/** O desvio que alguém tenta seguir: `lado` metros para a esquerda em `em` metros, 8 m reto e a volta no mesmo tanto. */
interface Caminho {
  lado: number;
  em: number;
}

function caminho({ lado, em }: Caminho, z: number): number {
  const sobe = (d: number) => (1 - Math.cos(Math.PI * limitar(d / em, 0, 1))) / 2;
  return lado * (sobe(z) - sobe(z - em - 8));
}

/**
 * Desvio brusco e volta a 70 km/h, sem pé nenhum, com as teclas como no jogo. Com um caminho, alguém tenta
 * segui-lo; com segundos, a tecla fica esse tempo para a esquerda, o dobro para a direita, de novo para a
 * esquerda, e as mãos saem do volante.
 */
function desviar(ficha: FichaCarro, faz: Caminho | number, piso: Piso = 'asfalto'): { fora: number; escapa: number; torto: number; luz: boolean } {
  const e = embalado(ficha, 70, { piso });
  const maximo = e.carro.geometria.volanteMaximo;
  const mao = new VolanteTeclado(maximo, jeitoDoVolante(ficha));
  const a = { rapidez: AJUSTES_PADRAO.giroVolante, retorno: AJUSTES_PADRAO.voltaVolante };
  const inicio = agora(e);
  const pior = { fora: 0, escapa: 0, torto: 0, luz: false };
  for (let t = 0; t < 5.5; t += DT) {
    const c = agora(e);
    const v = e.carro.velocidade;
    const [x, z, rumo] = [c.x - inicio.x, c.z - inicio.z - 5, c.rumo - inicio.rumo];
    let tecla = 0;
    if (typeof faz === 'number') tecla = t < faz ? 1 : t < 3 * faz ? -1 : t < 4 * faz ? 1 : 0;
    else {
      const longe = Math.max(4, 0.45 * v);
      const deLado = (caminho(faz, z + longe) - x) * Math.cos(rumo / GRAUS) - longe * Math.sin(rumo / GRAUS);
      const quer = (Math.atan((2 * ficha.entreEixos * deLado) / longe ** 2) / e.carro.geometria.estercoMaximo) * maximo;
      const falta = quer - mao.angulo;
      tecla = Math.abs(falta) < 0.1 ? 0 : Math.sign(falta);
      pior.fora = Math.max(pior.fora, Math.abs(x - caminho(faz, z)));
    }
    if (v > 3) {
      pior.escapa = Math.max(pior.escapa, c.escapa);
      pior.torto = Math.max(pior.torto, Math.abs(rumo));
    }
    pior.luz ||= e.carro.estabilidadeAgindo;
    e.rodar(DT, { volante: mao.passo(tecla, v, a, DT) / maximo, acelerador: 0 });
  }
  e.fim();
  return pior;
}

/** Força de lado máxima de cada carro, em g, e quantos graus a carroceria pode inclinar a 0,8 g. */
const LADO: Record<string, readonly [number, number]> = {
  sterna: [0.95, 2], 'lumiar-s5': [0.88, 4], vertice: [0.88, 3.5], lumiar4: [0.84, 5], norte: [0.82, 5], major: [0.8, 5.5], cerrado: [0.78, 6],
  carreto: [0.78, 5.5], picolo: [0.78, 6.5], tufao: [0.74, 6.5], hatch91: [0.74, 8.5], quadradinho: [0.7, 9], onibus: [0.45, 9],
};

describe('curva de cada carro', () => {
  const linhas: string[] = [];
  const visto: Record<string, { g: number; demora: number; sobra: number; fora: number; escapa: number }> = {};
  afterAll(() => console.log(['TABELA', ...tabela, ...linhas].join('\n')));

  it.each(ids)('%s: quanto segura de lado, quanto inclina, quanto demora e o desvio a 70', (id, ficha) => {
    const [curva, r, caminhou, solto] = [curvaMaxima(ficha), resposta(ficha), desviar(ficha, { lado: 3.5, em: 21 }), desviar(ficha, 0.6)];
    visto[id] = { g: curva.g, demora: r.demora, sobra: r.sobra, fora: caminhou.fora, escapa: caminhou.escapa };
    linhas.push(
      `${id.padEnd(12)} de lado ${curva.g.toFixed(2)} g, inclina ${(curva.inclinaPorG * 0.8).toFixed(1)} graus a 0,8 g, responde em ${r.demora.toFixed(2)} s, sobra ${(r.sobra * 100).toFixed(0)}% do balanço`
      + ` | desvio a 70: sai ${caminhou.fora.toFixed(2)} m do caminho, traseira ${caminhou.escapa.toFixed(1)} graus | teclas no fundo: traseira ${solto.escapa.toFixed(1)}, bico ${solto.torto.toFixed(0)} graus${solto.luz ? ', luz acesa' : ''}`,
    );
    console.log(linhas.at(-1));
    const [g, inclina] = LADO[id]!;
    expect(Math.abs(curva.g - g)).toBeLessThan(0.05);
    expect(curva.inclinaPorG * 0.8).toBeLessThan(inclina);
    if (!ficha.estabilidade) expect(solto.luz).toBe(false);
    else {
      expect(caminhou.fora).toBeLessThan(2);
      expect(Math.max(caminhou.escapa, solto.escapa)).toBeLessThan(8);
      expect(r.sobra).toBeLessThan(0.1);
    }
  });

  it('os carros são diferentes: no desvio o novo segue e o velho alarga ou roda; ele demora mais e balança depois', () => {
    const [novos, velhos] = [['sterna', 'vertice', 'lumiar-s5', 'norte', 'major'], ['hatch91', 'quadradinho']].map((l) => l.map((id) => visto[id]!)) as [typeof visto[string][], typeof visto[string][]];
    expect(Math.max(...novos.map((c) => c.fora))).toBeLessThan(0.8);
    expect(Math.min(...velhos.map((c) => c.fora))).toBeGreaterThan(1.6);
    expect(Math.min(...velhos.map((c) => c.escapa))).toBeGreaterThan(1.5 * Math.max(...novos.map((c) => c.escapa)));
    expect(Math.min(...velhos.map((c) => c.demora))).toBeGreaterThan(1.3 * Math.max(...novos.map((c) => c.demora)));
    expect(Math.min(...velhos.map((c) => c.sobra))).toBeGreaterThan(Math.max(...novos.map((c) => c.sobra)));
  });
});
