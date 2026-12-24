import { type Achado, Busca } from '../historia/busca';
import { ROTULOS } from '../historia/celular/mapa';
import type { PontoNoMapa } from '../historia/guia';
import type { Historia } from '../historia/ligacao';
import { carregarNumeros } from '../historia/numeros';
import type { Acao } from '../jogo/entrada';
import { escreverMetros, quantoFalta } from '../jogo/falta';
import { MARCOS } from '../marcos';
import type { Especie, LugarNoMapa } from '../tela/mapa-cheio/lugares';
import type { Sugestao } from '../tela/mapa-cheio/campo';
import { MapaCheio, type NoMapaCheio } from '../tela/mapa-cheio/mapa-cheio';
import { IrAgora } from './ir-agora';
import type { JogoReal } from './jogo-real';

/** Uma praça ou um parque são grandes: o destino é a rua mais perto do meio deles, até isto, em metros. */
const DO_MEIO = 400;
/** De quanto em quanto tempo o mapa pequeno refaz a conta do que falta, em segundos. */
const CONTAR = 0.5;
/** Os últimos lugares a que ele foi direto, guardados só no navegador dele. */
const [ULTIMOS, QUANTOS] = ['imont.ultimos', 3];
/** Os atalhos, na ordem: o que se escreve no botão e os lugares que servem, o primeiro que houver. */
const ATALHOS: readonly (readonly [string, readonly string[]])[] = [['Casa', ['casa']], ['Trabalho', ['restaurante']], ['Posto', ['posto']], ['Oficina', ['oficina', 'borracharia']], ['Mercado', ['mercado']], ['Praça', ['conhecido:praca']]];

interface Ido {
  nome: string;
  x: number;
  z: number;
}

const lerUltimos = (): Ido[] => {
  try {
    const l: unknown = JSON.parse(localStorage.getItem(ULTIMOS) ?? '[]');
    return Array.isArray(l) ? (l as Ido[]).filter((i) => typeof i?.nome === 'string' && Number.isFinite(i.x) && Number.isFinite(i.z)).slice(0, QUANTOS) : [];
  } catch {
    return [];
  }
};
const CONHECIDOS: Record<string, string> = { praca: 'Praça', matriz: 'Igreja matriz', prefeitura: 'Prefeitura', rodoviaria: 'Rodoviária', parque: 'Parque', estadio: 'Estádio' };

const especieDe = ({ tipo }: PontoNoMapa): Especie =>
  tipo === 'casa' || tipo === 'posto' || tipo === 'chamou' ? tipo : tipo === 'restaurante' ? 'trabalho' : 'comercio';
const rotuloDe = ({ tipo }: PontoNoMapa): string =>
  tipo === 'casa' ? 'Casa' : tipo === 'restaurante' ? 'Trabalho' : tipo === 'chamou' ? 'Chamou no celular' : tipo === 'ponto' ? '' : ROTULOS[tipo];

/** Liga o mapa grande à cidade: abre e fecha, junta os lugares, marca o destino e leva o caminho ao mapa pequeno. Com ele aberto o jogo espera. */
export class MapaNaCidade {
  private mapa: MapaCheio | null = null;
  private busca: Busca | null = null;
  private falta = '';
  private contar = 0;
  private readonly ida: IrAgora;

  constructor(private readonly jogo: JogoReal, private readonly historia: Historia) {
    const { guia } = historia;
    this.ida = new IrAgora(jogo, historia);
    const antes = guia.aoMudar;
    guia.aoMudar = (chegou) => {
      antes(chegou);
      this.contar = 0;
      if (chegou) this.chegou(chegou);
    };
    // no mapa pequeno e no do celular, um clique abre o grande
    jogo.hud.raiz.addEventListener('click', (e) => {
      if (jogo.tela === 'jogando' && (e.target as Element).closest('.minimapa, .mapaCelular')) this.mostrar(true);
    });
  }

  get aberto(): boolean {
    return this.mapa?.aberto ?? false;
  }

  /** Olha a tecla antes de todo mundo. Verdadeiro: já cuidou dela. */
  agir(a: Acao): boolean {
    // no meio da viagem nenhuma tecla vale
    if (this.ida.indo) return a !== 'som';
    if (this.aberto) {
      if (a === 'seguir' && this.mapa!.armado) {
        this.mapa!.irAgora();
        return true;
      }
      if (a === 'mapa' || a === 'pausar' || a === 'seguir') this.mostrar(false);
      return a !== 'som';
    }
    if (a !== 'mapa' || this.jogo.tela !== 'jogando') return false;
    this.mostrar(true);
    return true;
  }

  /** Um quadro. Verdadeiro com o mapa aberto: a rua atrás dele não precisa ser desenhada. */
  quadro(dt: number): boolean {
    const { jogo: { minimapa, aPe }, historia: { guia } } = this;
    if (this.aberto) this.mapa!.quadro(dt);
    else if ((this.contar -= dt) <= 0) {
      this.contar = CONTAR;
      const f = guia.marcado && quantoFalta(guia.rota, aPe.fora);
      this.falta = f ? `${f.distancia} · ${f.tempo}` : '';
    }
    minimapa.rota = guia.rota;
    minimapa.falta = this.falta;
    return this.aberto;
  }

  private mostrar(sim: boolean): void {
    this.mapa ??= this.criar();
    this.jogo.verMapa(sim);
    this.mapa.mostrar(sim);
    if (!sim) (document.activeElement as HTMLElement | null)?.blur();
  }

  private criar(): MapaCheio {
    const { jogo, historia: { cidade } } = this;
    const mapa = new MapaCheio(cidade, '© colaboradores do OpenStreetMap · Copernicus · IBGE, Cadastro Nacional de Endereços, Censo 2022', {
      ler: () => this.ler(),
      marcar: (l) => this.marcar(l),
      marcarEm: (x, z, alcance) => {
        const achou = this.historia.guia.marcarEm(x, z, alcance);
        this.calcular();
        return achou;
      },
      procurar: (texto) => this.procurar(texto),
      fechar: () => this.mostrar(false),
      ir: (trazer, sabendo) => this.irAgora(trazer, sabendo),
    });
    jogo.hud.raiz.after(mapa.raiz);
    setTimeout(() => mapa.usarRelevo(jogo.consulta.relevo.altura), 80);
    void this.numerar(mapa);
    return mapa;
  }

  /** Os números das ruas só vêm quando o mapa abre pela primeira vez. Sem eles, vale a regra dos metros. */
  private async numerar(mapa: MapaCheio): Promise<void> {
    const { cidade: { enderecos }, guia } = this.historia;
    enderecos.usar(await carregarNumeros(new URL('cidade/', document.baseURI).href).catch(() => null));
    guia.numerar();
    mapa.numerar();
  }

  private ler(): NoMapaCheio {
    const { historia: { guia, aqui }, jogo: { aPe } } = this;
    const { marcado, rota } = guia;
    const lugares = this.lugares();
    const atalhos = ATALHOS.flatMap(([rotulo, ids]) => {
      const l = ids.flatMap((id) => lugares.find((p) => p.id === id) ?? [])[0];
      return l ? [{ ...l, rotulo }] : [];
    });
    const ultimos = lerUltimos().map((i, n): LugarNoMapa => ({ ...i, id: `ultimo:${n}`, rotulo: i.nome, especie: 'conhecido' }));
    return { jogador: aqui, aPe: aPe.fora, lugares, marcado, rota, atalhos, ultimos, ofereceCarro: !!marcado && this.ida.ofereceCarro(marcado) };
  }

  private irAgora(trazer: boolean, sabendo: boolean): ReturnType<IrAgora['pedir']> {
    const { marcado } = this.historia.guia;
    if (!marcado) return null;
    const { nome } = marcado;
    // o amigo pode ter andado desde que foi marcado, e não fica na lista dos últimos lugares
    const amigo = this.amigos().find((a) => a.id === marcado.id);
    const { x, z } = amigo ?? marcado;
    const impede = this.ida.pedir({ x, z, nome }, trazer, sabendo, () => {
      if (amigo) return;
      const l = [{ nome, x, z }, ...lerUltimos().filter((i) => i.nome !== nome)].slice(0, QUANTOS);
      localStorage.setItem(ULTIMOS, JSON.stringify(l));
    });
    // o mapa sai da frente, e a tela já começa a escurecer
    if (!impede) this.mostrar(false);
    return impede;
  }

  /** Pula para perto de alguém, sem passar pelo mapa. Nulo: foi. */
  irAte(d: { x: number; z: number; nome: string }): string | null {
    return this.ida.pedir(d, false, true, () => undefined)?.texto ?? null;
  }

  private amigos(): LugarNoMapa[] {
    return (this.jogo.junto?.noMapa ?? []).map((a) => ({ id: `amigo:${a.id}`, nome: a.nome, rotulo: a.nome, especie: 'amigo', cor: a.cor, x: a.x, z: a.z }));
  }

  private lugares(): LugarNoMapa[] {
    const { guia, parados } = this.historia;
    const pontos = guia.pontos.map((p): LugarNoMapa => ({ id: p.id, nome: p.nome, x: p.x, z: p.z, especie: especieDe(p), rotulo: rotuloDe(p) }));
    const longeDoCarro = this.jogo.aPe.fora || parados.aoVolante !== 'meu';
    return [
      ...this.amigos(),
      ...pontos.filter((p) => p.especie === 'chamou'),
      ...(longeDoCarro ? [{ id: 'carro', nome: 'Seu carro', rotulo: 'Seu carro', especie: 'carro' as const, x: parados.meu.x, z: parados.meu.z }] : []),
      ...pontos.filter((p) => p.especie !== 'chamou'),
      ...MARCOS.map((m): LugarNoMapa => ({ id: `conhecido:${m.id}`, nome: m.nome, rotulo: CONHECIDOS[m.id] ?? m.nome, especie: 'conhecido', x: m.centro[0], z: m.centro[1] })),
    ];
  }

  /** O que se escreveu vale só enquanto o mapa está aberto: não vai para o que o jogo grava nem para lugar nenhum. */
  private procurar(texto: string): Sugestao[] {
    const { cidade: { enderecos, ruas }, aqui, guia } = this.historia;
    this.busca ??= new Busca(enderecos);
    return this.busca.procurar(texto, this.lugares()).map((a: Achado<LugarNoMapa>, i): Sugestao => {
      if ('lugar' in a) {
        const { lugar: l } = a;
        return { id: l.id, titulo: l.rotulo, detalhe: l.nome === l.rotulo ? '' : l.nome, longe: this.longe(l), marcar: () => this.marcar(l) };
      }
      const { rua, numero } = a;
      const onde = numero === null ? enderecos.semNumero(rua, aqui) : enderecos.ponto(rua, numero);
      // os números são redondos: um pouco além da ponta ainda é nela
      const nome = enderecos.escrever(onde, numero);
      const passou = numero !== null && (numero > rua.ultimo + 12 || numero < rua.primeiro - 12);
      return {
        id: `rua:${i}`,
        titulo: numero === null ? rua.nome : nome,
        detalhe: passou ? `Vai do ${rua.primeiro} ao ${rua.ultimo}` : enderecos.referencia(rua, numero).replace(/^./, (c) => c.toUpperCase()),
        longe: this.longe(ruas.ponto(onde)),
        marcar: () => {
          guia.marcarNaRua(onde, { id: 'ponto', nome });
          this.calcular();
        },
      };
    });
  }

  private longe({ x, z }: { x: number; z: number }): string {
    const { aqui } = this.historia;
    return escreverMetros(Math.hypot(x - aqui.x, z - aqui.z));
  }

  private marcar(l: LugarNoMapa | null): void {
    const { guia } = this.historia;
    const ponto = guia.pontos.find((p) => p.id === l?.id);
    if (l && !ponto) guia.marcarEm(l.x, l.z, DO_MEIO, { id: l.id, nome: l.nome });
    else guia.marcar(ponto ?? null);
    this.calcular();
  }

  /** O jogo está parado, e o caminho precisa aparecer já. A velocidade só diz que ele não chegou. */
  private calcular(): void {
    this.historia.guia.passo(0, this.historia.aqui, this.jogo.aPe.fora, Infinity);
  }

  private chegou({ tipo, nome }: PontoNoMapa): void {
    const { hud, aPe } = this.jogo;
    if (tipo !== 'restaurante') return hud.avisar(tipo === 'casa' ? 'Chegou em casa' : `Chegou: ${nome}`, 'bom', 3);
    const vaiTrabalhar = this.historia.motor.caderno.dia.turno === 'antes';
    hud.avisar(vaiTrabalhar && !aPe.fora ? 'Chegou no trabalho. Estacione e vá a pé até o quadro de chaves.' : 'Chegou no trabalho', 'bom', vaiTrabalhar ? 6 : 3);
  }
}
