import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../data/repositories.dart';
import '../features/auth/auth_screens.dart';
import '../features/companies/company_screens.dart';
import '../features/home/home_screen.dart';
import '../features/onboarding/onboarding_screens.dart';

/// Rotas acessíveis sem login.
const _publicRoutes = {'/', '/apresentacao', '/entrar', '/criar-conta', '/recuperar-senha', '/verifique-email'};
const _authOnlyRoutes = {'/apresentacao', '/entrar', '/criar-conta', '/recuperar-senha', '/verifique-email'};

/// Reavalia os redirecionamentos quando a sessão muda e guarda o evento de
/// recuperação de senha (o link do e-mail abre o app já autenticado).
class _AuthListenable extends ChangeNotifier {
  _AuthListenable(Stream<AuthState> stream) {
    _sub = stream.listen((s) {
      if (s.event == AuthChangeEvent.passwordRecovery) recovering = true;
      if (s.event == AuthChangeEvent.signedOut) recovering = false;
      notifyListeners();
    });
  }
  late final StreamSubscription<AuthState> _sub;
  bool recovering = false;

  @override
  void dispose() {
    unawaited(_sub.cancel());
    super.dispose();
  }
}

final routerProvider = Provider<GoRouter>((ref) {
  final auth = ref.watch(supabaseProvider).auth;
  final listenable = _AuthListenable(auth.onAuthStateChange);
  ref.onDispose(listenable.dispose);

  return GoRouter(
    initialLocation: '/',
    refreshListenable: listenable,
    redirect: (context, state) {
      final loggedIn = auth.currentSession != null;
      final path = state.matchedLocation;
      if (listenable.recovering && loggedIn && path != '/nova-senha') return '/nova-senha';
      if (path == '/') return null; // a splash decide
      if (!loggedIn && !_publicRoutes.contains(path)) return '/entrar';
      if (loggedIn && _authOnlyRoutes.contains(path)) return '/empresas';
      return null;
    },
    routes: [
      GoRoute(path: '/', builder: (_, __) => const SplashScreen()),
      GoRoute(path: '/apresentacao', builder: (_, __) => const IntroScreen()),
      GoRoute(path: '/entrar', builder: (_, __) => const LoginScreen()),
      GoRoute(path: '/criar-conta', builder: (_, __) => const SignupScreen()),
      GoRoute(path: '/recuperar-senha', builder: (_, __) => const ForgotPasswordScreen()),
      GoRoute(path: '/verifique-email', builder: (_, s) => VerifyEmailScreen(email: s.uri.queryParameters['email'] ?? '')),
      GoRoute(path: '/nova-senha', builder: (_, __) => NewPasswordScreen(onDone: () => listenable.recovering = false)),
      GoRoute(path: '/empresas', builder: (_, __) => const CompanySelectScreen()),
      GoRoute(path: '/empresas/nova', builder: (_, __) => const CreateCompanyScreen()),
      GoRoute(path: '/convite', builder: (_, __) => const AcceptInviteScreen()),
      GoRoute(path: '/app', builder: (_, __) => const HomeShell()),
    ],
    errorBuilder: (_, __) => const NotFoundScreen(),
    debugLogDiagnostics: kDebugMode,
  );
});
