import type { Pessoa } from './pessoa';
import type { Caminhos, Passeio } from './rede';

/** Quanto o foco anda até as calçadas de perto serem escolhidas de novo. */
const MUDOU = 12;
/** Além do raio por mais do que isto, a pessoa muda de lugar assim que ninguém estiver vendo. */
const SOBRA = 22;
/** Ninguém surge mais perto do que isto de quem joga. */
const COLADO = 14;
/** Sorteios de lugar para cada pessoa que precisa de um, por passo. */
const TENTA = 3;

/** Numa cidade não cabe gente em toda parte: a mesma gente vive em volta de quem joga, e quem ficou para trás reaparece adiante. */
export class Arredor {
  /** Dá para alguém surgir ou sumir aqui sem ninguém ver? */
  escondido: (x: number, z: number) => boolean = () => false;
  /** Esta pessoa foi parar noutro lugar de uma vez: quem desenha põe os pés dela lá. */
  aoMudar: (p: Pessoa) => void = () => undefined;
  private foco = { x: Infinity, z: 0, raio: 0 };
  private perto: readonly Passeio[] = [];
  private metros = 0;
  private vez = 0;

  constructor(private caminhos: Caminhos, private readonly sorte: () => number) {}

  trocarRede(caminhos: Caminhos): void {
    this.caminhos = caminhos;
    this.foco = { x: Infinity, z: 0, raio: 0 };
  }

  /** As calçadas de perto do foco. */
  passeios(foco: { x: number; z: number; raio: number }): { lista: readonly Passeio[]; metros: number } {
    const { foco: f } = this;
    if (Math.hypot(foco.x - f.x, foco.z - f.z) > MUDOU || foco.raio !== f.raio) {
      this.foco = { ...foco };
      const chega = (p: Passeio) => p.pontos.some(([x, , z]) => Math.hypot(x - foco.x, z - foco.z) < foco.raio);
      this.perto = this.caminhos.rede.passeios.filter(chega);
      this.metros = this.perto.reduce((s, p) => s + this.caminhos.metros(p.id), 0);
    }
    return { lista: this.perto, metros: this.metros };
  }

  /** Um passo: olha uma pessoa por vez, para não pesar. */
  passo(gente: readonly Pessoa[], foco: { x: number; z: number; raio: number }): void {
    const p = gente[this.vez++ % (gente.length || 1)];
    if (!p || p.caida || p.manca > 0 || (p.guia !== 'mente' && p.guia !== 'cena')) return;
    const longe = Math.hypot(p.x - foco.x, p.z - foco.z) - foco.raio;
    // quem foi muito para trás (o jogador mudou de bairro) sai de qualquer jeito
    if (longe < SOBRA || (longe < 200 && !this.escondido(p.x, p.z))) return;
    const lugar = this.lugar(foco);
    if (lugar) this.mudar(p, ...lugar);
  }

  /** Um lugar da calçada que ninguém está vendo. */
  lugar(foco: { x: number; z: number; raio: number }, aVista = false): [x: number, z: number, rumo: number] | null {
    const { lista, metros } = this.passeios(foco);
    for (let i = 0; i < TENTA && lista.length; i++) {
      let r = this.sorte() * metros;
      const q = lista.find((e) => (r -= this.caminhos.metros(e.id)) < 0) ?? lista.at(-1)!;
      const l = this.caminhos.metros(q.id);
      if (l < 1) continue;
      const s = 0.4 + this.sorte() * (l - 0.8);
      const e = this.caminhos.ir({ passeio: q.id, metros: s }, { passeio: q.id, metros: s + 0.1 })!.em(0);
      const lado = (this.sorte() - 0.5) * Math.max(0, q.largura - 0.8);
      // confere o ponto em que ela vai ficar, e não o meio da calçada: um passo para o lado já sai de trás da quina
      const [x, z] = [e.x + e.dz * lado, e.z - e.dx * lado];
      const longe = Math.hypot(x - foco.x, z - foco.z);
      if (longe > foco.raio || (!aVista && (longe < COLADO || !this.escondido(x, z)))) continue;
      return [x, z, Math.atan2(e.dx, e.dz) + (this.sorte() < 0.5 ? Math.PI : 0)];
    }
    return null;
  }

  private mudar(p: Pessoa, x: number, z: number, rumo: number): void {
    p.largar(x, z, rumo);
    this.aoMudar(p);
  }
}
