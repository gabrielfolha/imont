/** Junta as malhas prontas num ModeloCarro. A geometria é uma só para todos os carros iguais. */
import { BufferAttribute, BufferGeometry, Group, Matrix4, Mesh, ShapeUtils, Vector2, Vector3 } from 'three';
import type { Material, Texture } from 'three';
import { geometriaRoda } from '../rodas';
import type { Acabamento, FichaCarro, LeituraPainel, ModeloCarro } from '../tipos';
import type { AtlasCompleto } from './materiais';
import { JANELA, aplicarAcabamento, materiaisComuns, materiaisLuz, materialAtlas, materialEspelho, materialPintura, materialPlaca } from './materiais';
import { retArredondado } from './malha';
import type { Malha, P2, P3 } from './malha';
import { base } from './pecas';
import type { Pecas } from './pecas';
import { simplificar } from './simplificar';

/** Espelho: centro, para onde olha e tamanho do vidro. */
export interface PoseEspelho {
  centro: P3;
  normal: P3;
  largura: number;
  altura: number;
  raio: number;
}

/** Parte do painel que se mexe. Cada carro completo tem a sua. */
export interface PainelVivo {
  malha: Mesh;
  definir(leitura: LeituraPainel): void;
}

export interface Projeto {
  pecas: Pecas;
  volante: Malha | null;
  eixoVolante: P3;
  inclinacaoVolante: number;
  espelhos: { esquerdo: PoseEspelho; direito: PoseEspelho; interno: PoseEspelho };
  olho: P3;
  cor: string;
  acabamento: Acabamento;
  roda: string;
  /** Leva as medidas de projeto para as da ficha. */
  ajuste?: (p: P3) => P3;
  painel?: () => PainelVivo;
  /** Desenho da placa, do rádio e dos mostradores parados. Sem ele, vale o atlas comum. */
  atlas?: () => Texture | AtlasCompleto;
  /** Lente das setas, quando não é âmbar. */
  corSeta?: string;
  /** Teto de triângulos do carro dirigido, sem rodas nem volante. Só sai o que não muda a forma. */
  alvo?: number;
  /** Quanto cada ponto do carro dirigido pesa na hora de enxugar: 1 é o normal, menos onde ninguém vê. */
  pesoDirigido?: (p: P3) => number;
  /** Onde as beiradas de chapa do carro dirigido não podem andar. */
  firme?: (p: P3) => boolean;
  /** O mesmo para a versão estacionada, sem as rodas: um pátio tem dezenas delas ao mesmo tempo. */
  alvoParado?: number;
}

interface Pronto {
  projeto: Projeto;
  corpo: Partial<Record<keyof Pecas, BufferGeometry>>;
  volante: BufferGeometry | null;
  placas: Material;
  /** Só as duas placas, tiradas do meio dos papéis e mostradores: cada carro escreve a sua. */
  placa: BufferGeometry | null;
}
const cache = new Map<string, Pronto>();

/** Enxuga as malhas do carro parado. O que está dentro da cabine ou embaixo do carro cede primeiro. */
function aliviar({ pecas, alvoParado }: Projeto, ficha: FichaCarro) {
  if (!alvoParado) return;
  const peso = ([x, y, z]: P3) => {
    if (y < 0.27 && Math.abs(x) < 0.45 * ficha.largura) return 0.08;
    const dentro = y < ficha.altura - 0.05 && z > -0.36 * ficha.comprimento && z < 0.22 * ficha.comprimento && Math.abs(x) < ficha.largura / 2 - 0.1 - 0.7 * Math.max(0, y - 0.97);
    return dentro ? 0.12 : 1;
  };
  const brilho: Partial<Record<keyof Pecas, number>> = { pintura: 0.03, vidro: 0.02 };
  simplificar((Object.entries(pecas) as [keyof Pecas, Malha][]).filter(([, m]) => m.triangulos).map(([k, malha]) => ({ malha, peso, brilho: brilho[k] ?? 0.012 })), alvoParado);
}

/** Tira do carro dirigido os triângulos que quase não mudam nada; vidro e estampas ficam como estão. */
function aparar({ pecas, alvo, pesoDirigido = () => 1, firme }: Projeto) {
  if (!alvo) return;
  const fora = pecas.vidro.triangulos + pecas.placas.triangulos;
  const partes = (Object.entries(pecas) as [keyof Pecas, Malha][]).filter(([k, m]) => m.triangulos && k !== 'vidro' && k !== 'placas');
  simplificar(partes.map(([k, malha]) => ({ malha, peso: pesoDirigido, firme, brilho: k === 'pintura' ? 0.12 : 0.03 })), alvo - fora, { miudeza: 0, perto: true });
}

function preparar(chave: string, criar: () => Projeto, ficha: FichaCarro, parado: boolean): Pronto {
  let p = cache.get(chave);
  if (!p) {
    const projeto = criar();
    if (parado) aliviar(projeto, ficha);
    else aparar(projeto);
    const corpo: Pronto['corpo'] = {};
    for (const [k, m] of Object.entries(projeto.pecas) as [keyof Pecas, Malha][]) if (m.triangulos) corpo[k] = m.geometria(projeto.ajuste);
    const placa = corpo.placas ? tirarPlaca(corpo.placas) : null;
    if (corpo.placas?.index!.count === 0) delete corpo.placas;
    p = { projeto, corpo, placa, volante: projeto.volante?.geometria() ?? null, placas: projeto.atlas ? materialAtlas(projeto.atlas()) : materiaisComuns().mostradores };
    cache.set(chave, p);
  }
  return p;
}

/** Separa os triângulos que mostram a janela da placa. Os pontos continuam os mesmos, só os índices se dividem. */
function tirarPlaca(g: BufferGeometry): BufferGeometry | null {
  const [u0, v0, u1, v1] = JANELA.placa;
  const uv = g.attributes.uv!;
  const naPlaca = (i: number) => uv.getX(i) >= u0 - 1e-4 && uv.getX(i) <= u1 + 1e-4 && uv.getY(i) >= v0 - 1e-4 && uv.getY(i) <= v1 + 1e-4;
  const [placa, resto]: [number[], number[]] = [[], []];
  const { array } = g.index!;
  for (let i = 0; i < array.length; i += 3) {
    const t = [array[i]!, array[i + 1]!, array[i + 2]!];
    (t.every(naPlaca) ? placa : resto).push(...t);
  }
  if (placa.length === 0) return null;
  g.setIndex(resto);
  const nova = new BufferGeometry();
  for (const [nome, a] of Object.entries(g.attributes)) nova.setAttribute(nome, a);
  nova.setIndex(placa);
  return nova;
}

/** Normal que faz o motorista ver para trás: bissetriz entre o olho e a direção da estrada. */
export function apontarEspelho(centro: P3, olho: P3, abertura: number, queda: number): P3 {
  const e = new Vector3(olho[0] - centro[0], olho[1] - centro[1], olho[2] - centro[2]).normalize();
  const n = new Vector3(abertura, -queda, -1).normalize().add(e).normalize();
  return [n.x, n.y, n.z];
}

/** Plano do espelho com cantos redondos e UV de 0 a 1 na caixa dele. */
function planoEspelho(l: number, a: number, r: number): BufferGeometry {
  const c: P2[] = retArredondado(l, a, r, 5);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(c.flatMap(([x, y]) => [x, y, 0])), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(c.flatMap(() => [0, 0, 1])), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(c.flatMap(([x, y]) => [x / l + 0.5, y / a + 0.5])), 2));
  g.setIndex(ShapeUtils.triangulateShape(c.map(([x, y]) => new Vector2(x, y)), []).flat());
  return g;
}

/**
 * `parado`: carro de cenário. Volante e espelhos já vêm assados na malha,
 * e os grupos do contrato existem mas ficam vazios ou invisíveis.
 */
export function montar(ficha: FichaCarro, chave: string, criar: () => Projeto, parado = false): ModeloCarro {
  const { projeto, corpo, volante, placas, placa } = preparar(chave, criar, ficha, parado);
  const comuns = materiaisComuns();
  const luzes = materiaisLuz(projeto.corSeta);
  const pintura = materialPintura();
  const materiais: Record<keyof Pecas, Material> = {
    pintura,
    paleta: comuns.paleta,
    vidro: comuns.vidro,
    placas,
    freio: luzes.freio,
    re: luzes.re,
    farol: luzes.farol,
    setaEsquerda: luzes.setaEsquerda,
    setaDireita: luzes.setaDireita,
  };
  const grupo = new Group();
  grupo.name = ficha.id;
  for (const k of Object.keys(corpo) as (keyof Pecas)[]) {
    const o = new Mesh(corpo[k]!, materiais[k]);
    o.name = k;
    o.castShadow = k === 'pintura' || k === 'paleta';
    o.receiveShadow = k !== 'vidro';
    if (k === 'vidro') o.renderOrder = 2;
    grupo.add(o);
  }

  const malhaPlaca = placa && new Mesh(placa, placas);
  if (malhaPlaca) {
    malhaPlaca.name = 'placa';
    malhaPlaca.receiveShadow = true;
    grupo.add(malhaPlaca);
  }

  const malhasRoda: Mesh[] = [];
  let roda = projeto.roda;
  const criarRoda = (nome: string, x: number, z: number) => {
    const g = new Group();
    g.name = nome;
    // esterço por fora, rolagem por dentro: rotation.y vira a roda e rotation.x rola
    g.rotation.order = 'YXZ';
    g.position.set(x, ficha.raioRoda, z);
    const o = new Mesh(geometriaRoda(roda, ficha.raioRoda, ficha.larguraPneu, parado), comuns.paleta);
    o.castShadow = o.receiveShadow = true;
    if (x < 0) o.rotation.y = Math.PI;
    malhasRoda.push(o);
    g.add(o);
    grupo.add(g);
    return g;
  };
  const zd = ficha.entreEixos / 2;
  const rodas = {
    de: criarRoda('de', ficha.bitolaDianteira / 2, zd),
    dd: criarRoda('dd', -ficha.bitolaDianteira / 2, zd),
    te: criarRoda('te', ficha.bitolaTraseira / 2, -zd),
    td: criarRoda('td', -ficha.bitolaTraseira / 2, -zd),
  };

  const gVolante = new Group();
  gVolante.name = 'volante';
  gVolante.position.set(...(projeto.eixoVolante as [number, number, number]));
  gVolante.rotation.x = projeto.inclinacaoVolante;
  if (volante && !parado) {
    const o = new Mesh(volante, comuns.paleta);
    o.castShadow = o.receiveShadow = true;
    gVolante.add(o);
  }
  grupo.add(gVolante);

  const espelho = (nome: string, p: PoseEspelho) => {
    const o = new Mesh(planoEspelho(p.largura, p.altura, p.raio), materialEspelho());
    o.name = nome;
    const m: Matrix4 = base(p.centro, p.normal);
    o.quaternion.setFromRotationMatrix(m);
    o.position.set(p.centro[0], p.centro[1], p.centro[2]);
    o.visible = !parado;
    grupo.add(o);
    return o;
  };
  const retrovisores = {
    esquerdo: espelho('retrovisorEsquerdo', projeto.espelhos.esquerdo),
    direito: espelho('retrovisorDireito', projeto.espelhos.direito),
    interno: espelho('retrovisorInterno', projeto.espelhos.interno),
  };

  const painel = parado ? undefined : projeto.painel?.();
  if (painel) {
    painel.malha.name = 'painel';
    grupo.add(painel.malha);
    painel.definir({ velocidade: 0, rpm: 0, marcha: 'P' });
  }

  const definirCor = (cor: string, acabamento: Acabamento = projeto.acabamento) => {
    pintura.color.set(cor);
    aplicarAcabamento(pintura, acabamento);
  };
  definirCor(projeto.cor);

  return {
    grupo,
    rodas,
    volante: gVolante,
    retrovisores,
    luzes,
    olhoMotorista: new Vector3(...(projeto.olho as [number, number, number])),
    definirCor,
    definirRoda(id) {
      const g = geometriaRoda(id, ficha.raioRoda, ficha.larguraPneu, parado);
      roda = id;
      for (const o of malhasRoda) o.geometry = g;
    },
    ...(malhaPlaca && { definirPlaca: (texto: string) => void (malhaPlaca.material = materialPlaca(texto)) }),
    ...(painel && { definirPainel: (l: LeituraPainel) => painel.definir(l) }),
  };
}
