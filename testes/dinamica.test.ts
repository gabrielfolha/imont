import { beforeAll, describe, expect, it } from 'vitest';
import { type FichaCarro, hatch91, lumiar4 } from '../src/carros';
import { ficha as onibus } from '../src/carros/onibus/ficha';
import { catalogo } from '../src/garagem/catalogo';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, rumoDe } from '../src/fisica/matematica';
import type { Piso } from '../src/fisica/pisos';
import { FreioDeMao } from '../src/jogo/freio-mao';
import { Pedais } from '../src/jogo/pedais';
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
  e.rodar(1.5, { marcha: 'D' }, () => void (e.carro.pedais.acelerador = Math.max(0, Math.min(1, 0.1 + (v - e.carro.velocidade) * 0.8))));
  e.carro.pedais.acelerador = 0;
  return e;
}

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

/** Metros de 60 a 0 com o pé no fundo, da ficha de cada tipo de carro. */
const PEDAL: Record<string, readonly [number, number]> = {
  sterna: [13, 13.5], 'lumiar-s5': [14, 14.5], vertice: [14, 14.5], norte: [14, 14.5], major: [14.5, 15], lumiar4: [14.5, 15], cerrado: [14.5, 15],
  tufao: [15.5, 16.5], carreto: [16, 17], picolo: [16, 17], hatch91: [19, 22], quadradinho: [19, 22], onibus: [20, 27],
};
const tabela: string[] = [];
const cabe = (m: number, [a, b]: readonly [number, number], folga = 0.25) => {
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
      cabe(plano.metros, id === 'onibus' ? [30, 60] : [35, 45], 1);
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
