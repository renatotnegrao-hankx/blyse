/** Registro de alterações (auditoria) gravado pelas Functions a cada escrita relevante. */
import { FieldValue, type DocumentData } from 'firebase-admin/firestore';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { changedKeys, redactForAudit } from './domain';
import { db } from './http';

export async function writeAudit(companyId: string, entity: string, entityId: string, before: DocumentData | undefined, after: DocumentData | undefined, personal = false) {
  const action = !before ? 'create' : !after ? 'delete' : 'update';
  const b0 = redactForAudit(before);
  const a0 = redactForAudit(after);
  const fields = changedKeys(b0, a0);
  // dados pessoais de clientes (LGPD): o registro guarda só QUAIS campos mudaram, não os valores
  const b = personal ? null : b0;
  const a = personal ? null : a0;
  if (action === 'update' && fields.length === 0) return; // só carimbos de data mudaram
  await db.collection(`companies/${companyId}/audit`).add({
    action, entity, entityId,
    // Quem age sempre grava updatedAt+updatedBy; sincronizações internas não mudam updatedAt.
    actorId: after && (!before || JSON.stringify(before.updatedAt) !== JSON.stringify(after.updatedAt))
      ? ((after.updatedBy as string | undefined) ?? null)
      : null,
    fields, before: b, after: a, createdAt: FieldValue.serverTimestamp(),
  });
}

/** Gatilho de auditoria para uma subcoleção da empresa. personal=true guarda só os nomes dos campos (LGPD). */
export const auditOf = (collection: string, entity: string, personal = false) =>
  onDocumentWritten(`companies/{companyId}/${collection}/{id}`, (e) =>
    writeAudit(e.params.companyId, entity, e.params.id, e.data?.before.data(), e.data?.after.data(), personal));
