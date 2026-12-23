// Só para o ramo de medida, não juntar: cada parte da suíte do GitHub mede um carro, confere e escreve o dado no registro.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const parte = Number(/--shard=(\d+)/.exec(process.argv.join(' '))?.[1] ?? 1);
const rodar = (...c) => spawnSync(c[0], c.slice(1), { stdio: 'inherit' }).status ?? 1;
const vitest = (...c) => rodar('npx', 'vitest', 'run', '--maxWorkers=1', '--testTimeout=60000', ...c);
const id = ['cerrado', 'quadradinho', 'onibus'][parte - 1];
let ruim = 0;
if (id) {
  ruim += rodar('node', 'ferramentas/medir-lataria.mjs', id);
  const texto = Buffer.from(readFileSync(`src/carros/${id}/lataria.ts`)).toString('base64');
  for (let i = 0, n = 0; i < texto.length; i += 300, n++) console.log(`DADO ${id} ${String(n).padStart(3, '0')} ${texto.slice(i, i + 300)} FIM`);
  ruim += vitest('testes/lataria.test.ts', '-t', id);
} else if (parte === 4) ruim += vitest('testes/lataria.test.ts', 'testes/frota.test.ts', 'testes/espelhos.test.ts', 'testes/arredores.test.ts');
process.exit(ruim ? 1 : 0);
