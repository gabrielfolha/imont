import { beforeEach, describe, expect, it, vi } from 'vitest';
import { type FichaCarro, lumiar4 } from '../src/carros';
import { ChaoDosPneus } from '../src/fisica/chao-pneu';
import { CAMADA } from '../src/fisica/jolt';
import { catalogo } from '../src/garagem/catalogo';
import { AJUSTES_PADRAO, OPCOES_PADRAO, lerOpcoes, salvarOpcoes } from '../src/jogo/ajustes';
import { type EscolhaCambio, Cambio, modoDe } from '../src/jogo/cambio';
import { SEM_GIRO } from '../src/mapa/objetos';
import { Passeio } from '../src/real/passeio';
import { LicaoManual } from '../src/tela/licao';
import { DT, NADA, jolt, planoInclinado } from './apoio';
import { abrir, escalaDe } from './apoio-turno';

const GARAGEM = catalogo.map((c) => c.ficha);
const carro = (id: string): FichaCarro => GARAGEM.find((f) => f.id === id)!;
const kmh = (p: Passeio) => p.carro.velocidade * 3.6;

async function naRua(escolha: EscolhaCambio, ficha = lumiar4, inclinacao = 0): Promise<Passeio> {
  const p = new Passeio(await jolt(), ficha, { ...AJUSTES_PADRAO }, escolha);
  const chao = planoInclinado(inclinacao, 600);
  p.mundo.chao = new ChaoDosPneus(chao);
  p.mundo.porMalha(new Float32Array(chao[0]!.posicoes), new Uint32Array(chao[0]!.indices), [0, 0, 0], CAMADA.chao, 0.6);
  expect(p.colocar(0, 0, 0)).toBe(true);
  return p;
}

/** Pisa por alguns segundos, como no teclado. Devolve o menor giro do motor no caminho. */
function pisar(p: Passeio, segundos: number, c: Partial<typeof NADA> = {}): number {
  let menor = Infinity;
  for (let t = 0; t < segundos; t += DT) {
    p.passo({ ...NADA, analogico: false, ...c });
    menor = Math.min(menor, p.carro.trem.rpm);
  }
  return menor;
}

function comGuardado(opcoes?: unknown): void {
  const guardado = new Map<string, string>(opcoes ? [['imont', JSON.stringify({ opcoes })]] : []);
  vi.stubGlobal('localStorage', { getItem: (k: string) => guardado.get(k) ?? null, setItem: (k: string, v: string) => void guardado.set(k, v), removeItem: (k: string) => void guardado.delete(k) });
}

describe('o câmbio de cada carro', () => {
  it('os novos são automáticos, os antigos e os simples são manuais, e a escolha pode valer para todos', () => {
    const [novos, simples] = [['norte', 'major', 'tufao', 'cerrado', 'lumiar-s5', 'sterna', 'vertice'], ['hatch91', 'lumiar4', 'quadradinho', 'picolo', 'carreto']];
    const modos = (escolha: EscolhaCambio, ids: string[]) => new Set(ids.map((id) => modoDe(escolha, carro(id).transmissao)));
    expect(modos('carro', novos)).toEqual(new Set(['automatico']));
    expect(modos('carro', simples)).toEqual(new Set(['manual']));
    expect(modos('automatico', [...novos, ...simples])).toEqual(new Set(['automatico']));
    expect(modos('manual', [...novos, ...simples])).toEqual(new Set(['manual']));
    expect(new Cambio('manual', lumiar4.transmissao).posicoes).toEqual(['R', 'N', '1', '2', '3', '4', '5']);
    expect(new Cambio('automatico', carro('cerrado').transmissao).posicoes).toEqual(['P', 'R', 'N', 'D']);
  });

  describe('o que estava salvo', () => {
    beforeEach(() => () => vi.unstubAllGlobals());

    it.each([
      [undefined, 'carro'], [{ cambio: 'automatico', som: false }, 'carro'], [{ cambio: 'manual' }, 'manual'],
      [{ caixa: 'automatico' }, 'automatico'], [{ caixa: 'carro', cambio: 'manual' }, 'carro'], [{ caixa: 7 }, 'carro'],
    ] as const)('%o vira %s', (salvo, caixa) => {
      comGuardado(salvo);
      expect(lerOpcoes().caixa).toBe(caixa);
      salvarOpcoes(lerOpcoes());
      expect(lerOpcoes().caixa).toBe(caixa);
    });

    it('quem nunca abriu o jogo começa com o de cada carro', () => expect(OPCOES_PADRAO.caixa).toBe('carro'));
  });
});

describe('dirigir um manual no teclado', () => {
  it('parado na ladeira o pé segura; W sai em primeira sem o motor morrer, Shift sobe, e quem parou em marcha alta sai de novo em primeira', async () => {
    const p = await naRua('carro', lumiar4, 0.12);
    expect([p.cambio.modo, p.cambio.marcha]).toEqual(['manual', 'N']);
    pisar(p, 1.5);
    const onde = p.foto().pos[2];
    pisar(p, 3);
    expect(Math.abs(p.foto().pos[2] - onde)).toBeLessThan(0.05);
    const giro = pisar(p, 3, { frente: 1 });
    expect(p.cambio.marcha).toBe('1');
    expect(kmh(p)).toBeGreaterThan(8);
    for (const m of ['2', '3']) {
      expect(p.cambio.trocar(1, p.carro.velocidade)).toBe(true);
      expect(p.cambio.marcha).toBe(m);
      pisar(p, 1.5, { frente: 1 });
    }
    const parando = pisar(p, 6, { tras: 1 });
    expect([p.cambio.marcha, Math.abs(kmh(p)) < 0.3]).toEqual(['3', true]);
    const deNovo = pisar(p, 3, { frente: 1 });
    expect(p.cambio.marcha).toBe('1');
    expect(kmh(p)).toBeGreaterThan(8);
    console.log(`menor giro: ${giro.toFixed(0)} saindo, ${parando.toFixed(0)} parando, ${deNovo.toFixed(0)} saindo de novo`);
    expect(Math.min(giro, parando, deNovo)).toBeGreaterThan(400);
    p.destruir();
  });

  it('N posto na mão continua em N com o pé no fundo, e R engata a ré e volta para a primeira', () => {
    const c = new Cambio('manual', lumiar4.transmissao);
    c.marcha = 'N';
    c.passo(NADA, 0, DT);
    expect(c.passo({ ...NADA, frente: 1 }, 0, DT)).toEqual({ marcha: 'N', acelerador: 1, freio: 0 });
    c.alternarRe(0);
    expect(c.passo({ ...NADA, frente: 1 }, 0, DT).marcha).toBe('R');
    c.alternarRe(0);
    expect(c.marcha).toBe('1');
  });
});

describe('trocar no meio do caminho', () => {
  it.each(['lumiar4', 'cerrado'])('%s: mudar a opção andando não perde a marcha nem o embalo', async (id) => {
    const p = await naRua('automatico', carro(id));
    pisar(p, 0.2);
    pisar(p, 6, { frente: 0.8 });
    const [antes, engatada] = [kmh(p), p.carro.trem.engatada];
    expect(engatada).toBeGreaterThan(1);
    p.trocarCambio('manual');
    expect(p.cambio.marcha).toBe(String(engatada));
    pisar(p, 0.5, { frente: 0.8 });
    expect(p.carro.trem.engatada).toBe(engatada);
    expect(kmh(p)).toBeGreaterThan(antes - 2);
    p.trocarCambio('automatico');
    expect(p.cambio.marcha).toBe('D');
    pisar(p, 0.5, { frente: 0.8 });
    expect(kmh(p)).toBeGreaterThan(antes - 2);
    p.destruir();
  });

  it('de ré continua de ré; parado em P vira pé no freio e, na volta, P', async () => {
    const p = await naRua('automatico', lumiar4, 0.12);
    pisar(p, 1);
    p.trocarCambio('manual');
    expect(p.cambio.marcha).toBe('N');
    const onde = p.foto().pos[2];
    pisar(p, 2);
    expect(Math.abs(p.foto().pos[2] - onde)).toBeLessThan(0.05);
    p.trocarCambio('automatico');
    expect(p.cambio.marcha).toBe('P');
    p.cambio.alternarRe(0);
    pisar(p, 1.5, { frente: 0.4 });
    expect(kmh(p)).toBeLessThan(-2);
    p.trocarCambio('manual');
    expect(p.cambio.marcha).toBe('R');
    pisar(p, 0.5, { frente: 0.4 });
    expect(kmh(p)).toBeLessThan(-2);
    p.destruir();
  });

  it('na rua, o câmbio vem com o carro: sai do manual, entra no automático e volta', async () => {
    const p = await naRua('carro');
    const meu = p.dele;
    pisar(p, 0.5);
    const outro = p.chegar({ nome: 'carro', forma: { tipo: 'carro', ficha: carro('cerrado'), cor: '#e9e8e4' }, pos: [6, 0.1, 0], rot: SEM_GIRO });
    for (const [c, modo, marcha] of [[outro, 'automatico', 'D'], [meu, 'manual', '1']] as const) {
      p.escolher(c);
      p.assumir();
      expect([p.cambio.modo, p.dirigindo]).toEqual([modo, true]);
      pisar(p, 0.2);
      pisar(p, 1.5, { frente: 0.6 });
      expect(p.cambio.marcha).toBe(marcha);
      expect(kmh(p)).toBeGreaterThan(3);
      pisar(p, 3, { tras: 1 });
    }
    p.destruir();
  });

  it('no turno, o manobrista pega um de cada tipo, e os dois saem do lugar', async () => {
    const { p, plantao } = await abrir(escalaDe('a-conta'), GARAGEM);
    p.trocarCambio('carro');
    const livres = p.frota.carros.filter((c) => plantao.barra(c) === null);
    const tipos = (['manual', 'automatico'] as const).map((modo) => [modo, livres.find((c) => modoDe('carro', c.carro.ficha.transmissao) === modo)!] as const);
    for (const [modo, c] of [...tipos, tipos[0]!]) {
      p.assumir(c);
      expect(p.cambio.modo).toBe(modo);
      for (let t = 0; t < 0.3; t += DT) p.avancar(DT, () => NADA);
      for (let t = 0; t < 0.5; t += DT) p.avancar(DT, () => ({ ...NADA, frente: 0.4 }));
      expect([p.cambio.marcha, p.carro.trem.engatada]).toEqual([modo === 'manual' ? '1' : 'D', 1]);
      expect(Math.abs(p.carro.velocidade)).toBeGreaterThan(0.1);
      for (let t = 0; t < 1; t += DT) p.avancar(DT, () => ({ ...NADA, tras: 1, freioMao: 1 }));
      p.largar();
    }
    p.destruir();
  });
});

describe('dica do manual', () => {
  beforeEach(() => {
    comGuardado();
    return () => vi.unstubAllGlobals();
  });

  it('aparece uma vez na vida, só depois de o primeiro manual andar', async () => {
    const p = await naRua('carro');
    const avisos: string[] = [];
    const l = new LicaoManual((t) => avisos.push(t));
    l.olhar(p);
    expect(avisos).toHaveLength(0);
    pisar(p, 0.2);
    pisar(p, 1.5, { frente: 0.8 });
    for (let k = 0; k < 2; k++) l.olhar(p);
    // quem fecha o jogo e volta outro dia já sabe
    new LicaoManual((t) => avisos.push(t)).olhar(p);
    expect(avisos).toEqual([expect.stringMatching(/Shift.*Ctrl/)]);
    p.destruir();
  });
});
