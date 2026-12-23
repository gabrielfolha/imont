import { BufferAttribute, BufferGeometry, Color, Mesh, type MeshStandardMaterial } from 'three';
import type { Malha, NomeMalha } from './malha';
import { FAZ_SOMBRA, ladrilho } from './materiais-reais';

/*
 * O chão de um bloco sai de uma dúzia de malhas, uma por material. As que só mudam de cor entre si saem juntas, com a
 * cor no vértice: cada malha a menos é um pedido a menos à placa em cada vista do quadro.
 */

/** De que material cada uma se veste, e a cor dela em cima dele. */
export const VESTE: Partial<Record<NomeMalha, { como: NomeMalha; cor: string }>> = {
  guia: { como: 'guia', cor: '#dedbd0' }, sarjeta: { como: 'guia', cor: '#b0aea8' }, saia: { como: 'guia', cor: '#c9c6bd' },
  tintaBranca: { como: 'tintaBranca', cor: '#f7f6f0' }, tintaAmarela: { como: 'tintaBranca', cor: '#f0b429' }, tampa: { como: 'tintaBranca', cor: '#2b2d2f' },
};

/** Os materiais que vestem mais de uma malha ficam brancos: a cor é a do vértice. */
export function vestirJuntos(materiais: Record<NomeMalha, unknown>): void {
  for (const { como } of Object.values(VESTE)) {
    const m = materiais[como] as MeshStandardMaterial;
    m.color.set('#ffffff');
    m.vertexColors = true;
  }
}

/** A tinta gasta deixa o asfalto aparecer: a malha dela leva uma quarta conta por vértice, quanto resta. */
const TINTA: NomeMalha = 'tintaBranca';
/** Quanto a tinta velha escurece, com nada restando dela. */
const ENCARDE = 0.3;

function juntar(malhas: readonly Malha[], como: NomeMalha): BufferGeometry {
  const total = malhas.reduce((s, m) => s + m.posicoes.length / 3, 0);
  const canais = como === TINTA ? 4 : 3;
  const [pos, nor, uv, cor] = [new Float32Array(total * 3), new Float32Array(total * 3), new Float32Array(total * 2), new Float32Array(total * canais)];
  const idx = new (total > 65535 ? Uint32Array : Uint16Array)(malhas.reduce((s, m) => s + m.indices.length, 0));
  let [v, k] = [0, 0];
  for (const m of malhas) {
    pos.set(m.posicoes, v * 3);
    nor.set(m.normais, v * 3);
    const metros = ladrilho(m.nome) || 1;
    for (let i = 0; i < m.uvs.length; i++) uv[v * 2 + i] = m.uvs[i]! / metros;
    const { r, g, b } = new Color(VESTE[m.nome]!.cor);
    const n = m.posicoes.length / 3;
    for (let i = 0; i < n; i++) {
      const resta = canais === 4 && m.cores ? m.cores[i * 3]! : 1;
      const limpa = 1 - (1 - resta) * ENCARDE;
      const q = (v + i) * canais;
      cor[q] = r * limpa;
      cor[q + 1] = g * limpa;
      cor[q + 2] = b * limpa;
      if (canais === 4) cor[q + 3] = resta;
    }
    for (const i of m.indices) idx[k++] = i + v;
    v += n;
  }
  return new BufferGeometry()
    .setAttribute('position', new BufferAttribute(pos, 3)).setAttribute('normal', new BufferAttribute(nor, 3))
    .setAttribute('uv', new BufferAttribute(uv, 2)).setAttribute('color', new BufferAttribute(cor, canais)).setIndex(new BufferAttribute(idx, 1));
}

/** Uma malha que não se junta a ninguém divide os números com a física. */
function sozinha(m: Malha): BufferGeometry {
  const metros = ladrilho(m.nome);
  const g = new BufferGeometry()
    .setAttribute('position', new BufferAttribute(m.posicoes, 3)).setAttribute('normal', new BufferAttribute(m.normais, 3))
    .setAttribute('uv', new BufferAttribute(metros ? m.uvs.map((v) => v / metros) : m.uvs, 2)).setIndex(new BufferAttribute(m.indices, 1));
  if (m.cores) g.setAttribute('color', new BufferAttribute(m.cores, 3));
  return g;
}

/** As malhas do chão de um bloco na tela. `juntas` são as que têm números só delas, que podem sair da memória depois de desenhadas. */
export function montarChao(malhas: readonly Malha[], materiais: Record<NomeMalha, unknown>): { todas: Map<NomeMalha, Mesh>; juntas: Mesh[] } {
  const todas = new Map<NomeMalha, Mesh>();
  const juntas: Mesh[] = [];
  const grupos = new Map<NomeMalha, Malha[]>();
  const vestir = (nome: NomeMalha, g: BufferGeometry) => {
    const malha = new Mesh(g, materiais[nome] as MeshStandardMaterial);
    malha.castShadow = FAZ_SOMBRA.has(nome);
    malha.receiveShadow = true;
    malha.matrixAutoUpdate = false;
    // a tinta é translúcida onde gastou: entra antes de vidro, sombra e fumaça
    if (nome === TINTA) malha.renderOrder = -1;
    todas.set(nome, malha);
    return malha;
  };
  for (const m of malhas) {
    if (m.nome === 'colisao' || m.nome === 'sobMarco') continue;
    const veste = VESTE[m.nome];
    if (!veste) vestir(m.nome, sozinha(m));
    else grupos.set(veste.como, [...(grupos.get(veste.como) ?? []), m]);
  }
  for (const [como, lista] of grupos) juntas.push(vestir(como, juntar(lista, como)));
  return { todas, juntas };
}
