import { FogExp2, type Group, type MeshStandardMaterial, Scene, type WebGLRenderer } from 'three';
import { fiacaoDo } from '../mapa/fiacao';
import type { Mapa } from '../mapa/mapa';
import type { Objeto } from '../mapa/objetos';
import { ehRua } from '../mapa/pedacoRua';
import { alturaChao } from '../mapa/terreno';
import type { Avisar } from '../tela/carregando';
import { criarEstacionados, descartarGeometrias } from './carros';
import { criarCasas, criarFechos } from './casas';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from './ceu';
import { criarCalcadas, criarChao, pintarRua } from './chao';
import { criarHorizonte } from './horizonte';
import { Lampadas } from './luzes';
import { type Alvenaria, Malha, type MateriaisMalha, type Peca } from './malha';
import { type Materiais, criarMateriais } from './materiais';
import { criarMiudezas } from './miudezas';
import { criarLixeiras, criarPlacas, criarPostes } from './mobiliario';
import { Montador } from './montador';
import { criarPredio } from './predio';
import { Quebrados } from './quebra/quebrados';
import { criarRestaurante } from './restaurante';
import { criarMestre, criarVidro } from './superficie';
import { carregarTexturas } from './texturas';
import { criarArvores } from './vegetacao';

export interface Cenario {
  cena: Scene;
  sol: Sol;
  lampadas: Lampadas;
  /** Partes que atrapalham a câmera de cima. */
  telhados: Group;
  /** O que o carro derruba. */
  quebrados: Quebrados;
  /** Troca o mapa inteiro e devolve a memória do anterior. */
  vestir(mapa: Mapa): void;
  /** Põe os carros parados da rua no lugar dos que estavam. */
  estacionar(objetos: readonly Objeto[]): void;
  /** Some da câmera de cima, mas continua fazendo sombra. */
  mostrarFolhas(sim: boolean): void;
}

/** Um material só para quase tudo; o que é colado no chão ganha folga para não brigar com ele. */
function materiaisDaMalha(mestre: MeshStandardMaterial): MateriaisMalha {
  const tinta = mestre.clone();
  tinta.onBeforeCompile = mestre.onBeforeCompile;
  tinta.customProgramCacheKey = mestre.customProgramCacheKey;
  Object.assign(tinta, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  return { grosso: mestre, miudo: mestre, chao: mestre, longe: mestre, tinta, vidro: criarVidro(), folha: mestre, folhaBaixa: mestre, decalque: mestre };
}

export interface MapaMontado {
  grupo: Group;
  /** O que some na câmera de cima. */
  alto: Group;
  /** O que foi desenhado, para os testes conferirem contra a física. */
  pecas: Montador['pecas'];
  /** O que pode sair do lugar e onde há reboco para cair. */
  derrubaveis: readonly Peca[];
  alvenarias: readonly Alvenaria[];
}

/** Tudo que está parado no mapa. Separado da luz e do céu para os testes conferirem a colisão sem tela. */
export function montarMapa(m: Materiais, unicos: MateriaisMalha, mapa: Mapa, registrar = false): MapaMontado {
  const b = new Montador(registrar);
  const alto = new Montador(registrar);
  for (const { pedaco, lugar } of mapa.pecas) {
    const montar = () => {
      if (ehRua(pedaco)) {
        criarCalcadas(b.malha, pedaco, criarCasas(b.malha, pedaco));
        criarPostes(b, m, pedaco);
        criarPlacas(b, m, pedaco);
        criarLixeiras(b, m, pedaco);
        criarMiudezas(b, pedaco);
        criarArvores(b, m, pedaco);
        pintarRua(b, m, pedaco);
      }
      if (pedaco.id === 'jabuticabas') criarPredio(b.malha, alto.malha);
      if (pedaco.id === 'restaurante') criarRestaurante(b, m);
    };
    b.em(lugar, () => alto.em(lugar, montar));
  }
  criarFechos(b.malha, mapa);
  criarChao(b, m, mapa);
  const partes = () => [...b.malha.partes, ...alto.malha.partes].filter((p) => !/^(pista|calcada|quintal)/.test(p.nome)).map(({ geometria }) => ({ geometria, solido: true }));
  return { grupo: b.montar(unicos), alto: alto.montar(unicos), pecas: [...b.pecas, ...alto.pecas, ...partes()], derrubaveis: b.derrubaveis, alvenarias: b.malha.alvenarias };
}

export async function criarCenario(r: WebGLRenderer, avisar: Avisar): Promise<Cenario> {
  const cena = new Scene();
  cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
  cena.environment = criarAmbiente(r);
  cena.environmentIntensity = 0.75;
  const texturas = await carregarTexturas(r, (p) => void avisar(p * 0.8, 'Pintando o asfalto e os muros'));
  await avisar(0.85, 'Montando as casas');
  const m = criarMateriais();
  const unicos = materiaisDaMalha(criarMestre(texturas));
  const lampadas = new Lampadas();
  const quebrados = new Quebrados(m, alturaChao);
  cena.add(criarCeu(), lampadas.grupo, quebrados.grupo);
  let montado: { mapa: Mapa; grupos: Group[] } | null = null;
  let parados: ReturnType<typeof criarEstacionados> | null = null;
  const cenario: Cenario = {
    cena,
    lampadas,
    quebrados,
    sol: criarSol(cena),
    telhados: null as unknown as Group,
    vestir(mapa) {
      if (montado?.mapa === mapa) return;
      quebrados.largarTudo();
      for (const g of montado?.grupos ?? []) {
        cena.remove(g);
        descartarGeometrias(g);
      }
      const novo = montarMapa(m, unicos, mapa);
      const longe = new Malha();
      criarHorizonte(longe, mapa);
      cenario.telhados = novo.alto;
      montado = { mapa, grupos: [novo.grupo, novo.alto, longe.montar(unicos)] };
      cena.add(...montado.grupos);
      quebrados.registrar(novo.derrubaveis, fiacaoDo(mapa), novo.alvenarias);
      lampadas.usar(mapa.lampadas);
    },
    estacionar(objetos) {
      if (parados) {
        cena.remove(parados.grupo);
        parados.descartar();
      }
      parados = criarEstacionados(objetos);
      cena.add(parados.grupo);
    },
    mostrarFolhas(sim) {
      for (const f of [m.folhaVerde, m.folhaClara, m.folhaIpe, m.folhaPrimavera]) f.colorWrite = f.depthWrite = sim;
    },
  };
  return cenario;
}
