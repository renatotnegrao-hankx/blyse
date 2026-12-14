/** Converte erros do Supabase/Postgres em mensagens claras para a pessoa usuária. */
type MaybePgError = { message?: string; code?: string; hint?: string | null; status?: number } | null | undefined;

const AUTH_MESSAGES: Record<string, string> = {
  'Invalid login credentials': 'E-mail ou senha incorretos.',
  'Email not confirmed': 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.',
  'User already registered': 'Já existe uma conta com este e-mail.',
  'Password should be at least 6 characters.': 'A senha deve ter pelo menos 8 caracteres.',
};

export function friendlyError(err: MaybePgError, fallback = 'Não foi possível concluir. Tente novamente.'): string {
  if (!err) return fallback;
  // Erros de regra de negócio do BLYSE: código em "hint", mensagem já em português
  if (err.hint && err.hint.startsWith('BLY_') && err.message) return err.message;
  if (err.code === '42501') return 'Você não tem permissão para esta ação.';
  if (err.code === '23505') return 'Já existe um registro com estes dados.';
  if (err.code === '23514') return 'Algum campo está em formato inválido.';
  if (err.message && AUTH_MESSAGES[err.message]) return AUTH_MESSAGES[err.message]!;
  if (err.status === 429) return 'Muitas tentativas. Aguarde alguns minutos.';
  return fallback;
}

export type ActionState = { ok: boolean; message: string | null; fieldErrors?: Record<string, string> };
export const initialActionState: ActionState = { ok: false, message: null };
