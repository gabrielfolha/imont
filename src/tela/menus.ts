import { AJUSTES_PADRAO, type Ajuda, type Ajustes, CONTROLES, type Opcoes, salvarAjustes, salvarOpcoes } from '../jogo/ajustes';
import { PONTOS_SETA, type Resultado } from '../jogo/avaliacao';
import type { Missao } from '../mapa/missoes';
import { botao, el, svg } from './dom';
import { escolha } from './escolha';
import { segundos } from './hud';

const TECLAS: [string[], string][] = [
  [['W', 'S'], 'acelerador e freio, também de ré (ou setas)'],
  [['A', 'D'], 'volante'],
  [['Alt'], 'segurar: meio pé no pedal'],
  [['Espaço'], 'freio de mão: um toque puxa, outro solta; estacionado, termina a missão'],
  [['B'], 'nos pedais do trackpad: tirar o pé (um clique também)'],
  [['R'], 'engatar a ré; de novo, volta para a frente'],
  [['Shift', 'Ctrl'], 'no manual: subir e descer marcha'],
  [['L'], 'reduzida, parado, nas picapes que têm'],
  [['Q', 'E', 'P'], 'seta para a esquerda, para a direita e pisca-alerta'],
  [['Z', 'X', 'V'], 'olhar para a esquerda, direita e para trás'],
  [['C'], 'trocar de câmera (de fora, motorista, roda, de cima); arraste para olhar em volta'],
  [['G'], 'espelhos na tela; dentro do carro: o direito, os dois ou nenhum'],
  [['F'], 'descer do carro, parado e com o freio de mão; a pé, entrar de volta'],
  [['Shift'], 'a pé: correr; o mouse ou o trackpad olham em volta'],
  [['Backspace'], 'recomeçar'],
  [['M', 'T', 'Esc'], 'som, ajustes, menu'],
];

const teclado = () => el('dl', { class: 'teclas' }, ...TECLAS.flatMap(([ks, t]) => [el('dt', {}, ...ks.map((k) => el('kbd', {}, k))), el('dd', {}, t)]));

export interface AcoesMenu {
  jogar(missao: number): void;
  continuar(): void;
  garagem(): void;
  opcoesMudaram(): void;
}

/** Tela inicial e pausa: a mesma, com um botão a mais. */
export class Menu {
  readonly raiz = el('div', { class: 'cobertura' });
  private readonly retomar: HTMLButtonElement;
  private readonly missoes: ReturnType<typeof escolha<string>>;
  private readonly carro = el('b');
  private readonly tinta = el('i');
  private missao = 0;

  constructor(missoes: readonly Missao[], opcoes: Opcoes, acoes: AcoesMenu) {
    const salvar = () => {
      salvarOpcoes(opcoes);
      acoes.opcoesMudaram();
    };
    this.retomar = botao('Continuar', () => acoes.continuar());
    this.missoes = escolha('Missão', missoes.map((m, i) => ({ valor: String(i), nome: m.nome, nota: m.instrucao })), () => String(this.missao), (v) => (this.missao = Number(v)));
    this.raiz.append(el('div', { class: 'menu' },
      el('header', {}, el('h1', {}, 'iMont'), el('p', { class: 'sub' }, 'Estacione de verdade numa rua de bairro brasileira.')),
      this.missoes.raiz,
      el('div', { class: 'carroDaVez' }, this.tinta, el('span', {}, 'Carro ', this.carro), botao('Abrir garagem', () => acoes.garagem(), 'botao leve')),
      escolha('Câmbio', [
        { valor: 'automatico', nome: 'Automático', nota: 'Só acelerar e frear. R engata a ré e, de novo, volta para a frente.' },
        { valor: 'manual', nome: 'Manual', nota: 'Shift sobe a marcha e Ctrl desce. R engata a ré. A embreagem é automática.' },
      ], () => opcoes.cambio, (v) => { opcoes.cambio = v; salvar(); }).raiz,
      escolha('Comandos', [
        { valor: 'teclado', nome: 'Teclado', nota: 'A e D giram. O volante fica onde está com o carro parado.' },
        { valor: 'trackpad', nome: 'Volante no trackpad', nota: 'Clique na rua para prender o ponteiro e deslize o dedo para girar. O volante fica onde o dedo parou. W e S nos pedais. Esc solta.' },
        { valor: 'pedais', nome: 'Volante e pedais no trackpad', nota: 'Deslize para os lados para girar, para a frente para acelerar e para trás para frear. Tudo fica onde o dedo parou. Um clique ou Q tira o pé na hora. R engata a ré.' },
      ], () => opcoes.direcao, (v) => { opcoes.direcao = v; salvar(); }).raiz,
      el('div', { class: 'fila' }, this.retomar, botao('Jogar', () => acoes.jogar(this.missao))),
      el('details', {}, el('summary', {}, 'Teclas'), teclado()),
    ));
    this.mostrar(false);
  }

  mostrar(pausado: boolean): void {
    this.retomar.hidden = !pausado;
    this.raiz.hidden = false;
  }

  esconder(): void {
    this.raiz.hidden = true;
  }

  /** O carro com que se vai jogar. */
  mostrarCarro(nome: string, cor: string): void {
    this.carro.textContent = nome;
    this.tinta.style.background = cor;
  }

  get escolhida(): number {
    return this.missao;
  }

  selecionar(missao: number): void {
    this.missao = missao;
    this.missoes.marcar();
  }
}

const estrela = (cheia: boolean) => {
  const s = svg('0 0 24 24', ['path', { d: 'M12 1.8l3.1 6.6 7.2.9-5.3 5 1.4 7.1L12 17.9l-6.4 3.5L7 14.3l-5.3-5 7.2-.9z' }]);
  if (cheia) s.classList.add('cheia');
  return s;
};

const caprichos = (r: Resultado): [string, string][] => [
  ...(r.encaixe.guia !== null && r.lugar.onde === 'marcada' ? [['Distância da guia', `${virgula(r.encaixe.guia)} cm`] as [string, string]] : []),
  ...(r.lugar.onde === 'marcada' ? [['Ângulo', `${virgula(r.encaixe.angulo, 1)}°`] as [string, string]] : []),
  ...(r.recuo !== null ? [['Recuo na ladeira', `${virgula(r.recuo)} cm`] as [string, string]] : []),
  ['Manobras', String(r.manobras)],
];

const virgula = (n: number, casas = 0) => n.toFixed(casas).replace('.', ',');

/** `medidas`: mostra também os centímetros e graus de quem quer capricho. */
export function cartaoResultado(r: Resultado, nome: string, medidas: boolean, deNovo: () => void, proxima: (() => void) | null): HTMLElement {
  const linhas: [string, string][] = [
    ['Tempo', segundos(r.tempo)],
    ['Toques', String(r.toques)],
    ['Lugar', r.lugar.onde === 'marcada' ? 'na vaga marcada' : `outra vaga, a ${Math.round(r.lugar.distancia)} m`],
    ['Passagem dos outros', !r.lugar.calcada ? 'fechou a calçada' : r.lugar.passagem === 'livre' ? 'livre' : 'apertada'],
    ...(r.parou !== null ? [['Faixa amarela', r.parou ? 'parou' : 'passou direto'] as [string, string]] : []),
    ...(r.seta !== null ? [['Seta', r.seta ? 'usou' : `esqueceu, menos ${PONTOS_SETA} pontos`] as [string, string]] : []),
    ...(medidas ? caprichos(r) : []),
  ];
  const estrelas = el('div', { class: 'estrelas', role: 'img', 'aria-label': `${r.estrelas} de 3 estrelas` }, ...[1, 2, 3].map((n) => estrela(n <= r.estrelas)));
  const botoes = [botao('Tentar de novo', deNovo, 'botao leve'), proxima && botao('Próxima', proxima)];
  return el('div', { class: 'cobertura' }, el('section', { class: 'cartao' },
    el('h2', {}, `${nome}: estacionado`),
    el('div', { class: 'placar' }, estrelas, el('div', { class: 'nota' }, el('b', {}, String(r.nota)), ' de 100')),
    el('dl', { class: 'medidas' }, ...linhas.flatMap(([k, v]) => [el('dt', {}, k), el('dd', {}, v)])),
    r.dica ? el('p', { class: 'dica' }, `Para melhorar: ${r.dica}.`) : el('p', { class: 'dica' }, 'Perfeito.'),
    el('div', { class: 'fila' }, ...botoes),
  ));
}

/** Painel da tecla T: mexe na hora, salva e copia em JSON. */
export function painelAjustes(ajustes: Ajustes, opcoes: Opcoes, mudou: () => void): HTMLElement {
  const atualizar: (() => void)[] = [];
  const linhas = CONTROLES.map((c) => {
    const saida = c.liga ? null : el('output');
    const barra = c.liga ? el('input', { type: 'checkbox' }) : el('input', { type: 'range', min: String(c.min), max: String(c.max), step: String(c.passo) });
    const mostrar = () => {
      if (!saida) return void (barra.checked = ajustes[c.chave] === 1);
      barra.value = String(ajustes[c.chave]);
      saida.textContent = `${virgula(ajustes[c.chave], c.passo < 0.1 ? 2 : c.passo < 1 ? 1 : 0)} ${c.unidade}`;
    };
    barra.addEventListener('input', () => {
      ajustes[c.chave] = c.liga ? Number(barra.checked) : Number(barra.value);
      mostrar();
      salvarAjustes(ajustes);
      mudou();
    });
    atualizar.push(mostrar);
    mostrar();
    return el('label', {}, c.nome, saida, barra);
  });
  const copiar = botao('Copiar ajustes', async () => {
    const texto = JSON.stringify(ajustes, null, 2);
    try {
      await navigator.clipboard.writeText(texto);
      copiar.textContent = 'Copiado';
    } catch {
      // sem permissão: mostra o texto para copiar à mão
      const caixa = el('textarea', { rows: '6', readonly: '', style: 'width:100%;margin-top:10px;color:#111' });
      caixa.value = texto;
      copiar.after(caixa);
      caixa.select();
    }
    setTimeout(() => (copiar.textContent = 'Copiar ajustes'), 1600);
  });
  const ajuda = escolha<Ajuda>('Ajuda na tela', [
    { valor: 'nenhuma', nome: 'Nenhuma', nota: 'Só o painel do carro. Valem os seus olhos e os espelhos.' },
    { valor: 'normal', nome: 'Normal', nota: 'O lugar no minimapa e o sensor de estacionamento. O resto é com você.' },
    { valor: 'completa', nome: 'Completa', nota: 'Passo a passo da manobra, com medidas, planta dos pneus e trajeto.' },
  ], () => opcoes.ajuda, (v) => { opcoes.ajuda = v; salvarOpcoes(opcoes); mudou(); });
  const pedais = escolha<Opcoes['pedais']>('Pedais', [
    { valor: 'carro', nome: 'Como no carro', nota: 'W sempre acelera e S sempre freia. A tecla R engata a ré.' },
    { valor: 'jogo', nome: 'Como em jogo', nota: 'No automático, S freia e, parado, outro toque dá ré. De ré, W freia. No trackpad não muda.' },
  ], () => opcoes.pedais, (v) => { opcoes.pedais = v; salvarOpcoes(opcoes); });
  const padrao = botao('Voltar ao padrão', () => {
    Object.assign(ajustes, AJUSTES_PADRAO);
    atualizar.forEach((f) => f());
    salvarAjustes(ajustes);
    mudou();
  }, 'botao leve');
  return el('aside', { class: 'ajustes', hidden: '', 'aria-label': 'Ajustes' },
    el('h2', {}, 'Ajustes'), el('p', {}, 'Mexa dirigindo. Tudo fica salvo neste navegador.'), ajuda.raiz, pedais.raiz, ...linhas, el('div', { class: 'fila' }, copiar, padrao));
}
