/** Estúdio de foto das pessoas: mesma luz da rua, chão quadriculado de meio metro para ver pé escorregando. */
import {
  ACESFilmicToneMapping, CanvasTexture, CircleGeometry, Mesh, MeshStandardMaterial, PCFShadowMap, PerspectiveCamera, RepeatWrapping, SRGBColorSpace, Scene, Vector3, WebGLRenderer,
} from 'three';
import { type ModeloCarro, carros } from '../src/carros';
import { COR_NEBLINA, criarAmbiente, criarSol } from '../src/cenario/ceu';
import * as aparencias from '../src/pessoas/aparencia';
import { type Aparencia, UNIFORMES, sortearAparencia, sortearCliente } from '../src/pessoas/aparencia';
import { carregarCorpo } from '../src/pessoas/corpo/dados';
import { Corpo3D } from '../src/pessoas/corpo3d';
import { criarEsqueleto } from '../src/pessoas/esqueleto';
import { Animador } from '../src/pessoas/anim/animador';
import type { NomeGesto } from '../src/pessoas/anim/gestos';
import { Armacao, Pose, deRumo, giro } from '../src/pessoas/anim/pose';
import { ABERTURA, Embarque, medirCabine, quemEmbarca } from '../src/pessoas/embarque';
import { abrir, portasDe } from '../src/pessoas/portas';

const r = new WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(innerWidth, innerHeight);
r.setPixelRatio(1);
r.toneMapping = ACESFilmicToneMapping;
r.toneMappingExposure = 0.8;
r.shadowMap.enabled = true;
r.shadowMap.type = PCFShadowMap;
document.body.append(r.domElement);
const cena = new Scene();
cena.background = COR_NEBLINA.clone().multiplyScalar(0.8);
cena.environment = criarAmbiente(r);
cena.environmentIntensity = 0.75;
const sol = criarSol(cena);
sol.seguir(new Vector3(0, 1, 0));
const tela = Object.assign(document.createElement('canvas'), { width: 128, height: 128 });
const g = tela.getContext('2d')!;
g.fillStyle = '#8d8a84';
g.fillRect(0, 0, 128, 128);
g.fillStyle = '#7b7873';
g.fillRect(0, 0, 64, 64);
g.fillRect(64, 64, 64, 64);
const piso = new CanvasTexture(tela);
piso.wrapS = piso.wrapT = RepeatWrapping;
piso.repeat.set(60, 60);
piso.colorSpace = SRGBColorSpace;
piso.anisotropy = 8;
const chao = new Mesh(new CircleGeometry(30, 64), new MeshStandardMaterial({ map: piso, roughness: 0.95 }));
chao.geometry.attributes.uv!.needsUpdate = true;
chao.rotation.x = -Math.PI / 2;
chao.receiveShadow = true;
cena.add(chao);
const camera = new PerspectiveCamera(30, innerWidth / innerHeight, 0.05, 100);

type Quem = number | string | Partial<Aparencia> | { cliente: number };
const aparenciaDe = (q: Quem): Aparencia => {
  if (typeof q === 'number') return sortearAparencia(q);
  if (typeof q === 'string') return UNIFORMES[q as keyof typeof UNIFORMES];
  if ('cliente' in q) return sortearCliente(q.cliente);
  return aparencias.aparencia(q);
};
let corpos: Corpo3D[] = [];
let carro: ModeloCarro | null = null;

const estudio = {
  cena, camera, r, corpos: () => corpos,
  /** Pessoas em fila, paradas, com os braços um pouco abertos. */
  fila(lista: Quem[], passo = 0.8, nivel = 0, rumo = 0) {
    corpos.forEach((c) => (cena.remove(c.malha), c.destruir()));
    const t = performance.now();
    corpos = lista.map((q, i) => {
      const a = aparenciaDe(q);
      const e = criarEsqueleto(a);
      const c = new Corpo3D(a, e, nivel);
      c.preparar(nivel);
      const p = new Pose();
      p.por('bracoE', giro(0, 0, 0.13));
      p.por('bracoD', giro(0, 0, -0.13));
      p.por('antebracoE', giro(-0.16));
      p.por('antebracoD', giro(-0.16));
      for (const o of ['sacolaE', 'sacolaD', 'celular', 'chave', 'nota'] as const) p.esticar(o, 0);
      const ar = new Armacao(e);
      const onde = [((lista.length - 1) / 2 - i) * passo, 0, 0] as const;
      ar.resolver(p, onde, deRumo(rumo));
      c.mostrar(ar, onde);
      cena.add(c.malha);
      return c;
    });
    return { ms: Math.round((performance.now() - t) / lista.length), triangulos: corpos.map((c) => c.malha.geometry.index!.count / 3) };
  },
  /** Uma pessoa em vários instantes, lado a lado. `v` em m/s ou função do tempo; a câmera anda junto. */
  tira(o: { quem: Quem; v?: number | [number, number][]; gesto?: NomeGesto; tempos: number[]; vista?: [number, number, number]; alvo?: number; fov?: number; colunas?: number; sacolas?: boolean; vira?: number; olhar?: [number, number, number]; re?: boolean }) {
    corpos.forEach((c) => (cena.remove(c.malha), c.destruir()));
    const a = aparenciaDe(o.quem);
    const e = criarEsqueleto(a);
    const corpo = new Corpo3D(a, e, 0);
    corpo.preparar(0);
    corpos = [corpo];
    cena.add(corpo.malha);
    const an = new Animador(e, a, 5, () => 0);
    if (o.sacolas) an.sacolas.E = an.sacolas.D = 1;
    if (o.olhar) an.olhar = o.olhar;
    const rumo0 = Math.PI - 0.5;
    const c = { x: 0, y: 0, z: 0, rumo: rumo0, vx: 0, vz: 0 };
    an.colocar(c);
    const veloz = (t: number) => {
      if (typeof o.v !== 'object') return o.v ?? 0;
      let v = 0;
      for (const [quando, quanto] of o.v) if (t >= quando) v = quanto;
      return v;
    };
    let v = veloz(0);
    let t = 0;
    const dt = 1 / 60;
    const colunas = o.colunas ?? o.tempos.length;
    const linhas = Math.ceil(o.tempos.length / colunas);
    const [w, h] = [innerWidth / colunas, innerHeight / linhas];
    r.setScissorTest(true);
    o.tempos.forEach((quando, i) => {
      while (t < quando) {
        t += dt;
        v += Math.max(-3 * dt, Math.min(3 * dt, veloz(t) - v));
        c.rumo += (o.vira ?? 0) * dt;
        c.vx = Math.sin(c.rumo) * v;
        c.vz = Math.cos(c.rumo) * v;
        c.x += c.vx * dt;
        c.z += c.vz * dt;
        if (o.gesto && t > 0.3) an.fazer(o.gesto);
        an.atualizar(dt, c);
      }
      corpo.mostrar(an.armacao, [c.x, 0.9, c.z]);
      sol.seguir(new Vector3(c.x, 1, c.z));
      const [lado, alto, longe] = o.vista ?? [4.5, 1.1, 0];
      const [s, q] = [Math.sin(rumo0), Math.cos(rumo0)];
      camera.fov = o.fov ?? 26;
      camera.aspect = w / h;
      camera.position.set(c.x + q * lado + s * longe, alto, c.z - s * lado + q * longe);
      camera.lookAt(c.x, o.alvo ?? 0.88, c.z);
      camera.updateProjectionMatrix();
      const [vx, vy] = [(i % colunas) * w, innerHeight - (Math.floor(i / colunas) + 1) * h];
      r.setViewport(vx, vy, w, h);
      r.setScissor(vx, vy, w, h);
      r.render(cena, camera);
    });
    r.setScissorTest(false);
    r.setViewport(0, 0, innerWidth, innerHeight);
  },
  /** Entrar ou sair do carro em vários instantes (de 0 a 1), com a câmera parada. */
  embarcar(o: { id: string; quem: Quem; lado?: 'E' | 'D'; sentido?: 'entrar' | 'sair'; folga?: number; abre?: number; instantes: number[]; de: [number, number, number]; para: [number, number, number]; fov?: number; colunas?: number }) {
    estudio.carro(o.id, 0);
    const item = carros.find((c) => c.ficha.id === o.id)!;
    const portas = portasDe(carro!, item.ficha)!;
    const a = aparenciaDe(o.quem);
    const e = criarEsqueleto(a);
    const corpo = new Corpo3D(a, e, 0);
    corpo.preparar(0);
    corpos = [corpo];
    cena.add(corpo.malha);
    const an = new Animador(e, a, 5, () => 0);
    const lado = o.lado ?? 'E';
    const b = new Embarque(o.sentido ?? 'entrar', lado, { c: medirCabine(carro!, item.ficha, portas.E), ...quemEmbarca(e), fora: 0, folga: o.folga ?? 2, abre: o.abre ?? ABERTURA });
    const colunas = o.colunas ?? 4;
    const linhas = Math.ceil(o.instantes.length / colunas);
    const [w, h] = [innerWidth / colunas, innerHeight / linhas];
    r.setScissorTest(true);
    let t = 0;
    o.instantes.forEach((u, i) => {
      while (t < u * b.total) {
        t += 1 / 60;
        b.avancar(1 / 60);
        an.encaixar(1 / 60, b.agora.corpo);
      }
      const { corpo: c, porta } = b.agora;
      an.encaixar(1 / 60, c);
      abrir(portas[lado], porta);
      corpo.mostrar(an.armacao, c.quadril);
      camera.fov = o.fov ?? 40;
      camera.aspect = w / h;
      camera.position.set(...o.de);
      camera.lookAt(...o.para);
      camera.updateProjectionMatrix();
      const [vx, vy] = [(i % colunas) * w, innerHeight - (Math.floor(i / colunas) + 1) * h];
      r.setViewport(vx, vy, w, h);
      r.setScissor(vx, vy, w, h);
      r.render(cena, camera);
    });
    r.setScissorTest(false);
    r.setViewport(0, 0, innerWidth, innerHeight);
  },
  /** Um carro da garagem na origem, com as portas nesta abertura. */
  carro(id: string, aberturaE: number, aberturaD = 0) {
    corpos.forEach((c) => (cena.remove(c.malha), c.destruir()));
    corpos = [];
    if (carro) cena.remove(carro.grupo);
    const item = carros.find((c) => c.ficha.id === id)!;
    carro = item.criar(item.ficha);
    carro.grupo.traverse((o) => (o.castShadow = true));
    const t = performance.now();
    const portas = portasDe(carro, item.ficha);
    const ms = Math.round(performance.now() - t);
    if (portas) {
      abrir(portas.E, aberturaE);
      abrir(portas.D, aberturaD);
    }
    cena.add(carro.grupo);
    return { ms, eixo: portas?.E.eixo, ponta: portas?.E.ponta, macaneta: portas?.E.macaneta };
  },
  foto(de: [number, number, number], para: [number, number, number], fov = 30) {
    camera.fov = fov;
    camera.aspect = innerWidth / innerHeight;
    camera.position.set(...de);
    camera.lookAt(...para);
    camera.updateProjectionMatrix();
    r.render(cena, camera);
  },
};
declare global {
  interface Window {
    estudio: typeof estudio;
  }
}
await carregarCorpo('/');
window.estudio = estudio;
