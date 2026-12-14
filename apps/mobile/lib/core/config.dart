/// Configuração do app. As chaves do Firebase ficam em lib/firebase_options.dart
/// (gerado pelo `flutterfire configure`).
abstract final class AppConfig {
  /// Região das Cloud Functions (São Paulo).
  static const functionsRegion = 'southamerica-east1';

  /// Endereço do painel web (links de convite e termos).
  static const siteUrl = String.fromEnvironment('SITE_URL', defaultValue: 'https://blyse-1eb55.web.app');

  /// Versão vigente dos Termos/Política (manter igual a apps/web/src/lib/legal.ts).
  static const termsVersion = '2026-12-rascunho';

  /// `--dart-define=USE_EMULATORS=true` aponta para os emuladores locais.
  static const useEmulators = bool.fromEnvironment('USE_EMULATORS');
}
