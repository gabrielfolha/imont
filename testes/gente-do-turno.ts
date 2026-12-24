import { Scene, Vector3 } from 'three';
import type { Bordo } from '../src/bordo';
import type { FichaCarro, ModeloCarro } from '../src/carros';
import type { CarroDaRua } from '../src/fisica/frota';
import { carregarCarro, catalogo } from '../src/garagem/catalogo';
import type { Turno } from '../src/jogo/turno/turno';
import { Elenco } from '../src/pessoas/elenco';
import { PARADO } from '../src/pessoas/andante';
import { Gente } from '../src/pessoas/gente3d';
import { Manobrista } from '../src/pessoas/manobrista';
import type { Multidao } from '../src/pessoas/mente/multidao';
import { Estorvos, noAndar } from '../src/pessoas/mente/plano';
import type { Passeio } from '../src/real/passeio';
import { Recepcao } from '../src/recepcao';
import { posicionar } from '../src/tela/carro';
import { casa } from './apoio-lote';
import type { EmPe } from './pagina-de-mentira';

interface Rua {
  p: Passeio;
  turno: Turno;
  multidao: Multidao;
  altura(x: number, z: number): number;
}

/** Os clientes em pessoa na calçada da cidade, e o corpo do manobrista onde o roteiro o põe: quem anda até quem, e quanto isso leva. */
export async function genteDoTurno({ p, turno, multidao, altura }: Rua) {
  const modelos = new Map<string, ModeloCarro>();
  for (const { id, ficha } of catalogo) modelos.set(id, (await carregarCarro(id)).criar(ficha));
  const modeloDe = ({ id }: FichaCarro): ModeloCarro => modelos.get(id)!;
  const gente = new Gente(multidao, altura);
  gente.quedas.trocarMundo(p.mundo);
  const elenco = new Elenco(gente);
  const quem = new Manobrista(new Scene(), () => undefined);
  const comPortas = (c: CarroDaRua) => ({ ficha: c.carro.ficha, modelo: modeloDe(c.carro.ficha), foto: () => p.foto(c) });
  const recepcao = new Recepcao(turno, { elenco, manobrista: quem, partida: p, comPortas });
  let [dele, versao]: [CarroDaRua | null, number] = [null, -1];
  let pes = '';
  const reparar = (): void => {
    dele = p.dele;
    versao = p.frota.versao;
    const { ficha } = dele.carro;
    quem.assumir({ partida: p, ficha, modelo: modeloDe(ficha) } as unknown as Bordo, (x, z, r) => multidao.parados(x, z, r, []));
    const parados = p.frota.carros.filter((c) => c !== dele).map(({ objeto }) => noAndar(objeto));
    multidao.trocarEstorvos(new Estorvos([...casa.mapa.fixos.filter((o) => o.nome !== 'laje').map(noAndar), ...parados]));
  };
  /** Um quadro, antes do da rua. O roteiro muda o manobrista de lugar de uma vez, como faz no navegador. */
  const passo = (dt: number, { modo, x, y, z, rumo }: EmPe): void => {
    if (dele !== p.dele || versao !== p.frota.versao) reparar();
    const agora = modo === 'aPe' ? `${x} ${z}` : 'dentro';
    if (agora !== pes) modo === 'aPe' ? quem.porEm(x, z, rumo, y + 1) : quem.sentarJa();
    pes = agora;
    posicionar(modeloDe(p.ficha), p.foto(), 0);
    if (quem.aPe) quem.passo(dt, PARADO, 0, multidao.pessoas);
    multidao.outros = quem.aPe ? [quem.andante] : [];
    elenco.passo(dt);
    gente.atualizar(dt, new Vector3(x, 2, z));
  };
  return { recepcao, passo, destruir: () => (quem.destruir(), gente.destruir()) };
}
