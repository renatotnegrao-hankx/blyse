// Vitrine dos salões: cópia só com o que a cliente precisa ver na lista (saloesPublicos/{bid}).
// O cadastro completo (CNPJ, Pix, assinatura etc.) continua em barbearias/{bid} e não pode ser listado.
const { onDocumentWritten } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');
const { dadosPublicos } = require('./saloes_publicos_campos');
const { separarSensiveis } = require('./restrito_campos');

/** Move os dados sensíveis para a área restrita (migração e versões antigas do app). Tudo ou nada. */
async function protegerCadastro(ref) {
  await admin.firestore().runTransaction(async (t) => {
    const s = await t.get(ref);
    if (!s.exists) return;
    const { remover, guardar } = separarSensiveis(s.data());
    if (!remover.length) return;
    for (const [doc, dados] of Object.entries(guardar)) t.set(ref.collection('restrito').doc(doc), dados, { merge: true });
    t.update(ref, Object.fromEntries(remover.map((c) => [c, admin.firestore.FieldValue.delete()])));
  });
}

async function protegerUmaVez() {
  const db = admin.firestore();
  const marca = db.doc('sistema/cadastroRestrito');
  if ((await marca.get()).exists) return;
  const todos = await db.collection('barbearias').get();
  for (const d of todos.docs) await protegerCadastro(d.ref);
  await marca.set({ feitoEm: admin.firestore.FieldValue.serverTimestamp() });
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
  await protegerCadastro(event.data.after.ref);
  const atual = await event.data.after.ref.get();
  await publicar(event.params.bid, atual.exists ? atual.data() : null);
});

module.exports = { protegerUmaVez, preencherUmaVez, atualizarSalaoPublico };
