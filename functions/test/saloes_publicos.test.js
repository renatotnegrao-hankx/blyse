const test = require('node:test');
const assert = require('node:assert');
const { dadosPublicos } = require('../saloes_publicos_campos');

test('a vitrine não leva dados sensíveis', () => {
  const r = dadosPublicos({ nome: 'A', endereco: 'Rua 1', cnpj: '1', razaoSocial: 'x', chavePix: 'k', pixNome: 'n', donoUid: 'u', assinaturaPlano: 'premium' });
  assert.deepStrictEqual(r, { nome: 'A', endereco: 'Rua 1' });
});
