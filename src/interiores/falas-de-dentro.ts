import type { Feitio } from './planta';

/*
 * O que diz quem está lá dentro ao ver o manobrista entrando. Frase curta e leve: ninguém chama ninguém, ninguém cobra nada, e
 * nada aqui aponta para um lugar que exista.
 */

const CASA = [
  'Opa! O portão ficou aberto de novo, né?', 'Entra, entra. Só não repara a bagunça.', 'Tem café na garrafa. É de ontem, mas tem.',
  'Você é o da internet? Faz três dias que eu espero.', 'Limpa o pé no tapete, por favor.', 'Ué, manobrista agora faz visita?',
  'Se veio buscar o carro, ele não pega desde março.', 'Pode sentar. Menos naquela cadeira, que ela é de enfeite.', 'Chegou bem na hora de me ajudar com a tampa do pote.',
  'Achei que era a encomenda. Fiquei até triste.', 'Fica à vontade, a casa é nossa. Quer dizer, é minha.', 'Se viu um chinelo só por aí, é meu.',
];
const CASA_DE_NOITE = [
  'Boa noite! Chegou bem na hora da novela.', 'Fala baixo que acabaram de dormir.', 'A essa hora? Só se for pra jantar.', 'Apaga a luz quando sair, que a conta veio alta.',
  'Que susto! Achei que era o vento.', 'Já ia trancar. Entra logo que tá esfriando.',
];
const NO_COMODO: Record<string, readonly string[]> = {
  quarto: ['Aí é o quarto, hein. Nem eu arrumo.', 'A cama tá desfeita de propósito. Tá arejando.'],
  banheiro: ['Aperta a descarga e segura, que ela prende.', 'A toalha azul é a de visita.'],
  cozinha: ['Só não acaba com o pudim.', 'A água do filtro tá fresquinha.'],
};
const LOJA = [
  'Bom dia! Fica à vontade.', 'Procurando alguma coisa ou fugindo do sol?', 'À vista tem desconto. Pouco, mas tem.', 'Só olhando? Olhar ainda é de graça.',
  'Se não achar, a gente finge que chega amanhã.', 'Parou o carro direitinho? Que orgulho.', 'Pode mexer, só não desarruma.',
];
const POR_RAMO: Record<string, readonly string[]> = {
  padaria: ['O pão sai daqui a cinco minutinhos. Sempre.', 'O sonho acabou. O de creme, eu digo.'],
  mercado: ['Cestinha fica na entrada!', 'O tomate hoje tá mais caro que gasolina.'],
  bar: ['Hoje a coxinha tá do tamanho do problema.', 'Manobrista aqui só toma suco, hein.'],
  lanchonete: ['Vai no combinado de sempre? Nunca te vi, mas arrisco.'],
  oficina: ['É barulho na frente ou atrás? Todo mundo aponta o lado errado.', 'Fica pronto quinta. Não falei de qual semana.'],
  borracharia: ['Furou de novo? Já é quase sócio.', 'Calibro na hora, a conversa é por fora.'],
  salao: ['Tem horário agora. Só aparar ou mudar de vida?', 'Senta que eu já resolvo essa franja.'],
  escola: ['A aula já começou, mas a carteira do fundo tá livre.'], academia: ['Hoje é dia de perna. Todo dia é, na verdade.'],
  banco: ['Senha, só ali no totem. O totem tá pensando.'], loterica: ['Se ganhar, lembra de mim.'], igreja: ['Pode entrar, tem lugar de sobra na frente.'],
  materiais: ['Cimento é lá atrás. Força nas costas é por sua conta.'], petshop: ['Se latir, é o peixe. Brincadeira.'], papelaria: ['Xerox é ali. Ela funciona quando quer.'],
  escritorio: ['A reunião podia ter sido um recado.'], hotel: ['Quarto com vista só tem para a rua mesmo.'], garagem: ['Vaga aqui é igual herança: dá briga.'],
};
const HALL = ['Bom dia! Vai em qual andar?', 'O elevador tá meio lento, mas sobe.', 'Visita? Avisa que o interfone tá rouco.', 'Encomenda? Deixa ali que eu já perco.'];
const APARTAMENTO = ['Entrou no apartamento errado, mas pode sentar.', 'Achei que era o vizinho reclamando do violão.', ...CASA.slice(1, 7)];
const OBRA = ['Cuidado com a cabeça, que aqui falta tudo.', 'Fica pronto em dois meses. Tá em dois meses desde o ano passado.'];
const GALPAO = ['Cuidado por onde anda, que a arrumação é só semana que vem.', 'Se achar a trena, grita.'];

const TRANCADA = [
  'Ninguém atende. Nem o cachorro.', 'Trancada. O bilhete diz "volto já", e a data é de março.', 'Você bateu. A televisão abaixou. Não vão abrir.',
  'A porta emperrou, e o dono já desistiu dela.', 'Tem um aviso: "usar a outra porta". Não há outra porta.',
];

const um = (l: readonly string[], n: number): string => l[Math.abs(n) % l.length]!;

export function saudacao(feitio: Feitio, ramo: string, noite: boolean, n: number): string {
  if (feitio === 'moradia') return um(noite && n % 3 ? CASA_DE_NOITE : CASA, n);
  if (feitio === 'apartamento') return um(ramo === 'casa' ? (noite && n % 2 ? CASA_DE_NOITE : APARTAMENTO) : POR_RAMO.escritorio!, n);
  if (feitio === 'hall') return noite && n % 2 ? 'Boa noite! Vai em qual andar?' : um(HALL, n);
  if (feitio === 'obra') return um(OBRA, n);
  const dela = POR_RAMO[ramo] ?? [];
  if (feitio === 'galpao') return um([...dela, ...GALPAO], n);
  const todas = feitio === 'nave' ? dela : [...dela, ...dela, ...LOJA];
  return um(todas, n).replace('Bom dia', noite ? 'Boa noite' : 'Bom dia');
}

/** O que se ouve ao entrar noutro cômodo da casa de alguém; nulo quando não há o que dizer. */
export const noComodo = (papel: string, n: number): string | null => (NO_COMODO[papel] ? um(NO_COMODO[papel], n) : null);
export const trancada = (n: number): string => um(TRANCADA, n);
