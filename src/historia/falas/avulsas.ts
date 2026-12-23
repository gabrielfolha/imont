/** Pedidos, problemas e entregas das missões geradas. {coisa} e companhia são trocados na hora. */
export const AVULSAS: Record<string, readonly string[]> = {
  'corrida.chamada': ['Nova corrida perto de você. {nome:passageiro} espera na {rua:origem}.', 'Chamarrão! {nome:passageiro}, {rua:origem}. {tarifa}.', 'Alguém precisa de você. E de um carro. {rua:origem}, {tarifa}.'],
  'entrega.pedido': ['Consegue buscar uma encomenda na {rua:origem}? É {tipo}. Pago {tarifa}.', 'Preciso mandar {tipo} pra {rua:destino}. Você vai com cuidado? Pago {tarifa}.', 'Serviço rápido: pegar {tipo} e levar inteiro. A palavra é inteiro. {tarifa}.'],
  'entrega.peguei': ['Vai com carinho, que isso aí não tem segunda via.', 'Tá na mão. Se fizer barulho, para e respira.', 'Prendi com o cinto. O resto é contigo.', 'Põe no banco. Conversa com ele, ajuda.'],
  'entrega.boa': ['Chegou inteiro! Achei que ia vir em capítulos.', 'Olha só, perfeito. Vou pedir sempre pra você.', 'Nem um arranhão. Você existe mesmo?'],
  'entrega.meia': ['Chegou... a maior parte. Obrigado, eu acho.', 'Dá pra aproveitar. Com jeitinho e pouca luz.', 'Hm. Era pra ser um só, né? Vieram vários pedaços.'],
  'entrega.ruim': ['Isso aqui era o quê, mesmo?', 'Vou ficar com a caixa. A caixa tá boa.', 'Bah. Vou dizer pra eles que é moderno.'],
  'entrega.nada': ['Você me entregou um barulho dentro de uma caixa.', 'Obrigado pela lembrança. É só o que sobrou: a lembrança.'],
  'viagem.pedido': ['Tá de carro? Me dá uma carona até a {rua:destino}? Pago {tarifa} e a conversa é grátis.', 'Preciso ir na {rua:destino} e o ônibus me odeia. {tarifa}, pode ser?', 'Carona pra {rua:destino}! Eu ajudo na gasolina: {tarifa}.'],
  'carro.pedido': ['Meu carro tá na {rua:origem} e eu tô na {rua:destino}. Traz ele pra mim? {tarifa}.', 'Esqueci o carro. Sim, o carro. Tá na {rua:origem}. Me traz? {tarifa}.'],
  'carro.chegou': ['Meu nenê! Sentiu minha falta?', 'Veio direitinho. Até o banco tá na mesma posição. Quase.'],
  'carro.raspado': ['Esse risco é novo. Eu conheço os riscos do meu carro pelo nome.', 'Saiu com quatro cantos e voltou com três e meio.'],

  'problema.tanque': ['Ih. O ponteiro da gasolina deitou pra descansar.', 'A luzinha amarela acendeu. Ela não tá aí de enfeite.'],
  'problema.pneu': ['Tá sentindo? O carro tá puxando pra um lado. Pneu.', 'Esse chacoalho aí é pneu baixando. Eu conheço o ritmo.'],
  'problema.mudou': ['Mudei de ideia! Agora é na {rua:novo}. Pode ser?', 'Olha, me chamaram na {rua:novo}. Desvia pra lá?', 'Lembrei que não é aqui. É na {rua:novo}. Desculpa, daí.'],
  'problema.pressa': ['Me ligaram. Vão fechar em {prazo} minutos. Dá?', 'Pintou um atraso. Tenho {prazo} minutos, contando com fé.'],
  'problema.parada': ['Dá uma paradinha na {rua:parada}? É rapidinho, juro.', 'Preciso pegar um negócio na {rua:parada}. Dois minutinhos de relógio.'],
  'problema.pago': ['Voltei! Viu? Foi rapidinho. Trouxe um pastel pra você.', 'Pronto, peguei. Agora sim, toca.'],

  'recusa.ok': ['Beleza, fica pra próxima.', 'Tranquilo, me viro.', 'Tá bom. Vou de ônibus e de mágoa.'],
  'demora.fim': ['Deixa, arrumei outra carona. Ela já chegou, inclusive.', 'Desisti. Vim a pé e emagreci.'],
  'atrasou': ['Fechou. Fecharam na minha cara, com o cadeado sorrindo.', 'Perdi o horário. Ganhei uma história.'],
};
