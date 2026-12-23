import { Scene, Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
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

/** A porta do restaurante com a gente da rua, os carros do turno e o manobrista de pé no posto. */
async function porta(id: string, f: FichaCarro) {
  const item = carros.find((c) => c.ficha.id === f.id)!;
  const turno = new Turno(escalaDe(id), [f]);
  const { mapa } = noDesenho();
  usarMapa(mapa);
  const calcada = {
    get elenco() { return elenco; },
    get manobrista() { return quem; },
    comPortas: (c: Partida['dele']) => ({ ficha: f, modelo, foto: () => p.foto(c) }),
  };
  const recepcao = new Recepcao(turno, calcada);
  const plantao = new Plantao(turno, recepcao);
  const p: Partida = new Partida(await jolt(), f, { ...AJUSTES_PADRAO }, 'automatico', undefined, plantao.palco);
  const modelo = item.criar(item.ficha);
  const gente = new Gente(povoarMapa(mapa, p.obstaculos), alturaChao);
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
  plantao.plateia = { aoPedir: () => undefined, aoAcontecer: () => undefined, aoGanhar: () => undefined, aoAcabar: () => undefined, aoDestravar: (c) => piscaram.push(plantao.de(c)!.id) };
  plantao.comecar(p);
  const estado = (): Estado | 'ninguem' => (recepcao as unknown as { vez: { estado: Estado } | null }).vez?.estado ?? 'ninguem';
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
  return { p, turno, plantao, quem, recepcao, piscaram, estado, passar, fim: () => (quem.destruir(), gente.destruir(), p.destruir()) };
}

describe.each(carros.map((c) => [c.ficha.id, c.ficha] as const))('na porta do restaurante, com %s', (_id, f) => {
  it('quem chega vem dirigindo e entrega a chave na mão do manobrista, que nem saiu do posto', async () => {
    const { plantao, turno, quem, piscaram, estado, passar, fim } = await porta('primeiro-cliente', f);
    expect(estado()).toBe('vindo');
    const ate = (e: Estado, s: number) => passar(s, () => estado() === e);
    const parou = ate('chegando', 20);
    expect(piscaram).toEqual([]);
    expect(plantao.barra(plantao.carro(turno.cliente)!)).toMatch(/passar pela porta/);
    const [desceu, entregou] = [ate('comAChave', 30), ate('entregando', 30)];
    expect(piscaram).toEqual(['marlene']);
    expect(plantao.barra(plantao.carro(turno.cliente)!)).toBeNull();
    const entrou = ate('jantando', 30);
    console.log(`${f.id}: parou em ${parou.toFixed(1)} s, desceu em ${desceu.toFixed(1)} s, entregou em ${entregou.toFixed(1)} s, entrou em ${entrou.toFixed(1)} s`);
    expect(parou).toBeLessThan(12);
    expect(desceu + entregou).toBeLessThan(16);
    expect(entrou).toBeLessThan(9);
    expect(quem.ocupado).toBe(false);
    fim();
  });

  it('quem espera na porta dá a volta no carro, paga, senta ao volante e vai embora', async () => {
    const { p, plantao, turno, quem, estado, passar, fim } = await porta('a-conta', f);
    const saiu = passar(20, () => estado() === 'esperando');
    console.log(`${f.id}: na calçada em ${saiu.toFixed(1)} s`);
    expect(saiu).toBeLessThan(8);
    const carro = plantao.carro(turno.cliente)!;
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
    const sentou = passar(40, () => estado() === 'ninguem');
    const sumiu = passar(40, () => !p.frota.carros.includes(carro));
    console.log(`${f.id}: pagou em ${pagou.toFixed(1)} s, sentou em mais ${sentou.toFixed(1)} s, sumiu em mais ${sumiu.toFixed(1)} s`);
    expect(pagou).toBeLessThan(18);
    expect(sentou).toBeLessThan(14);
    expect(sumiu).toBeLessThan(25);
    fim();
  });
});
