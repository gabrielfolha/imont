/** Cruzamento de teste: faróis, carros, ônibus e gente em quatro esquinas tortas, sem o jogo nem a cidade. */
import { ACESFilmicToneMapping, FogExp2, PCFShadowMap, PerspectiveCamera, Scene, Vector3, WebGLRenderer } from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { COR_NEBLINA, criarAmbiente, criarCeu, criarSol } from '../src/cenario/ceu';
import { materiaisDaMalha } from '../src/cenario/index';
import { criarMateriais } from '../src/cenario/materiais';
import { carregarTexturas } from '../src/cenario/texturas';
import { criarComPortas } from '../src/carros/onibus';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { Elenco } from '../src/pessoas/elenco';
import { Gente } from '../src/pessoas/gente3d';
import { Multidao } from '../src/pessoas/mente/multidao';
import { Estorvos, type Forma2, vistoDeCima } from '../src/pessoas/mente/plano';
import { Baloes } from '../src/tela/baloes';
import { Medidor } from '../src/tela/medidor';
import { LINHA, NOS, RUAS, bairroDeTeste } from '../src/transito/bairro-teste';
import { Convivio } from '../src/transito/convivio';
import { TransitoNaTela } from '../src/transito/desenho';
import { modelosDaRua } from '../src/transito/modelos';
import { PontosNaRua } from '../src/transito/ponto3d';
import { SemaforosNaRua } from '../src/transito/semaforo3d';
import { ateOFim } from '../src/vida/servicos';
import { Transito } from '../src/transito/transito';
import { alturaDoBairro, desenharBairro } from './bairro3d';

const q = new URLSearchParams(location.search);
const [CARROS, PESSOAS, ESPELHOS] = [Number(q.get('carros') ?? 11), Number(q.get('gente') ?? 25), Number(q.get('espelhos') ?? 0)];

const r = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: q.has('foto') });
r.setPixelRatio(Math.min(2, devicePixelRatio));
r.setSize(innerWidth, innerHeight);
r.toneMapping = ACESFilmicToneMapping;
r.toneMappingExposure = 0.8;
r.shadowMap.enabled = true;
r.shadowMap.type = PCFShadowMap;
r.info.autoReset = false;
document.body.append(r.domElement);
const cena = new Scene();
cena.fog = new FogExp2(COR_NEBLINA, 0.0052);
cena.environment = criarAmbiente(r);
cena.environmentIntensity = 0.75;
const sol = criarSol(cena);
cena.add(criarCeu());
const camera = new PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 400);
camera.position.set(-13, 7, -15);
const giro = new OrbitControls(camera, r.domElement);
giro.target.set(1, 0.5, 1);

const bairro = bairroDeTeste();
const altura = alturaDoBairro(bairro);
cena.add(desenharBairro(bairro, NOS, RUAS, criarMateriais(), materiaisDaMalha(await carregarTexturas(r, () => undefined))));

const pontos = new PontosNaRua(altura);
ateOFim(pontos.trocar(bairro));
cena.add(pontos.grupo);
const multidao = new Multidao(bairro.aPe, new Estorvos([...pontos.firmes.map(vistoDeCima), ...bairro.postes.flatMap((p) => [p.direita, p.esquerda]).map(([x, z]): Forma2 => ({ tipo: 'circulo', x, z, r: 0.13 }))]), 5);
const { passeios } = bairro.aPe;
const perto = passeios.filter((p) => Math.hypot(p.pontos[0]![0], p.pontos[0]![2]) < 90);
for (let i = 0; i < PESSOAS; i++) {
  const p = perto[(i * 7) % perto.length]!;
  const onde = multidao.caminhos.ir({ passeio: p.id, metros: 0.2 }, { passeio: p.id, metros: 40 })!.em((i * 5.3) % 30);
  const quem = multidao.por(sortearAparencia(i + 40), onde.x, onde.z, 0);
  if (i % 6 === 0) quem.sacolas = { E: 1, D: 0 };
}
multidao.foco = { x: 4, z: 6, raio: 40 };
let piso = altura;
const gente = new Gente(multidao, (x, z) => piso(x, z));
cena.add(gente.grupo);

const transito = new Transito(bairro, 4);
const naTela = new TransitoNaTela(transito, altura);
const modelos = await modelosDaRua();
for (let i = 0; i < CARROS - 1; i++) naTela.por(modelos[i % modelos.length]!);
const onibus = naTela.porOnibus(criarComPortas(), [LINHA]);
transito.espalhar();
const elenco = new Elenco(gente);
const passageiros = naTela.passageiros(onibus, elenco);
ateOFim(passageiros.tecer());
piso = passageiros.altura;
cena.add(naTela.grupo);
const farois = new SemaforosNaRua(altura);
ateOFim(farois.trocar(bairro.postes, bairro.farois));
cena.add(farois.grupo);
const convivio = new Convivio(transito, multidao, bairro.aPe.travessias);
const baloes = new Baloes();
Object.assign(baloes.raiz.style, { position: 'fixed', inset: '0' });
document.body.append(baloes.raiz);
const medidor = new Medidor(r.getContext() as WebGL2RenderingContext);
const espelho = new PerspectiveCamera(30, 2, 0.1, 200);

function quadro(dt: number, desenhar = true): void {
  convivio.avancar(dt, [], null);
  elenco.passo(dt);
  if (!desenhar) return;
  gente.atualizar(dt, camera.position);
  naTela.atualizar(dt);
  farois.atualizar(transito.tempo);
  sol.seguir(giro.target);
  baloes.atualizar(gente.falantes(), camera, innerWidth, innerHeight);
  r.info.reset();
  for (let i = 0; i < ESPELHOS; i++) {
    espelho.position.copy(camera.position);
    espelho.rotation.set(0, i * 2.1, 0);
    r.setViewport(i * 330, 0, 320, 160);
    r.setScissor(i * 330, 0, 320, 160);
    r.setScissorTest(true);
    r.render(cena, espelho);
    r.shadowMap.autoUpdate = false;
  }
  r.setScissorTest(false);
  r.setViewport(0, 0, innerWidth, innerHeight);
  r.render(cena, camera);
  r.shadowMap.autoUpdate = true;
}

const lousa = new Vector3();
/** Leva a câmera a um motorista: `de` e `para` contam metros a partir do meio dele, com Z para a frente. */
const acompanhar = (id: number, de: readonly [number, number, number], para: readonly [number, number, number], fov = 45): void => {
  const p = transito.motoristas[id]!.pose;
  const ir = ([x, y, z]: readonly [number, number, number]): [number, number, number] => lousa.set(x, y, z).applyAxisAngle(new Vector3(0, 1, 0), p.rumo).add(new Vector3(p.x, 0, p.z)).toArray();
  olhar(ir(de), ir(para), fov);
};
const olhar = (de: readonly [number, number, number], para: readonly [number, number, number], fov = 45): void => {
  camera.position.set(...de);
  giro.target.set(...para);
  camera.fov = fov;
  camera.updateProjectionMatrix();
  camera.lookAt(new Vector3(...para));
};

let antes = 0;
function laco(agora: number): void {
  const dt = Math.min(0.05, (agora - antes) / 1000);
  antes = agora;
  medidor.comecar(agora);
  giro.update();
  quadro(dt);
  medidor.terminar();
}
addEventListener('resize', () => {
  r.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
});
if (!q.has('foto')) r.setAnimationLoop(laco);
Object.assign(window, { cruzamento: { transito, multidao, gente, naTela, bairro, medidor, quadro, olhar, acompanhar, camera, info: () => r.info.render, rodar: () => r.setAnimationLoop(laco), parar: () => r.setAnimationLoop(null) } });
