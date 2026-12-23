import { FogExp2, type Group, type Material, Scene, type WebGLRenderer } from 'three';
import { ehRestaurante } from '../lugares/restaurante/frente';
import { LOTE } from '../lugares/restaurante/medidas';
import type { Mapa } from '../mapa/mapa';
import { ehRua } from '../mapa/pedacoRua';
import { alturaChao } from '../mapa/terreno';
import type { Avisar } from '../tela/carregando';
import { descartarGeometrias } from './carros';
import { criarCasas, criarFechos, criarFundos } from './casas';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from './ceu';
import { criarCalcadas, criarChao, pintarRua } from './chao';
import { criarHorizonte } from './horizonte';
import { Lampadas, pouparLampadas } from './luzes';
import { Malha, type MateriaisMalha } from './malha';
import { type Materiais, criarMateriais } from './materiais';
import { criarPlacas } from './mobiliario';
import { Montador } from './montador';
import { criarPredio } from './predio';
import { type Desenhadas, Quebrados } from './quebra/quebrados';
import { criarRestaurante } from './restaurante';
import { criarCoisas } from './rua/coisas';
import { criarEscritos } from './rua/escritos';
import { criarManchas } from './rua/manchas';
import { criarPostes } from './rua/postes';
import { acompanhar, criarMestre, criarVidro } from './superficie';
import { type Texturas, carregarTexturas } from './texturas';
import { criarFolhagem } from './plantas/folhagem';
import { criarArvores, criarMato } from './vegetacao';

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
  /** Some da câmera de cima, mas continua fazendo sombra. */
  mostrarFolhas(sim: boolean): void;
}

/** Um material só para quase tudo; o que é colado no chão ganha folga para não brigar com ele. */
export function materiaisDaMalha(texturas: Texturas): MateriaisMalha {
  pouparLampadas();
  const mestre = criarMestre(texturas);
  const folha = criarFolhagem(texturas.folhas);
  const copiar = <T extends Material>(de: T): T => Object.assign(de.clone(), { onBeforeCompile: de.onBeforeCompile, customProgramCacheKey: de.customProgramCacheKey });
  const noChao = { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 };
  return { grosso: mestre, miudo: mestre, chao: mestre, longe: mestre, tinta: Object.assign(copiar(mestre), noChao), vidro: criarVidro(), escrito: criarEscritos(), folha, folhaBaixa: copiar(folha), mato: copiar(folha), folhaLonge: copiar(folha), caidas: Object.assign(copiar(folha), noChao) };
}

export interface MapaMontado extends Desenhadas {
  grupo: Group;
  /** O que some na câmera de cima. */
  alto: Group;
  /** O que foi desenhado, para os testes conferirem contra a física. */
  pecas: Montador['pecas'];
}

/** Tudo que está parado no mapa. Separado da luz e do céu para os testes conferirem a colisão sem tela. */
export function montarMapa(m: Materiais, unicos: MateriaisMalha, mapa: Mapa, registrar = false): MapaMontado {
  const b = new Montador(registrar);
  const alto = new Montador(registrar);
  for (const { pedaco, lugar } of mapa.pecas) {
    const montar = () => {
      if (ehRua(pedaco)) {
        const lotes = criarCasas(b.malha, pedaco);
        criarCalcadas(b.malha, pedaco, lotes);
        criarMato(b.malha, pedaco, lotes);
        criarPostes(b.malha, pedaco, lotes);
        criarCoisas(b.malha, pedaco);
        criarPlacas(b, m, pedaco);
        criarArvores(b.malha, pedaco);
        criarManchas(b.malha, pedaco);
        pintarRua(b, m, pedaco);
      }
      if (pedaco.id === 'jabuticabas') criarPredio(b.malha, alto.malha);
      if (!ehRestaurante(pedaco)) return;
      criarRestaurante(b, m, pedaco.frente);
      // na cidade, quem mora atrás já está lá
      if (mapa.pecas.length > 1) criarFundos(b, LOTE);
    };
    b.em(lugar, () => alto.em(lugar, montar));
  }
  criarFechos(b.malha, mapa);
  criarChao(b, mapa);
  const partes = () => [...b.malha.partes, ...alto.malha.partes].filter((p) => !/^(pista|calcada|quintal)/.test(p.nome)).map(({ geometria }) => ({ geometria, solido: true }));
  return { grupo: b.montar(unicos), alto: alto.montar(unicos), pecas: [...b.pecas, ...alto.pecas, ...partes()], derrubaveis: b.malha.derrubaveis, vaos: b.malha.vaos, alvenarias: b.malha.alvenarias };
}

/** `primeiro` é o mapa da abertura: ele é montado enquanto as texturas baixam, e `aoMontar` já pode mandar compilar. */
export async function criarCenario(r: WebGLRenderer, avisar: Avisar, primeiro: Mapa, aoMontar: (c: Cenario) => void): Promise<Cenario> {
  const cena = new Scene();
  acompanhar(cena);
  cena.fog = new FogExp2(COR_NEBLINA, 0.0036);
  cena.environment = criarAmbiente(r);
  cena.environmentIntensity = 0.75;
  let cenario!: Cenario;
  await carregarTexturas(r, (p) => void avisar(p * 0.8, 'Pintando o asfalto e os muros'), undefined, async (texturas) => {
    await avisar(0.1, 'Montando as casas');
    cenario = montarCenario(cena, texturas);
    cenario.vestir(primeiro);
    await avisar(0.2, 'Pintando o asfalto e os muros');
    aoMontar(cenario);
  });
  return cenario;
}

function montarCenario(cena: Scene, texturas: Texturas): Cenario {
  const m = criarMateriais();
  const unicos = materiaisDaMalha(texturas);
  const lampadas = new Lampadas();
  const quebrados = new Quebrados(alturaChao);
  cena.add(criarCeu(), lampadas.grupo, quebrados.grupo);
  let montado: { mapa: Mapa; grupos: Group[] } | null = null;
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
      quebrados.registrar(novo);
      lampadas.usar(mapa.lampadas);
    },
    mostrarFolhas(sim) {
      unicos.folha.colorWrite = unicos.folha.depthWrite = sim;
    },
  };
  return cenario;
}
