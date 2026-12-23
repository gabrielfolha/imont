import { type Acabamento, acabamento } from '../cenario/camadas';
import { vidro } from '../cenario/construcao/aberturas';
import { CONCRETO, type Sorte, chance, entre, escolher } from '../cenario/construcao/paleta';
import { INTERIORES, type Interior } from './interiores';
import { ACM, ALUMINIO, type Obra, PRETO, escrever, marquise } from './pecas';

/*
 * O lado do prédio que dá para a outra rua, na altura de quem anda: a loja vira a esquina com vitrine, porta de aço e o
 * letreiro continuando. Tudo fica rente à parede, que é por ela que a física passa.
 */

export interface Vitrina {
  interior: Interior;
  marca: readonly [fundo: string, letra: string, detalhe: string];
  /** Altura, a partir do piso, em que acaba o vidro e começa o letreiro, e quanto o letreiro tem. */
  vidro: number;
  letreiro: number;
  texto: string;
  marquise?: boolean;
  /** Quem não tem o que mostrar: só porta de aço e janela alta, e o letreiro é pintado na parede. */
  fechada?: boolean;
}

/** Do vidro e da porta de aço até a parede. A física corta a parede reta. */
const RENTE = 0.025;
/** Com a rua mais baixa que isto o prédio mostra o subsolo, que tem porta própria. */
const SUBSOLO = 2.4;
const TRILHO = acabamento('liso', '#6f7372', { aspereza: 0.6, sujeira: 0.4 });

/** Na base do lado `i`, que tem `l` metros. `r` é o sorteio do lado. */
export function terreoNaEsquina(o: Obra, i: number, l: number, piso: number, v: Vitrina, r: Sorte): void {
  const { m } = o;
  const [a, b] = [o.contorno[i]!, o.contorno[(i + 1) % o.contorno.length]!];
  const chao = (x: number): number => o.chao(a[0] + ((b[0] - a[0]) * x) / l, a[1] + ((b[1] - a[1]) * x) / l);
  // quanto a outra rua sobe em cima do piso da loja: aí o letreiro vem para a altura do carro e fica rente
  const sobe = Math.max(chao(0), chao(l / 2), chao(l)) - piso;
  const n = Math.max(1, Math.round(l / 3.8));
  const teto = piso + v.vidro;
  const enrolar: Acabamento = acabamento('enrolar', escolher(r, ['#a3a6a5', '#8d9390', '#b9b6ab', '#7f8f98']), { sujeira: 0.6 });
  const esquadria = chance(r, 0.6) ? ALUMINIO : PRETO;
  // a vitrine vira a esquina até certo ponto; daí para o fundo é porta de aço, parede e janelinha de depósito
  const ate = Math.max(1, Math.round(n * entre(r, 0.35, 1)));
  const daFrente = (k: number): number => (i === 1 ? k : n - 1 - k);
  const portao = Math.floor(r() * n);
  const portaDeRua = (x0: number, x1: number, y0: number, y1: number): void => {
    m.placa(x0, x1, y0, y1, RENTE, enrolar, { topo: y1 });
    m.com({ classe: 'miudo' }, () => {
      for (const x of [x0 - 0.05, x1]) m.caixa(x, x + 0.05, y0, y1, 0, 0.045, TRILHO, 'fed');
      m.caixa(x0 - 0.05, x1 + 0.05, y1, y1 + 0.05, 0, 0.045, TRILHO, 'fcb');
    });
  };
  // sorteio à parte: o que há no subsolo não muda a loja de cima
  const s = o.sorteLado(i + 80);
  const doSubsolo = Math.floor(s() * n);
  const barrado = chance(s, 0.6) ? acabamento('reboco', escolher(s, ['#7d2f28', '#2f4a5f', '#4d5a4a', '#5f5a52', '#8a7a58']), { sujeira: 0.6, falha: 0.2, baixo: 'mofo' }) : undefined;
  let desce = false;
  for (let k = 0; k < n; k++) {
    const [x0, x1] = [(l * k) / n + 0.28, (l * (k + 1)) / n - 0.28];
    const baixo = Math.max(chao(x0), chao(x1)) + 0.04;
    const [sorte, aberta] = [r(), r()];
    const embaixo = piso - baixo > SUBSOLO;
    if (embaixo) {
      // a rua desce um andar: garagem ou depósito dá para ela, e a laje da loja aparece riscada na parede
      desce = true;
      const [a0, a1] = [(l * k) / n, (l * (k + 1)) / n];
      if (barrado) m.face([[a0, chao(a0), 0.006], [a1, chao(a1), 0.006], [a1, chao(a1) + 1.1, 0.006], [a0, chao(a0) + 1.1, 0.006]], barrado);
      const q = s();
      if (k === doSubsolo || q < 0.4) portaDeRua(x0, x1, baixo, baixo + SUBSOLO - 0.15);
      else if (q < 0.75) vidro(m, x0 + 0.4, x1 - 0.4, baixo + 1.55, baixo + SUBSOLO - 0.25, RENTE, () => 0.5, 0.4);
    }
    const oque = teto - baixo < 1.3 ? 'nada' : v.fechada ? ((k === portao || sorte < 0.2) && !embaixo ? 'aco' : sorte < 0.85 ? 'alta' : 'nada') : daFrente(k) < ate ? (sorte < 0.78 || embaixo ? 'vidro' : 'aco') : sorte < 0.45 ? (embaixo ? 'alta' : 'aco') : sorte < 0.75 ? 'alta' : 'nada';
    if (oque === 'nada') continue;
    if (oque === 'aco') {
      // baixada até o chão da calçada, mesmo na ladeira
      portaDeRua(x0, x1, baixo, teto);
      continue;
    }
    const y0 = oque === 'alta' ? teto - 0.75 : Math.max(baixo, piso + (aberta < 0.5 ? 0.45 : 0.05));
    if (teto - y0 < 0.5) continue;
    if (m.simples || oque === 'alta') vidro(m, x0, x1, y0, teto, RENTE, () => 0.5, 0.4);
    else o.x.vitrine(m, x0, x1, y0, teto, RENTE, INTERIORES.indexOf(v.interior), piso, [0.1, l - 0.1]);
    m.com({ classe: 'miudo' }, () => {
      const folhas = Math.max(1, Math.round((x1 - x0) / 1.5));
      for (let q = 0; q <= folhas; q++) {
        const x = x0 + ((x1 - x0) * q) / folhas;
        m.caixa(x - 0.025, x + 0.025, y0, teto, 0, 0.045, esquadria, 'fed');
      }
      for (const y of [y0 - 0.03, teto - 0.02]) m.caixa(x0 - 0.025, x1 + 0.025, y, y + 0.05, 0, 0.045, esquadria, 'fcb');
    });
  }
  if (desce) m.placa(0, l, piso - 0.32, piso - 0.06, 0.008, CONCRETO, { topo: piso + 1 });
  if (!v.letreiro) return;
  // letreiro: a chapa da frente dobra a esquina, inteira ou só o primeiro pedaço
  const larga = Math.min(l, chance(r, 0.5) ? l : (l * ate) / n + 0.3);
  const [q0, q1] = i === 1 ? [0, larga] : [l - larga, l];
  const [y0, y1] = [teto + 0.1, teto + 0.1 + v.letreiro];
  const grosso = v.fechada ? 0.008 : sobe > 0.9 ? 0.06 : 0.12;
  if (v.fechada) m.placa(q0, q1, y0, y1, grosso, acabamento('reboco', v.marca[0], { sujeira: 0.6, falha: 0.12, baixo: 'mofo' }), { topo: y1 });
  else m.caixa(q0, q1, y0, y1, 0, grosso, ACM(v.marca[0]), 'fedcb', { topo: y1 });
  if (larga > 3 && sobe < 1.8) escrever(o, v.texto, q0 + 0.35, Math.min(q1, q0 + 9) - 0.35, y0 + v.letreiro * 0.17, y1 - v.letreiro * 0.17, grosso + 0.005, v.marca[1], { brilho: 0.5 });
  if (v.marquise && sobe < 0.3) marquise(o, 0, l, y0 - 0.3, 1, 0.16, CONCRETO, false);
}
