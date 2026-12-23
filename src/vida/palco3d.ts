import type { FichaCarro, ModeloCarro } from '../carros';
import type { Personagem } from '../pessoas/elenco';
import type { Gente } from '../pessoas/gente3d';
import type { Pessoa } from '../pessoas/mente/pessoa';
import type { CarroComPortas } from '../pessoas/pela-porta';
import { soltarPortas } from '../pessoas/portas';
import type { TransitoNaTela } from '../transito/desenho';
import { ModeloSo } from '../transito/lataria';
import type { Motorista } from '../transito/motorista';
import { type Relogio, type Roteiro, sumir } from './andar';
import type { Servico } from './servicos';
import { NO_ESCURO, type Palco, type Visita, juntoDaPorta } from './visitas';

/** Mais longe que isto de quem joga, em metros, ninguém repara na porta. */
const REPARA = 70;
/** Segundos para passar pela porta. Depois disso, não havia espaço para abri-la. */
const PRAZO = 14;

/** Um carro de portas soltas que faz as vezes do que está na rua enquanto alguém passa por elas. */
interface Duble {
  lataria: ModeloSo;
  de: Motorista | null;
  carro: CarroComPortas;
}

/** Descer e entrar à vista de quem joga: a porta abre, a pessoa passa e a porta fecha. */
export class Palco3D implements Palco {
  private readonly dubles = new Map<string, Duble>();
  /** Onde está quem joga. */
  foco = { x: 0, z: 0 };

  constructor(private readonly naTela: TransitoNaTela, private readonly gente: Gente, private readonly donos: ReadonlyMap<Pessoa, Personagem>, private readonly escondido: (x: number, z: number) => boolean) {}

  /** De que carros se pode ver alguém descer. */
  readonly modelos = new Set<string>();

  /** Separa as portas deste modelo, aos pedaços. */
  *preparar(ficha: FichaCarro, modelo: ModeloCarro): Servico {
    yield* soltarPortas(modelo, ficha);
    const lataria = new ModeloSo(ficha, modelo);
    lataria.mostrar(false);
    this.naTela.grupo.add(modelo.grupo);
    const d: Duble = { lataria, de: null, carro: { ficha, modelo, foto: () => this.naTela.onde(d.de!) } };
    this.dubles.set(ficha.id, d);
    this.modelos.add(ficha.id);
  }

  private duble({ m }: Visita): Duble | null {
    const { x, z } = m.pose;
    if (Math.hypot(x - this.foco.x, z - this.foco.z) > REPARA || this.escondido(x, z)) return null;
    return this.dubles.get(m.carro!.ficha) ?? null;
  }

  *descer(v: Visita, r: Relogio): Roteiro {
    const d = this.duble(v);
    if (!d) return yield* NO_ESCURO.descer(v, r);
    yield* this.usar(d, v, function* (quem) {
      quem.sentarEm(d.carro).descer();
      yield* passar(quem, r);
    });
  }

  *entrar(v: Visita, r: Relogio): Roteiro {
    const d = this.duble(v);
    if (!d) return yield* NO_ESCURO.entrar(v, r);
    yield* this.usar(d, v, function* (quem) {
      quem.entrarEm(d.carro);
      yield* passar(quem, r);
      sumir(v.dono);
    });
  }

  /** O dublê entra no lugar do carro, um de cada vez, e sai de cena mesmo se a visita for interrompida. */
  private *usar(d: Duble, { m, dono }: Visita, cena: (quem: Personagem) => Roteiro): Roteiro {
    while (d.de) yield;
    d.de = m;
    this.naTela.dublar(m, d.lataria);
    const quem = this.donos.get(dono)!;
    try {
      yield* cena(quem);
    } finally {
      // não havia como abrir a porta, ou uma batida o pegou no meio dela: fica de pé ali do lado
      if (dono.guia === 'carro') {
        dono.largar(...juntoDaPorta(m), m.pose.rumo);
        dono.guia = 'mente';
      }
      this.gente.portaDe(dono).largar();
      quem.carro = null;
      quem.parar();
      if (dono.guia !== 'fora') this.gente.plantar(dono);
      this.naTela.dublar(m, null);
      d.de = null;
    }
  }
}

/** Anda com a fila dele até acabar ou estourar o prazo. */
function* passar(quem: Personagem, r: Relogio): Roteiro {
  for (let t = 0; !quem.livre && t < PRAZO; t += quem.p.caida ? 0 : r.dt) {
    quem.passo(r.dt);
    yield;
  }
}
