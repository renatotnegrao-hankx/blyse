import 'package:flutter/foundation.dart' show defaultTargetPlatform, TargetPlatform;
import 'package:flutter/material.dart';

import 'config.dart';

/// Larguras do layout de tablet: o tablet usa as mesmas telas do celular; com o tablet deitado
/// (tela larga) o app fica numa coluna central com esta largura máxima.
const larguraMaxTablet = 820.0;

/// Celular e tablet (Android/iPhone/iPad, app ou navegador) usam o layout do celular.
bool get aparelhoMovel => defaultTargetPlatform == TargetPlatform.android || defaultTargetPlatform == TargetPlatform.iOS;

/// No tablet deitado, centraliza o app numa coluna com a largura de um tablet em pé,
/// para as telas do celular não ficarem esticadas.
class LayoutTablet extends StatelessWidget {
  final Widget child;
  const LayoutTablet({super.key, required this.child});
  @override
  Widget build(BuildContext context) {
    final mq = MediaQuery.of(context);
    if (!aparelhoMovel || mq.size.width <= larguraMaxTablet + 40) return child;
    final sobra = (mq.size.width - larguraMaxTablet) / 2;
    return ColoredBox(
      color: fundoApp,
      child: Center(
        child: SizedBox(
          width: larguraMaxTablet,
          child: MediaQuery(
            data: mq.copyWith(
              size: Size(larguraMaxTablet, mq.size.height),
              padding: mq.padding.copyWith(left: (mq.padding.left - sobra).clamp(0, double.infinity), right: (mq.padding.right - sobra).clamp(0, double.infinity)),
              viewPadding: mq.viewPadding.copyWith(left: (mq.viewPadding.left - sobra).clamp(0, double.infinity), right: (mq.viewPadding.right - sobra).clamp(0, double.infinity)),
            ),
            child: ClipRect(child: child),
          ),
        ),
      ),
    );
  }
}
