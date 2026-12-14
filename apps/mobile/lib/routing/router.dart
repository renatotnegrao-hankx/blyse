import 'dart:async';

import 'package:firebase_auth/firebase_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../data/repositories.dart';
import '../features/auth/auth_screens.dart';
import '../features/companies/company_screens.dart';
import '../features/home/home_screen.dart';
import '../features/onboarding/onboarding_screens.dart';

/// Rotas acessíveis sem login.
const _publicRoutes = {'/', '/apresentacao', '/entrar', '/criar-conta', '/recuperar-senha'};
const _authOnlyRoutes = {'/apresentacao', '/entrar', '/criar-conta', '/recuperar-senha'};

/// Reavalia os redirecionamentos quando a sessão ou o token mudam.
class _AuthListenable extends ChangeNotifier {
  _AuthListenable(Stream<User?> stream) {
    _sub = stream.listen((_) => notifyListeners());
  }
  late final StreamSubscription<User?> _sub;

  @override
  void dispose() {
    unawaited(_sub.cancel());
    super.dispose();
  }
}

final routerProvider = Provider<GoRouter>((ref) {
  final auth = ref.watch(firebaseAuthProvider);
  final listenable = _AuthListenable(auth.idTokenChanges());
  ref.onDispose(listenable.dispose);

  return GoRouter(
    initialLocation: '/',
    refreshListenable: listenable,
    redirect: (context, state) {
      final user = auth.currentUser;
      final path = state.matchedLocation;
      if (path == '/') return null; // a splash decide
      if (user == null) return _publicRoutes.contains(path) ? null : '/entrar';
      // logado, mas e-mail ainda não confirmado: só a tela de verificação
      if (!user.emailVerified) return path == '/verifique-email' ? null : '/verifique-email';
      if (_authOnlyRoutes.contains(path) || path == '/verifique-email') return '/empresas';
      return null;
    },
    routes: [
      GoRoute(path: '/', builder: (_, __) => const SplashScreen()),
      GoRoute(path: '/apresentacao', builder: (_, __) => const IntroScreen()),
      GoRoute(path: '/entrar', builder: (_, __) => const LoginScreen()),
      GoRoute(path: '/criar-conta', builder: (_, __) => const SignupScreen()),
      GoRoute(path: '/recuperar-senha', builder: (_, __) => const ForgotPasswordScreen()),
      GoRoute(path: '/verifique-email', builder: (_, __) => const VerifyEmailScreen()),
      GoRoute(path: '/empresas', builder: (_, __) => const CompanySelectScreen()),
      GoRoute(path: '/empresas/nova', builder: (_, __) => const CreateCompanyScreen()),
      GoRoute(path: '/convite', builder: (_, __) => const AcceptInviteScreen()),
      GoRoute(path: '/app', builder: (_, __) => const HomeShell()),
    ],
    errorBuilder: (_, __) => const NotFoundScreen(),
    debugLogDiagnostics: kDebugMode,
  );
});
