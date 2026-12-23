/** Montagem própria: a comum supõe quatro rodas iguais, um material de pintura simples e nenhuma porta que abre. */
import { BufferAttribute, BufferGeometry, Group, Mesh, ShapeUtils, Vector2, Vector3 } from 'three';
import type { Material } from 'three';
import { Malha, retArredondado } from '../comum/malha';
import type { P3 } from '../comum/malha';
import { aplicarAcabamento, materiaisComuns, materiaisLuz, materialEspelho } from '../comum/materiais';
import type { PainelVivo, PoseEspelho } from '../comum/montagem';
import { base } from '../comum/pecas';
import type { Pecas } from '../comum/pecas';
import { geometriaRoda } from '../rodas';
import type { Acabamento, FichaCarro, LeituraPainel, ModeloCarro } from '../tipos';
import { type Servico, ateOFim } from '../../vida/servicos';
import { TOTAL, materiaisAosPoucos, materiaisOnibus, pinturaOnibus } from './materiais';
import { criarPortas } from './portas';
import type { Portas } from './portas';
import { RODA, geometriaRodaOnibus } from './rodas';

export const criarPecasOnibus = (leve: boolean): Pecas => {
  const uv = () => new Malha('uv', 1, false, leve);
  return { pintura: new Malha('pintura', 1, false, leve), paleta: new Malha('paleta', TOTAL, false, leve), vidro: new Malha('uv', 1, true, leve), placas: uv(), freio: uv(), re: uv(), farol: uv(), setaEsquerda: uv(), setaDireita: uv() };
};

export interface ProjetoOnibus {
  pecas: Pecas;
  volante: Malha | null;
  eixoVolante: P3;
  inclinacaoVolante: number;
  espelhos: { esquerdo: PoseEspelho; direito: PoseEspelho; interno: PoseEspelho };
  olho: P3;
  cor: string;
  painel: (() => PainelVivo) | null;
}

interface Pronto {
  projeto: ProjetoOnibus;
  corpo: [keyof Pecas, BufferGeometry][];
  volante: BufferGeometry | null;
}
const cache = new Map<string, Pronto>();

/** Plano do espelho com cantos redondos e UV de 0 a 1 na caixa dele. */
function planoEspelho({ largura: l, altura: a, raio }: PoseEspelho): BufferGeometry {
  const c = retArredondado(l, a, raio, 5);
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(c.flatMap(([x, y]) => [x, y, 0])), 3));
  g.setAttribute('normal', new BufferAttribute(new Float32Array(c.flatMap(() => [0, 0, 1])), 3));
  g.setAttribute('uv', new BufferAttribute(new Float32Array(c.flatMap(([x, y]) => [x / l + 0.5, y / a + 0.5])), 2));
  g.setIndex(ShapeUtils.triangulateShape(c.map(([x, y]) => new Vector2(x, y)), []).flat());
  return g;
}

/** Tudo o que é demorado e fica guardado: as malhas, as tintas e as rodas. */
export function* aprontar(ficha: FichaCarro, chave: string, criar: () => Servico<ProjetoOnibus>, parado: boolean): Servico<Pronto> {
  let pronto = cache.get(chave);
  if (!pronto) {
    const projeto = yield* criar();
    const corpo: Pronto['corpo'] = [];
    for (const [k, m] of Object.entries(projeto.pecas) as [keyof Pecas, Malha][]) {
      if (!m.triangulos) continue;
      corpo.push([k, m.geometria()]);
      yield;
    }
    pronto = { projeto, corpo, volante: projeto.volante?.geometria() ?? null };
    cache.set(chave, pronto);
  }
  yield* materiaisAosPoucos();
  for (const tras of [false, true]) {
    geometriaRodaOnibus(ficha.raioRoda, ficha.larguraPneu, tras, parado);
    yield;
  }
  return pronto;
}

export function montarOnibus(ficha: FichaCarro, chave: string, criar: () => Servico<ProjetoOnibus>, parado: boolean): ModeloCarro & { portas: Pick<Portas, 'abrir'> | null } {
  const { projeto, corpo, volante } = ateOFim(aprontar(ficha, chave, criar, parado));
  const comuns = materiaisComuns();
  const { paleta, placas } = materiaisOnibus();
  const luzes = materiaisLuz();
  const pintura = pinturaOnibus();
  const materiais: Record<keyof Pecas, Material> = { pintura, paleta, vidro: comuns.vidro, placas, ...luzes };
  const grupo = new Group();
  grupo.name = ficha.id;
  for (const [k, g] of corpo) {
    const o = new Mesh(g, materiais[k]);
    o.name = k;
    o.castShadow = k === 'pintura' || k === 'paleta';
    o.receiveShadow = k !== 'vidro';
    if (k === 'vidro') o.renderOrder = 2;
    grupo.add(o);
  }

  const malhasRoda: { o: Mesh; tras: boolean }[] = [];
  const geometria = (id: string, tras: boolean) => (id === RODA ? geometriaRodaOnibus(ficha.raioRoda, ficha.larguraPneu, tras, parado) : geometriaRoda(id, ficha.raioRoda, ficha.larguraPneu, parado));
  const criarRoda = (nome: string, x: number, z: number) => {
    const g = new Group();
    g.name = nome;
    g.rotation.order = 'YXZ';
    g.position.set(x, ficha.raioRoda, z);
    const o = new Mesh(geometria(RODA, z < 0), comuns.paleta);
    o.castShadow = o.receiveShadow = true;
    if (x < 0) o.rotation.y = Math.PI;
    malhasRoda.push({ o, tras: z < 0 });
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
  if (volante) {
    const o = new Mesh(volante, paleta);
    o.castShadow = o.receiveShadow = true;
    gVolante.add(o);
  }
  grupo.add(gVolante);

  const espelho = (nome: string, e: PoseEspelho) => {
    const o = new Mesh(planoEspelho(e), materialEspelho());
    o.name = nome;
    o.quaternion.setFromRotationMatrix(base(e.centro, e.normal));
    o.position.set(...(e.centro as [number, number, number]));
    o.visible = !parado;
    grupo.add(o);
    return o;
  };
  const retrovisores = {
    esquerdo: espelho('retrovisorEsquerdo', projeto.espelhos.esquerdo),
    direito: espelho('retrovisorDireito', projeto.espelhos.direito),
    interno: espelho('retrovisorInterno', projeto.espelhos.interno),
  };

  const painel = projeto.painel?.();
  if (painel) {
    painel.malha.name = 'painel';
    grupo.add(painel.malha);
    painel.definir({ velocidade: 0, rpm: 0, marcha: 'N' });
  }
  const portas = parado ? null : criarPortas(paleta, comuns.vidro);
  if (portas) grupo.add(...portas.malhas);

  const definirCor = (cor: string, acabamento: Acabamento = 'solido') => {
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
      const novas = malhasRoda.map(({ tras }) => geometria(id, tras));
      malhasRoda.forEach(({ o }, i) => (o.geometry = novas[i]!));
    },
    ...(painel && { definirPainel: (l: LeituraPainel) => painel.definir(l) }),
    portas: portas && { abrir: portas.abrir },
  };
}
