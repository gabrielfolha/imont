import { BoxGeometry, CircleGeometry, FogExp2, type Group, Mesh, MeshStandardMaterial, Scene, type WebGLRenderer } from 'three';
import type { Mapa } from '../mapa/mapa';
import type { Objeto } from '../mapa/objetos';
import type { Pedaco } from '../mapa/pedaco';
import type { PedacoRua } from '../mapa/pedacoRua';
import type { Avisar } from '../tela/carregando';
import { criarEstacionados, descartarGeometrias } from './carros';
import { criarCasas, criarFechos } from './casas';
import { COR_NEBLINA, type Sol, criarAmbiente, criarCeu, criarSol } from './ceu';
import { criarChao, pintarRua } from './chao';
import { Lampadas } from './luzes';
import { type Materiais, criarMateriais } from './materiais';
import { criarLixeiras, criarPlacas, criarPostes } from './mobiliario';
import { Montador } from './montador';
import { criarPredio } from './predio';
import { criarRestaurante } from './restaurante';
import { sorteio } from './ruido';
import { criarArvores } from './vegetacao';

export interface Cenario {
  cena: Scene;
  sol: Sol;
  lampadas: Lampadas;
  /** Partes que atrapalham a câmera de cima. */
  telhados: Group;
  /** Troca o mapa inteiro e devolve a memória do anterior. */
  vestir(mapa: Mapa): void;
  /** Põe os carros parados da rua no lugar dos que estavam. */
  estacionar(objetos: readonly Objeto[]): void;
  /** Some da câmera de cima, mas continua fazendo sombra. */
  mostrarFolhas(sim: boolean): void;
}

/** Prédios ao longe, só silhueta e janelas, perdidos na neblina do fim de tarde. */
function criarHorizonte(b: Montador, m: Materiais, { limites: l }: Mapa, base: number): void {
  const r = sorteio(321);
  const torre = (x: number, z: number, y: number) => {
    const [largura, a, c] = [9 + r() * 9, 14 + r() * 34, 9 + r() * 9];
    const g = new BoxGeometry(largura, a, c);
    const uv = g.attributes.uv!;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.round(largura / 12), uv.getY(i) * Math.round(a / 22));
    b.por(m.longe, g, x, y + a / 2, z, { sombra: false, recebe: false, solido: false });
  };
  const [longe, meio, vao] = [42, (l.x0 + l.x1) / 2, l.x1 - l.x0 + 120];
  for (let i = 0; i < 26; i++) torre(l.x0 - longe - r() * 90, l.z0 - 62 + r() * (l.z1 - l.z0 + 148), base);
  for (let i = 0; i < 26; i++) torre(l.x1 + longe + r() * 90, l.z0 - 62 + r() * (l.z1 - l.z0 + 148), base);
  for (let i = 0; i < 12; i++) torre(meio - vao / 2 + (i * vao) / 11, l.z1 + 61 + r() * 40, base + 6);
  for (let i = 0; i < 12; i++) torre(meio - vao / 2 + (i * vao) / 11, l.z0 - 47 - r() * 40, base);
}

const ehRua = (p: Pedaco): p is PedacoRua => 'config' in p;

export interface MapaMontado {
  grupo: Group;
  /** O que some na câmera de cima. */
  alto: Group;
  pecas: Montador['pecas'];
}

/** Tudo que está parado no mapa. Separado da luz e do céu para os testes conferirem a colisão sem tela. */
export function montarMapa(m: Materiais, mapa: Mapa, registrar = false): MapaMontado {
  const b = new Montador(registrar);
  const alto = new Montador(registrar);
  for (const { pedaco, lugar } of mapa.pecas) {
    const montar = () => {
      if (ehRua(pedaco)) {
        criarCasas(b, m, pedaco);
        criarPostes(b, m, pedaco);
        criarPlacas(b, m, pedaco);
        criarLixeiras(b, m, pedaco);
        criarArvores(b, m, pedaco);
        pintarRua(b, m, pedaco);
      }
      if (pedaco.id === 'jabuticabas') criarPredio(b, alto, m);
      if (pedaco.id === 'restaurante') criarRestaurante(b, m);
    };
    b.em(lugar, () => alto.em(lugar, montar));
  }
  criarFechos(b, m, mapa);
  const grupo = b.montar();
  grupo.add(criarChao(m, mapa));
  return { grupo, alto: alto.montar(), pecas: [...b.pecas, ...alto.pecas] };
}

export async function criarCenario(r: WebGLRenderer, avisar: Avisar): Promise<Cenario> {
  const cena = new Scene();
  cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
  cena.environment = criarAmbiente(r);
  cena.environmentIntensity = 0.75;
  const m = await criarMateriais((p) => avisar(p * 0.8, 'Pintando o asfalto e os muros'));
  m.ambiente = cena.environment;
  await avisar(0.85, 'Montando as casas');
  const lampadas = new Lampadas();
  // terra em volta, para o olho nunca ver o fim do mapa
  const longe = new Mesh(new CircleGeometry(400, 40), new MeshStandardMaterial({ color: '#8b7a63', roughness: 1 }));
  longe.rotation.x = -Math.PI / 2;
  cena.add(criarCeu(), longe, lampadas.grupo);
  let montado: { mapa: Mapa; grupos: Group[] } | null = null;
  let parados: ReturnType<typeof criarEstacionados> | null = null;
  const cenario: Cenario = {
    cena,
    lampadas,
    sol: criarSol(cena),
    telhados: null as unknown as Group,
    vestir(mapa) {
      if (montado?.mapa === mapa) return;
      for (const g of montado?.grupos ?? []) {
        cena.remove(g);
        descartarGeometrias(g);
      }
      const novo = montarMapa(m, mapa);
      const base = mapa.malhas().reduce((y, f) => f.posicoes.reduce((q, v, i) => (i % 3 === 1 && v < q ? v : q), y), 0);
      longe.position.y = base - 0.55;
      const b = new Montador();
      criarHorizonte(b, m, mapa, base);
      const horizonte = b.montar();
      cenario.telhados = novo.alto;
      montado = { mapa, grupos: [novo.grupo, novo.alto, horizonte] };
      cena.add(...montado.grupos);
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
