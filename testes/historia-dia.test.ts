import { describe, expect, it } from 'vitest';
import { cadernoNovo, limparCaderno, naCasaDeHoje, relacao } from '../src/historia/caderno';
import { emCasa } from '../src/historia/comeco';
import { Correio } from '../src/historia/correio';
import { DIARIA, type Dia, PRONTOS, RITMO, type ResultadoDoTurno, SEMANA, acabarTurno, andar, comecarTurno, diaNovo, dormir, hora, horarioDe, largarTurno, limparDia, livre, segundosAte, turnoDeHoje } from '../src/historia/dia';
import { FALAS } from '../src/historia/falas';
import { farolDe, luzDe } from '../src/historia/luz';
import { Motor } from '../src/historia/motor';
import { CidadeDaHistoria } from '../src/historia/lugares';
import { type CasaPorDentro, type JogoDoDia, Rotina, olhandoOCarro } from '../src/historia/rotina';
import type { Lugar, MundoDaHistoria } from '../src/historia/tipos';
import { type Trabalho, resultadoDe } from '../src/historia/trabalho';
import { CameraAPe } from '../src/tela/camera-ape';
import { cidadeDaHistoria } from './apoio-historia';
import { lerCidade } from './apoio-real';

const BOM: ResultadoDoTurno = { gorjeta: 20, humor: 0.8, estrelas: 3, toques: 0, servicos: 2 };
const ate = (d: Dia, minuto: number) => andar(d, segundosAte(d, minuto));
const trabalhar = (d: Dia) => {
  const p = comecarTurno(d)!;
  acabarTurno(d, BOM);
  return p.n;
};

describe('o relógio', () => {
  // quem dirige com calma leva uns oito minutos para ir e nove para voltar, com sinal e fila; o turno dura de doze a quinze
  it('a ida e a volta juntas comem menos de duas horas do dia, e o turno cabe no horário dele', () => {
    expect((8 + 9) * 60 * RITMO.rua).toBeLessThan(120);
    SEMANA.forEach(({ acorda, turno }, i) => {
      if (!turno) return;
      const d: Dia = { ...diaNovo(), n: i + 1, minuto: acorda };
      // dá para tomar café, errar o caminho e ainda chegar na hora
      expect(segundosAte(d, turno.entra) / 60).toBeGreaterThan(14);
      const servico = (turno.sai - turno.entra) / RITMO.turno / 60;
      expect(servico).toBeGreaterThan(12);
      expect(servico).toBeLessThan(15);
      // aos pedaços ou de uma vez, chega na mesma hora
      const aos = { ...d, avisos: [] as Dia['avisos'] };
      for (let t = 0; t < 700; t++) andar(aos, 1);
      andar(d, 700);
      expect(aos.minuto).toBeCloseTo(d.minuto, 6);
    });
  });

  it('avisa cada coisa uma vez, na hora dela, mesmo num salto', () => {
    const d = diaNovo();
    expect(ate(d, 600)).toEqual([]);
    expect(ate(d, 620)).toEqual(['chama']);
    expect(ate(d, 699)).toEqual([]);
    expect(ate(d, 701)).toEqual(['atrasou']);
    expect(ate(d, 1200)).toEqual([]);
    expect(ate(diaNovo(), 1200)).toEqual(['chama', 'atrasou']);
  });

  it('a madrugada espera ele dormir', () => {
    const d = diaNovo();
    andar(d, 1e6);
    expect(hora(d.minuto)).toBe('3h00');
    expect(d.n).toBe(1);
  });
});

describe('a câmera ao acordar', () => {
  // um muro logo atrás de quem olha para +Z, comprido de um lado ao outro
  const muro = (longe: number) => (de: readonly number[], d: readonly number[], ate: number) => (d[2]! < 0 ? Math.min(ate, (de[2]! + longe) / -d[2]!) : ate);

  it('no aberto olha para onde pediram', () => expect(CameraAPe.comEspaco(0.4, [0, 0, 0], (_de, _d, ate) => ate)).toBeCloseTo(0.4));

  it('de costas para um muro, vira o mínimo para caber', () => {
    const r = CameraAPe.comEspaco(0, [0, 0, 0], muro(1));
    expect(Math.cos(r) * 2.75).toBeLessThan(1);
    expect(Math.abs(r)).toBeLessThan(1.5);
  });

  it('sem lugar nenhum, fica com o melhor', () => expect(CameraAPe.comEspaco(0, [0, 0, 0], () => 0.5)).toBeCloseTo(0));
});

describe('a luz', () => {
  it('escurece da tarde para a noite, sem degrau', () => {
    const forca = (m: number) => luzDe(m).sol + luzDe(m).ambiente;
    for (let m = 960; m < 1290; m += 30) expect(forca(m + 30), hora(m)).toBeLessThan(forca(m));
    for (let m = 600; m < 1620; m++) expect(Math.abs(forca(m + 1) - forca(m)), hora(m)).toBeLessThan(0.02);
    expect(luzDe(1290).ceu.b).toBeGreaterThan(luzDe(1290).ceu.r);
  });

  it('o sol nasce a leste, passa pelo norte e se põe a oeste, e a sombra nunca pula', () => {
    expect(luzDe(480).direcao.x).toBeGreaterThan(0.5);
    expect(luzDe(790).direcao.z).toBeLessThan(-0.4);
    expect(luzDe(1070).direcao.x).toBeLessThan(-0.8);
    expect(luzDe(780).direcao.y).toBeGreaterThan(luzDe(1070).direcao.y);
    for (let m = 600; m < 1620; m++) {
      const [a, b] = [luzDe(m), luzDe(m + 1)];
      if (a.sol > 0.03 && b.sol > 0.03) expect(a.direcao.angleTo(b.direcao), hora(m)).toBeLessThan(0.01);
    }
  });

  it('o farol só acende quando escurece', () => {
    expect([600, 960].map((m) => farolDe(luzDe(m)))).toEqual([0, 0]);
    expect(farolDe(luzDe(1140))).toBeGreaterThan(0.5);
    expect(farolDe(luzDe(1380))).toBe(1);
  });
});

describe('o turno', () => {
  it('chegar cedo não obriga a esperar, e o fim é a hora de sair', () => {
    const d = diaNovo();
    ate(d, 610);
    expect(comecarTurno(d)).toMatchObject({ n: 1 });
    expect(hora(d.minuto)).toBe('11h30');
    andar(d, 1e5);
    expect(hora(d.minuto)).toBe('16h00');
    expect(acabarTurno(d, BOM)).toMatchObject({ diaria: DIARIA, gorjeta: 20, fala: 'ivo.bom' });
    expect(comecarTurno(d)).toBeNull();
  });

  it('o turno espera: quem passeou o dia todo o faz inteiro, ganha o mesmo e ouve só uma piada', () => {
    const naHora = diaNovo();
    comecarTurno(naHora);
    const { fala: _, ...igual } = acabarTurno(naHora, BOM);
    for (const m of [720, 780, 1300]) {
      const d = diaNovo();
      ate(d, m);
      expect(comecarTurno(d)?.n, hora(m)).toBe(1);
      andar(d, 1e5);
      expect(Math.abs(d.minuto - m - 270), hora(m)).toBeLessThan(1.01);
      expect(acabarTurno(d, BOM), hora(m)).toEqual({ ...igual, fala: 'ivo.atraso' });
    }
  });

  it('os cinco primeiros dias são os cinco turnos, na ordem; depois, por regra', () => {
    const d = diaNovo();
    const feitos: number[] = [];
    for (let i = 0; i < 14; i++) {
      if (horarioDe(d.n).turno) feitos.push(trabalhar(d));
      dormir(d);
    }
    expect(feitos).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
  });

  it('quem falta não perde o turno pronto, e o de sexta espera uma sexta', () => {
    const d = diaNovo();
    dormir(d);
    const feitos: [string, number][] = [];
    for (let i = 0; i < 12; i++) {
      if (horarioDe(d.n).turno) feitos.push([horarioDe(d.n).nome, trabalhar(d)]);
      dormir(d);
    }
    expect(feitos.map((f) => f[1]).filter((n) => n <= PRONTOS).sort()).toEqual([1, 2, 3, 4, 5]);
    expect(feitos.find((f) => f[1] === 5)![0]).toBe('Sexta');
  });

  it('largado no meio, ele volta a esperar', () => {
    const d = diaNovo();
    comecarTurno(d);
    largarTurno(d);
    expect(comecarTurno(d)?.n).toBe(1);
  });

  it('o humor do patrão sai das estrelas e dos raspões', () => {
    const f = (estrelas: 1 | 2 | 3, toques: number) => resultadoDe({ ganho: 9, estrelas, toques, servicos: [] }).humor;
    expect(f(3, 0)).toBeGreaterThan(f(2, 0));
    expect(f(2, 0)).toBeGreaterThan(f(1, 0));
    expect(f(3, 12)).toBe(-1);
  });
});

describe('o tempo livre', () => {
  it('ninguém chama perto da hora nem no turno; depois dele, na folga e com horas de sobra, sim', () => {
    const d = diaNovo();
    expect(livre(d)).toBe(false);
    comecarTurno(d);
    expect(livre(d)).toBe(false);
    acabarTurno(d, BOM);
    expect(livre(d)).toBe(true);
    for (const n of [4, 5, 7]) expect(livre(limparDia({ ...diaNovo(), n, turno: n === 7 ? 'folga' : 'antes' }))).toBe(true);
  });

  it('quem desistiu de ir trabalhar não fica sem companhia', () => {
    const d = diaNovo();
    ate(d, 690 + 60);
    expect(livre(d)).toBe(true);
  });

  it('dormir vira o dia; de faltas seguidas o patrão comenta uma vez só', () => {
    const d = diaNovo();
    expect([dormir(d), dormir(d)]).toEqual(['ivo.faltou', null]);
    trabalhar(d);
    expect(dormir(d)).toBeNull();
    expect(d).toMatchObject({ n: 4, turno: 'antes', avisos: [], faltas: 0 });
    // largar no meio não é falta, mas ele repara
    comecarTurno(d);
    expect(dormir(d)).toBe('ivo.largou');
    expect(d).toMatchObject({ n: 5, turno: 'antes', faltas: 0, feitos: [1] });
  });
});

describe('o que fica salvo', () => {
  it('volta igual, e o de antes do dia existir começa na segunda', () => {
    const c = cadernoNovo();
    ate(c.dia, 800);
    c.onde = { carro: { x: 1, z: 2, rumo: 3 }, pe: null };
    expect(limparCaderno(JSON.parse(JSON.stringify(c)))).toEqual(c);
    const { dia: _, onde: __, ...velho } = c;
    expect(limparCaderno(velho).dia).toEqual(diaNovo());
    expect(limparCaderno(velho).onde).toBeNull();
  });

  it('dado estragado não quebra', () => {
    // 'perdido' existia nas primeiras versões
    for (const lixo of [null, 3, {}, { n: -2 }, { n: 2, turno: 'perdido' }, { n: 7, turno: 'antes' }, { n: 1, turno: 'folga', minuto: NaN, feitos: [9, 'a', 2, 2], avisos: ['x'] }]) {
      const d = limparDia(lixo);
      expect(d.turno).toBe(horarioDe(d.n).turno ? 'antes' : 'folga');
      expect(d.minuto).toBe(horarioDe(d.n).acorda);
    }
    expect(limparCaderno({ v: 1, onde: { carro: { x: 'a' } } }).onde).toBeNull();
  });

  it('o mapa reservou outro lote: quem nunca escolheu portão muda junto, e com ele o carro que estava em casa', () => {
    const casa = { x: 10, z: 4, porta: { x: 10, z: 0 } } as Lugar;
    const [mesmo, outro] = [{ x: 10, z: 0.6 }, { x: 300, z: 80 }];
    const [emFrente, longe] = [{ carro: { x: 14, z: 5, rumo: 0 }, pe: null }, { carro: { x: 900, z: 5, rumo: 0 }, pe: null }];
    const c = { ...limparCaderno({ v: 1, dinheiro: 200 }), casa, onde: emFrente };
    expect(naCasaDeHoje(c, mesmo)).toBe(c);
    expect(naCasaDeHoje(c, outro)).toEqual({ ...c, casa: null, onde: null });
    expect(naCasaDeHoje({ ...c, onde: longe }, outro)).toEqual({ ...c, casa: null, onde: longe });
    const escolheu = { ...c, mudou: true };
    expect(naCasaDeHoje(escolheu, outro)).toBe(escolheu);
  });
});

describe('a rotina na cidade', () => {
  const cidade = cidadeDaHistoria();
  const NENHUM: MundoDaHistoria = { porPressao: () => undefined, porPeso: () => undefined, porTanque: () => undefined, porTanquePara: () => undefined, porCarro: () => undefined, tirarCarro: () => undefined };
  const quadro = cidade.marco('restaurante').porta;
  const montar = () => {
    const correio = new Correio(cidade);
    const motor = new Motor(cadernoNovo(), cidade, NENHUM, correio.missaoDe);
    const casa = motor.caderno.casa!;
    const mundo = { pe: null as { x: number; z: number } | null, carro: { ...emCasa(casa).carro }, cenas: [] as string[], cartoes: [] as [string, string, number, number][], tomada: null as { x: number; z: number } | null, largou: 0 };
    const jogo: JogoDoDia & { interior: CasaPorDentro | null } = {
      interior: null,
      get andando() { return mundo.pe; },
      get ateUmCarro() { return mundo.pe ? Math.max(0, Math.hypot(mundo.pe.x - mundo.carro.x, mundo.pe.z - mundo.carro.z) - 0.9) : Infinity; },
      get meuCarro() { return mundo.carro; },
      levarCarro: (p) => { if (mundo.tomada && Math.hypot(p.x - mundo.tomada.x, p.z - mundo.tomada.z) < 4) return false; mundo.carro = { x: p.x, z: p.z, rumo: p.rumo }; return true; },
      porDePe: ({ x, z }) => { mundo.pe = { x, z }; },
      noEscuro: (texto, trocar) => { mundo.cenas.push(texto); trocar(); },
      cartao: (...c) => mundo.cartoes.push(c),
    };
    const pedidos: { n: number }[] = [];
    const trabalho: Trabalho = { pertoDoQuadro: (x, z) => Math.hypot(x - quadro.x, z - quadro.z) < 2.6, comecar: (p) => pedidos.push(p), aoAcabar: () => undefined, largar: () => void mundo.largou++ };
    const rotina = new Rotina(jogo, motor, cidade, trabalho);
    return { motor, casa, jogo, mundo, trabalho, rotina, pedidos, correio };
  };
  const andarAte = (m: ReturnType<typeof montar>, p: { x: number; z: number } | null) => {
    m.mundo.pe = p && { x: p.x, z: p.z };
    m.rotina.passo(0.2);
    return m.rotina.dica;
  };

  it('acorda, trabalha, volta e dorme', () => {
    const m = montar();
    const comeco = emCasa(m.casa);
    // recém-acordado, o F em frente de casa é do carro
    expect(andarAte(m, comeco.pe)).toBeNull();
    expect(andarAte(m, m.casa.porta)).toBeNull();
    m.mundo.carro = { ...quadro, x: quadro.x + 6, rumo: 0 };
    expect(andarAte(m, quadro)).toBe('começar o turno');
    expect(m.rotina.agir()).toBe(true);
    expect(m.pedidos).toHaveLength(1);
    expect(m.pedidos[0]).toMatchObject({ n: 1 });
    m.trabalho.aoAcabar(BOM);
    expect(m.motor.caderno.dinheiro).toBe(cadernoNovo().dinheiro + 20 + DIARIA);
    expect(relacao(m.motor.caderno, 'ivo')).toBeGreaterThan(50);
    expect(m.mundo.cartoes).toHaveLength(1);
    expect(andarAte(m, quadro)).toBeNull();
    expect(andarAte(m, m.casa.porta)).toBe('dormir');
    m.rotina.agir();
    expect(m.mundo.cenas).toEqual(['Terça, 10:00']);
    // o carro tinha ficado no restaurante
    expect(m.mundo.carro.x).toBeCloseTo(m.casa.x);
    expect(m.rotina.dica).toBeNull();
  });

  it('quem vai dormir no meio do turno larga o turno, e no dia seguinte começa outro', () => {
    const m = montar();
    andarAte(m, quadro);
    m.rotina.agir();
    m.rotina.dia.minuto = 900;
    expect(andarAte(m, m.casa.porta)).toBe('dormir');
    m.rotina.agir();
    expect(m.mundo.largou).toBe(1);
    expect(m.rotina.dia).toMatchObject({ n: 2, turno: 'antes', feitos: [] });
    expect(m.motor.caderno.recados.at(-1)?.de).toBe('ivo');
    expect(andarAte(m, quadro)).toBe('começar o turno');
  });

  it('com outro carro na frente do portão, o dele amanhece um pouco adiante na mesma rua', () => {
    const m = montar();
    m.mundo.carro = { ...quadro, rumo: 0 };
    m.mundo.tomada = m.casa;
    m.rotina.dia.minuto = 900;
    andarAte(m, m.casa.porta);
    m.rotina.agir();
    const d = Math.hypot(m.mundo.carro.x - m.casa.x, m.mundo.carro.z - m.casa.z);
    expect(d).toBeGreaterThanOrEqual(4);
    expect(d).toBeLessThan(30);
  });

  it('o patrão chama de manhã, brinca com quem não foi, e isso não custa nada', () => {
    const m = montar();
    const recados: string[] = [];
    m.motor.ouvintes = { ...m.motor.ouvintes, recado: (de) => recados.push(de) };
    m.mundo.pe = { x: 1e4, z: 1e4 };
    for (let t = 0; t < 60 * 25; t++) m.rotina.passo(1);
    expect(recados).toEqual(['ivo', 'ivo']);
    expect(andarAte(m, quadro)).toBe('começar o turno');
    andarAte(m, m.casa.porta);
    m.rotina.agir();
    expect(recados).toHaveLength(3);
    expect(m.motor.caderno.recados.every((r) => !/[{}]/.test(r.texto))).toBe(true);
    expect(relacao(m.motor.caderno, 'ivo')).toBe(relacao(cadernoNovo(), 'ivo'));
  });

  it('dá para morar em outro portão, e é lá que se dorme', () => {
    const m = montar();
    const outra = cidade.moradiasPerto(m.casa.porta.x, m.casa.porta.z, 250).find((l) => Math.hypot(l.porta.x - m.casa.porta.x, l.porta.z - m.casa.porta.z) > 60)!;
    m.mundo.pe = { x: 1e4, z: 1e4 };
    for (let t = 0; t < 60 * 10; t++) m.rotina.passo(1);
    expect(andarAte(m, outra.porta)).toBe('morar aqui');
    m.rotina.agir();
    expect(andarAte(m, outra.porta)).toBe('dormir');
    expect(andarAte(m, m.casa.porta)).toBe('morar aqui');
    // ao voltar ao jogo ele ainda mora ali; sem ter escolhido, moraria no lote do mapa
    const guardado = limparCaderno(JSON.parse(JSON.stringify(m.motor.caderno)));
    const voltar = (mudou: boolean) => new Motor({ ...guardado, mudou }, cidade, NENHUM, m.correio.missaoDe).caderno.casa!.porta;
    expect(voltar(true)).toMatchObject({ x: outra.porta.x, z: outra.porta.z });
    expect(voltar(false)).toMatchObject({ x: m.casa.porta.x, z: m.casa.porta.z });
    // quem se arrepende e volta à primeira é como se nunca tivesse saído
    expect(m.motor.caderno.mudou).toBe(true);
    m.rotina.agir();
    expect(m.motor.caderno.mudou).toBe(false);
  });

  it('na casa em que se entra dorme-se na cama, e não no portão; em qualquer outra, no portão', () => {
    const m = montar();
    const { x, z } = m.casa.porta;
    const cama = { x: x + 3, z: z + 9 };
    const interior = { naCama: false, acorda: { ...cama, rumo: 1 }, vaga: { x: x + 1, z: z + 7, rumo: 2 }, consertos: 0, amanhecer() { this.consertos++; } };
    m.jogo.interior = interior;
    const deitar = () => {
      interior.naCama = true;
      const dica = andarAte(m, cama);
      m.rotina.agir();
      interior.naCama = false;
      return dica;
    };
    // quem acabou de acordar não tem sono
    interior.naCama = true;
    expect(andarAte(m, cama)).toBeNull();
    interior.naCama = false;
    m.rotina.dia.minuto = 900;
    m.mundo.carro = { ...quadro, rumo: 0 };
    expect(andarAte(m, m.casa.porta)).toBeNull();
    expect(deitar()).toBe('dormir');
    expect(m.rotina.dia.n).toBe(2);
    expect(m.mundo.pe).toEqual(cama);
    expect(m.mundo.carro).toEqual(interior.vaga);
    expect(interior.consertos).toBe(1);
    // com a garagem tomada, o carro fica na rua, como em qualquer casa
    m.rotina.dia.minuto = 900;
    m.mundo.carro = { ...quadro, rumo: 0 };
    m.mundo.tomada = interior.vaga;
    deitar();
    expect(m.mundo.carro).not.toEqual(interior.vaga);
    expect(Math.hypot(m.mundo.carro.x - m.casa.x, m.mundo.carro.z - m.casa.z)).toBeLessThan(30);
    // morando noutro portão, a cama de lá não é a dele
    const outra = cidade.moradiasPerto(x, z, 250).find((l) => Math.hypot(l.porta.x - x, l.porta.z - z) > 60)!;
    m.rotina.dia.minuto = 900;
    andarAte(m, outra.porta);
    m.rotina.agir();
    expect(andarAte(m, outra.porta)).toBe('dormir');
    interior.naCama = true;
    expect(andarAte(m, cama)).toBeNull();
  });

  it('com lotes reservados pelo preparo, a casa e o restaurante são neles', () => {
    const blocos = [...lerCidade().blocos.values()];
    const lote = (l: Lugar) => ({ ...l.porta, rumo: olhandoOCarro(l) + Math.PI, frente: 12 });
    // em esquina de raio grande a guia livre mais próxima pode ficar longe do portão, e quadra curta pode não ter nenhuma
    const so = new CidadeDaHistoria({ vias: blocos.flatMap((b) => b.vias), cruzamentos: blocos.flatMap((b) => b.cruzamentos), predios: [], prediosPerto: () => [] });
    const boas = cidade.moradiasPerto(0, 0, 300).filter((l) => Math.hypot(l.x - l.porta.x, l.z - l.porta.z) < 15 && so.junto(l.porta.x, l.porta.z));
    const [aqui, ali] = [boas[3]!, boas.at(-5)!];
    const c = new CidadeDaHistoria({ vias: blocos.flatMap((b) => b.vias), cruzamentos: blocos.flatMap((b) => b.cruzamentos), predios: blocos.flatMap((b) => b.predios), prediosPerto: () => [], lotes: { casa: lote(aqui), restaurante: lote(ali) } });
    for (const [l, de] of [[c.casa(), aqui], [c.marco('restaurante'), ali]] as const) {
      expect(Math.hypot(l.porta.x - de.porta.x, l.porta.z - de.porta.z)).toBeCloseTo(0.6, 3);
      expect(Math.hypot(l.x - l.porta.x, l.z - l.porta.z)).toBeLessThan(25);
    }
    expect(c.marcos.filter((m) => m.tipo === 'restaurante').length).toBe(1);
  });

  it('a primeira casa é um lote por regra, com o carro junto à guia e o portão na calçada', () => {
    const casa = cidade.casa();
    const d = Math.hypot(casa.x - casa.porta.x, casa.z - casa.porta.z);
    expect(d).toBeGreaterThan(1.5);
    expect(d).toBeLessThan(16);
    expect(cidade.moradiasPerto(casa.porta.x, casa.porta.z, 200).length).toBeGreaterThan(10);
    const { pe, carro } = emCasa(casa);
    expect(Math.hypot(pe!.x - carro.x, pe!.z - carro.z)).toBeLessThan(18);
  });

  it('com uma missão em curso, o turno a guarda para depois', () => {
    const m = montar();
    m.motor.comecar('ovos-na-sacola');
    andarAte(m, quadro);
    m.rotina.agir();
    expect(m.motor.emMissao).toBe(false);
    expect(m.motor.caderno.paradas.map((p) => p.missao)).toEqual(['ovos-na-sacola']);
  });

  it('toda despedida do patrão tem fala', () => {
    for (const k of ['primeiro', 'chama', 'atrasou', 'faltou', 'largou', 'atraso', 'raspao', 'bom', 'meio', 'ruim']) expect(FALAS[`ivo.${k}`]?.length, k).toBeGreaterThan(0);
    expect(turnoDeHoje(diaNovo()).semente).toBeGreaterThan(0);
  });
});
