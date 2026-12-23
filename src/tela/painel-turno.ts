import { CUIDADOS } from '../jogo/turno/cuidado';
import type { CarroDoTurno } from '../jogo/turno/frota';
import { RAPIDINHO } from '../jogo/turno/gorjeta';
import type { Plantao } from '../jogo/turno/plantao';
import { porExtenso } from '../jogo/turno/rotulo';
import type { Pedido, Turno } from '../jogo/turno/turno';
import { CONTA } from '../jogo/turno/visita';
import { el, tinta } from './dom';

export const reais = (n: number): string => `R$ ${n}`;

/** O chaveiro de um carro: a cor dele e a placa, como na etiqueta da chave. */
export const chaveiro = (c: CarroDoTurno): HTMLElement => el('span', { class: 'chaveiro', style: `--cor: ${c.cor.cor}` }, el('i'), c.placa);

/** Quem está de pé na porta, pela paciência que ainda tem. */
const humorDe = (p: number): string => (p === 1 ? 'Esperando sem pressa' : p > 0.6 ? 'Esperando' : p > 0.25 ? 'Olhando o relógio' : p > 0 ? 'Suspirando alto' : 'Contando para todo mundo');

/** O pedido numa frase. */
function emPalavras({ tipo, visita: { dono, fase } }: Pedido): string {
  if (tipo === 'guardar') return `Guardar o carro de ${dono}`;
  return fase === 'conta' ? `${dono} pediu a conta` : `${dono} quer o carro na porta`;
}

/** O que o cliente está fazendo, ou o que disse. */
function detalhe({ tipo, visita: v }: Pedido): string {
  if (tipo === 'guardar') return v.jantar.entra ? `"${v.jantar.entra}"` : 'Está na faixa de entrega. Escolha a vaga.';
  return v.fase === 'conta' ? `Na porta em ${Math.max(5, Math.ceil((CONTA - v.ha) / 5) * 5)} s` : `"${v.jantar.pede}"`;
}

/** Que vaga combina com o que ele disse ao largar o carro. */
const VAGA_PARA = { rapido: 'Sai logo: vaga fácil, perto da saída', demora: 'Vai longe: pode ir lá para o fundo' } as const;

/** O que fazer com este carro, em poucas palavras: o que o dono pediu, se ainda não foi por água abaixo, ou a pressa que ele tem. */
function conselho({ tipo, visita: { jantar: { cuidado, pista }, descuido, fase, ha } }: Pedido, { risco, fechada }: Plantao['fila']): string {
  if (tipo === 'buscar' && risco) return fechada ? 'O Bira segura a rua: espere a fila andar' : 'A rua está livre: pode sair';
  if (cuidado && !descuido && (tipo === 'guardar' || cuidado === 'macio')) return CUIDADOS[cuidado].como;
  if (tipo === 'guardar') return pista ? VAGA_PARA[pista] : 'Escolha a vaga';
  return pista === 'rapido' && (fase === 'conta' || ha < RAPIDINHO.ate) ? 'Ele disse que era rapidinho' : '';
}

/** Os outros que precisam de alguma coisa. */
function outros(t: Turno, este: Pedido | null): string {
  const resto = t.pedidos.filter((p) => p.visita !== este?.visita);
  if (!resto.length) return '';
  return `Também: ${resto.map(({ tipo, visita: { dono, fase } }) => `${dono} (${tipo === 'guardar' ? 'na faixa' : fase === 'conta' ? 'na conta' : 'na porta'})`).join(', ')}`;
}

/** O que se vê do portão: quantos carros há no pátio, todos eles, e quantas vagas sobram. */
export const contagem = ({ noPatio, livres }: Pick<Plantao, 'noPatio' | 'livres'>): string =>
  `${noPatio.length} ${noPatio.length === 1 ? 'carro' : 'carros'} no pátio, ${livres.length ? `${livres.length} ${livres.length === 1 ? 'vaga livre' : 'vagas livres'}` : 'nenhuma vaga livre'}`;

/** No canto da tela: do que cuidar agora, quem está na frente do carro, a paciência de quem espera, quem vem depois e quanto já entrou no bolso. */
export class PainelTurno {
  private readonly titulo = el('h2');
  private readonly quem = el('p');
  private readonly conselho = el('p', { class: 'conselho' });
  private readonly chave = el('div');
  /** Quem não deixa o carro pedido sair. */
  private readonly presos = el('div');
  private readonly barra = el('i');
  private readonly humor = el('small');
  private readonly espera = el('div', { class: 'espera' }, el('div', { class: 'animo' }, this.barra), this.humor);
  private readonly bolso = el('b');
  private readonly caixa = el('span', { class: 'bolso' }, 'Gorjetas ', this.bolso);
  private readonly depois = el('p', { class: 'depois' });
  private readonly patio = el('p', { class: 'depois' });
  readonly raiz = el('div', { class: 'missao turno' },
    this.titulo, this.quem, this.conselho, this.chave, this.presos, this.espera,
    el('div', { class: 'numeros' }, this.caixa, el('span', {}, el('kbd', {}, 'B'), ' chaves')),
    this.depois, this.patio);
  private antes = '';

  atualizar({ turno: t, presos, rotulo, adiantar, noPatio, livres, fila, pergunta, vindo }: Pick<Plantao, 'turno' | 'presos' | 'rotulo' | 'adiantar' | 'noPatio' | 'livres' | 'fila' | 'pergunta' | 'vindo'>): void {
    // quem parou na entrada olhando para ele vem antes: é só dizer onde
    const pedido: Pedido | null = pergunta ? { tipo: 'guardar', visita: pergunta } : t.pedido;
    // sem pedido, o que interessa é quem vem entrando; e na calmaria dá para abrir caminho para quem vai pedir o carro daqui a pouco
    const vem = pedido ? null : vindo;
    const folga = pedido || vem ? null : adiantar;
    const naPorta = pedido?.visita.fase === 'naPorta';
    const p = pedido ? t.paciencia(pedido.visita) : 1;
    const naFrente = (pergunta ? [] : (folga?.presos ?? presos)).map((c) => rotulo(c));
    const titulo = pergunta ? `Onde ${pergunta.dono} larga o carro?` : pedido ? emPalavras(pedido) : vem ? `${vem.visita.dono} está chegando` : folga ? 'Dá tempo de adiantar' : 'Tudo em ordem';
    const quem = pedido ? detalhe(pedido) : vem ? (vem.vaga ? `Vai sozinho para a vaga ${vem.vaga}` : 'Aponte uma vaga livre ou espere a chave na entrada') : folga ? `${folga.visita.dono} ainda está à mesa, e o carro está preso.` : t.movimento || 'Ninguém pediu o carro ainda';
    const faca = pedido ? conselho(pedido, fila) : '';
    const patio = contagem({ noPatio, livres });
    const depois = outros(t, pedido);
    const agora = [...naFrente.map(porExtenso), t.escala.id, pedido?.visita.id, titulo, quem, faca, Math.round(p * 100), t.ganho, depois, patio].join('|');
    if (agora === this.antes) return;
    this.antes = agora;
    this.titulo.textContent = titulo;
    this.quem.textContent = quem;
    this.conselho.textContent = faca;
    this.chave.replaceChildren(...(pedido ?? folga ? [chaveiro((pedido ?? folga)!.visita.carro)] : []));
    this.presos.replaceChildren(...naFrente.map((r) => el('p', { class: 'prende' }, tinta(r.cor), el('span', {}, 'Na frente dele: ', el('b', {}, porExtenso(r))))));
    this.espera.hidden = !naPorta;
    this.barra.style.setProperty('--resta', p.toFixed(2));
    this.barra.dataset.humor = p > 0.6 ? 'bom' : p > 0.25 ? 'medio' : 'ruim';
    this.humor.textContent = humorDe(p);
    this.bolso.textContent = reais(t.ganho);
    this.depois.textContent = depois;
    this.patio.textContent = patio;
  }

  /** O dinheiro sai do meio da tela, onde está o cliente, e cai no bolso. */
  receber(valor: number): void {
    const nota = el('i', { class: 'entrou' }, `+ ${reais(valor)}`);
    this.caixa.append(nota);
    setTimeout(() => nota.remove(), 1600);
  }
}
