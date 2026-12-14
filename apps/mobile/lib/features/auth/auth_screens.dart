import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/config.dart';
import '../../core/errors.dart';
import '../../core/validation.dart';
import '../../data/repositories.dart';
import '../../theme/blyse_tokens.dart';
import '../../widgets/blyse_widgets.dart';

/// Mixin com estado comum: carregando + mensagem de erro/sucesso.
mixin _Busy<T extends StatefulWidget> on State<T> {
  bool busy = false;
  String? error;
  String? success;

  Future<void> run(Future<void> Function() action) async {
    setState(() {
      busy = true;
      error = null;
      success = null;
    });
    try {
      await action();
    } catch (e) {
      if (mounted) setState(() => error = friendlyError(e));
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }
}

/// 3. Login.
class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});
  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> with _Busy {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _obscure = true;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final repo = ref.read(authRepositoryProvider);
    await run(() => repo.signIn(_email.text, _password.text));
    // o roteador redireciona para /empresas quando a sessão é criada
  }

  @override
  Widget build(BuildContext context) => AuthScaffold(children: [
        const BlyseLogo(size: 40),
        const Gap(BlyseSpace.s6),
        Text('Acesse sua conta', style: BlyseType.h1),
        const Gap(BlyseSpace.s1),
        Text('Entre para gerenciar seu negócio.', style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary)),
        const Gap(BlyseSpace.s6),
        Form(
          key: _form,
          autovalidateMode: AutovalidateMode.onUserInteraction,
          child: AutofillGroup(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TextFormField(
                controller: _email,
                decoration: const InputDecoration(labelText: 'E-mail', prefixIcon: Icon(Icons.mail_outline)),
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                textInputAction: TextInputAction.next,
                validator: (v) => isValidEmail(v ?? '') ? null : 'Informe um e-mail válido.',
              ),
              const Gap(BlyseSpace.s4),
              TextFormField(
                controller: _password,
                obscureText: _obscure,
                decoration: InputDecoration(
                  labelText: 'Senha',
                  prefixIcon: const Icon(Icons.lock_outline),
                  suffixIcon: IconButton(
                    tooltip: _obscure ? 'Mostrar senha' : 'Ocultar senha',
                    icon: Icon(_obscure ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                    onPressed: () => setState(() => _obscure = !_obscure),
                  ),
                ),
                autofillHints: const [AutofillHints.password],
                textInputAction: TextInputAction.done,
                onFieldSubmitted: (_) => _submit(),
                validator: (v) => (v ?? '').isEmpty ? 'Informe sua senha.' : null,
              ),
            ]),
          ),
        ),
        Align(
          alignment: AlignmentDirectional.centerEnd,
          child: TextButton(onPressed: () => context.push('/recuperar-senha'), child: const Text('Esqueci minha senha')),
        ),
        if (error != null) ...[BlyseBanner(message: error!, tone: BannerTone.danger), const Gap(BlyseSpace.s3)],
        BlyseButton(label: 'Entrar', loading: busy, onPressed: _submit),
        const Gap(BlyseSpace.s4),
        BlyseButton(label: 'Criar nova conta', secondary: true, onPressed: () => context.go('/criar-conta')),
      ]);
}

/// 4/5. Cadastro de conta (estabelecimento ou autônomo é escolhido depois) + aceite de termos.
class SignupScreen extends ConsumerStatefulWidget {
  const SignupScreen({super.key});
  @override
  ConsumerState<SignupScreen> createState() => _SignupScreenState();
}

class _SignupScreenState extends ConsumerState<SignupScreen> with _Busy {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _terms = false;
  bool _termsError = false;

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final valid = _form.currentState!.validate();
    setState(() => _termsError = !_terms);
    if (!valid || !_terms) return;
    final repo = ref.read(authRepositoryProvider);
    final email = _email.text.trim();
    await run(() => repo.signUp(fullName: _name.text, email: email, password: _password.text));
    if (mounted && error == null) context.go('/verifique-email?email=${Uri.encodeQueryComponent(email)}');
  }

  @override
  Widget build(BuildContext context) => AuthScaffold(showBack: true, children: [
        Text('Crie sua conta', style: BlyseType.h1),
        const Gap(BlyseSpace.s1),
        Text('Depois você cadastra seu estabelecimento ou seu atendimento autônomo.',
            style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary)),
        const Gap(BlyseSpace.s6),
        Form(
          key: _form,
          autovalidateMode: AutovalidateMode.onUserInteraction,
          child: AutofillGroup(
            child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              TextFormField(
                controller: _name,
                decoration: const InputDecoration(labelText: 'Nome completo'),
                textCapitalization: TextCapitalization.words,
                autofillHints: const [AutofillHints.name],
                textInputAction: TextInputAction.next,
                validator: (v) => (v ?? '').trim().length < 3 ? 'Informe seu nome completo.' : null,
              ),
              const Gap(BlyseSpace.s4),
              TextFormField(
                controller: _email,
                decoration: const InputDecoration(labelText: 'E-mail'),
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                textInputAction: TextInputAction.next,
                validator: (v) => isValidEmail(v ?? '') ? null : 'E-mail inválido.',
              ),
              const Gap(BlyseSpace.s4),
              TextFormField(
                controller: _password,
                obscureText: true,
                decoration: const InputDecoration(labelText: 'Senha', helperText: 'Mínimo de 8 caracteres, com letras e números.'),
                autofillHints: const [AutofillHints.newPassword],
                validator: (v) => passwordProblem(v ?? ''),
              ),
            ]),
          ),
        ),
        const Gap(BlyseSpace.s3),
        CheckboxListTile(
          value: _terms,
          onChanged: (v) => setState(() {
            _terms = v ?? false;
            _termsError = false;
          }),
          controlAffinity: ListTileControlAffinity.leading,
          contentPadding: EdgeInsets.zero,
          title: Text.rich(TextSpan(style: BlyseType.bodySm, children: [
            const TextSpan(text: 'Li e aceito os '),
            TextSpan(
              text: 'Termos de Uso e a Política de Privacidade',
              style: const TextStyle(color: BlyseColors.brandMagenta, fontWeight: FontWeight.w600),
              recognizer: TapGestureRecognizer()..onTap = () => showDialog<void>(context: context, builder: (_) => const _TermsDialog()),
            ),
            const TextSpan(text: '.'),
          ])),
          subtitle: _termsError
              ? Text('É preciso aceitar os termos para continuar.', style: BlyseType.caption.copyWith(color: BlyseColors.feedbackDanger))
              : null,
        ),
        if (error != null) ...[BlyseBanner(message: error!, tone: BannerTone.danger), const Gap(BlyseSpace.s3)],
        BlyseButton(label: 'Criar conta', loading: busy, onPressed: _submit),
        TextButton(onPressed: () => context.go('/entrar'), child: const Text('Já tenho conta')),
      ]);
}

class _TermsDialog extends StatelessWidget {
  const _TermsDialog();
  @override
  Widget build(BuildContext context) => AlertDialog(
        title: const Text('Termos e Privacidade'),
        content: Text(
          'Texto jurídico pendente de redação e revisão por advogado(a) antes da publicação comercial.\n\n'
          'Versão registrada no aceite: ${AppConfig.termsVersion}\n'
          'Versão completa: ${AppConfig.siteUrl}/termos',
        ),
        actions: [TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Fechar'))],
      );
}

/// 6. Recuperação de senha.
class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});
  @override
  ConsumerState<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> with _Busy {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final repo = ref.read(authRepositoryProvider);
    await run(() => repo.requestPasswordReset(_email.text));
    // Mesma resposta exista ou não a conta (não revela e-mails cadastrados)
    if (mounted && error == null) {
      setState(() => success = 'Se houver uma conta com este e-mail, você receberá um link para criar uma nova senha.');
    }
  }

  @override
  Widget build(BuildContext context) => AuthScaffold(showBack: true, children: [
        Text('Recuperar senha', style: BlyseType.h1),
        const Gap(BlyseSpace.s1),
        Text('Enviaremos um link para criar uma nova senha.', style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary)),
        const Gap(BlyseSpace.s6),
        Form(
          key: _form,
          child: TextFormField(
            controller: _email,
            decoration: const InputDecoration(labelText: 'E-mail'),
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            onFieldSubmitted: (_) => _submit(),
            validator: (v) => isValidEmail(v ?? '') ? null : 'Informe um e-mail válido.',
          ),
        ),
        const Gap(BlyseSpace.s4),
        if (error != null) ...[BlyseBanner(message: error!, tone: BannerTone.danger), const Gap(BlyseSpace.s3)],
        if (success != null) ...[BlyseBanner(message: success!, tone: BannerTone.success), const Gap(BlyseSpace.s3)],
        BlyseButton(label: 'Enviar link', loading: busy, onPressed: _submit),
      ]);
}

/// 7. Redefinição de senha (aberta pelo link do e-mail).
class NewPasswordScreen extends ConsumerStatefulWidget {
  const NewPasswordScreen({super.key, required this.onDone});
  final VoidCallback onDone;
  @override
  ConsumerState<NewPasswordScreen> createState() => _NewPasswordScreenState();
}

class _NewPasswordScreenState extends ConsumerState<NewPasswordScreen> with _Busy {
  final _form = GlobalKey<FormState>();
  final _password = TextEditingController();
  final _confirm = TextEditingController();

  @override
  void dispose() {
    _password.dispose();
    _confirm.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    final repo = ref.read(authRepositoryProvider);
    await run(() => repo.updatePassword(_password.text));
    if (!mounted || error != null) return;
    widget.onDone();
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Senha alterada com sucesso.')));
    context.go('/empresas');
  }

  @override
  Widget build(BuildContext context) => AuthScaffold(children: [
        Text('Nova senha', style: BlyseType.h1),
        const Gap(BlyseSpace.s6),
        Form(
          key: _form,
          autovalidateMode: AutovalidateMode.onUserInteraction,
          child: Column(children: [
            TextFormField(
              controller: _password,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Nova senha', helperText: 'Mínimo de 8 caracteres, com letras e números.'),
              autofillHints: const [AutofillHints.newPassword],
              validator: (v) => passwordProblem(v ?? ''),
            ),
            const Gap(BlyseSpace.s4),
            TextFormField(
              controller: _confirm,
              obscureText: true,
              decoration: const InputDecoration(labelText: 'Confirmar senha'),
              validator: (v) => v == _password.text ? null : 'As senhas não conferem.',
            ),
          ]),
        ),
        const Gap(BlyseSpace.s4),
        if (error != null) ...[BlyseBanner(message: error!, tone: BannerTone.danger), const Gap(BlyseSpace.s3)],
        BlyseButton(label: 'Salvar nova senha', loading: busy, onPressed: _submit),
      ]);
}

/// 8. Verificação de e-mail.
class VerifyEmailScreen extends ConsumerStatefulWidget {
  const VerifyEmailScreen({super.key, required this.email});
  final String email;
  @override
  ConsumerState<VerifyEmailScreen> createState() => _VerifyEmailScreenState();
}

class _VerifyEmailScreenState extends ConsumerState<VerifyEmailScreen> with _Busy {
  Future<void> _resend() async {
    final repo = ref.read(authRepositoryProvider);
    await run(() => repo.resendConfirmation(widget.email));
    if (mounted && error == null) setState(() => success = 'Enviamos um novo e-mail de confirmação.');
  }

  @override
  Widget build(BuildContext context) => AuthScaffold(children: [
        EmptyState(
          icon: Icons.mark_email_read_outlined,
          title: 'Confirme seu e-mail',
          description: widget.email.isEmpty
              ? 'Enviamos um link de confirmação. Abra o e-mail neste aparelho para ativar sua conta.'
              : 'Enviamos um link para ${widget.email}. Abra o e-mail neste aparelho para ativar sua conta.',
        ),
        if (error != null) ...[BlyseBanner(message: error!, tone: BannerTone.danger), const Gap(BlyseSpace.s3)],
        if (success != null) ...[BlyseBanner(message: success!, tone: BannerTone.success), const Gap(BlyseSpace.s3)],
        if (widget.email.isNotEmpty) BlyseButton(label: 'Reenviar e-mail', secondary: true, loading: busy, onPressed: _resend),
        TextButton(onPressed: () => context.go('/entrar'), child: const Text('Já confirmei — entrar')),
      ]);
}
