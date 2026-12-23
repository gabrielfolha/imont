import type { FichaCarro } from '../src/carros';
import { CAMADA, type Jolt } from '../src/fisica/jolt';
import { limitar, rumoDe } from '../src/fisica/matematica';
import { catalogo } from '../src/garagem/catalogo';
import type { CidadeDaHistoria } from '../src/historia/lugares';
import { type Tocada, trilho } from '../src/historia/ensaio';
import type { Motor } from '../src/historia/motor';
import type { MundoFisico } from '../src/historia/mundo-fisico';
import type { Fim } from '../src/historia/motor';
import type { Pose } from '../src/mapa/vaga';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { VolanteTeclado, jeitoDoVolante } from '../src/jogo/volante';
import { FISICA, type Malha } from '../src/real/malha';
import { ChaoEmBlocos } from '../src/real/chao-blocos';
import { criarPisoEm } from '../src/real/minimapa-real';
import { estaNaHora } from '../src/real/parados';
import { type PlantaBloco, plantaDe } from '../src/real/planta';
import { Passeio } from '../src/real/passeio';
import { objetosDe } from '../src/real/soltas';
import { NADA } from './apoio';
import { CENTRO, cidadeSobPedido, emVolta, gerar, lerCidade } from './apoio-real';

/** Os carros parados mudam com o dia: aqui são os das três da tarde, a hora de quem joga sem relógio. */
const A_TARDE = 15;
const volta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Põe um bloco na física: chão, guia, parede, o que cai e os carros parados. Devolve como tirá-lo. */
function porBloco(p: Passeio, pneus: ChaoEmBlocos, c: ReturnType<typeof lerCidade>, k: string, ficha: FichaCarro): () => void {
  const [i, j] = k.split('_').map(Number) as [number, number];
  const b = gerar(c, i, j);
  const [chao, solido] = [b.malhas.filter((m) => FISICA[m.nome] === 'chao'), b.malhas.filter((m) => FISICA[m.nome] === 'obstaculo')];
  pneus.por(k, chao, b.x0, b.z0);
  const por = (lista: Malha[], camada: number, atrito: number) => lista.map((m) => p.mundo.porMalha(Float32Array.from(m.posicoes), Uint32Array.from(m.indices), [b.x0, 0, b.z0], camada, atrito));
  const corpos = [...por(chao, CAMADA.chao, 0.6), ...por(solido, CAMADA.obstaculo, 0.3)];
  // árvore, poste, placa e lixeira: no jogo só os de perto têm corpo; aqui, todos
  const soltos = [...b.soltas.coisas, ...b.soltas.placas.map((q) => ({ nome: 'placa' as const, ...q }))].flatMap((s) => objetosDe(s));
  for (const o of soltos) p.mundo.por(o);
  p.estacionados.por(k, b.parados.filter((o) => estaNaHora(o, A_TARDE)).map((o) => ({ id: o.id, pos: [o.x, o.y, o.z], rot: o.rot, cor: o.cor, volante: o.volante, ficha: catalogo.find((m) => m.id === o.ficha)?.ficha ?? ficha })));
  return () => {
    p.estacionados.tirar(k);
    pneus.tirar(k);
    for (const o of soltos) p.mundo.tirarObjeto(o);
    for (const corpo of corpos) p.mundo.tirar(corpo);
  };
}

/** A cidade toda na física, com os blocos entrando e saindo em volta de quem anda, como no jogo. */
export function cidadeQueAnda(J: Jolt, ficha: FichaCarro): { rua: Passeio; seguir(x: number, z: number): void } {
  const c = cidadeSobPedido();
  const p = new Passeio(J, ficha, { ...AJUSTES_PADRAO }, 'automatico');
  const pneus = new ChaoEmBlocos();
  p.mundo.chao = pneus;
  const postos = new Map<string, { planta: PlantaBloco; tirar(): void }>();
  const plantas = function* () {
    for (const { planta } of postos.values()) yield planta;
  };
  const piso = criarPisoEm(plantas);
  p.pisoEm = piso.pisoEm;
  let em = '';
  return { rua: p, seguir(x, z) {
    const [i, j] = [Math.floor(x / c.indice.lado), Math.floor(z / c.indice.lado)];
    if (em === `${i}_${j}`) return;
    em = `${i}_${j}`;
    for (const [k, { tirar }] of postos) {
      const [a, b] = k.split('_').map(Number) as [number, number];
      if (Math.max(Math.abs(a - i), Math.abs(b - j)) > 2 && postos.delete(k)) tirar();
    }
    for (let b = j - 1; b <= j + 1; b++) for (let a = i - 1; a <= i + 1; a++) {
      const k = `${a}_${b}`;
      c.emVoltaDe(a, b);
      if (!postos.has(k) && c.blocos.has(k)) postos.set(k, { planta: plantaDe(c.blocos.get(k)!), tirar: porBloco(p, pneus, c, k, ficha) });
    }
    piso.limpar();
  } };
}

/**
 * Um recorte da cidade gravada na física de verdade, inteiro ou só os blocos em volta de um ponto: o mesmo chão, guia, poste e
 * parede do jogo, sem tela. Os carros parados só aparecem para quem chama `estacionados.seguir`, como no jogo.
 */
export function cidadeSolida(J: Jolt, ficha: FichaCarro, perto?: { x: number; z: number }, recorte = perto ? emVolta(perto) : CENTRO): Passeio {
  const c = lerCidade(recorte);
  const p = new Passeio(J, ficha, { ...AJUSTES_PADRAO }, 'automatico');
  const pneus = new ChaoEmBlocos();
  p.mundo.chao = pneus;
  const plantas = c.indice.blocos.map((k) => {
    porBloco(p, pneus, c, k, ficha);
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
  /** Onde o carro sentiu mais do que uma direção calma faz sentir: aponta a guia, o buraco ou a batida. */
  readonly trancos: string[] = [];
  private sentiu = -9;
  /** Por que ele largou o caminho, se largou. */
  desistiu = '';
  /** Quanto pé a mais o carro parado pediu: numa guia ou ladeira, quem dirige na boa também pisa mais. */
  private insiste = 0;
  /** Freio a mais de quem quer ficar parado e ainda escorrega: na ladeira o pé leve não segura. */
  private segura = 0;
  private readonly volante: VolanteTeclado;

  constructor(readonly passeio: Passeio, readonly mundo: MundoFisico, readonly motor: Motor, readonly cidade: CidadeDaHistoria, readonly tocada: Tocada, readonly mao: Mao = 'dosada', private readonly seguir: (x: number, z: number) => void = () => undefined) {
    this.volante = new VolanteTeclado(passeio.carro.geometria.volanteMaximo, jeitoDoVolante(passeio.ficha));
  }

  get aqui(): Pose {
    const { pos, rot } = this.passeio.foto();
    return { x: pos[0], z: pos[2], rumo: rumoDe(rot) };
  }

  private get onde(): string {
    const { x, z } = this.aqui;
    return `${this.cidade.ruas.nome(this.cidade.naRua({ x, z }).peca)} (${x.toFixed(0)}, ${z.toFixed(0)})`;
  }

  /** O chão nas duas trilhas das rodas, de 2 m atrás a 4 m à frente, de meio em meio metro, em centímetros: mostra o degrau que prendeu o carro. */
  private get chao(): string {
    const { pos } = this.passeio.foto();
    const { rumo } = this.aqui;
    const meia = this.passeio.ficha.bitolaDianteira / 2;
    const trilha = (lado: number) => Array.from({ length: 13 }, (_, i) => {
      const s = i / 2 - 2;
      const y = this.passeio.mundo.alturaAbaixo(pos[0] + s * Math.sin(rumo) + lado * Math.cos(rumo), pos[1] + 2, pos[2] + s * Math.cos(rumo) - lado * Math.sin(rumo));
      return y === null ? '?' : ((y - pos[1]) * 100).toFixed(0);
    }).join(' ');
    return `chão E ${trilha(meia)} | D ${trilha(-meia)}`;
  }

  private anotar(): void {
    const { sentido: s } = this.motor;
    const p = this.pior;
    p.curva = Math.max(p.curva, Math.abs(s.curva));
    p.freada = Math.max(p.freada, s.freada);
    p.arrancada = Math.max(p.arrancada, -s.freada);
    p.pulo = Math.max(p.pulo, s.pulo);
    const { passeio } = this;
    if (passeio.tempo - this.sentiu < 1 || (Math.abs(s.freada) < 5 && Math.abs(s.curva) < 3.4 && s.pulo < 6)) return;
    this.sentiu = passeio.tempo;
    this.trancos.push(`${this.onde} a ${(passeio.carro.velocidade * 3.6).toFixed(0)} km/h: freada ${s.freada.toFixed(1)}, curva ${s.curva.toFixed(1)}, pulo ${s.pulo.toFixed(1)}; ${this.chao}`);
  }

  /** Um passo da física com o carro mirando a velocidade `alvo` e o ponto `mira`. */
  private passo(alvo: number, dobra: number): void {
    const { carro } = this.passeio;
    const v = carro.velocidade;
    const g = carro.geometria;
    this.segura = alvo === 0 ? Math.min(0.6, this.segura + 0.5 / 240) : 0;
    const quer = limitar(Math.atan(this.passeio.ficha.entreEixos * dobra) / g.estercoMaximo, -1, 1);
    if (this.mao === 'teclado') {
      const falta = quer * g.volanteMaximo - this.volante.angulo;
      const a = { rapidez: AJUSTES_PADRAO.giroVolante, retorno: AJUSTES_PADRAO.voltaVolante };
      this.volante.passo(Math.abs(falta) < 0.12 ? 0 : Math.sign(falta), v, a, 1 / 240);
      const [frente, tras] = [Number(v < alvo - 0.4 && alvo > 0), Number(v > alvo + 0.9 || (alvo === 0 && Math.abs(v) > 0.05))];
      this.passeio.passo({ ...NADA, analogico: false, meioPe: true, frente, tras, volante: this.volante.angulo / g.volanteMaximo });
    } else {
      const erro = alvo - v;
      this.passeio.passo({ ...NADA, frente: alvo > 0 ? limitar(0.12 + erro * 0.45 + this.insiste, 0, 0.8 + this.insiste / 3) : 0, tras: alvo === 0 ? limitar(Math.abs(v) * 0.22 + 0.1 + this.segura, 0, 0.8) : limitar(-erro * 0.22 - 0.02, 0, 0.7), volante: quer });
    }
    this.anotar();
  }

  /** Vai até o lugar e para. Falso se ficou preso no caminho ou se `muda` avisou: aí ele para na boa, sem sair da faixa. */
  ir(l: Pose, muda: () => boolean = () => false): boolean {
    const t = trilho(this.cidade, this.aqui, l, this.tocada);
    if (!t) {
      this.desistiu = `sem caminho da ${this.onde}`;
      return false;
    }
    const { pontos, limite } = t;
    const total = pontos.at(-1)!.m;
    let k = 0;
    let preso = 0;
    /** A que velocidade ainda pode andar quem já decidiu parar. */
    let parando = Infinity;
    while (preso < 12) {
      if (parando === Infinity && muda()) parando = Math.abs(this.passeio.carro.velocidade);
      parando = Math.max(0, parando - (this.tocada.freia * 4) / 240);
      if (parando === 0 && Math.abs(this.passeio.carro.velocidade) < 0.05) {
        this.insiste = 0;
        return false;
      }
      const { x, z, rumo } = this.aqui;
      this.seguir(x, z);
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
      const alvo = Math.min(parando, Math.max(0.8, Math.min(limite[Math.min(limite.length - 1, k + 1)]!, Math.sqrt(2 * this.tocada.freia * Math.max(0.05, falta - 0.6)))));
      for (let i = 0; i < 4; i++) this.passo(alvo, (2 * Math.sin(alfa)) / dist);
      preso = Math.abs(v) < 0.2 ? preso + 4 / 240 : 0;
      const antes = this.insiste;
      this.insiste = limitar(antes + (preso > 1.5 && alvo > 0 ? 0.25 : -0.1) * (4 / 240), 0, 0.6);
      if (!antes && this.insiste) this.trancos.push(`${this.onde}: parou e precisou pisar mais`);
    }
    this.insiste = 0;
    if (preso >= 12) {
      const { rodas, trem, pedais: pes } = this.passeio.carro;
      const giram = rodas.map((r) => (r.omega * this.passeio.ficha.raioRoda).toFixed(1)).join(' ');
      this.desistiu = `preso na ${this.onde}, faltando ${(total - pontos[k]!.m).toFixed(0)} m; pé ${pes.acelerador.toFixed(2)}, freio ${pes.freio.toFixed(2)}, marcha ${trem.engatada}, ${trem.rpm.toFixed(0)} rpm, rodas a ${giram} m/s; ${this.chao}`;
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
  jogar(id: string, responde: (opcoes: readonly { id: string }[]) => string, segundos = 1500): Fim | null {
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
      this.desistiu = '';
      // o que mudou pode já ter voltado a ser como era enquanto ele freava: aí é só seguir
      if (alvo && alvo.d > 6 && !this.ir(alvo.l, mudou) && this.desistiu) return null;
      if (mudou()) continue;
      this.esperar(mudou, 20);
    }
    return fim;
  }
}
