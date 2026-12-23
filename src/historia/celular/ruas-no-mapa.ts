import type { Predio, TipoVia } from '../../real/formato';
import type { CidadeDaHistoria } from '../lugares';

/** Lado de cada quadrado do desenho, em metros. */
const LADO = 400;
/** De quanto em quanto andado os prédios são pedidos de novo, em metros. */
const ANDOU = 60;

export interface NomeDeRua {
  texto: string;
  x: number;
  z: number;
  giro: number;
}

/** Ruas do mesmo tipo e da mesma largura, num risco só. */
export interface Traco {
  tipo: TipoVia;
  /** Do eixo à guia, em metros. */
  meia: number;
  caminho: Path2D;
}

interface Quadrado {
  ruas: Map<string, Traco>;
  nomes: Map<string, NomeDeRua & { tamanho: number }>;
}

/** O que aparece no mapa, em metros da cidade. */
export interface Janela {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
}

/** As ruas da cidade toda, prontas para pintar: em quadrados, para riscar só os que aparecem. Serve a qualquer mapa. */
export class RuasNoMapa {
  private quadrados: Map<string, Quadrado> | null = null;
  private predios: { x: number; z: number; raio: number; caminho: Path2D } | null = null;

  constructor(private readonly cidade: CidadeDaHistoria) {}

  private montar(): Map<string, Quadrado> {
    const { ruas } = this.cidade;
    const saida = new Map<string, Quadrado>();
    const em = (x: number, z: number): Quadrado => {
      const k = `${Math.floor(x / LADO)},${Math.floor(z / LADO)}`;
      let q = saida.get(k);
      if (!q) saida.set(k, (q = { ruas: new Map(), nomes: new Map() }));
      return q;
    };
    const traco = (q: Quadrado, tipo: TipoVia, g: number): Path2D => {
      const meia = Math.round(g * 2) / 2;
      const chave = `${tipo} ${meia}`;
      let t = q.ruas.get(chave);
      if (!t) q.ruas.set(chave, (t = { tipo, meia, caminho: new Path2D() }));
      return t.caminho;
    };
    // as ruas param na boca do cruzamento: o miolo dele são os braços até o meio
    for (const { x, z, bracos, raio, ilha } of ruas.cruzamentos) {
      const q = em(x, z);
      if (raio) {
        // a rotatória: uma roda de asfalto, com a ilha vazia no meio, e as ruas até ela
        const roda = (raio + ilha!) / 2;
        const c = traco(q, bracos.reduce((m, b) => (b.g > m.g ? b : m)).tipo, (raio - ilha!) / 2);
        c.moveTo(x + roda, z);
        c.arc(x, z, roda, 0, 2 * Math.PI);
        for (const { tipo, g, estacao: e } of bracos) {
          const d = Math.hypot(e.x - x, e.z - z);
          if (d <= roda) continue;
          const b = traco(q, tipo, g);
          b.moveTo(x + ((e.x - x) * roda) / d, z + ((e.z - z) * roda) / d);
          b.lineTo(e.x, e.z);
        }
        continue;
      }
      for (const { tipo, g, estacao } of bracos) {
        const c = traco(q, tipo, g);
        c.moveTo(x, z);
        c.lineTo(estacao.x, estacao.z);
      }
    }
    ruas.pecas.forEach(({ via }) => {
      const e = via.estacoes;
      // cada pedaço fica no quadrado em que começa: a rua comprida passa por vários
      let antes: Quadrado | null = null;
      for (let k = 1; k < e.length; k++) {
        const [a, b] = [e[k - 1]!, e[k]!];
        const q = em(a.x, a.z);
        const c = traco(q, via.tipo, via.g);
        if (q !== antes) c.moveTo(a.x, a.z);
        c.lineTo(b.x, b.z);
        antes = q;
      }
      const [a, b] = [e[0]!, e.at(-1)!];
      const tamanho = Math.hypot(b.x - a.x, b.z - a.z);
      if (!via.nome || tamanho < 50) return;
      const [x, z] = [(a.x + b.x) / 2, (a.z + b.z) / 2];
      const { nomes } = em(x, z);
      if ((nomes.get(via.nome)?.tamanho ?? 0) >= tamanho) return;
      let giro = Math.atan2(b.z - a.z, b.x - a.x);
      if (Math.abs(giro) > Math.PI / 2) giro -= Math.sign(giro) * Math.PI;
      nomes.set(via.nome, { texto: via.nome.replace(/^Rua /, 'R. ').replace(/^Avenida /, 'Av. '), x, z, giro, tamanho });
    });
    return saida;
  }

  private em({ x0, z0, x1, z1 }: Janela): Quadrado[] {
    const todos = (this.quadrados ??= this.montar());
    const saida: Quadrado[] = [];
    // um pedaço passa até uns 25 m do quadrado em que começa
    for (let j = Math.floor((z0 - 25) / LADO); j <= Math.floor((z1 + 25) / LADO); j++) {
      for (let i = Math.floor((x0 - 25) / LADO); i <= Math.floor((x1 + 25) / LADO); i++) {
        const q = todos.get(`${i},${j}`);
        if (q) saida.push(q);
      }
    }
    return saida;
  }

  /** O que há para riscar na janela, para quem dá uma cor a cada tipo de rua. */
  tracos(janela: Janela): Traco[] {
    return this.em(janela).flatMap((q) => [...q.ruas.values()]);
  }

  /** Risca as ruas da janela. `g` já está em metros da cidade; `fina` é a menor largura de um traço, também em metros. */
  riscar(g: CanvasRenderingContext2D, janela: Janela, fina: number): void {
    for (const { meia, caminho } of this.tracos(janela)) {
      g.lineWidth = Math.max(meia * 2, fina);
      g.stroke(caminho);
    }
  }

  /** O pedaço mais comprido de cada rua, por quadrado: onde escrever o nome dela. */
  nomes(janela: Janela): NomeDeRua[] {
    return this.em(janela).flatMap((q) => [...q.nomes.values()]).sort((a, b) => b.tamanho - a.tamanho);
  }

  /** Os prédios em volta de um ponto. Só há os que estão carregados perto de quem joga. */
  prediosEm(x: number, z: number, raio: number): Path2D {
    const { predios } = this;
    if (predios && Math.hypot(predios.x - x, predios.z - z) < ANDOU && raio <= predios.raio) return predios.caminho;
    const caminho = new Path2D();
    for (const { contorno } of this.cidade.prediosPerto(x, z, raio + ANDOU) as readonly Predio[]) {
      contorno.forEach(([px, pz], k) => (k ? caminho.lineTo(px, pz) : caminho.moveTo(px, pz)));
      caminho.closePath();
    }
    this.predios = { x, z, raio, caminho };
    return caminho;
  }
}
