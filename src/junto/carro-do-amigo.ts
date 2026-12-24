import type { Object3D, Scene, Vector3 } from 'three';
import { type FichaCarro, type ModeloCarro, rodas } from '../carros';
import { soltarEspelhos } from '../carros/comum/espelhos';
import { fabricaLeve } from '../cenario/carros';
import type { FotoCarro } from '../fisica/carro';
import { carregarCarro } from '../garagem/catalogo';
import type { Partida } from '../jogo/partida';
import { type LuzDosCarros, lampadas } from '../noite/carros';
import { soltarPortas } from '../pessoas/portas';
import { respirar } from '../tela/carregando';
import { acenderLuzes, posicionar } from '../tela/carro';
import { SombraDeContato } from '../tela/contato';
import type { Amigo } from './amigo';
import { type CarroNaRede, LUZ } from './mensagens';

/** Até aqui, em metros, vale o modelo inteiro, com portas e gente dentro; depois, a versão leve; e mais longe que isto nem se desenha. */
const INTEIRO = { entra: 48, sai: 56 } as const;
const LONGE = 900;

/** O carro de um amigo na tela: um modelo só dele, com a cor, as rodas, a placa e as luzes que ele tem. */
export class CarroDoAmigo {
  /** O modelo com portas e cabine; nulo enquanto é montado. */
  inteiro: ModeloCarro | null = null;
  private leve: ModeloCarro | null = null;
  naTela: ModeloCarro | null = null;
  private jogado = false;

  /** `aprontar` deixa os materiais prontos na placa: sem isso, o jogo engasga na primeira vez que cada modelo aparece. */
  constructor(private readonly cena: Scene, readonly ficha: FichaCarro, private visual: CarroNaRede, private readonly aprontar: (so: Object3D) => Promise<void>) {
    void this.montar().catch((erro) => console.warn('Sem o carro do amigo', erro));
  }

  /** Aos pedaços, para ninguém sentir que alguém chegou: primeiro o leve, que já serve para vê-lo. */
  private async montar(): Promise<void> {
    const { criar } = await carregarCarro(this.ficha.id);
    await respirar();
    if (this.jogado) return;
    this.leve = await this.pronto(this.receber((fabricaLeve(this.ficha.id) ?? criar)(this.ficha)));
    await respirar();
    if (this.jogado) return;
    const inteiro = this.receber(criar(this.ficha));
    for (const _ of soltarPortas(inteiro, this.ficha)) await respirar();
    this.inteiro = await this.pronto(inteiro);
  }

  private async pronto(m: ModeloCarro): Promise<ModeloCarro | null> {
    await this.aprontar(m.grupo);
    if (!this.jogado) return m;
    this.cena.remove(m.grupo);
    return null;
  }

  private receber(m: ModeloCarro): ModeloCarro {
    m.grupo.traverse((o) => (o.castShadow = true));
    soltarEspelhos(m, this.ficha);
    m.grupo.add(new SombraDeContato(this.ficha));
    m.grupo.visible = false;
    this.pintar(m);
    this.cena.add(m.grupo);
    return m;
  }

  private pintar(m: ModeloCarro): void {
    const { cor, acabamento, roda, placa } = this.visual;
    m.definirCor(cor, acabamento);
    if (roda && rodas.some((r) => r.id === roda)) m.definirRoda(roda);
    m.definirPlaca?.(placa);
  }

  /** O mesmo carro com outra pintura. */
  vestir(visual: CarroNaRede): void {
    this.visual = visual;
    for (const m of [this.leve, this.inteiro]) if (m) this.pintar(m);
  }

  esconder(): void {
    if (this.naTela) this.naTela.grupo.visible = false;
    this.naTela = null;
  }

  /** `sempre` mantém o modelo inteiro: quem joga está dentro dele. */
  desenhar(a: Amigo, foto: FotoCarro, olho: Vector3, dt: number, rua: LuzDosCarros, sempre: boolean): void {
    const [x, y, z] = foto.pos;
    const longe = Math.hypot(x - olho.x, y - olho.y, z - olho.z);
    const deDentro = this.naTela !== null && this.naTela === this.inteiro;
    const quer = longe > LONGE ? null : sempre || longe < (deDentro ? INTEIRO.sai : INTEIRO.entra) ? (this.inteiro ?? this.leve) : (this.leve ?? this.inteiro);
    if (quer !== this.naTela) {
      this.esconder();
      this.naTela = quer;
    }
    if (!quer) return;
    quer.grupo.visible = true;
    posicionar(quer, foto, a.volante);
    const [dirigindo, freio, re] = [a.tem(LUZ.dirigindo), a.tem(LUZ.freio), a.tem(LUZ.re)];
    // as luzes são as mesmas do carro de quem joga, e leem o que ele conta em vez de uma partida
    const comoPartida = { dirigindo, pedais: { freio: { valor: freio ? 1 : 0 } }, cambio: { marcha: re ? 'R' : 'D' }, setas: { luz: (lado: string) => a.tem(lado === 'esquerda' ? LUZ.acesaE : LUZ.acesaD) } };
    acenderLuzes(quer, comoPartida as unknown as Partida, dt);
    if (dirigindo) rua.por(quer.grupo.position, quer.grupo.quaternion, this.ficha, lampadas({ freio: freio ? 1 : 0.2, re: re ? 1 : 0 }));
    const u = a.carro.ultimo;
    if (longe < 6 && u) quer.definirPainel?.({ velocidade: Math.hypot(...u.vel) * 3.6, rpm: u.rpm, marcha: re ? 'R' : 'D', combustivel: 0.6 });
  }

  destruir(): void {
    this.jogado = true;
    for (const m of [this.leve, this.inteiro]) if (m) this.cena.remove(m.grupo);
    this.leve = this.inteiro = this.naTela = null;
  }
}
