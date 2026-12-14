/** Converte erros do Firebase em mensagens claras para a pessoa usuária. */
type MaybeFbError = { code?: string; message?: string; details?: unknown } | null | undefined;

const AUTH_MESSAGES: Record<string, string> = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/user-not-found': 'E-mail ou senha incorretos.',
  'auth/email-already-in-use': 'Já existe uma conta com este e-mail.',
  'auth/weak-password': 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.',
  'auth/invalid-email': 'E-mail inválido.',
  'auth/too-many-requests': 'Muitas tentativas. Aguarde alguns minutos.',
  'auth/network-request-failed': 'Sem conexão. Verifique sua internet.',
  'auth/expired-action-code': 'Este link expirou. Solicite um novo.',
  'auth/invalid-action-code': 'Este link é inválido ou já foi usado.',
  'auth/requires-recent-login': 'Por segurança, entre novamente para concluir.',
};

export function friendlyError(err: unknown, fallback = 'Não foi possível concluir. Tente novamente.'): string {
  const e = err as MaybeFbError;
  if (!e) return fallback;
  // Regras de negócio das Cloud Functions: details.code = BLY_*, mensagem já em português
  const details = e.details as { code?: string } | undefined;
  if (details?.code?.startsWith('BLY_') && e.message) return e.message;
  if (e.code && AUTH_MESSAGES[e.code]) return AUTH_MESSAGES[e.code]!;
  if (e.code === 'permission-denied' || e.code === 'functions/permission-denied') return 'Você não tem permissão para esta ação.';
  if (e.code === 'unavailable' || e.code === 'functions/unavailable') return 'Serviço indisponível no momento. Tente novamente.';
  const code = e.code?.replace(/^functions\//, '');
  return code ? `${fallback} (código: ${code})` : fallback;
}

export type ActionState = { ok: boolean; message: string | null; fieldErrors?: Record<string, string> };
export const initialActionState: ActionState = { ok: false, message: null };
