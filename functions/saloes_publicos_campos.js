// Campos do salão que podem aparecer na vitrine (sem dependências, para o teste rodar sozinho).
const CAMPOS = ['nome', 'telefone', 'endereco', 'lat', 'lng', 'logoB64', 'capaB64', 'abre', 'fecha', 'intervalo', 'dias',
  'antecedenciaCancelHoras', 'trialAte', 'assinaturaAte']; // as duas datas dizem se o salão está ativo

function dadosPublicos(salao) {
  return Object.fromEntries(CAMPOS.filter((c) => salao[c] !== undefined).map((c) => [c, salao[c]]));
}

module.exports = { dadosPublicos };
