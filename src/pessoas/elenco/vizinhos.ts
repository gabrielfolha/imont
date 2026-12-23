import type { FichaCarro } from '../../carros';
import { type Quat, type V3, rumoDe } from '../../fisica/matematica';
import { type Aparencia, sortearAparencia } from '../aparencia';
import { type Ocasiao, frase } from '../falas';
import type { Multidao } from '../mente/multidao';
import type { Pessoa } from '../mente/pessoa';
import { type Forma2, distancia, formaDoCarro } from '../mente/plano';
import type { Ato, Elenco } from './index';
import type { Personagem, Ponto } from './personagem';

/** Um carro parado atrapalhando alguém, como a vizinhança conta. */
export interface Reclamacao {
  carro: { readonly indice: number; readonly objeto: { pos: V3; rot: Quat }; readonly carro: { readonly ficha: FichaCarro } };
  motivo: 'garagem' | 'prende' | 'rua' | 'calcada' | 'vaga';
  /** 1 alguém olha; 2 buzina ou grita do portão; 3 vem até o carro; 4 reclama alto. */
  gravidade: 1 | 2 | 3 | 4;
  quem: { readonly tipo: string; readonly id: string };
  onde: readonly [x: number, z: number];
}

/** Por onde alguém sai de casa: atrás do portão e na calçada. */
export interface Portao {
  dentro: Ponto;
  fora: Ponto;
}

export interface Rua {
  /** O portão de quem mora mais perto daqui. */
  portao(x: number, z: number): Portao;
  /** O jogador, se está a pé. */
  jogador(): Ponto | null;
  /** Buzina ou assobio que vem deste ponto. */
  buzinar(x: number, z: number, brava: boolean): void;
}

interface Caso {
  r: Reclamacao;
  quem: Personagem;
  portao: Portao;
  /** Segundos até falar de novo. */
  proxima: number;
  /** Já resolvido: está voltando para casa. */
  indo: boolean;
}

/** Quem para para olhar, no máximo a esta distância (m). */
const VISTA = 16;
/** Do corpo até a lataria, quando vem reclamar. */
const JUNTO = 0.85;
const DE_PERTO: Record<Reclamacao['motivo'], Ocasiao> = { garagem: 'garagem', prende: 'prende', rua: 'rua', calcada: 'calcada', vaga: 'olhando' };

/** O mesmo morador tem sempre a mesma cara. */
function caraDe(id: string): Aparencia {
  let h = 17;
  for (const c of id) h = (h * 31 + c.charCodeAt(0)) % 100_003;
  return sortearAparencia(h);
}

/** Encena as reclamações da vizinhança: quem passa repara, o morador grita do portão, vem até o carro, reclama e, quando o carro sai, volta para casa. */
export class Vizinhos implements Ato {
  private readonly casos = new Map<string, Caso>();

  constructor(private readonly elenco: Elenco, private readonly multidao: Multidao, private readonly rua: Rua) {}

  /** Subiu a gravidade de um caso. */
  reclamar(r: Reclamacao): void {
    if (r.gravidade === 1 || r.motivo === 'vaga') return this.olhar(r);
    const c = this.caso(r);
    if (!c) return this.olhar(r);
    c.r = r;
    c.proxima = 0;
    if (c.indo) this.chamar(c);
    if (r.gravidade === 2) this.rua.buzinar(r.onde[0], r.onde[1], false);
    if (r.gravidade >= 3) this.irAteOCarro(c);
    if (r.gravidade === 4) this.rua.buzinar(r.onde[0], r.onde[1], true);
  }

  /** O carro saiu: agradece e volta para dentro. */
  sossegar(r: Reclamacao): void {
    const c = this.casos.get(chave(r));
    if (!c || c.indo) return;
    c.indo = true;
    const { p } = c.quem;
    c.quem.parar().chamar(() => {
      p.humor = 0.7;
      p.dizer(frase('sossegou', p.sorte));
    }).fazer('acenar').irPor(() => [c.portao.fora]).atravessar(...c.portao.dentro).sumir().chamar(() => this.casos.delete(chave(c.r)));
  }

  passo(dt: number): void {
    for (const c of this.casos.values()) {
      this.insistir(c, dt);
      c.quem.passo(dt);
    }
  }

  zerar(): void {
    for (const c of this.casos.values()) c.quem.parar().sumir().passo(0);
    this.casos.clear();
  }

  /** Quem passava por ali para um instante e comenta. */
  private olhar(r: Reclamacao): void {
    const { pos } = r.carro.objeto;
    const longe = (p: Pessoa) => Math.hypot(p.x - pos[0], p.z - pos[2]);
    const livre = (p: Pessoa) => p.guia === 'mente' && !p.caida && !p.parada && !p.esperando && !!p.trajeto && !p.trajeto.trecho(p.s).travessia;
    const p = this.multidao.pessoas.filter((q) => livre(q) && longe(q) < VISTA).sort((a, b) => longe(a) - longe(b))[0];
    if (!p) return;
    p.ficar(3.2, 'cintura', Math.atan2(pos[0] - p.x, pos[2] - p.z));
    p.olhar = [pos[0], 0.8, pos[2]];
    p.humor = -0.3;
    p.dizer(frase('olhando', p.sorte));
  }

  private caso(r: Reclamacao): Caso | null {
    const k = chave(r);
    const ja = this.casos.get(k);
    if (ja) return ja;
    const nome = `vizinho:${r.quem.id}`;
    // a mesma pessoa não reclama de dois carros ao mesmo tempo
    if ([...this.casos.values()].some((c) => c.quem.nome === nome)) return null;
    const portao = this.rua.portao(r.onde[0], r.onde[1]);
    const c: Caso = { r, quem: this.elenco.criar(nome, caraDe(r.quem.id)), portao, proxima: 0, indo: true };
    this.casos.set(k, c);
    return c;
  }

  /** Sai no portão. */
  private chamar(c: Caso): void {
    const { dentro, fora } = c.portao;
    const paraFora = Math.atan2(fora[0] - dentro[0], fora[1] - dentro[1]);
    const voltando = c.quem.visivel;
    c.indo = false;
    c.quem.parar();
    if (!voltando) c.quem.aparecer(dentro[0], dentro[1], paraFora).atravessar(...fora);
  }

  private forma({ carro }: Reclamacao): Forma2 & { tipo: 'caixa' } {
    const { pos, rot } = carro.objeto;
    return formaDoCarro(carro.carro.ficha, pos[0], pos[2], rumoDe(rot));
  }

  private irAteOCarro(c: Caso): void {
    c.quem.irPor(() => {
      const { x, z } = c.quem.p;
      const q = distancia(this.forma(c.r), x, z);
      return [[x - q.nx * (q.d - JUNTO), z - q.nz * (q.d - JUNTO)]];
    });
  }

  /** Enquanto o carro não sai, olha para ele (ou para o dono dele, se está ali a pé) e volta a falar. */
  private insistir(c: Caso, dt: number): void {
    const { p } = c.quem;
    if (c.indo || !c.quem.livre || p.caida) return;
    const { pos } = c.r.carro.objeto;
    const j = this.rua.jogador();
    const comEle = !!j && Math.hypot(j[0] - p.x, j[1] - p.z) < 7;
    const [ax, az] = comEle ? j : [pos[0], pos[2]];
    c.quem.virar(dt, Math.atan2(ax - p.x, az - p.z));
    p.olhar = [ax, comEle ? 1.5 : 0.8, az];
    p.humor = c.r.gravidade > 3 ? -1 : -0.5;
    if ((c.proxima -= dt) > 0) return;
    const { gravidade, motivo } = c.r;
    c.proxima = (gravidade === 2 ? 11 : gravidade === 3 ? 9 : 6) * (0.8 + p.sorte() * 0.5);
    p.dizer(frase(gravidade === 2 ? 'portao' : gravidade === 4 && p.sorte() < 0.6 ? 'bravo' : DE_PERTO[motivo], p.sorte));
    p.fazer(gravidade === 2 ? 'chamar' : gravidade === 4 ? (p.sorte() < 0.5 ? 'xingar' : 'reclamar') : p.sorte() < 0.5 ? 'reclamar' : 'relogio');
  }
}

const chave = (r: Reclamacao): string => `${r.carro.indice} ${r.motivo} ${r.quem.id}`;
