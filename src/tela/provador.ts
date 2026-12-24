import './provador.css';
import { Group, type WebGLRenderer } from 'three';
import type { V3 } from '../fisica/matematica';
import { Animador } from '../pessoas/anim/animador';
import { UNIFORMES } from '../pessoas/aparencia';
import { Corpo3D } from '../pessoas/corpo3d';
import { criarEsqueleto } from '../pessoas/esqueleto';
import { CORES_DE_CABELO, CORES_DE_ROUPA, type Eu, OPCOES, PADRAO, TONS_DE_PELE, aparenciaDe, comCapuz } from '../pessoas/eu';
import { botao, el } from './dom';
import { escolha, passador } from './escolha';
import { Estudio } from './estudio';

/** Pontos que o painel ocupa na esquerda. */
const PAINEL = 400;
const NO_PRATO = { x: 0, y: 0, z: 0, rumo: 0, vx: 0, vz: 0 };

type Pagina = 'corpo' | 'roupa';
type Parte = { raiz: HTMLElement; marcar(): void };

/** Quadradinhos de cor, com um livre no fim para a cor que não está ali. */
function paleta(titulo: string, cores: readonly { cor: string; nome: string }[], atual: () => string | null, mudar: (cor: string) => void, livre = true): Parte {
  const botoes = cores.map(({ cor, nome }) => {
    const b = botao('', () => mudar(cor), 'cor');
    b.title = nome;
    b.setAttribute('aria-label', `${titulo}: ${nome}`);
    b.style.setProperty('--tinta', cor);
    return b;
  });
  const outra = el('input', { type: 'color', 'aria-label': `${titulo}: outra cor` });
  outra.addEventListener('input', () => mudar(outra.value));
  const dela = el('label', { class: 'cor livre', title: 'Outra cor' }, outra);
  return {
    raiz: el('div', { class: 'cores' }, ...botoes, livre && dela),
    marcar: () => {
      const cor = atual();
      const igual = cores.findIndex((c) => c.cor === cor);
      botoes.forEach((b, i) => b.setAttribute('aria-pressed', String(i === igual)));
      dela.setAttribute('aria-pressed', String(cor !== null && igual < 0));
      if (cor) outra.value = cor;
    },
  };
}

/** O guarda-roupa: o corpo e a roupa de folga do personagem, com ele de pé no prato ao lado, respirando. */
export class Provador {
  readonly raiz = el('aside', { class: 'garagem provador', hidden: '', 'aria-label': 'Personagem' });
  readonly estudio: Estudio;
  private readonly prato = new Group();
  private eu: Eu = { ...PADRAO };
  /** Ninguém escolheu nada ainda, ou voltou atrás: ele fica com o uniforme sempre. */
  private deSempre = true;
  private corpo: Corpo3D | null = null;
  private animador!: Animador;
  private readonly partes: Parte[] = [];
  private readonly paginas: Record<Pagina, HTMLElement>;
  private pagina: Pagina = 'corpo';
  private readonly abas: Parte;
  private readonly barba: HTMLElement;
  private readonly voltar = botao('Voltar ao de sempre', () => this.comoSempre(), 'botao leve');
  private readonly conta = el('p', { class: 'resumo' });

  /** `aoSair` recebe o que ficou escolhido, ou nulo se ele continua o de sempre. */
  constructor(private readonly r: WebGLRenderer, private readonly aoSair: (eu: Eu | null) => void) {
    this.estudio = new Estudio(r);
    const guardar = (p: Parte): HTMLElement => (this.partes.push(p), p.raiz);
    /** De perto, no rosto; de longe, no corpo todo. */
    const passa = (titulo: string, chave: 'porte' | 'cabelo' | 'barba' | 'cima' | 'baixo' | 'calcado', perto = false) =>
      guardar(passador<string>(titulo, () => (chave === 'cima' ? this.deCima : OPCOES[chave]), () => this.eu[chave], (v) => this.mudar({ [chave]: v }, perto)));
    const cores = (titulo: string, chave: 'corCima' | 'corBaixo' | 'corCalcado') => guardar(paleta(titulo, CORES_DE_ROUPA, () => this.eu[chave], (cor) => this.mudar({ [chave]: cor })));
    const semNota = (l: readonly { valor: string; nome: string }[]) => l.map((o) => ({ ...o, nota: '' }));
    this.barba = passa('Barba', 'barba', true);
    this.paginas = {
      corpo: el('div', { class: 'pagina corpo' },
        guardar(escolha<string>('Corpo', semNota(OPCOES.silhueta), () => this.eu.silhueta, (v) => this.mudar({ silhueta: v as Eu['silhueta'] }))),
        passa('Porte', 'porte'),
        guardar(passador<string>('Rosto', () => OPCOES.rosto, () => String(this.eu.rosto), (v) => this.mudar({ rosto: Number(v) }, true))),
        el('fieldset', { class: 'escolha' }, el('legend', {}, 'Pele'), guardar(paleta('Pele', TONS_DE_PELE.map((cor, i) => ({ cor, nome: `tom ${i + 1}` })), () => this.eu.pele, (pele) => this.mudar({ pele }, true), false))),
        passa('Cabelo', 'cabelo', true),
        guardar(paleta('Cor do cabelo', CORES_DE_CABELO, () => this.eu.corCabelo, (corCabelo) => this.mudar({ corCabelo }, true))),
        this.barba,
        guardar(escolha<string>('Óculos', semNota(OPCOES.oculos), () => this.eu.oculos, (v) => this.mudar({ oculos: v as Eu['oculos'] }, true))),
      ),
      roupa: el('div', { class: 'pagina' },
        passa('Em cima', 'cima'), cores('Cor de cima', 'corCima'),
        passa('Embaixo', 'baixo'), cores('Cor de baixo', 'corBaixo'),
        passa('Nos pés', 'calcado'), cores('Cor do calçado', 'corCalcado'),
        guardar(escolha<string>('Boné', [{ valor: 'sem', nome: 'Sem', nota: '' }, { valor: 'com', nome: 'Com boné', nota: '' }], () => (this.eu.bone ? 'com' : 'sem'), (v) => this.mudar({ bone: v === 'com' ? (this.eu.bone ?? '#26272a') : null }, v === 'com'))),
        guardar(paleta('Cor do boné', CORES_DE_ROUPA, () => this.eu.bone, (bone) => this.mudar({ bone }, true))),
      ),
    };
    this.abas = escolha<Pagina>('O que mudar', [{ valor: 'corpo', nome: 'Corpo e rosto', nota: '' }, { valor: 'roupa', nome: 'Roupa de folga', nota: '' }], () => this.pagina, (p) => this.virar(p));
    this.raiz.append(
      el('h1', {}, 'Personagem'), this.conta, this.abas.raiz, this.paginas.corpo, this.paginas.roupa,
      el('small', { class: 'dica' }, 'Arraste para girar. Role para chegar perto.'),
      el('div', { class: 'fila rodape' }, botao('Pronto', () => this.sair()), this.voltar),
    );
  }

  /** `eu` nulo é quem nunca escolheu. */
  abrir(eu: Eu | null, pagina: Pagina = 'corpo'): void {
    this.eu = { ...(eu ?? PADRAO) };
    this.deSempre = eu === null;
    this.raiz.hidden = false;
    this.virar(pagina);
    this.vestir();
  }

  sair(): void {
    if (this.raiz.hidden) return;
    this.raiz.hidden = true;
    this.estudio.liberar();
    this.despir();
    this.aoSair(this.deSempre ? null : this.eu);
  }

  /** Moletom tem capuz, e o cabelo comprido o atravessa. */
  private get deCima(): readonly { valor: string; nome: string }[] {
    return OPCOES.cima.filter((o) => o.valor !== 'moletom' || comCapuz(this.eu.cabelo));
  }

  private virar(p: Pagina): void {
    this.pagina = p;
    for (const [nome, e] of Object.entries(this.paginas)) e.hidden = nome !== p;
    this.raiz.scrollTop = 0;
    this.estudio.chegar(0);
    this.marcar();
  }

  private mudar(v: Partial<Record<keyof Eu, unknown>>, perto = false): void {
    this.eu = { ...this.eu, ...v } as Eu;
    if (this.eu.cima === 'moletom' && !comCapuz(this.eu.cabelo)) this.eu.cima = 'comprida';
    this.deSempre = false;
    this.estudio.chegar(perto ? 1 : 0);
    this.vestir();
  }

  private comoSempre(): void {
    this.eu = { ...PADRAO };
    this.deSempre = true;
    this.estudio.chegar(0);
    this.vestir();
  }

  private despir(): void {
    if (!this.corpo) return;
    this.corpo.malha.removeFromParent();
    this.corpo.destruir();
    this.corpo = null;
  }

  private vestir(): void {
    this.despir();
    const a = this.deSempre ? UNIFORMES.manobrista : aparenciaDe(this.eu, false);
    const esqueleto = criarEsqueleto(a);
    this.corpo = new Corpo3D(a, esqueleto, 0);
    this.corpo.preparar(0);
    this.animador = new Animador(esqueleto, a, 41, () => 0);
    this.animador.colocar(NO_PRATO);
    this.prato.add(this.corpo.malha);
    this.estudio.receberGente(this.prato, a.altura);
    this.marcar();
  }

  private marcar(): void {
    for (const p of [this.abas, ...this.partes]) p.marcar();
    this.barba.hidden = this.eu.silhueta === 'f';
    this.voltar.hidden = this.deSempre;
    this.conta.textContent = this.deSempre ? 'Este é ele, com o uniforme de manobrista. Mude o que quiser.' : 'É assim que ele anda nas folgas. No turno, o corpo é este e a roupa é o uniforme.';
  }

  quadro(largura: number, altura: number, dt: number): void {
    const { corpo, animador, prato, estudio } = this;
    if (corpo) {
      animador.atualizar(dt, NO_PRATO);
      prato.updateMatrixWorld();
      const centro: V3 = [0, 0.9, 0];
      corpo.mostrarEm(animador.armacao, centro, prato.matrixWorld);
    }
    estudio.quadro(this.r, largura, altura, Math.min(PAINEL, largura * 0.5), dt);
  }
}
