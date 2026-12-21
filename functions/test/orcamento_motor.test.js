// Testes do motor de preços do Orçamento Inteligente. Rodar: node --test functions/test
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { calcularOrcamento, ErroOrcamento } = require('../orcamento_motor');

const coloracao = {
  id: 'color', nome: 'Coloração', duracaoMin: 120, ativo: true,
  orcamento: {
    online: true, tipo: 'tabela', criterios: ['comprimento', 'volume'], adicionais: ['decap', 'excesso', 'tonal', 'aval'],
    regras: [
      { cond: { comprimento: 'curto', volume: 'pouco' }, preco: 100 },
      { cond: { comprimento: 'curto', volume: 'medio' }, preco: 120 },
      { cond: { comprimento: 'longo', volume: 'pouco' }, preco: 180 },
      { cond: { comprimento: 'longo', volume: 'alto' }, preco: 260, duracaoMin: 180 },
      { cond: { comprimento: 'longo' }, preco: 200 }, // genérica: perde para as específicas
    ],
  },
};
const escova = { id: 'escova', nome: 'Escova', duracaoMin: 45, preco: 60, ativo: true, orcamento: { online: true, tipo: 'fixo', adicionais: ['excesso'], intervaloMin: 15 } };
const corte = { id: 'corte', nome: 'Corte', duracaoMin: 60, preco: 90, ativo: true, orcamento: { online: true, tipo: 'tabela', criterios: ['comprimento'], regras: [{ cond: { comprimento: 'curto' }, preco: 80 }, { cond: { comprimento: 'longo' }, preco: 110 }] } };
const progressiva = { id: 'prog', nome: 'Progressiva', duracaoMin: 180, ativo: true, orcamento: { online: true, tipo: 'faixa', precoMin: 250, precoMax: 450, exigeAvaliacao: true, incompativeis: ['color'] } };
const triplo = {
  id: 'mechas', nome: 'Mechas', duracaoMin: 240, ativo: true,
  orcamento: { online: true, tipo: 'tabela', criterios: ['comprimento', 'volume', 'espessura'],
    regras: [{ cond: { comprimento: 'longo', volume: 'alto', espessura: 'grossa' }, preco: 500 }, { cond: { comprimento: 'longo', volume: 'alto' }, preco: 420 }] },
};
const adicionais = [
  { id: 'decap', nome: 'Descoloração anterior', cobranca: 'fixo', valor: 50, aplicacao: 'automatico', quando: { condicao: ['descolorido'] } },
  { id: 'excesso', nome: 'Excesso de volume', cobranca: 'fixo', valor: 20, aplicacao: 'automatico', quando: { volume: ['alto', 'muito_alto'] }, compartilhado: true },
  { id: 'tonal', nome: 'Tonalização', cobranca: 'porQtd', valor: 30, aplicacao: 'cliente' },
  { id: 'aval', nome: 'Correção de cor', cobranca: 'percentual', pct: 20, aplicacao: 'avaliacao' },
];
const erro = (fn) => assert.throws(fn, ErroOrcamento);

test('1. preço fixo', () => {
  const r = calcularOrcamento({ servicos: [escova] });
  assert.deepEqual([r.total.min, r.total.max, r.fechado], [60, 60, true]);
});

test('2. preço por comprimento', () => {
  assert.equal(calcularOrcamento({ servicos: [corte], caracteristicas: { comprimento: 'longo' } }).total.min, 110);
});

test('3/4. comprimento + volume e a regra específica vence a genérica', () => {
  const r = calcularOrcamento({ servicos: [coloracao], caracteristicas: { comprimento: 'longo', volume: 'pouco' } });
  assert.equal(r.total.min, 180);
  const g = calcularOrcamento({ servicos: [coloracao], caracteristicas: { comprimento: 'longo', volume: 'medio' } });
  assert.equal(g.total.min, 200); // só a genérica atende
});

test('5. vários critérios (comprimento, volume, espessura)', () => {
  assert.equal(calcularOrcamento({ servicos: [triplo], caracteristicas: { comprimento: 'longo', volume: 'alto', espessura: 'grossa' } }).total.min, 500);
  assert.equal(calcularOrcamento({ servicos: [triplo], caracteristicas: { comprimento: 'longo', volume: 'alto', espessura: 'fina' } }).total.min, 420);
});

test('6. adicionais: automático, escolhido pela cliente, compartilhado e após avaliação', () => {
  const r = calcularOrcamento({
    servicos: [coloracao, escova], adicionais,
    caracteristicas: { comprimento: 'longo', volume: 'alto', condicao: ['colorido', 'descolorido'] },
    escolhidos: [{ id: 'tonal', qtd: 2 }],
  });
  const nomes = r.adicionais.map((a) => a.nome).sort();
  assert.deepEqual(nomes, ['Correção de cor', 'Descoloração anterior', 'Excesso de volume', 'Tonalização']);
  // excesso de volume é compartilhado entre coloração e escova: cobra uma vez só
  assert.equal(r.adicionais.filter((a) => a.adicionalId === 'excesso').length, 1);
  // 260 + 60 + 50 + 20 + 60 = 450 mínimo; a correção (20% de 260) só entra no máximo
  assert.equal(r.total.min, 450);
  assert.equal(r.total.max, 450 + 52);
  assert.equal(r.fechado, false);
  assert.equal(r.precisaAvaliacao, true);
});

test('6b. adicional não compartilhado cobra uma vez por serviço', () => {
  const ad = [{ ...adicionais[1], compartilhado: false }];
  const r = calcularOrcamento({ servicos: [coloracao, escova], adicionais: ad, caracteristicas: { comprimento: 'longo', volume: 'alto' } });
  assert.equal(r.adicionais.length, 2);
});

test('7. vários serviços: soma, duração com intervalo e desconto combinado', () => {
  const r = calcularOrcamento({ servicos: [corte, escova], caracteristicas: { comprimento: 'curto' }, config: { descontoCombinadoPct: 10 } });
  assert.equal(r.subtotal.min, 140);
  assert.equal(r.total.min, 126);
  assert.equal(r.duracaoTotalMin, 60 + 45 + 15);
});

test('10. mudar a característica muda o preço', () => {
  const a = calcularOrcamento({ servicos: [corte], caracteristicas: { comprimento: 'curto' } }).total.min;
  const b = calcularOrcamento({ servicos: [corte], caracteristicas: { comprimento: 'longo' } }).total.min;
  assert.notEqual(a, b);
});

test('11. serviços incompatíveis', () => erro(() => calcularOrcamento({ servicos: [coloracao, progressiva], caracteristicas: { comprimento: 'curto', volume: 'pouco' } })));

test('12. sem regra para a combinação: pede avaliação', () => {
  const r = calcularOrcamento({ servicos: [coloracao], caracteristicas: { comprimento: 'curto', volume: 'alto' } });
  assert.equal(r.precisaAvaliacao, true);
  assert.equal(r.fechado, false);
  assert.match(r.itens[0].motivo, /avaliação profissional/);
});

test('12b. característica obrigatória não informada', () => {
  const r = calcularOrcamento({ servicos: [coloracao], caracteristicas: { comprimento: 'curto' } });
  assert.equal(r.precisaAvaliacao, true);
});

test('conflito entre regras igualmente específicas nunca é escolhido em silêncio', () => {
  const s = { ...corte, orcamento: { ...corte.orcamento, regras: [...corte.orcamento.regras, { cond: { comprimento: 'curto' }, preco: 95 }] } };
  const r = calcularOrcamento({ servicos: [s], caracteristicas: { comprimento: 'curto' } });
  assert.deepEqual(r.conflitos, ['corte']);
  assert.equal(r.precisaAvaliacao, true);
});

test('faixa com avaliação obrigatória é estimado', () => {
  const r = calcularOrcamento({ servicos: [progressiva] });
  assert.deepEqual([r.total.min, r.total.max, r.fechado, r.precisaAvaliacao], [250, 450, false, true]);
});

test('serviço fora do orçamento on-line, inativo ou repetido é recusado', () => {
  erro(() => calcularOrcamento({ servicos: [{ ...escova, orcamento: { ...escova.orcamento, online: false } }] }));
  erro(() => calcularOrcamento({ servicos: [{ ...escova, ativo: false }] }));
  erro(() => calcularOrcamento({ servicos: [escova, escova] }));
  erro(() => calcularOrcamento({ servicos: [] }));
});

test('cliente não escolhe adicional automático nem de outro serviço', () => {
  erro(() => calcularOrcamento({ servicos: [escova], adicionais, escolhidos: [{ id: 'decap' }] }));
  erro(() => calcularOrcamento({ servicos: [escova], adicionais, escolhidos: [{ id: 'tonal' }] }));
});

test('centavos sem erro de arredondamento', () => {
  const s = { ...escova, preco: 33.33 };
  const r = calcularOrcamento({ servicos: [s, { ...corte, id: 'c2' }], caracteristicas: { comprimento: 'curto' }, config: { descontoCombinadoPct: 10 } });
  assert.equal(r.subtotal.min, 113.33);
  assert.equal(r.total.min, 102);
});

test('preço por tempo de execução', () => {
  const s = { id: 't', nome: 'Penteado', duracaoMin: 90, ativo: true, orcamento: { online: true, tipo: 'tempo', precoHora: 80 } };
  assert.equal(calcularOrcamento({ servicos: [s] }).total.min, 120);
});

test('orçamento múltiplo desligado no salão ou no serviço', () => {
  erro(() => calcularOrcamento({ servicos: [corte, escova], caracteristicas: { comprimento: 'curto' }, config: { multiplo: false } }));
  erro(() => calcularOrcamento({ servicos: [corte, { ...escova, orcamento: { ...escova.orcamento, multiplo: false } }], caracteristicas: { comprimento: 'curto' } }));
});
