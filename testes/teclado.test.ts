import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Jogo } from '../src/jogo';
import { AJUSTES_PADRAO, OPCOES_PADRAO } from '../src/jogo/ajustes';
import { Entrada } from '../src/jogo/entrada';
import type { ComandoCompleto } from '../src/jogo/partida';
import type { CarroDoTurno } from '../src/jogo/turno/frota';
import { PORTA_DA_CASA } from '../src/jogo/turno/lugar';
import { catalogo } from '../src/garagem/catalogo';
import { DT } from './apoio';
import { MAO, abrir, escalaDe, nadaAnda } from './apoio-turno';
import { Jogador, type Roteiro } from './jogador';

type Tecla = (e: { code: string; key: string; preventDefault(): void }) => void;
const QUADRO = 1 / 60;

/** O teclado do jogo, ligado a uma janela de mentira. */
function teclado() {
  const ouvem = new Map<string, Tecla[]>();
  const nada = () => undefined;
  vi.stubGlobal('window', { setTimeout: () => 0, clearTimeout: nada });
  vi.stubGlobal('document', { addEventListener: nada, pointerLockElement: null });
  vi.stubGlobal('addEventListener', (tipo: string, f: Tecla) => void ouvem.set(tipo, [...(ouvem.get(tipo) ?? []), f]));
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const entrada = new Entrada({ addEventListener: nada, style: {} } as unknown as HTMLElement, { ...AJUSTES_PADRAO }, { ...OPCOES_PADRAO });
  entrada.ativo = true;
  let antes: readonly string[] = [];
  const dizer = (tipo: string, code: string) => ouvem.get(tipo)?.forEach((f) => f({ code, key: code, preventDefault: nada }));
  return {
    entrada,
    /** Só estas ficam apertadas. */
    apertar(quer: readonly string[]): void {
      for (const c of antes) if (!quer.includes(c)) dizer('keyup', c);
      for (const c of quer) if (!antes.includes(c)) dizer('keydown', c);
      antes = quer;
    },
  };
}

/** O mesmo que joga no navegador, menos o caminho a pé: aqui não há gente, e ele aparece ao volante. */
class SoDeCarro extends Jogador {
  /** Pediu para descer: o carro para e fica com o freio de mão puxado. */
  saindo = false;

  protected override *irAte(c: CarroDoTurno): Roteiro {
    const { partida } = this.jogo;
    const real = this.plantao.carro(c)!;
    yield* this.esperar(600);
    expect(this.plantao.barra(real)).toBeNull();
    partida.assumir(real);
    yield* this.esperar(900);
  }

  protected override *descer(): Roteiro {
    const { partida } = this.jogo;
    this.saindo = true;
    yield* this.esperar(700);
    this.saindo = false;
    partida.cambio.estacionar();
    partida.largar();
    yield* this.esperar(700);
  }
}

describe('só com as teclas', () => {
  beforeEach(() => void vi.useFakeTimers({ toFake: ['performance'] }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it.each(['vaga-dupla', 'primeiro-cliente', 'casa-cheia'])('%s: vai do começo ao fim sem ficar preso e sem encostar em nada', async (id) => {
    const { entrada, apertar } = teclado();
    const cena = await abrir(escalaDe(id), catalogo.map((c) => c.ficha));
    const { p, t, plantao, fim, fatos } = cena;
    /** Onde o turno está, para quem lê o registro de uma falha. */
    const situacao = () => {
      const { x, z } = t.sitio.poseDe(p.dele);
      const dele = plantao.de(p.dele);
      return `${dele?.id ?? 'ninguém'} em ${x.toFixed(1)}, ${z.toFixed(1)} (${dele ? t.onde(dele) : 'rua'}); já houve ${fatos.map((f) => f.tipo).join(', ') || 'nada'}`;
    };
    let vistos = 0;
    try {
      const batidas: string[] = [];
      p.aoBater = (e) => batidas.push(`${e.nome} aos ${p.tempo.toFixed(0)} s`);
      p.aoAssumir = (_, deixados) => {
        entrada.usarVolante(p.carro.geometria.volanteMaximo);
        entrada.receber(deixados);
      };
      entrada.aoAgir = (a) => void (a === 're' && p.cambio.alternarRe(p.carro.velocidade));
      const quem = new SoDeCarro({
        get tela() {
          return fim.length ? 'resultado' : 'jogando';
        },
        partida: p, expediente: { turno: t, plantao },
      } as unknown as Jogo);
      const comando = (): ComandoCompleto => {
        if (!p.dirigindo) return MAO;
        const c = entrada.comando(p.carro.velocidade, DT);
        return quem.saindo ? { ...c, frente: 0, tras: 0.35, freioMao: 1 } : c;
      };
      const vontades = quem.turno();
      // o dedo chega à tecla um quadro depois de ele querer
      let quer: readonly string[] = [];
      for (let s = 0; !fim.length; s += QUADRO) {
        if (s >= 2400) throw new Error(`o turno não acabou; toques ${batidas.join(', ') || 0}; ${situacao()}`);
        if (fatos.length > vistos) console.log(`${id}, ${s.toFixed(0)} s: ${situacao()}`);
        vistos = fatos.length;
        apertar(quer);
        const { value, done } = vontades.next();
        quer = done ? [] : value.teclas;
        p.avancar(QUADRO, comando);
        plantao.avancar(QUADRO, p.dirigindo ? null : t.sitio.levar(PORTA_DA_CASA), () => false);
        vi.advanceTimersByTime(QUADRO * 1000);
        // todos jantando e nada para fazer: o relógio do turno pula
        if (!p.dirigindo && !t.pedidos.length && nadaAnda(plantao)) t.passo(p, 1);
      }
      const { estrelas, tempo, ganho, possivel, servicos } = fim[0]!;
      const contas = servicos.map((c) => `${c.dono} ${c.conta.linhas.map(([texto, reais]) => `${texto} ${reais}`).join(' ')}`);
      console.log(`${id} no teclado: ${estrelas} estrelas em ${tempo.toFixed(0)} s, R$ ${ganho} de ${possivel} (${contas.join('; ')}), toques ${batidas.join(', ') || 0}`);
      expect(batidas).toEqual([]);
      // na casa cheia, tecla por tecla, os donos esperam mais: dá para chegar ao fim, não para levar a gorjeta inteira
      expect(estrelas).toBeGreaterThanOrEqual(id === 'casa-cheia' ? 2 : 3);
    } finally {
      p.destruir();
    }
  }, 240_000);
});
