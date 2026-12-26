const test = require('node:test');
const assert = require('node:assert');
const { separarSensiveis } = require('../restrito_campos');

test('tira os dados sensíveis do cadastro sem perder nada', () => {
  const r = separarSensiveis({ nome: 'A', cnpj: '1', chavePix: 'k', mpConta: 'a@b.com' });
  assert.deepStrictEqual(r.remover, ['cnpj', 'chavePix', 'mpConta']);
  assert.deepStrictEqual(r.guardar, { dados: { cnpj: '1', chavePix: 'k' }, pagamento: { mpConta: 'a@b.com' } });
});
test('campo vazio sai do cadastro mas não apaga o guardado', () => {
  const r = separarSensiveis({ chavePix: '' });
  assert.deepStrictEqual(r, { remover: ['chavePix'], guardar: {} });
});
