import type { FilaDaRua } from './jogo/turno/fila-da-rua';
import type { Sitio } from './jogo/turno/sitio';
import { PORTOES } from './lugares/restaurante/medidas';
import { sortearAparencia } from './pessoas/aparencia';
import type { Ato, Elenco, Personagem, Ponto } from './pessoas/elenco';

const NOME = 'Bira';
const CARA = 14;
const SEGURA = ['Segura aí, chefe! Um minutinho!', 'Opa, opa! Deixa o rapaz sair!', 'Para, para, para! Isso. Obrigado!', 'Calma, que o sinal nem abriu ainda!'] as const;
const SOLTA = ['Valeu! Pode vir!', 'Vai com Deus, chefe!', 'Liberou! Vem, vem, vem!'] as const;
/** De quanto em quanto tempo ele torna a pôr a mão para a frente, em segundos. */
const DE_NOVO = 2.4;

/** O Bira na beira da guia, ao lado do portão de saída: segura a fila da rua para o carro sair. */
export class Porteiro implements Ato {
  private readonly quem: Personagem;
  private readonly posto: Ponto;
  private readonly beira: Ponto;
  private segurando = false;
  private ha = 0;
  private vez = 0;

  constructor(elenco: Elenco, private readonly fila: FilaDaRua, private readonly sitio: Sitio) {
    const x = PORTOES.saida.x0 - 0.9;
    this.posto = sitio.ponto([x, -0.5]);
    this.beira = sitio.ponto([x, 0.35 - sitio.frente.guia]);
    this.quem = elenco.criar(NOME, sortearAparencia(CARA));
    this.quem.parar().aparecer(...this.posto, Math.PI + sitio.lugar.rumo).fazer('cintura');
    elenco.encenar(this);
  }

  passo(dt: number): void {
    const { quem, fila, sitio } = this;
    const segura = fila.risco !== null;
    this.ha += dt;
    if (segura !== this.segurando) {
      this.segurando = segura;
      this.ha = 0;
      // de frente para quem vem
      const rumo = sitio.lugar.rumo + (segura ? -Math.PI / 2 : Math.PI);
      const falas = segura ? SEGURA : SOLTA;
      quem.parar();
      if (segura) quem.irPor(() => [this.beira], rumo).fazer('parar').dizer(falas[this.vez % falas.length]!);
      else quem.dizer(falas[this.vez++ % falas.length]!).fazer('acenar').irPor(() => [this.posto], rumo).fazer('cintura');
    } else if (segura && quem.livre && this.ha > DE_NOVO) {
      this.ha = 0;
      quem.fazer('parar');
    }
    quem.passo(dt);
  }

  zerar(): void {
    this.quem.parar().sumir();
    this.quem.passo(0);
  }
}
