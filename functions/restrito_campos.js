// Dados sensíveis do salão: ficam em barbearias/{bid}/restrito/{dados|pagamento}, só para a equipe.
const GRUPOS = {
  dados: ['cnpj', 'razaoSocial', 'chavePix', 'pixNome', 'pixCidade'],
  pagamento: ['mpConta', 'mpUserId'],
};

/** O que sai do cadastro (remover) e o que é guardado na área restrita (guardar).
 *  Valor vazio não é guardado: um app antigo, que já não enxerga o campo, não apaga o que estava salvo. */
function separarSensiveis(salao) {
  const remover = [];
  const guardar = {};
  for (const [doc, campos] of Object.entries(GRUPOS)) {
    for (const c of campos) {
      if (salao[c] === undefined) continue;
      remover.push(c);
      if (salao[c] !== '' && salao[c] !== null) (guardar[doc] ||= {})[c] = salao[c];
    }
  }
  return { remover, guardar };
}

module.exports = { separarSensiveis };
