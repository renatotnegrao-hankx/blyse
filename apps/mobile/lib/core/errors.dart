import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:firebase_core/firebase_core.dart';

/// Converte erros do Firebase em mensagens claras (mesma regra do painel web).
String friendlyError(Object error, {String fallback = 'Não foi possível concluir. Tente novamente.'}) {
  if (error is FirebaseFunctionsException) {
    final details = error.details;
    if (details is Map && (details['code'] as String? ?? '').startsWith('BLY_') && error.message != null) {
      return error.message!;
    }
    if (error.code == 'permission-denied') return 'Você não tem permissão para esta ação.';
    if (error.code == 'unavailable') return 'Serviço indisponível no momento. Tente novamente.';
    return fallback;
  }
  if (error is FirebaseAuthException) {
    switch (error.code) {
      case 'invalid-credential':
      case 'wrong-password':
      case 'user-not-found':
        return 'E-mail ou senha incorretos.';
      case 'email-already-in-use':
        return 'Já existe uma conta com este e-mail.';
      case 'weak-password':
        return 'Senha fraca. Use pelo menos 8 caracteres, com letras e números.';
      case 'invalid-email':
        return 'E-mail inválido.';
      case 'too-many-requests':
        return 'Muitas tentativas. Aguarde alguns minutos.';
      case 'network-request-failed':
        return 'Sem conexão. Verifique sua internet.';
    }
    return fallback;
  }
  if (error is FirebaseException && error.code == 'permission-denied') {
    return 'Você não tem permissão para esta ação.';
  }
  return fallback;
}
