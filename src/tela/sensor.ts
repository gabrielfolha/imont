import { type LeituraSensor, SETORES, type Setor } from '../jogo/sensor';
import { el, svg } from './dom';

/** Do arco mais longe para o mais perto, como os níveis do sensor. */
const RAIOS = [47, 39, 31];
const MEIO = 55;
/** Meio dos arcos da frente e de trás. */
const CENTRO = { frente: 60, tras: 92 };
/** De onde a onde vai cada arco, em graus a partir da ponta do carro, positivo para a direita do desenho. */
const ANGULOS = { meio: [-30, 30], esquerda: [-80, -37], direita: [37, 80] } as const;

function arco(s: Setor, raio: number): string {
  const atras = s.startsWith('tras');
  const [a, b] = ANGULOS[s.endsWith('Esquerda') ? 'esquerda' : s.endsWith('Direita') ? 'direita' : 'meio'];
  const ponto = (graus: number) => {
    const t = (graus * Math.PI) / 180;
    return `${(MEIO + Math.sin(t) * raio).toFixed(1)} ${((atras ? CENTRO.tras : CENTRO.frente) + Math.cos(t) * raio * (atras ? 1 : -1)).toFixed(1)}`;
  };
  return `M${ponto(a)} A${raio} ${raio} 0 0 ${atras ? 0 : 1} ${ponto(b)}`;
}

/** O carrinho visto de cima com os arcos do sensor, como no painel de um carro de verdade. Sem números. */
export class PainelSensor {
  private readonly arcos = new Map<Setor, SVGElement[]>();
  readonly raiz = el('div', { class: 'sensor', 'aria-hidden': 'true' });
  private antes = '';

  constructor() {
    const formas = SETORES.flatMap((s) => RAIOS.map((r) => ['path', { d: arco(s, r), fill: 'none', 'stroke-width': '5', 'stroke-linecap': 'round' }] as [string, Record<string, string>]));
    const desenho = svg('0 0 110 152',
      ['rect', { x: '39', y: '42', width: '32', height: '68', rx: '10', fill: '#e9e6df' }],
      ['path', { d: 'M43 62 Q55 55 67 62 L64 70 Q55 66 46 70 Z M46 98 Q55 101 64 98 L66 103 Q55 107 44 103 Z', fill: '#22282b' }],
      ...formas,
    );
    const caminhos = [...desenho.children].slice(2) as SVGElement[];
    SETORES.forEach((s, i) => this.arcos.set(s, caminhos.slice(i * RAIOS.length, (i + 1) * RAIOS.length)));
    this.raiz.append(desenho);
  }

  mostrar(l: LeituraSensor): void {
    const agora = l.visivel ? SETORES.map((s) => l.niveis[s] ?? '-').join('') : '';
    if (agora === this.antes) return;
    this.antes = agora;
    this.raiz.classList.toggle('ligado', l.visivel);
    // ao apagar, o desenho some com o que mostrava
    if (l.visivel) for (const [s, arcos] of this.arcos) arcos.forEach((a, nivel) => (a.dataset.nivel = l.niveis[s] === nivel ? String(nivel) : ''));
  }
}
