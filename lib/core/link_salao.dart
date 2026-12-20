import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:share_plus/share_plus.dart';

import 'config.dart';
import 'widgets.dart';

/// Endereço da versão web do Blyse. O link de agendamento de cada salão é este + ?s=ID.
const siteBlyseApp = 'https://blyse-1eb55.web.app/app/';

/// Blyse não é marketplace: a cliente chega a um salão só pelo link (ou QR code) dele.
String linkDoSalao(String id) => '$siteBlyseApp?s=$id';

/// Salão vindo de um link aberto no navegador (…/app/?s=ID), esperando a cliente entrar.
final salaoDoLinkPendente = ValueNotifier<String?>(null);

/// Tira o id do salão de um link (…?s=ID ou …/s/ID) ou de um código digitado.
String idDoLinkSalao(String texto) {
  final t = texto.trim();
  if (t.isEmpty) return '';
  final uri = Uri.tryParse(t);
  if (uri != null && uri.hasScheme) {
    final s = uri.queryParameters['s'];
    if (s != null && s.isNotEmpty) return _limpo(s);
    final i = uri.pathSegments.indexOf('s');
    if (i >= 0 && i + 1 < uri.pathSegments.length) return _limpo(uri.pathSegments[i + 1]);
    return '';
  }
  final m = RegExp(r'[?&]s=([A-Za-z0-9_-]+)').firstMatch(t);
  return _limpo(m?.group(1) ?? t);
}

String _limpo(String s) => RegExp(r'^[A-Za-z0-9_-]{6,64}$').hasMatch(s) ? s : '';

/// Cartão do salão com o link de agendamento, QR code, copiar e compartilhar.
class LinkAgendamentoCard extends StatelessWidget {
  final String salaoId;
  final String nome;
  const LinkAgendamentoCard({super.key, required this.salaoId, required this.nome});

  @override
  Widget build(BuildContext context) {
    final link = linkDoSalao(salaoId);
    return Card(
      margin: EdgeInsets.zero,
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Row(children: [
            Icon(Icons.link, color: douradoTexto),
            const SizedBox(width: 8),
            const Expanded(child: Text('Link de agendamento das suas clientes', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16))),
          ]),
          const SizedBox(height: 6),
          Text('O Blyse não mostra seu salão numa vitrine pública: suas clientes agendam pelo seu link ou pelo QR code. '
              'Coloque no Instagram, no WhatsApp e no balcão.', style: TextStyle(color: textoSuave)),
          const SizedBox(height: 12),
          Center(
            child: Container(
              padding: const EdgeInsets.all(10),
              decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(16), border: Border.all(color: linhaCor)),
              child: QrImageView(data: link, size: 180, backgroundColor: Colors.white, version: QrVersions.auto, semanticsLabel: 'QR code do link de agendamento'),
            ),
          ),
          const SizedBox(height: 10),
          SelectableText(link, style: TextStyle(color: textoMedio, fontSize: 13)),
          const SizedBox(height: 4),
          Text('Código do salão: $salaoId', style: TextStyle(color: textoSuave, fontSize: 12)),
          const SizedBox(height: 8),
          Wrap(spacing: 8, runSpacing: 8, children: [
            OutlinedButton.icon(
              onPressed: () async {
                await Clipboard.setData(ClipboardData(text: link));
                if (context.mounted) aviso(context, 'Link copiado.');
              },
              icon: const Icon(Icons.copy, size: 18),
              label: const Text('Copiar link'),
            ),
            FilledButton.icon(
              onPressed: () => SharePlus.instance.share(ShareParams(text: 'Agende seu horário em $nome pelo Blyse: $link')),
              icon: const Icon(Icons.share, size: 18),
              label: const Text('Compartilhar'),
            ),
          ]),
        ]),
      ),
    );
  }
}
