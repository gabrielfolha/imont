import { Scene } from 'three';
import { describe, expect, it } from 'vitest';
import type { Bordo } from '../src/bordo';
import { carros } from '../src/carros';
import { catalogo } from '../src/garagem/catalogo';
import type { CarroDaRua } from '../src/fisica/frota';
import { rumoDe } from '../src/fisica/matematica';
import { naFaixa } from '../src/jogo/turno/faixa';
import { TURNOS, type TurnoEscalado } from '../src/jogo/turno/escala';
import { NO_QUADRO, PATIO, chegada, dentroDo } from '../src/jogo/turno/lugar';
import { Plantao } from '../src/jogo/turno/plantao';
import { porExtenso } from '../src/jogo/turno/rotulo';
import { Turno } from '../src/jogo/turno/turno';
import { RECLAMA } from '../src/jogo/turno/vaivem';
import { CONTA, JANTAR_MINIMO } from '../src/jogo/turno/visita';
import { PORTA } from '../src/lugares/restaurante/medidas';
import { VAGAS, centrado, vagaDe } from '../src/lugares/restaurante/vagas';
import { APe } from '../src/pessoas/a-pe';
import { PARADO } from '../src/pessoas/andante';
import type { Multidao } from '../src/pessoas/mente/multidao';
import { NADA } from './apoio';
import { MAO, abrir as montar, assentado, escalaDe, semTurno } from './apoio-turno';

const GARAGEM = catalogo.map((c) => c.ficha);
const abrir = (id: string) => montar(escalaDe(id), GARAGEM);
const naVaga = (id: string, f = GARAGEM[0]!) => centrado(vagaDe(id).vaga, f);

/** O mesmo turno, com todos chegando de `vao` em `vao` segundos. */
const juntos = (t: TurnoEscalado, vao: number): TurnoEscalado => ({ ...t, jantares: t.jantares.map((j, i) => (j.chega === null ? j : { ...j, chega: 3 + i * vao })) });

/** Quanto tempo algum cliente ficou parado na pista, longe da guia, em segundos seguidos. */
function vigiarARua(plantao: Plantao) {
  const { turno: { sitio, visitas } } = plantao;
  const ha = new Map<string, number>();
  let antes = plantao.turno.tempo;
  return {
    pior: 0,
    quem: '',
    olhar(): void {
      const dt = Math.min(0.1, plantao.turno.tempo - antes);
      antes = plantao.turno.tempo;
      for (const v of visitas) {
        const c = v.fase === 'chegando' ? plantao.carro(v.carro) : null;
        if (!c) continue;
        const { x, z } = sitio.poseDe(c);
        const daGuia = -sitio.frente.guia - z - c.carro.ficha.largura / 2;
        // ainda na rua, e não encostado
        const parado = Math.abs(c.carro.velocidade) < 0.1 && z < -1 && daGuia > 0.7;
        const s = parado ? (ha.get(v.id) ?? 0) + dt : 0;
        ha.set(v.id, s);
        // o primeiro instante, em que ele aparece no começo da rua, não conta
        if (s > this.pior && s > 0.5) [this.pior, this.quem] = [s, `${v.id} em ${x.toFixed(1)}, ${z.toFixed(1)}`];
      }
    },
  };
}

describe('o turno num mundo só, a pé e de carro', () => {
  it('antes de o mundo do turno existir, não aponta para lugar nenhum', () => {
    expect(new Plantao(new Turno(escalaDe('vaga-dupla'), GARAGEM)).noMapa).toMatchObject({ destino: null, marcas: [], livres: [] });
  });

  it('o cliente chega dirigindo, entra pelo portão e larga a chave na faixa; até lá ninguém toma o volante dele', async () => {
    const { p, plantao, t, passar, esperar } = await abrir('primeiro-cliente');
    const v = t.visita('marlene');
    expect([p.dirigindo, plantao.carro(v.carro), t.pedido]).toEqual([false, null, null]);
    passar(20, () => v.fase === 'chegando');
    const marlene = plantao.carro(v.carro)!;
    expect(t.sitio.poseDe(marlene).x).toBeLessThan(-12);
    expect([marlene.identidade.placa, marlene.identidade.cor]).toEqual([v.carro.placa, v.carro.cor.cor]);
    const placas = p.frota.carros.map((c) => c.identidade.placa);
    expect(new Set(placas).size).toBe(placas.length);
    expect(plantao.barra(marlene)).toMatch(/está com Dona Marlene/);
    expect(plantao.pendurada(v.carro)).toBe(false);
    const parada = vigiarARua(plantao);
    let deuSeta = false;
    const levou = esperar(40, NO_QUADRO, () => {
      parada.olhar();
      deuSeta ||= plantao.sinais.some(({ carro, sinal }) => carro === marlene && sinal === 'direita');
      return v.chaveNaCasa;
    });
    const pose = t.sitio.poseDe(marlene);
    console.log(`a chave veio em ${levou.toFixed(1)} s, em ${pose.x.toFixed(2)}, ${pose.z.toFixed(2)}, rumo ${pose.rumo.toFixed(2)}`);
    expect(levou).toBeLessThan(25);
    expect([naFaixa(pose), deuSeta, parada.pior]).toEqual([true, true, 0]);
    expect(Math.abs(pose.rumo)).toBeLessThan(0.25);
    expect([marlene.carro.pedais.freioMao, marlene.carro.ocupado]).toEqual([1, false]);
    expect(p.mundo.encostos).toHaveLength(0);
    expect(plantao.barra(marlene)).toBeNull();
    expect(plantao.destino).toMatchObject({ que: 'carro' });
    expect(t.pedido).toMatchObject({ tipo: 'guardar', visita: v });
    p.destruir();
  });

  it('quem chega para antes de encostar no manobrista e em outro carro', async () => {
    const { p, plantao, t, esperar } = await abrir('primeiro-cliente');
    const aqui = { x: -4, z: -4.4, rumo: 0 };
    esperar(20, aqui);
    const pose = t.sitio.poseDe(plantao.carro(t.visita('marlene').carro)!);
    console.log(`parou a ${(aqui.x - pose.x).toFixed(1)} m dele`);
    expect(aqui.x - pose.x).toBeGreaterThan(2.6);
    p.destruir();
  });

  it.each(TURNOS.map((t) => [t.id, t] as const))('%s: ninguém nasce dentro de um carro, e ele começa perto da porta ou da faixa', async (id) => {
    const { p, t } = await abrir(id);
    expect(p.dirigindo).toBe(false);
    const { x, z } = p.palco.aPe!;
    expect(Math.hypot(x - PORTA.x, z)).toBeLessThan(15);
    // o turno começa sem ninguém pedindo nada
    expect(t.pedido).toBeNull();
    p.destruir();
  });

  it.each(TURNOS.map((t) => [t.id, t] as const))('%s: chegam todos juntos ou não, nenhum cliente para no meio da rua', async (id) => {
    const { p, plantao, t, esperar, passar } = await abrir(id);
    const parada = vigiarARua(plantao);
    const chegam = t.visitas.filter((v) => v.jantar.chega !== null);
    // ninguém mexe em nada: a faixa vai enchendo
    const ate = () => (parada.olhar(), chegam.every((v) => v.fase !== 'porVir' && (v.fase !== 'chegando' || v.naRua > 5)));
    passar(400, ate);
    esperar(3, NO_QUADRO, () => (parada.olhar(), false));
    const onde = chegam.map((v) => {
      const c = plantao.carro(v.carro);
      const q = c && t.sitio.poseDe(c);
      return `${v.id} ${v.fase} ${q ? `${q.x.toFixed(1)}, ${q.z.toFixed(1)}` : 'longe'}`;
    });
    console.log(`${id}: ${onde.join('; ')}`);
    expect(parada.pior, parada.quem).toBeLessThan(1.5);
    expect(chegam.filter((v) => v.chaveNaCasa).length).toBeGreaterThanOrEqual(Math.min(2, chegam.length));
    expect(p.mundo.encostos).toHaveLength(0);
    p.destruir();
  });

  it('com a faixa cheia, o próximo espera encostado na guia, de pisca-alerta, e entra quando ela esvazia', async () => {
    const cheio = juntos(escalaDe('sexta-a-noite'), 11);
    const cena = await montar(cheio, GARAGEM);
    const { p, plantao, t, lotou, buzinas, esperar, entrar, levar } = cena;
    const parada = vigiarARua(plantao);
    const naFila = () => t.visitas.filter((v) => v.fase === 'chegando' && v.naRua > 0);
    esperar(90, NO_QUADRO, () => (parada.olhar(), t.temFila));
    const [primeiro] = naFila();
    expect(primeiro).toBeDefined();
    expect(lotou).toContain(primeiro!.id);
    const c = plantao.carro(primeiro!.carro)!;
    const pose = t.sitio.poseDe(c);
    const daGuia = -t.sitio.frente.guia - pose.z - c.carro.ficha.largura / 2;
    console.log(`${primeiro!.id} na guia em ${pose.x.toFixed(1)}, a ${daGuia.toFixed(2)} m dela; na faixa ${t.visitas.filter((v) => v.fase === 'jantando' && !v.guardado).map((v) => v.id).join(', ')}`);
    expect(daGuia).toBeGreaterThan(0.05);
    expect(daGuia).toBeLessThan(0.7);
    expect(plantao.sinais).toContainEqual({ carro: c, sinal: 'alerta' });
    // um toquinho logo, e a mão pesada só bem depois
    esperar(20, NO_QUADRO, () => (parada.olhar(), false));
    expect(buzinas[0]).toEqual({ id: primeiro!.id, bravo: false });
    expect(buzinas.filter((b) => b.id === primeiro!.id && b.bravo)).toEqual([]);
    esperar(RECLAMA, NO_QUADRO, () => buzinas.some((b) => b.bravo));
    expect(primeiro!.naRua).toBeGreaterThan(60);
    expect(t.pedido).toMatchObject({ tipo: 'guardar' });
    // ele esvazia a faixa, do da frente para trás
    const vagas = ['14', '10', '106', '118', '109'];
    while (t.pedido?.tipo === 'guardar' && t.visitas.some((v) => v.fase === 'jantando' && !v.guardado) && primeiro!.fase === 'chegando' && vagas.length) {
      entrar(t.pedidos[0]!.visita.id);
      levar(naVaga(vagas.pop()!, p.ficha));
      p.largar();
      expect(cena.deu).toBe('guardou');
    }
    const levou = esperar(40, NO_QUADRO, () => (parada.olhar(), primeiro!.chaveNaCasa));
    console.log(`entrou em ${levou.toFixed(0)} s`);
    expect([primeiro!.chaveNaCasa, naFaixa(t.sitio.poseDe(c))]).toEqual([true, true]);
    expect(parada.pior, parada.quem).toBeLessThan(1.5);
    p.destruir();
  });

  it('ninguém pede o carro de volta antes de jantar, nem antes de outros chegarem', async () => {
    const { p, t, contas, pedidos, passar } = await abrir('sexta-a-noite');
    const escalados = [...t.visitas];
    const chave = new Map<string, number>();
    const chegadas: string[] = [];
    const pediu = new Map<string, { depois: number; outros: number }>();
    for (const v of t.visitas) if (v.jantar.chega === null) chave.set(v.id, -1);
    // sem ninguém guardar nada a faixa enche: aqui todos somem dela assim que largam a chave
    passar(1500, () => {
      for (const v of t.visitas) {
        if (v.fase === 'chegando' && !chegadas.includes(v.id)) chegadas.push(v.id);
        if (v.fase === 'jantando' && !chave.has(v.id)) {
          chave.set(v.id, t.tempo);
          const c = p.frota.carros.find((o) => o.identidade.placa === v.carro.placa)!;
          const [x, y, z] = c.objeto.pos;
          c.carro.colocar([x + 200 + chave.size * 8, y, z], c.objeto.rot);
          p.frota.saltar(c);
          v.guardado = true;
        }
      }
      for (const id of contas) if (!pediu.has(id)) pediu.set(id, { depois: t.tempo - chave.get(id)!, outros: chegadas.length - 1 - chegadas.indexOf(id) });
      return escalados.every((v) => pedidos.includes(v.id));
    });
    console.log([...pediu].map(([id, { depois, outros }]) => `${id} ${depois.toFixed(0)} s, ${outros} depois dele`).join('; '));
    expect(escalados.every((v) => pediu.has(v.id))).toBe(true);
    for (const [id, { depois, outros }] of pediu) {
      if (!chegadas.includes(id)) continue;
      expect(depois, id).toBeGreaterThanOrEqual(JANTAR_MINIMO);
      expect(outros, id).toBeGreaterThanOrEqual(Math.min(2, chegadas.length - 1 - chegadas.indexOf(id)));
    }
    p.destruir();
  });

  it('entra em qualquer carro, do turno ou da rua, e o mapa mostra o que o cliente pediu', async () => {
    const { p, plantao, t, esperar, passar } = await abrir('a-conta');
    passar(30, () => t.pedido !== null);
    const v = t.visita('celia');
    expect(t.pedido).toMatchObject({ tipo: 'buscar', visita: v });
    const celia = plantao.carro(v.carro)!;
    const outro = p.frota.carros.find((c) => plantao.de(c) && c !== celia)!;
    const vizinho = p.frota.carros.find((c) => !plantao.de(c))!;
    expect(plantao.destino).toMatchObject({ que: 'carro', onde: v.carro.pose });
    for (const c of [vizinho, outro, celia]) {
      expect(plantao.barra(c)).toBeNull();
      p.assumir(c);
      esperar(0.2);
      expect(t.atual).toBe(plantao.de(c));
      p.largar();
      expect(t.pedido).toMatchObject({ tipo: 'buscar', visita: v });
    }
    p.destruir();
  });

  it('entre carros lado a lado, F pega o do cliente, ou o que ele está olhando quando não há cliente esperando', async () => {
    const { p, plantao, t, entrar, levar, passar } = await abrir('vaga-dupla');
    passar(20, () => t.pedido !== null);
    entrar('rita');
    levar({ x: 14.6, z: 14.4, rumo: 0 });
    p.largar();
    const modelo = carros.find((c) => c.ficha.id === p.ficha.id)!;
    const aPe = new APe(new Scene(), { parados: () => [], pessoas: [], outros: [] } as unknown as Multidao, () => undefined);
    aPe.assumir({ partida: p, ficha: p.ficha, modelo: modelo.criar(modelo.ficha), pronto: () => true } as unknown as Bordo);
    const osvaldo = plantao.carro(t.carro('osvaldo'))!;
    const [x, , z] = osvaldo.objeto.pos;
    const rumo = rumoDe(osvaldo.objeto.rot);
    // onde estava o carro da frente: os vizinhos dos dois lados estão mais perto que o do cliente
    aPe.comecar({ x: x + 3.6 * Math.sin(rumo), z: z + 3.6 * Math.cos(rumo), rumo: rumo + Math.PI }, 0);
    aPe.esperado = () => plantao.esperado;
    aPe.dono = (c) => plantao.de(c)?.dono ?? null;
    aPe.passo(1 / 60, PARADO);
    expect(aPe.alvo).toBe(osvaldo);
    expect(aPe.dica).toBe('entrar no carro: Seu Osvaldo');
    aPe.esperado = () => null;
    const vizinhos = [1, -1].map((lado) => {
      aPe.camera.comecar(rumo + Math.PI + (lado * Math.PI) / 2);
      aPe.passo(1 / 60, PARADO);
      return aPe.alvo;
    });
    expect(new Set(vizinhos).size).toBe(2);
    for (const c of vizinhos) expect(c).not.toBe(osvaldo);
    p.destruir();
  });

  it('vaga dupla: diz quem está na frente do carro pedido, até alguém tirar, e o pedido pisca quando ele chega perto', async () => {
    const { p, plantao, t, piscaram, fatos, entrar, levar, esperar, passar } = await abrir('vaga-dupla');
    passar(20, () => t.pedido !== null);
    esperar(0.1, NO_QUADRO);
    const [osvaldo, rita] = ['osvaldo', 'rita'].map((id) => plantao.carro(t.carro(id))!) as [CarroDaRua, CarroDaRua];
    expect(plantao.presos).toEqual([rita]);
    expect(plantao.noMapa.marcas).toEqual([{ objeto: rita.objeto, papel: 'prende' }, { objeto: osvaldo.objeto, papel: 'pedido' }]);
    expect([osvaldo, rita].map((c) => porExtenso(plantao.rotulo(c)))).toEqual(['Hatch 91 bege do Seu Osvaldo, vaga B 19', 'Lumiar 4 vinho da Rita do 302, vaga B 13']);
    plantao.procurar('rita');
    expect(piscaram).toEqual(['rita']);
    expect(plantao.destino!.onde.x).toBeCloseTo(t.carro('rita').pose!.x, 1);
    entrar('rita');
    levar(naVaga('6', p.ficha));
    esperar(0.1);
    expect([plantao.presos, plantao.rotulo(rita).papel]).toEqual([[], null]);
    p.largar();
    expect(fatos.map((f) => f.tipo)).toEqual(['largou']);
    expect(plantao.destino!.onde.x).toBeCloseTo(t.carro('osvaldo').pose!.x, 1);
    esperar(0.2, NO_QUADRO);
    expect(piscaram).toEqual(['rita']);
    const { x, z } = t.carro('osvaldo').pose!;
    esperar(0.2, { x, z: z - 8, rumo: 0 });
    expect(piscaram).toEqual(['rita', 'osvaldo']);
    p.destruir();
  });

  it('todo carro parado no pátio conta, no painel e no quadro de chaves, e as vagas livres batem com o que se vê', async () => {
    const { p, plantao, t, chave, entrar, levar, esperar } = await abrir('casa-cheia');
    esperar(0.1);
    const parados = () => p.frota.carros.filter((c) => {
      const { x, z } = t.sitio.poseDe(c);
      return dentroDo(PATIO, x, z);
    });
    const vagas = () => VAGAS.filter(({ vaga }) => !parados().some((c) => {
      const q = t.sitio.poseDe(c);
      return Math.hypot(q.x - vaga.x, q.z - vaga.z) < 2 && Math.abs((q.y ?? 0) - (vaga.y ?? 0)) < 1.5;
    }));
    expect(parados().length).toBeGreaterThan(25);
    expect(new Set(plantao.noPatio)).toEqual(new Set(parados()));
    expect(plantao.livres).toHaveLength(vagas().length);
    // cada um deles tem dono e tem chave no quadro
    for (const c of parados()) {
      const dele = plantao.de(c);
      expect(dele?.dono, c.identidade.placa).toBeTruthy();
      expect(plantao.pendurada(dele!), dele!.dono).toBe(true);
    }
    const [antes, livres] = [plantao.noPatio.length, plantao.livres.length];
    const primeiro = t.visitas.find((v) => v.jantar.chega !== null)!;
    chave(primeiro.id);
    entrar(primeiro.id);
    levar(naVaga(t.escala.vazias[0]!, p.ficha));
    p.largar();
    esperar(0.1);
    expect([plantao.noPatio.length - antes, livres - plantao.livres.length]).toEqual([1, 1]);
    p.destruir();
  });

  it('puxar o freio não termina, descer termina, e a chave volta ao quadro', async () => {
    const { p, plantao, t, fatos, pedidos, contas, chave, entrar, levar, esperar, passar } = await abrir('primeiro-cliente');
    chave('marlene');
    const v = t.visita('marlene');
    const c = entrar('marlene');
    levar(naVaga('3', p.ficha));
    esperar(1.5);
    expect([fatos, v.guardado]).toEqual([[], false]);
    p.largar();
    expect([fatos.map((f) => f.tipo), v.guardado]).toEqual([['guardou'], true]);
    expect([plantao.barra(c), plantao.pendurada(v.carro), t.pedido, plantao.destino]).toEqual([null, true, null, null]);
    // da conta à porta, dá tempo de se organizar
    passar(400, () => contas.includes('osvaldo'));
    const conta = t.tempo;
    // com outro cliente chegando na mesma hora, é o do quadro que manda
    expect(t.pedidoDe(t.visita('osvaldo'))).toMatchObject({ tipo: 'buscar', visita: { fase: 'conta' } });
    plantao.procurar('osvaldo');
    expect(plantao.destino).toMatchObject({ que: 'carro' });
    passar(100, () => pedidos.includes('osvaldo'));
    expect(t.tempo - conta).toBeGreaterThan(CONTA - 2);
    expect(t.paciencia(t.visita('osvaldo'))).toBe(1);
    passar(60);
    expect(t.paciencia(t.visita('osvaldo'))).toBe(1);
    p.destruir();
  });

  it('o carro pode esperar o dono na porta, e quem o recebe vai embora com ele', async () => {
    const { p, plantao, t, fatos, contas, pagos, entrar, levar, esperar, olhar, passar } = await abrir('sexta-a-noite');
    const { mundo } = p;
    passar(200, () => contas.includes('lurdes'));
    const v = t.visita('lurdes');
    const lurdes = entrar('lurdes');
    levar(chegada(p.ficha, []));
    esperar(1);
    expect(fatos).toEqual([]);
    p.largar();
    expect([fatos.map((f) => f.tipo), v.fase, pagos]).toEqual([['largou'], 'conta', []]);
    olhar(true);
    passar(60, () => pagos.length > 0);
    expect(fatos.map((f) => f.tipo)).toEqual(['largou', 'entregou']);
    expect([pagos, t.ganho]).toEqual([[14], 14]);
    expect(plantao.barra(lurdes)).toMatch(/está com Dona Lurdes/);
    const saiu = lurdes.objeto.pos[0];
    esperar(7);
    console.log(`foi embora ${(lurdes.objeto.pos[0] - saiu).toFixed(1)} m em 7 s`);
    expect(lurdes.objeto.pos[0] - saiu).toBeGreaterThan(10);
    expect(p.frota.carros).toContain(lurdes);
    olhar(false);
    esperar(12);
    expect(p.frota.carros).not.toContain(lurdes);
    expect([plantao.carro(v.carro), v.fase, p.mundo === mundo]).toEqual([null, 'foi', true]);
    p.destruir();
  });

  it('desce sem ter saído do lugar: ninguém reclama; larga na rampa: reclama, e o serviço continua aberto', async () => {
    const { p, t, fatos, chave, entrar, levar } = await abrir('primeiro-cliente');
    chave('marlene');
    const v = t.visita('marlene');
    entrar('marlene');
    p.avancar(0.1, () => ({ ...NADA, frente: 0.1 }));
    for (let i = 0; i < 90; i++) p.avancar(1 / 60, () => MAO);
    p.largar();
    expect(fatos).toEqual([]);
    entrar('marlene');
    levar({ x: -2, z: 27.4, rumo: -Math.PI / 2, y: 1.3 });
    p.largar();
    expect([fatos.map((f) => f.tipo), v.guardado]).toEqual([['recusou'], false]);
    // na faixa de entrega também não fica
    entrar('marlene');
    levar({ x: 8.3, z: 9, rumo: -0.1 });
    p.largar();
    expect([fatos.map((f) => f.tipo), v.guardado]).toEqual([['recusou', 'recusou'], false]);
    p.destruir();
  });
});

describe('o turno que começa num mundo que já está andando', () => {
  it.each([-27, -16, -2, 14])('com o carro dele parado na guia do restaurante, a %i m do meio da fachada, os clientes entram do mesmo jeito', async (x) => {
    const sitio = assentado({ x: 0, y: 0, z: 0, rumo: 0 });
    const p = await semTurno(GARAGEM, sitio, { x, z: -sitio.frente.guia - 1.2, rumo: Math.PI / 2 });
    const antes = { ...p.dele.objeto };
    const meu = p.dele;
    const { plantao, t, esperar } = await montar(escalaDe('primeiro-cliente'), GARAGEM, sitio, p);
    const v = t.visita('marlene');
    esperar(60, undefined, () => v.chaveNaCasa);
    expect([v.fase, naFaixa(sitio.poseDe(plantao.carro(v.carro)!))]).toEqual(['jantando', true]);
    expect(Math.hypot(meu.objeto.pos[0] - antes.pos[0], meu.objeto.pos[2] - antes.pos[2])).toBeLessThan(0.05);
  });

  it('com o carro dele na boca do portão, o cliente espera na guia, e a buzina diz por quê', async () => {
    const sitio = assentado({ x: 0, y: 0, z: 0, rumo: 0 });
    const p = await semTurno(GARAGEM, sitio, { x: 9.5, z: -sitio.frente.guia - 1.2, rumo: Math.PI / 2 });
    const { plantao, t, esperar } = await montar(escalaDe('primeiro-cliente'), GARAGEM, sitio, p);
    const porque: boolean[] = [];
    plantao.plateia.aoBuzinar = (_c, _bravo, fechado) => porque.push(fechado);
    const v = t.visita('marlene');
    esperar(60, undefined, () => porque.length > 0);
    expect([v.fase, porque[0]]).toEqual(['chegando', true]);
  });

  it('os carros chegam todos de uma vez, ninguém para em cima do carro dele, e no fim só sobra o que era dele', async () => {
    const sitio = assentado({ x: 412.6, y: 11.8, z: -233.1, rumo: 0.71 });
    // largou o próprio carro na vaga em que o da Dra. Célia costuma ficar
    const p = await semTurno(GARAGEM, sitio, vagaDe('116').vaga);
    const meu = p.dele;
    p.toques = 3;
    const { missao, mundo } = p;
    const antes = { ...meu.objeto };
    const { plantao, t, entrar, levar, esperar, passar } = await montar(escalaDe('a-conta'), GARAGEM, sitio, p);
    expect([p.dirigindo, p.juiz === plantao, p.dele === meu]).toEqual([false, true, true]);
    const v = t.visita('celia');
    const celia = plantao.carro(v.carro)!;
    expect([t.onde(v.carro), t.escala.vazias.includes(t.onde(v.carro))]).toEqual([expect.stringMatching(/^\d+$/), true]);
    // a partida continua com o mesmo mundo, e ninguém nasceu dentro de ninguém
    for (let i = 0; i < 60; i++) p.avancar(1 / 60, () => MAO);
    expect(Math.hypot(meu.objeto.pos[0] - antes.pos[0], meu.objeto.pos[2] - antes.pos[2])).toBeLessThan(0.05);
    expect(plantao.livres.length).toBeGreaterThan(3);
    expect([plantao.barra(meu), plantao.barra(celia), plantao.rotulo(meu).doDono]).toEqual([null, null, 'que é seu']);
    entrar('celia');
    levar(chegada(p.ficha, []));
    esperar(1);
    p.largar();
    passar(90, () => v.fase === 'foi');
    // o que ele tinha raspado antes do turno não é da conta de ninguém aqui
    expect([v.fase, t.fechamento.toques, t.ganho]).toEqual(['foi', 0, 14]);
    // e quem chega acha a entrada deste lugar também
    const outra = t.visita('fatima');
    passar(200, () => outra.chaveNaCasa);
    expect([outra.fase, naFaixa(t.sitio.poseDe(plantao.carro(outra.carro)!))]).toEqual(['jantando', true]);
    plantao.fechar();
    expect([p.frota.carros.length, p.frota.carros[0] === meu, p.dele === meu, p.juiz, p.mundo === mundo, p.missao === missao]).toEqual([1, true, true, null, true, true]);
    p.destruir();
  });
});
