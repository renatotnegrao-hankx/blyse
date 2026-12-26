// Encerramento da conversa quando o cliente não responde ao atendente inteligente.
const ESPERA_MS = 10 * 60000;
const MSG_ENCERRAMENTO = 'Como não tivemos resposta, encerrei este atendimento. Quando quiser, é só mandar uma mensagem que começamos de novo. 🙂';

const MSG_RETORNO = 'O pessoal do salão não conseguiu responder agora, então voltei a atender você. Se quiser, é só me dizer como posso ajudar. 🙂';

/** A IA chamou uma pessoa e ninguém do salão respondeu a tempo. */
function deveVoltarIA(chat, agora) {
  return chat.precisaHumano === true && !!chat.esperandoPessoaDesde && agora - chat.esperandoPessoaDesde.toMillis() >= ESPERA_MS;
}

/** Não encerra quando há uma pessoa do salão atendendo (ou sendo esperada). */
function deveEncerrar(chat, agora) {
  if (chat.precisaHumano === true) return false;
  if (chat.humanoAte && chat.humanoAte.toMillis() > agora) return false;
  return !!chat.iaAguardandoDesde && agora - chat.iaAguardandoDesde.toMillis() >= ESPERA_MS;
}

module.exports = { ESPERA_MS, MSG_ENCERRAMENTO, MSG_RETORNO, deveEncerrar, deveVoltarIA };
