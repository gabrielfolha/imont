import { beforeEach, describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import { CAMADA, type Jolt } from '../src/fisica/jolt';
import { CarrosParados } from '../src/historia/carros-parados';
import { MundoFisico } from '../src/historia/mundo-fisico';
import type { Leitura } from '../src/historia/tipos';
import type { Passeio } from '../src/real/passeio';
import { NADA, jolt } from './apoio';
import { cidadeDaHistoria } from './apoio-historia';
import { cidadeSolida } from './apoio-rua-fisica';

const casa = cidadeDaHistoria().casa();
const [s, c] = [Math.sin(casa.rumo), Math.cos(casa.rumo)];
/** Tantos metros à frente do carro dele, na mesma guia. */
const adiante = (m: number) => ({ x: casa.x + s * m, z: casa.z + c * m, rumo: casa.rumo });
const DOUTOR = { dono: 'Doutor', cor: '#23466b' };

let J: Jolt;
let rua: Passeio;
let parados: CarrosParados;
let mundo: MundoFisico;
let ultima: Leitura;

const anda = (segundos: number, comando = {}) => {
  for (let i = 0; i < 240 * segundos; i++) rua.passo({ ...NADA, ...comando });
};
const doDoutor = () => rua.frota.carros.find((x) => x.identidade.dono.id === 'historia-doutor') ?? null;

beforeEach(async () => {
  J ??= await jolt();
  rua ??= cidadeSolida(J, hatch91, casa);
  for (const x of [...rua.frota.carros]) if (x.identidade.dono.id !== 'jogador') rua.tirar(x);
  parados = new CarrosParados(rua, (id) => (id === 'lumiar4' ? lumiar4 : hatch91));
  mundo = new MundoFisico(rua, { aoOlhar: (l) => (ultima = l), carros: parados });
  if (!rua.dirigindo) rua.assumir();
  expect(rua.colocar(casa.x, casa.z, casa.rumo)).toBe(true);
  mundo.saltou();
  mundo.porPeso(0);
  anda(0.5, { freioMao: 1 });
}, 60_000);

describe('os carros da história na frota da rua', () => {
  it('bate no da missão, que sai do lugar, desce e fica com ele', () => {
    parados.por('doutor', DOUTOR, adiante(9));
    const outro = doDoutor()!;
    expect(outro.carro.pedais.freioMao).toBe(1);
    expect(rua.frota.perto(adiante(9).x + c * 1.6, adiante(9).z - s * 1.6, 1.5)).toBe(outro);
    expect(parados.donoDe(outro)).toBe('Doutor');
    expect(parados.carro('doutor')).toBe(outro);
    expect(parados.donoDe(parados.carro('meu')!)).toBe('o seu');
    for (let i = 0; i < 240 * 6 && !mundo.toques; i++) rua.passo({ ...NADA, frente: 0.9 });
    expect(mundo.toques).toBe(1);
    anda(1.5, { freioMao: 1, tras: 1 });
    expect(rua.andou(outro)).toBeGreaterThan(0.02);
    expect(outro.batidas.length).toBeGreaterThan(0);
    const meuFica = parados.meu;

    const massa = () => 1 / rua.carro.corpo.GetMotionProperties().GetInverseMass();
    mundo.porPeso(120);
    expect(massa()).toBeCloseTo(hatch91.massa + 120, 0);
    rua.largar();
    expect(ultima.carro).toBe('meu');
    rua.escolher(outro);
    mundo.saltou();
    mundo.pesar();
    expect(parados.aoVolante).toBe('doutor');
    // a carga ficou no porta-malas do carro que ele largou
    expect(massa()).toBeCloseTo(hatch91.massa, 0);
    expect(rua.assumir().freioMao).toBe(outro.carro.pedais.freioMao);
    anda(2.5, { frente: 0.7 });
    // anda, e o dele ficou onde estava
    expect(Math.abs(rua.carro.velocidade)).toBeGreaterThan(0.5);
    expect(ultima.carro).toBe('doutor');
    expect(Math.hypot(parados.meu.x - meuFica.x, parados.meu.z - meuFica.z)).toBeLessThan(0.3);

    // a missão acabou com ele ao volante: o carro continua, mas não é mais dela
    parados.tirar('doutor');
    expect(parados.onde).toEqual({});
    expect(doDoutor()).toBe(outro);
    rua.largar();
    rua.escolher(rua.frota.carros.find((x) => x.identidade.dono.id === 'jogador')!);
  });

  it('longe do jogador o carro vira dado e volta igual, com a mesma placa', () => {
    parados.por('doutor', DOUTOR, adiante(9));
    anda(1, { freioMao: 1 });
    const antes = doDoutor()!;
    const { placa } = antes.identidade;
    antes.batidas.push({ onde: [0, 0.5, 2], direcao: [0, 0, -1], velocidade: 2, impulso: 900, energia: 800, vezes: 1 });
    const pos = [...antes.objeto.pos];
    // os dois ficam para trás: o jogador saiu num carro da rua
    rua.largar();
    const daRua = rua.chegar({ nome: 'carro', forma: { tipo: 'carro', ficha: lumiar4, cor: '#445566' }, pos: [adiante(-14).x, pos[1]! + 0.1, adiante(-14).z], rot: antes.objeto.rot });
    rua.escolher(daRua);
    expect(parados.aoVolante).toBe('outro');
    const { meu } = parados;
    const longe = { x: casa.x + 200, z: casa.z };
    parados.jogador = () => longe;
    parados.conferir();
    expect(rua.frota.carros.length).toBe(1);
    expect(rua.frota.carros[0]).toBe(daRua);
    expect(parados.onde.doutor!.x).toBeCloseTo(pos[0]!, 3);
    expect(parados.meu.x).toBeCloseTo(meu.x, 6);
    longe.x = casa.x + 20;
    parados.conferir();
    const volta = doDoutor()!;
    expect(volta === antes).toBe(false);
    expect(volta.identidade.placa).toBe(placa);
    expect(volta.batidas.length).toBe(1);
    expect(volta.objeto.pos[0]).toBeCloseTo(pos[0]!, 3);
    expect(rua.frota.carros.length).toBe(3);
    // a missão acabou e o jogador foi embora: o carro dela some, o dele não
    parados.tirar('doutor');
    expect(doDoutor()).toBe(volta);
    longe.x = casa.x + 80;
    parados.conferir();
    expect(doDoutor()).toBeNull();
    expect(rua.frota.carros.length).toBe(2);
    rua.escolher(rua.frota.carros.find((x) => x.identidade.dono.id === 'jogador')!);
    expect(parados.aoVolante).toBe('meu');
  });

  it('o carro do jogador tem sempre a mesma placa, também depois de trocado na garagem', () => {
    const minha = () => rua.frota.carros.find((x) => x.identidade.dono.id === 'jogador')!.identidade.placa;
    const placa = 'IMT 2011';
    expect(minha()).toBe(placa);
    rua.trocarCarro(lumiar4);
    expect([minha(), parados.aoVolante]).toEqual([placa, 'meu']);
    // foi longe num carro da rua e voltou: é o mesmo carro
    parados.trocarMeu(hatch91);
    rua.trocarCarro(hatch91);
    expect(minha()).toBe(placa);
  });

  it('com o motor desligado o carro parado dorme no lugar, e quem volta sai andando', () => {
    rua.largar();
    anda(4);
    expect(rua.carro.dormindo).toBe(true);
    expect(rua.foto().pos[0]).toBeCloseTo(casa.x, 0);
    expect(rua.assumir().freioMao).toBe(1);
    anda(2, { frente: 0.6 });
    expect(rua.carro.velocidade).toBeGreaterThan(1);
  });

  it('guarda o andar, troca pelo da garagem e volta para onde estava quando o chão some', () => {
    // uma laje três metros acima da rua, como a do estacionamento
    const y = rua.mundo.alturaAbaixo(casa.x, 600, casa.z, 800)! + 3;
    const laje = rua.mundo.corpoEstatico(new J.BoxShape(new J.Vec3(6, 0.1, 6), 0.05), [casa.x, y, casa.z], [0, 0, 0, 1], CAMADA.chao, 0.8);
    try {
      const embaixo = { x: casa.x, y: y - 3, z: casa.z, rumo: casa.rumo };
      expect(parados.levarMeu(embaixo)).toBe(true);
      anda(1, { freioMao: 1 });
      parados.conferir();
      expect(parados.meu.y!).toBeLessThan(y - 1.5);
      expect(parados.levarMeu({ ...embaixo, y: y + 0.2 })).toBe(true);
      anda(1, { freioMao: 1 });
      parados.conferir();
      const emCima = parados.meu.y!;
      expect(emCima).toBeGreaterThan(y - 0.3);
      // caiu num buraco sem fundo: o último chão firme era o de cima
      rua.carro.colocar([casa.x + 4000, y, casa.z], [0, 0, 0, 1]);
      anda(0.1);
      parados.conferir();
      anda(0.5, { freioMao: 1 });
      expect(Math.abs(parados.meu.y! - emCima)).toBeLessThan(0.2);
      expect(Math.abs(parados.meu.x - casa.x)).toBeLessThan(0.3);
      // com ele no próprio carro, quem troca é o jogo
      expect(parados.trocarMeu(lumiar4)).toBe(false);
      rua.trocarCarro(lumiar4);
      expect(parados.aoVolante).toBe('meu');
    } finally {
      const id = laje.GetID();
      rua.mundo.corpos.RemoveBody(id);
      rua.mundo.corpos.DestroyBody(id);
      rua.trocarCarro(hatch91);
    }
  });
});
