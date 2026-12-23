import { type BufferAttribute, type Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarMapa } from '../src/cenario';
import type { Fatia, MateriaisMalha, Peca } from '../src/cenario/malha';
import { criarMateriais } from '../src/cenario/materiais';
import { Quebrados } from '../src/cenario/quebra/quebrados';
import { hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { emVolta } from '../src/fisica/matematica';
import type { Partida } from '../src/jogo/partida';
import { mapaDe } from '../src/lugares/mapas';
import type { EspecieArvore } from '../src/mapa/configRua';
import type { NomeObjeto, Objeto } from '../src/mapa/objetos';
import { alturaChao, usarMapa } from '../src/mapa/terreno';
import { DT, NADA, jolt, novaPartida } from './apoio';

/** Material de mentira para a malha única: aqui só importa a geometria. */
const falso = new MeshStandardMaterial();
const unicos: MateriaisMalha = { grosso: falso, miudo: falso, chao: falso, tinta: falso, longe: falso, vidro: falso, escrito: falso, folha: falso, folhaBaixa: falso, mato: falso, caidas: falso, folhaLonge: falso };

function telaFalsa(): void {
  const contexto: unknown = new Proxy({}, {
    get: (_, nome) => (nome === 'canvas' ? { width: 64, height: 64 } : nome === 'measureText' ? () => ({ width: 10 }) : () => contexto),
    set: () => true,
  });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => contexto }) } });
}

/** Caixa em volta de tudo que o grupo desenha, no mundo. */
function limites(malhas: Mesh[], inicio = 0, total = Infinity): { min: Vector3; max: Vector3 } {
  const [min, max, v] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity), new Vector3()];
  for (const m of malhas) {
    m.updateWorldMatrix(true, false);
    const p = m.geometry.attributes.position as BufferAttribute;
    const indice = m.geometry.index;
    for (let i = inicio; i < Math.min(indice?.count ?? p.count, inicio + total); i++) {
      v.fromBufferAttribute(p, indice?.getX(i) ?? i).applyMatrix4(m.matrixWorld);
      min.min(v);
      max.max(v);
    }
  }
  return { min, max };
}

const malhasDe = (g: Group): Mesh[] => {
  const saida: Mesh[] = [];
  g.traverseVisible((o) => o instanceof Mesh && saida.push(o));
  return saida;
};

/** Cópia do pedaço de memória da fatia. */
const copiar = ({ malha: { geometry: g }, inicio, total }: Fatia) => {
  const a = g.index ?? (g.attributes.position as BufferAttribute);
  return a.array.slice(inicio * a.itemSize, (inicio + total) * a.itemSize);
};

describe('o desenho do que quebra', () => {
  let J: Jolt;
  let p: Partida;
  let q: Quebrados;
  let pecas: readonly Peca[];
  beforeAll(async () => {
    telaFalsa();
    J = await jolt();
    p = novaPartida(J);
    const mapa = mapaDe('jabuticabas');
    usarMapa(mapa);
    const materiais = criarMateriais();
    const montado = montarMapa(materiais, unicos, mapa);
    pecas = montado.derrubaveis;
    q = new Quebrados(alturaChao);
    q.registrar(montado);
    q.ligar(p.quebra);
  });
  afterAll(() => p.destruir());

  /** Cabe um carro ali, sem nada do cenário embaixo nem dentro dele? Posto em cima de um banco, ele se arrasta e não chega. */
  const vago = (x: number, z: number, aoLongo: boolean) => {
    const [mx, mz] = aoLongo ? [0.85, 2.1] : [2.1, 0.85];
    const chao = alturaChao(x, z);
    return !p.obstaculos.some(({ forma: f, pos }) => {
      const [ox, oy, oz] = f.tipo === 'caixa' ? f.meia : f.tipo === 'carro' ? [0.85, 0.75, 2.1] : [f.raio, f.altura / 2, f.raio];
      return Math.abs(pos[0] - x) < mx + ox && Math.abs(pos[2] - z) < mz + oz && pos[1] + oy > chao + 0.12 && pos[1] - oy < chao + 1.4;
    });
  };
  /** Joga o carro num objeto, vindo da rua ou ao longo dela. `qual` conta primeiro os que têm de onde o carro sair. */
  const bater = (nome: NomeObjeto, kmh: number, qual = 0, especie?: EspecieArvore) => {
    p.comecar(0);
    const saidas = p.obstaculos.filter((x) => x.nome === nome && (!especie || x.arvore?.especie === especie)).map((o) => {
      const daRua = Math.abs(o.pos[0]) > 4.6 && !['arvore', 'poste', 'placa', 'lixeira'].includes(nome);
      const lado = daRua ? Math.sign(o.pos[0]) : 0;
      const recuo = 2.6 + (o.forma.tipo === 'caixa' ? o.forma.meia[daRua ? 0 : 2] : 0.2);
      const daqui = (daRua ? [0] : [1, -1]).map((sentido) => ({ o, lado, sentido, x: o.pos[0] - lado * recuo, z: o.pos[2] - sentido * recuo }));
      const livre = daqui.find(({ x, z }) => vago(x, z, !daRua));
      return { ...(livre ?? daqui[0]!), livre: !!livre };
    });
    const { o, lado, sentido, x, z } = [...saidas.filter((s) => s.livre), ...saidas.filter((s) => !s.livre)][qual]!;
    p.carro.colocar([x, alturaChao(x, z) + 0.05, z], emVolta([0, 1, 0], Math.atan2(lado, sentido)));
    const v = new J.Vec3((lado * kmh) / 3.6, 0, (sentido * kmh) / 3.6);
    p.carro.corpo.SetLinearVelocity(v);
    J.destroy(v);
    return o;
  };
  const andar = (segundos: number, ate = () => false) => {
    for (let t = 0; t < segundos && !ate(); t += DT) {
      p.avancar(DT, () => NADA);
      q.atualizar(DT, p.entrePassos);
    }
  };

  it('sem batida não desenha nada a mais', () => {
    andar(0.5);
    expect(malhasDe(q.grupo)).toHaveLength(0);
  });

  it('a árvore sai do grupo no mesmo lugar em que estava, e volta igual ao recomeçar', () => {
    const o = bater('arvore', 40, 0, 'extremosa');
    const peca = pecas.find((x) => x.nome === 'arvore' && Math.hypot(x.x - o.pos[0], x.z - o.pos[2]) < 0.1)!;
    const antes = peca.fatias.map((f) => ({ f, copia: copiar(f), caixa: limites([f.malha], f.inicio, f.total) }));
    const [min, max] = [new Vector3(Infinity, Infinity, Infinity), new Vector3(-Infinity, -Infinity, -Infinity)];
    for (const { caixa } of antes) {
      min.min(caixa.min);
      max.max(caixa.max);
    }
    andar(1, () => !!p.quebra.mexidos.get(o)?.solto);
    expect(!!p.quebra.mexidos.get(o)?.solto).toBe(true);
    // só a árvore, com o toco: o carro pode ter levado um banco junto, e há folha e lasca voando
    const { malhas, toco } = (q as unknown as { vivos: Map<Objeto, { malhas: Mesh[]; toco: Group | null }> }).vivos.get(o)!;
    const agora = limites([...malhas, ...(toco ? malhasDe(toco) : [])]);
    console.log('salto ao sair do grupo (m)', agora.min.distanceTo(min).toFixed(3), agora.max.distanceTo(max).toFixed(3));
    expect(agora.min.distanceTo(min)).toBeLessThan(0.12);
    expect(agora.max.distanceTo(max)).toBeLessThan(0.12);
    for (const { f } of antes) {
      const vazio = limites([f.malha], f.inicio, f.total);
      expect(vazio.min.distanceTo(vazio.max)).toBe(0);
    }
    andar(1.5);
    p.comecar(0);
    q.atualizar(DT, 0);
    expect(malhasDe(q.grupo)).toHaveLength(0);
    for (const { f, copia } of antes) expect(copiar(f)).toEqual(copia);
  });

  it('o muro abre onde o carro passa: o pedaço que cai é o que sumiu, e tudo volta igual ao recomeçar', () => {
    const o = bater('muro', 45, 2);
    const chaves = () => pecas.filter((x) => q.tem(x));
    const antes = new Map(pecas.filter((x) => x.nome === 'muro').map((x) => [x, x.fatias.map(copiar)]));
    andar(1.5, () => (p.quebra.mexidos.get(o)?.rombos.length ?? 0) > 0);
    const m = p.quebra.mexidos.get(o)!;
    expect(m.rombos.length).toBe(1);
    const { cacos, buraco } = m.rombos[0]!;
    const furadas = chaves();
    expect(furadas.length).toBeGreaterThan(0);
    for (const x of furadas) for (const f of x.fatias) {
      const vazio = limites([f.malha], f.inicio, f.total);
      expect(vazio.min.distanceTo(vazio.max)).toBe(0);
    }
    q.atualizar(DT, 1);
    const { abertos } = (q as unknown as { muros: { abertos: { furados: { malhas: Mesh[] }[]; caidos: { grupo: Group }[] }[] } }).muros;
    expect(abertos.length).toBe(1);
    // na altura do para-choque não sobrou parede no caminho do carro
    const largo = hatch91.largura / 2;
    const [min, max, v] = [new Vector3(), new Vector3(), new Vector3()];
    for (const malha of abertos[0]!.furados.flatMap((f) => f.malhas)) {
      malha.updateWorldMatrix(true, false);
      const pos = malha.geometry.attributes.position as BufferAttribute;
      for (let i = 0; i < pos.count; i += 3) {
        min.set(Infinity, Infinity, Infinity);
        max.set(-Infinity, -Infinity, -Infinity);
        for (let k = 0; k < 3; k++) {
          v.fromBufferAttribute(pos, i + k).applyMatrix4(malha.matrixWorld);
          const s = (v.x - buraco.pe[0]) * buraco.ao[0] + (v.z - buraco.pe[2]) * buraco.ao[1];
          v.set(s, v.y - buraco.pe[1], 0);
          min.min(v);
          max.max(v);
        }
        const noCaminho = max.x > -largo && min.x < largo && max.y > 0.05 && min.y < 1.2;
        expect(noCaminho, `parede em pé de ${min.x.toFixed(2)} a ${max.x.toFixed(2)}, ${min.y.toFixed(2)} a ${max.y.toFixed(2)}`).toBe(false);
      }
    }
    const inteiros = cacos.filter((c) => c.painel !== null);
    expect(abertos[0]!.caidos.length).toBe(inteiros.length);
    expect(abertos[0]!.caidos.filter((c) => c.grupo.children.length > 0).length).toBeGreaterThan(inteiros.length * 0.7);
    andar(2);
    p.comecar(0);
    q.atualizar(DT, 0);
    expect(malhasDe(q.grupo)).toHaveLength(0);
    for (const [x, copias] of antes) expect(x.fatias.map(copiar)).toEqual(copias);
  });

  it('o portão caído se apoia na parte que estufou: nada dele fica enterrado', () => {
    const o = bater('portao', 28, 1);
    andar(3.5);
    const m = p.quebra.mexidos.get(o)!;
    expect(m.solto !== null).toBe(true);
    q.atualizar(DT, 1);
    const { malhas } = (q as unknown as { vivos: Map<Objeto, { malhas: Mesh[] }> }).vivos.get(o)!;
    const v = new Vector3();
    let fundo = Infinity;
    for (const malha of malhas) {
      malha.updateWorldMatrix(true, false);
      const pos = malha.geometry.attributes.position as BufferAttribute;
      for (let i = 0; i < pos.count; i += 7) {
        v.fromBufferAttribute(pos, i).applyMatrix4(malha.matrixWorld);
        fundo = Math.min(fundo, v.y - (p.mundo.alturaAbaixo(v.x, v.y + 0.6, v.z) ?? v.y));
      }
    }
    console.log(`o ponto mais baixo do portão caído fica a ${(fundo * 100).toFixed(0)} cm do chão`);
    expect(fundo).toBeGreaterThan(-0.09);
  });

  it.each([
    ['poste', 45, 0], ['poste', 95, 1], ['arvore', 30, 1], ['arvore', 70, 0], ['placa', 12, 0], ['placa', 40, 0], ['lixeira', 30, 0], ['cone', 20, 0], ['cavalete', 20, 0], ['saco', 15, 0], ['propaganda', 20, 0], ['cacamba', 40, 0], ['orelhao', 25, 0], ['banco', 25, 0], ['grade', 30, 0], ['portao', 25, 1], ['muro', 30, 2], ['muro', 55, 4],
  ] as const)('%s a %i km/h: tudo o que aparece tem lugar certo e nada some no chão', (nome, kmh, qual) => {
    bater(nome, kmh, qual);
    andar(2.5);
    const malhas = malhasDe(q.grupo);
    const m = [...p.quebra.mexidos.values()].map((x) => `${x.objeto.nome}${x.solto ? ' solto' : ''} ${x.cedido.toFixed(2)}`);
    console.log(nome, kmh, 'km/h:', m.join(', ') || 'nada mexido', '|', malhas.length, 'malhas à parte');
    for (const x of malhas) {
      if ('isInstancedMesh' in x) continue;
      const { min, max } = limites([x], 0, x.geometry.drawRange.count === Infinity ? Infinity : x.geometry.drawRange.count);
      for (const n of [...min.toArray(), ...max.toArray()]) expect(Number.isFinite(n)).toBe(true);
      expect(max.y).toBeGreaterThan(-0.1);
    }
  });
});
