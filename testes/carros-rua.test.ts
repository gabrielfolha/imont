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
describe('o mesmo carro nas duas versões', () => {
  it.each(catalogo)('$id: placa na frente e atrás, no mesmo lugar, na versão inteira e na leve', async ({ id, ficha }) => {
    const m = await carregarCarro(id);
    const { modelo } = montarCarro(m);
    const c = { indice: 0, carro: { ficha, pedais: { volante: 0 }, geometria: { volanteMaximo: 1 } }, identidade: { placa: 'BCD 123F', cor: '#23466b' } } as unknown as CarroDaRua;
    const foto = { pos: [0, 0, 0], rot: [0, 0, 0, 1], rodas: [0, 1, 2, 3].map(() => ({ centro: [0, 0, 0], giro: 0, esterco: 0 })), espelhos: [0, 0] } as never;
    const rua = new CarrosNaRua(() => ({ cor: '#23466b' }));
    rua.atualizar([c], {} as CarroDaRua, () => foto);
    const leve = rua.avulso(c)!;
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
  const andar = () => {
    for (let i = 0; i < 240; i++) p.avancar(1 / 240, () => ({ frente: 0, tras: 0, volante: 0, freioMao: 1, analogico: true, meioPe: false }));
    mover();
  };
  /** Todos os pontos em que o olho repara se alguma coisa mudou de lugar: o centro de cada peça. */
  const lugares = (c: CarroDaRua) => rua.copia(c)!.map((x) => x.lugar.elements.slice());
  const some = (c: CarroDaRua) => rua.copia(c)!.every((x) => x.lugar.getMaxScaleOnAxis() < 1e-6);
  beforeAll(async () => {
    p = novaPartida(await jolt(), lumiar4);
    rua = new CarrosNaRua((c) => (c === p.daMissao ? { cor: '#123456' } : null));
    mover();
  });

  it('cada um onde a física o pôs, com a cor e a placa dele, e o do jogador só com o modelo inteiro', () => {
    expect(rua.avulso(p.dele)!.grupo.visible).toBe(false);
    for (const c of p.frota.carros) {
      if (c === p.dele) continue;
      const pecas = rua.copia(c)!;
      const cores = pecas.flatMap((x) => (x.cor ? [`#${x.cor.getHexString()}`] : []));
      expect(cores.length).toBeGreaterThan(0);
      expect(new Set(cores)).toEqual(new Set([c.identidade.cor]));
      const placas = pecas.filter((x) => x.nome.startsWith('placa '));
      expect(placas.map((x) => x.nome)).toEqual([`placa ${c.identidade.placa}`]);
      expect(new Vector3().setFromMatrixPosition(placas[0]!.lugar).distanceTo(new Vector3(...c.objeto.pos))).toBeLessThan(0.02);
      const [de] = pecas.filter((x) => x.roda === 0);
      const roda = p.foto(c).rodas[0]!.centro;
      const noMundo = new Vector3(...roda).applyQuaternion(new Quaternion(...c.objeto.rot)).add(new Vector3(...c.objeto.pos));
      expect(new Vector3().setFromMatrixPosition(de!.lugar).distanceTo(noMundo)).toBeLessThan(0.2);
      // a mancha de contato fica no chão, e não na lataria que a suspensão levanta
      const contato = new Vector3().setFromMatrixPosition(pecas.find((x) => x.nome === 'contato')!.lugar);
      const [x, y, z] = c.objeto.pos;
      expect(Math.abs(contato.y - p.mundo.alturaAbaixo(x, y + 0.25, z, 1)!)).toBeLessThan(0.05);
    }
  });

  it('na troca, o modelo inteiro aparece no lugar exato do leve, com as rodas como estavam', () => {
    const alvo = p.frota.carros.find((c) => c.carro.ficha === hatch91)!;
    alvo.carro.pedais = { ...alvo.carro.pedais, volante: 0.6 };
    alvo.carro.acordar();
    andar();
    const { modelo } = montarCarro(carros.find((c) => c.ficha === hatch91)!);
    const placa = new Vector3().setFromMatrixPosition(rua.copia(alvo)!.at(-1)!.lugar);
    p.assumir(alvo);
    posicionar(modelo, p.foto(), alvo.carro.pedais.volante * alvo.carro.geometria.volanteMaximo);
    expect(modelo.grupo.position.distanceTo(placa)).toBeLessThan(1e-5);
    expect(modelo.rodas.de.rotation.y).toBeGreaterThan(0.2);
    mover();
    expect(some(alvo)).toBe(true);
    // o que ficou para trás aparece onde foi largado, com a pintura que o jogador escolheu
    const { grupo } = rua.avulso(p.daMissao)!;
    expect(grupo.visible).toBe(true);
    // centésimo de milímetro, como a placa acima: a física guarda metro em precisão simples, e longe da origem 2 milésimos de mm são ruído
    expect(grupo.position.distanceTo(new Vector3(...p.daMissao.objeto.pos))).toBeLessThan(1e-5);
  });

  it('carro parado que ninguém tocou não é mexido na tela', () => {
    const quieto = p.frota.carros.find((c) => c.carro.dormindo && c !== p.daMissao)!;
    const antes = lugares(quieto);
    andar();
    expect(lugares(quieto)).toEqual(antes);
  });

  it('o que chega aparece, e o que vai embora some sem levar os vizinhos', () => {
    const [vizinho] = p.frota.carros.filter((c) => c !== p.dele && c !== p.daMissao);
    const o = vizinho!.objeto;
    const novo = p.chegar({ ...o, pos: [o.pos[0], o.pos[1], o.pos[2] + 9], forma: { ...o.forma, cor: '#abcdef', placa: 'XYZ 987W' } });
    mover();
    expect(rua.copia(novo)!.at(-1)!.nome).toBe('placa XYZ 987W');
    p.aoTirar = (c) => rua.tirar(c);
    p.tirar(novo);
    mover();
    expect(rua.copia(novo)).toBeNull();
    expect(some(vizinho!)).toBe(false);
  });
});
