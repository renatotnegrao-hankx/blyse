/** Infraestrutura comum das Cloud Functions: app, banco, wrapper de callable e checagens. */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, type Transaction } from 'firebase-admin/firestore';
import { setGlobalOptions } from 'firebase-functions/v2';
import { HttpsError, onCall, type CallableRequest } from 'firebase-functions/v2/https';
import { logger } from 'firebase-functions';
import type { Role } from './catalog.generated';
import { BlyError, hasPerm, type MemberStatus, type Overrides } from './domain';

export const REGION = 'southamerica-east1';
setGlobalOptions({ region: REGION, maxInstances: 10 });
initializeApp();
export const db = getFirestore();

export type Member = {
  uid: string; role: Role; status: MemberStatus; isProfessional: boolean; perms: string[]; overrides: Overrides;
  displayName: string; email: string; companyName: string; companySlug: string; companyKind: string;
};

// ------------------------------------------------------------------ utilidades
/** Executa a função convertendo erros de negócio em HttpsError com o código BLY_*. */
export function callable<T, R>(handler: (req: CallableRequest<T>) => Promise<R>) {
  return onCall<T, Promise<R>>({ region: REGION, cors: true, invoker: 'public' }, async (req) => {
    try {
      return await handler(req);
    } catch (e) {
      if (e instanceof BlyError) {
        const status = e.code === 'BLY_FORBIDDEN' || e.code === 'BLY_SELF_CHANGE' ? 'permission-denied'
          : e.code === 'BLY_UNAUTHENTICATED' ? 'unauthenticated'
          : e.code === 'BLY_NOT_FOUND' || e.code === 'BLY_INVITE_INVALID' ? 'not-found'
          : e.code === 'BLY_SLUG_TAKEN' || e.code === 'BLY_ALREADY_MEMBER' ? 'already-exists'
          : e.code === 'BLY_INVALID' || e.code === 'BLY_INVALID_ROLE' ? 'invalid-argument'
          : 'failed-precondition';
        throw new HttpsError(status, e.message, { code: e.code });
      }
      if (e instanceof HttpsError) throw e;
      logger.error('Erro inesperado', e);
      throw new HttpsError('internal', 'Não foi possível concluir. Tente novamente.');
    }
  });
}

export function requireUser(req: CallableRequest<unknown>, verified = false) {
  const auth = req.auth;
  if (!auth) throw new BlyError('BLY_UNAUTHENTICATED', 'Sessão expirada. Entre novamente.');
  const email = (auth.token.email ?? '').toLowerCase();
  if (verified && !auth.token.email_verified) {
    throw new BlyError('BLY_EMAIL_NOT_VERIFIED', 'Confirme seu e-mail antes de continuar.');
  }
  return { uid: auth.uid, email, name: (auth.token.name as string | undefined) ?? '' };
}

export const data = (req: CallableRequest<unknown>) => (req.data && typeof req.data === 'object' ? (req.data as Record<string, unknown>) : {});
export const reqStr = (d: Record<string, unknown>, k: string) => {
  const v = d[k];
  if (typeof v !== 'string' || !v.trim()) throw new BlyError('BLY_INVALID', 'Requisição inválida.');
  return v.trim();
};
export const companyRef = (id: string) => db.doc(`companies/${id}`);
export const memberRef = (companyId: string, uid: string) => db.doc(`companies/${companyId}/members/${uid}`);

export async function loadMember(companyId: string, uid: string, tx?: Transaction): Promise<Member | null> {
  const ref = memberRef(companyId, uid);
  const snap = tx ? await tx.get(ref) : await ref.get();
  return snap.exists ? (snap.data() as Member) : null;
}

export async function requirePerm(companyId: string, uid: string, key: string, tx?: Transaction): Promise<Member> {
  const m = await loadMember(companyId, uid, tx);
  if (!hasPerm(m, key)) throw new BlyError('BLY_FORBIDDEN', 'Você não tem permissão para esta ação.');
  return m!;
}

export async function profileOf(uid: string) {
  const snap = await db.doc(`users/${uid}`).get();
  return (snap.data() ?? {}) as { fullName?: string; email?: string };
}

