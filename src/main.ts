import './tela/estilo.css';
import { portaDeTeste } from './imont';
import { carregarJolt } from './jolt-navegador';
import { Jogo } from './jogo';
import { Carregando } from './tela/carregando';

const app = document.getElementById('app')!;
const abertura = new Carregando(app);

try {
  await abertura.avisar(0.05, 'Ligando a física');
  const jolt = await carregarJolt();
  if (new URLSearchParams(location.search).has('cidade')) {
    // a cidade real é um modo à parte, carregado só quando pedido: as missões não mudam
    const { JogoReal, portaDaCidade } = await import('./real/jogo-real');
    const cidade = await JogoReal.abrir(jolt, app, abertura.avisar);
    window.__imont = portaDaCidade(cidade) as unknown as Window['__imont'];
    cidade.iniciar();
  } else {
    const jogo = await Jogo.abrir(jolt, app, abertura.avisar);
    window.__imont = portaDeTeste(jogo);
    jogo.iniciar();
    if (new URLSearchParams(location.search).has('turno')) (await import('./historia/turno-fora')).fazerTurno(jogo);
  }
  abertura.sumir();
} catch (erro) {
  console.error(erro);
  abertura.falhar('O jogo não abriu.', 'Ele precisa de WebGL 2 e WebAssembly: tente no Chrome atualizado, com a aceleração de vídeo ligada.');
}
