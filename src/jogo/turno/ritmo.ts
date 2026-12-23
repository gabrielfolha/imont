import type { CarroDoTurno } from './frota';
import { ENQUANTO_ISSO } from './fregueses';
import { VAGA } from '../../lugares/restaurante/medidas';
import { vagaDe } from '../../lugares/restaurante/vagas';
import { vagaEm } from './lugar';
import type { Turno } from './turno';
import { Visita } from './visita';

/** Quanto dura uma calmaria, em segundos: dá para respirar e arrumar o pátio, não para cansar de esperar. */
const CALMARIA = 25;
/** Se alguém vai se mexer daqui a menos que isto (s), não é preciso chamar ninguém. */
const LOGO = 20;
/** Quem paga menos: não é freguês, e só quer o carro. */
const [BASE, CALMA, LIMITE] = [8, 90, 330];

/** O que as mesas dizem quando querem o carro. */
const PEDEM = [
  'Boa! O nosso está aí em algum lugar, né?', 'A conta veio certa. Isso nunca acontece. Traz o carro antes que mude.', 'Comemos demais. Se puder parar bem na porta, a gente agradece.',
  'Era para dividir a sobremesa. Ninguém dividiu. Nosso carro, por favor.', 'O bebê dormiu. É agora ou nunca.', 'Combinamos de ir embora cedo. Pela primeira vez deu certo.',
  'Ele diz que dirige, eu digo que dirijo. Traz que a gente decide.', 'Pode trazer o nosso? É o que está com a cadeirinha e a bola de praia.',
] as const;

/**
 * Cuida para nunca faltar o que fazer. Com ele parado e ninguém precisando de nada, quem ainda ia chegar chega antes e, sem
 * mais ninguém para chegar, uma das mesas pede a conta: todo carro do pátio é de alguém que está lá dentro.
 */
export class Ritmo {
  /** Há quanto tempo ninguém precisa dele. */
  private folga = 0;
  /** Quantos segundos as chegadas já foram adiantadas. */
  adianto = 0;
  private chamadas = 0;

  constructor(private readonly turno: Turno) {}

  /** Um passo do relógio. Devolve a mesa que vai pedir a conta agora, se for a vez de uma. */
  passo(dt: number): Visita | null {
    const { turno, folga } = this;
    const { visitas, atual, tempo } = turno;
    if (atual || turno.pedidos.length || visitas.some((v) => v.fase === 'chegando' || v.fase === 'acertando' || v.fase === 'naPorta')) this.folga = 0;
    else this.folga += dt;
    if (folga < CALMARIA) return null;
    const chegam = visitas.filter((v) => v.fase === 'porVir').map((v) => v.jantar.chega! - tempo - this.adianto);
    if (chegam.length) {
      const falta = Math.min(...chegam);
      if (falta > 0) this.adianto += falta;
      return null;
    }
    const aMesa = visitas.filter((v) => v.fase === 'jantando');
    // o turno acaba com os fregueses dele: sem ninguém mais à mesa, não se chama outro
    if (!aMesa.length || Math.min(...aMesa.map((v) => v.jantar.janta - v.ha)) < LOGO) return null;
    const c = this.umaMesa();
    if (!c) return null;
    this.folga = 0;
    const n = this.chamadas++;
    return new Visita({ carro: c.id, chega: null, janta: 0, passou: ENQUANTO_ISSO[(turno.escala.semente + n * 3) % ENQUANTO_ISSO.length]!, pede: PEDEM[(turno.escala.semente + n * 5) % PEDEM.length]!, base: BASE, calma: CALMA, limite: LIMITE }, c);
  }

  /** Um carro do pátio que sai sem mexer em mais nenhum, alternando os andares. A caminhonete, maior que a vaga, fica quieta no canto dela. */
  private umaMesa(): CarroDoTurno | null {
    const { carros, visitas, escala: { semente } } = this.turno;
    const ocupadas = new Set(carros.flatMap((c) => (c.pose && vagaEm(c.ficha, c.pose)?.id) || []));
    const presa = (id: string) => [...ocupadas].some((o) => vagaDe(o).prende.includes(id));
    const mesas = carros.flatMap((c) => {
      const vaga = c.pose && c.ficha.comprimento <= VAGA.comprimento && /^Mesa/.test(c.dono) && !visitas.some((v) => v.carro === c) ? vagaEm(c.ficha, c.pose) : null;
      return vaga && !vaga.paralela && !presa(vaga.id) ? [{ c, alto: Number(vaga.id) > 100 }] : [];
    });
    const andar = mesas.filter(({ alto }) => alto === (this.chamadas % 2 === 1));
    const quais = andar.length ? andar : mesas;
    return quais[(semente * 7 + this.chamadas * 5) % (quais.length || 1)]?.c ?? null;
  }
}
