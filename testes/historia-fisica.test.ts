import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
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
    expect(parados.assumir('doutor', null)).not.toBeNull();
    mundo.saltou();
    mundo.calibrar();
    expect(parados.aoVolante).toBe('doutor');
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
});
