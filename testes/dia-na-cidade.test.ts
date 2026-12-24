import { afterEach, expect, it, vi } from 'vitest';
import type { CarroDaRua } from '../src/fisica/frota';
import { rumoDe } from '../src/fisica/matematica';
import { catalogo } from '../src/garagem/catalogo';
import { Plantao } from '../src/jogo/turno/plantao';
import { turnoDoDia } from '../src/jogo/turno/sorteado';
import { Turno } from '../src/jogo/turno/turno';
import type { Visita } from '../src/jogo/turno/visita';
import { type CarroVisto, carroNaRua } from '../src/pessoas/mente/transito-perto';
import { RuaDoTurno } from '../src/real/mundo-do-turno';
import { lote, restauranteDeVerdade, sitio } from './apoio-lote';
import { cidadeViva } from './apoio-vida';
import { genteDoTurno } from './gente-do-turno';
import { type EmPe, paginaDeMentira } from './pagina-de-mentira';
import { caminhoDo } from './quem-trabalha';

/*
 * Os primeiros dias como quem joga os vê, sem tela: a avenida com o trânsito dela, o restaurante, a física e o roteiro do
 * navegador ao volante. Aqui aparece o que o mapa próprio do turno não mostra: cliente preso na rua, fila no portão, dono
 * plantado na porta, tempo morto.
 */
const { umTurno } = await import(new URL('../ferramentas/roteiros-turno.mjs', import.meta.url).href);
/** Que horas são quando o turno abre, e segundos de rua antes disso, para o trânsito se espalhar. */
const [ABRE, ANTES] = [13 * 60, 10];
/** O maior tempo sem nada para fazer que se aceita, em segundos. */
const SEM_NADA = 60;
/** Com o carro na porta, o maior tempo até o dono pegar a chave, dar a gorjeta e sentar ao volante, em segundos. */
const ACERTA = 45;
/**
 * Para ver outro dia ou outro trânsito: DIAS=3,4 TRANSITO=7 pnpm test testes/dia-na-cidade.test.ts
 * Com os trânsitos 1 e 2 a Fátima para na vaga do fundo no dia 1, e o piloto daqui raspa a parede e um pilar ao tirá-la: falta a ele uma manobra a mais.
 */
const [DIAS, TRANSITO] = [(process.env.DIAS ?? '1,2,3').split(',').map(Number), Number(process.env.TRANSITO ?? 3)];

afterEach(() => vi.unstubAllGlobals());

const visto = (c: CarroDaRua): CarroVisto => carroNaRua(c.carro.ficha, c.objeto.pos, rumoDe(c.objeto.rot), c.carro.velocidade);
const onde = (c: CarroDaRua): string => (({ x, y = 0, z, rumo }) => `${x.toFixed(1)}, ${z.toFixed(1)}, alto ${y.toFixed(1)}, rumo ${((rumo * 180) / Math.PI).toFixed(0)}`)(sitio.poseDe(c));

async function abrir(dia: number) {
  const p = await restauranteDeVerdade();
  const vida = cidadeViva({ x: lote.x, z: lote.z, semente: TRANSITO, minutos: ABRE });
  for (let s = 0; s < ANTES; s += 1 / 60) vida.passo(1 / 60);
  const { transito, convivio, visitas } = vida;
  const rua = new RuaDoTurno(p, (c) => p.escolher(c), () => transito.motoristas.filter((m) => transito.naRua(m)).map((m) => m.pose));
  const turno = new Turno(turnoDoDia(dia, 5), catalogo.map((c) => c.ficha), sitio, p.frota.carros.map((c) => sitio.poseDe(c)));
  const gente = await genteDoTurno({ p, turno, multidao: vida.multidao, altura: (x, z) => vida.cidade.altura(x, z) });
  const plantao = new Plantao(turno, gente.recepcao);
  let acabou = false;
  const nada = () => undefined;
  plantao.plateia = { aoPerguntar: nada, aoAcontecer: nada, aoAcabar: () => void (acabou = true), aoPedir: nada, aoLotar: nada, aoBuzinar: nada, aoGanhar: nada, aoDestravar: nada };
  plantao.abrir(rua);
  /** A rua em volta, que vê o carro dele, os dos clientes e o risco de quem segura a fila. */
  const andar = (dt: number, quem: EmPe): void => {
    const dentro = quem.modo === 'dentro';
    const [x, , z] = dentro ? p.dele.objeto.pos : [quem.x, 0, quem.z];
    gente.passo(dt, quem);
    const { risco } = plantao.fila;
    const outros: CarroVisto[] = p.frota.carros.filter((c) => (c === p.dele ? !dentro : p.frota.andou(c) > 0.3)).map(visto);
    if (risco) outros.push({ forma: { tipo: 'caixa', ...risco }, vx: 0, vz: 0, segura: true });
    convivio.avancar(dt, dentro ? [visto(p.dele)] : [], dentro ? null : { x, z, vx: 0, vz: 0 }, outros);
    visitas.passo(dt, lote.x, lote.z);
    if (transito.entradas.foco) Object.assign(transito.entradas.foco, { x, z });
  };
  return { p, rua, plantao, gente, andar, acabou: () => acabou };
}

it.each(DIAS)('dia %i na cidade: vai até o fim sem encostar em nada e sem mais de um minuto parado', async (dia) => {
  const { p, rua, plantao, gente, andar, acabou } = await abrir(dia);
  const { turno } = plantao;
  /** O que aconteceu, para quem lê o registro de uma falha. */
  const diario: string[] = [];
  const dizer = (oQue: string) => void diario.push(`${Math.round(turno.tempo)} s: ${oQue}`);
  const fases = new Map<Visita, string>();
  const vazios: [desde: number, durou: number][] = [];
  /** Quando o dono e o carro se encontraram, e quanto cada um levou para ir embora. */
  const [encontro, levou] = [new Map<Visita, number>(), new Map<string, number>()];
  let [vazio, toques] = [0, 0];
  const anotar = (dt: number, quem: EmPe): void => {
    andar(dt, quem);
    for (const v of turno.visitas) {
      if (fases.get(v) === v.fase) continue;
      fases.set(v, v.fase);
      dizer(`${v.id} ${v.fase}`);
      if (v.fase === 'acertando') encontro.set(v, turno.tempo);
      if (v.fase === 'foi') levou.set(v.id, Math.round(turno.tempo - encontro.get(v)!));
    }
    if (rua.toques !== toques) {
      toques = rua.toques;
      dizer(`toque ${toques} de ${plantao.de(p.dele)?.id} em ${onde(p.dele)}: ${p.mundo.encostos.map((e) => e.nome).join(', ')}`);
    }
    const ocupado = turno.pedidos.length > 0 || !!turno.atual || !!plantao.pergunta || turno.acabou;
    if (ocupado && vazio > 5) vazios.push([Math.round(turno.tempo - vazio), Math.round(vazio)]);
    vazio = ocupado ? 0 : vazio + dt;
  };
  const { pagina } = paginaDeMentira({
    p, plantao, acabou, aoPassar: anotar, recepcao: gente.recepcao,
    assumir: (c) => (p.escolher(c), p.assumir()),
    caminhoDo: (a, b) => {
      dizer(`pensa em ${b.tipo} ${b.carro.id}, de ${onde(p.dele)}`);
      return caminhoDo(a, b);
    },
  });
  try {
    await umTurno({ pagina, foto: async () => undefined, nome: `dia ${dia}` });
    const pior = Math.max(0, ...vazios.map(([, durou]) => durou));
    console.log(`dia ${dia}: ${Math.round(turno.tempo)} s, R$ ${turno.ganho}, ${toques} toques, sem nada para fazer ${vazios.map(([desde, durou]) => `${durou} s aos ${desde}`).join(', ')}; na porta ${[...levou].map(([quem, s]) => `${quem} ${s} s`).join(', ')}`);
    expect(toques, diario.join('\n')).toBe(0);
    expect(pior, diario.join('\n')).toBeLessThanOrEqual(SEM_NADA);
    expect(Math.max(...levou.values()), diario.join('\n')).toBeLessThanOrEqual(ACERTA);
  } catch (e) {
    console.log(diario.join('\n'));
    throw e;
  } finally {
    gente.destruir();
    p.destruir();
  }
}, 240_000);
