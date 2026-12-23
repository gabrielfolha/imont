import './tela/estilo.css';
import { portaDeTeste } from './imont';
import { carregarJolt } from './jolt-navegador';
import { carregarCorpo } from './pessoas/corpo/dados';
import { Jogo } from './jogo';
import { MUNDO_UNICO } from './mundo-unico';
import { Carregando } from './tela/carregando';

const app = document.getElementById('app')!;
const abertura = new Carregando(app);
// a pele das pessoas vem por fora da abertura: quem estiver na rua aparece quando ela chegar
carregarCorpo(import.meta.env.BASE_URL).catch((erro) => console.error('sem o corpo das pessoas', erro));

try {
  await abertura.avisar(0.05, 'Ligando a física');
  const consulta = new URLSearchParams(location.search);
  // enquanto o restaurante não está dentro da cidade, o turno do dia acontece no mapa dele
  const noTurno = consulta.has('turno');
  const naCidade = !noTurno && (MUNDO_UNICO || consulta.has('cidade'));
  let baixando = true;
  const fisica = carregarJolt().finally(() => (baixando = false));
  if (naCidade) {
    // tudo o que a cidade baixa começa junto com a física; a história do personagem só no mundo único
    const historia = MUNDO_UNICO ? import('./historia/comeco') : null;
    // o mapa não espera o jogo inteiro da cidade chegar para começar a baixar
    const adiantado = import('./real/adiantar').then((m) => m.adiantar(new URL('cidade/', document.baseURI).href, historia));
    adiantado.catch(() => undefined);
    const { JogoReal, portaDaCidade } = await import('./real/jogo-real');
    const cidade = await JogoReal.abrir(fisica, adiantado, app, abertura.avisar);
    window.__imont = portaDaCidade(cidade) as unknown as Window['__imont'];
    if (MUNDO_UNICO) new (await import('./unico')).MundoUnico(cidade, app);
    cidade.iniciar();
  } else {
    // enquanto a física baixa o processador está livre: os carros da rua são montados ali
    const [jolt] = await Promise.all([fisica, Jogo.adiantar(() => baixando)]);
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
