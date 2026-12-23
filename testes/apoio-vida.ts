import { carros } from '../src/carros';
import { sorteio } from '../src/cenario/ruido';
import { catalogo } from '../src/garagem/catalogo';
import { sortearAparencia } from '../src/pessoas/aparencia';
import { Multidao } from '../src/pessoas/mente/multidao';
import type { Pessoa } from '../src/pessoas/mente/pessoa';
import { Estorvos } from '../src/pessoas/mente/plano';
import { ConsultaCidade } from '../src/real/consulta';
import { FROTA_DA_RUA, type Parado, estaNaHora } from '../src/real/parados';
import { Visao } from '../src/real/visao';
import { bairroReal } from '../src/transito/cidade';
import { Convivio } from '../src/transito/convivio';
import type { Motorista } from '../src/transito/motorista';
import { PASSO_RUA, Transito } from '../src/transito/transito';
import { veiculoDe } from '../src/transito/veiculo';
import { Vagas } from '../src/vida/vagas';
import { Visitas } from '../src/vida/visitas';
import { gerar, lerCidade } from './apoio-real';
import { caixa, encostam } from './apoio-transito';

const fichas = new Map([...carros, ...catalogo].map(({ ficha }) => [ficha.id, ficha]));
export const medidas = (id: string) => veiculoDe(fichas.get(id)!);

export interface Onde {
  x: number;
  z: number;
  carros?: number;
  gente?: number;
  visitas?: number;
  semente?: number;
}

/** Os carros parados mudam com o dia: aqui são os das três da tarde. */
const A_TARDE = 15;

/** A vida da cidade em volta de um ponto, sem tela e sem física: a mesma conta do jogo. */
export function cidadeViva({ x, z, carros: quantos = 26, gente = 26, visitas: limite = 8, semente = 1 }: Onde) {
  const [i, j] = [Math.floor(x / 200), Math.floor(z / 200)];
  const dados = lerCidade({ i0: i - 3, i1: i + 3, j0: j - 3, j1: j + 3 });
  const cidade = new ConsultaCidade(dados.indice, dados.relevo, dados.blocos.values());
  const rede = bairroReal(cidade);
  const sorte = sorteio(semente * 97 + 3);
  const transito = new Transito(rede, semente);
  const visao = new Visao((a, b, raio) => cidade.prediosPerto(a, b, raio));
  visao.apontar(x, z, 0, 0.7);
  transito.entradas.escondido = visao.escondido;
  transito.entradas.foco = { x, z, perto: 45, longe: 135 };
  const modelos = FROTA_DA_RUA.filter((f) => fichas.has(f.id));
  for (let n = 0; n < quantos + 12; n++) {
    const { id } = modelos[n % modelos.length]!;
    transito.por(medidas(id)).carro = { ficha: id, cor: '#888888', cara: n % 10 };
  }
  transito.entradas.limite = quantos;
  const multidao = new Multidao(rede.aPe, new Estorvos([]), semente);
  multidao.foco = { x, z, raio: 55 };
  multidao.acompanharFoco(visao.escondido, () => undefined);
  const donos = Array.from({ length: 10 }, (_, k) => multidao.por(sortearAparencia(k * 13 + 5), 1e4, 1e4, 0, false));
  for (let n = 0; n < gente; n++) {
    let l: [number, number, number] | null = null;
    for (let t = 0; t < 30 && !l; t++) l = multidao.arredor!.lugar(multidao.foco, true);
    if (l) multidao.por(sortearAparencia(n * 3 + 2), ...l);
  }
  const convivio = new Convivio(transito, multidao, rede.aPe.travessias);
  const vagas = new Vagas(medidas);
  const visitas = new Visitas(transito, multidao, vagas, donos, sorte);
  visitas.limite = limite;
  visitas.escondido = visao.escondido;
  const doMapa = new Map<number, Parado>();
  for (let b = j - 1; b <= j + 1; b++) {
    for (let a = i - 1; a <= i + 1; a++) {
      if (!dados.blocos.has(`${a}_${b}`)) continue;
      const g = gerar(dados, a, b);
      visitas.portas = [...visitas.portas, ...g.portas];
      for (const p of g.parados) if (estaNaHora(p, A_TARDE)) doMapa.set(p.id, p);
    }
  }
  vagas.mapa = { ha: (id) => doMapa.has(id), levar: () => true, devolver: () => undefined, parado: (id) => doMapa.get(id) ?? null };
  vagas.entradas = visitas.portas.filter((p) => p.aberto);
  vagas.olhar(cidade.vias, x, z);
  transito.espalhar();
  const passo = (dt = PASSO_RUA) => {
    vagas.olhar(cidade.vias, x, z);
    convivio.avancar(dt + 1e-9, [], null);
    visitas.passo(dt, x, z);
  };
  return { cidade, rede, transito, multidao, convivio, vagas, visitas, donos, visao, passo };
}
export type CidadeViva = ReturnType<typeof cidadeViva>;

/** Pares de carros um dentro do outro agora: os da rua entre si, e eles com os que o mapa deixou parados. */
export function sobrepostos({ transito, vagas }: CidadeViva): string[] {
  const naRua = transito.motoristas.filter((m) => transito.naRua(m)).map((m) => ({ m, f: caixa(m) }));
  const saida: string[] = [];
  const nome = (m: Motorista) => `${m.id}${m.naVaga ? ' na vaga' : m.manobra ? ' manobrando' : ''}`;
  const parados = vagas.lista.flatMap((v) => vagas.em(v) ?? []).map((c) => vagas.forma(c));
  naRua.forEach(({ m, f }, k) => {
    for (const o of naRua.slice(k + 1)) if (encostam(f, o.f)) saida.push(`${nome(m)} e ${nome(o.m)} em ${f.x.toFixed(0)},${f.z.toFixed(0)}`);
    for (const p of parados) if (encostam({ ...f, hx: f.hx - 0.03, hz: f.hz - 0.03 }, p)) saida.push(`${nome(m)} e um parado em ${f.x.toFixed(0)},${f.z.toFixed(0)}`);
  });
  return saida;
}

/** Está no asfalto sem ser na faixa, e sem estar ao lado do próprio carro. */
export function noAsfalto({ cidade }: CidadeViva, p: Pessoa): boolean {
  if (p.guia === 'fora' || p.guia === 'carro' || p.naPista || p.caida) return false;
  const aqui = p.trajeto?.trecho(p.s);
  if (aqui?.travessia) return false;
  const r = cidade.ruaPerto(p.x, p.z, (q) => q.tipo !== 'servico');
  return r?.onde === 'pista' && r.via.g - r.distancia > 0.35;
}
