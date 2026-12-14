import 'package:supabase_flutter/supabase_flutter.dart';

/// Converte erros do Supabase em mensagens claras (mesma regra do painel web).
String friendlyError(Object error, {String fallback = 'Não foi possível concluir. Tente novamente.'}) {
  if (error is PostgrestException) {
    final hint = error.hint;
    if (hint != null && hint.startsWith('BLY_')) return error.message;
    switch (error.code) {
      case '42501':
        return 'Você não tem permissão para esta ação.';
      case '23505':
        return 'Já existe um registro com estes dados.';
      case '23514':
        return 'Algum campo está em formato inválido.';
    }
    return fallback;
  }
  if (error is AuthException) {
    switch (error.message) {
      case 'Invalid login credentials':
        return 'E-mail ou senha incorretos.';
      case 'Email not confirmed':
        return 'Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.';
      case 'User already registered':
        return 'Já existe uma conta com este e-mail.';
    }
    if (error.statusCode == '429') return 'Muitas tentativas. Aguarde alguns minutos.';
    return fallback;
  }
  return fallback;
}
