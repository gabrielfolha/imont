import type { Jogo } from './jogo';
import { PASSO, type ComandoCompleto } from './jogo/partida';
import type { NomeCamera } from './tela/cameras';
import { rumoDe } from './fisica/matematica';
import { assentar } from './mapa/objetos';
import { sortearAparencia } from './pessoas/aparencia';
import { CenaCliente } from './pessoas/elenco/cena-cliente';

/** Porta de teste em `window.__imont`: lê o estado, simula comandos e pula de missão. */
export function portaDeTeste(j: Jogo) {
  return {
    get estado() {
      const p = j.partida;
      const f = p.foto();
      return {
        tela: j.tela, missao: p.missao.id, x: f.pos[0], y: f.pos[1], z: f.pos[2], rumo: rumoDe(f.rot),
        velocidade: p.carro.velocidade, marcha: p.cambio.marcha, toques: p.toques, tempo: p.tempo, encaixe: p.encaixe, resultado: p.resultado,
        freio: p.pedais.freio.valor, acelerador: p.pedais.acelerador.valor, volante: p.carro.pedais.volante,
        fps: j.medidor.fps, cpuMs: j.medidor.cpuMs, gpuMs: j.medidor.gpuMs, escala: j.video.escala, gpu: j.video.gpu,
        desenhos: j.video.r.info.render.calls, triangulos: j.video.r.info.render.triangles,
      };
    },
    /** Comando no lugar do teclado: fixo, ou uma função chamada a cada passo da física. Nulo devolve ao jogador. */
    comandar(c: Partial<ComandoCompleto> | (() => Partial<ComandoCompleto>) | null) {
      j.entrada.imposto = c === null || typeof c === 'function' ? c : () => c;
    },
    missao: (indice: number, apresentar = false) => j.jogar(indice, apresentar),
    /** Põe o carro parado em outro lugar do mapa. `y` escolhe o andar. */
    por(x: number, z: number, rumo: number, y = 0) {
      const p = j.partida;
      const { pos, rot } = assentar(p.ficha, x, z, rumo, (a, b) => p.palco.mapa.altura(a, b, y));
      p.carro.colocar(pos, rot);
    },
    /** Senta de uma vez no carro que está com ele. */
    sentar: () => j.assumir(j.partida.dele),
    carro: (id: string) => j.trocarCarro(id),
    camera: (n: NomeCamera) => j.cameras.trocar(n),
    /** Cena de um cliente do restaurante com o carro do jogador, parado na guia em frente ao portão da esquerda. */
    cliente(semente = 3) {
      const { partida: p, modelo, aPe, elenco } = j;
      const { pos, rot } = assentar(p.ficha, 3.45, 16.4, Math.PI, p.palco.mapa.altura);
      p.carro.colocar(pos, rot);
      aPe.quem.porEm(6.2, 21.1, Math.PI);
      const portas = { ficha: p.ficha, modelo, foto: () => p.foto() };
      const casa = { dentro: [8.2, 16.7], fora: [6.95, 16.7], espera: [6.05, 18.5], rumo: -Math.PI / 2 } as const;
      return elenco.encenar(new CenaCliente(elenco, `Cliente ${semente}`, sortearAparencia(semente), casa, aPe.quem, () => ({ portas, velocidade: p.carro.velocidade, toques: p.toques })));
    },
    /** Avança a física sem desenhar, mais rápido que o relógio. */
    simular(segundos: number) {
      for (let t = 0; t < segundos && j.tela === 'jogando'; t += PASSO) j.quadro(PASSO, false);
    },
    jogo: j,
  };
}

declare global {
  interface Window {
    __imont?: ReturnType<typeof portaDeTeste>;
  }
}
