import { type Mesh, type MeshPhysicalMaterial, type MeshStandardMaterial, Quaternion, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import { type ModeloCarro, carros, hatch91, lumiar4 } from '../src/carros';
import { CarrosNaRua } from '../src/cenario/carros';
import type { CarroDaRua } from '../src/fisica/frota';
import { carregarCarro, catalogo } from '../src/garagem/catalogo';
import { montarCarro, vestir } from '../src/garagem/modelos';
import { posicionar } from '../src/tela/carro';
import { jolt, novaPartida } from './apoio';

const malha = (m: ModeloCarro, nome: string) => m.grupo.getObjectByName(nome) as Mesh | undefined;
const tinta = (m: ModeloCarro) => {
  const { color, metalness, clearcoat, roughness } = malha(m, 'pintura')!.material as MeshPhysicalMaterial;
  return [color.getHexString(), metalness, clearcoat, roughness];
};
const placa = (m: ModeloCarro) => (malha(m, 'placa')!.material as MeshStandardMaterial).name;
/** Meio de cada placa no espaço do carro: a da frente e a de trás. */
function ondeEstaoAsPlacas(m: ModeloCarro): Vector3[] {
  const { index, attributes: { position } } = malha(m, 'placa')!.geometry;
  const lados = [[], []] as [Vector3[], Vector3[]];
  for (let i = 0; i < index!.count; i++) {
    const p = new Vector3().fromBufferAttribute(position!, index!.getX(i));
    lados[p.z > 0 ? 0 : 1].push(p);
  }
  return lados.map((l) => l.reduce((s, p) => s.add(p), new Vector3()).divideScalar(l.length));
}
const pose = ({ grupo, rodas }: ModeloCarro) => {
  grupo.updateMatrixWorld(true);
  return [grupo, rodas.de, rodas.dd, rodas.te, rodas.td].flatMap((o) => [...o.getWorldPosition(new Vector3()).toArray(), ...o.getWorldQuaternion(new Quaternion()).toArray()]);
};

describe('o mesmo carro nas duas versões', () => {
  it.each(catalogo)('$id: placa na frente e atrás, no mesmo lugar, na versão inteira e na leve', async ({ id, ficha }) => {
    const m = await carregarCarro(id);
    const { modelo } = montarCarro(m);
    const c = { indice: 0, carro: { ficha, pedais: { volante: 0 }, geometria: { volanteMaximo: 1 } }, identidade: { placa: 'BCD 123F', cor: '#23466b' } } as unknown as CarroDaRua;
    const foto = { pos: [0, 0, 0], rot: [0, 0, 0, 1], rodas: [0, 1, 2, 3].map(() => ({ centro: [0, 0, 0], giro: 0, esterco: 0 })) } as never;
    const rua = new CarrosNaRua(() => ({ cor: '#23466b' }));
    rua.atualizar([c], {} as CarroDaRua, () => foto);
    const leve = rua.de(c)!;
    vestir(montarCarro(m), { cor: '#23466b' });
    modelo.definirPlaca!('BCD 123F');
    expect(tinta(leve)).toEqual(tinta(modelo));
    expect([placa(leve), placa(modelo)]).toEqual(['placa BCD 123F', 'placa BCD 123F']);
    const [a, b] = [ondeEstaoAsPlacas(leve), ondeEstaoAsPlacas(modelo)];
    expect(a[0]!.z).toBeGreaterThan(1);
    expect(a[1]!.z).toBeLessThan(-1);
    a.forEach((p, i) => expect(p.distanceTo(b[i]!)).toBeLessThan(0.01));
    // o que sobrou no atlas dos mostradores não mostra mais a placa de demonstração
    expect(malha(modelo, 'placas')!.geometry.index!.count).toBeGreaterThan(0);
  });
});

describe('carros sem ninguém na tela', () => {
  let p: ReturnType<typeof novaPartida>;
  let rua: CarrosNaRua;
  const mover = () => rua.atualizar(p.frota.carros, p.dele, (c) => p.foto(c));
  beforeAll(async () => {
    p = novaPartida(await jolt(), lumiar4);
    rua = new CarrosNaRua((c) => ({ cor: c.identidade.cor }));
    mover();
  });

  it('cada um onde a física o pôs, e o do jogador só com o modelo inteiro', () => {
    for (const c of p.frota.carros) {
      const m = rua.de(c);
      if (c === p.dele) {
        expect(m).toBeUndefined();
        continue;
      }
      expect(m!.grupo.visible).toBe(true);
      expect(m!.grupo.position.distanceTo(new Vector3(...c.objeto.pos))).toBeLessThan(1e-9);
      expect(placa(m!)).toBe(`placa ${c.identidade.placa}`);
    }
  });

  it('na troca, o modelo inteiro aparece no lugar exato do leve, com as rodas como estavam', () => {
    const alvo = p.frota.carros.find((c) => c.carro.ficha === hatch91)!;
    alvo.carro.pedais = { ...alvo.carro.pedais, volante: 0.6 };
    alvo.carro.acordar();
    for (let i = 0; i < 240; i++) p.avancar(1 / 240, () => ({ frente: 0, tras: 0, volante: 0, freioMao: 1, analogico: true, meioPe: false }));
    mover();
    const antes = pose(rua.de(alvo)!);
    p.assumir(alvo);
    const { modelo } = montarCarro(carros.find((c) => c.ficha === hatch91)!);
    posicionar(modelo, p.foto(), alvo.carro.pedais.volante * alvo.carro.geometria.volanteMaximo);
    pose(modelo).forEach((v, i) => expect(v).toBeCloseTo(antes[i]!, 5));
    expect(modelo.rodas.de.rotation.y).toBeGreaterThan(0.2);
    mover();
    expect(rua.de(alvo)!.grupo.visible).toBe(false);
    // o que ficou para trás aparece onde foi largado
    const largado = rua.de(p.daMissao)!;
    expect(largado.grupo.visible).toBe(true);
    expect(largado.grupo.position.distanceTo(new Vector3(...p.daMissao.objeto.pos))).toBeLessThan(1e-6);
  });

  it('carro parado que ninguém tocou não é mexido na tela', () => {
    const quieto = p.frota.carros.find((c) => c.carro.dormindo)!;
    const m = rua.de(quieto)!;
    m.grupo.position.x += 5;
    mover();
    expect(m.grupo.position.x).toBeCloseTo(quieto.objeto.pos[0] + 5, 6);
  });
});
