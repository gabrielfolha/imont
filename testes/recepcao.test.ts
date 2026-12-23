import { Scene, Vector3 } from 'three';
import { describe, expect, it, vi } from 'vitest';
import type { Bordo } from '../src/bordo';
import { type FichaCarro, carros } from '../src/carros';
import type { V3 } from '../src/fisica/matematica';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { Partida } from '../src/jogo/partida';
import { chegada } from '../src/jogo/turno/lugar';
import { Plantao } from '../src/jogo/turno/plantao';
import { noDesenho } from '../src/jogo/turno/sitio';
import { Turno } from '../src/jogo/turno/turno';
import { alturaChao, usarMapa } from '../src/mapa/terreno';
import { assentar } from '../src/mapa/objetos';
import { PARADO } from '../src/pessoas/andante';
import { Elenco, type Estado } from '../src/pessoas/elenco';
import { Gente } from '../src/pessoas/gente3d';
import { Manobrista } from '../src/pessoas/manobrista';
import { formaDoCarro } from '../src/pessoas/mente/plano';
import { estorvosDe, povoarMapa } from '../src/pessoas/rua';
import { Recepcao } from '../src/recepcao';
import { posicionar } from '../src/tela/carro';
import { rumoDe } from '../src/fisica/matematica';
import { NADA, jolt } from './apoio';
import { escalaDe } from './apoio-turno';

const DT = 1 / 60;
// um minuto de rua com gente andando passa de cinco segundos em máquina ocupada
vi.setConfig({ testTimeout: 60000 });

/** A porta do restaurante com a gente da rua, os carros do turno e o manobrista de pé no posto. */
async function porta(id: string, f: FichaCarro, cliente: string) {
  const item = carros.find((c) => c.ficha.id === f.id)!;
  const turno = new Turno(escalaDe(id), [f]);
  const { mapa } = noDesenho();
  usarMapa(mapa);
  const calcada = {
    get elenco() { return elenco; },
    get manobrista() { return quem; },
    get partida() { return p; },
    comPortas: (c: Partida['dele']) => ({ ficha: f, modelo, foto: () => p.foto(c) }),
  };
  const recepcao = new Recepcao(turno, calcada);
  const plantao = new Plantao(turno, recepcao);
  const p: Partida = new Partida(await jolt(), f, { ...AJUSTES_PADRAO }, 'automatico', undefined, plantao.palco);
  const modelo = item.criar(item.ficha);
  const gente = new Gente(povoarMapa(mapa, p.obstaculos), (x, z) => alturaChao(x, z, 0));
  const elenco = new Elenco(gente);
  gente.quedas.trocarMundo(p.mundo);
  const quem = new Manobrista(new Scene(), () => undefined);
  const bordo = { partida: p, ficha: f, modelo } as Bordo;
  const assumir = () => quem.assumir(bordo, (x, z, r) => gente.multidao.parados(x, z, r, []));
  assumir();
  p.aoTrocar = () => {
    gente.multidao.trocarEstorvos(estorvosDe(p.obstaculos));
    quem.largar();
    assumir();
  };
  const { x, z, rumo } = turno.posto;
  quem.porEm(x, z, rumo, 1.2);
  const piscaram: string[] = [];
  const perguntaram: string[] = [];
  plantao.plateia = { aoPedir: () => undefined, aoLotar: () => undefined, aoPerguntar: (v) => perguntaram.push(v.id), aoBuzinar: () => undefined, aoAcontecer: () => undefined, aoGanhar: () => undefined, aoAcabar: () => undefined, aoDestravar: (c) => piscaram.push(plantao.de(c)!.id) };
  plantao.comecar(p);
  const v = turno.visita(cliente);
  const estado = (): Estado | 'ninguem' => recepcao.estado(v) ?? 'ninguem';
  let versao = -1;
  const passar = (segundos: number, ate: () => boolean = () => false): number => {
    let t = 0;
    for (; t < segundos && !ate(); t += DT) {
      p.avancar(DT, () => ({ ...NADA, freioMao: 1 }));
      const { andante } = quem;
      plantao.avancar(DT, quem.aPe ? { x: andante.x, z: andante.z, y: andante.corpo.y, rumo: 0 } : null, () => false);
      posicionar(modelo, p.foto(), 0);
      quem.passo(DT, PARADO, 0, gente.multidao.pessoas);
      elenco.passo(DT);
      const { pos } = p.foto();
      gente.multidao.outros = quem.aPe ? [andante] : [];
      gente.multidao.foco = { x: pos[0], z: pos[2], raio: 38 };
      if (versao !== p.frota.versao) gente.multidao.trocarEstorvos(estorvosDe(p.obstaculos));
      versao = p.frota.versao;
      gente.multidao.avancar(DT, p.frota.acordados.map(({ carro, objeto: { pos: [a, , b], rot } }) => ({ forma: formaDoCarro(f, a, b, rumoDe(rot)), vx: Math.sin(rumoDe(rot)) * carro.velocidade, vz: Math.cos(rumoDe(rot)) * carro.velocidade })));
      quem.posar(DT);
      gente.atualizar(DT, new Vector3(pos[0], 2, pos[2]));
    }
    return t;
  };
  return { v, p, turno, plantao, quem, recepcao, piscaram, perguntaram, estado, passar, fim: () => (quem.destruir(), gente.destruir(), p.destruir()) };
}

describe.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('na porta do restaurante, com %s', (_id, f) => {
  it('quem chega larga o carro na faixa, entrega a chave na mão do manobrista, que nem saiu do posto, e entra', async () => {
    const { v, p, plantao, turno, quem, piscaram, perguntaram, estado, passar, fim } = await porta('primeiro-cliente', f, 'marlene');
    const ate = (e: Estado, s: number) => passar(s, () => estado() === e);
    ate('vindo', 20);
    expect(estado()).toBe('vindo');
    const parou = passar(40, () => perguntaram.length > 0);
    // com o manobrista ao lado, o primeiro do turno dá um tempo para ele dizer onde larga o carro
    const esperou = ate('chegando', 20);
    const carro = plantao.carro(v.carro)!;
    expect([piscaram, p.dele === carro]).toEqual([[], true]);
    expect(plantao.barra(carro)).toMatch(/está com Dona Marlene/);
    const [desceu, entregou] = [ate('comAChave', 30), ate('entregando', 30)];
    expect([piscaram, v.fase]).toEqual([['marlene'], 'jantando']);
    expect(plantao.barra(carro)).toBeNull();
    const entrou = ate('jantando', 30);
    console.log(`${f.id}: parou em ${parou.toFixed(1)} s, esperou ${esperou.toFixed(1)} s, desceu em ${desceu.toFixed(1)} s, entregou em ${entregou.toFixed(1)} s, entrou em ${entrou.toFixed(1)} s`);
    expect(parou).toBeLessThan(25);
    expect(esperou).toBeLessThan(10);
    expect(desceu + entregou).toBeLessThan(16);
    expect(entrou).toBeLessThan(14);
    expect(quem.ocupado).toBe(false);
    expect(turno.pedido).toMatchObject({ tipo: 'guardar', visita: v });
    fim();
  });

  it('sem ninguém por perto, ele deixa a chave no contato e vai jantar', async () => {
    const { v, quem, estado, passar, fim } = await porta('primeiro-cliente', f, 'marlene');
    quem.porEm(-12.7, 12, 0, 1.2);
    passar(60, () => estado() === 'chegando');
    const levou = passar(40, () => v.fase === 'jantando');
    console.log(`${f.id}: largou a chave no contato em ${levou.toFixed(1)} s`);
    expect(levou).toBeLessThan(20);
    passar(30, () => estado() === 'jantando');
    expect(estado()).toBe('jantando');
    fim();
  });

  it('quem espera na porta dá a volta no carro, paga, senta ao volante e vai embora', async () => {
    const { v, p, plantao, turno, quem, estado, passar, fim } = await porta('a-conta', f, 'celia');
    passar(60, () => v.fase === 'naPorta');
    const saiu = passar(20, () => estado() === 'esperando');
    console.log(`${f.id}: na calçada em ${saiu.toFixed(1)} s`);
    expect(saiu).toBeLessThan(8);
    const carro = plantao.carro(v.carro)!;
    p.assumir(carro);
    quem.sentarJa();
    const { x, z, rumo } = chegada(f, []);
    const { pos, rot } = assentar(f, x, z, rumo, turno.sitio.mapa.altura);
    p.carro.colocar(pos as V3, rot);
    p.frota.saltar(carro);
    p.avancar(0.05, () => ({ ...NADA, frente: 0.2 }));
    passar(1);
    p.largar();
    quem.sair();
    expect(turno.ganho).toBe(0);
    const pagou = passar(40, () => turno.ganho > 0);
    expect(turno.ganho).toBe(14);
    const sentou = passar(40, () => v.fase === 'foi');
    const sumiu = passar(40, () => !p.frota.carros.includes(carro));
    console.log(`${f.id}: pagou em ${pagou.toFixed(1)} s, sentou em mais ${sentou.toFixed(1)} s, sumiu em mais ${sumiu.toFixed(1)} s`);
    expect(pagou).toBeLessThan(18);
    expect(sentou).toBeLessThan(14);
    expect(sumiu).toBeLessThan(25);
    fim();
  });
});
