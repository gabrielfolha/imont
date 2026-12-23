import { beforeAll, describe, expect, it } from 'vitest';
import { lumiar4 } from '../src/carros';
import { CAMADA, type Jolt } from '../src/fisica/jolt';
import { rumoDe } from '../src/fisica/matematica';
import { Mundo } from '../src/fisica/mundo';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { ChaoEmBlocos } from '../src/real/chao-blocos';
import { ConsultaCidade } from '../src/real/consulta';
import { tecerCruzamento } from '../src/real/cruzamentos';
import type { Cruzamento, Estacao, PecaVia } from '../src/real/formato';
import { FISICA, type Malha, Tecelao } from '../src/real/malha';
import { VAGA, ateOndeVai, carrosParados, ladosCheios, noCentro, paraNaRua } from '../src/real/parados';
import { Passeio } from '../src/real/passeio';
import { tecerVia } from '../src/real/vias';
import { jolt } from './apoio';
import { gerar, lerCidade } from './apoio-real';

const cidade = lerCidade();
const consulta = new ConsultaCidade(cidade.indice, cidade.relevo, cidade.blocos.values());
const gerados = cidade.indice.blocos.map((k) => {
  const [i, j] = k.split('_').map(Number) as [number, number];
  return gerar(cidade, i, j);
});
const chaoDe = (malhas: readonly Malha[]) => malhas.filter((m) => FISICA[m.nome] === 'chao');

let J: Jolt;
beforeAll(async () => void (J = await jolt()));

/** Altura do triângulo mais alto da malha em (x, z): é o que a tela desenha. */
function alturaNaVista(malhas: readonly Malha[], x: number, z: number): number | null {
  let alto: number | null = null;
  for (const m of malhas) {
    const p = m.posicoes;
    for (let t = 0; t < m.indices.length; t += 3) {
      const [a, b, c] = [m.indices[t]! * 3, m.indices[t + 1]! * 3, m.indices[t + 2]! * 3];
      const [ax, az, bx, bz, cx, cz] = [p[a]!, p[a + 2]!, p[b]!, p[b + 2]!, p[c]!, p[c + 2]!];
      if (x < Math.min(ax, bx, cx) || x > Math.max(ax, bx, cx) || z < Math.min(az, bz, cz) || z > Math.max(az, bz, cz)) continue;
      const det = (bz - cz) * (ax - cx) + (cx - bx) * (az - cz);
      if (Math.abs(det) < 1e-12) continue;
      const u = ((bz - cz) * (x - cx) + (cx - bx) * (z - cz)) / det;
      const v = ((cz - az) * (x - cx) + (ax - cx) * (z - cz)) / det;
      if (u < 0 || v < 0 || u + v > 1) continue;
      const y = u * p[a + 1]! + v * p[b + 1]! + (1 - u - v) * p[c + 1]!;
      if (alto === null || y > alto) alto = y;
    }
  }
  return alto;
}

describe('cidade real: a vista e a física são o mesmo chão', () => {
  it('altura desenhada igual à do Jolt e à que os pneus sentem', () => {
    const bloco = gerados.find((g) => g.i === -1 && g.j === 0)!;
    const chao = chaoDe(bloco.malhas);
    const mundo = new Mundo(J, [], []);
    const pneus = new ChaoEmBlocos();
    pneus.por('b', chao, bloco.x0, bloco.z0);
    for (const m of chao) mundo.porMalha(m.posicoes, m.indices, [bloco.x0, 0, bloco.z0], CAMADA.chao, 0.6);
    let [pior, piorPneu, medidos] = [0, 0, 0];
    for (let k = 0; k < 400; k++) {
      // pontos espalhados pelo bloco, sempre os mesmos
      const [lx, lz] = [((k * 37.31) % 196) + 2, ((k * 91.73) % 196) + 2];
      const vista = alturaNaVista(chao, lx, lz);
      if (vista === null) continue;
      const fisica = mundo.alturaAbaixo(bloco.x0 + lx, vista + 20, bloco.z0 + lz, 60);
      expect(fisica).not.toBeNull();
      pior = Math.max(pior, Math.abs(fisica! - vista));
      // um pneu de 30 cm de raio pousado 1 cm para dentro do chão tem de sentir chão ali
      const toques = pneus.contatos({ raio: 0.3, meiaLargura: 0.09 }, [bloco.x0 + lx, vista + 0.29, bloco.z0 + lz], [1, 0, 0]);
      if (toques.length > 0) piorPneu = Math.max(piorPneu, Math.abs(Math.max(...toques.map((t) => t.onde[1])) - vista));
      expect(toques.length).toBeGreaterThan(0);
      medidos++;
    }
    console.log(`vista x Jolt: ${medidos} pontos, maior diferença ${(pior * 1000).toFixed(3)} mm; ponto de apoio do pneu a até ${(piorPneu * 1000).toFixed(1)} mm da vista`);
    expect(medidos).toBeGreaterThan(300);
    expect(pior).toBeLessThan(0.001);
    mundo.destruir();
  });

  it('a consulta de altura bate com a malha em cima do asfalto', () => {
    const erros: number[] = [];
    for (const g of gerados) {
      const asfalto = g.malhas.filter((m) => m.nome === 'asfalto');
      for (const v of cidade.blocos.get(`${g.i}_${g.j}`)!.vias.slice(0, 6)) {
        const e = v.estacoes[v.estacoes.length >> 1]!;
        for (const fora of [-1.2, 0.3, 1.5]) {
          const [x, z] = [e.x + Math.cos(e.rumo) * fora, e.z - Math.sin(e.rumo) * fora];
          const vista = alturaNaVista(asfalto, x - g.x0, z - g.z0);
          if (vista === null) continue;
          erros.push(Math.abs(consulta.altura(x, z) - vista));
        }
      }
    }
    erros.sort((a, b) => a - b);
    const [quase, pior] = [erros[Math.floor(erros.length * 0.9)]!, erros.at(-1)!];
    console.log(`consulta x malha: ${erros.length} pontos, 90% a menos de ${(quase * 1000).toFixed(1)} mm, pior ${(pior * 1000).toFixed(1)} mm`);
    expect(erros.length).toBeGreaterThan(60);
    // a consulta é a conta exata; a malha é ela em facetas, e dentro de um buraco ou remendo as duas se afastam alguns centímetros
    expect(quase).toBeLessThan(0.01);
    expect(pior).toBeLessThan(0.08);
  });
});

describe('cidade real: emendas da pista', () => {
  type Elemento = { via?: PecaVia; cruzamento?: Cruzamento; pontos: Float32Array[] };
  const elementos: Elemento[] = [];
  for (const b of cidade.blocos.values()) {
    const tecer = (f: (t: Tecelao) => void) => {
      const t = new Tecelao();
      f(t);
      return chaoDe(t.malhas()).map((m) => m.posicoes);
    };
    for (const via of b.vias) elementos.push({ via, pontos: tecer((t) => tecerVia(t, via)) });
    for (const cruzamento of b.cruzamentos) elementos.push({ cruzamento, pontos: tecer((t) => tecerCruzamento(t, cruzamento)) });
  }

  it('nenhuma emenda entre peças de rua e cruzamentos passa de 5 mm', () => {
    // todos os vértices de chão, por célula de 5 cm, com o dono
    const grade = new Map<string, { x: number; y: number; z: number; dono: number }[]>();
    const celula = (v: number) => Math.floor(v / 0.05);
    elementos.forEach((e, dono) => {
      for (const p of e.pontos) {
        for (let k = 0; k < p.length; k += 3) {
          const chave = `${celula(p[k]!)},${celula(p[k + 2]!)}`;
          const l = grade.get(chave);
          const ponto = { x: p[k]!, y: p[k + 1]!, z: p[k + 2]!, dono };
          if (l) l.push(ponto);
          else grade.set(chave, [ponto]);
        }
      }
    });
    const vizinho = (x: number, y: number, z: number, dono: number): number => {
      let menor = Infinity;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) for (const q of grade.get(`${celula(x) + i},${celula(z) + j}`) ?? []) if (q.dono !== dono) menor = Math.min(menor, Math.hypot(q.x - x, q.y - y, q.z - z));
      return menor;
    };
    // as pontas que dão em outra peça ou num cruzamento: alguém mais usa a mesma estação
    const usos = new Map<string, number>();
    const nome = (x: number, z: number) => `${Math.round(x * 100)},${Math.round(z * 100)}`;
    for (const e of elementos) {
      const pontas = e.via ? [e.via.estacoes[0]!, e.via.estacoes.at(-1)!] : e.cruzamento!.bracos.map((b) => b.estacao);
      for (const p of pontas) usos.set(nome(p.x, p.z), (usos.get(nome(p.x, p.z)) ?? 0) + 1);
    }
    let [maior, emendas, vertices, abertas] = [0, 0, 0, 0];
    let pior = '';
    elementos.forEach((e, dono) => {
      if (!e.via) return;
      for (const ponta of [e.via.estacoes[0]!, e.via.estacoes.at(-1)!]) {
        if (usos.get(nome(ponta.x, ponta.z)) === 1) {
          abertas++;
          continue;
        }
        emendas++;
        const [dx, dz] = [Math.sin(ponta.rumo), Math.cos(ponta.rumo)];
        for (const p of e.pontos) {
          for (let k = 0; k < p.length; k += 3) {
            // vértices no corte transversal da ponta
            if (Math.abs((p[k]! - ponta.x) * dx + (p[k + 2]! - ponta.z) * dz) > 0.0015 || Math.hypot(p[k]! - ponta.x, p[k + 2]! - ponta.z) > 12) continue;
            const vao = vizinho(p[k]!, p[k + 1]!, p[k + 2]!, dono);
            if (vao > maior) pior = `${e.via.nome} (${e.via.tipo}, g ${e.via.g}, calçadas ${e.via.calcada.join(' e ')}) em ${p[k]!.toFixed(2)}, ${p[k + 2]!.toFixed(2)}, altura ${(p[k + 1]! - ponta.y).toFixed(3)} acima do eixo, a ${Math.hypot(p[k]! - ponta.x, p[k + 2]! - ponta.z).toFixed(3)} m dele; ponta ${e.via.pontas[ponta === e.via.estacoes[0] ? 0 : 1].cruzamento ? 'em cruzamento' : 'entre peças'}`;
            maior = Math.max(maior, vao);
            vertices++;
          }
        }
      }
    });
    console.log(`emendas: ${emendas} conferidas (${vertices} vértices), maior vão ${(maior * 1000).toFixed(3)} mm; ${abertas} pontas dão na beira da área gravada; pior: ${pior}`);
    expect(emendas).toBeGreaterThan(200);
    expect(maior).toBeLessThan(0.005);
  });

  it('dentro de cada peça não há fresta: toda aresta solta está na borda', () => {
    let soltas = 0;
    for (const b of cidade.blocos.values()) {
      for (const via of b.vias) {
        const t = new Tecelao();
        tecerVia(t, via);
        const malhas = t.malhas().filter((m) => FISICA[m.nome] === 'chao' || m.nome === 'saia');
        const arestas = new Map<string, number>();
        const id = (m: Malha, i: number) => `${Math.round(m.posicoes[i * 3]! * 2e4)},${Math.round(m.posicoes[i * 3 + 1]! * 2e4)},${Math.round(m.posicoes[i * 3 + 2]! * 2e4)}`;
        const onde = new Map<string, [number, number, number]>();
        for (const m of malhas) {
          for (let k = 0; k < m.indices.length; k += 3) {
            for (let a = 0; a < 3; a++) {
              const [p, q] = [id(m, m.indices[k + a]!), id(m, m.indices[k + ((a + 1) % 3)]!)];
              const chave = p < q ? `${p}|${q}` : `${q}|${p}`;
              arestas.set(chave, (arestas.get(chave) ?? 0) + 1);
              const i = m.indices[k + a]!;
              onde.set(p, [m.posicoes[i * 3]!, m.posicoes[i * 3 + 1]!, m.posicoes[i * 3 + 2]!]);
            }
          }
        }
        const [ini, fim] = [via.estacoes[0]!, via.estacoes.at(-1)!];
        const naPonta = (p: [number, number, number]) => [ini, fim].some((e) => Math.abs((p[0] - e.x) * Math.sin(e.rumo) + (p[2] - e.z) * Math.cos(e.rumo)) < 0.002);
        // o pé da saia fica mais de 80 cm abaixo do eixo
        const noPe = (p: [number, number, number]) => p[1] < Math.min(...via.estacoes.map((e) => e.y)) - 0.8 || via.estacoes.some((e) => Math.hypot(p[0] - e.x, p[2] - e.z) < 30 && p[1] < e.y - 0.8);
        for (const [chave, n] of arestas) {
          if (n !== 1) continue;
          const [p, q] = chave.split('|').map((k) => onde.get(k)!) as [[number, number, number], [number, number, number]];
          if ((naPonta(p) && naPonta(q)) || (noPe(p) && noPe(q))) continue;
          soltas++;
        }
      }
    }
    expect(soltas).toBe(0);
  });
});

describe('cidade real: relevo e sentido das ruas', () => {
  it('a inclinação das ruas acompanha a altitude do relevo', () => {
    let [maior, soma, n, pior] = [0, 0, 0, 0];
    let [baixo, alto] = [Infinity, -Infinity];
    for (const v of consulta.vias) {
      v.estacoes.forEach((e, k) => {
        const erro = Math.abs(e.y - cidade.relevo.altura(e.x, e.z));
        soma += erro;
        pior = Math.max(pior, erro);
        n++;
        baixo = Math.min(baixo, e.y + consulta.altitude0);
        alto = Math.max(alto, e.y + consulta.altitude0);
        if (k > 0) maior = Math.max(maior, Math.abs(e.y - v.estacoes[k - 1]!.y) / (e.s - v.estacoes[k - 1]!.s));
      });
    }
    // de cruzamento a cruzamento, a subida da rua é a subida do morro
    let desvio = 0;
    const cs = consulta.cruzamentos;
    for (let a = 0; a < cs.length; a += 3) {
      for (let b = a + 1; b < cs.length; b += 5) {
        const [p, q] = [cs[a]!, cs[b]!];
        if (Math.hypot(p.x - q.x, p.z - q.z) < 150) continue;
        desvio = Math.max(desvio, Math.abs(p.y - q.y - (cidade.relevo.altura(p.x, p.z) - cidade.relevo.altura(q.x, q.z))));
      }
    }
    console.log(`ruas de ${baixo.toFixed(0)} a ${alto.toFixed(0)} m de altitude; rampa máxima ${(maior * 100).toFixed(1)}%; rua x relevo: média ${(soma / n).toFixed(2)} m, pior ${pior.toFixed(2)} m; desnível entre cruzamentos a até ${desvio.toFixed(2)} m do relevo`);
    // a área das fontes vai de 737 a 876 m nas ruas
    expect(baixo).toBeGreaterThan(730);
    expect(alto).toBeLessThan(880);
    expect(alto - baixo).toBeGreaterThan(20);
    expect(maior).toBeLessThan(0.25);
    expect(soma / n).toBeLessThan(1);
    // alisar ao longo do eixo afasta a rua do relevo em até uns 3 m nos pontos piores
    expect(pior).toBeLessThan(5);
    expect(desvio).toBeLessThan(5);
  });

  // conferido no OpenStreetMap em 23/12/2026: rumo em que se anda (0 = sul, positivo vira para leste)
  it.each([
    ['Rua Tamoio', -2.65], ['Avenida Brasil', -2.65], ['Rua Araribóia', 1.45], ['Rua Itabira', 2.05], ['Rua Paraná', 0.5],
  ])('%s é mão única no sentido certo', (nome, rumo) => {
    const pecas = consulta.vias.filter((v) => v.nome === nome);
    expect(pecas.length).toBeGreaterThan(0);
    for (const v of pecas) {
      expect(v.maoUnica).toBe(true);
      const [a, b] = [v.estacoes[0]!, v.estacoes.at(-1)!];
      const d = Math.atan2(b.x - a.x, b.z - a.z) - rumo;
      expect(Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))).toBeLessThan(0.45);
      // e é o que a consulta responde a quem pergunta no meio da pista
      const m = v.estacoes[v.estacoes.length >> 1]!;
      const s = consulta.sentidoEm(m.x, m.z)! - rumo;
      expect(Math.abs(Math.atan2(Math.sin(s), Math.cos(s)))).toBeLessThan(0.45);
    }
  });

  it('rua de mão dupla continua de mão dupla', () => {
    const pecas = consulta.vias.filter((v) => v.nome === 'Rua Antônio Camozato');
    expect(pecas.length).toBeGreaterThan(0);
    for (const v of pecas) expect(v.maoUnica).toBe(false);
  });
});

describe('cidade real: dirigindo', () => {
  it('o carro atravessa cinco cruzamentos seguidos sem tranco', () => {
    // segue sempre em frente, pela mão certa, a partir de uma peça; a rota é a que cruza mais esquinas
    const seguir = (comeco: PecaVia, sentido: boolean): { rota: [number, number][]; cruzados: Cruzamento[]; valetas: number } => {
      let valetas = 0;
      const rota: [number, number][] = [];
      const cruzados: Cruzamento[] = [];
      let via: PecaVia = comeco;
      let frente = sentido;
      for (let guarda = 0; guarda < 60 && cruzados.length < 6; guarda++) {
        valetas += via.defeitos.filter((d) => d.tipo === 'valeta' || d.tipo === 'lombada').length;
        const es: Estacao[] = frente ? via.estacoes : [...via.estacoes].reverse();
        for (const e of es) {
          // meia faixa para a direita de quem anda
          const lado = frente ? -1 : 1;
          const fora = via.maoUnica ? 0 : 1.6;
          rota.push([e.x + Math.cos(e.rumo) * fora * lado, e.z - Math.sin(e.rumo) * fora * lado]);
        }
        const ponta = es.at(-1)!;
        const igual = (p: { x: number; z: number }): boolean => Math.abs(p.x - ponta.x) < 0.005 && Math.abs(p.z - ponta.z) < 0.005;
        const continua = consulta.vias.find((v) => v !== via && v.trecho === via.trecho && (igual(v.estacoes[0]!) || igual(v.estacoes.at(-1)!)));
        if (continua) {
          frente = igual(continua.estacoes[0]!);
          via = continua;
          continue;
        }
        const c = consulta.cruzamentos.find((q) => q.bracos.some((b) => igual(b.estacao)));
        if (!c) break;
        const rumo = Math.atan2(rota.at(-1)![0] - rota.at(-3)![0], rota.at(-1)![1] - rota.at(-3)![1]);
        // o braço mais em frente
        const saida = c.bracos.filter((b) => !igual(b.estacao)).map((b) => ({ b, d: Math.abs(Math.atan2(Math.sin(Math.atan2(b.estacao.x - c.x, b.estacao.z - c.z) - rumo), Math.cos(Math.atan2(b.estacao.x - c.x, b.estacao.z - c.z) - rumo))) })).sort((p, q) => p.d - q.d)[0];
        if (!saida || saida.d > 0.5) break;
        const proxima = consulta.vias.find((v) => [v.estacoes[0]!, v.estacoes.at(-1)!].some((e) => Math.abs(e.x - saida.b.estacao.x) < 0.005 && Math.abs(e.z - saida.b.estacao.z) < 0.005));
        if (!proxima) break;
        cruzados.push(c);
        frente = Math.abs(proxima.estacoes[0]!.x - saida.b.estacao.x) < 0.005 && Math.abs(proxima.estacoes[0]!.z - saida.b.estacao.z) < 0.005;
        via = proxima;
      }
      return { rota, cruzados, valetas };
    };
    // valeta e lombada sacodem de propósito: aqui interessa a esquina em si, então a rota escolhida não passa por nenhuma
    let melhor: ReturnType<typeof seguir> | null = null;
    for (const v of consulta.vias) {
      if (v.tipo === 'servico' || !v.pontas[0].cruzamento) continue;
      const r = seguir(v, true);
      if (r.valetas === 0 && r.cruzados.length > (melhor?.cruzados.length ?? 0)) melhor = r;
      if (r.cruzados.length >= 6 && r.valetas === 0) break;
    }
    expect(melhor).not.toBeNull();
    const { rota, cruzados } = melhor!;
    expect(cruzados.length).toBeGreaterThanOrEqual(5);

    const passeio = new Passeio(J, lumiar4, { ...AJUSTES_PADRAO }, 'automatico');
    const pneus = new ChaoEmBlocos();
    passeio.mundo.chao = pneus;
    // asfalto liso: aqui se mede a malha, não a tremida do piso
    passeio.carro.pisoEm = () => 'asfalto';
    for (const g of gerados) {
      const chao = chaoDe(g.malhas);
      pneus.por(`${g.i}_${g.j}`, chao, g.x0, g.z0);
      for (const m of chao) passeio.mundo.porMalha(m.posicoes, m.indices, [g.x0, 0, g.z0], CAMADA.chao, 0.6);
    }
    const [x0, z0] = rota[2]!;
    expect(passeio.colocar(x0, z0, Math.atan2(rota[4]![0] - x0, rota[4]![1] - z0))).toBe(true);
    const parado = { frente: 0, tras: 0, volante: 0, freioMao: 1, analogico: true, meioPe: false };
    for (let k = 0; k < 240; k++) passeio.passo(parado);

    let alvo = 3;
    let [vy, yAntes] = [0, passeio.foto().pos[1]];
    const janela: number[] = [];
    let [tranco, trancoFora, passados, menorV] = [0, 0, new Set<Cruzamento>(), Infinity];
    let [vAntes, freada] = [0, 0];
    for (let passo = 0; passo < 240 * 120 && passados.size < 5; passo++) {
      const f = passeio.foto();
      const [x, , z] = f.pos;
      while (alvo < rota.length - 1 && Math.hypot(rota[alvo]![0] - x, rota[alvo]![1] - z) < 7) alvo++;
      const erro = Math.atan2(rota[alvo]![0] - x, rota[alvo]![1] - z) - rumoDe(f.rot);
      const v = passeio.carro.velocidade;
      passeio.passo({ frente: v < 8 ? 0.5 : 0, tras: v > 9.5 ? 0.2 : 0, volante: Math.max(-1, Math.min(1, Math.atan2(Math.sin(erro), Math.cos(erro)) * 2.2)), freioMao: 0, analogico: true, meioPe: false });
      const y = passeio.foto().pos[1];
      const novo = (y - yAntes) * 240;
      // aceleração vertical, média de 50 ms: é o que o corpo sente como tranco
      janela.push((novo - vy) * 240);
      if (janela.length > 12) janela.shift();
      [vy, yAntes] = [novo, y];
      const a = Math.abs(janela.reduce((s, q) => s + q, 0) / janela.length);
      const perto = cruzados.find((c) => Math.hypot(c.x - x, c.z - z) < 16);
      if (passo > 480) {
        if (perto) {
          tranco = Math.max(tranco, a);
          // tranco para a frente: perda brusca de velocidade sem frear
          freada = Math.max(freada, (vAntes - v) * 240);
          menorV = Math.min(menorV, v);
        } else trancoFora = Math.max(trancoFora, a);
      }
      vAntes = v;
      if (perto && Math.hypot(perto.x - x, perto.z - z) < 3) passados.add(perto);
    }
    console.log(`cruzamentos atravessados: ${passados.size}; aceleração vertical máxima neles ${tranco.toFixed(2)} m/s² (fora deles ${trancoFora.toFixed(2)}); maior perda de velocidade ${freada.toFixed(2)} m/s²; velocidade mínima ${(menorV * 3.6).toFixed(0)} km/h`);
    expect(passados.size).toBe(5);
    expect(tranco).toBeLessThan(2.5);
    expect(menorV).toBeGreaterThan(5);
    passeio.destruir();
  }, 60_000);
});

describe('cidade real: carros estacionados', () => {
  // quem para e a que horas, o vão e o jeito de cada um estão em guia-irregular.test.ts
  it('ficam junto à guia, longe de esquina e da garagem dos outros, sem fechar a rua e sempre nos mesmos lugares', () => {
    let total = 0;
    const [centro, bairro] = [{ n: 0, cabem: 0 }, { n: 0, cabem: 0 }];
    /** Do meio da rua ao meio do carro, contado da guia: na rua, com duas rodas na calçada, inteiro nela, e na frente do portão. */
    const faixa = { guia: [-1.65, -0.75], meio: [-0.6, 0.1], calcada: [0.85, 3], portao: [-0.6, 0.35], garagem: [0, 0] } as const;
    for (const via of consulta.vias) {
      const carros = carrosParados(via);
      expect(carrosParados(via)).toEqual(carros);
      const lados = ladosCheios(via);
      const onde = noCentro(via) ? centro : bairro;
      if (paraNaRua(via)) {
        onde.n += carros.length;
        onde.cabem += (Math.max(0, via.estacoes.at(-1)!.s - via.estacoes[0]!.s) / VAGA.comprimento) * lados.length;
      }
      total += carros.length;
      // o que sobra de pista com as filas de carro parado dá para passar, por mais torto que o pior deles esteja
      if (carros.length > 0) expect(via.g * 2 - lados.length * ateOndeVai(via)).toBeGreaterThanOrEqual(2.7 - 1e-9);
      carros.forEach((c, k) => {
        const r = consulta.ruaPerto(c.x, c.z, (v) => v === via)!;
        const [de, ate] = faixa[c.jeito];
        expect(r.distancia - via.g, c.jeito).toBeGreaterThan(de);
        expect(r.distancia - via.g, c.jeito).toBeLessThan(ate);
        // 5 m de esquina, contados do para-choque do menor deles
        if (via.pontas[0].cruzamento) expect(r.s - via.estacoes[0]!.s).toBeGreaterThan(5 + 1.6);
        if (via.pontas[1].cruzamento) expect(via.estacoes.at(-1)!.s - r.s).toBeGreaterThan(5 + 1.6);
        // no portão só para o dono da casa
        if (c.jeito !== 'portao') for (const g of via.rebaixos) if (g.lado === r.lado) expect(Math.abs(g.s - r.s)).toBeGreaterThan(g.largura / 2 + 1.7);
        // onde duas ruas se encostam a consulta pode responder pela outra; vale a conferência quando responde por esta
        if (c.jeito === 'guia' && consulta.ruaPerto(c.x, c.z)!.via === via) expect(Math.abs(c.y - consulta.altura(c.x, c.z))).toBeLessThan(0.03);
        for (const o of carros.slice(k + 1)) expect(Math.hypot(o.x - c.x, o.z - c.z)).toBeGreaterThan(1.9);
      });
    }
    console.log(`carros parados: ${total} em ${consulta.vias.length} peças de rua; ocupação do centro ${((centro.n / centro.cabem) * 100).toFixed(0)}% e fora dele ${((bairro.n / bairro.cabem) * 100).toFixed(0)}% das vagas brutas (antes de tirar esquina e garagem)`);
    expect(total).toBeGreaterThan(150);
  });
});
