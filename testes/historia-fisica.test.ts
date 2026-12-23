import { beforeAll, describe, expect, it } from 'vitest';
import { hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { capacidadeDe } from '../src/fisica/tanque';
import { cadernoNovo } from '../src/historia/caderno';
import { TOCADAS } from '../src/historia/ensaio';
import { Motor } from '../src/historia/motor';
import { MundoFisico } from '../src/historia/mundo-fisico';
import type { Passeio } from '../src/real/passeio';
import { NADA, jolt } from './apoio';
import { cidadeDaHistoria, missaoDe } from './apoio-historia';
import { type Mao, PilotoDaRua, cidadeQueAnda } from './apoio-rua-fisica';

let J: Jolt;
let rua: Passeio;
let seguir: (x: number, z: number) => void;
const cidade = cidadeDaHistoria();

function piloto(tocada: keyof typeof TOCADAS, mao: Mao): PilotoDaRua {
  let motor: Motor;
  const mundo = new MundoFisico(rua, { aoOlhar: (l) => motor.passo(l) });
  motor = new Motor(cadernoNovo(), cidade, mundo, missaoDe);
  // morando no centro: da casa em que ele começa são quatro quilômetros até o mercado, e a conta ficaria comprida
  const casa = cidade.moradiasPerto(0, 0, 300)[0]!;
  motor.morarEm(casa);
  seguir(casa.x, casa.z);
  expect(rua.colocar(casa.x, casa.z, casa.rumo)).toBe(true);
  // cada missão começa com o carro como ele sai de casa: assentado, sem carga e com gasolina
  mundo.porPeso(0);
  rua.carro.tanque = 0.7 * capacidadeDe(hatch91);
  for (let i = 0; i < 240 * 2; i++) rua.passo({ ...NADA, freioMao: 1 });
  mundo.saltou();
  return new PilotoDaRua(rua, mundo, motor, cidade, TOCADAS[tocada], mao, seguir);
}

beforeAll(async () => {
  J = await jolt();
  ({ rua, seguir } = cidadeQueAnda(J, hatch91));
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
    process.stdout.write(`MEDIDA ${id} ${tocada} ${mao}: ${fim?.id} "${fim?.texto}" saldo ${fim?.saldo}, ${(rua.tempo - de).toFixed(0)} s de jogo em ${(performance.now() - antes).toFixed(0)} ms, ${JSON.stringify(p.pior, duas)}, toques ${p.mundo.toques}, tanque ${rua.carro.tanque.toFixed(1)}, sujeira ${a.sujeira.toFixed(2)}\n${p.trancos.slice(0, 12).map((v) => `  tranco na ${v}\n`).join('')}${fim ? '' : `  LARGOU: ${p.desistiu}\n`}`);
    // com a mão bruta ele pode nem chegar; se chegar, não sai de graça
    if (tocada === 'bruta') return expect(fim?.id ?? 'ficou no caminho').not.toBe('inteiros');
    expect(fim, p.desistiu).not.toBeNull();
    // dirigindo na boa os ovos chegam: um ou outro pode trincar
    if (id === 'ovos-na-sacola' && tocada === 'calma') expect(['inteiros', 'quase']).toContain(fim!.id);
  }, 300_000);
});
