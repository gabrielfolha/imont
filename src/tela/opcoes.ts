import { type Ajuda, type BalancoCamera, type Opcoes, salvarOpcoes } from '../jogo/ajustes';
import { escolha } from './escolha';

type Grupo = ReturnType<typeof escolha>;
/** Todos os grupos na página: a mesma escolha pode estar no menu e no painel da tecla T. */
const naPagina: Grupo[] = [];

/** As escolhas do jogador, cada uma num grupo de botões que salva na hora. `mudou` avisa o jogo. */
export function gruposDeOpcoes(o: Opcoes, mudou: () => void): Record<'cambio' | 'comandos' | 'pedais' | 'cameraRe' | 'espelhoBaixa' | 'balanco' | 'ajuda' | 'som', Grupo> {
  const trocar = <K extends keyof Opcoes>(chave: K) => (v: Opcoes[K]) => {
    o[chave] = v;
    salvarOpcoes(o);
    naPagina.forEach((g) => g.marcar());
    mudou();
  };
  const grupos = {
    cambio: escolha<Opcoes['caixa']>('Câmbio', [
      { valor: 'carro', nome: 'De cada carro', nota: 'Os mais novos são automáticos. Os antigos e os simples são manuais: Shift sobe a marcha e Ctrl desce.' },
      { valor: 'automatico', nome: 'Tudo automático', nota: 'Só acelerar e frear, em qualquer carro. R engata a ré e, de novo, volta para a frente.' },
      { valor: 'manual', nome: 'Tudo manual', nota: 'Shift sobe a marcha e Ctrl desce, até nos automáticos. R engata a ré. A embreagem é com o jogo.' },
    ], () => o.caixa, trocar('caixa')),
    comandos: escolha<Opcoes['direcao']>('Comandos', [
      { valor: 'teclado', nome: 'Teclado', nota: 'A e D giram. O volante fica onde está com o carro parado.' },
      { valor: 'trackpad', nome: 'Volante no trackpad', nota: 'Clique na rua para prender o ponteiro e deslize o dedo para girar. O volante fica onde o dedo parou. W e S nos pedais. Esc solta.' },
      { valor: 'pedais', nome: 'Volante e pedais no trackpad', nota: 'Deslize para os lados para girar, para a frente para acelerar e para trás para frear. Tudo fica onde o dedo parou. Um clique tira o pé na hora. R engata a ré.' },
    ], () => o.direcao, trocar('direcao')),
    pedais: escolha<Opcoes['pedais']>('Pedais', [
      { valor: 'carro', nome: 'Como no carro', nota: 'W sempre acelera e S sempre freia. A tecla R engata a ré.' },
      { valor: 'jogo', nome: 'Como em jogo', nota: 'No automático, S freia e, parado, outro toque dá ré. De ré, W freia. No trackpad não muda.' },
    ], () => o.pedais, trocar('pedais')),
    cameraRe: escolha<'sim' | 'nao'>('Câmera de ré', [
      { valor: 'sim', nome: 'Ligada', nota: 'Com a ré engatada, mostra a traseira e por onde o carro vai passar.' },
      { valor: 'nao', nome: 'Desligada', nota: 'Só os espelhos e o sensor.' },
    ], () => (o.cameraRe ? 'sim' : 'nao'), (v) => trocar('cameraRe')(v === 'sim')),
    espelhoBaixa: escolha<'sim' | 'nao'>('Espelho direito na ré', [
      { valor: 'sim', nome: 'Baixa sozinho', nota: 'Só nos carros modernos que têm isso: mostra a guia perto da roda. Nos outros ele fica parado.' },
      { valor: 'nao', nome: 'Fica parado', nota: 'Mostra sempre quem vem atrás, em todos os carros.' },
    ], () => (o.espelhoBaixa ? 'sim' : 'nao'), (v) => trocar('espelhoBaixa')(v === 'sim')),
    balanco: escolha<BalancoCamera>('Balanço da câmera', [
      { valor: 'desligado', nome: 'Desligado', nota: 'A câmera anda colada ao carro.' },
      { valor: 'leve', nome: 'Leve', nota: 'Metade do balanço, para quem enjoa.' },
      { valor: 'normal', nome: 'Normal', nota: 'Freada, curva e buraco jogam a cabeça como no carro.' },
    ], () => o.balanco, trocar('balanco')),
    ajuda: escolha<Ajuda>('Ajuda na tela', [
      { valor: 'nenhuma', nome: 'Nenhuma', nota: 'Só o painel do carro, sem sensor nem câmera de ré. Valem os seus olhos e os espelhos.' },
      { valor: 'normal', nome: 'Normal', nota: 'O lugar no minimapa e o sensor de estacionamento. O resto é com você.' },
      { valor: 'completa', nome: 'Completa', nota: 'Passo a passo da manobra, com medidas, planta dos pneus e trajeto.' },
    ], () => o.ajuda, trocar('ajuda')),
    som: escolha<'sim' | 'nao'>('Som', [
      { valor: 'sim', nome: 'Ligado', nota: 'A tecla O liga e desliga no meio do jogo.' },
      { valor: 'nao', nome: 'Desligado', nota: 'A tecla O liga e desliga no meio do jogo.' },
    ], () => (o.som ? 'sim' : 'nao'), (v) => trocar('som')(v === 'sim')),
  };
  naPagina.push(...Object.values(grupos));
  return grupos;
}
