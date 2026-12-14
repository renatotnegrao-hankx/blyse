import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/errors.dart';
import '../../core/validation.dart';
import '../../data/models.dart';
import '../../data/repositories.dart';
import '../../theme/blyse_tokens.dart';
import '../../widgets/blyse_widgets.dart';

/// 9. Seleção do perfil: em qual empresa (e com qual perfil) trabalhar agora.
class CompanySelectScreen extends ConsumerStatefulWidget {
  const CompanySelectScreen({super.key});
  @override
  ConsumerState<CompanySelectScreen> createState() => _CompanySelectScreenState();
}

class _CompanySelectScreenState extends ConsumerState<CompanySelectScreen> {
  bool _termsRecorded = false;

  @override
  void initState() {
    super.initState();
    // Primeiro acesso após confirmar o e-mail: registra o aceite dos termos.
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (_termsRecorded) return;
      _termsRecorded = true;
      try {
        await ref.read(authRepositoryProvider).recordTermsAcceptance();
      } catch (_) {
        // não bloqueia o uso; será tentado novamente no próximo acesso
      }
    });
  }

  void _open(MyCompany c) {
    ref.read(currentCompanyIdProvider.notifier).state = c.companyId;
    context.go('/app');
  }

  @override
  Widget build(BuildContext context) {
    final companies = ref.watch(myCompaniesProvider);
    final user = ref.watch(authRepositoryProvider).currentUser;
    final firstName = (user?.userMetadata?['full_name'] as String? ?? '').split(' ').first;

    return Scaffold(
      appBar: AppBar(
        title: const BlyseLogo(size: 26),
        actions: [
          TextButton(onPressed: () => ref.read(authRepositoryProvider).signOut(), child: const Text('Sair')),
        ],
      ),
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: () => ref.refresh(myCompaniesProvider.future),
          child: ListView(
            padding: const EdgeInsets.all(BlyseSpace.s5),
            children: [
              Text(firstName.isEmpty ? 'Olá!' : 'Olá, $firstName!', style: BlyseType.h1),
              const Gap(BlyseSpace.s1),
              Text('Como você vai usar o Blyse agora?', style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary)),
              const Gap(BlyseSpace.s5),
              ...companies.when<List<Widget>>(
                loading: () => [const Padding(padding: EdgeInsets.all(BlyseSpace.s8), child: Center(child: CircularProgressIndicator()))],
                error: (e, _) => [
                  BlyseBanner(message: friendlyError(e, fallback: 'Não foi possível carregar suas empresas.'), tone: BannerTone.danger),
                  const Gap(BlyseSpace.s3),
                  BlyseButton(label: 'Tentar novamente', secondary: true, onPressed: () => ref.invalidate(myCompaniesProvider)),
                ],
                data: (list) => list.isEmpty
                    ? [
                        const Card(
                          child: EmptyState(
                            icon: Icons.storefront_outlined,
                            title: 'Nenhuma empresa ainda',
                            description: 'Cadastre seu negócio ou, se recebeu um convite, informe o link enviado pela empresa.',
                          ),
                        ),
                      ]
                    : [
                        for (final c in list)
                          Padding(
                            padding: const EdgeInsets.only(bottom: BlyseSpace.s3),
                            child: Card(
                              child: ListTile(
                                minVerticalPadding: BlyseSpace.s3,
                                contentPadding: const EdgeInsets.symmetric(horizontal: BlyseSpace.s4, vertical: BlyseSpace.s1),
                                leading: CircleAvatar(
                                  backgroundColor: BlyseColors.brandTint,
                                  foregroundColor: BlyseColors.brandMagenta,
                                  child: Text(c.tradeName.characters.first.toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800)),
                                ),
                                title: Text(c.tradeName, style: BlyseType.h3),
                                subtitle: Text(c.kind == CompanyKind.autonomous ? '${c.role.label} · Autônomo' : c.role.label),
                                trailing: const Icon(Icons.chevron_right),
                                onTap: () => _open(c),
                              ),
                            ),
                          ),
                      ],
              ),
              const Gap(BlyseSpace.s4),
              BlyseButton(label: 'Cadastrar meu negócio', icon: Icons.add, onPressed: () => context.push('/empresas/nova')),
              const Gap(BlyseSpace.s3),
              BlyseButton(label: 'Tenho um convite', icon: Icons.mail_outline, secondary: true, onPressed: () => context.push('/convite')),
            ],
          ),
        ),
      ),
    );
  }
}

/// 10–13. Cadastro do estabelecimento / autônomo + especialidades (configuração inicial).
class CreateCompanyScreen extends ConsumerStatefulWidget {
  const CreateCompanyScreen({super.key});
  @override
  ConsumerState<CreateCompanyScreen> createState() => _CreateCompanyScreenState();
}

class _CreateCompanyScreenState extends ConsumerState<CreateCompanyScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _slug = TextEditingController();
  final _phone = TextEditingController();
  final _document = TextEditingController();
  CompanyKind _kind = CompanyKind.establishment;
  final Set<String> _specialties = {};
  bool _slugTouched = false;
  bool _busy = false;
  bool _specialtiesError = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    _slug.dispose();
    _phone.dispose();
    _document.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final valid = _form.currentState!.validate();
    setState(() => _specialtiesError = _specialties.isEmpty);
    if (!valid || _specialties.isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = ref.read(companyRepositoryProvider);
    try {
      final id = await repo.createCompany(
        tradeName: _name.text,
        slug: _slug.text,
        kind: _kind,
        specialties: _specialties.toList(),
        phone: _phone.text,
        document: _document.text,
      );
      if (!mounted) return;
      ref.invalidate(myCompaniesProvider);
      ref.read(currentCompanyIdProvider.notifier).state = id;
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Negócio cadastrado!')));
      context.go('/app');
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e, fallback: 'Não foi possível cadastrar o negócio.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Cadastrar negócio')),
        body: SafeArea(
          child: Form(
            key: _form,
            autovalidateMode: AutovalidateMode.onUserInteraction,
            child: ListView(
              padding: const EdgeInsets.all(BlyseSpace.s5),
              children: [
                Text('Como você vai usar o Blyse?', style: BlyseType.label),
                const Gap(BlyseSpace.s2),
                SegmentedButton<CompanyKind>(
                  segments: const [
                    ButtonSegment(value: CompanyKind.establishment, label: Text('Estabelecimento'), icon: Icon(Icons.storefront_outlined)),
                    ButtonSegment(value: CompanyKind.autonomous, label: Text('Autônomo'), icon: Icon(Icons.person_outline)),
                  ],
                  selected: {_kind},
                  onSelectionChanged: (s) => setState(() => _kind = s.first),
                ),
                const Gap(BlyseSpace.s5),
                TextFormField(
                  controller: _name,
                  decoration: const InputDecoration(labelText: 'Nome do negócio'),
                  textCapitalization: TextCapitalization.words,
                  onChanged: (v) {
                    if (!_slugTouched) _slug.text = slugify(v);
                  },
                  validator: (v) => (v ?? '').trim().length < 2 ? 'Informe o nome do negócio.' : null,
                ),
                const Gap(BlyseSpace.s4),
                TextFormField(
                  controller: _slug,
                  decoration: const InputDecoration(
                    labelText: 'Endereço do agendamento online',
                    prefixText: 'blyse.app/',
                    helperText: 'Link que seus clientes usarão para agendar.',
                  ),
                  autocorrect: false,
                  onChanged: (_) => _slugTouched = true,
                  validator: (v) => isValidSlug(slugify(v ?? '')) ? null : 'Use de 3 a 48 letras minúsculas, números e hífens.',
                ),
                const Gap(BlyseSpace.s5),
                Text('Especialidades', style: BlyseType.label),
                const Gap(BlyseSpace.s2),
                Wrap(spacing: BlyseSpace.s2, runSpacing: BlyseSpace.s2, children: [
                  for (final (value, label) in specialties)
                    FilterChip(
                      label: Text(label),
                      selected: _specialties.contains(value),
                      onSelected: (on) => setState(() {
                        on ? _specialties.add(value) : _specialties.remove(value);
                        _specialtiesError = false;
                      }),
                    ),
                ]),
                if (_specialtiesError)
                  Padding(
                    padding: const EdgeInsets.only(top: BlyseSpace.s2),
                    child: Text('Selecione ao menos uma especialidade.', style: BlyseType.caption.copyWith(color: BlyseColors.feedbackDanger)),
                  ),
                const Gap(BlyseSpace.s5),
                TextFormField(
                  controller: _phone,
                  decoration: const InputDecoration(labelText: 'WhatsApp do negócio (opcional)', hintText: '(11) 99999-0000'),
                  keyboardType: TextInputType.phone,
                  autofillHints: const [AutofillHints.telephoneNumber],
                  validator: (v) => isValidPhone(v ?? '') ? null : 'Telefone inválido. Inclua o DDD.',
                ),
                const Gap(BlyseSpace.s4),
                TextFormField(
                  controller: _document,
                  decoration: const InputDecoration(labelText: 'CPF ou CNPJ (opcional)'),
                  keyboardType: TextInputType.number,
                  validator: (v) => isValidDocument(v ?? '') ? null : 'CPF ou CNPJ inválido.',
                ),
                const Gap(BlyseSpace.s5),
                if (_error != null) ...[BlyseBanner(message: _error!, tone: BannerTone.danger), const Gap(BlyseSpace.s3)],
                BlyseButton(label: 'Cadastrar e continuar', loading: _busy, onPressed: _submit),
              ],
            ),
          ),
        ),
      );
}

/// Aceite de convite colando o link recebido (deep link direto fica para a Fase 6).
class AcceptInviteScreen extends ConsumerStatefulWidget {
  const AcceptInviteScreen({super.key});
  @override
  ConsumerState<AcceptInviteScreen> createState() => _AcceptInviteScreenState();
}

class _AcceptInviteScreenState extends ConsumerState<AcceptInviteScreen> {
  final _form = GlobalKey<FormState>();
  final _link = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _link.dispose();
    super.dispose();
  }

  static String? _tokenFrom(String input) {
    final m = RegExp(r'([a-f0-9]{64})').firstMatch(input.trim());
    return m?.group(1);
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    final repo = ref.read(companyRepositoryProvider);
    try {
      final companyId = await repo.acceptInvitation(_tokenFrom(_link.text)!);
      if (!mounted) return;
      ref.invalidate(myCompaniesProvider);
      ref.read(currentCompanyIdProvider.notifier).state = companyId;
      context.go('/app');
    } catch (e) {
      if (mounted) setState(() => _error = friendlyError(e, fallback: 'Não foi possível aceitar o convite.'));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
        appBar: AppBar(title: const Text('Aceitar convite')),
        body: SafeArea(
          child: ListView(padding: const EdgeInsets.all(BlyseSpace.s5), children: [
            Text('Cole o link de convite que a empresa enviou para você.', style: BlyseType.body),
            const Gap(BlyseSpace.s4),
            Form(
              key: _form,
              child: TextFormField(
                controller: _link,
                decoration: const InputDecoration(labelText: 'Link do convite'),
                keyboardType: TextInputType.url,
                autocorrect: false,
                validator: (v) => _tokenFrom(v ?? '') == null ? 'Link de convite inválido.' : null,
              ),
            ),
            const Gap(BlyseSpace.s4),
            if (_error != null) ...[BlyseBanner(message: _error!, tone: BannerTone.danger), const Gap(BlyseSpace.s3)],
            BlyseButton(label: 'Aceitar convite', loading: _busy, onPressed: _submit),
          ]),
        ),
      );
}
