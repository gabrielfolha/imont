import { type V3, girar, sub } from '../src/fisica/matematica';
import type { JogoReal } from '../src/real/jogo-real';
import type { Motorista as DoTransito } from '../src/transito/motorista';
import type { Motorista } from './motorista';

/** O último encosto de lataria, à espera de a história dizer se foi toque. */
interface Encosto {
  em: string;
  lado: string;
  /** Velocidades de quem joga e do outro, em km/h. */
  eu: number;
  ele: number;
  fase: string;
  /** Os últimos segundos antes dele. */
  vinha: string;
}

const kmh = (v: number) => Math.round(Math.abs(v) * 3.6);

/** Anota a viagem de quem joga sozinho: em que ele encostou, de que lado e quem vinha andando, e o que segura a fila quando ele espera. */
export class DiarioDeRua {
  readonly toques: string[] = [];
  readonly esperas: string[] = [];
  private contados: number;
  private ultimo: Encosto | null = null;
  private antes = 0;
  private proxima = 10;
  private readonly rastro: string[] = [];
  private anotou = 0;

  constructor(private readonly jogo: JogoReal, private readonly m: Motorista) {
    this.contados = jogo.historia!.mundo.toques;
  }

  private get rua(): string {
    return `${this.jogo.historia!.rotina.relogio}, ${this.jogo.hud.raiz.querySelector('.ruaAtual')?.textContent ?? ''}`;
  }

  /** Chamado antes de cada passo da física, com o que o passo anterior deixou. */
  olhar(): void {
    const { jogo, m } = this;
    const { passeio, historia } = jogo;
    const { mundo, carro } = passeio;
    const { segundos } = m.conta;
    if (segundos - this.anotou > 0.5) {
      this.anotou = segundos;
      const { alvo, livre, metros } = m.olha;
      this.rastro.push(m.fase === 'rodando' ? `${carro.velocidade.toFixed(1)} quer ${alvo.toFixed(1)}${livre < 20 ? ` (${metros.toFixed(1)} m)` : ''}` : `${carro.velocidade.toFixed(1)} ${m.fase}`);
      if (this.rastro.length > 7) this.rastro.shift();
    }
    // com a lataria e o fundo encostando juntos, quem conta é o ponto mais alto
    const alto = <T extends { onde: V3 }>(v: readonly T[]): T | undefined => [...v].sort((a, b) => b.onde[1] - a.onde[1])[0];
    const [e, r] = [alto(mundo.encostos), alto(mundo.raspoes)];
    if (e || r) this.ultimo = this.descrever((e ?? r)!.onde, e?.objeto ?? null);
    const { toques } = historia!.mundo;
    if (toques > this.contados) {
      const { em, lado, eu, ele, fase, vinha } = this.ultimo ?? { em: '?', lado: '?', eu: 0, ele: 0, fase: m.fase, vinha: '' };
      this.toques.push(`${m.conta.segundos.toFixed(0)} s, ${this.rua}: ${em}, ${lado}, ele a ${eu} km/h (${fase}, ${passeio.cambio.marcha}), o outro a ${ele} km/h, pancada ${kmh(historia!.mundo.pancada)} km/h. Vinha: ${vinha}`);
      this.contados = toques;
    }
    // só o tempo desta espera: andou, zera
    if (Math.abs(carro.velocidade) > 0.6) this.proxima = 10;
    else if (m.conta.esperou - this.antes >= this.proxima) {
      this.esperas.push(`${m.conta.segundos.toFixed(0)} s, ${this.rua}: ${m.porque}. ${this.fila()}`);
      this.antes = m.conta.esperou;
    }
  }

  private descrever(onde: readonly number[], objeto: { nome: string; forma: { tipo: string } } | null): Encosto {
    const { passeio, vida } = this.jogo;
    const { x, z, rumo } = this.m.aqui;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const [dx, dz] = [onde[0]! - x, onde[2]! - z];
    const [longe, para] = [dx * s + dz * c, dx * c - dz * s];
    const { comprimento, largura } = passeio.ficha;
    const lado = longe > comprimento / 2 - 0.35 ? 'na frente' : longe < 0.35 - comprimento / 2 ? 'atrás' : `do lado ${para > 0 ? 'esquerdo' : 'direito'}${Math.abs(para) > largura / 2 + 0.03 ? ', no espelho' : ''}`;
    const { pos, rot } = passeio.carro.foto();
    const noCarro = girar([-rot[0], -rot[1], -rot[2], rot[3]], sub(onde as V3, pos));
    const chao = passeio.mundo.alturaAbaixo(onde[0]!, onde[1]! + 0.6, onde[2]!, 3);
    let [em, ele] = [objeto?.nome ?? `corpo sem nome (${this.jogo.consulta.piso(onde[0]!, onde[2]!)}) a ${chao === null ? '?' : (onde[1]! - chao).toFixed(2)} m do chão dali, no carro em ${noCarro.map((v) => v.toFixed(2)).join(', ')}`, 0];
    if (objeto?.forma.tipo === 'carro') {
      const parado = passeio.frota.carros.find((q) => q.objeto === objeto);
      const dele = parado ? null : vida?.transito.motoristas.filter((q) => vida.transito.naRua(q)).sort((a, b) => Math.hypot(a.pose.x - onde[0]!, a.pose.z - onde[2]!) - Math.hypot(b.pose.x - onde[0]!, b.pose.z - onde[2]!))[0];
      em = parado ? 'carro parado na guia' : `carro do trânsito${dele ? ` (${this.estado(dele)})` : ''}`;
      ele = kmh(parado?.carro.velocidade ?? dele?.v ?? 0);
    }
    return { em, lado, eu: kmh(passeio.carro.velocidade), ele, fase: this.m.fase, vinha: this.rastro.join(' | ') };
  }

  /** O que cada um faz e por que não anda. */
  private estado(q: DoTransito): string {
    if (q.solto) return 'batido';
    if (q.manobra) return 'manobrando';
    const por = q.recua ? 'dando ré' : q.naVez > 1 ? `na linha do cruzamento há ${q.naVez.toFixed(0)} s` : q.comRazao ? 'na fila do sinal' : q.aguarda || q.encosta ? 'no canto' : q.atrasDe ? 'atrás de outro' : 'livre';
    return `${kmh(q.v)} km/h, ${por}${q.imovel > 5 ? `, imóvel há ${q.imovel.toFixed(0)} s` : ''}${q.preso > 5 ? `, preso há ${q.preso.toFixed(0)} s` : ''}`;
  }

  /** Quem está à frente dele até a esquina seguinte, do mais perto para o mais longe, e a cor do sinal dali. */
  private fila(): string {
    const { vida } = this.jogo;
    if (!vida) return '';
    const { x, z, rumo } = this.m.aqui;
    const [s, c] = [Math.sin(rumo), Math.cos(rumo)];
    const frente = (px: number, pz: number, largo: number) => {
      const [longe, lado] = [(px - x) * s + (pz - z) * c, Math.abs((px - x) * c - (pz - z) * s)];
      return longe > 0 && longe < 60 && lado < largo ? longe : null;
    };
    const quem = vida.transito.motoristas.flatMap((q) => {
      const longe = vida.transito.naRua(q) ? frente(q.pose.x, q.pose.z, 4.5) : null;
      return longe === null ? [] : [{ longe, q, junto: Math.cos(q.pose.rumo - rumo) }];
    }).sort((a, b) => a.longe - b.longe);
    const { farois, postes } = vida.rede;
    const sinal = postes.filter((p) => p.grupo && Math.cos(p.rumo - rumo) > 0.7 && frente((p.direita[0] + p.esquerda[0]) / 2, (p.direita[1] + p.esquerda[1]) / 2, 8) !== null)[0];
    const cor = sinal && farois.get(sinal.cruzamento)?.cor(sinal.grupo!, vida.transito.tempo);
    return `${cor ? `Sinal ${cor}. ` : ''}${quem.slice(0, 6).map(({ longe, q, junto }) => `${longe.toFixed(0)} m${junto < -0.5 ? ' de frente' : junto < 0.7 ? ' cruzando' : ''}: ${this.estado(q)}`).join('; ')}`;
  }
}
