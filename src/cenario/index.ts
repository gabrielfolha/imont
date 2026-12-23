import { type BufferGeometry, FogExp2, type Group, type MeshStandardMaterial, type PointLight, Scene, type WebGLRenderer } from 'three';
import type { Objeto } from '../mapa/objetos';
import { RUA, alturaRua } from '../mapa/rua';
import type { Avisar } from '../tela/carregando';
import { criarEstacionados } from './carros';
import { criarCasas } from './casas';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from './ceu';
import { criarChao } from './chao';
import { criarHorizonte } from './horizonte';
import { Malha, type MateriaisMalha } from './malha';
import { type Materiais, criarMateriais } from './materiais';
import { criarLixeiras, criarPlacas, criarPostes } from './mobiliario';
import { Montador } from './montador';
import { criarPredio } from './predio';
import { criarMestre, criarVidro } from './superficie';
import { carregarTexturas } from './texturas';
import { criarArvores } from './vegetacao';

export interface Cenario {
  cena: Scene;
  sol: Sol;
  /** Partes que atrapalham a câmera de cima. */
  telhados: Group;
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

/** Uma parte do que foi desenhado, para os testes conferirem contra a física. */
export interface Peca {
  nome: string;
  solido: boolean;
  geometria: BufferGeometry;
}

export interface RuaMontada {
  grupo: Group;
  /** Andares do prédio da garagem: somem na câmera de cima. */
  alto: Group;
  luz: PointLight;
  pecas: Peca[];
}

/** Tudo que está parado na rua. Separado da luz e do céu para os testes conferirem a colisão sem tela. */
export function montarRua(m: Materiais, unicos: MateriaisMalha, registrar = false): RuaMontada {
  const malha = new Malha(registrar);
  const alto = new Malha(registrar);
  const lotes = criarCasas(malha);
  criarChao(malha, lotes);
  const luz = criarPredio(malha, alto);
  const longe = new Malha();
  criarHorizonte(longe, { x: RUA.fundo + 5.5, z0: RUA.zInicio - 10, z1: RUA.zFim + 10, alturaEm: alturaRua });
  const b = new Montador(registrar);
  criarPostes(b, m);
  criarPlacas(b, m);
  criarLixeiras(b, m);
  criarArvores(b, m);
  const grupo = b.montar();
  grupo.add(malha.montar(unicos), longe.montar(unicos));
  const doAlto = alto.montar(unicos);
  const partes = [...malha.partes, ...alto.partes].filter((p) => !/^(pista|calcada|quintal|pintura)/.test(p.nome));
  return { grupo, alto: doAlto, luz, pecas: [...partes.map((p) => ({ ...p, solido: true })), ...b.pecas.map((p) => ({ ...p, nome: 'mobiliário' }))] };
}

export async function criarCenario(r: WebGLRenderer, avisar: Avisar): Promise<Cenario> {
  const cena = new Scene();
  cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
  cena.environment = criarAmbiente(r);
  cena.environmentIntensity = 0.75;
  const texturas = await carregarTexturas(r, (p) => void avisar(p * 0.7, 'Pintando o asfalto e os muros'));
  await avisar(0.75, 'Montando as casas');
  const m = criarMateriais();
  const mestre = criarMestre(texturas);
  const rua = montarRua(m, materiaisDaMalha(mestre));
  cena.add(criarCeu(), rua.grupo, rua.alto, rua.luz);
  let parados: Group | null = null;
  return {
    cena,
    estacionar(objetos) {
      if (parados) cena.remove(parados);
      cena.add((parados = criarEstacionados(objetos)));
    },
    sol: criarSol(cena),
    telhados: rua.alto,
    mostrarFolhas(sim) {
      for (const f of [m.folhaVerde, m.folhaClara, m.folhaIpe, m.folhaPrimavera]) f.colorWrite = f.depthWrite = sim;
    },
  };
}
