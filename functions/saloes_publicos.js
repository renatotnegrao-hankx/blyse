// Vitrine dos salões: cópia só com o que a cliente precisa ver na lista (saloesPublicos/{bid}).
// O cadastro completo (CNPJ, Pix, assinatura etc.) continua em barbearias/{bid} e não pode ser listado.
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');

const CAMPOS = ['nome', 'telefone', 'endereco', 'lat', 'lng', 'logoB64', 'capaB64', 'abre', 'fecha', 'intervalo', 'dias',
  'antecedenciaCancelHoras', 'trialAte', 'assinaturaAte']; // as duas datas dizem se o salão está ativo

function dadosPublicos(salao) {
  return Object.fromEntries(CAMPOS.filter((c) => salao[c] !== undefined).map((c) => [c, salao[c]]));
}

async function publicar(bid, salao) {
  const ref = admin.firestore().doc(`saloesPublicos/${bid}`);
  if (!salao || salao.demo === true) return ref.delete();
  return ref.set(dadosPublicos(salao));
}

/** Copia uma única vez os salões que já existiam antes da vitrine. */
async function preencherUmaVez() {
  const db = admin.firestore();
  const marca = db.doc('sistema/saloesPublicos');
  if ((await marca.get()).exists) return;
  const todos = await db.collection('barbearias').get();
  for (const d of todos.docs) await publicar(d.id, d.data());
  await marca.set({ preenchidoEm: admin.firestore.FieldValue.serverTimestamp() });
}

const atualizarSalaoPublico = onDocumentWritten({ document: 'barbearias/{bid}', region: 'southamerica-east1' }, async (event) => {
  // lê o estado atual: os avisos podem chegar fora de ordem
  const atual = await event.data.after.ref.get();
  await publicar(event.params.bid, atual.exists ? atual.data() : null);
});

module.exports = { dadosPublicos, preencherUmaVez, atualizarSalaoPublico };
