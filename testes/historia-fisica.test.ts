import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { cadernoNovo } from '../src/historia/caderno';
import { TOCADAS } from '../src/historia/ensaio';
import { Motor } from '../src/historia/motor';
import { MundoFisico } from '../src/historia/mundo-fisico';
import type { Passeio } from '../src/real/passeio';
import { jolt } from './apoio';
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
    process.stdout.write(`MEDIDA ${id} ${tocada} ${mao}: ${fim?.id} "${fim?.texto}" saldo ${fim?.saldo}, ${(rua.tempo - de).toFixed(0)} s de jogo em ${(performance.now() - antes).toFixed(0)} ms, ${JSON.stringify(p.pior, duas)}, toques ${p.mundo.toques}, tanque ${rua.carro.tanque.toFixed(1)}, sujeira ${a.sujeira.toFixed(2)}\n`);
    expect(fim).not.toBeNull();
  });
});
