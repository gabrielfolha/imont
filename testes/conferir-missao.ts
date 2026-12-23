import { ELENCO } from '../src/historia/elenco';
import { falar } from '../src/historia/falas';
import { COMUM } from '../src/historia/missoes/vida';
import type { Acontecimento, Condicao, Efeito, Missao } from '../src/historia/tipos';

/** Todas as listas de efeitos e condições de uma missão, em qualquer profundidade. */
function varrer(m: Missao): { efeitos: Efeito[]; condicoes: Condicao[] } {
  const efeitos: Efeito[] = [];
  const condicoes: Condicao[] = [];
  const cond = (c: Condicao): void => {
    condicoes.push(c);
    if ('e' in c) c.e.forEach(cond);
    else if ('ou' in c) c.ou.forEach(cond);
    else if ('nao' in c) cond(c.nao);
  };
  const faz = (l: readonly Efeito[]): void => l.forEach((e) => {
    efeitos.push(e);
    if ('pergunta' in e) e.opcoes.forEach((o) => faz(o.faz ?? []));
    if ('julga' in e) e.julga.forEach((j) => (j.quando && cond(j.quando), faz(j.faz)));
  });
  const ac = (l: readonly Acontecimento[]) => l.forEach((a) => (cond(a.quando), faz(a.faz)));
  for (const c of Object.values(m.cenas)) {
    faz(c.entra ?? []);
    ac(c.acontece);
  }
  ac(m.sempre ?? []);
  return { efeitos, condicoes };
}

/** Confere que tudo que uma missão cita existe. Devolve o que não existe. */
export function conferir(m: Missao): string[] {
  const erros: string[] = [];
  const { efeitos, condicoes } = varrer(m);
  const lugares = new Set([...Object.keys(m.lugares), ...Object.keys(COMUM.lugares)]);
  const quem = (id: string) => id in ELENCO || !!m.pessoas?.[id]?.nome || erros.push(`pessoa ${id}`);
  const lugar = (id: string) => lugares.has(id) || erros.push(`lugar ${id}`);
  const coisa = (id: string) => id in (m.coisas ?? {}) || erros.push(`coisa ${id}`);
  const carro = (id: string) => id === 'meu' || id in (m.carros ?? {}) || erros.push(`carro ${id}`);
  const texto = (t: string) => {
    if (t.startsWith('@') && !falar.tem(t.slice(1))) erros.push(`fala ${t}`);
    for (const [, tipo, id] of t.matchAll(/\{(\w+)(?::([\w-]+))?\}/g)) {
      if (tipo === 'rua' || tipo === 'lugar') id && lugar(id);
      else if (tipo === 'nome') quem(id!);
      else if (['conta', 'perdeu', 'total'].includes(tipo!)) coisa(id!);
      else if (!['tarifa', 'estrelas', 'batidas', 'minutos', 'saldo'].includes(tipo!)) erros.push(`marcador {${tipo}}`);
    }
  };
  quem(m.de);
  texto(m.convite);
  if (!m.cenas[m.comeca]) erros.push(`cena ${m.comeca}`);
  for (const c of Object.values(m.cenas)) texto(c.assunto);
  for (const f of Object.values(m.finais)) {
    texto(f.texto);
    Object.keys(f.relacao ?? {}).forEach((q) => q in ELENCO || erros.push(`relação com ${q}`));
  }
  for (const e of efeitos) {
    if ('diz' in e) (quem(e.diz), texto(e.fala));
    if ('recado' in e) (quem(e.de), texto(e.recado));
    if ('pergunta' in e) (quem(e.de), texto(e.pergunta), e.senao && !e.opcoes.some((o) => o.id === e.senao) && erros.push(`opção ${e.senao}`));
    if ('cena' in e && !m.cenas[e.cena]) erros.push(`cena ${e.cena}`);
    if ('destino' in e) (typeof e.destino === 'string' ? [e.destino] : e.destino).forEach(lugar);
    if ('troca' in e) (lugar(e.troca), lugar(e.por));
    if ('espera' in e) (quem(e.espera), lugar(e.em), e.com?.forEach(coisa));
    if ('desce' in e) (quem(e.desce), lugar(e.em));
    if ('poe' in e) coisa(e.poe);
    if ('tira' in e) coisa(e.tira);
    if ('gasta' in e) coisa(e.gasta);
    if ('poeCarro' in e) (carro(e.poeCarro), lugar(e.em));
    if ('tiraCarro' in e) carro(e.tiraCarro);
    if ('relacao' in e && !(e.relacao in ELENCO)) erros.push(`relação com ${e.relacao}`);
    if ('fim' in e && !m.finais[e.fim]) erros.push(`final ${e.fim}`);
  }
  const fins = new Set(efeitos.flatMap((e) => ('fim' in e ? [e.fim] : [])));
  for (const f of Object.keys(m.finais)) if (!fins.has(f)) erros.push(`final ${f} nunca acontece`);
  const feitas = new Set(efeitos.flatMap((e) => ('marca' in e ? [e.marca] : 'pergunta' in e ? e.opcoes.map((o) => `escolheu:${o.id}`) : 'espera' in e ? [`entrou:${e.espera}`] : 'desce' in e ? [`desceu:${e.desce}`, `longe:${e.desce}`] : 'paga' in e ? ['estrelas'] : [])));
  for (const a of COMUM.sempre) for (const e of a.faz) if ('marca' in e) feitas.add(e.marca);
  for (const c of ['abasteceu', 'calibrou', 'escolheu:cheio', 'escolheu:vinte', 'escolheu:certo', 'escolheu:duro']) feitas.add(c);
  for (const c of condicoes) {
    if ('carro' in c) (carro(c.carro), lugar('perto' in c ? c.perto : c.longe));
    else if ('perto' in c) lugar(c.perto);
    else if ('longe' in c) lugar(c.longe);
    if ('aPePerto' in c) lugar(c.aPePerto);
    if ('coisa' in c) coisa(c.coisa);
    if ('volante' in c) carro(c.volante);
    if ('humor' in c) quem(c.humor);
    if ('marca' in c && !c.marca.startsWith('global:') && !feitas.has(c.marca)) erros.push(`marca ${c.marca} que ninguém faz`);
  }
  return erros;
}
