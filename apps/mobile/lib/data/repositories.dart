import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:cloud_functions/cloud_functions.dart';
import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../core/config.dart';
import '../core/validation.dart';
import 'models.dart';

final firebaseAuthProvider = Provider<FirebaseAuth>((ref) => FirebaseAuth.instance);
final firestoreProvider = Provider<FirebaseFirestore>((ref) => FirebaseFirestore.instance);
final functionsProvider = Provider<FirebaseFunctions>((ref) => FirebaseFunctions.instanceFor(region: AppConfig.functionsRegion));

/// Usuário atual; reemite a cada login, logout ou atualização do token.
final authUserProvider = StreamProvider<User?>((ref) => ref.watch(firebaseAuthProvider).idTokenChanges());

final authRepositoryProvider = Provider((ref) => AuthRepository(ref.watch(firebaseAuthProvider), ref.watch(functionsProvider)));
final companyRepositoryProvider = Provider(
  (ref) => CompanyRepository(ref.watch(firestoreProvider), ref.watch(functionsProvider), ref.watch(firebaseAuthProvider)),
);

/// Empresas do usuário logado, em tempo real (vínculos ativos).
final myCompaniesProvider = StreamProvider.autoDispose<List<MyCompany>>((ref) {
  final user = ref.watch(authUserProvider).valueOrNull;
  if (user == null) return Stream.value(const []);
  return ref.watch(companyRepositoryProvider).watchMyCompanies(user.uid);
});

/// Empresa selecionada (id). Nula até a pessoa escolher.
final currentCompanyIdProvider = StateProvider<String?>((ref) => null);

final class AuthRepository {
  AuthRepository(this._auth, this._functions);
  final FirebaseAuth _auth;
  final FirebaseFunctions _functions;

  User? get currentUser => _auth.currentUser;

  Future<void> signIn(String email, String password) =>
      _auth.signInWithEmailAndPassword(email: email.trim().toLowerCase(), password: password);

  /// Cria a conta, grava nome + aceite dos termos (LGPD) e envia a confirmação de e-mail.
  Future<void> signUp({required String fullName, required String email, required String password}) async {
    final cred = await _auth.createUserWithEmailAndPassword(email: email.trim().toLowerCase(), password: password);
    await cred.user!.updateDisplayName(fullName.trim());
    await _functions.httpsCallable('completeSignup').call<dynamic>({'fullName': fullName.trim(), 'termsVersion': AppConfig.termsVersion});
    await cred.user!.sendEmailVerification();
  }

  Future<void> resendConfirmation() async => _auth.currentUser?.sendEmailVerification();

  /// Recarrega o usuário; true se o e-mail já foi confirmado (e atualiza o token).
  Future<bool> refreshEmailVerified() async {
    final user = _auth.currentUser;
    if (user == null) return false;
    await user.reload();
    final fresh = _auth.currentUser;
    if (fresh?.emailVerified ?? false) {
      await fresh!.getIdToken(true);
      return true;
    }
    return false;
  }

  /// O link do e-mail abre a página do Firebase para criar a nova senha.
  Future<void> requestPasswordReset(String email) => _auth.sendPasswordResetEmail(email: email.trim().toLowerCase());

  Future<void> signOut() => _auth.signOut();
}

final class CompanyRepository {
  CompanyRepository(this._db, this._functions, this._auth);
  final FirebaseFirestore _db;
  final FirebaseFunctions _functions;
  final FirebaseAuth _auth;

  Stream<List<MyCompany>> watchMyCompanies(String uid) => _db
      .collectionGroup('members')
      .where('uid', isEqualTo: uid)
      .snapshots()
      .map((snap) => snap.docs
          .map((d) => MyCompany.fromMember(d.reference.parent.parent!.id, d.data()))
          .where((c) => c.isActive)
          .toList(growable: false)
        ..sort((a, b) => a.tradeName.toLowerCase().compareTo(b.tradeName.toLowerCase())));

  /// Cria empresa + unidade principal + vínculo de proprietário (Cloud Function).
  Future<String> createCompany({
    required String tradeName,
    required String slug,
    required CompanyKind kind,
    required List<String> specialties,
    String? phone,
    String? document,
  }) async {
    final res = await _functions.httpsCallable('createCompany').call<Map<String, dynamic>>({
      'tradeName': tradeName.trim(),
      'slug': slugify(slug),
      'kind': kind.name,
      'specialties': specialties,
      'phone': onlyDigits(phone ?? ''),
      'document': onlyDigits(document ?? ''),
    });
    return res.data['companyId'] as String;
  }

  /// Aceita convite recebido por link (o token vem do link `/convite/<token>`).
  Future<String> acceptInvitation(String token) async {
    final res = await _functions.httpsCallable('acceptInvitation').call<Map<String, dynamic>>({'token': token.trim()});
    return res.data['companyId'] as String;
  }

  String? get uid => _auth.currentUser?.uid;
}
