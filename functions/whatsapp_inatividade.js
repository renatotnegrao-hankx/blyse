// Encerramento da conversa quando o cliente não responde ao atendente inteligente.
const ESPERA_MS = 10 * 60000;
const MSG_ENCERRAMENTO = 'Como não tivemos resposta, encerrei este atendimento. Quando quiser, é só mandar uma mensagem que começamos de novo. 🙂';

/** Não encerra quando há uma pessoa do salão atendendo (ou sendo esperada). */
function deveEncerrar(chat, agora) {
  if (chat.precisaHumano === true) return false;
  if (chat.humanoAte && chat.humanoAte.toMillis() > agora) return false;
  return !!chat.iaAguardandoDesde && agora - chat.iaAguardandoDesde.toMillis() >= ESPERA_MS;
}

module.exports = { ESPERA_MS, MSG_ENCERRAMENTO, deveEncerrar };
