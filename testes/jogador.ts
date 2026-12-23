import type { CarroDaRua } from '../src/fisica/frota';
import { geometriaDirecao } from '../src/fisica/direcao';
import { girar, limitar, rumoDe } from '../src/fisica/matematica';
import type { Jogo } from '../src/jogo';
import type { CarroDoTurno } from '../src/jogo/turno/frota';
import type { Objeto } from '../src/mapa/objetos';
import type { Pose } from '../src/mapa/vaga';
import { type Forma2, distancia, vistoDeCima } from '../src/pessoas/mente/plano';
import { type Trecho, recuar } from '../src/planejador/plano';
import { Olhos } from './olhos';
import { guardar, naFrente, proximo, trazer } from './rota-turno';

/** O que ele quer agora: as teclas apertadas e, se for hora de olhar para a tela, o nome da foto. */
export interface Vontade {
  teclas: readonly string[];
  foto?: string;
}
export type Roteiro = Generator<Vontade, void, void>;

const solto: Vontade = { teclas: [] };
const volta = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Grade em que ele pensa o caminho a pé, em metros, e a folga que deixa dos obstáculos. */
const CELULA = 0.3;
const FOLGA = 0.34;
/** Até onde (m) o caminho a pé pode se afastar de quem anda e de onde ele vai. */
const EM_VOLTA = 26;
/** De manobra, em m/s. */
const RITMO = 0.95;
/** Subindo mais que isto (metros por metro) ele vai a este passo, que devagar o carro volta. */
const [LADEIRA, SUBINDO] = [0.05, 1.5];
/** O pé leva isto (s) para afundar o freio, que então segura isto (m/s²). Parar um palmo antes já entorta a curva seguinte. */
const [NO_PEDAL, FREADA] = [0.12, 3];
/** Quanto o volante (de -1 a 1) pode ficar longe do que ele quer. */
const NO_PONTO = 0.03;
/** Saiu do caminho por mais que isto (m, rad): para e pensa outro de onde está. */
const [DESVIO, TORTO] = [0.09, 0.07];
/** Quanto espera, em ms, por um cliente que está passando na frente. */
const ESPERA_PASSAR = 6000;
/** Quanto ele tenta deixar entre a lata e o resto, em metros: primeiro com sobra, depois como der. */
const SOBRA = [0.22, 0.12, 0.05];

/**
 * Joga como gente: só lê o jogo e diz que teclas estariam apertadas neste instante. Quem as aperta de verdade é o
 * navegador, de fora. Caminho de carro é o do planejador; a pé, ele acha o seu entre os carros.
 */
export class Jogador {
  constructor(protected readonly jogo: Jogo) {}

  protected get plantao() {
    return this.jogo.expediente!.plantao;
  }

  private get acabou(): boolean {
    return this.jogo.tela === 'resultado';
  }

  /** O turno inteiro, sem quadro de chaves: vai a pé até o carro, entra com F, dirige e desce com F. */
  *turno(): Roteiro {
    for (let n = 1; !this.acabou; n++) {
      const { turno } = this.plantao;
      // enquanto todos jantam e ninguém chega, não há o que fazer
      let pedido = proximo(turno);
      for (; !pedido && !this.acabou; pedido = proximo(turno)) yield solto;
      if (!pedido) return;
      const { tipo, visita: { carro } } = pedido;
      const [id] = tipo === 'buscar' ? this.semSentar(() => naFrente(turno, carro) ?? []) : [];
      const c = id ? turno.carro(id) : carro;
      yield* this.irAte(c, `${n}-${c.id}`);
      yield* this.dirigir((folga) => (id ? guardar(turno, c, folga, carro) : tipo === 'guardar' ? guardar(turno, c, folga) : trazer(turno, c, folga)), c, `${n}-${c.id}`);
      yield* this.descer();
      yield { teclas: [], foto: `${n}-${c.id}-desceu` };
    }
  }

  /** O planejador mexe em quem está ao volante para fazer a conta. */
  private semSentar<T>(conta: () => T): T {
    const { turno } = this.plantao;
    const de = turno.atual;
    try {
      return conta();
    } finally {
      turno.atual = de;
    }
  }

  *esperar(ms: number, ...teclas: string[]): Roteiro {
    for (const ate = performance.now() + ms; performance.now() < ate; ) yield { teclas };
  }

  private *tocar(tecla: string, ...outras: string[]): Roteiro {
    yield* this.esperar(110, tecla, ...outras);
    yield* this.esperar(110, ...outras);
  }

  /** Anda até o carro ficar ao alcance da mão e entra. */
  protected *irAte(c: CarroDoTurno, nome: string): Roteiro {
    const { aPe } = this.jogo;
    const real = this.plantao.carro(c)!;
    const campo = this.campoAte(real);
    for (let antes = performance.now(); aPe.alvo !== real || campo.falta(aPe.quem.andante) > 0.9; ) {
      const { andante } = aPe.quem;
      const [x, z] = campo.adiante(andante, 5);
      yield { teclas: this.paraLa(x - andante.x, z - andante.z, campo.falta(andante) > 7) };
      if (performance.now() - antes > 60_000) throw new Error(`não chegou a pé no carro ${c.id}: parou em ${andante.x.toFixed(1)}, ${andante.z.toFixed(1)}`);
    }
    yield* this.esperar(500);
    yield { teclas: [], foto: `${nome}-ao-lado` };
    yield* this.tocar('KeyF');
    const ate = performance.now() + 15_000;
    while (aPe.quem.modo !== 'dentro') {
      yield solto;
      if (performance.now() > ate) throw new Error(`não entrou no carro ${c.id}`);
    }
    yield* this.esperar(900);
  }

  /** As teclas de andar valem em relação à câmera, de 45 em 45 graus. */
  private paraLa(dx: number, dz: number, correndo: boolean): string[] {
    const { rumo } = this.jogo.aPe.camera;
    const oitavo = Math.round(volta(Math.atan2(dx, dz) - rumo) / (Math.PI / 4));
    const [frente, lado] = [Math.round(Math.cos((oitavo * Math.PI) / 4)), Math.round(Math.sin((oitavo * Math.PI) / 4))];
    return [frente > 0 ? 'KeyW' : frente < 0 ? 'KeyS' : '', lado > 0 ? 'KeyA' : lado < 0 ? 'KeyD' : '', correndo ? 'ShiftLeft' : ''].filter(Boolean);
  }

  /** Quanto falta andar, de cada ponto do chão deste andar, até alcançar este carro. */
  private campoAte(c: CarroDaRua) {
    const { partida, aPe } = this.jogo;
    const { x: ex, z: ez, corpo } = aPe.quem.andante;
    const { y } = corpo;
    const noNivel = ({ forma, pos: [, yo] }: Objeto) => {
      const [base, topo] = forma.tipo === 'carro' ? [yo, yo + forma.ficha.altura] : ((m: number) => [yo - m, yo + m] as const)(forma.tipo === 'caixa' ? forma.meia[1] : forma.altura / 2);
      return base! < y + 1.7 && topo! > y + 0.36;
    };
    const formas = [...partida.obstaculos, partida.dele.objeto].filter((o) => o.nome !== 'laje' && noNivel(o)).map((o) => [o, vistoDeCima(o)] as const);
    const dele = formas.find(([o]) => o === c.objeto)![1];
    const outros = formas.filter(([o]) => o !== c.objeto && o.forma.tipo === 'carro').map(([, f]) => f);
    const [x0, z0] = [Math.min(ex, dele.x) - EM_VOLTA, Math.min(ez, dele.z) - EM_VOLTA];
    const n = Math.ceil((Math.max(ex, dele.x) + EM_VOLTA - x0) / CELULA);
    const m = Math.ceil((Math.max(ez, dele.z) + EM_VOLTA - z0) / CELULA);
    const ponto = (k: number): [number, number] => [x0 + (k % n) * CELULA, z0 + Math.floor(k / n) * CELULA];
    const longeDe = (f: readonly Forma2[], [x, z]: [number, number]) => f.reduce((d, o) => Math.min(d, distancia(o, x, z).d), 9);
    const todas = formas.map(([, f]) => f);
    const livre = Uint8Array.from({ length: n * m }, (_, k) => Number(longeDe(todas, ponto(k)) > FOLGA));
    const falta = new Float64Array(n * m).fill(Infinity);
    let fila: number[] = [];
    for (let k = 0; k < n * m; k++) {
      const d = distancia(dele, ...ponto(k)).d;
      // dali este é o carro mais à mão, e não o vizinho
      if (livre[k] && d < 1 && d < longeDe(outros, ponto(k)) - 0.15) fila.push(k), (falta[k] = 0);
    }
    if (!fila.length) throw new Error('não há onde ficar de pé ao lado do carro');
    for (; fila.length; ) {
      const outra: number[] = [];
      for (const k of fila) {
        const i = k % n;
        for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
          const v = k + a + b * n;
          if ((!a && !b) || i + a < 0 || i + a >= n || v < 0 || v >= n * m || !livre[v] || (a && b && !(livre[k + a] && livre[k + b * n]))) continue;
          const d = falta[k]! + Math.hypot(a, b) * CELULA;
          if (d < falta[v]! - 1e-9) falta[v] = d, outra.push(v);
        }
      }
      fila = outra;
    }
    const daqui = ({ x, z }: { x: number; z: number }) => {
      const [i, j] = [Math.round((x - x0) / CELULA), Math.round((z - z0) / CELULA)];
      let melhor = i + j * n;
      // encostado em alguma coisa: vale a célula livre mais perto
      for (let a = -3; a <= 3; a++) for (let b = -3; b <= 3; b++) if (falta[i + a + (j + b) * n]! + Math.hypot(a, b) < falta[melhor]!) melhor = i + a + (j + b) * n;
      return melhor;
    };
    return {
      falta: (p: { x: number; z: number }) => falta[daqui(p)]!,
      adiante: (p: { x: number; z: number }, passos: number): [number, number] => {
        let k = daqui(p);
        for (let s = 0; s < passos; s++) for (let a = -1, de = k; a <= 1; a++) for (let b = -1; b <= 1; b++) if (falta[de + a + b * n]! < falta[k]!) k = de + a + b * n;
        return ponto(k);
      },
    };
  }

  /** Vai até o fim do caminho. Como todo mundo, no aperto para, olha de novo e refaz a conta de onde está. */
  private *dirigir(rota: (folga: number) => Trecho[], c: CarroDoTurno, nome: string): Roteiro {
    let semCaminho = 0;
    for (let vez = 0; vez < 24; vez++) {
      const trechos = this.pensar(rota);
      if (!trechos) semCaminho++;
      yield solto;
      if (trechos ? yield* this.seguir(trechos, c, vez ? null : nome) : yield* this.desencostar()) return;
      const { pos, rot } = this.jogo.partida.carro.foto();
      c.pose = { x: pos[0], z: pos[2], y: pos[1], rumo: rumoDe(rot) };
    }
    const { x, z, rumo } = this.plantao.turno.sitio.trazer(c.pose!);
    throw new Error(`não achou jeito de levar o carro ${c.id}: ficou em ${x.toFixed(1)}, ${z.toFixed(1)}, rumo ${rumo.toFixed(2)}; sem caminho nenhum ${semCaminho} vezes`);
  }

  private pensar(rota: (folga: number) => Trecho[]): Trecho[] | null {
    for (const folga of SOBRA) {
      try {
        return this.semSentar(() => rota(folga));
      } catch {
        // com esta sobra não passa
      }
    }
    return null;
  }

  /** Encostado, volta um palmo por onde veio. */
  private *desencostar(): Generator<Vontade, false, void> {
    const { carro, cambio } = this.jogo.partida;
    const s = cambio.marcha === 'R' ? 1 : -1;
    yield* this.engatar(s);
    const { pos: de } = carro.foto();
    const andou = () => Math.hypot(carro.foto().pos[0] - de[0], carro.foto().pos[2] - de[2]);
    for (const ate = performance.now() + 4000; andou() < 0.35 && performance.now() < ate; ) yield { teclas: carro.velocidade * s < 0.4 ? ['KeyW', 'AltLeft'] : [] };
    yield* this.parar();
    return false;
  }

  private *parar(): Roteiro {
    while (Math.abs(this.jogo.partida.carro.velocidade) > 0.03) yield { teclas: ['KeyS'] };
  }

  /** Volante com A e D, R para trocar de sentido, e o pé quase só no freio, que o carro anda sozinho. Falso: saiu do caminho. */
  private *seguir(trechos: readonly Trecho[], c: CarroDoTurno, nome: string | null): Generator<Vontade, boolean, void> {
    const { partida } = this.jogo;
    const { entreEixos: l } = c.ficha;
    const maximo = geometriaDirecao(c.ficha).estercoMaximo;
    const volanteDe = (curva: number) => limitar(Math.atan(curva * l) / maximo, -1, 1);
    const eixo = (): Pose => {
      const { pos, rot } = partida.carro.foto();
      return recuar({ x: pos[0], z: pos[2], rumo: rumoDe(rot) }, l / 2);
    };
    if (partida.carro.pedais.freioMao > 0.5) yield* this.tocar('Space', 'KeyS');
    let de = recuar(c.pose!, l / 2);
    let parou = 0;
    const olhos = new Olhos(partida.dele, partida.frota);
    for (const { curva, metros } of trechos) {
      const s = metros > 0 ? 1 : -1;
      const total = Math.abs(metros);
      const ideal = (d: number): Pose => (Math.abs(curva) < 1e-6 ? { x: de.x + Math.sin(de.rumo) * d, z: de.z + Math.cos(de.rumo) * d, rumo: de.rumo }
        : ((r: number) => ({ x: de.x + (Math.cos(de.rumo) - Math.cos(r)) / curva, z: de.z + (Math.sin(r) - Math.sin(de.rumo)) / curva, rumo: r }))(de.rumo + curva * d));
      if (total > 0.05) {
        yield* this.engatar(s);
        // parado, com o pé no freio, vira o volante
        const alvo = volanteDe(curva);
        for (const ate = performance.now() + 6000; Math.abs(partida.carro.pedais.volante - alvo) > NO_PONTO && performance.now() < ate; ) yield { teclas: ['KeyS', ...this.girar(alvo)] };
        if (++parou === 3 && nome) yield { teclas: ['KeyS'], foto: `${nome}-dirigindo` };
        let feito = 0;
        for (let [enguicado, empurrando] = [0, false]; ; ) {
          const v = eixo();
          const longe = (d: number) => ((p) => Math.hypot(p.x - v.x, p.z - v.z))(ideal(d * s));
          while (feito < total && longe(feito + 0.02) < longe(feito)) feito += 0.02;
          while (feito > 0 && longe(feito - 0.02) < longe(feito)) feito -= 0.02;
          const vel = partida.carro.velocidade * s;
          const falta = total - feito;
          if (falta <= 0.02 + vel * NO_PEDAL + (vel * vel) / (2 * FREADA)) break;
          const o = ideal(feito * s);
          const lado = (v.x - o.x) * Math.cos(o.rumo) - (v.z - o.z) * Math.sin(o.rumo);
          const alvo = volanteDe(curva - 0.45 * lado - s * 1.1 * volta(v.rumo - o.rumo));
          const ladeira = girar(partida.carro.foto().rot, [0, 0, s])[1] > LADEIRA;
          const teto = Math.min(ladeira ? SUBINDO : RITMO, Math.sqrt(1.2 * falta) + 0.1);
          if (vel > teto * 0.4 || !enguicado) enguicado = performance.now();
          // um cliente apareceu no caminho: espera ele passar e, se ele não passa, pensa outro
          if (olhos.barrado(s)) {
            const ate = performance.now() + ESPERA_PASSAR;
            while (olhos.barrado(s) && performance.now() < ate) yield { teclas: ['KeyS'] };
            if (olhos.barrado(s)) return false;
            enguicado = 0;
            continue;
          }
          const parado = performance.now() - enguicado;
          if (parado > 4000 || Math.abs(lado) > DESVIO || Math.abs(volta(v.rumo - o.rumo)) > TORTO) {
            yield* this.parar();
            return false;
          }
          // na rampa e na subidinha do portão o carro não vai sozinho: meio pé no acelerador até ele embalar, e o pé inteiro se não bastar
          empurrando = ladeira ? vel < teto * 0.85 : parado > 400 || (empurrando && vel < teto * 0.8);
          const fundo = ladeira ? vel < teto * 0.5 : parado > 1200;
          yield { teclas: [...this.girar(alvo), ...(vel > teto * (ladeira ? 1.3 : 1) ? ['KeyS'] : empurrando ? ['KeyW', ...(fundo ? [] : ['AltLeft'])] : [])] };
        }
        yield* this.parar();
      }
      de = ideal(metros);
    }
    yield* this.esperar(250, 'KeyS');
    return true;
  }

  private girar(alvo: number): string[] {
    const falta = alvo - this.jogo.partida.carro.pedais.volante;
    return Math.abs(falta) < NO_PONTO ? [] : [falta > 0 ? 'KeyA' : 'KeyD'];
  }

  private *engatar(s: 1 | -1): Roteiro {
    const { cambio } = this.jogo.partida;
    for (let vez = 0; (cambio.marcha === 'R') !== s < 0 || cambio.marcha === 'P' || cambio.marcha === 'N'; vez++) {
      if (vez > 4) throw new Error(`a alavanca ficou em ${cambio.marcha}`);
      yield* this.tocar('KeyR', 'KeyS');
    }
  }

  protected *descer(): Roteiro {
    const { quem } = this.jogo.aPe;
    yield* this.tocar('KeyF');
    for (const ate = performance.now() + 15_000; quem.modo !== 'aPe'; ) {
      yield solto;
      if (performance.now() > ate) throw new Error('não desceu do carro');
    }
    yield* this.esperar(700);
  }
}
