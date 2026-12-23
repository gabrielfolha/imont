import type { WebGLRenderer } from 'three';
import type { Acabamento, FichaCarro } from '../carros';
import { rodas } from '../carros';
import { type CarroDaGaragem, carregarCarro, catalogo } from '../garagem/catalogo';
import { type CarroMontado, montarCarro, vestir } from '../garagem/modelos';
import { ACABAMENTOS, CORES, type Visual, type Visuais, salvarVisuais } from '../garagem/visual';
import { botao, el } from './dom';
import { Estudio } from './estudio';
import { escolha, passador } from './escolha';

/** Pontos que o painel ocupa na esquerda. */
const PAINEL = 400;
const num = (n: number, casas = 0) => n.toFixed(casas).replace('.', ',');

const CAIXAS = { manual: 'manual', automatico: 'automático', duplaEmbreagem: 'de dupla embreagem', cvt: 'CVT' } as const;

/** O que interessa de um carro para quem vai manobrar. */
export function resumo(f: FichaCarro): string {
  const cv = Math.max(...f.motor.curva.map(([rpm, nm]) => (nm * rpm) / 9549)) * 1.3596;
  const { tipo, marchas } = f.transmissao;
  const cambio = tipo === 'cvt' ? 'câmbio CVT' : `câmbio ${CAIXAS[tipo]} de ${marchas.length} marchas`;
  return `${num(f.comprimento, 2)} m de comprimento e ${num(f.largura, 2)} m de largura. Vira em ${num(f.diametroGiro, 1)} m. ${num(cv)} cv, tração ${f.tracao}, ${cambio}.`;
}

/** Tela da garagem: escolher o carro, a cor, o acabamento e as rodas, com o carro girando ao lado. */
export class Garagem {
  readonly raiz = el('aside', { class: 'garagem', hidden: '', 'aria-label': 'Garagem' });
  readonly estudio: Estudio;
  private montado: CarroMontado | null = null;
  private pedido = 0;
  private readonly resumo = el('p', { class: 'resumo' });
  private readonly livre = el('input', { type: 'color', 'aria-label': 'Outra cor' });
  private readonly nomeCor = el('small');
  private readonly botoesCor: HTMLButtonElement[];
  private readonly carros: ReturnType<typeof escolha<string>>;
  private readonly partes: ReturnType<typeof escolha<string>>[];

  /** `visuais` é o que está salvo, e muda aqui mesmo. `aoSair` recebe o id do carro que ficou escolhido. */
  constructor(private readonly r: WebGLRenderer, readonly visuais: Visuais, private readonly aoSair: (id: string) => void) {
    this.estudio = new Estudio(r);
    this.carros = escolha('Carro', catalogo.map((c) => ({ valor: c.id, nome: c.nome, nota: '' })), () => this.montado?.ficha.id ?? '', (id) => void this.escolher(id));
    const amostra = (nome: string, cor: () => string) => {
      const b = botao('', () => this.mudar({ cor: cor() }), 'cor');
      b.title = nome;
      b.setAttribute('aria-label', nome);
      return b;
    };
    this.botoesCor = [amostra('De fábrica', () => this.montado!.fabrica.cor), ...CORES.map(({ cor, nome }) => amostra(nome, () => cor))];
    this.livre.addEventListener('input', () => this.mudar({ cor: this.livre.value }));
    const de = (chave: 'acabamento' | 'roda') => () => (this.montado ? this.atual[chave] : '');
    this.partes = [
      escolha<string>('Pintura', ACABAMENTOS.map((a) => ({ ...a, nota: '' })), de('acabamento'), (v) => this.mudar({ acabamento: v as Acabamento })),
      passador('Rodas', () => this.rodas, de('roda'), (v) => this.mudar({ roda: v })),
    ];
    const pronto = botao('Pronto', () => this.sair());
    const fabrica = botao('Como saiu de fábrica', () => this.deFabrica(), 'botao leve');
    this.raiz.append(
      el('h1', {}, 'Garagem'),
      this.carros.raiz, this.resumo,
      el('fieldset', { class: 'escolha' }, el('legend', {}, 'Cor'), el('div', { class: 'cores' }, ...this.botoesCor, el('label', { class: 'cor livre', title: 'Outra cor' }, this.livre)), this.nomeCor),
      ...this.partes.map((p) => p.raiz),
      el('small', { class: 'dica' }, 'Arraste o carro para girar. Role para chegar perto.'),
      el('div', { class: 'fila rodape' }, pronto, fabrica),
    );
  }

  /** Todas servem em qualquer carro; a de fábrica vem primeiro. */
  private get rodas(): { valor: string; nome: string }[] {
    const propria = this.montado?.fabrica.roda;
    return rodas.map((d) => ({ valor: d.id, nome: d.nome })).sort((a, b) => Number(b.valor === propria) - Number(a.valor === propria));
  }

  private get atual(): Required<Visual> {
    const { fabrica, ficha } = this.montado!;
    return { ...fabrica, ...this.visuais[ficha.id] };
  }

  async abrir(id: string): Promise<void> {
    this.raiz.hidden = false;
    await this.escolher(id);
  }

  sair(): void {
    // Esc de novo enquanto o carro escolhido ainda está chegando na rua
    if (this.raiz.hidden) return;
    // ainda baixando outro carro: vale o que está no prato
    this.pedido++;
    const id = this.montado?.ficha.id ?? '';
    this.estudio.liberar();
    this.montado = null;
    this.raiz.hidden = true;
    this.aoSair(id);
  }

  /** Baixa e monta o carro, compila o que falta e só então troca o do prato. */
  private async escolher(id: string): Promise<void> {
    if (id === this.montado?.ficha.id) return;
    const pedido = ++this.pedido;
    const nome = catalogo.find((c: CarroDaGaragem) => c.id === id)?.nome ?? '';
    const espera = setTimeout(() => (this.resumo.textContent = `Trazendo o ${nome}`), 120);
    try {
      const item = await carregarCarro(id);
      if (pedido !== this.pedido) return;
      const c = montarCarro(item);
      vestir(c, this.visuais[c.ficha.id]);
      const { cena, camera } = this.estudio;
      await this.r.compileAsync(c.modelo.grupo, camera, cena);
      if (pedido !== this.pedido) return;
      this.montado = c;
      this.estudio.receber(c.modelo, c.ficha);
      this.marcar();
    } catch {
      if (pedido === this.pedido) this.resumo.textContent = `O ${nome} não chegou. Confira a internet e tente de novo.`;
    } finally {
      clearTimeout(espera);
    }
  }

  private mudar(v: Visual): void {
    if (!this.montado) return;
    const { id } = this.montado.ficha;
    this.visuais[id] = { ...this.visuais[id], ...v };
    this.aplicar();
  }

  private deFabrica(): void {
    if (!this.montado) return;
    delete this.visuais[this.montado.ficha.id];
    this.aplicar();
  }

  private aplicar(): void {
    vestir(this.montado!, this.visuais[this.montado!.ficha.id]);
    salvarVisuais(this.visuais);
    this.marcar();
  }

  private marcar(): void {
    const { cor } = this.atual;
    this.resumo.textContent = resumo(this.montado!.ficha);
    for (const p of [this.carros, ...this.partes]) p.marcar();
    const cores = [{ cor: this.montado!.fabrica.cor, nome: 'De fábrica' }, ...CORES];
    const igual = cores.findIndex((c) => c.cor === cor);
    this.botoesCor.forEach((b, i) => {
      b.style.setProperty('--tinta', cores[i]!.cor);
      b.setAttribute('aria-pressed', String(i === igual));
    });
    this.livre.parentElement!.setAttribute('aria-pressed', String(igual < 0));
    this.livre.value = cor;
    this.nomeCor.textContent = cores[igual]?.nome ?? 'Outra cor';
  }

  quadro(largura: number, altura: number, dt: number): void {
    this.estudio.quadro(this.r, largura, altura, Math.min(PAINEL, largura * 0.5), dt);
  }
}
