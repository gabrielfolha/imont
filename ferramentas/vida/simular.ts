/*
 * Roda a vida da cidade sem tela e conta o que deu: `node --import ./ferramentas/vida/ts.mjs ferramentas/vida/simular.ts [minutos] [semente] [x] [z]`.
 */
import { cidadeViva, noAsfalto, sobrepostos } from '../../testes/apoio-vida';
import { PASSO_RUA } from '../../src/transito/transito';

const [minutos = 20, semente = 1, x = 5.5, z = 11] = process.argv.slice(2).map(Number);
const c = cidadeViva({ x, z, semente });
const { transito, multidao, missoes, visitas, vagas } = c;
const parado = new Map<number, number>();
const travados = new Map<number, string>();
const pares = new Map<string, number>();
const fora = new Map<number, number>();
const buzinas = { buzina: 0, susto: 0, 'esbarrão': 0, batida: 0, obrigado: 0 };
transito.ouvintes.add((e) => buzinas[e.tipo]++);
let [atropelados, assustados] = [0, 0];
multidao.ouvintes.add((e) => {
  if (e.tipo === 'susto') assustados++;
  if (e.tipo !== 'atropelado') return;
  atropelados++;
  if (process.env.VER) console.log(`  ${transito.tempo.toFixed(0)}s atropelado ${e.quem.id} guia ${e.quem.guia} em ${e.quem.x.toFixed(1)},${e.quem.z.toFixed(1)}`);
});
/** Milissegundos de processador deste fio: o relógio de parede conta também o que os outros programas tomaram. */
const cpu = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };
const custos: number[] = [];
let naRua = 0;
const passos = Math.round((minutos * 60) / PASSO_RUA);
for (let k = 0; k < passos; k++) {
  const t0 = cpu();
  c.passo();
  custos.push(cpu() - t0);
  for (const m of transito.motoristas) {
    const conta = transito.naRua(m) && !m.naVaga && m.v < 0.1;
    const t = conta ? (parado.get(m.id) ?? 0) + PASSO_RUA : 0;
    parado.set(m.id, t);
    if (conta) naRua++;
    if (t > 60) travados.set(m.id, `carro ${m.id} parado ${t.toFixed(0)}s em ${m.pose.x.toFixed(0)},${m.pose.z.toFixed(0)}${m.manobra ? ' na manobra' : ''}${m.chegada ? ' chegando' : ''} via ${m.trecho(m.s).via.id}`);
  }
  for (const p of multidao.pessoas) {
    if (p.caida) p.levantar(multidao, 'atropelada');
    if (k % 6 === 0 && noAsfalto(c, p)) fora.set(p.id, (fora.get(p.id) ?? 0) + 0.2);
  }
  if (k % 6 === 0) for (const s of sobrepostos(c)) pares.set(s, (pares.get(s) ?? 0) + 0.2);
  if (process.env.VER && k % 1800 === 0) console.log(`${(k * PASSO_RUA / 60).toFixed(0)}min`, visitas.contas, 'agora', visitas.todas.size, 'na rua', transito.motoristas.filter((m) => transito.naRua(m) && !m.naVaga).length);
}
custos.sort((a, b) => a - b);
console.log(`${minutos} min em ${x},${z} semente ${semente}: ${visitas.portas.length} portas, ${vagas.lista.length} vagas, ${vagas.lista.filter((v) => v.parado).length} com carro`);
console.log('viagens', visitas.contas);
const conta = (f: (p: (typeof multidao.pessoas)[number]) => unknown) => multidao.pessoas.filter((p) => !c.donos.includes(p) && f(p)).length;
console.log('a pé', missoes.contas, 'agora', { cabem: missoes.limite, naRua: conta((p) => p.guia !== 'fora'), sentados: conta((p) => p.assento), dentro: conta((p) => p.guia === 'fora') }, 'carros cabem', transito.entradas.limite);
console.log('travados mais de 60 s:', travados.size, [...travados.values()]);
console.log('sobreposições:', pares.size, [...pares].slice(0, 12));
console.log('gente fora da calçada (s):', [...fora].filter(([, t]) => t > 1));
console.log('eventos', buzinas, 'atropelados', atropelados, 'sustos', assustados);
console.log(`custo por passo: médio ${(custos.reduce((a, b) => a + b, 0) / custos.length).toFixed(2)} ms, 99% ${custos[Math.floor(custos.length * 0.99)]!.toFixed(2)}, pior ${custos.at(-1)!.toFixed(1)}`);
