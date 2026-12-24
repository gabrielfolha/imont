import { botao, el } from './dom';

type Grupo = 'dirigir' | 'marcha' | 'sinal' | 'olhar' | 'jogo';

const GRUPOS: Record<Grupo, string> = { dirigir: 'Dirigir', marcha: 'Marchas', sinal: 'Setas', olhar: 'Olhar', jogo: 'Jogo' };

/** Tecla, o que ela faz, o grupo e a largura (1 = uma letra). Sem o quê, é só o desenho da tecla. */
type Tecla = [letra: string, faz?: string, grupo?: Grupo, largura?: number];

const LINHAS: readonly Tecla[][] = [
  [['Esc', 'menu', 'jogo'], ['', '', undefined, 7.5], ['Backspace', 'recomeça', 'jogo', 1.5]],
  [['Tab', 'celular, na cidade', 'jogo', 1.5], ['Q', 'seta esquerda', 'sinal'], ['W', 'acelera', 'dirigir'], ['E', 'seta direita', 'sinal'], ['R', 'ré, e volta', 'marcha'], ['T', 'ajustes', 'jogo'], ['Y', 'fala com os amigos', 'jogo'], ['U', 'buzina, na cidade', 'sinal'], ['I', 'jogar junto', 'jogo'], ['O', 'som', 'jogo'], ['P', 'pisca-alerta', 'sinal']],
  [['A', 'volante', 'dirigir'], ['S', 'freia', 'dirigir'], ['D', 'volante', 'dirigir'], ['F', 'desce e entra', 'dirigir'], ['G', 'espelhos', 'olhar'], ['H', 'esta tela', 'jogo'], ['J', 'luz alta, na cidade', 'sinal'], ['K', 'marca o lugar, na cidade', 'jogo'], ['L', 'reduzida', 'marcha'], ['Enter', 'segue', 'jogo']],
  [['Shift', 'sobe marcha', 'marcha', 1.5], ['Z', 'olha à esquerda', 'olhar'], ['X', 'olha à direita', 'olhar'], ['C', 'câmera', 'olhar'], ['V', 'olha para trás', 'olhar'], ['B', 'manobrista: chaves', 'jogo'], ['N', 'neutro', 'marcha'], ['M', 'mapa, na cidade', 'jogo'], ['', '', undefined, 1.5]],
  [['Ctrl', 'desce marcha', 'marcha', 1.5], ['Alt', 'segura: meio pé', 'dirigir', 1.5], ['Espaço', 'freio de mão: um toque puxa, outro solta', 'dirigir', 4.5], ['Setas', 'como W, A, S e D', 'dirigir', 2.5]],
];

const NOTAS = [
  'W sempre acelera e S sempre freia. Para dar ré, aperte R e acelere.',
  'Shift, Ctrl e N são dos carros manuais; com W eles saem em primeira. Nos ajustes dá para deixar tudo automático ou tudo manual. L é das picapes com reduzida.',
  'No trackpad, o dedo gira o volante; com os pedais nele, para a frente acelera, para trás freia e um clique tira o pé.',
  'Para descer, aperte F: ele para o carro e puxa o freio de mão. A pé, W, A, S e D andam, Shift corre e o ponteiro olha em volta.',
  'No carro, clique na rua e o mouse olha em volta; Esc solta. Andando para a frente, a câmera volta sozinha.',
  'No mapa, clique num lugar ou numa rua para marcar aonde ir; o mapa pequeno também abre o grande.',
  'Jogando junto: Y abre as frases e o texto, I mostra quem está na sala, e F perto do carro de um amigo pega carona com ele.',
  'Viu algo errado na cidade? K marca o lugar, a pé ou dirigindo. A lista fica no menu, em Lugares marcados.',
  'Retrovisor que encosta em alguma coisa dobra. G abre de novo; com os dois abertos, G troca os espelhos da tela.',
  'No restaurante, B abre o quadro de chaves; a pé, ao lado dele, F também.',
];

const tecla = ([letra, faz, grupo, largura = 1]: Tecla) => {
  const t = el('div', { class: letra ? 'tecla' : 'vao', style: `flex-grow:${largura}`, ...(grupo ? { 'data-grupo': grupo } : {}) }, letra && el('b', {}, letra), faz && el('span', {}, faz));
  return t;
};

/** Todas as teclas do jogo num desenho de teclado, por cima de tudo. */
export class TelaTeclas {
  readonly raiz: HTMLElement;

  constructor(aoFechar: () => void) {
    const legenda = Object.entries(GRUPOS).map(([g, nome]) => el('span', { 'data-grupo': g }, nome));
    this.raiz = el('div', { class: 'cobertura escura', hidden: '', role: 'dialog', 'aria-label': 'Teclas' },
      el('section', { class: 'teclado' },
        el('header', {}, el('h2', {}, 'Teclas'), el('div', { class: 'grupos' }, ...legenda)),
        ...LINHAS.map((l) => el('div', { class: 'linha' }, ...l.map(tecla))),
        el('ul', {}, ...NOTAS.map((n) => el('li', {}, n))),
        el('div', { class: 'fila' }, botao('Fechar', aoFechar), el('small', {}, 'H ou Esc também fecha')),
      ));
  }

  get aberta(): boolean {
    return !this.raiz.hidden;
  }

  mostrar(sim: boolean): void {
    this.raiz.hidden = !sim;
  }
}
