import { CABEM, type Ouvinte, type Transporte } from './transporte';

/** O fio em que todos falam e ouvem: no navegador é um BroadcastChannel, e no teste uma lista na memória. */
export interface Fio {
  postMessage(m: unknown): void;
  onmessage: ((e: { data: unknown }) => void) | null;
  close(): void;
}

/** A rede ruim que se quer imitar: segundos de atraso, quanto ele varia e a parte dos estados que se perde. */
export interface RedeRuim {
  atraso: number;
  treme: number;
  perde: number;
}
export const REDE_BOA: RedeRuim = { atraso: 0, treme: 0, perde: 0 };

interface Carta {
  de: string;
  para: string | null;
  tipo: 'oi' | 'aqui' | 'tchau' | 'estado' | 'evento';
  dados?: ArrayBuffer | string;
}

/** Liga abas do mesmo navegador sem internet nenhuma: serve aos testes. Faz o papel da ligação de verdade, com o atraso e a perda que se pedir. */
export function abrirLocal(eu: string, fio: Fio, ouvinte: Ouvinte, rede: RedeRuim = REDE_BOA): Transporte {
  const vizinhos = new Set<string>();
  /** Até quando, em ms, o último evento ainda está a caminho: o seguinte não chega antes dele. */
  let fila = 0;
  const demora = () => (rede.atraso + Math.random() * rede.treme) * 1000;
  const conhecer = (id: string) => {
    if (vizinhos.has(id) || vizinhos.size >= CABEM - 1) return;
    vizinhos.add(id);
    ouvinte.entrou(id);
  };
  const mandar = (c: Omit<Carta, 'de'>) => {
    if (aberto) fio.postMessage({ de: eu, ...c });
  };
  let aberto = true;
  fio.onmessage = ({ data }) => {
    const c = data as Carta;
    if (!aberto || c.de === eu || (c.para !== null && c.para !== eu)) return;
    if (c.tipo === 'oi') {
      mandar({ para: c.de, tipo: 'aqui' });
      return conhecer(c.de);
    }
    if (c.tipo === 'aqui') return conhecer(c.de);
    if (c.tipo === 'tchau') return void (vizinhos.delete(c.de) && ouvinte.saiu(c.de));
    if (!vizinhos.has(c.de)) return;
    if (c.tipo === 'estado') ouvinte.estado(c.de, c.dados as ArrayBuffer);
    else ouvinte.evento(c.de, c.dados as string);
  };
  mandar({ para: null, tipo: 'oi' });
  return {
    estado(dados, para) {
      if (Math.random() < rede.perde) return;
      const copia = dados.slice().buffer;
      const vai = () => mandar({ para, tipo: 'estado', dados: copia });
      if (rede.atraso + rede.treme > 0) setTimeout(vai, demora());
      else vai();
    },
    evento(texto, para) {
      const vai = () => mandar({ para, tipo: 'evento', dados: texto });
      if (rede.atraso + rede.treme === 0) return vai();
      const agora = performance.now();
      fila = Math.max(fila, agora + demora());
      setTimeout(vai, fila - agora);
    },
    sair() {
      mandar({ para: null, tipo: 'tchau' });
      aberto = false;
      fio.onmessage = null;
      fio.close();
    },
  };
}
