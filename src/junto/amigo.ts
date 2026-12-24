import type { FichaCarro } from '../carros';
import type { FotoCarro } from '../fisica/carro';
import { type Geometria, esterco, geometriaDirecao } from '../fisica/direcao';
import { catalogo } from '../garagem/catalogo';
import type { CorpoDoAmigo } from './corpo-do-amigo';
import { type Estado, LUZ } from './mensagens';
import { type Pose, RastroDaPessoa, RastroDoCarro } from './rastro';
import type { Membro } from './sala';

/** Cada amigo tem uma cor: a do colete, a do nome e a do ponto no mapa. Todos veem a mesma. */
export const CORES_DOS_AMIGOS = ['#2f8f5b', '#2f6db0', '#d99a1e', '#8a4fa3', '#d8602c', '#1f9c9c'] as const;

/** Um amigo na rua: onde está o carro dele e onde ele está. Só contas: quem o desenha é outro. */
export class Amigo {
  readonly carro: RastroDoCarro;
  readonly pessoa: RastroDaPessoa;
  corpo: CorpoDoAmigo | null = null;
  ficha: FichaCarro;
  private geometria: Geometria;
  private readonly giros: [number, number] = [0, 0];
  private vestido = '';

  constructor(readonly membro: Membro) {
    this.carro = new RastroDoCarro(membro.relogios);
    this.pessoa = new RastroDaPessoa(membro.relogios);
    this.ficha = catalogo[0]!.ficha;
    this.geometria = geometriaDirecao(this.ficha);
    this.trocarDeCarro();
  }

  get cor(): string {
    return CORES_DOS_AMIGOS[(this.membro.ordem ?? 0) % CORES_DOS_AMIGOS.length]!;
  }

  /** O carro que ele diz ter, se o jogo daqui o tem; senão, o primeiro da garagem. Devolve se é outro modelo. */
  trocarDeCarro(): boolean {
    const { id } = this.membro.carro!;
    if (id === this.vestido) return false;
    this.vestido = id;
    this.ficha = (catalogo.find((c) => c.id === id) ?? catalogo[0]!).ficha;
    this.geometria = geometriaDirecao(this.ficha);
    return true;
  }

  chegou(e: Estado, agora: number): void {
    if (e.tipo === 'carro') this.carro.chegou(e, agora);
    else this.pessoa.chegou(e, agora);
  }

  tem(bit: number): boolean {
    return ((this.carro.ultimo?.luzes ?? 0) & bit) !== 0;
  }

  /** Já se sabe onde está o carro dele. */
  get naRua(): boolean {
    return this.carro.ultimo !== null && !this.membro.sumido;
  }

  /** Para quem cuida do corpo dele na física. */
  alvo(t: number): { pose: Pose; freando: boolean; demora: number } | null {
    return this.naRua ? { pose: this.carro.em(t), freando: this.tem(LUZ.preso), demora: this.membro.demora } : null;
  }

  /** Faz as rodas girarem pelo tempo que passou. */
  rolar(dt: number): void {
    const u = this.carro.ultimo;
    if (!u) return;
    // sem notícia nova, a roda não gira sozinha
    if (this.membro.sumido) return;
    for (const i of [0, 1] as const) this.giros[i] = (this.giros[i] + u.rodas[i] * dt) % (Math.PI * 2);
  }

  /** O carro dele como a tela o desenha agora. `entrePassos` é quanto do último passo da física já aparece; nulo com a física parada. */
  foto(agora: number, entrePassos: number | null): FotoCarro | null {
    const u = this.carro.ultimo;
    if (!u) return null;
    const { pos, rot } = (entrePassos === null ? null : this.corpo?.foto(entrePassos)) ?? this.carro.em(agora);
    const { ficha: f } = this;
    const { de, dd } = esterco(f, this.geometria, u.volante);
    const roda = (i: 0 | 1 | 2 | 3) => {
      const dianteira = i < 2;
      const x = ((i % 2 === 0 ? 1 : -1) * (dianteira ? f.bitolaDianteira : f.bitolaTraseira)) / 2;
      return { centro: [x, f.raioRoda + u.subidas[i], ((dianteira ? 1 : -1) * f.entreEixos) / 2] as const, subida: u.subidas[i], esterco: i === 0 ? de : i === 1 ? dd : 0, giro: this.giros[dianteira ? 0 : 1] };
    };
    return { pos, rot, rodas: [roda(0), roda(1), roda(2), roda(3)], espelhos: [0, 0] };
  }

  get volante(): number {
    return (this.carro.ultimo?.volante ?? 0) * this.geometria.volanteMaximo;
  }
}
