// O que vai escrito na fachada de um comércio de verdade. Entra o nome como o cadastro ou o mapa o trazem; sai o nome em grafia
// normal, ou só o ramo ("Advocacia", "Salão de Beleza"), ou nada. As regras de quem não aparece com nome:
//  - nome completo de gente, em qualquer ramo, e qualquer nome próprio em consultório, escritório e serviço de profissional;
//  - saúde mental, assistência social, abrigo, delegacia e presídio: nem o nome nem o ramo;
//  - endereço em que o cadastro também tem moradia (quem decide é enderecos.mjs, que sabe o endereço).
// Na dúvida, fica o ramo: uma palavra que não é de dicionário nem parece marca conta como sobrenome.
import { COM_ACENTO, COMUNS, ERROS, GENTE } from './palavras.mjs';

export const semAcento = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();

const GRAFIA = new Map([...Object.values(ERROS).flatMap((p) => p.split(' ')), ...COMUNS].map((p) => [semAcento(p).replace(/-/g, ''), p]));
const MIUDAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'A', 'O', 'EM', 'NA', 'NO', 'NAS', 'NOS', 'PARA', 'COM', 'AO', 'AOS', 'POR', 'SOB', 'OS', 'AS', 'DI', 'DEL', 'DELLA']);
/** Partículas de sobrenome: "Dalla Costa" é um sobrenome só. */
const PARTICULAS = new Set(['DE', 'DA', 'DO', 'DAS', 'DOS', 'DAL', 'DALLA', 'DALA', 'DI', 'DEL', 'DELLA', 'VAN', 'VON', 'LA']);
/** Palavras de dicionário que depois de um nome próprio são sobrenome. */
const TAMBEM_SOBRENOME = new Set('SANTOS RAMOS PINHEIRO PINHEIROS LEITE REIS OLIVA RIBEIRA JESUS VALE SERRA MONTE CRUZ LUZ PAZ ROSAS PRATA NETO JUNIOR FILHO GUIA BRANCO PRETO FLORES LEAO TORRES CASTELO PROENCA CORDEIRO MATO BRASIL VILLA VILA MOURA'.split(' '));
/** Numa placa de advogado ou de dentista, estas são o sobrenome dele, e não a palavra. */
const SO_SOBRENOME = new Set('PAES FIM CRUZ REIS RAMOS LEITE PINHEIRO MOURA PROENCA CORDEIRO TORRES FLORES PRETO LEAO ROSAS'.split(' '));
const DE_PLACA = /\b(ADVO\w*|ODONTO\w*|DENT\w*|CONTAB\w*|ARQUITET\w*|MEDIC\w*|FISIO\w*)\b/;
const TITULOS = new Set('DR DRA DOUTOR DOUTORA PROF PROFESSOR PROFESSORA SR SRA PE PADRE FREI PASTOR DOUT'.split(' '));
/** Antes de nome próprio, é santo e não vizinho. */
const SANTOS = new Set(['SAO', 'SANTA', 'SANTO', 'SAN', 'DOM', 'NOSSA']);
/** Sai do fim ou do meio: tipo de empresa e o que não é nome. */
const SOBRA = new Set('EIEF LTDA ME EPP EIRELI MEI CNPJ SA MATRIZ FILIAL ESTABELECIMENTO EMPRESA'.split(' '));
const PARECE_MARCA = /TEC|MAQ|FARMA|PATO|DUCK|^SUL|SUL$|LAVA|CELL|CAR$|MEC$|AGRO|AUTO|ELETRO|INFO|FLEX|LUX$|PLAST|GRAF|MIX|NET$|SOFT|SPORT|FIT$|^BIO|COOP|^UNI|VET$|DOG|FRIO|OESTE|NORTE$|HIDRO|FISIO|ODONTO|CRED|INOX|METAL|CONSTRU|SAT$|SOLAR|DIESEL|PNEU|BURG|SUSHI|LANCH|PIZZA|MODA|HAIR|BIJU|\d/;

const RESERVADO = /\b(PSICO\w*|PSCICO\w*|PSIQ\w*|PSICAN\w*|CAPS|SAUDE MENTAL|TERAPEUT\w*|DEPENDENTES?|ALCOOLIC[AO]S|NARCOTIC[AO]S|REABILITACAO|CRAS|CREAS|ASSIST\w* SOCIAL|ACAO SOCIAL|CENTRO SOCIAL|SERVICO SOCIAL|PROMOCAO SOCIAL|SECRETARIA D[AE] FAMILIA|ABRIGO|ALBERGUE|CASA LAR|LAR D[EOA]S?|ASILO|IDOSOS?|ACOLH\w*|CONVIVENCIA|CASA DE PASSAGEM|ORFANATO|DELEGACIA|POLICIA|PRESIDIO|CADEIA|PENITENCIARIA|DETENCAO|CENSE|DEPEN|CONSELHO TUTELAR|MATERNIDADE|HIV|AIDS|DEFIC\w+|APAE|CASA DE APOIO|REINTEGRACAO|SEGURANCA PUBLICA|PERICIA|SOS VIDA|CANCER|FUNDA\w*BEM|FILANTROPIC[AO]|BENEFICENTE|CEMITERIO D?A? ?FAMILIA|CENTRAL DE OBITOS|CANDOMBLE|UMBANDA|TERREIRO)\b/;
const VAGO = /\b(VAG[AO]S?|VAZI[AO]S?|DESOCUPAD[AO]S?|DESATIVAD[AO]S?|FECHAD[AO]S?|INATIV[AO]S?|ALUGA(R|M|SE)?|ABANDONAD[AO]S?|SEM USO|COMITE ELEITORAL)\b/;
const SEM_NOME = /^NAO TEM$|\b(MORAVA|DATA BASE|MENSALISTA)\b|\b(SEM|NAO TEM) (NOME|NONE|IDENTIFICACAO|DENOMINACAO|PLACA|LETREIRO)\b|\bNAO (IDENTIFICADO|INFORMADO)\b/;
/** Lavoura e criação: não há loja nenhuma ali. */
const ROCA = /\b(SOJA|LEITE|LEITERIA|AVIARIOS?|GRANJA|LAVOURAS?|GADO|MILHO|PLANTA(CAO|COES)|PASTO|PASTAGEM|SUINOS|CHIQUEIRO|ESTABULO|ESTREBARIA|CURRAL|INCUBATORIO|ENCUBATORIO|GALINHEIRO|POMAR|FUMO|PISCICULTURA|ACUDE|SILO|ROCA)\b/;

/** Loja que leva a marca do carro que vende: carro no jogo não tem marca, e a fachada dele também não. */
const DE_CARRO = /\b(AUDI|BMW|CHERY|CHEVROLET|CITROEN|DUCATI|FIAT|FORD|HONDA|HYUNDAI|IVECO|JEEP|KAWASAKI|KIA|MITSUBISHI|NISSAN|PEUGEOT|PEGEUT|RENAULT|SCANIA|SUZUKI|TOYOTA|VOLKSWAGEN|VOLVO|YAMAHA)\b/;

/** Ramos em que o nome próprio é o de um profissional, e não o de uma loja. */
const DE_PROFISSIONAL = new Set(['clinica', 'escritorio']);
const FILIACAO = new Set(['SANTOS', 'JUNIOR', 'FILHO', 'NETO', 'NETTO', 'SOBRINHO']);
/** Sem uma destas, o nome de uma clínica não diz do que ela trata, e pode ser do que não se conta. */
const DE_SAUDE = /^(CLINI|ODONT|DENT|ORAL|ORTO|LABOR|FISIO|MEDIC|SAUDE|HOSPIT|UPA$|UNIMED|RADIO|DIAGN|VACIN|PILATES|NUTRI|MASS|OFTALM|CIRURG|AMBULAT|POSTO$|URO|EXAME|ULTRA|FARMAC|OCULOS$|ESTETIC|COLETA$)/;
const PROFISSIONAL = /\b(ADVO\w*|ODONTO\w*|DENT\w*|CONTAB\w*|CONTADOR\w*|ARQUITET\w*|ENGENH\w*|MEDIC\w*|FISIO\w*|CORRETOR\w*|PERSONAL|NUTRI\w*|MASSO\w*|MASSAGE\w*|TERAP\w*|ESTETICISTA|FONO\w*|CONSULT\w*|DR|DRA|TABELI\w*|CARTORIO|DESPACHANTE\w*|FOTOGRAF\w*|COSTUR\w*|PINTOR|ELETRICISTA|MANICURE|PEDICURE|PSI\w*)\b/;

/** O nome cru em palavras maiúsculas sem acento, já com a grafia errada acertada. */
export const corrigir = (nome) => (semAcento(nome).replace(/&/g, ' E ').replace(/['’´`.]/g, '').replace(/\bN ?S(RA)? (?=D[AEO]S? )/, 'NOSSA SENHORA ').replace(/^CADA (?=D[AEO]S? )/, 'CASA ')
  .replace(/\bMATERIA(L|IS)? ELETRICOS?\b/, 'MATERIAIS ELETRICOS').replace(/\bB[OA] BRASIL$/, 'DO BRASIL').replace(/ SEM D\w?$/, '').replace(/\bDO EVANG\b/, 'DO EVANGELHO').replace(/\bIGREJA EVANG\b/, 'IGREJA EVANGELICA').match(/[A-Z0-9]+/g) ?? [])
  .flatMap((p) => (Object.hasOwn(ERROS, p) ? semAcento(ERROS[p]).replace(/-/g, '').split(' ') : p)).join(' ');

const particula = (p) => PARTICULAS.has(p) || p === 'E';
const conhecida = (p) => GRAFIA.has(p) || MIUDAS.has(p);
const sigla = (p) => p.length <= 4 && !/[AEIOUY]/.test(p);

/** Que palavras são de um nome de gente: devolve o conjunto dos índices. */
function deGente(p, profissional, religioso) {
  const fora = new Set();
  const placa = DE_PLACA.test(p.join(' '));
  const suspeita = (i) => (placa && SO_SOBRENOME.has(p[i]) && !SANTOS.has(p[i - 1])) || (GENTE.has(p[i]) && !(religioso && p[i] === 'BATISTA')) || (!conhecida(p[i]) && !sigla(p[i]) && !/^\d+$/.test(p[i]));
  for (let i = 0; i < p.length; i++) {
    if (TITULOS.has(p[i]) || (profissional && FILIACAO.has(p[i]) && !SANTOS.has(p[i - 1]))) { fora.add(i); continue; }
    if (!suspeita(i) && !(p[i].length === 1 && !MIUDAS.has(p[i]) && i + 1 < p.length && suspeita(i + 1))) continue;
    // a corrida: nomes seguidos, com as partículas entre eles
    const corrida = [i];
    let j = i + 1;
    for (; j < p.length; j++) {
      if (suspeita(j) || (TAMBEM_SOBRENOME.has(p[j]) && corrida.some((k) => GENTE.has(p[k]))) || (p[j].length === 1 && !MIUDAS.has(p[j]))) corrida.push(j);
      else if (!(PARTICULAS.has(p[j]) && j + 1 < p.length && (suspeita(j + 1) || (TAMBEM_SOBRENOME.has(p[j + 1]) && corrida.some((k) => GENTE.has(p[k])))))) break;
    }
    const santo = i > 0 && SANTOS.has(p[i - 1]);
    const doutor = i > 0 && TITULOS.has(p[i - 1]);
    const nome = corrida.some((k) => GENTE.has(p[k]));
    const marcas = corrida.filter((k) => !GENTE.has(p[k]) && PARECE_MARCA.test(p[k])).length;
    const gente = santo ? corrida.length > 2 : doutor || (profissional ? marcas < corrida.length : corrida.length >= 2 && (nome || marcas < corrida.length));
    if (gente) for (let k = i; k < j; k++) fora.add(k);
    i = j - 1;
  }
  return fora;
}

function escrever(palavras) {
  const texto = palavras.map((p, i) => {
    // "A e N", "M e M": letra sozinha ao lado do "e" é inicial. Na igreja, "Deus é Amor" vem sem acento
    if (p === 'E' && /^(DEUS AMOR|JESUS O|SENHOR DEUS)$/.test(`${palavras[i - 1]} ${palavras[i + 1]}`)) return 'é';
    if (['A', 'O'].includes(p) && ((palavras[i + 1] === 'E' && palavras[i + 2]?.length === 1) || (palavras[i - 1] === 'E' && palavras[i - 2]?.length === 1))) return p;
    if (i && MIUDAS.has(p)) return p.toLowerCase();
    return COM_ACENTO[p] ?? GRAFIA.get(p) ?? (sigla(p) || /\d/.test(p) ? p : p[0] + p.slice(1).toLowerCase().replace(/acao$/, 'ação').replace(/ao$/, 'ão'));
  }).join(' ');
  return texto[0].toUpperCase() + texto.slice(1);
}

const aparar = (p) => {
  // a mesma palavra duas vezes seguidas é repetição de quem anotou
  for (let i = p.length - 1; i > 0; i--) if (p[i] === p[i - 1] || p[i] + 'S' === p[i - 1]) p.splice(i, 1);
  while (p.length && (MIUDAS.has(p.at(-1)) || (p.length > 1 && ['NOSSA', 'SAO'].includes(p.at(-1))) || (p.length > 1 && /^\d+$/.test(p.at(-1)) && p.at(-1) !== '24'))) p.pop();
  while (p.length && ['DE', 'DA', 'DO', 'DAS', 'DOS', 'E', 'EM', 'NA', 'NO'].includes(p[0])) p.shift();
  return p;
};

/** Mais que isto não se lê numa testeira. */
const COMPRIDO = 32;
/** O que não termina um letreiro cortado ("Unidade da Família Novo"). */
const PENDURADA = new Set('SO UM UMA QUE NOVO NOVA SAO SANTO SANTA NOSSA BOM BOA VILA SETOR PATO UNIDADE COMERCIO REVENDA GRUPO'.split(' '));
function encurtar(p) {
  while (p.length > 2 && escrever(p).length > COMPRIDO) {
    // sai primeiro o segundo ramo ("Restaurante e Lanchonete Fulana"), que o nome é o que identifica; depois, o fim
    const k = p.findLastIndex((q, i) => i > 0 && GENERICAS.has(q));
    if (k > 0 && p.some((q) => !GENERICAS.has(q) && !MIUDAS.has(q))) p.splice(MIUDAS.has(p[k - 1]) ? k - 1 : k, MIUDAS.has(p[k - 1]) ? 2 : 1);
    else do p.pop(); while (p.length > 2 && PENDURADA.has(p[p.length - 1]));
    aparar(p);
  }
  return p;
}

const DE_IGREJA = /\b(IGREJA|CAPELA|PAROQUIA\w*|CATEDRAL|MATRIZ|TEMPLO|CONGREGACAO|ASSEMBLEIA|MINISTERIO|MISSAO|COMUNIDADE|SANTUARIO|EVANG\w*|BATISTA|ESPIRITA|LUTERANA|SALAO DO REINO|SEMINARIO|MITRA|DIOCESE|JESUS|CRISTO)\b/;
const DE_GENTE_GRANDE = /\b(UNIVERSI\w*|FACULDADE\w*|UNI(?!AO\b|DADE|DOS?\b|DAS?\b)[A-Z]{3,}|UTFPR|IFPR|CEEBJA|SENAC|SENAI|SENAT|PROFISSIONAL|PROFISSIONALIZANTE|TECNIC[AO]S?)\b/;
/** Escola de criança, da creche ao colégio, não leva nome: só o que ela é. `null` se não for uma. */
function deCrianca(n, tipo) {
  if (/\bCMEI\b/.test(n)) return 'CMEI';
  if (/\b(CRECHE|BERCARIO)\b/.test(n)) return 'Creche';
  if (/\b(ESCOLA|EDUCACAO|ENSINO|RECREACAO|ESCOLINHA)\b.*\b(INFANTIL|KIDS|MATERNAL|INFANCIA)\b|\b(INFANTIL|KIDS|MATERNAL)\b.*\b(ESCOLA|EDUCACAO|ENSINO)\b/.test(n)) return /\b(LINGUAS|IDIOMAS|INGLES)\b/.test(n) ? 'Escola de Línguas' : 'Escola Infantil';
  if (tipo !== 'escola' || DE_GENTE_GRANDE.test(n)) return null;
  if (/\bINFANTIL\b/.test(n)) return 'Escola Infantil';
  const rede = /\bMUNICIPAL\b/.test(n) ? ' Municipal' : /\bESTADUAL\b/.test(n) ? ' Estadual' : '';
  return `${/\bCOLEGIO\b/.test(n) ? 'Colégio' : 'Escola'}${rede}`;
}

/** Palavra que distingue um lugar do outro: nem ramo, nem partícula. */
export const marcante = (p) => p.length > 2 && !GENERICAS.has(p) && !MIUDAS.has(p) && !['PATO', 'BRANCO', 'SAO', 'SANTA', 'SANTO', 'DEUS'].includes(p);

/** O que não diz o que se faz ali: letreiro escrito só com isto não existe na rua, e a fachada fica sem nenhum. */
const VAZIAS = new Set(('LOJA LOJAS SALA SALAS COMERCIO COMERCIAL COMERCIAIS SERVICO SERVICOS PRESTADORA PRESTADOR PRESTACAO ESCRITORIO ESCRITORIOS PREDIO EDIFICIO CASA CENTRO GERAL ESTABELECIMENTO EMPREENDIMENTO EMPREENDIMENTOS '
  + 'INDUSTRIA FABRICA DEPOSITO DEPOSITOS BARRACAO GALPAO PAVILHAO SALAO PRODUTOS PRODUTO VENDA VENDAS REVENDA REVENDEDORA REPRESENTACOES ADMINISTRATIVO ADMINISTRACAO SOCIEDADE UNIDADE SEDE INSTITUTO EDUCACAO ESPORTE JUSTICA').split(' '));
/** Vale por si num escritório: "Escritório de Advocacia" se escreve "Advocacia". */
const DE_ESCRITORIO = /^(ADVOCACIA|CONTABILIDADE|ARQUITETURA|ENGENHARIA|IMOBILIARIA|IMOVEIS|SEGUROS|CONSULTORIA|ASSESSORIA|DESPACHANTE|TOPOGRAFIA)$/;
/** Fica nos fundos ou é o depósito de outro: não há fachada com letreiro. */
const SEM_FRENTE = /\b(DEPOSITOS?|ESTOQUE)$|^CONTINUACAO\b|^DEPOSITOS? (?!(DE )?(BEBIDAS|GAS|TINTAS|MATERIA(L|IS)|MADEIRAS?|AREIA|FERRAGENS|FRUTAS|RACAO|SEMENTES|ALIMENTOS)\b)/;

/** Tira do começo e do fim o que é jeito de quem anotou falar do lugar, e não o que está escrito nele. */
function enxugar(p) {
  const de = (q) => ['DE', 'DO', 'DA', 'DOS', 'DAS', 'E', 'EM', 'PARA'].includes(q);
  if (p[0] === 'QUE' && p[1] === 'VENDE') p = p.slice(2);
  const lado = p.findIndex((q, i) => q === 'AO' && p[i + 1] === 'LADO');
  if (lado > 0) p = p.slice(0, lado);
  if (p.length > 1 && p.at(-1) === 'FUNDOS') p = p.slice(0, -1);
  // "Comércio de Bebidas" é "Bebidas"; "Comércio Varejista Fulano", "Fulano"
  if (/^(COM|COMERCIO)$/.test(p[0] ?? '')) {
    let k = 1;
    while (/^(VAREJISTA|ATACADISTA|E|VENDA|VENDAS)$/.test(p[k] ?? '')) k++;
    if (de(p[k])) k++;
    if (k > 1 && p.length > k) p = p.slice(k);
  }
  if (p[0] === 'ESCRITORIO' && p.length > 1) {
    const r = p.slice(de(p[1]) ? 2 : 1);
    if (DE_ESCRITORIO.test(r[0]) || r.some((q) => !conhecida(q))) p = r;
    else if (!/^(CONTABIL|JURIDICO|CENTRAL|REGIONAL|MODELO)$/.test(r[0])) p = [];
  }
  if (/^(LOJAS?|SALAS?|SERVICOS?|VENDAS?)$/.test(p[0] ?? '') && p.length > 1) {
    const k = de(p[1]) ? 2 : 1;
    if (p[k] && (k === 2 ? conhecida(p[k]) : GENERICAS.has(p[k]))) p = p.slice(k);
  }
  // dois donos antes do ramo ("Fulano e Beltrano Chapas") e o segundo dono depois dele ("Tattoo e Beltrano")
  const dono = (q) => q && q.length > 2 && !conhecida(q) && !PARECE_MARCA.test(q);
  if (p[1] === 'E' && dono(p[0]) && dono(p[2]) && p.length > 3 && p.slice(3).every(conhecida)) p = p.slice(3);
  const e = p.lastIndexOf('E');
  if (e > 0 && e === p.length - 2 && dono(p[e + 1]) && p.slice(0, e).every((q) => GENERICAS.has(q) || MIUDAS.has(q))) p = p.slice(0, e);
  // sigla presa por um "e" a palavras de dicionário não é o nome de nada
  if (p[1] === 'E' && sigla(p[0]) && p.length > 3 && p.slice(2).every((q) => q.length > 2 && conhecida(q))) p = p.slice(2);
  // letras soltas no fim, depois do ramo
  if (p.length > 3 && GENERICAS.has(p[0]) && p.at(-1).length === 1 && p.slice(-3).filter((q) => q.length === 1).length > 1) while (p.length > 1 && (p.at(-1).length === 1 || MIUDAS.has(p.at(-1)))) p = p.slice(0, -1);
  // "2ª Igreja", "7ª do Evangelho": o número da congregação
  if (/^\d$/.test(p[0] ?? '') && (/^(IGREJA|EVANGELHO)$/.test(p[1] ?? '') || de(p[1]))) p = p.slice(1);
  if (p[0] === '02') p = ['O2', ...p.slice(1)];
  return aparar([...p]);
}
const soVazias = (p) => p.every((q) => VAZIAS.has(q) || MIUDAS.has(q));

/**
 * `tipo` é o ramo que o nome sugere ('loja' se nenhum). Devolve { situacao, texto }:
 *  'nome'   o letreiro é o nome do lugar;
 *  'ramo'   só o ramo: `texto` traz o que o cadastro diz do ramo, ou '' para a palavra de sempre daquele tipo;
 *  'vago'   sala fechada; 'comum' prédio sem letreiro; 'nada' não há comércio ali.
 */
export function letreiro(nome, tipo, religioso = false) {
  // primeiro nome solto não vai no letreiro
  const p = corrigir(nome).split(' ').filter((q, i, l) => q && !SOBRA.has(q) && (q !== 'GABRIEL' || l[i - 1] === 'SAO'));
  const n = p.join(' ');
  if (RESERVADO.test(n)) return { situacao: 'comum', texto: '' };
  // lugar de adulto: o motel mostra só a palavra, e a loja fica com a fachada sem letreiro
  if (/\bMOTEL\b/.test(n)) return { situacao: 'ramo', texto: 'Motel' };
  if (/\bSEX ?SHOP\b/.test(n)) return { situacao: 'comum', texto: '' };
  const crianca = deCrianca(n, tipo);
  if (crianca !== null) return { situacao: 'ramo', texto: crianca };
  // casa religiosa sem palavra de igreja pode ser abrigo ou retiro
  if (tipo === 'igreja' && !DE_IGREJA.test(n)) return { situacao: 'ramo', texto: '' };
  if (ROCA.test(n) && ['loja', 'galpao', 'nada', 'agropecuaria'].includes(tipo)) return { situacao: 'nada', texto: '' };
  if (SEM_NOME.test(n)) return tipo === 'loja' || tipo === 'escritorio' ? { situacao: 'vago', texto: '' } : { situacao: 'ramo', texto: '' };
  // "o antigo mercado tal" é como o vizinho chama, e não o que está escrito
  if (/\bANTIG[AO]\b/.test(n)) return { situacao: 'ramo', texto: '' };
  if (VAGO.test(n)) return { situacao: 'vago', texto: '' };
  if (SEM_FRENTE.test(n)) return { situacao: 'comum', texto: '' };
  if (DE_CARRO.test(n)) return { situacao: 'ramo', texto: '' };
  // só dois sobrenomes ("Fulano e Beltrano"), ou uma palavra comprida que juntou várias: não dá para saber o que é
  if (tipo === 'loja' && p.length === 3 && p[1] === 'E' && !conhecida(p[0]) && !conhecida(p[2])) return { situacao: 'ramo', texto: '' };
  if (p.some((q) => q.length > 14 && !conhecida(q))) return { situacao: 'ramo', texto: '' };
  // "Fulano E Sobrenome" pode ser um nome só, com a inicial do meio
  const estranha = (q) => q && !conhecida(q) && !GENTE.has(q);
  if (p.some((q, i) => q === 'E' && ((GENTE.has(p[i - 1]) && estranha(p[i + 1])) || (estranha(p[i - 1]) && GENTE.has(p[i + 1]))))) return { situacao: 'ramo', texto: '' };
  const profissional = DE_PROFISSIONAL.has(tipo) || PROFISSIONAL.test(n);
  const fora = deGente(p, profissional, religioso);
  const resto = encurtar(enxugar(aparar(p.filter((q, i) => !fora.has(i) && !(particula(q) && (fora.has(i - 1) || fora.has(i + 1)))))));
  // o "e" que ligava a sigla a um ramo já cortado
  if (resto.length > 3 && resto[1] === 'E' && /^[A-Z]{2,3}$/.test(resto[0]) && conhecida(resto[2])) resto.splice(1, 1);
  // sobra alguma palavra que não é de dicionário? Então é nome; se só há palavras de ramo, é descrição
  const proprio = resto.some((q) => !conhecida(q));
  if (tipo === 'clinica' && !resto.some((q) => DE_SAUDE.test(q) || /CLINIC/.test(q))) return { situacao: 'ramo', texto: '' };
  if (!resto.length || (resto.length === 1 && resto[0].length < 3) || (resto.length === 1 && GENTE.has(resto[0]))) return { situacao: 'ramo', texto: '' };
  // uma qualidade sozinha ("Saúde", "Elétricos") não é letreiro
  if ((resto.length === 1 && SOZINHA.has(resto[0])) || soVazias(resto)) return { situacao: 'ramo', texto: '' };
  const texto = escrever(resto);
  if (fora.size) {
    // do que sobrou sem o nome da pessoa só serve o que diz o ramo: "Fulano Fim Advogados" é "Advocacia", e não "Fim"
    if (tipo === 'loja' || proprio) return { situacao: 'ramo', texto: '' };
    const dela = aparar(resto.filter((q) => !/^(ASSOCIAD[OA]S?|ADVOGADOS|SOCIEDADE)$/.test(q)));
    const serve = resto.includes('ADVOGADOS') ? (q) => PROFISSIONAL.test(q) : (q) => !VAZIAS.has(q) && !MIUDAS.has(q) && !TAMBEM_SOBRENOME.has(q) && !SO_SOBRENOME.has(q);
    return { situacao: 'ramo', texto: dela.some(serve) && !(dela.length === 1 && SOZINHA.has(dela[0])) ? escrever(dela) : resto.includes('ADVOGADOS') ? 'Advocacia' : '' };
  }
  if (tipo === 'loja' && resto.every((q) => GENERICAS.has(q) || MIUDAS.has(q))) return { situacao: 'ramo', texto: '' };
  return { situacao: resto.every((q) => GENERICAS.has(q) || MIUDAS.has(q)) ? 'ramo' : 'nome', texto };
}

const SOZINHA = new Set('CAR STORE UNIVERSITARIO SECRETARIA SISTEMAS TECNOLOGIA SOFTWARE DESIGN DELIVERY ATACADO BANANAS CHURRASQUEIRA AREA INSTITUTO FIM CRUZ BOLA AUTO MAKE SAUDE UNIDADE ELETRICOS ELETRICAS USADOS NOVOS FEMININA INFANTIL COMERCIAL COMERCIAIS TECNICA GERAL PUBLICO PUBLICA MUNICIPAL ESTADUAL SERVICO SERVICOS VENDA VENDAS PRODUTOS EQUIPAMENTOS MANUTENCAO SEDE SALA SALAS LOJA LOJAS COMERCIO ALMOXARIFADO DEPOSITOS ESTOQUE FACHADA ENTULHOS ENCOMENDAS SECADOR REFEITORIO ESCRITORIOS SEGURANCA TRANSPORTE METAL ANTENA CANIL PORAO EDICULA ORIENTAR FAST HAPPY TOP CLUB COMPANY RISE RESULT EMAGRECIMENTO'.split(' '));

/** Palavras que dizem só o ramo. Um letreiro feito só delas é descrição de quem visitou, e não o nome da casa. */
const GENERICAS = new Set(('LOJA LOJAS SALA SALAS COMERCIO COMERCIAL COMERCIAIS CASA ESCRITORIO DEPOSITO BARRACAO GALPAO PAVILHAO PREDIO EDIFICIO GARAGEM SALAO BELEZA ESTETICA CABELEIREIRO CABELEIREIRA CABELEIREIROS CABELEREIRO BARBEARIA BAR LANCHONETE RESTAURANTE MERCADO MERCEARIA MERCADINHO SUPERMERCADO PADARIA PANIFICADORA CONFEITARIA FARMACIA OFICINA MECANICA AUTO PECAS CHAPEACAO PINTURA FUNILARIA BORRACHARIA PNEUS LAVACAR LAVAGEM '
  + 'ROUPAS ROUPA CALCADOS CONFECCOES CONFECCAO MODA MODAS FEMININA INFANTIL COSTURA COSTUREIRA MOVEIS USADOS NOVOS ESTOFADOS COLCHOES CELULARES CELULAR INFORMATICA ELETRONICA ELETRONICOS ASSISTENCIA TECNICA CONSERTO CONSERTOS CHAVEIRO PAPELARIA LIVRARIA GRAFICA BAZAR PRESENTES UTILIDADES MATERIAIS MATERIAL CONSTRUCAO TINTAS FERRAGENS ELETRICA ELETRICO HIDRAULICA VIDRACARIA MARMORARIA MADEIREIRA '
  + 'SERRALHERIA MARCENARIA METALURGICA TORNEARIA INDUSTRIA FABRICA CLINICA CONSULTORIO ODONTOLOGIA ODONTOLOGICO ODONTOLOGICA DENTISTA MEDICO MEDICA MEDICINA LABORATORIO FISIOTERAPIA PILATES ACADEMIA PET SHOP VETERINARIA VETERINARIO AGROPECUARIA ADVOCACIA ADVOGADOS CONTABILIDADE CONTABIL IMOBILIARIA IMOVEIS ENGENHARIA ARQUITETURA DESPACHANTE SEGUROS CORRETORA CONSTRUTORA IGREJA CAPELA TEMPLO EVANGELICA CATOLICA ESCOLA COLEGIO CRECHE '
  + 'HOTEL POUSADA PENSAO MOTEL POSTO COMBUSTIVEL COMBUSTIVEIS GASOLINA ESTACIONAMENTO VEICULOS AUTOMOVEIS REVENDA MOTOS CARROS BANCO LOTERICA OTICA RELOJOARIA JOALHERIA SORVETERIA PASTELARIA PIZZARIA CHURRASCARIA LANCHES SORVETES ACOUGUE FRUTEIRA BEBIDAS DISTRIBUIDORA TRANSPORTADORA TRANSPORTES FLORICULTURA LAVANDERIA BRECHO TATUAGEM TATTOO STUDIO ESTUDIO FOTOGRAFIA FESTAS EVENTOS ASSOCIACAO SINDICATO CLUBE GINASIO '
  + 'QUADRA ESPORTES CAMPO SEDE SERVICOS SERVICO MAQUINAS EQUIPAMENTOS AGRICOLAS ALIMENTOS PRODUTOS VENDA VENDAS LOCACAO MANUTENCAO CURSOS CURSO INGLES IDIOMAS MUSICA DANCA MASSAGEM MASSOTERAPIA NUTRICAO RECICLAGEM FERRO VELHO PUBLICO PUBLICA MUNICIPAL ESTADUAL COMUNITARIO COMUNITARIA CENTRO SAUDE').split(' '));
