/*
 * A vida como o jogo a monta, com corpos, portas e desenho, mas sem placa de vídeo: roda no Node e conta o que deu.
 * `node --import ./ferramentas/vida/ts.mjs ferramentas/vida/tela.ts [minutos] [x] [z]`
 */
import { PerspectiveCamera } from 'three';
import { gerar, lerCidade } from '../../testes/apoio-real';
import type { Som } from '../../src/som/som';
import { ConsultaCidade } from '../../src/real/consulta';
import { Vida } from '../../src/real/vida';

// folha de papel de mentira: as placas e os letreiros se pintam nela, e ninguém os vê
const nada: unknown = new Proxy(() => undefined, { get: (_, k) => (k === Symbol.toPrimitive ? () => 0 : k === 'length' ? 0 : nada), apply: () => nada, set: () => true });
Object.assign(globalThis, { document: { createElement: () => ({ width: 1, height: 1, getContext: () => nada, style: {} }), createElementNS: () => ({ style: {} }) } });

const [minutos = 3, x = 5.5, z = 11] = process.argv.slice(2).map(Number);
const [i, j] = [Math.floor(x / 200), Math.floor(z / 200)];
const dados = lerCidade({ i0: i - 3, i1: i + 3, j0: j - 3, j1: j + 3 });
const cidade = new ConsultaCidade(dados.indice, dados.relevo, dados.blocos.values());
const som = { saida: null, em: () => undefined } as unknown as Som;
let t0 = performance.now();
const vida = await Vida.abrir(cidade, som);
console.log(`abrir ${(performance.now() - t0).toFixed(0)} ms`);
const blocos = [-1, 0, 1].flatMap((b) => [-1, 0, 1].map((a) => gerar(dados, i + a, j + b)));
const doMapa = new Set(blocos.flatMap((b) => b.parados.map((p) => p.id)));
const portas = blocos.flatMap((b) => b.portas);
const contas = { levados: 0, devolvidos: 0, naPorta: 0, desceram: 0, entraram: 0 };
vida.usarRua(() => portas, { ha: (id) => doMapa.has(id), levar: (id) => (contas.levados++, doMapa.delete(id)), devolver: (id) => void (contas.devolvidos++, doMapa.add(id)) });

// com PORTAS=1 toda porta é aberta à vista, mesmo atrás de quem joga
const { palco } = vida.visitas;
if (process.env.PORTAS) Object.assign(palco, { escondido: () => false });
for (const [qual, conta] of [['descer', 'desceram'], ['entrar', 'entraram']] as const) {
  const antes = palco[qual].bind(palco);
  palco[qual] = function* (v, r) {
    const t = vida.transito.tempo;
    yield* antes(v, r);
    contas[conta]++;
    if (process.env.VER) console.log(`  ${qual} ${v.m.carro!.ficha} em ${(vida.transito.tempo - t).toFixed(1)}s, ficou ${v.dono.guia}`);
  };
}

/** Milissegundos de processador deste fio: o relógio de parede conta também o que os outros programas tomaram. */
const cpu = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
const camera = new PerspectiveCamera(60, 1.6, 0.1, 900);
const custos = { passo: [] as number[], desenhar: [] as number[] };
const dt = 1 / 60;
for (let k = 0; k < minutos * 3600; k++) {
  const rumo = k * dt * 0.1;
  camera.position.set(x, cidade.altura(x, z) + 1.6, z);
  camera.lookAt(x + Math.sin(rumo) * 10, camera.position.y, z + Math.cos(rumo) * 10);
  camera.updateMatrixWorld();
  t0 = cpu();
  vida.passo(dt, { x, z, carros: [], aPe: { x, z, vx: 0, vz: 0 } });
  const t1 = cpu();
  vida.desenhar(dt, camera);
  custos.passo.push(t1 - t0);
  custos.desenhar.push(cpu() - t1);
  if (process.env.VER && k > 2 && cpu() - t0 > 8) console.log(`  quadro ${k}: ${(cpu() - t0).toFixed(1)} ms`);
  for (const { dono } of vida.visitas.todas) if (dono.guia === 'carro') contas.naPorta += dt;
  if (process.env.VER && k % 1800 === 0) console.log(`${(k * dt).toFixed(0)}s`, vida.visitas.contas, contas, [...vida.visitas.todas].map((v) => `${v.dono.guia}${v.naVaga ? ' na vaga' : ''}${v.m.vazio ? ' vazio' : ''}`).join(', '));
}
console.log(vida.visitas.contas, contas);
// os dois primeiros quadros são da abertura, atrás da tela
for (const l of Object.values(custos)) l.splice(0, 2);
for (const [nome, l] of Object.entries(custos)) {
  l.sort((a, b) => a - b);
  console.log(`${nome}: médio ${(l.reduce((a, b) => a + b, 0) / l.length).toFixed(2)} ms, 99% ${l[Math.floor(l.length * 0.99)]!.toFixed(2)}, pior ${l.at(-1)!.toFixed(1)}`);
}
