import { type BufferAttribute, Color, Group, Mesh, MeshStandardMaterial, PerspectiveCamera, PlaneGeometry } from 'three';
import { describe, expect, it } from 'vitest';
import { CaixaDoBloco, cortarBlocos } from '../src/real/caixa-do-bloco';
import { VESTE, montarChao, vestirJuntos } from '../src/real/chao-junto';
import type { Malha, NomeMalha } from '../src/real/malha';
import { ladrilho } from '../src/real/materiais-reais';

const faixa = (nome: NomeMalha, x: number): Malha => ({
  nome, cores: null, indices: new Uint32Array([0, 1, 2]), uvs: new Float32Array([0, 0, 2, 0, 0, 2]),
  posicoes: new Float32Array([x, 0, 0, x, 0, 1, x + 1, 0, 0]), normais: new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]),
});
const materiais = (): Record<NomeMalha, MeshStandardMaterial> => new Proxy({} as Record<NomeMalha, MeshStandardMaterial>, { get: (feitos, n: NomeMalha) => (feitos[n] ??= new MeshStandardMaterial({ color: '#123456' })) });
const numeros = (m: Mesh, nome: string) => [...(m.geometry.attributes[nome] as BufferAttribute).array];

describe('chão de um bloco com menos malhas', () => {
  const nomes: NomeMalha[] = ['asfalto', 'guia', 'sarjeta', 'saia', 'tintaBranca', 'tintaAmarela', 'tampa', 'colisao', 'sobMarco', 'placa'];
  const cruas = nomes.map((n, i) => faixa(n, i * 10));
  const vestes = materiais();
  vestirJuntos(vestes);
  const { todas, juntas } = montarChao(cruas, vestes);

  it('sai uma malha por material, e o que é só da física não aparece', () => {
    expect([...todas.keys()].sort()).toEqual(['asfalto', 'guia', 'placa', 'tintaBranca']);
    expect(juntas).toEqual([todas.get('guia'), todas.get('tintaBranca')]);
  });

  it('cada pedaço continua no lugar, com a cor e o tamanho de foto que tinha', () => {
    const guia = todas.get('guia')!;
    expect([...guia.geometry.index!.array]).toEqual([0, 1, 2, 3, 4, 5, 6, 7, 8]);
    ['guia', 'sarjeta', 'saia'].forEach((n, i) => {
      const { r, g, b } = new Color(VESTE[n as NomeMalha]!.cor);
      expect(numeros(guia, 'position').slice(i * 9, i * 9 + 9)).toEqual([...cruas.find((m) => m.nome === n)!.posicoes]);
      numeros(guia, 'color').slice(i * 9, i * 9 + 3).forEach((c, k) => expect(c).toBeCloseTo([r, g, b][k]!, 5));
      expect(numeros(guia, 'uv')[i * 6 + 2]).toBeCloseTo(2 / ladrilho(n as NomeMalha), 5);
    });
    expect(vestes.guia.color.getHexString()).toBe('ffffff');
    expect(vestes.guia.vertexColors).toBe(true);
  });

  it('a tinta leva no vértice quanto resta dela, e a tampa fica inteira', () => {
    const gasta: Malha = { ...faixa('tintaAmarela', 0), cores: new Float32Array([0.25, 0, 0, 0.25, 0, 0, 1, 0, 0]) };
    const m = montarChao([gasta, faixa('tampa', 10)], vestes).todas.get('tintaBranca')!;
    const cor = m.geometry.attributes.color as BufferAttribute;
    expect(cor.itemSize).toBe(4);
    expect([0, 1, 2, 3, 4, 5].map((v) => cor.getW(v))).toEqual([0.25, 0.25, 1, 1, 1, 1]);
    expect(cor.getX(0)).toBeLessThan(cor.getX(2));
  });

  it('quem não se junta divide os números com a física', () => {
    expect((todas.get('asfalto')!.geometry.attributes.position as BufferAttribute).array).toBe(cruas[0]!.posicoes);
  });
});

describe('blocos fora da vista', () => {
  const bloco = (x: number, z: number) => {
    const [grupo, caixa] = [new Group(), new CaixaDoBloco()];
    grupo.add(new Mesh(new PlaneGeometry(20, 20)));
    grupo.position.set(x, 0, z);
    grupo.updateMatrixWorld(true);
    caixa.abranger(grupo);
    return { grupo, caixa };
  };
  const camera = new PerspectiveCamera(60, 1, 0.1, 500);
  camera.updateMatrixWorld(true);
  const [frente, atras, longe] = [bloco(0, -100), bloco(0, 50), bloco(0, 300)];
  const ver = () => [frente, atras, longe].map((b) => b.grupo.visible);

  it('some o que a câmera não alcança, menos o que faz sombra em volta de quem joga', () => {
    cortarBlocos([frente, atras, longe], camera, null);
    expect(ver()).toEqual([true, false, false]);
    cortarBlocos([frente, atras, longe], camera, { x: 0, z: 0 });
    expect(ver()).toEqual([true, true, false]);
  });

  it('um bloco ainda sem desenho não atrapalha', () => {
    expect(() => cortarBlocos([{ grupo: null, caixa: new CaixaDoBloco() }], camera, null)).not.toThrow();
  });
});
