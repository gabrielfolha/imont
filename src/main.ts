import './tela/estilo.css';
import { portaDeTeste } from './imont';
import { carregarJolt } from './jolt-navegador';
import { Jogo } from './jogo';
import { el } from './tela/dom';

const app = document.getElementById('app')!;
const aviso = el('div', { class: 'carregando' }, 'Montando a rua...');
app.append(aviso);

try {
  const jolt = await carregarJolt();
  const jogo = new Jogo(jolt, app);
  window.__imont = portaDeTeste(jogo);
  jogo.iniciar();
  aviso.remove();
} catch (erro) {
  console.error(erro);
  aviso.replaceChildren(el('p', { class: 'erro' }, 'O jogo não abriu. Ele precisa de WebGL 2 e WebAssembly: tente no Chrome atualizado, com a aceleração de vídeo ligada.'));
}
