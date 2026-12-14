/// Configuração injetada no build:
/// `flutter run --dart-define-from-file=env/dev.json` (veja env/example.json).
abstract final class AppConfig {
  static const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  static const supabaseKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');
  static const siteUrl = String.fromEnvironment('SITE_URL', defaultValue: 'https://painel.blyse.app');

  /// Esquema de deep link para retorno de e-mails (confirmação e nova senha).
  static const authRedirect = 'io.blyse.app://login-callback';

  /// Versão vigente dos Termos/Política (manter igual a apps/web/src/lib/legal.ts).
  static const termsVersion = '2026-12-rascunho';

  static bool get isConfigured => supabaseUrl.isNotEmpty && supabaseKey.isNotEmpty;
}
