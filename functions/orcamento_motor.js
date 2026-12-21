// Motor de preços do ORÇAMENTO INTELIGENTE (Blyse).
//
// Função pura (sem banco): recebe os serviços, os adicionais e a configuração do salão como estão no
// Firestore e a escolha da cliente; devolve o orçamento calculado. É a ÚNICA fonte de cálculo: o app
// pede o cálculo ao servidor (orcCalcular / orcCriar) e nunca envia preços.
//
// Valores em CENTAVOS inteiros internamente (sem erro de arredondamento); o resultado volta em reais.
//
// Serviço (barbearias/{id}/servicos/{sid}) — campo "orcamento":
//   online (bool)        aparece no orçamento on-line
//   tipo                 'fixo' | 'faixa' | 'tabela' | 'tempo' (valor da hora × duração)
//   precoHora            para 'tempo'
//   multiplo (bool)      false = só pode ser orçado sozinho
//   precoMin, precoMax   para 'faixa' (e mínimo/máximo gerais)
//   criterios [chave]    para 'tabela': características que definem o preço (ex.: ['comprimento','volume'])
//   regras [{cond:{chave:valor}, preco, precoMax?, duracaoMin?}]
//                        regra mais ESPECÍFICA (mais condições atendidas) vence; empate com valores
//                        diferentes = conflito → avaliação (nunca escolhe uma em silêncio)
//   adicionais [id]      adicionais que podem valer para este serviço
//   incompativeis [sid]  serviços que não podem ir no mesmo orçamento
//   exigeAvaliacao       sempre ESTIMADO (precisa avaliação presencial)
//   intervaloMin         intervalo depois do serviço (agenda)
//
// Adicional (barbearias/{id}/orc_adicionais/{aid}):
//   cobranca 'fixo' | 'percentual' | 'porQtd' | 'porCriterio'
//   valor, pct, criterio, valores {opcao: valor}
//   aplicacao 'automatico' (quando as características batem com "quando") | 'cliente' (ela escolhe) |
//             'avaliacao' (só depois da avaliação: entra no valor máximo e deixa o orçamento estimado)
//   quando {chave: [opções]}   condição do automático
//   compartilhado (bool)       cobra uma vez só, mesmo se vários serviços usam (evita cobrança duplicada)

const centavos = (v) => Math.round((Number(v) || 0) * 100);
const reais = (c) => Math.round(c) / 100;

class ErroOrcamento extends Error {
  constructor(msg) { super(msg); this.name = 'ErroOrcamento'; }
}

/** Valor(es) escolhidos de uma característica (texto ou lista, para as de múltipla escolha). */
function valoresDe(carac, chave) {
  const v = carac?.[chave];
  if (Array.isArray(v)) return v.filter((x) => typeof x === 'string' && x);
  return typeof v === 'string' && v ? [v] : [];
}

/** Uma condição {chave: valor | [valores]} é atendida pelas características escolhidas? */
function atende(cond, carac) {
  for (const [k, esperado] of Object.entries(cond || {})) {
    const tem = valoresDe(carac, k);
    const lista = Array.isArray(esperado) ? esperado : [esperado];
    if (!lista.some((x) => tem.includes(x))) return false;
  }
  return true;
}

/** Preço de UM serviço pelas regras da profissional. */
function precoServico(s, carac) {
  const o = s.orcamento || {};
  const tipo = o.tipo || 'fixo';
  const base = {
    servicoId: s.id, nome: s.nome || '', descricao: s.descricao || '', categoria: s.categoria || '',
    duracaoMin: Math.max(5, Math.round(Number(s.duracaoMin) || 30)), intervaloMin: Math.max(0, Math.round(Number(o.intervaloMin) || 0)),
  };
  const avaliacao = (motivo, min = 0, max = 0) => ({ ...base, minC: min, maxC: max, fechado: false, avaliacao: true, motivo });

  if (tipo === 'faixa') {
    const min = centavos(o.precoMin), max = Math.max(centavos(o.precoMax), min);
    if (max <= 0) return avaliacao('Valor definido na avaliação.');
    return { ...base, minC: min, maxC: max, fechado: min === max && !o.exigeAvaliacao, avaliacao: !!o.exigeAvaliacao, motivo: o.exigeAvaliacao ? 'Este serviço precisa de avaliação presencial.' : '', regra: 'faixa' };
  }

  if (tipo === 'tabela') {
    const criterios = Array.isArray(o.criterios) ? o.criterios : [];
    const faltando = criterios.filter((k) => valoresDe(carac, k).length === 0);
    if (faltando.length) return avaliacao(`Informe: ${faltando.join(', ')}.`);
    const regras = (Array.isArray(o.regras) ? o.regras : []).filter((r) => r && r.ativo !== false && atende(r.cond, carac));
    if (!regras.length) {
      return avaliacao('Seu orçamento precisa de uma avaliação profissional para que possamos informar o valor correto.');
    }
    const especificidade = (r) => Object.keys(r.cond || {}).length;
    const maior = Math.max(...regras.map(especificidade));
    const top = regras.filter((r) => especificidade(r) === maior);
    const chave = (r) => `${centavos(r.preco)}|${centavos(r.precoMax || r.preco)}|${Math.round(Number(r.duracaoMin) || 0)}`;
    if (new Set(top.map(chave)).size > 1) {
      return { ...avaliacao('Seu orçamento precisa de uma avaliação profissional para que possamos informar o valor correto.'), conflito: true };
    }
    const r = top[0];
    const min = centavos(r.preco), max = Math.max(centavos(r.precoMax || r.preco), min);
    return {
      ...base, duracaoMin: Number(r.duracaoMin) > 0 ? Math.round(Number(r.duracaoMin)) : base.duracaoMin,
      minC: min, maxC: max, fechado: min === max && !o.exigeAvaliacao, avaliacao: !!o.exigeAvaliacao,
      motivo: o.exigeAvaliacao ? 'Este serviço precisa de avaliação presencial.' : '', regra: r.cond || {},
    };
  }

  if (tipo === 'tempo') {
    const hora = centavos(o.precoHora);
    if (hora <= 0) return avaliacao('Valor definido na avaliação.');
    const v = Math.round(hora * base.duracaoMin / 60);
    return { ...base, minC: v, maxC: v, fechado: !o.exigeAvaliacao, avaliacao: !!o.exigeAvaliacao, motivo: o.exigeAvaliacao ? 'Este serviço precisa de avaliação presencial.' : '', regra: 'tempo' };
  }

  // fixo
  const p = centavos(s.preco ?? o.precoMin);
  const max = Math.max(centavos(o.precoMax), p);
  if (p <= 0 && max <= 0) return avaliacao('Valor definido na avaliação.');
  return { ...base, minC: p, maxC: max, fechado: p === max && !o.exigeAvaliacao, avaliacao: !!o.exigeAvaliacao, motivo: o.exigeAvaliacao ? 'Este serviço precisa de avaliação presencial.' : '', regra: 'fixo' };
}

/** Valor de um adicional sobre a base (centavos) dos serviços a que ele se aplica. */
function valorAdicional(a, carac, baseMinC, baseMaxC, qtd) {
  switch (a.cobranca) {
    case 'percentual': {
      const pct = Number(a.pct) || 0;
      return [Math.round(baseMinC * pct / 100), Math.round(baseMaxC * pct / 100)];
    }
    case 'porQtd': {
      const v = centavos(a.valor) * Math.max(0, Math.min(20, Math.round(Number(qtd) || 0)));
      return [v, v];
    }
    case 'porCriterio': {
      const opc = valoresDe(carac, a.criterio)[0];
      const v = opc == null ? null : (a.valores || {})[opc];
      if (v == null) return null; // sem valor para esta opção: não cobra automaticamente
      return [centavos(v), centavos(v)];
    }
    default: {
      const v = centavos(a.valor);
      return [v, v];
    }
  }
}

/**
 * Calcula o orçamento.
 * @param {object} p
 * @param {Array}  p.servicos     serviços escolhidos (como no banco, com id)
 * @param {Array}  p.adicionais   catálogo de adicionais do salão (com id)
 * @param {object} p.config       orc_config/geral (descontoCombinadoPct, ...)
 * @param {object} p.caracteristicas  {comprimento:'longo', condicao:['colorido']}
 * @param {Array}  p.escolhidos   adicionais escolhidos pela cliente [{id, qtd}]
 */
function calcularOrcamento({ servicos, adicionais = [], config = {}, caracteristicas = {}, escolhidos = [] }) {
  if (!Array.isArray(servicos) || servicos.length === 0) throw new ErroOrcamento('Escolha pelo menos um serviço.');
  if (servicos.length > 12) throw new ErroOrcamento('Escolha no máximo 12 serviços por orçamento.');
  const ids = servicos.map((s) => s.id);
  if (new Set(ids).size !== ids.length) throw new ErroOrcamento('Serviço repetido no orçamento.');
  for (const s of servicos) {
    if (s.ativo === false || !(s.orcamento && s.orcamento.online)) throw new ErroOrcamento(`"${s.nome}" não está disponível para orçamento on-line.`);
  }
  if (servicos.length > 1) {
    if (config.multiplo === false) throw new ErroOrcamento('Este salão faz orçamento de um serviço por vez.');
    const so = servicos.find((s) => s.orcamento.multiplo === false);
    if (so) throw new ErroOrcamento(`"${so.nome}" precisa ser orçado sozinho.`);
  }
  // compatibilidade (nos dois sentidos)
  for (const s of servicos) {
    for (const outro of servicos) {
      if (s.id !== outro.id && (s.orcamento.incompativeis || []).includes(outro.id)) {
        throw new ErroOrcamento(`"${s.nome}" não pode ser feito junto com "${outro.nome}". Faça orçamentos separados ou consulte o salão.`);
      }
    }
  }

  const itens = servicos.map((s) => precoServico(s, caracteristicas));

  // ---- adicionais
  const porId = new Map(adicionais.filter((a) => a && a.id && a.ativo !== false).map((a) => [a.id, a]));
  const pedidos = new Map((Array.isArray(escolhidos) ? escolhidos : []).filter((e) => e && e.id).map((e) => [e.id, e]));
  for (const id of pedidos.keys()) {
    const a = porId.get(id);
    if (!a || a.aplicacao !== 'cliente') throw new ErroOrcamento('Adicional indisponível para escolha.');
    if (!servicos.some((s) => (s.orcamento.adicionais || []).includes(id))) throw new ErroOrcamento(`O adicional "${a.nome}" não vale para os serviços escolhidos.`);
  }
  const linhasAd = [];
  for (const a of porId.values()) {
    const alvo = itens.filter((it) => (servicos.find((s) => s.id === it.servicoId).orcamento.adicionais || []).includes(a.id));
    if (!alvo.length) continue;
    const aplica = a.aplicacao === 'automatico' ? atende(a.quando || {}, caracteristicas)
      : a.aplicacao === 'cliente' ? pedidos.has(a.id)
        : a.aplicacao === 'avaliacao';
    if (!aplica) continue;
    // compartilhado: uma cobrança só, sobre o conjunto; senão uma por serviço
    const grupos = a.compartilhado === false ? alvo.map((it) => [it]) : [alvo];
    for (const g of grupos) {
      const v = valorAdicional(a, caracteristicas, g.reduce((t, it) => t + it.minC, 0), g.reduce((t, it) => t + it.maxC, 0), pedidos.get(a.id)?.qtd ?? 1);
      if (!v) continue;
      linhasAd.push({
        adicionalId: a.id, nome: a.nome || '', aplicacao: a.aplicacao,
        servicos: g.map((it) => it.servicoId),
        // "após avaliação": pode ou não ser cobrado — entra só no valor máximo
        minC: a.aplicacao === 'avaliacao' ? 0 : v[0], maxC: v[1],
      });
    }
  }

  const somaMin = itens.reduce((t, it) => t + it.minC, 0) + linhasAd.reduce((t, l) => t + l.minC, 0);
  const somaMax = itens.reduce((t, it) => t + it.maxC, 0) + linhasAd.reduce((t, l) => t + l.maxC, 0);
  const pct = itens.length >= 2 ? Math.max(0, Math.min(50, Number(config.descontoCombinadoPct) || 0)) : 0;
  const descMin = Math.round(somaMin * pct / 100), descMax = Math.round(somaMax * pct / 100);
  const precisaAvaliacao = itens.some((it) => it.avaliacao) || linhasAd.some((l) => l.aplicacao === 'avaliacao');
  const semValor = itens.some((it) => it.maxC <= 0);
  const fechado = !precisaAvaliacao && !semValor && itens.every((it) => it.fechado) && somaMin === somaMax;

  return {
    itens: itens.map(({ minC, maxC, ...it }) => ({ ...it, min: reais(minC), max: reais(maxC) })),
    adicionais: linhasAd.map(({ minC, maxC, ...l }) => ({ ...l, min: reais(minC), max: reais(maxC) })),
    descontoPct: pct,
    desconto: { min: reais(descMin), max: reais(descMax) },
    subtotal: { min: reais(somaMin), max: reais(somaMax) },
    total: { min: reais(somaMin - descMin), max: reais(somaMax - descMax) },
    fechado,
    precisaAvaliacao,
    semValor,
    conflitos: itens.filter((it) => it.conflito).map((it) => it.servicoId),
    duracaoTotalMin: itens.reduce((t, it) => t + it.duracaoMin + it.intervaloMin, 0),
  };
}

module.exports = { calcularOrcamento, precoServico, atende, ErroOrcamento };
