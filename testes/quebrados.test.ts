import { type BufferAttribute, type Group, Mesh, MeshStandardMaterial, Vector3 } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { montarMapa } from '../src/cenario';
import type { Fatia, MateriaisMalha, Peca } from '../src/cenario/malha';
import { criarMateriais } from '../src/cenario/materiais';
import { Quebrados } from '../src/cenario/quebra/quebrados';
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

  /** Joga o carro num objeto, vindo da rua ou ao longo dela. */
  const bater = (nome: NomeObjeto, kmh: number, qual = 0, especie?: EspecieArvore) => {
    p.comecar(0);
    const o = p.obstaculos.filter((x) => x.nome === nome && (!especie || x.arvore?.especie === especie))[qual]!;
    const daRua = Math.abs(o.pos[0]) > 4.6 && !['arvore', 'poste', 'placa', 'lixeira'].includes(nome);
    const lado = daRua ? Math.sign(o.pos[0]) : 0;
    const recuo = 2.6 + (o.forma.tipo === 'caixa' ? o.forma.meia[daRua ? 0 : 2] : 0.2);
    p.carro.colocar([o.pos[0] - lado * recuo, alturaChao(o.pos[0], o.pos[2]) + 0.05, o.pos[2] - (daRua ? 0 : recuo)], emVolta([0, 1, 0], (lado * Math.PI) / 2));
    const v = new J.Vec3((lado * kmh) / 3.6, 0, daRua ? 0 : kmh / 3.6);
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
    // só a árvore: o carro pode ter levado um banco junto, e há folha e lasca voando
    const arvore = (q as unknown as { vivos: Map<Objeto, { malhas: Mesh[] }> }).vivos.get(o)!.malhas;
    const agora = limites(arvore);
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

  it.each([
    ['poste', 45, 0], ['poste', 95, 1], ['arvore', 30, 1], ['arvore', 70, 0], ['placa', 12, 0], ['placa', 40, 0], ['lixeira', 30, 0], ['cone', 20, 0], ['cavalete', 20, 0], ['saco', 15, 0], ['propaganda', 20, 0], ['cacamba', 40, 0], ['orelhao', 25, 0], ['banco', 25, 0], ['grade', 30, 0], ['portao', 25, 1], ['muro', 30, 2],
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
