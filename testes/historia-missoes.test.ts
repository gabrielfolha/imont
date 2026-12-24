import { describe, expect, it } from 'vitest';
import { carros } from '../src/carros';
import { cadernoNovo } from '../src/historia/caderno';
import { Ensaio, type Plano, TOCADAS } from '../src/historia/ensaio';
import { MISSOES } from '../src/historia/missoes';
import type { Fim } from '../src/historia/motor';
import type { Lugar, Missao } from '../src/historia/tipos';
import type { Objeto } from '../src/mapa/objetos';
import { buscar } from '../src/planejador/busca';
import { Colisao } from '../src/planejador/colisao';
import { recuar } from '../src/planejador/plano';
import { raioDe } from '../src/planejador/vagas';
import { sorteio } from '../src/mapa/sorteio';
import { cidadeDaHistoria, missaoDe } from './apoio-historia';

const cidade = cidadeDaHistoria();
/** O recado chega no tempo livre, a umas quadras do trabalho. */
const pertoDoTrabalho = cidade.aMetros(cidade.marco('restaurante'), [200, 350], sorteio(3));

/** Responde sempre com a opção de id `id`, quando ela existe. */
const prefere = (...ids: string[]) => (o: readonly { id: string }[]) => (o.find((v) => ids.includes(v.id)) ?? o[0]!).id;
const calado = () => null;

/** O jeito de jogar uma missão que não é só seguir o destino. */
type Roteiro = (e: Ensaio) => Fim | null;
const seguir: Roteiro = (e) => e.seguir();

const adiante = (e: Ensaio, lugar: string, metros: number) => {
  const l = e.motor.ativa!.lugares[lugar]!;
  return { x: l.x + Math.sin(l.rumo) * metros, z: l.z + Math.cos(l.rumo) * metros, rumo: l.rumo };
};

/** Um lugar de parar a umas quadras deste: não do outro lado da esquina, nem tão longe que não dê para chegar a pé a tempo. */
const longeDe = (l: Lugar): Lugar => {
  const r = sorteio(5);
  let [p, d] = [l, 0];
  while (d < 145 || d > 185) {
    p = cidade.aMetros(l, [170, 420], r);
    d = Math.hypot(p.x - l.porta.x, p.z - l.porta.z);
  }
  return p;
};

/** Tira o carro do lado, sai com o da noiva e leva para o salão. */
const desmontar = (metros: number): Roteiro => (e) => {
  e.ir(e.motor.destinos[0]!);
  e.pegar('lado');
  e.ir(adiante(e, 'rua', metros));
  e.pegar('noiva');
  e.ir(adiante(e, 'rua', 34));
  return e.seguir();
};

/** Com a chave do doutor no bolso, leva o carro primeiro para o amigo ver. */
const comOBira: Roteiro = (e) => {
  e.ir(e.motor.destinos[0]!);
  e.pegar('doutor');
  e.esperar(() => !!e.motor.ativa!.pergunta, 30);
  e.motor.responder('bira');
  e.ir(e.motor.ativa!.lugares.bira!);
  e.esperar(() => false, 6);
  return e.seguir();
};

/** Vai passear longe do destino até o assunto se resolver sozinho. */
const passear: Roteiro = (e) => {
  for (let i = 0; i < 12 && !e.fim; i++) e.ir(cidade.marco(i % 2 ? 'salao' : 'borracharia'));
  return e.fim ?? e.seguir(300);
};

/** Seca no caminho e chega na bomba empurrando, antes do socorro. */
const empurrar: Roteiro = (e) => {
  e.motor.responder('aposta');
  e.tanque = 0;
  e.esperar(() => e.motor.ativa?.cena === 'empurrar', 5);
  e.motor.servido({ tipo: 'abastecer', encheu: true });
  e.tanque = 40;
  e.esperar(() => false, 1);
  return e.fim;
};

/** Fica parado onde está. */
const enrolar: Roteiro = (e) => (e.esperar(() => false, 1500), e.fim);

interface Caso {
  /** Com calma e atenção. */
  bem: { final: string; plano?: Plano; roteiro?: Roteiro };
  /** Errando de propósito. */
  mal: { final: string | readonly string[]; plano?: Plano; roteiro?: Roteiro };
  /** Outros finais, cada um com o seu jeito de jogar. */
  outros?: readonly { final: string; plano?: Plano; roteiro?: Roteiro }[];
  /** De onde se sai, se não é de perto do trabalho. */
  em?: Lugar;
}

const bruta: Plano = { tocada: TOCADAS.bruta };
const CASOS: Record<string, Caso> = {
  'ovos-na-sacola': { bem: { final: 'inteiros' }, mal: { final: ['gemada', 'omelete'], plano: bruta }, outros: [{ final: 'a-pe', roteiro: enrolar }] },
  'no-cheiro': { bem: { final: 'cheio' }, mal: { final: 'galao', roteiro: passear }, outros: [{ final: 'vinte', plano: { responde: prefere('vinte', 'covarde') } }, { final: 'empurrou', roteiro: empurrar }] },
  'primeira-corrida': { bem: { final: 'contratado' }, mal: { final: ['uma', 'duas', 'desistiu'], plano: bruta }, outros: [{ final: 'demorou', roteiro: enrolar }] },
  'puxando-pra-direita': { bem: { final: 'certo' }, mal: { final: 'aro', plano: bruta }, outros: [{ final: 'pipoca', plano: { responde: prefere('duro') } }] },
  'meio-dia-no-centro': {
    // o banco fica a uma quadra do trabalho: o recado chega com ele já longe dali
    em: cidade.aMetros(cidade.marco('banco'), [200, 350], sorteio(3)),
    bem: { final: 'vaga' }, mal: { final: 'encostou', plano: bruta },
    outros: [
      { final: 'fechou', roteiro: enrolar },
      // para longe e termina a pé
      { final: 'caminhada', roteiro: (e) => (e.ir(longeDe(e.motor.destinos[0]!)), e.andar(e.motor.destinos[0]!.porta), e.esperar(() => false, 1), e.pegar('meu'), e.fim) },
      // deixa o carro atravessado
      { final: 'torto', roteiro: (e) => (e.ir(adiante(e, 'banco', 0)), Object.assign(e.aqui, { rumo: e.aqui.rumo + 0.7 }), e.esperar(() => false, 1), e.andar(e.motor.destinos[0]!.porta), e.esperar(() => false, 1), e.pegar('meu'), e.fim) },
    ],
  },
  'dona-de-reza': { bem: { final: 'cinco' }, mal: { final: ['desistiu', 'uma'], plano: bruta } },
  'fofoca-no-caminho': { bem: { final: 'cumplice' }, mal: { final: ['desistiu', 'uma'], plano: bruta }, outros: [{ final: 'cinco', plano: { responde: prefere('reto') } }] },
  'feijao-da-vo': { bem: { final: 'quentinho', plano: { responde: prefere('fiel') } }, mal: { final: ['seco', 'caldo'], plano: { ...bruta, responde: prefere('fiel') } }, outros: [{ final: 'provado', plano: { responde: prefere('prato') } }, { final: 'esfriou', roteiro: enrolar }] },
  'brilho-de-noivo': { bem: { final: 'brilho', plano: { responde: prefere('nao') } }, mal: { final: 'riscado', plano: bruta }, outros: [{ final: 'foto', plano: { responde: prefere('bira') }, roteiro: comOBira }] },
  'bolo-da-marli': { bem: { final: 'em-pe' }, mal: { final: ['crepe', 'terreo'], plano: bruta }, outros: [{ final: 'em-pe', plano: { responde: prefere('junto') } }] },
  'farinha-no-morro': { bem: { final: 'primeira' }, mal: { final: 'nevou', plano: bruta }, outros: [{ final: 'metade', plano: { responde: prefere('cinco') } }] },
  'plantao-dobrado': { bem: { final: 'anjo' }, mal: { final: ['desistiu', 'uma'], plano: bruta }, outros: [{ final: 'cinco', plano: { responde: prefere('cafe') } }] },
  'chave-no-bolso': { bem: { final: 'honesto' }, mal: { final: 'foi-embora', plano: { responde: calado }, roteiro: enrolar }, outros: [{ final: 'vaso', plano: { responde: prefere('mentira') } }] },
  'duas-do-bingo': { bem: { final: 'pazes' }, mal: { final: 'susto', plano: bruta }, outros: [{ final: 'taxi', roteiro: enrolar }] },
  'domingo-de-maionese': { bem: { final: 'repetiram', plano: { responde: prefere('segredo') } }, mal: { final: 'estofado', plano: bruta }, outros: [{ final: 'passas', plano: { responde: prefere('verdade') } }, { final: 'carona', roteiro: enrolar }] },
  'marmita-que-sobrou': { bem: { final: 'apagou' }, mal: { final: 'mexido', plano: bruta }, outros: [{ final: 'estudos', plano: { responde: prefere('nanda') } }, { final: 'capo', plano: { responde: calado } }, { final: 'geladeira', roteiro: enrolar }] },
  'quebra-cabeca': { bem: { final: 'casou', roteiro: desmontar(16) }, mal: { final: ['bate-bate', 'encostou'], plano: bruta, roteiro: desmontar(16) }, outros: [{ final: 'espalhou', roteiro: desmontar(110) }] },
};

function jogar(m: Missao, { plano, roteiro = seguir }: { plano?: Plano; roteiro?: Roteiro }, em = CASOS[m.id]?.em ?? pertoDoTrabalho): Ensaio {
  const e = new Ensaio(cidade, missaoDe, { em, ...plano });
  e.motor.comecar(m.id);
  roteiro(e);
  return e;
}

describe.each(MISSOES.map((m) => [m.id, m] as const))('missão %s', (id, m) => {
  const caso = CASOS[id]!;

  it('o piloto que dirige bem completa', () => {
    const e = jogar(m, caso.bem);
    expect(e.fim?.id).toBe(caso.bem.final);
    expect(e.fim!.final.nota).toBe(3);
    console.log(`${id}: ${e.fim!.final.titulo}, ${Math.round(e.tempo)} s, ${Math.round(e.metros)} m, R$ ${e.fim!.saldo}`);
  });

  it('de casa, do outro lado da cidade, também dá', () => {
    const e = jogar(m, caso.bem, cidade.casa());
    expect((e.fim ?? e.seguir(900))?.id).toBe(caso.bem.final);
  });

  it('o piloto que erra de propósito termina mal, e a missão acaba assim mesmo', () => {
    const e = jogar(m, caso.mal);
    expect([caso.mal.final].flat()).toContain(e.fim?.id);
    expect(e.fim!.final.nota).toBeLessThanOrEqual(1);
  });

  it.each((caso.outros ?? []).map((o) => [o.final, o] as const))('também termina em %s', (final, o) => {
    expect(jogar(m, o).fim?.id).toBe(final);
  });

  it('largada no meio e salva, continua de onde estava', () => {
    if (!m.cenas[m.comeca]!.acontece.length) return;
    const e = new Ensaio(cidade, missaoDe, { em: pertoDoTrabalho, ...caso.bem.plano });
    e.motor.comecar(id);
    e.esperar(() => false, 3);
    e.motor.largar();
    const guardado = JSON.parse(JSON.stringify(e.motor.caderno));
    const depois = new Ensaio(cidade, missaoDe, { em: pertoDoTrabalho, ...caso.bem.plano, caderno: guardado });
    // o carro é o mesmo: tanque e pneus ficam como estavam
    Object.assign(depois, { tanque: e.tanque, pressao: [...e.pressao] });
    expect(depois.motor.emMissao).toBe(false);
    depois.motor.retomar(id);
    expect(depois.motor.ativa!.missao).toBe(id);
    expect((caso.bem.roteiro ?? seguir)(depois)?.id).toBe(caso.bem.final);
  });
});

describe('o quebra-cabeça é mesmo um quebra-cabeça', () => {
  const m = missaoDe('quebra-cabeca')!;
  const ficha = (id: string) => (carros.find((c) => c.ficha.id === m.carros![id]!.modelo) ?? carros[0]!).ficha;
  const parado = (id: string): Objeto => {
    const [frente, esquerda] = m.carros![id]!.desvio!;
    return { nome: 'carro', forma: { tipo: 'carro', ficha: ficha(id), cor: '' }, pos: [esquerda, 0, frente], rot: [0, 0, 0, 1] };
  };
  const guia: Objeto = { nome: 'muro', forma: { tipo: 'caixa', meia: [0.2, 0.5, 20] }, pos: [-ficha('noiva').largura / 2 - 0.55, 0.5, 0], rot: [0, 0, 0, 1] };
  const sair = (ids: string[], quem: string, de: readonly [number, number]) => {
    const f = ficha(quem);
    const eixo = (x: number, z: number) => recuar({ x, z, rumo: 0 }, f.entreEixos / 2);
    const planta = new Colisao(f, [...ids.map(parado), guia], { altura: () => 0, rodavel: () => true });
    return buscar({ planta, inicio: eixo(de[1], de[0]), fim: eixo(2.6, 14), raio: raioDe(f), folga: 0.06 });
  };

  it('com o carro do lado ali a noiva não sai; sem ele, sai', () => {
    expect(sair(['frente', 'atras', 'lado'], 'noiva', [0, 0])).toBeNull();
    expect(sair(['frente', 'atras'], 'noiva', [0, 0])).not.toBeNull();
    expect(sair(['frente', 'atras', 'noiva'], 'lado', [0.4, 2.15])).not.toBeNull();
  });
});

it('todas começam da mesma casa inventada e cabem numa conversa de celular', () => {
  for (const m of MISSOES) {
    expect(m.convite.length, m.id).toBeLessThan(170);
    expect(m.nome.length, m.id).toBeLessThan(26);
  }
  expect(cadernoNovo().casa).toBeNull();
});
