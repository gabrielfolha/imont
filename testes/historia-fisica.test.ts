import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import { CAMADA, type Jolt } from '../src/fisica/jolt';
import { cadernoNovo } from '../src/historia/caderno';
import { TOCADAS } from '../src/historia/ensaio';
import { Motor } from '../src/historia/motor';
import { CarrosParados } from '../src/historia/carros-parados';
import { MundoFisico } from '../src/historia/mundo-fisico';
import type { Passeio } from '../src/real/passeio';
import { NADA, jolt } from './apoio';
import { cidadeDaHistoria, missaoDe } from './apoio-historia';
import { type Mao, PilotoDaRua, cidadeSolida } from './apoio-rua-fisica';

let J: Jolt;
let rua: Passeio;
const cidade = cidadeDaHistoria();

function piloto(tocada: keyof typeof TOCADAS, mao: Mao): PilotoDaRua {
  let motor: Motor;
  const mundo = new MundoFisico(rua, { aoOlhar: (l) => motor.passo(l) });
  motor = new Motor(cadernoNovo(), cidade, mundo, missaoDe);
  const casa = motor.caderno.casa!;
  expect(rua.colocar(casa.x, casa.z, casa.rumo)).toBe(true);
  mundo.saltou();
  return new PilotoDaRua(rua, mundo, motor, cidade, TOCADAS[tocada], mao);
}

beforeAll(async () => {
  J = await jolt();
  rua = cidadeSolida(J, hatch91);
}, 60_000);

const duas = (_: string, v: unknown) => (typeof v === 'number' ? +v.toFixed(2) : v);

describe('missões na física de verdade', () => {
  it.each([
    ['ovos-na-sacola', 'calma', 'dosada'], ['ovos-na-sacola', 'calma', 'teclado'], ['ovos-na-sacola', 'bruta', 'teclado'],
    ['primeira-corrida', 'calma', 'dosada'], ['bolo-da-marli', 'calma', 'dosada'], ['farinha-no-morro', 'calma', 'dosada'],
  ] as const)('%s com a mão %s no %s', (id, tocada, mao) => {
    const p = piloto(tocada, mao);
    const [antes, de] = [performance.now(), rua.tempo];
    const fim = p.jogar(id, (o) => o.at(-1)!.id);
    const a = p.motor.caderno;
    process.stdout.write(`MEDIDA ${id} ${tocada} ${mao}: ${fim?.id} "${fim?.texto}" saldo ${fim?.saldo}, ${(rua.tempo - de).toFixed(0)} s de jogo em ${(performance.now() - antes).toFixed(0)} ms, ${JSON.stringify(p.pior, duas)}, toques ${p.mundo.toques}, tanque ${a.tanque.toFixed(1)}, sujeira ${a.sujeira.toFixed(2)}\n`);
    expect(fim).not.toBeNull();
  });
});

describe('carros parados', () => {
  it('põe, bate, assume e recolhe', () => {
    const parados = new CarrosParados(rua, () => hatch91);
    let mundo: MundoFisico;
    let vistos = 0;
    mundo = new MundoFisico(rua, { aoOlhar: () => void vistos++, carros: parados });
    const l = cidade.casa();
    rua.colocar(l.x, l.z, l.rumo);
    mundo.saltou();
    const [s, c] = [Math.sin(l.rumo), Math.cos(l.rumo)];
    parados.por('doutor', { dono: 'Doutor', cor: '#23466b' }, { x: l.x + s * 9, z: l.z + c * 9, rumo: l.rumo });
    expect(parados.postos.get('doutor')!.assentado).not.toBeNull();
    expect(parados.perto(l.x + s * 9 + c * 1.6, l.z + c * 9 - s * 1.6, 1.5)).toBe('doutor');
    for (let i = 0; i < 240 * 4 && !mundo.toques; i++) rua.passo({ ...NADA, frente: 0.5 });
    expect(mundo.toques).toBe(1);
    for (let i = 0; i < 240; i++) rua.passo({ ...NADA, freioMao: 1 });
    const antes = rua.carro.foto().pos;
    const massa = () => 1 / rua.carro.corpo.GetMotionProperties().GetInverseMass();
    mundo.porPeso(120);
    expect(massa()).toBeCloseTo(hatch91.massa + 120, 0);
    expect(parados.assumir('doutor', null)).not.toBeNull();
    mundo.saltou();
    mundo.calibrar();
    expect(parados.aoVolante).toBe('doutor');
    // a carga ficou no porta-malas do carro que ele largou
    expect(massa()).toBeCloseTo(hatch91.massa, 0);
    mundo.porPeso(0);
    expect(Math.hypot(parados.meu.x - antes[0], parados.meu.z - antes[2])).toBeLessThan(0.05);
    for (let i = 0; i < 240 * 2; i++) rua.passo({ ...NADA, frente: 0.4 });
    // o corpo novo assentou no chão e anda
    expect(rua.carro.velocidade).toBeGreaterThan(1);
    expect(mundo.ler(1 / 60).carro).toBe('doutor');
    // a missão acabou com ele ao volante: o carro continua, mas não é mais dela
    parados.tirar('doutor');
    expect(parados.onde).toEqual({});
    expect(vistos).toBeGreaterThan(200);
  });

  it('guarda o andar, troca pelo da garagem e volta para onde estava quando o chão some', () => {
    const parados = new CarrosParados(rua, () => hatch91);
    const l = cidade.casa();
    // uma laje três metros acima da rua, como a do estacionamento
    const y = rua.mundo.alturaAbaixo(l.x, 600, l.z, 800)! + 3;
    const laje = rua.mundo.corpoEstatico(new J.BoxShape(new J.Vec3(6, 0.1, 6), 0.05), [l.x, y, l.z], [0, 0, 0, 1], CAMADA.chao, 0.8);
    const anda = (s: number) => {
      for (let i = 0; i < 240 * s; i++) rua.passo({ ...NADA, freioMao: 1 });
    };
    try {
      const embaixo = { x: l.x, y: y - 3, z: l.z, rumo: l.rumo };
      expect(parados.levarMeu(embaixo)).toBe(true);
      anda(1);
      parados.conferir();
      expect(parados.meu.y!).toBeLessThan(y - 1.5);
      expect(parados.levarMeu({ ...embaixo, y: y + 0.2 })).toBe(true);
      anda(1);
      parados.conferir();
      const emCima = parados.meu.y!;
      expect(emCima).toBeGreaterThan(y);
      // caiu num buraco sem fundo: o último chão firme era o de cima
      rua.carro.colocar([l.x + 4000, y, l.z], [0, 0, 0, 1]);
      parados.conferir();
      anda(0.5);
      expect(Math.abs(parados.meu.y! - emCima)).toBeLessThan(0.2);
      expect(Math.abs(parados.meu.x - l.x)).toBeLessThan(0.3);
      // com ele no próprio carro, quem troca é o jogo
      expect(parados.trocarMeu(hatch91)).toBe(false);
    } finally {
      const id = new J.BodyID(laje);
      rua.mundo.corpos.RemoveBody(id);
      rua.mundo.corpos.DestroyBody(id);
      J.destroy(id);
    }
  });
});
