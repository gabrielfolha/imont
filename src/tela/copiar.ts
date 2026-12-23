import { botao, el } from './dom';

/** Botão que põe um texto na área de transferência. Sem permissão do navegador, mostra o texto para copiar à mão. */
export function botaoCopiar(nome: string, texto: () => string, classe?: string): HTMLButtonElement {
  const b = botao(nome, async () => {
    try {
      await navigator.clipboard.writeText(texto());
      b.textContent = 'Copiado';
    } catch {
      const caixa = el('textarea', { rows: '6', readonly: '', style: 'width:100%;margin-top:10px;color:#111' });
      caixa.value = texto();
      b.after(caixa);
      caixa.select();
    }
    setTimeout(() => (b.textContent = nome), 1600);
  }, classe);
  return b;
}
