import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config.dart';
import '../../core/errors.dart';
import '../../data/models.dart';
import '../../data/repositories.dart';
import '../../theme/blyse_tokens.dart';
import '../../widgets/blyse_widgets.dart';

/// Empresa atual resolvida a partir do id selecionado.
final currentCompanyProvider = Provider.autoDispose<AsyncValue<MyCompany?>>((ref) {
  final id = ref.watch(currentCompanyIdProvider);
  return ref.watch(myCompaniesProvider).whenData((list) {
    for (final c in list) {
      if (c.companyId == id) return c;
    }
    return null;
  });
});

/// Estrutura principal do app com navegação inferior.
class HomeShell extends ConsumerStatefulWidget {
  const HomeShell({super.key});
  @override
  ConsumerState<HomeShell> createState() => _HomeShellState();
}

class _HomeShellState extends ConsumerState<HomeShell> {
  int _tab = 0;

  @override
  Widget build(BuildContext context) {
    final company = ref.watch(currentCompanyProvider);
    return company.when<Widget>(
      loading: () => const Scaffold(body: Center(child: CircularProgressIndicator())),
      error: (e, _) => Scaffold(
        body: AuthScaffold(children: [
          BlyseBanner(message: friendlyError(e), tone: BannerTone.danger),
          const Gap(BlyseSpace.s3),
          BlyseButton(label: 'Tentar novamente', onPressed: () => ref.invalidate(myCompaniesProvider)),
        ]),
      ),
      data: (c) {
        if (c == null) {
          // sem empresa selecionada (ou acesso suspenso): volta à seleção
          WidgetsBinding.instance.addPostFrameCallback((_) {
            if (mounted) context.go('/empresas');
          });
          return const Scaffold(body: SizedBox.shrink());
        }
        final pages = [
          _DashboardTab(company: c),
          const _ComingSoonTab(title: 'Agenda', icon: Icons.calendar_month_outlined, phase: 2,
              text: 'Agenda diária, semanal e mensal, novos agendamentos, encaixes e bloqueios.'),
          const _ComingSoonTab(title: 'Clientes', icon: Icons.people_outline, phase: 2,
              text: 'Cadastro, histórico de atendimentos, preferências e aniversários.'),
          _MoreTab(company: c),
        ];
        return Scaffold(
          body: SafeArea(child: IndexedStack(index: _tab, children: pages)),
          bottomNavigationBar: NavigationBar(
            selectedIndex: _tab,
            onDestinationSelected: (i) => setState(() => _tab = i),
            destinations: const [
              NavigationDestination(icon: Icon(Icons.home_outlined), selectedIcon: Icon(Icons.home), label: 'Início'),
              NavigationDestination(icon: Icon(Icons.calendar_month_outlined), selectedIcon: Icon(Icons.calendar_month), label: 'Agenda'),
              NavigationDestination(icon: Icon(Icons.people_outline), selectedIcon: Icon(Icons.people), label: 'Clientes'),
              NavigationDestination(icon: Icon(Icons.menu), label: 'Mais'),
            ],
          ),
        );
      },
    );
  }
}

class _DashboardTab extends ConsumerWidget {
  const _DashboardTab({required this.company});
  final MyCompany company;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final user = ref.watch(authRepositoryProvider).currentUser;
    final firstName = (user?.userMetadata?['full_name'] as String? ?? '').split(' ').first;
    return ListView(padding: const EdgeInsets.all(BlyseSpace.s5), children: [
      Text(firstName.isEmpty ? 'Olá!' : 'Olá, $firstName!', style: BlyseType.h1),
      Text(company.tradeName, style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary)),
      const Gap(BlyseSpace.s5),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(BlyseSpace.s4),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Text('Próximos passos', style: BlyseType.h3),
            const Gap(BlyseSpace.s3),
            const _Step(label: 'Dados do negócio, unidades e equipe', note: 'Disponível no painel web'),
            const _Step(label: 'Serviços, preços e duração', phase: 2),
            const _Step(label: 'Horários de funcionamento', phase: 2),
            const _Step(label: 'Agendamento online', phase: 2),
          ]),
        ),
      ),
      const Gap(BlyseSpace.s4),
      const Card(
        child: EmptyState(
          icon: Icons.event_available_outlined,
          title: 'Atendimentos de hoje',
          description: 'Faturamento do dia, próximos agendamentos e ocupação aparecerão aqui com dados reais a partir das Fases 2 e 3.',
        ),
      ),
    ]);
  }
}

class _Step extends StatelessWidget {
  const _Step({required this.label, this.phase, this.note});
  final String label;
  final int? phase;
  final String? note;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: BlyseSpace.s2),
        child: Row(children: [
          Icon(phase == null ? Icons.radio_button_unchecked : Icons.schedule, size: 20, color: BlyseColors.neutralGray),
          const SizedBox(width: BlyseSpace.s3),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(label, style: BlyseType.body),
              if (note != null) Text(note!, style: BlyseType.caption.copyWith(color: BlyseColors.neutralTextSecondary)),
            ]),
          ),
          if (phase != null) PhaseBadge(phase!),
        ]),
      );
}

class _ComingSoonTab extends StatelessWidget {
  const _ComingSoonTab({required this.title, required this.icon, required this.phase, required this.text});
  final String title;
  final IconData icon;
  final int phase;
  final String text;

  @override
  Widget build(BuildContext context) => ListView(padding: const EdgeInsets.all(BlyseSpace.s5), children: [
        Row(children: [Expanded(child: Text(title, style: BlyseType.h1)), PhaseBadge(phase)]),
        const Gap(BlyseSpace.s6),
        EmptyState(icon: icon, title: 'Chega na Fase $phase', description: text),
      ]);
}

class _MoreTab extends ConsumerWidget {
  const _MoreTab({required this.company});
  final MyCompany company;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final perms = ref.watch(myPermissionsProvider(company.companyId));
    final canManage = perms.valueOrNull?.contains('users.manage') ?? false;
    return ListView(padding: const EdgeInsets.all(BlyseSpace.s5), children: [
      Text('Mais', style: BlyseType.h1),
      const Gap(BlyseSpace.s4),
      Card(
        child: Column(children: [
          ListTile(
            leading: const Icon(Icons.swap_horiz),
            title: const Text('Trocar empresa'),
            subtitle: Text('${company.tradeName} · ${company.role.label}'),
            onTap: () => context.go('/empresas'),
          ),
          const Divider(),
          ListTile(
            leading: const Icon(Icons.desktop_windows_outlined),
            title: const Text('Painel web'),
            subtitle: Text(canManage
                ? 'Unidades, equipe, convites e permissões: ${AppConfig.siteUrl}'
                : 'Configurações completas: ${AppConfig.siteUrl}'),
          ),
        ]),
      ),
      const Gap(BlyseSpace.s4),
      Card(
        child: Column(children: [
          for (final (label, phase) in const [
            ('Serviços', 2), ('Equipe', 2), ('Financeiro e caixa', 3), ('Comissões', 3), ('Relatórios', 3),
            ('Pacotes e assinaturas', 4), ('Estoque', 4), ('WhatsApp e automações', 5),
          ])
            ListTile(title: Text(label, style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary)), trailing: PhaseBadge(phase), enabled: false),
        ]),
      ),
      const Gap(BlyseSpace.s4),
      BlyseButton(
        label: 'Sair da conta',
        secondary: true,
        onPressed: () async {
          final ok = await showDialog<bool>(
            context: context,
            builder: (ctx) => AlertDialog(
              title: const Text('Sair da conta?'),
              actions: [
                TextButton(onPressed: () => Navigator.of(ctx).pop(false), child: const Text('Cancelar')),
                FilledButton(onPressed: () => Navigator.of(ctx).pop(true), child: const Text('Sair')),
              ],
            ),
          );
          if (ok ?? false) await ref.read(authRepositoryProvider).signOut();
        },
      ),
    ]);
  }
}
