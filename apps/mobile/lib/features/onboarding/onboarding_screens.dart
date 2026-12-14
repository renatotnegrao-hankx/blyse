import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../data/repositories.dart';
import '../../theme/blyse_tokens.dart';
import '../../widgets/blyse_widgets.dart';

/// 1. Splash: logotipo enquanto a sessão salva é restaurada.
class SplashScreen extends ConsumerStatefulWidget {
  const SplashScreen({super.key});
  @override
  ConsumerState<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends ConsumerState<SplashScreen> {
  @override
  void initState() {
    super.initState();
    unawaited(_decide());
  }

  Future<void> _decide() async {
    await Future<void>.delayed(const Duration(milliseconds: 600));
    if (!mounted) return;
    final loggedIn = ref.read(supabaseProvider).auth.currentSession != null;
    context.go(loggedIn ? '/empresas' : '/apresentacao');
  }

  @override
  Widget build(BuildContext context) => const Scaffold(
        backgroundColor: BlyseColors.brandMagenta,
        body: Center(child: BlyseLogo(size: 56, light: true)),
      );
}

/// 2. Apresentação inicial.
class IntroScreen extends StatelessWidget {
  const IntroScreen({super.key});

  static const _features = <(IconData, String)>[
    (Icons.calendar_month_outlined, 'Agenda inteligente'),
    (Icons.people_outline, 'Clientes e relacionamento'),
    (Icons.badge_outlined, 'Equipe e comissões'),
    (Icons.account_balance_wallet_outlined, 'Financeiro completo'),
    (Icons.chat_bubble_outline, 'Automação e WhatsApp'),
    (Icons.insert_chart_outlined, 'Relatórios e indicadores'),
  ];

  @override
  Widget build(BuildContext context) => Scaffold(
        body: Container(
          decoration: const BoxDecoration(
            gradient: LinearGradient(begin: Alignment.topLeft, end: Alignment.bottomRight, colors: [BlyseColors.brandMagenta, BlyseColors.brandWine]),
          ),
          child: SafeArea(
            child: Padding(
              padding: const EdgeInsets.all(BlyseSpace.s6),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const BlyseLogo(size: 40, light: true),
                const Spacer(),
                Text('Gestão profissional para negócios de beleza.', style: BlyseType.display.copyWith(color: BlyseColors.neutralWhite)),
                const Gap(BlyseSpace.s6),
                for (final (icon, label) in _features)
                  Padding(
                    padding: const EdgeInsets.only(bottom: BlyseSpace.s3),
                    child: Row(children: [
                      Icon(icon, color: BlyseColors.neutralWhite, size: 22),
                      const SizedBox(width: BlyseSpace.s3),
                      Text(label, style: BlyseType.body.copyWith(color: BlyseColors.neutralWhite, fontWeight: FontWeight.w500)),
                    ]),
                  ),
                const Spacer(),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    style: FilledButton.styleFrom(backgroundColor: BlyseColors.neutralWhite, foregroundColor: BlyseColors.brandMagenta),
                    onPressed: () => context.go('/entrar'),
                    child: const Text('Entrar'),
                  ),
                ),
                const Gap(BlyseSpace.s3),
                SizedBox(
                  width: double.infinity,
                  child: OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: BlyseColors.neutralWhite, side: const BorderSide(color: BlyseColors.neutralWhite)),
                    onPressed: () => context.go('/criar-conta'),
                    child: const Text('Criar nova conta'),
                  ),
                ),
              ]),
            ),
          ),
        ),
      );
}

/// Tela de rota inexistente.
class NotFoundScreen extends StatelessWidget {
  const NotFoundScreen({super.key});
  @override
  Widget build(BuildContext context) => AuthScaffold(children: [
        EmptyState(
          icon: Icons.search_off,
          title: 'Página não encontrada',
          action: FilledButton(onPressed: () => context.go('/'), child: const Text('Voltar ao início')),
        ),
      ]);
}

/// Exibida quando o app foi compilado sem as variáveis do Supabase.
class ConfigPendingApp extends StatelessWidget {
  const ConfigPendingApp({super.key});
  @override
  Widget build(BuildContext context) => const MaterialApp(
        debugShowCheckedModeBanner: false,
        home: AuthScaffold(children: [
          BlyseLogo(),
          Gap(BlyseSpace.s6),
          BlyseBanner(
            tone: BannerTone.warning,
            message: 'Configuração pendente: compile com --dart-define-from-file=env/dev.json contendo SUPABASE_URL e SUPABASE_PUBLISHABLE_KEY (veja env/example.json).',
          ),
        ]),
      );
}
