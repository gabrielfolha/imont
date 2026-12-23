import { type Material, MeshBasicMaterial, MeshLambertMaterial, ShaderChunk, ShaderLib, type WebGLProgramParametersWithUniforms } from 'three';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import type { Remendos } from './apoio-remendos';

/*
 * O jogo troca trechos do texto dos materiais do Three. Se um trecho procurado muda de um lado só, o jogo não abre (`trocar`)
 * ou o remendo some calado (`replace`), e isso só aparecia no navegador. Aqui o texto é montado sem placa de vídeo.
 */

const grupos = Object.values(import.meta.glob<{ default: Remendos }>('./remendos-*.ts', { eager: true })).map((m) => m.default);
const arquivos = Object.assign({}, ...grupos.map((g) => g.arquivos)) as Remendos['arquivos'];
const fontes = import.meta.glob<string>('../src/**/*.ts', { eager: true, query: '?raw', import: 'default' });

/** Tela de mentira: as figuras pintadas não mudam o texto do material. */
function fingirTela(): void {
  const pontos = (...n: number[]) => ({ data: new Uint8ClampedArray(n.at(-2)! * n.at(-1)! * 4) });
  const sabe: Record<string, unknown> = { canvas: { width: 64, height: 64 }, measureText: () => ({ width: 10 }), createImageData: pontos, getImageData: pontos };
  const contexto: unknown = new Proxy({}, { get: (_, nome) => sabe[nome as string] ?? (() => contexto), set: () => true });
  const tela = () => ({ width: 0, height: 0, getContext: () => contexto, transferToImageBitmap: () => ({ width: 64, height: 64 }) });
  Object.assign(globalThis, { document: { createElement: tela }, OffscreenCanvas: class { constructor() { return tela(); } }, Path2D: class {} });
}

/** Monta o texto como o Three monta e devolve o que se procurou e não estava lá. */
function faltas(m: Material): string[] {
  const { vertexShader, fragmentShader } = ShaderLib[m instanceof MeshLambertMaterial ? 'lambert' : m instanceof MeshBasicMaterial ? 'basic' : 'physical'];
  const s = { uniforms: {}, vertexShader, fragmentShader } as WebGLProgramParametersWithUniforms;
  const faltam: string[] = [];
  const deFabrica = { replace: String.prototype.replace, replaceAll: String.prototype.replaceAll };
  for (const nome of ['replace', 'replaceAll'] as const) {
    String.prototype[nome] = function (this: string, ...args: unknown[]) {
      const [de] = args;
      if (typeof de === 'string' ? !this.includes(de) : this.search(de as RegExp) < 0) faltam.push(`procura ${String(de)}`);
      return (deFabrica[nome] as (...a: unknown[]) => string).apply(this, args);
    } as never;
  }
  try {
    m.onBeforeCompile(s, null as never);
  } catch (e) {
    faltam.push((e as Error).message);
  } finally {
    Object.assign(String.prototype, deFabrica);
  }
  for (const [, pedaco] of `${s.vertexShader}\n${s.fragmentShader}`.matchAll(/^[ \t]*#include +<([\w\d./]+)>/gm)) if (!(pedaco! in ShaderChunk)) faltam.push(`inclui ${pedaco}`);
  return faltam;
}

const montarTodos = (): string[] => Object.entries(arquivos).flatMap(([arquivo, fazer]) => fazer().flatMap((m) => faltas(m).map((f) => `${arquivo}: ${f}`)));

describe('texto dos materiais', () => {
  beforeAll(() => {
    fingirTela();
    // as fotos de verdade não vêm, e o jogo avisa
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  it('todo remendo do jogo é montado aqui', () => {
    const remendam = Object.entries(fontes).flatMap(([f, texto]) => {
      const n = texto.match(/\.onBeforeCompile = \(/g)?.length ?? 0;
      return n ? [{ arquivo: f.slice(3), n }] : [];
    });
    expect(remendam.length).toBeGreaterThan(10);
    const montados = ({ arquivo }: { arquivo: string }) => new Set(arquivos[arquivo]?.().map((m) => m.onBeforeCompile.toString())).size;
    expect(remendam.filter((r) => montados(r) < r.n).map((r) => `${r.arquivo}: ${montados(r)} de ${r.n}`)).toEqual([]);
  });

  it('todo trecho procurado existe no texto de cada material', () => {
    expect(montarTodos()).toEqual([]);
  });

  it('e continua existindo com o que o jogo liga por cima de todos', () => {
    for (const { liga } of grupos) {
      liga?.();
      expect(montarTodos()).toEqual([]);
    }
  });
});
