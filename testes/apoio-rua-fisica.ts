import type { FichaCarro } from '../src/carros';
import { CAMADA, type Jolt } from '../src/fisica/jolt';
import { limitar } from '../src/fisica/matematica';
import { catalogo } from '../src/garagem/catalogo';
import type { CidadeDaHistoria } from '../src/historia/lugares';
import { type Tocada, trilho } from '../src/historia/ensaio';
import type { Motor } from '../src/historia/motor';
import type { MundoFisico } from '../src/historia/mundo-fisico';
import type { Fim } from '../src/historia/motor';
import type { Pose } from '../src/mapa/vaga';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { VolanteTeclado } from '../src/jogo/volante';
import { FISICA, type Malha } from '../src/real/malha';
import { ChaoEmBlocos } from '../src/real/chao-blocos';
import { criarPisoEm } from '../src/real/minimapa-real';
import { plantaDe } from '../src/real/planta';
import { Passeio } from '../src/real/passeio';
import { objetosDe } from '../src/real/soltas';
import { NADA } from './apoio';
import { CENTRO, gerar, lerCidade } from './apoio-real';

const volta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Um recorte da cidade gravada na física de verdade, inteiro ou só os blocos em volta de um ponto: o mesmo chão, guia, poste e
 * parede do jogo, sem tela. Os carros parados só aparecem para quem chama `estacionados.seguir`, como no jogo.
 */
export function cidadeSolida(J: Jolt, ficha: FichaCarro, perto?: { x: number; z: number }, recorte = CENTRO): Passeio {
  const c = lerCidade(recorte);
  const p = new Passeio(J, ficha, { ...AJUSTES_PADRAO }, 'automatico');
  const pneus = new ChaoEmBlocos();
  p.mundo.chao = pneus;
  const lado = c.indice.lado;
  const plantas = c.indice.blocos.map((k) => ({ k, i: Number(k.split('_')[0]), j: Number(k.split('_')[1]) })).filter(({ i, j }) => !perto || (Math.abs(i - Math.floor(perto.x / lado)) <= 1 && Math.abs(j - Math.floor(perto.z / lado)) <= 1)).map(({ k, i, j }) => {
    const b = gerar(c, i, j);
    const [chao, solido] = [b.malhas.filter((m) => FISICA[m.nome] === 'chao'), b.malhas.filter((m) => FISICA[m.nome] === 'obstaculo')];
    pneus.por(k, chao, b.x0, b.z0);
    const por = (lista: Malha[], camada: number, atrito: number) => lista.forEach((m) => p.mundo.porMalha(Float32Array.from(m.posicoes), Uint32Array.from(m.indices), [b.x0, 0, b.z0], camada, atrito));
    por(chao, CAMADA.chao, 0.6);
    por(solido, CAMADA.obstaculo, 0.3);
    // árvore, poste, placa e lixeira: no jogo só os de perto têm corpo; aqui, todos
    for (const s of [...b.soltas.coisas, ...b.soltas.placas.map((q) => ({ nome: 'placa' as const, ...q }))]) for (const o of objetosDe(s)) p.mundo.por(o);
    p.estacionados.por(k, b.parados.map((o) => ({ id: o.id, pos: [o.x, o.y, o.z], rot: o.rot, cor: o.cor, ficha: catalogo.find((m) => m.id === o.ficha)?.ficha ?? ficha })));
    return plantaDe(c.blocos.get(k)!);
  });
  p.pisoEm = criarPisoEm(() => plantas).pisoEm;
  return p;
}

/** Como o piloto usa os comandos: pedal dosado ou tecla, que é tudo ou nada e gira o volante aos poucos. */
export type Mao = 'dosada' | 'teclado';

/** Dirige o carro de verdade pela linha do ensaio: olha à frente, vira o volante e cuida dos pedais. */
export class PilotoDaRua {
  /** O pior que se sentiu, para conferir os limites das coisas e dos passageiros. */
  readonly pior = { curva: 0, freada: 0, arrancada: 0, pulo: 0, desvio: 0 };
  private readonly volante: VolanteTeclado;

  constructor(readonly passeio: Passeio, readonly mundo: MundoFisico, readonly motor: Motor, readonly cidade: CidadeDaHistoria, readonly tocada: Tocada, readonly mao: Mao = 'dosada') {
    this.volante = new VolanteTeclado(passeio.carro.geometria.volanteMaximo);
  }

  get aqui(): Pose {
    const l = this.mundo.ler(1 / 60);
    return { x: l.x, z: l.z, rumo: l.rumo };
  }

  private anotar(): void {
    const { sentido: s } = this.motor;
    const p = this.pior;
    p.curva = Math.max(p.curva, Math.abs(s.curva));
    p.freada = Math.max(p.freada, s.freada);
    p.arrancada = Math.max(p.arrancada, -s.freada);
    p.pulo = Math.max(p.pulo, s.pulo);
  }

  /** Um passo da física com o carro mirando a velocidade `alvo` e o ponto `mira`. */
  private passo(alvo: number, dobra: number): void {
    const { carro } = this.passeio;
    const v = carro.velocidade;
    const g = carro.geometria;
    const quer = limitar(Math.atan(this.passeio.ficha.entreEixos * dobra) / g.estercoMaximo, -1, 1);
    if (this.mao === 'teclado') {
      const falta = quer * g.volanteMaximo - this.volante.angulo;
      const a = { rapidez: AJUSTES_PADRAO.giroVolante, retorno: AJUSTES_PADRAO.voltaVolante };
      this.volante.passo(Math.abs(falta) < 0.12 ? 0 : Math.sign(falta), v, a, 1 / 240);
      const [frente, tras] = [Number(v < alvo - 0.4 && alvo > 0), Number(v > alvo + 0.9 || (alvo === 0 && v > 0.05))];
      this.passeio.passo({ ...NADA, analogico: false, meioPe: true, frente, tras, volante: this.volante.angulo / g.volanteMaximo });
    } else {
      const erro = alvo - v;
      this.passeio.passo({ ...NADA, frente: alvo > 0 ? limitar(0.12 + erro * 0.45, 0, 0.8) : 0, tras: limitar(-erro * 0.22 - 0.02, 0, 0.7) + (alvo === 0 ? 0.12 : 0), volante: quer });
    }
    this.anotar();
  }

  /** Vai até o lugar e para. Falso se ficou preso no caminho ou se `muda` avisou. */
  ir(l: Pose, muda: () => boolean = () => false): boolean {
    const t = trilho(this.cidade, this.aqui, l, this.tocada);
    if (!t) return false;
    const { pontos, limite } = t;
    const total = pontos.at(-1)!.m;
    let k = 0;
    let preso = 0;
    while (preso < 12) {
      if (muda()) {
        while (Math.abs(this.passeio.carro.velocidade) > 0.05) this.passo(0, 0);
        return false;
      }
      const { x, z, rumo } = this.aqui;
      const d = (i: number) => Math.hypot(pontos[i]!.x - x, pontos[i]!.z - z);
      while (k < pontos.length - 1 && d(k + 1) <= d(k)) k++;
      this.pior.desvio = Math.max(this.pior.desvio, d(k));
      const falta = total - pontos[k]!.m;
      const v = this.passeio.carro.velocidade;
      if (falta < 0.6 || (k === pontos.length - 1 && v < 0.3)) break;
      const olha = 3.2 + Math.abs(v) * 0.5;
      let n = k;
      while (n < pontos.length - 1 && pontos[n]!.m < pontos[k]!.m + olha) n++;
      const mira = pontos[n]!;
      const dist = Math.max(1, Math.hypot(mira.x - x, mira.z - z));
      const alfa = volta(Math.atan2(mira.x - x, mira.z - z) - rumo);
      const alvo = Math.max(0.8, Math.min(limite[Math.min(limite.length - 1, k + 1)]!, Math.sqrt(2 * this.tocada.freia * Math.max(0.05, falta - 0.6))));
      for (let i = 0; i < 4; i++) this.passo(alvo, (2 * Math.sin(alfa)) / dist);
      preso = Math.abs(v) < 0.2 ? preso + 4 / 240 : 0;
    }
    while (Math.abs(this.passeio.carro.velocidade) > 0.03) this.passo(0, 0);
    return preso < 12;
  }

  esperar(ate: () => boolean, segundos: number): boolean {
    for (let t = 0; t < segundos; t += 1 / 240) {
      if (ate()) return true;
      this.passeio.passo({ ...NADA, freioMao: 1 });
      this.anotar();
    }
    return ate();
  }

  /** Leva a missão até o fim sem sair do carro: destino, espera e respostas. */
  jogar(id: string, responde: (opcoes: readonly { id: string }[]) => string, segundos = 600): Fim | null {
    const { motor } = this;
    let fim: Fim | null = null;
    motor.ouvintes = { falou: () => undefined, recado: () => undefined, acabou: (f) => void (fim = f), mudou: () => undefined };
    motor.comecar(id);
    const ate = this.passeio.tempo + segundos;
    const estado = () => (fim ? 'fim' : `${motor.ativa?.cena}|${motor.ativa?.destinos.join()}|${motor.ativa?.pergunta?.n ?? ''}`);
    while (!fim && this.passeio.tempo < ate) {
      const agora = estado();
      const mudou = () => estado() !== agora;
      const q = motor.ativa?.pergunta;
      if (q) {
        motor.responder(responde(q.opcoes));
        continue;
      }
      const alvo = motor.destinos.map((l) => ({ l, d: Math.hypot(l.x - this.aqui.x, l.z - this.aqui.z) })).sort((a, b) => a.d - b.d)[0];
      if (alvo && alvo.d > 6 && !this.ir(alvo.l, mudou) && !mudou()) return null;
      this.esperar(mudou, 20);
    }
    return fim;
  }
}
