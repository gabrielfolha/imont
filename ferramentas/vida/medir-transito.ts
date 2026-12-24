/*
 * Mede o trânsito sem tela: `node --import ./ferramentas/vida/ts.mjs ferramentas/vida/medir-transito.ts <o quê> [de] [até]`.
 * `apertada`: quanto se espera numa rua de 6 m cheia, um sorteio por linha. `volta`: quanto leva a volta no fim de uma
 * rua sem saída. `no`: nós e sobreposições em cruzamentos, com quem joga ali. `custo`: milissegundos por passo.
 */
import { PASSO_RUA, Transito } from '../../src/transito/transito';
import { montarBairro } from '../../src/transito/bairro';
import { retornar } from '../../src/transito/manobra';
import { ruaCheia } from '../../testes/apoio-apertada';
import { passarPeloCruzamento } from '../../testes/apoio-cruzamento';
import { QuemJoga } from '../../testes/apoio-jogador';
import { caixa, encostam } from '../../testes/apoio-transito';
import { cidadeViva } from '../../testes/apoio-vida';

const [oque = 'custo', ...numeros] = process.argv.slice(2);
const [de = 1, ate = de, extra = 0] = numeros.map(Number);

function apertada(semente: number): void {
  const { t, passo, passaram } = ruaCheia(semente);
  const parado = new Map<number, number>();
  let [pior, juntos, onde] = [0, 0, ''];
  for (let k = 0; k < 300 / PASSO_RUA; k++) {
    passo();
    const naRua = t.motoristas.filter((m) => t.naRua(m));
    for (const m of t.motoristas) {
      const n = t.naRua(m) && m.v < 0.05 ? (parado.get(m.id) ?? 0) + PASSO_RUA : 0;
      parado.set(m.id, n);
      if (n > pior) [pior, onde] = [n, `carro ${m.id} em ${m.pose.z.toFixed(0)} aos ${t.tempo.toFixed(0)} s`];
    }
    if (k % 3 === 0) naRua.forEach((m, i) => { for (const o of naRua.slice(i + 1)) if (encostam(caixa(m), caixa(o))) juntos += 3 * PASSO_RUA; });
  }
  console.log(`apertada ${semente}: o mais parado ${pior.toFixed(0)} s (${onde}), passaram ${passaram['r:ida']} e ${passaram['r:volta']}, juntos ${juntos.toFixed(1)} s`);
}

/** Uma rua de tantos metros de largura que acaba num muro, e três carros que vão até o fim dela e voltam. */
function volta(pista: number): void {
  const rede = montarBairro([{ id: 'a', x: 0, z: 0 }, { id: 'b', x: 0, z: 120 }], [{ id: 'r', de: 'a', ate: 'b', pista, calcada: 2 }]);
  const [ida, vem] = [rede.vias.get('r:ida')!, rede.vias.get('r:volta')!];
  const retorno = retornar(ida, vem, () => false);
  if (!retorno) return console.log(`volta em rua de ${pista} m: não cabe`);
  (rede.vias as Map<string, typeof ida>).set(ida.id, { ...ida, depois: [vem.id], retorno });
  const t = new Transito(rede, 3);
  t.entradas.escondido = () => false;
  const carros = [70, 58, 46].map((s) => {
    const m = t.por();
    t.entradas.fora.delete(m);
    m.largar('r:ida', s, 6);
    return m;
  });
  const [chegou, saiu] = [new Map<number, number>(), new Map<number, number>()];
  for (let k = 0; k < 240 / PASSO_RUA && saiu.size < 3; k++) {
    t.avancar(PASSO_RUA + 1e-9);
    for (const m of carros) {
      if (m.retorna && !chegou.has(m.id)) chegou.set(m.id, t.tempo);
      if (chegou.has(m.id) && !m.retorna && !m.manobra && !saiu.has(m.id)) saiu.set(m.id, t.tempo);
    }
  }
  console.log(`volta em rua de ${pista} m: ${retorno.pernas.length} pernas, cada um levou ${carros.map((m) => ((saiu.get(m.id) ?? NaN) - chegou.get(m.id)!).toFixed(0)).join(', ')} s, o terceiro acabou aos ${saiu.get(2)?.toFixed(0)} s`);
}

const ONDE = [['Paraná', [-1026, -746]], ['Brasil', [-371, -75]], ['Araribóia', [-109, 184]], ['Leonardi', [-1040, -1112]]] as const;

/** `n` de 1 a 20: quatro lugares, cinco sorteios. */
function no(n: number, segundos: number): void {
  const [nome, onde] = ONDE[Math.floor((n - 1) / 5)]!;
  const r = passarPeloCruzamento(((n - 1) % 5) + 1, [...onde], segundos);
  console.log(`nó ${nome} ${((n - 1) % 5) + 1}: ele ${r.pior.toFixed(0)} s, os outros ${r.dosOutros.toFixed(0)} s, ${r.voltas} viagens, ${r.vezes} vezes um pelo outro, ${r.junto.toFixed(1)} s dentro do outro à vista (${[...r.pares].join('; ')})`);
}

/** Processador deste fio, que não conta o que os outros programas tomaram. */
const cpu = (): number => { const { user, system } = process.threadCpuUsage(); return (user + system) / 1000; };

/** A conta do trânsito, sem a de quem anda a pé, com quem joga dando voltas no centro. */
function custo(semente: number, minutos: number): void {
  const c = cidadeViva({ x: -371, z: -75, semente, minutos: 17 * 60 });
  const { transito: t } = c;
  const via = [...t.rede.vias.values()].filter((v) => !v.passa && v.linha.total > 60).sort((a, b) => a.linha.achar(-371, -75).longe - b.linha.achar(-371, -75).longe)[0]!;
  const eu = new QuemJoga(t, via.linha.pontos.map((p) => [p[0], p[1]]), 8);
  const custos: number[] = [];
  const { avancar } = t;
  t.avancar = (dt) => {
    const antes = cpu();
    avancar.call(t, dt);
    custos.push(cpu() - antes);
  };
  let rodam = 0;
  const passos = Math.round((minutos * 60) / PASSO_RUA);
  for (let k = 0; k < passos; k++) {
    eu.passo();
    if (k % 6 === 0) c.mover(eu.visto.forma.x, eu.visto.forma.z, eu.visto.forma.rumo);
    c.passo(PASSO_RUA, [eu.visto]);
    rodam += t.motoristas.filter((m) => t.naRua(m) && !m.naVaga).length;
  }
  custos.splice(0, 300);
  custos.sort((a, b) => a - b);
  const media = custos.reduce((a, b) => a + b, 0) / custos.length;
  console.log(`custo ${semente}: ${media.toFixed(3)} ms por passo, metade abaixo de ${custos[custos.length >> 1]!.toFixed(3)}, 99% ${custos[Math.floor(custos.length * 0.99)]!.toFixed(2)}, com ${(rodam / passos).toFixed(1)} carros na rua, ${(media / (rodam / passos) * 1000).toFixed(1)} µs por carro`);
}

for (let n = de; n <= ate; n++) {
  if (oque === 'apertada') apertada(n);
  if (oque === 'volta') volta(n);
  if (oque === 'no') no(n, extra || 300);
  if (oque === 'custo') custo(n, extra || 2);
}
