import { type BufferAttribute, type Material, type Mesh, MeshStandardMaterial } from 'three';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { hatch91, lumiar4 } from '../src/carros';
import type { Fatia, MateriaisMalha, Peca } from '../src/cenario/malha';
import { CLASSES } from '../src/cenario/camadas';
import { extrair } from '../src/cenario/quebra/fatias';
import type { CarroDaRua } from '../src/fisica/frota';
import type { Jolt } from '../src/fisica/jolt';
import { type V3, cruz, deEixos, unitario, vezes } from '../src/fisica/matematica';
import { AJUSTES_PADRAO } from '../src/jogo/ajustes';
import { foiAbaixo } from '../src/quebra/quebra';
import type { Objeto } from '../src/mapa/objetos';
import type { MateriaisColados } from '../src/marcos';
import { Cidade } from '../src/real/cidade';
import type { Bloco } from '../src/real/formato';
import type { Gerador } from '../src/real/gerador';
import { detalharBloco, gerarBloco } from '../src/real/gerar';
import type { NomeMalha } from '../src/real/malha';
import { ConsultaCidade } from '../src/real/consulta';
import { Passeio } from '../src/real/passeio';
import { RuaQueQuebra } from '../src/real/rua-que-quebra';
import { bairroReal } from '../src/transito/cidade';
import { PontosNaRua } from '../src/transito/ponto3d';
import { NADA, jolt } from './apoio';
import { lerCidade } from './apoio-real';

const falso = new MeshStandardMaterial();
const unicos = Object.fromEntries(CLASSES.map((c) => [c, falso])) as unknown as MateriaisMalha;
const qualquer = new Proxy({}, { get: () => falso }) as Record<NomeMalha, Material> & MateriaisColados;

function telaFalsa(): void {
  const contexto: unknown = new Proxy({}, {
    get: (_, nome) => (nome === 'canvas' ? { width: 64, height: 64 } : nome === 'measureText' ? () => ({ width: 10 }) : () => contexto),
    set: () => true,
  });
  Object.assign(globalThis, { document: { createElement: () => ({ width: 0, height: 0, getContext: () => contexto }) } });
}

interface Coisa {
  chave: string;
  peca: Peca;
  objetos: Objeto[];
  dentro: boolean;
  trechos: { longe: Fatia[]; perto: Fatia[] };
}
const LADO = 200;
/** O bloco em que se anda: no meio do recorte, com rua, árvore e poste de sobra. */
const [BI, BJ] = [-1, 0];
const [X, Z] = [(BI + 0.5) * LADO, (BJ + 0.5) * LADO];

describe('o que se derruba nas ruas da cidade', () => {
  let J: Jolt;
  let p: Passeio;
  let cidade: Cidade;
  let rua: RuaQueQuebra;
  const custo = { entrou: 0, desenhou: 0, seguir: 0, atualizar: 0 };

  /** As coisas do bloco de teste, como estão agora. */
  const coisas = (bloco = `${BI}_${BJ}`) => (rua as unknown as { pedacos: Map<string, { coisas: Coisa[] }> }).pedacos.get(bloco)?.coisas ?? [];
  const muros = (bloco = `${BI}_${BJ}`) => (rua as unknown as { pedacos: Map<string, { muros: Coisa[] }> }).pedacos.get(bloco)?.muros ?? [];
  const pronto = () => coisas().some((c) => c.trechos.perto.length > 0);
  const respirar = () => new Promise((ok) => setTimeout(ok, 0));

  /** A placa de vídeo recebeu tudo: os números saem da memória como no jogo. */
  const mandarParaAPlaca = () => cidade.grupo.traverse((o) => {
    const g = (o as Mesh).geometry;
    for (const a of g ? [...Object.values(g.attributes), g.index] : []) if ((a as BufferAttribute | null)?.array) (a as BufferAttribute).onUploadCallback();
  });

  const irPara = async (x: number, z: number, ate: () => boolean) => {
    for (let k = 0; k < 4000 && !ate(); k++) {
      cidade.atualizar(x, z);
      await respirar();
    }
    expect(ate()).toBe(true);
  };

  beforeAll(async () => {
    telaFalsa();
    J = await jolt();
    const c = lerCidade();
    const vizinhos = (i: number, j: number): Bloco[] => [-1, 0, 1].flatMap((b) => [-1, 0, 1].flatMap((a) => c.blocos.get(`${i + a}_${j + b}`) ?? []));
    const lotes = Object.values(c.indice.lotes ?? {});
    const gerador = {
      gerar: async (i: number, j: number) => ({ ...gerarBloco(i, j, LADO, vizinhos(i, j), c.relevo.altura, lotes), planta: null, ms: 0 }),
      detalhar: async (i: number, j: number) => ({ ...detalharBloco(i, j, LADO, vizinhos(i, j), c.relevo.altura, lotes), ms: 0 }),
    } as unknown as Gerador;
    expect(c.indice.lado).toBe(LADO);
    p = new Passeio(J, lumiar4, { ...AJUSTES_PADRAO }, 'automatico');
    cidade = new Cidade(c.indice, gerador, qualquer, unicos, qualquer, p.mundo);
    rua = cidade.soltas = new RuaQueQuebra(p.mundo, p.quebra, unicos);
    for (const nome of ['entrou', 'desenhou', 'seguir', 'atualizar'] as const) {
      const de = (rua[nome] as (...a: unknown[]) => void).bind(rua);
      (rua as unknown as Record<string, unknown>)[nome] = (...a: unknown[]) => {
        const antes = performance.now();
        de(...a);
        custo[nome] = Math.max(custo[nome], performance.now() - antes);
      };
    }
    rua.ensaiar(true);
    rua.ensaiar(false);
    await cidade.esperar(X, Z);
    await irPara(X, Z, pronto);
    mandarParaAPlaca();
    p.colocar(X, Z, 0);
  }, 120_000);
  afterAll(() => p.destruir());

  /** De que lado, ao longo da rua, um carro chega na coisa sem nada no caminho; nulo se dos dois há. */
  const ladoLivre = ({ peca: { x, z, dx, dz } }: Coisa): 1 | -1 | null => {
    const y = p.mundo.alturaAbaixo(x, 600, z, 800);
    if (y === null) return null;
    const livre = (s: number) => [-1.2, -0.3, 0.6].every((u) => p.mundo.livre([x - dz * -s * 0.6 + dx * u, y + 0.7, z + dx * -s * 0.6 + dz * u], [dz * s, 0, -dx * s], 6, new Set()) > 5.9);
    return livre(1) ? 1 : livre(-1) ? -1 : null;
  };
  const nosNoveBlocos = () => [...Array(3).keys()].flatMap((i) => [...Array(3).keys()].flatMap((j) => coisas(`${BI - 1 + i}_${BJ - 1 + j}`)));
  const alturaEm = (x: number, z: number) => p.mundo.alturaAbaixo(x, 600, z, 800) ?? NaN;
  /**
   * O que atrapalha, nos 6 m antes da coisa, quem chega nela pelo lado `s`; nulo se nada. O poste leva quase toda a força
   * do carro: uma guia atravessada, um canto de mureta ou o tronco que outro teste derrubou decidem se ele cai.
   */
  const estorvo = ({ peca: { x, z, dx, dz } }: Coisa, s: number): string | null => {
    const [ax, az] = [-dz * s, dx * s];
    const chao = (u: number, m: number): V3 => {
      const [px, pz] = [x - ax * m + dx * u, z - az * m + dz * u];
      return [px, alturaEm(px, pz), pz];
    };
    // por onde vão as rodas de um lado e as do outro
    for (const u of [-1.05, 0.45]) {
      const [de, ate] = [chao(u, 0.6), chao(u, 6.6)];
      if (!(Math.abs(ate[1] - de[1]) < 6 * 0.25)) return `sem chão ou íngreme: ${(((de[1] - ate[1]) / 6) * 100).toFixed(0)}%`;
      for (let m = 0.9; m < 6.5; m += 0.3) {
        const degrau = chao(u, m)[1] - (de[1] + ((ate[1] - de[1]) * (m - 0.6)) / 6);
        if (!(Math.abs(degrau) < 0.1)) return `degrau de ${(degrau * 100).toFixed(0)} cm a ${m.toFixed(1)} m`;
      }
    }
    for (let u = -1.2; u < 0.61; u += 0.15) for (const h of [0.35, 0.8]) {
      const [de, ate] = [chao(u, 0.6), chao(u, 6.6)];
      const l = Math.hypot(6, ate[1] - de[1]);
      const reta = p.mundo.livre([de[0], de[1] + h, de[2]], [(ate[0] - de[0]) / l, (ate[1] - de[1]) / l, (ate[2] - de[2]) / l], l, new Set());
      if (reta < l - 0.05) return `obstáculo a ${(reta + 0.6).toFixed(1)} m, ${h} m do chão`;
    }
    // o tronco de uma muda tem 3 cm e passa entre um raio e outro
    const antes = nosNoveBlocos().find(({ peca: o }) => {
      const [longe, u] = [(x - o.x) * ax + (z - o.z) * az, (o.x - x) * dx + (o.z - z) * dz];
      return longe > 0.1 && longe < 6.6 && u > -1.5 && u < 0.9;
    });
    if (antes) return `${antes.peca.nome} antes dela`;
    // o que já caiu não aparece para `livre`; a árvore deitada tem uns 6 m
    const caido = [...p.quebra.mexidos.values()].find((m) => m.solto && Math.hypot(m.agora.pos[0] - x + ax * 3.3, m.agora.pos[2] - z + az * 3.3) < 10);
    return caido ? `${caido.objeto.nome} no chão` : null;
  };
  /** Joga um carro numa coisa, vindo ao longo da rua pelo lado `s`, assentado na ladeira e com duas rodas na calçada. */
  const lancar = (quem: CarroDaRua, c: Coisa, kmh: number, s: number = ladoLivre(c)!) => {
    const { x, z, dx, dz } = c.peca;
    const [ax, az] = [-dz * s, dx * s];
    const [cx, cz] = [x - ax * 3.6 - dx * 0.3, z - az * 3.6 - dz * 0.3];
    const [tras, frente] = [-1.3, 1.3].map((m) => alturaEm(cx + ax * m, cz + az * m)) as [number, number];
    const rumo = unitario([ax, (frente - tras) / 2.6, az]);
    const esquerda = unitario(cruz([0, 1, 0], rumo));
    const { carro } = quem;
    carro.colocar([cx, (frente + tras) / 2 + 0.1, cz], deEixos(esquerda, cruz(rumo, esquerda), rumo));
    const v = new J.Vec3(...vezes(rumo, kmh / 3.6));
    carro.corpo.SetLinearVelocity(v);
    J.destroy(v);
    carro.pedais.marcha = 'N';
    carro.acordar();
    p.frota.saltar(quem);
  };
  const rodar = (segundos: number, x = X, z = Z) => {
    for (let t = 0; t < segundos; t += 1 / 60) {
      p.avancar(1 / 60, () => NADA);
      rua.seguir(x, z);
      rua.atualizar(1 / 60, p.entrePassos);
    }
  };
  const solto = (c: Coisa) => c.objetos.some((o) => p.quebra.mexidos.get(o)?.solto);
  /** Quanto espaço os trechos da coisa ocupam nas malhas grandes: nada, quando ela está fora. */
  const pontos = (fatias: readonly Fatia[]) => new Set(fatias.flatMap(({ malha: { geometry: g }, inicio, total }) => Array.from({ length: total }, (_, k) => `${g.id}|${g.index!.getX(inicio + k)}`))).size;

  it('o obreiro e a rua falam das mesmas coisas, e a desenhada sozinha é igual à do bloco', () => {
    const nomes = new Map<string, number>();
    const ruins: string[] = [];
    for (const c of [...coisas(), ...muros()]) {
      nomes.set(c.peca.nome, (nomes.get(c.peca.nome) ?? 0) + 1);
      if (c.trechos.longe.length + c.trechos.perto.length === 0) ruins.push(`${c.chave} sem desenho`);
      if (c.objetos.length === 0) ruins.push(`${c.chave} sem corpo`);
      const total = c.trechos.perto.reduce((s, f) => s + f.total, 0);
      const sozinha = c.peca.refazer?.() ?? c.trechos.longe;
      const medida = sozinha.map((f) => extrair(f, [c.peca.x, 0, c.peca.z]));
      if (c.peca.refazer && total !== sozinha.reduce((s, f) => s + f.total, 0)) ruins.push(`${c.chave} tem ${total} no bloco`);
      let longe = 0;
      for (const g of medida) for (let k = 0, a = g.attributes.position!; k < a.count; k++) longe = Math.max(longe, Math.hypot(a.getX(k), a.getZ(k)));
      if (longe > 9 + (c.peca.meio ?? 0) || longe < 0.02) ruins.push(`${c.chave} desenhada a ${longe.toFixed(1)} m dali`);
    }
    console.log('no bloco de teste:', [...nomes].map(([n, k]) => `${k} ${n}`).join(', '));
    expect(ruins).toEqual([]);
    for (const n of ['arvore', 'poste', 'lixeira', 'muro', 'portao']) expect(nomes.get(n) ?? 0).toBeGreaterThan(3);
  });

  it('só o que está perto tem corpo', () => {
    const dentro = [...Array(3).keys()].flatMap((i) => [...Array(3).keys()].flatMap((j) => coisas(`${BI - 1 + i}_${BJ - 1 + j}`))).filter((c) => c.dentro);
    const longe = Math.max(...dentro.map((c) => Math.hypot(c.peca.x - X, c.peca.z - Z)));
    console.log(`${dentro.length} coisas com corpo, a mais longe a ${longe.toFixed(0)} m; corpos na física: ${p.mundo.sistema.GetNumBodies()}`);
    expect(dentro.length).toBeGreaterThan(20);
    expect(longe).toBeLessThan(86);
    expect(rua.falta).toBe(0);
  });

  it.each([['arvore', 45], ['poste', 95], ['lixeira', 30], ['placa', 40], ['orelhao', 40], ['banco', 40], ['saco', 20]] as const)('%s a %i km/h cai, some do meio das outras e não afunda', async (nome, kmh) => {
    const todas = nosNoveBlocos();
    // árvore de porte pequeno: a grande não cai com um carro leve
    const candidatas = todas.filter((o) => o.peca.nome === nome && !solto(o)).sort((a, b) => {
      const raio = (o: Coisa) => { const f = o.objetos[0]!.forma; return nome === 'arvore' && f.tipo === 'cilindro' ? f.raio * 1000 : 0; };
      return raio(a) - raio(b) || Math.hypot(a.peca.x - X, a.peca.z - Z) - Math.hypot(b.peca.x - X, b.peca.z - Z);
    });
    if (candidatas.length === 0) return console.log(`${nome}: nenhuma nos nove blocos`);
    let [c, lado]: [Coisa | undefined, number] = [undefined, 0];
    const deFora: string[] = [];
    for (const o of candidatas) {
      await cidade.esperar(o.peca.x, o.peca.z);
      rua.seguir(o.peca.x, o.peca.z);
      const livre = ladoLivre(o);
      const porque = [1, -1].map((s) => (nome === 'poste' || nome === 'arvore' ? estorvo(o, s) : livre === s ? null : 'sem caminho'));
      if (porque.includes(null)) {
        [c, lado] = [o, porque[0] === null ? 1 : -1];
        break;
      }
      deFora.push(porque.join(' / '));
    }
    if (!c) throw new Error(`${nome}: nenhuma com a rua livre (${deFora.slice(0, 12).join('; ')})`);
    mandarParaAPlaca();
    const { x, z } = c.peca;
    lancar(p.dele, c, kmh, lado);
    // se um dia não cair, a mensagem já diz se o carro chegou e com que força
    const { forma } = c.objetos[0]!;
    const toques: string[] = [];
    let chegando = kmh;
    const parar = p.quebra.ouvir((i) => {
      if (i.quem === p.dele.objeto && toques.length < 6) toques.push(`${i.objeto.nome}${c.objetos.includes(i.objeto) ? ' (é este)' : ''} a ${(i.velocidade * 3.6).toFixed(0)} km/h: ${i.efeito}, cedeu ${i.cedido.toFixed(2)}`);
    });
    let maior = 0;
    for (let t = 0; t < 4; t += 1 / 60) {
      if (toques.length === 0) chegando = p.carro.corpo.GetLinearVelocity().Length() * 3.6;
      const antes = performance.now();
      rodar(1 / 60, x, z);
      maior = Math.max(maior, performance.now() - antes);
    }
    parar();
    const conta = `${nome}${forma.tipo === 'cilindro' ? ` de ${(forma.raio * 200).toFixed(0)} cm de grossura` : ''} a ${(x - X).toFixed(0)}, ${(z - Z).toFixed(0)} m do meio do bloco, ${deFora.length} antes dela sem caminho${nome === 'poste' || nome === 'arvore' ? ` (${deFora.slice(0, 6).join('; ')})` : ''}; chegava a ${chegando.toFixed(0)} km/h; ${toques.join(', ') || 'o carro não encostou em nada'}`;
    console.log(conta);
    expect(solto(c), conta).toBe(true);
    expect(pontos([...c.trechos.longe, ...c.trechos.perto])).toBeLessThanOrEqual(c.trechos.longe.length + c.trechos.perto.length);
    const m = p.quebra.mexidos.get(c.objetos.find((o) => p.quebra.mexidos.get(o)?.solto)!)!;
    const [mx, my, mz] = m.agora.pos;
    const v = m.solto!.GetCenterOfMassPosition();
    const piso = p.mundo.alturaAbaixo(v.GetX(), v.GetY() + 3, v.GetZ())!;
    console.log(`${nome}: andou ${Math.hypot(mx - x, mz - z).toFixed(1)} m, meio a ${(v.GetY() - piso).toFixed(2)} m do chão, quadro mais demorado ${maior.toFixed(1)} ms`);
    expect(v.GetY() - piso).toBeGreaterThan(-0.05);
    expect(Math.abs(my - m.pe[1])).toBeLessThan(8);
  }, 60_000);

  it('outro carro da rua também derruba', () => {
    let lado = 0;
    const c = coisas().filter((o) => o.peca.nome === 'lixeira' && !solto(o)).find((o) => {
      rua.seguir(o.peca.x, o.peca.z);
      lado = [1, -1].find((s) => estorvo(o, s) === null) ?? 0;
      return lado;
    })!;
    const { x, z } = c.peca;
    const outro = p.chegar({ nome: 'carro', forma: { tipo: 'carro', ficha: hatch91, cor: '#c0392b' }, pos: [x, 400, z], rot: [0, 0, 0, 1] });
    lancar(outro, c, 30, lado);
    let quem = 0;
    const parar = p.quebra.ouvir((i) => void (c.objetos.includes(i.objeto) && i.quem === outro.objeto && quem++));
    rodar(2, x, z);
    parar();
    p.tirar(outro);
    expect(solto(c)).toBe(true);
    expect(quem).toBeGreaterThan(0);
  });

  it('a placa do ponto de ônibus cai, e continua caída quando o ponto sai da rua e volta', async () => {
    const c = lerCidade();
    const rede = bairroReal(new ConsultaCidade(c.indice, c.relevo, c.blocos.values()));
    const pontos3d = new PontosNaRua((x, z) => p.mundo.alturaAbaixo(x, 600, z, 800) ?? c.relevo.altura(x, z));
    const trocar = (r: Pick<typeof rede, 'pontos' | 'vias'>) => [...pontos3d.trocar(r as typeof rede)];
    trocar(rede);
    // o jogo já anda quando a vida chega
    p.carro.colocar([X + 1400, 900, Z], [0, 0, 0, 1]);
    rodar(0.2);
    pontos3d.usarCanteiro(rua);
    const todas = () => [...(rua as unknown as { pedacos: Map<string, { coisas: Coisa[] }> }).pedacos].filter(([k]) => k.startsWith('ponto ')).flatMap(([, q]) => q.coisas);
    expect(todas().length).toBe(pontos3d.placas.length);
    let alvo: Coisa | undefined;
    for (const o of todas().sort((a, b) => Math.hypot(a.peca.x - X, a.peca.z - Z) - Math.hypot(b.peca.x - X, b.peca.z - Z))) {
      await cidade.esperar(o.peca.x, o.peca.z);
      rua.seguir(o.peca.x, o.peca.z);
      if (ladoLivre(o)) {
        alvo = o;
        break;
      }
    }
    const { chave, objetos: [objeto], peca: { x, z } } = alvo!;
    lancar(p.dele, alvo!, 40);
    rodar(3, x, z);
    expect(solto(alvo!)).toBe(true);
    // sai da frente, e o que estava escorado no carro acaba de cair
    p.carro.colocar([X + 1400, 900, Z], [0, 0, 0, 1]);
    rodar(5, x, z);
    const antes = p.quebra.mexidos.get(objeto!)!.agora.pos;
    trocar({ pontos: new Map(), vias: rede.vias });
    expect(todas().length).toBe(0);
    rodar(1, x, z);
    trocar(rede);
    rodar(1, x, z);
    const volta = todas().find((o) => o.chave === chave)!;
    expect(volta).toBe(alvo);
    expect(solto(volta)).toBe(true);
    // o ponto foi erguido de novo, com a placa em pé: ela tem de sumir das malhas novas
    expect(volta.trechos.longe.length).toBeGreaterThan(0);
    expect(pontos(volta.trechos.longe)).toBeLessThanOrEqual(volta.trechos.longe.length);
    const agora = p.quebra.mexidos.get(objeto!)!.agora.pos;
    expect(Math.hypot(agora[0] - antes[0], agora[1] - antes[1], agora[2] - antes[2])).toBeLessThan(0.05);
    trocar({ pontos: new Map(), vias: rede.vias });
  }, 60_000);

  it.each([['portao', 28], ['muro', 48]] as const)('%s da frente de uma casa a %i km/h vem abaixo, e continua assim quando o bloco volta', async (nome, kmh) => {
    const fora = (c: Coisa) => c.objetos.some((o) => foiAbaixo(p.quebra.mexidos.get(o)));
    /** De frente, vindo da rua, com quatro metros livres. */
    const saida = ({ peca: { x, z, dx, dz } }: Coisa): { de: V3; rumo: V3 } | null => {
      const [fx, fz] = [-dz, dx];
      const [perto, longe] = [1, 4.6].map((d) => alturaEm(x + fx * d, z + fz * d)) as [number, number];
      if (!(Math.abs(longe - perto) < 0.35)) return null;
      // com a guia a menos de dois metros o para-choque ainda está subindo quando encosta, e a batida perde força
      if (Math.abs(alturaEm(x + fx * 1.9, z + fz * 1.9)! - alturaEm(x + fx * 0.6, z + fz * 0.6)!) > 0.06) return null;
      // de palmo em palmo: um poste passa entre dois raios afastados
      const livre = Array.from({ length: 11 }, (_, k) => k / 5 - 1).every((u) => p.mundo.livre([x + fx * 0.5 + dx * u, perto + 0.6, z + fz * 0.5 + dz * u], [fx, 0, fz], 6, new Set()) > 5.9);
      return livre ? { de: [x + fx * 4, (perto + longe) / 2 + 0.1, z + fz * 4], rumo: unitario([-fx, (perto - longe) / 3.6, -fz]) } : null;
    };
    let achado: { c: Coisa; s: NonNullable<ReturnType<typeof saida>> } | null = null;
    for (const c of muros()) {
      if (c.peca.nome !== nome || c.peca.meio! < 1.2 || fora(c) || (nome === 'muro' && (c.objetos[0]!.cheio ?? 0) < 1.6)) continue;
      rua.seguir(c.peca.x, c.peca.z);
      const s = saida(c);
      if (s) {
        achado = { c, s };
        break;
      }
    }
    const { c, s } = achado!;
    mandarParaAPlaca();
    const esquerda = unitario(cruz([0, 1, 0], s.rumo));
    p.carro.colocar(s.de, deEixos(esquerda, cruz(s.rumo, esquerda), s.rumo));
    const v = new J.Vec3(...vezes(s.rumo, kmh / 3.6));
    p.carro.corpo.SetLinearVelocity(v);
    J.destroy(v);
    p.carro.acordar();
    p.frota.saltar(p.dele);
    const toques: string[] = [];
    const parar = p.quebra.ouvir((i) => void (toques.length < 5 && toques.push(`${i.objeto.nome} a ${(i.velocidade * 3.6).toFixed(0)} km/h: ${i.efeito}`)));
    rodar(4, c.peca.x, c.peca.z);
    parar();
    console.log(`${nome}: ${toques.join(', ')}`);
    expect(fora(c), toques.join(', ')).toBe(true);
    expect(pontos([...c.trechos.longe, ...c.trechos.perto])).toBeLessThanOrEqual(c.trechos.longe.length + c.trechos.perto.length);

    p.carro.colocar([X + 1400, 900, Z], [0, 0, 0, 1]);
    await irPara(X + 1400, Z, () => coisas().length === 0);
    rodar(1, X + 1400, Z);
    await cidade.esperar(X, Z);
    await irPara(X, Z, pronto);
    mandarParaAPlaca();
    rodar(1);
    const volta = muros().find((o) => o.chave === c.chave)!;
    expect(volta).toBe(c);
    expect(fora(volta)).toBe(true);
    expect(volta.trechos.perto.length).toBeGreaterThan(0);
    expect(pontos(volta.trechos.perto)).toBeLessThanOrEqual(volta.trechos.perto.length);
    // quem ficou em pé continua com corpo e vizinho de quem caiu
    const vizinhos = muros().filter((o) => o.objetos[0]!.linha === c.objetos[0]!.linha);
    expect(vizinhos.length).toBe(c.objetos[0]!.linha!.length);
  }, 60_000);

  it('o bloco vai embora e volta: o que caiu continua caído, no mesmo lugar, e o resto volta em pé', async () => {
    // o carro sai de perto, o que estava escorado nele acaba de cair e o que ainda rolava para
    p.carro.colocar([X + 1400, 900, Z], [0, 0, 0, 1]);
    rodar(5);
    const caidas = coisas().filter(solto);
    expect(caidas.length).toBeGreaterThan(0);
    const antes = caidas.map((c) => ({ chave: c.chave, pos: p.quebra.mexidos.get(c.objetos.find((o) => p.quebra.mexidos.get(o)?.solto)!)!.agora.pos }));
    const quantas = coisas().length;
    await irPara(X + 1400, Z, () => coisas().length === 0);
    rodar(1, X + 1400, Z);
    await cidade.esperar(X, Z);
    await irPara(X, Z, pronto);
    mandarParaAPlaca();
    rodar(1);
    expect(coisas().length).toBe(quantas);
    for (const { chave, pos } of antes) {
      const c = coisas().find((o) => o.chave === chave)!;
      expect(solto(c)).toBe(true);
      const agora = p.quebra.mexidos.get(c.objetos.find((o) => p.quebra.mexidos.get(o)?.solto)!)!.agora.pos;
      expect(Math.hypot(agora[0] - pos[0], agora[1] - pos[1], agora[2] - pos[2])).toBeLessThan(0.05);
      expect(pontos([...c.trechos.longe, ...c.trechos.perto])).toBeLessThanOrEqual(c.trechos.longe.length + c.trechos.perto.length);
    }
    const emPe = coisas().filter((c) => !c.objetos.some((o) => p.quebra.mexidos.has(o)));
    expect(emPe.length).toBeGreaterThan(20);
    expect(emPe.filter((c) => pontos(c.trechos.perto) < 10 && c.peca.nome !== 'placa').map((c) => c.chave)).toEqual([]);
  }, 60_000);

  it('andar a 60 km/h pela rua custa pouco', async () => {
    for (const k of ['entrou', 'desenhou', 'seguir', 'atualizar'] as const) custo[k] = 0;
    const tempos: number[] = [];
    let mais = 0;
    for (let d = -180; d < 180; d += 60 / 3.6 / 60) {
      const antes = performance.now();
      rua.seguir(X + d, Z);
      rua.atualizar(1 / 60, 0);
      tempos.push(performance.now() - antes);
      mais = Math.max(mais, p.mundo.sistema.GetNumBodies());
    }
    tempos.sort((a, b) => a - b);
    const media = tempos.reduce((s, t) => s + t, 0) / tempos.length;
    await irPara(X + 1400, Z, () => coisas().length === 0);
    await irPara(X, Z, pronto);
    console.log(`por quadro: média ${media.toFixed(3)} ms, 99% ${tempos[Math.floor(tempos.length * 0.99)]!.toFixed(2)} ms, pior ${tempos.at(-1)!.toFixed(2)} ms; corpos ${mais}; bloco que entra ${custo.entrou.toFixed(2)} ms, versão desenhada ${custo.desenhou.toFixed(2)} ms`);
    expect(media).toBeLessThan(0.3);
    expect(tempos[Math.floor(tempos.length * 0.99)]!).toBeLessThan(1);
    expect(mais).toBeLessThan(1500);
  }, 60_000);
});
