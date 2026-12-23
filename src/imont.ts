import type { Jogo } from './jogo';
import { PASSO, type ComandoCompleto } from './jogo/partida';
import type { NomeCamera } from './tela/cameras';
import { rumoDe } from './fisica/matematica';
import { assentar } from './mapa/objetos';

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
