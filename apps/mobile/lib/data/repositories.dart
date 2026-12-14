import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../core/config.dart';
import '../core/validation.dart';
import 'models.dart';

final supabaseProvider = Provider<SupabaseClient>((ref) => Supabase.instance.client);

/// Sessão atual; reemite a cada mudança de autenticação.
final authStateProvider = StreamProvider<AuthState>((ref) => ref.watch(supabaseProvider).auth.onAuthStateChange);

final authRepositoryProvider = Provider((ref) => AuthRepository(ref.watch(supabaseProvider)));
final companyRepositoryProvider = Provider((ref) => CompanyRepository(ref.watch(supabaseProvider)));

/// Empresas do usuário logado. Invalide após criar empresa ou aceitar convite.
final myCompaniesProvider = FutureProvider.autoDispose<List<MyCompany>>((ref) {
  ref.watch(authStateProvider);
  return ref.watch(companyRepositoryProvider).myCompanies();
});

/// Empresa selecionada (id). Nula até a pessoa escolher.
final currentCompanyIdProvider = StateProvider<String?>((ref) => null);

/// Permissões efetivas na empresa atual — a UI usa para mostrar/ocultar; o banco decide.
final myPermissionsProvider = FutureProvider.autoDispose.family<Set<String>, String>((ref, companyId) {
  return ref.watch(companyRepositoryProvider).myPermissions(companyId);
});

final class AuthRepository {
  AuthRepository(this._db);
  final SupabaseClient _db;

  User? get currentUser => _db.auth.currentUser;

  Future<void> signIn(String email, String password) =>
      _db.auth.signInWithPassword(email: email.trim().toLowerCase(), password: password);

  Future<void> signUp({required String fullName, required String email, required String password}) => _db.auth.signUp(
        email: email.trim().toLowerCase(),
        password: password,
        data: {'full_name': fullName.trim(), 'terms_version': AppConfig.termsVersion},
        emailRedirectTo: AppConfig.authRedirect,
      );

  Future<void> resendConfirmation(String email) =>
      _db.auth.resend(type: OtpType.signup, email: email.trim().toLowerCase(), emailRedirectTo: AppConfig.authRedirect);

  Future<void> requestPasswordReset(String email) =>
      _db.auth.resetPasswordForEmail(email.trim().toLowerCase(), redirectTo: AppConfig.authRedirect);

  Future<void> updatePassword(String password) => _db.auth.updateUser(UserAttributes(password: password));

  /// Registra o aceite feito no cadastro (LGPD), quando ainda não registrado.
  Future<void> recordTermsAcceptance() async {
    final version = currentUser?.userMetadata?['terms_version'];
    if (version is String && version.isNotEmpty) {
      await _db.rpc<void>('accept_terms', params: {'p_version': version});
    }
  }

  Future<void> signOut() => _db.auth.signOut();
}

final class CompanyRepository {
  CompanyRepository(this._db);
  final SupabaseClient _db;

  Future<List<MyCompany>> myCompanies() async {
    if (_db.auth.currentUser == null) return const [];
    final rows = await _db.rpc<List<dynamic>>('my_companies');
    return rows.cast<Map<String, dynamic>>().map(MyCompany.fromJson).toList(growable: false);
  }

  Future<Set<String>> myPermissions(String companyId) async {
    final rows = await _db.rpc<List<dynamic>>('my_permissions', params: {'p_company': companyId});
    return rows.cast<String>().toSet();
  }

  /// Cria empresa + unidade principal + vínculo de proprietário (transação no banco).
  Future<String> createCompany({
    required String tradeName,
    required String slug,
    required CompanyKind kind,
    required List<String> specialties,
    String? phone,
    String? document,
  }) async {
    final id = await _db.rpc<String>('create_company', params: {
      'p_trade_name': tradeName.trim(),
      'p_slug': slugify(slug),
      'p_kind': kind.name,
      'p_specialties': specialties,
      'p_phone': (phone == null || onlyDigits(phone).isEmpty) ? null : onlyDigits(phone),
      'p_document': (document == null || onlyDigits(document).isEmpty) ? null : onlyDigits(document),
    });
    return id;
  }

  /// Aceita convite recebido por link (o token vem do link /convite/<token>).
  Future<String> acceptInvitation(String token) => _db.rpc<String>('accept_invitation', params: {'p_token': token.trim()});
}
