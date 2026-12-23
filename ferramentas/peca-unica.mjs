// Código de teste montado num arquivo só, para colar numa página que já está aberta.
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

/** Monta `testes/<arquivo>` com tudo o que ele usa, inclusive o que importa mais tarde. Colado como blob, nenhum outro endereço resolve: ou sai uma peça só, ou para aqui. */
export async function umaPeca(arquivo) {
  const entry = fileURLToPath(new URL(`../testes/${arquivo}`, import.meta.url));
  const saida = await build({ configFile: false, logLevel: 'silent', build: { write: false, minify: false, lib: { entry, formats: ['es'], fileName: 'peca' }, rolldownOptions: { output: { codeSplitting: false } } } });
  const pecas = [saida].flat().flatMap((s) => s.output);
  const [peca] = pecas;
  const fora = pecas.length > 1 ? pecas.slice(1).map((p) => p.fileName) : [...peca.imports, ...peca.dynamicImports];
  if (fora.length) throw new Error(`${arquivo} tem de sair numa peça só, e ainda depende de: ${fora.join(', ')}`);
  // outra cópia do three na mesma página vira aviso no console, e aviso reprova o roteiro
  if (peca.moduleIds.some((m) => /[/]node_modules[/].*[/]three[/]/.test(m))) throw new Error(`${arquivo} arrasta o three junto: importe só o tipo, ou de um arquivo mais leve`);
  return peca.code;
}
