import { PerspectiveCamera, Scene, Vector3 } from 'three';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Bordo } from '../src/bordo';
import { carros, hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import type { V3 } from '../src/fisica/matematica';
import { assentar } from '../src/mapa/objetos';
import { APe } from '../src/pessoas/a-pe';
import type { Animador } from '../src/pessoas/anim/animador';
import { type Armacao, Pose } from '../src/pessoas/anim/pose';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { Gente } from '../src/pessoas/gente3d';
import { Multidao } from '../src/pessoas/mente/multidao';
import { Estorvos } from '../src/pessoas/mente/plano';
import { posicionar } from '../src/tela/carro';
import { NADA, jolt, novaPartida } from './apoio';

const DT = 1 / 60;
let J: Jolt;
beforeAll(async () => {
  J = await jolt();
});

const ANDANDO = { frente: 1, lado: 0, correr: false };
const longe = (a: V3, b: V3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Os dois braços pendem ao lado do corpo: mão na altura da coxa, sem ir para a frente nem para os lados. */
function bracosSoltos(a: Armacao): boolean {
  const quadril = a.onde('quadril');
  return (['maoE', 'maoD'] as const).every((m) => {
    const [x, y, z] = a.onde(m);
    return y < quadril[1] + 0.06 && y > quadril[1] - 0.35 && Math.hypot(x - quadril[0], z - quadril[2]) < 0.4;
  });
}

describe('no menu, com o jogo parado', () => {
  const item = carros.find((c) => c.ficha.id === hatch91.id)!;
  /** Como a página abre: o carro é desenhado com ele ao volante, e só depois ele aparece de pé na calçada. */
  function abrir() {
    const p = novaPartida(J, item.ficha);
    const modelo = item.criar(item.ficha);
    const { pos, rot } = assentar(p.ficha, 0, 12, 0, p.palco.mapa.altura);
    p.comecar(0);
    p.carro.colocar(pos, rot);
    for (let t = 0; t < 0.4; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    posicionar(modelo, p.foto(), 0);
    const aPe = new APe(new Scene(), new Multidao({ passeios: [], travessias: [] }, new Estorvos([]), 1), () => undefined);
    aPe.assumir({ partida: p, ficha: p.ficha, modelo, pronto: () => true } as unknown as Bordo);
    return { p, aPe, a: aPe.quem.animador };
  }
  const mexeu = (a: Animador, quadros: () => void) => {
    const de = (['cabeca', 'maoE', 'maoD', 'peE', 'peD'] as const).map((o) => a.armacao.onde(o));
    quadros();
    return (['cabeca', 'maoE', 'maoD', 'peE', 'peD'] as const).map((o, i) => longe(a.armacao.onde(o), de[i]!));
  };

  it('ao volante ele já está sentado de verdade no primeiro quadro, com o tempo parado', () => {
    const { p, aPe, a } = abrir();
    aPe.desenhar(0, false);
    // as mãos no volante, que é como ele ficava de pé na calçada
    expect(bracosSoltos(a.armacao)).toBe(false);
    const sentado = mexeu(a, () => { for (let k = 0; k < 90; k++) aPe.desenhar(DT, false, true); });
    expect(Math.max(...sentado)).toBeLessThan(0.05);
    p.destruir();
  });

  it('ele aparece de pé com os braços soltos desde o primeiro quadro, e respira', () => {
    const { p, aPe, a } = abrir();
    for (let k = 0; k < 3; k++) aPe.desenhar(0, false);
    aPe.comecar({ x: 3, z: 12, rumo: 1 }, 0);
    aPe.desenhar(0, false);
    expect(bracosSoltos(a.armacao)).toBe(true);
    let [respirou, desliza, soltos] = [0, 0, true];
    const [antes, chao] = [a.armacao.onde('cabeca'), a.armacao.onde('peE')[1]];
    let pes = [a.armacao.onde('peE'), a.armacao.onde('peD')];
    for (let k = 0; k < 600; k++) {
      aPe.desenhar(DT, false, true);
      respirou = Math.max(respirou, longe(a.armacao.onde('cabeca'), antes));
      soltos &&= bracosSoltos(a.armacao);
      // o peso troca de perna com um passinho: o pé sai do chão para mudar de lugar
      const agora = [a.armacao.onde('peE'), a.armacao.onde('peD')];
      agora.forEach((q, i) => (desliza += q[1] - chao < 0.004 ? longe(q, pes[i]!) : 0));
      pes = agora;
    }
    expect(soltos).toBe(true);
    expect(respirou).toBeGreaterThan(0.004);
    expect(respirou).toBeLessThan(0.12);
    expect(desliza).toBeLessThan(0.02);
    p.destruir();
  });

  it('abriram o menu com ele andando: ele para de pé, e volta a andar depois', () => {
    const { p, aPe, a } = abrir();
    aPe.comecar({ x: 3, z: 12, rumo: 0 }, 0);
    const camera = new PerspectiveCamera();
    for (let k = 0; k < 60; k++) {
      aPe.passo(DT, ANDANDO);
      aPe.enquadrar(camera, DT, false);
      aPe.desenhar(DT, false);
    }
    for (let k = 0; k < 90; k++) aPe.desenhar(DT, false, true);
    expect(bracosSoltos(a.armacao)).toBe(true);
    expect(longe(a.armacao.onde('peE'), a.armacao.onde('peD'))).toBeLessThan(0.4);
    p.destruir();
  });

  it('na rua, quem está de pé, sentado ou longe já aparece com a pose dele, e só quem está parado se mexe', () => {
    const m = new Multidao({ passeios: [], travessias: [] }, new Estorvos([]), 1);
    const gente = new Gente(m, () => 0);
    const [perto, longinqua, banco, andando] = [[0, 3], [2, 70], [4, 4], [-3, 5]].map(([x, z], i) => m.por(sortearAparencia(20 + i), x!, z!, 0, false));
    gente.acompanhar();
    // estes dois surgem de repente num lugar que não era o deles
    for (const q of [perto!, longinqua!]) {
      q.largar(q.x + 1, q.z, 0.5);
      gente.plantar(q);
    }
    banco!.assento = { x: 4, y: 0.45, z: 4, rumo: 0, piso: 0, u: 1 };
    Object.assign(andando!, { vz: 1.3 });
    const olho = new Vector3(0, 1.6, 0);
    gente.esperar(0);
    gente.atualizar(0, olho);
    const [a, b, c, d] = [perto, longinqua, banco, andando].map((q) => gente.animadorDe(q!)!);
    for (const q of [a!, b!]) expect(bracosSoltos(q.armacao)).toBe(true);
    // e ninguém ficou como o modelo vem
    for (const q of [a, b, c, d]) expect([...q!.pose.q]).not.toEqual([...new Pose().q]);
    expect(b!.armacao.onde('quadril')[2]).toBeCloseTo(70, 0);
    // sentada: o joelho na frente do quadril, quase da mesma altura
    const [quadril, joelho] = [c!.armacao.onde('quadril'), c!.armacao.onde('canelaE')];
    expect(joelho[2] - quadril[2]).toBeGreaterThan(0.25);
    expect(Math.abs(joelho[1] - quadril[1])).toBeLessThan(0.2);
    const [antesC, antesD] = [c!.armacao.onde('cabeca'), d!.armacao.onde('maoE')];
    let respirou = 0;
    const quadros = () => {
      for (let k = 0; k < 240; k++) {
        gente.esperar(DT);
        gente.atualizar(0, olho);
        respirou = Math.max(respirou, longe(c!.armacao.onde('cabeca'), antesC));
      }
    };
    expect(mexeu(a!, quadros)[0]).toBeGreaterThan(0.002);
    expect(respirou).toBeGreaterThan(0.0005);
    expect(longe(d!.armacao.onde('maoE'), antesD)).toBeLessThan(1e-6);
    for (const q of [a!, b!]) expect(bracosSoltos(q.armacao)).toBe(true);
  });
});
