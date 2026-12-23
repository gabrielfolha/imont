import { Vector3 } from 'three';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { carros } from '../src/carros';
import { AJUSTES_PADRAO, OPCOES_PADRAO, type Opcoes } from '../src/jogo/ajustes';
import { Entrada } from '../src/jogo/entrada';
import { Cameras, type NomeCamera } from '../src/tela/cameras';

type Ouvintes = Map<string, ((e: unknown) => void)[]>;

/** Uma página de mentira, com o ponteiro preso como o Chrome faz: Esc solta sozinho e a tecla ainda pode chegar. */
function pagina() {
  const alvo = (o: Ouvintes) => ({
    addEventListener: (tipo: string, f: (e: unknown) => void) => void o.set(tipo, [...(o.get(tipo) ?? []), f]),
  });
  const [janela, documento, rua]: Ouvintes[] = [new Map(), new Map(), new Map()];
  const avisar = (o: Ouvintes, tipo: string, e: unknown = {}) => o.get(tipo)?.forEach((f) => f(e));
  const doc = { ...alvo(documento!), pointerLockElement: null as unknown, exitPointerLock: () => trocar(null) };
  const trocar = (e: unknown) => {
    if (doc.pointerLockElement === e) return;
    doc.pointerLockElement = e;
    avisar(documento!, 'pointerlockchange');
  };
  const canvas = { ...alvo(rua!), style: { cursor: '' }, requestPointerLock: async () => trocar(canvas) };
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('document', doc);
  vi.stubGlobal('addEventListener', alvo(janela!).addEventListener);
  vi.stubGlobal('HTMLInputElement', class {});
  vi.stubGlobal('HTMLButtonElement', class {});
  const tecla = (code: string) => avisar(janela!, 'keydown', { code, key: code, preventDefault: () => undefined });
  return {
    canvas,
    clicar: () => (avisar(rua!, 'pointerdown'), avisar(janela!, 'pointerup')),
    mexer: (x: number, y = 0) => avisar(janela!, 'mousemove', { movementX: x, movementY: y }),
    tecla,
    esc: () => (trocar(null), tecla('Escape')),
  };
}

function abrir(opcoes: Partial<Opcoes> = {}) {
  const p = pagina();
  const e = new Entrada(p.canvas as unknown as HTMLElement, { ...AJUSTES_PADRAO }, { ...OPCOES_PADRAO, ...opcoes });
  const [acoes, olhadas]: [string[], number[]] = [[], []];
  e.ativo = true;
  e.aoAgir = (a) => acoes.push(a);
  e.aoArrastar = (dx) => olhadas.push(dx);
  return { ...p, e, acoes, olhadas };
}

describe('o mouse na rua', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('dirigindo pelo teclado, solto não olha; o clique prende e aí ele olha, sem mexer no volante', async () => {
    const j = abrir();
    j.mexer(30);
    expect(j.olhadas).toEqual([]);
    j.clicar();
    await Promise.resolve();
    expect(j.e.preso).toBe(true);
    j.mexer(30);
    expect(j.olhadas).toEqual([30]);
    expect(j.e.volante.angulo).toBe(0);
  });

  it('o primeiro Esc só solta; o outro abre a pausa', async () => {
    const j = abrir();
    j.clicar();
    await Promise.resolve();
    j.esc();
    expect([j.e.preso, j.acoes]).toEqual([false, []]);
    vi.advanceTimersByTime(600);
    j.tecla('Escape');
    expect(j.acoes).toEqual(['pausar']);
  });

  it('a pé e no trackpad, o Esc continua pausando', async () => {
    for (const direcao of ['trackpad', 'teclado'] as const) {
      const j = abrir({ direcao });
      j.e.aPe = !j.e.peloTrackpad;
      j.clicar();
      await Promise.resolve();
      j.esc();
      expect(j.acoes[0]).toBe('pausar');
    }
  });

  it('um painel solta sem pausar, e fechar volta a prender só quem estava preso', async () => {
    const j = abrir();
    await j.e.retomar();
    expect(j.e.preso).toBe(false);
    j.clicar();
    await Promise.resolve();
    j.e.soltar();
    expect([j.e.preso, j.acoes]).toEqual([false, []]);
    await j.e.retomar();
    expect(j.e.preso).toBe(true);
  });

  it('parada 2 s, a setinha some; mexeu, volta; no menu ela fica', () => {
    const j = abrir();
    vi.advanceTimersByTime(1900);
    expect(j.canvas.style.cursor).toBe('');
    vi.advanceTimersByTime(200);
    expect(j.canvas.style.cursor).toBe('none');
    j.mexer(1);
    expect(j.canvas.style.cursor).toBe('');
    j.e.ativo = false;
    vi.advanceTimersByTime(9000);
    expect(j.canvas.style.cursor).toBe('');
    j.e.ativo = true;
    vi.advanceTimersByTime(2000);
    expect(j.canvas.style.cursor).toBe('none');
  });
});

describe('a câmera que o mouse vira', () => {
  const { ficha, criar } = carros[1]!;
  const modelo = criar(ficha);
  /** Para onde a câmera olha, em graus a partir da frente do carro. */
  const ensaio = (nome: NomeCamera) => {
    const c = new Cameras();
    c.chao = () => 0;
    c.trocar(nome);
    const passar = (segundos: number, v: number) => {
      for (let t = 0; t < segundos; t += 1 / 60) c.atualizar(modelo, v, { esquerda: false, direita: false, tras: false }, AJUSTES_PADRAO, { re: v < 0, lado: 1, vao: 9 }, 1 / 60);
      const d = c.camera.getWorldDirection(new Vector3());
      return Math.abs((Math.atan2(d.x, d.z) * 180) / Math.PI);
    };
    return { c, passar };
  };

  it.each(['atras', 'motorista'] as const)('%s: andando para a frente ela espera 2 s e volta; parada ou de ré, fica', (nome) => {
    const { c, passar } = ensaio(nome);
    const frente = passar(0.5, 0);
    c.arrastar(300, 0);
    expect(passar(1, -2)).toBeGreaterThan(frente + 50);
    expect(passar(3, 0)).toBeGreaterThan(frente + 50);
    c.arrastar(4, 0);
    expect(passar(1.8, 4)).toBeGreaterThan(frente + 50);
    expect(passar(4, 4)).toBeLessThan(frente + 3);
  });

  it('na câmera da roda o mouse também olha em volta', () => {
    const { c, passar } = ensaio('roda');
    const antes = passar(0.5, 0);
    c.arrastar(150, 0);
    expect(Math.abs(passar(0.2, 0) - antes)).toBeGreaterThan(20);
  });
});
