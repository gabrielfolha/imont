import { PerspectiveCamera, Scene } from 'three';
import { beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { Bordo } from '../src/bordo';
import { carros, hatch91 } from '../src/carros';
import type { Jolt } from '../src/fisica/jolt';
import { gaveta } from '../src/jogo/gaveta';
import { assentar } from '../src/mapa/objetos';
import { APe } from '../src/pessoas/a-pe';
import { type Aparencia, UNIFORMES } from '../src/pessoas/aparencia';
import { type Eu, OPCOES, PADRAO, aparenciaDe, lerEu, limparEu, salvarEu } from '../src/pessoas/eu';
import { Multidao } from '../src/pessoas/mente/multidao';
import { Estorvos } from '../src/pessoas/mente/plano';
import { Roupa } from '../src/pessoas/roupa';
import { posicionar } from '../src/tela/carro';
import { NADA, distancia, jolt, novaPartida } from './apoio';

const DT = 1 / 60;
let J: Jolt;
beforeAll(async () => {
  J = await jolt();
});
beforeEach(() => salvarEu(null));

describe('o personagem que se escolhe', () => {
  it('fica guardado, e uma escolha estragada volta ao de sempre só no que não vale', () => {
    expect(lerEu()).toBeNull();
    const eu: Eu = { ...PADRAO, cabelo: 'black', bone: '#b8413a', rosto: 2 };
    salvarEu(eu);
    expect(lerEu()).toEqual(eu);
    for (const v of [undefined, null, 7, 'oi', []]) expect(limparEu(v)).toBeNull();
    expect(limparEu({})).toEqual(PADRAO);
    expect(limparEu({ ...eu, cabelo: 'moicano', rosto: 44, corCima: 'azul', bone: 3, a: 1 })).toEqual({ ...PADRAO, rosto: 0 });
  });

  it('cada opção muda alguma coisa, e o uniforme do turno é o mesmo com o corpo dele', () => {
    const texto = (o: object, uniforme = false) => JSON.stringify(aparenciaDe({ ...PADRAO, ...o } as Eu, uniforme));
    for (const [chave, lista] of Object.entries(OPCOES)) {
      const feitos = lista.map(({ valor }) => texto({ [chave]: chave === 'rosto' ? Number(valor) : valor }));
      expect(new Set(feitos).size, chave).toBe(lista.length);
    }
    const eu: Eu = { ...PADRAO, silhueta: 'f', cabelo: 'coque', oculos: 'grau', cima: 'regata', baixo: 'saia', bone: '#b8413a', barba: 'cheia' };
    const { cima, colete, gravata, baixo, calcado, chapeu, cabelo, barba } = aparenciaDe(eu, true);
    const { manobrista: m } = UNIFORMES;
    expect({ cima, colete, gravata, baixo, calcado, chapeu }).toEqual({ cima: m.cima, colete: m.colete, gravata: m.gravata, baixo: m.baixo, calcado: m.calcado, chapeu: 'nenhum' });
    expect([cabelo, barba]).toEqual(['coque', 'nenhuma']);
    // o capuz não atravessa o cabelo comprido
    expect(aparenciaDe({ ...PADRAO, cima: 'moletom', cabelo: 'longo' }, false).cima).toBe('manga-longa');
  });

  it('partida antiga abre com o uniforme sempre; quem escolheu usa a roupa dele na folga e o uniforme no turno', () => {
    const vestiu: Aparencia[] = [];
    let pode = true;
    const quem = { veste: null as never, vestir: (a: Aparencia) => (pode && vestiu.push(a), pode) };
    const roupa = new Roupa();
    for (const turno of [false, true]) roupa.conferir(quem, turno);
    expect([vestiu, quem.veste]).toEqual([[], null]);
    const eu: Eu = { ...PADRAO, cima: 'polo' };
    roupa.escolher(eu);
    pode = false;
    roupa.conferir(quem, false);
    expect(quem.veste).toBeNull();
    pode = true;
    for (const turno of [false, false, true, true, false]) roupa.conferir(quem, turno);
    expect(vestiu.map((a) => a.cima)).toEqual(['polo', 'social', 'polo']);
    expect(quem.veste).toEqual({ eu, uniforme: false });
    expect(new Roupa().eu).toEqual(eu);
    roupa.escolher(null);
    roupa.conferir(quem, false);
    expect(vestiu.at(-1)).toBe(UNIFORMES.manobrista);
    expect([quem.veste, gaveta.ler('imont.eu')]).toEqual([null, null]);
  });
});

describe('trocar de roupa no meio do jogo', () => {
  const item = carros.find((c) => c.ficha.id === hatch91.id)!;
  function abrir() {
    const p = novaPartida(J, item.ficha);
    const modelo = item.criar(item.ficha);
    const { pos, rot } = assentar(p.ficha, 0, 12, 0, p.palco.mapa.altura);
    p.comecar(0);
    p.carro.colocar(pos, rot);
    for (let t = 0; t < 0.4; t += DT) p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
    posicionar(modelo, p.foto(), 0);
    const cena = new Scene();
    const aPe = new APe(cena, new Multidao({ passeios: [], travessias: [] }, new Estorvos([]), 1), () => undefined);
    aPe.assumir({ partida: p, ficha: p.ficha, modelo, pronto: () => true } as unknown as Bordo);
    const camera = new PerspectiveCamera();
    const passo = (c = { frente: 0, lado: 0, correr: false }) => {
      p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
      aPe.passo(DT, c);
      aPe.enquadrar(camera, DT, false);
      aPe.desenhar(DT, false);
    };
    return { p, aPe, cena, passo };
  }
  const outra = aparenciaDe({ ...PADRAO, silhueta: 'f', porte: 'forte', cabelo: 'coque' }, false);

  it('ao volante ele continua sentado no mesmo lugar, com um corpo só na cena, e depois desce e anda como antes', () => {
    const { aPe, cena, passo } = abrir();
    const { quem } = aPe;
    passo();
    const [cabeca, malhas] = [quem.animador.armacao.onde('cabeca'), cena.children.length];
    expect(quem.vestir(outra)).toBe(true);
    aPe.desenhar(0, false);
    expect(cena.children.length).toBe(malhas);
    // pouco mais baixa, sentada no mesmo banco
    expect(distancia(quem.animador.armacao.onde('cabeca'), cabeca)).toBeLessThan(0.12);
    quem.sair();
    passo();
    // no meio da porta não se troca
    expect(quem.modo).toBe('saindo');
    expect(quem.vestir(UNIFORMES.manobrista)).toBe(false);
    for (let k = 0; k < 400 && quem.modo !== 'aPe'; k++) passo();
    expect(quem.modo).toBe('aPe');
    const onde = [quem.x, quem.z] as const;
    expect(quem.vestir(UNIFORMES.manobrista)).toBe(true);
    passo();
    expect(Math.hypot(quem.x - onde[0], quem.z - onde[1])).toBeLessThan(0.02);
    const pe = quem.animador.armacao.onde('peE');
    expect(Math.hypot(pe[0] - quem.x, pe[2] - quem.z)).toBeLessThan(0.35);
    let rapidez = 0;
    // para um dos lados o carro está no caminho
    for (const frente of [1, -1]) for (let k = 0; k < 60; k++) {
      passo({ frente, lado: 0, correr: false });
      rapidez = Math.max(rapidez, quem.rapidez);
    }
    expect(rapidez).toBeGreaterThan(1);
    expect(cena.children.length).toBe(malhas);
  });
});
