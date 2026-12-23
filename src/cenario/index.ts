import { BoxGeometry, CircleGeometry, FogExp2, type Group, Mesh, MeshStandardMaterial, Scene, type WebGLRenderer } from 'three';
import type { Avisar } from '../tela/carregando';
import type { Objeto } from '../mapa/objetos';
import { criarFiacao } from '../mapa/fiacao';
import { RUA, alturaRua } from '../mapa/rua';
import { alturaChao } from '../mapa/terreno';
import { criarEstacionados } from './carros';
import { criarCasas } from './casas';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from './ceu';
import { criarChao } from './chao';
import { type Materiais, criarMateriais } from './materiais';
import { criarMiudezas } from './miudezas';
import { criarLixeiras, criarPlacas, criarPostes } from './mobiliario';
import { Montador, type Peca } from './montador';
import { criarPredio } from './predio';
import { Quebrados } from './quebra/quebrados';
import { sorteio } from './ruido';
import { criarArvores } from './vegetacao';

export interface Cenario {
  cena: Scene;
  sol: Sol;
  /** Partes que atrapalham a câmera de cima. */
  telhados: Group;
  /** Põe os carros parados da rua no lugar dos que estavam. */
  estacionar(objetos: readonly Objeto[]): void;
  /** O que o carro derruba. */
  quebrados: Quebrados;
  /** Some da câmera de cima, mas continua fazendo sombra. */
  mostrarFolhas(sim: boolean): void;
}

/** Prédios ao longe, só silhueta e janelas, perdidos na neblina do fim de tarde. */
function criarHorizonte(b: Montador, m: Materiais): void {
  const r = sorteio(321);
  const torre = (x: number, z: number, base: number) => {
    const [l, a, c] = [9 + r() * 9, 14 + r() * 34, 9 + r() * 9];
    const g = new BoxGeometry(l, a, c);
    const uv = g.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(l / 12), uv.getY(i) * Math.round(a / 22));
    b.por(m.longe, g, x, base + a / 2, z, { sombra: false, recebe: false, solido: false });
  };
  for (let i = 0; i < 26; i++) torre(-60 - r() * 90, -110 + r() * 300, 0);
  for (let i = 0; i < 26; i++) torre(60 + r() * 90, -110 + r() * 300, 0);
  for (let i = 0; i < 12; i++) torre(-60 + i * 11, 165 + r() * 40, alturaRua(RUA.zFim) - 2);
  for (let i = 0; i < 12; i++) torre(-60 + i * 11, -95 - r() * 40, 0);
}

/** Peças paradas da rua. Separado da luz e do céu para os testes conferirem a colisão sem tela. */
export function montarRua(m: Materiais, registrar = false): { grupo: Group; pecas: Montador['pecas']; derrubaveis: Peca[] } {
  const b = new Montador(registrar);
  criarCasas(b, m);
  criarPostes(b, m);
  criarPlacas(b, m);
  criarLixeiras(b, m);
  criarMiudezas(b, m);
  criarArvores(b, m);
  criarHorizonte(b, m);
  return { grupo: b.montar(), pecas: b.pecas, derrubaveis: b.derrubaveis };
}

export async function criarCenario(r: WebGLRenderer, avisar: Avisar): Promise<Cenario> {
  const cena = new Scene();
  cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
  cena.environment = criarAmbiente(r);
  cena.environmentIntensity = 0.75;
  const m = await criarMateriais((p) => avisar(p * 0.8, 'Pintando o asfalto e os muros'));
  await avisar(0.85, 'Montando as casas');
  const rua = montarRua(m);
  const predio = criarPredio(m, cena.environment);
  const quebrados = new Quebrados(m, alturaChao, rua.derrubaveis, criarFiacao());
  cena.add(criarCeu(), criarChao(m), rua.grupo, quebrados.grupo, predio.terreo, predio.alto, predio.luz);
  // terra em volta, para o olho nunca ver o fim do mapa
  const longe = new Mesh(new CircleGeometry(400, 40), new MeshStandardMaterial({ color: '#8b7a63', roughness: 1 }));
  longe.rotation.x = -Math.PI / 2;
  longe.position.y = -0.6;
  cena.add(longe);
  let parados: Group | null = null;
  return {
    cena,
    quebrados,
    estacionar(objetos) {
      if (parados) cena.remove(parados);
      cena.add((parados = criarEstacionados(objetos)));
    },
    sol: criarSol(cena),
    telhados: predio.alto,
    mostrarFolhas(sim) {
      for (const f of [m.folhaVerde, m.folhaClara, m.folhaIpe, m.folhaPrimavera]) f.colorWrite = f.depthWrite = sim;
    },
  };
}
