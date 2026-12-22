// Renomeia um salão no Firestore (campo "nome" de barbearias/{id}).
// Uso: node renomear_salao.mjs "<nome atual>" "<nome novo>" [--aplicar]
// Sem --aplicar só mostra o que mudaria.
import { createRequire } from 'module';
const require = createRequire(new URL('../../functions/package.json', import.meta.url));
// cliente do Firestore direto: aceita a credencial do GitHub (Workload Identity)
const { Firestore } = require('@google-cloud/firestore');

const [de, para, flag] = process.argv.slice(2);
if (!de || !para) {
  console.error('Uso: node renomear_salao.mjs "<nome atual>" "<nome novo>" [--aplicar]');
  process.exit(2);
}
const db = new Firestore({ projectId: process.env.PROJETO || 'blyse-1eb55' });
const norma = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim().toLowerCase();

const todos = await db.collection('barbearias').select('nome').get();
const achados = todos.docs.filter((d) => norma(d.data().nome) === norma(de));
console.log(`Salões com o nome "${de}": ${achados.length}`);
for (const d of achados) console.log(` - ${d.id}: "${d.data().nome}" -> "${para}"`);
if (!achados.length) {
  const parecidos = todos.docs.filter((d) => norma(d.data().nome).includes(norma(de).split(' ')[0]));
  for (const d of parecidos) console.log(` (parecido) ${d.id}: "${d.data().nome}"`);
  process.exit(1);
}
if (flag === '--aplicar') {
  for (const d of achados) await d.ref.update({ nome: para });
  console.log('Nome atualizado.');
}
