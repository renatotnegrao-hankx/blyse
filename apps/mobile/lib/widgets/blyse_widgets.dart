import 'package:flutter/material.dart';

import '../theme/blyse_tokens.dart';

/// Logotipo textual do BLYSE.
class BlyseLogo extends StatelessWidget {
  const BlyseLogo({super.key, this.size = 32, this.light = false});
  final double size;
  final bool light;

  @override
  Widget build(BuildContext context) => Semantics(
        label: 'Blyse',
        excludeSemantics: true,
        child: Text(
          'Blyse',
          style: TextStyle(
            fontFamily: BlyseType.family,
            fontSize: size,
            fontWeight: FontWeight.w800,
            letterSpacing: -size * 0.03,
            height: 1,
            color: light ? BlyseColors.neutralWhite : BlyseColors.brandMagenta,
          ),
        ),
      );
}

/// Botão principal com estado de carregamento (desabilita durante a ação).
class BlyseButton extends StatelessWidget {
  const BlyseButton({super.key, required this.label, required this.onPressed, this.loading = false, this.secondary = false, this.icon});
  final String label;
  final VoidCallback? onPressed;
  final bool loading;
  final bool secondary;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final child = loading
        ? const SizedBox.square(dimension: 20, child: CircularProgressIndicator(strokeWidth: 2.2, color: Colors.white))
        : Row(mainAxisSize: MainAxisSize.min, children: [
            if (icon != null) ...[Icon(icon, size: 20), const SizedBox(width: BlyseSpace.s2)],
            Flexible(child: Text(label)),
          ]);
    final action = loading ? null : onPressed;
    return SizedBox(
      width: double.infinity,
      child: secondary ? OutlinedButton(onPressed: action, child: child) : FilledButton(onPressed: action, child: child),
    );
  }
}

/// Faixa de mensagem (sucesso, erro, aviso, informação).
enum BannerTone { success, danger, warning, info }

class BlyseBanner extends StatelessWidget {
  const BlyseBanner({super.key, required this.message, this.tone = BannerTone.info});
  final String message;
  final BannerTone tone;

  @override
  Widget build(BuildContext context) {
    final (fg, bg, icon) = switch (tone) {
      BannerTone.success => (BlyseColors.feedbackSuccess, BlyseColors.feedbackSuccessBg, Icons.check_circle_outline),
      BannerTone.danger => (BlyseColors.feedbackDanger, BlyseColors.feedbackDangerBg, Icons.error_outline),
      BannerTone.warning => (BlyseColors.feedbackWarning, BlyseColors.feedbackWarningBg, Icons.warning_amber_rounded),
      BannerTone.info => (BlyseColors.feedbackInfo, BlyseColors.feedbackInfoBg, Icons.info_outline),
    };
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(BlyseSpace.s3),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(BlyseRadius.md)),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Icon(icon, color: fg, size: 20),
          const SizedBox(width: BlyseSpace.s2),
          Expanded(child: Text(message, style: BlyseType.bodySm.copyWith(color: fg, fontWeight: FontWeight.w500))),
        ]),
      ),
    );
  }
}

/// Estado vazio com ícone, título, descrição e ação opcional.
class EmptyState extends StatelessWidget {
  const EmptyState({super.key, required this.icon, required this.title, this.description, this.action});
  final IconData icon;
  final String title;
  final String? description;
  final Widget? action;

  @override
  Widget build(BuildContext context) => Padding(
        padding: const EdgeInsets.symmetric(vertical: BlyseSpace.s8, horizontal: BlyseSpace.s4),
        child: Column(mainAxisSize: MainAxisSize.min, children: [
          Container(
            width: 56,
            height: 56,
            decoration: const BoxDecoration(color: BlyseColors.brandTint, shape: BoxShape.circle),
            child: Icon(icon, color: BlyseColors.brandMagenta, size: 26),
          ),
          const SizedBox(height: BlyseSpace.s3),
          Text(title, style: BlyseType.h3, textAlign: TextAlign.center),
          if (description != null) ...[
            const SizedBox(height: BlyseSpace.s2),
            Text(description!, style: BlyseType.body.copyWith(color: BlyseColors.neutralTextSecondary), textAlign: TextAlign.center),
          ],
          if (action != null) ...[const SizedBox(height: BlyseSpace.s4), action!],
        ]),
      );
}

/// Selo "Fase N" para áreas que ainda não foram liberadas.
class PhaseBadge extends StatelessWidget {
  const PhaseBadge(this.phase, {super.key});
  final int phase;

  @override
  Widget build(BuildContext context) => Container(
        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 2),
        decoration: BoxDecoration(color: BlyseColors.neutralBg, borderRadius: BorderRadius.circular(BlyseRadius.pill), border: Border.all(color: BlyseColors.neutralBorder)),
        child: Text('Fase $phase', style: BlyseType.caption.copyWith(color: BlyseColors.neutralTextSecondary)),
      );
}

/// Estrutura das telas de acesso: rolagem, largura legível e área segura.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({super.key, required this.children, this.showBack = false});
  final List<Widget> children;
  final bool showBack;

  @override
  Widget build(BuildContext context) => Scaffold(
        backgroundColor: BlyseColors.neutralWhite,
        appBar: showBack ? AppBar(backgroundColor: BlyseColors.neutralWhite) : null,
        body: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.symmetric(horizontal: BlyseSpace.s5, vertical: BlyseSpace.s6),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 420),
                child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: children),
              ),
            ),
          ),
        ),
      );
}

/// Espaçador vertical padrão.
class Gap extends StatelessWidget {
  const Gap(this.size, {super.key});
  final double size;

  @override
  Widget build(BuildContext context) => SizedBox(height: size);
}
