import './tela/estilo.css';
import { portaDeTeste } from './imont';
import { carregarJolt } from './jolt-navegador';
import { Jogo } from './jogo';
import { MUNDO_UNICO } from './mundo-unico';
import { Carregando } from './tela/carregando';

const app = document.getElementById('app')!;
const abertura = new Carregando(app);

try {
  await abertura.avisar(0.05, 'Ligando a física');
  const consulta = new URLSearchParams(location.search);
  // enquanto o restaurante não está dentro da cidade, o turno do dia acontece no mapa dele
  const noTurno = consulta.has('turno');
  const naCidade = !noTurno && (MUNDO_UNICO || consulta.has('cidade'));
  // enquanto a física baixa o processador está livre: os carros da rua são montados ali
  let baixando = true;
  const fisica = carregarJolt().finally(() => (baixando = false));
  const [jolt] = await Promise.all([fisica, naCidade ? null : Jogo.adiantar(() => baixando)]);
  if (naCidade) {
    // a cidade real é um modo à parte, carregado só quando pedido: as missões não mudam
    const { JogoReal, portaDaCidade } = await import('./real/jogo-real');
    const cidade = await JogoReal.abrir(jolt, app, abertura.avisar, MUNDO_UNICO ? await (await import('./historia/comeco')).ondeComecar() : null);
    window.__imont = portaDaCidade(cidade) as unknown as Window['__imont'];
    if (MUNDO_UNICO) new (await import('./unico')).MundoUnico(cidade, app);
    cidade.iniciar();
  } else {
    const jogo = await Jogo.abrir(jolt, app, abertura.avisar);
    window.__imont = portaDeTeste(jogo);
    jogo.iniciar();
    if (noTurno) (await import('./historia/turno-fora')).fazerTurno(jogo);
  }
  abertura.sumir();
} catch (erro) {
  console.error(erro);
  abertura.falhar('O jogo não abriu.', 'Ele precisa de WebGL 2 e WebAssembly: tente no Chrome atualizado, com a aceleração de vídeo ligada.');
}
