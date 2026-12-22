// Orçamento Inteligente — apresentação do orçamento (cliente e salão), PDF e compartilhamento.
import 'dart:typed_data';

import 'package:cloud_firestore/cloud_firestore.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart' show rootBundle;
import 'package:pdf/pdf.dart';
import 'package:pdf/widgets.dart' as pw;
import 'package:share_plus/share_plus.dart';
import 'package:url_launcher/url_launcher.dart';

import '../core/config.dart';
import '../core/link_salao.dart';
import '../core/util.dart';
import '../core/widgets.dart';
import 'orc_agendar.dart';
import 'orc_base.dart';

final _nomesSalao = <String, Future<String>>{};
Future<String> nomeDoSalao(String bid) => _nomesSalao[bid] ??= db.collection('barbearias').doc(bid).get().then((d) => str(d.data()?['nome']));

const _avisoEstimado = 'Procedimentos químicos complexos, correções de cor e situações específicas podem exigir avaliação presencial. '
    'Uma estimativa não é preço garantido.';

/// Corpo do orçamento: valores, características, histórico químico, fotos e versões.
class ResumoOrcamento extends StatelessWidget {
  final String bid, oid;
  final Map<String, dynamic> orc;
  final bool mostrarFotos;
  const ResumoOrcamento({super.key, required this.bid, required this.oid, required this.orc, this.mostrarFotos = true});

  @override
  Widget build(BuildContext context) {
    final calc = mapa(orc['calculo']);
    final itens = listaMapas(calc['itens']);
    final ads = listaMapas(calc['adicionais']);
    final desc = mapa(calc['desconto']);
    final fechado = orc['fechado'] == true;
    final emissao = toDate(orc['criadoEm']);
    final validade = toDate(orc['validoAte']);
    final quimica = mapa(orc['quimica']);
    final versoes = listaMapas(orc['versoes']);
    final corTipo = fechado ? verdeOk : laranja;
    return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Container(
        padding: const EdgeInsets.all(14),
        decoration: BoxDecoration(color: corTipo.withAlpha(26), borderRadius: BorderRadius.circular(20), border: Border.all(color: corTipo.withAlpha(110))),
        child: Row(children: [
          Icon(fechado ? Icons.verified_outlined : Icons.info_outline, color: corTipo),
          const SizedBox(width: 10),
          Expanded(
            child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(fechado ? 'ORÇAMENTO FECHADO' : 'ORÇAMENTO ESTIMADO', style: TextStyle(fontWeight: FontWeight.w900, color: corTipo, letterSpacing: .5)),
              Text(fechado ? 'Todos os critérios e valores estão definidos.' : 'O valor final depende de avaliação complementar. $_avisoEstimado',
                  style: TextStyle(fontSize: 12.5, color: textoMedio)),
            ]),
          ),
        ]),
      ),
      const SizedBox(height: 10),
      Card(
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            FutureBuilder<String>(
              future: nomeDoSalao(bid),
              builder: (c, s) => Text(s.data ?? '', style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
            ),
            if (str(orc['profissionalNome']).isNotEmpty) Text('Profissional: ${orc['profissionalNome']}'),
            Text('Cliente: ${orc['clienteNome']}'),
            if (emissao != null) Text('Emitido em ${fmtDataHora(emissao)}${toInt(orc['versao']) > 1 ? ' · versão ${orc['versao']}' : ''}'),
            if (validade != null)
              Text('Válido até ${fmtData(validade)}',
                  style: TextStyle(color: validade.isBefore(DateTime.now()) ? vermelho : textoSuave, fontWeight: FontWeight.w600)),
            if (str(orc['motivoVersao']).isNotEmpty) Text('Motivo da versão: ${orc['motivoVersao']}', style: TextStyle(color: textoSuave)),
          ]),
        ),
      ),
      const Secao('Serviços'),
      for (final i in itens)
        Card(
          child: ListTile(
            title: Text(str(i['nome']), style: const TextStyle(fontWeight: FontWeight.w700)),
            subtitle: Text([
              if (str(i['descricao']).isNotEmpty) str(i['descricao']),
              'Tempo: ${duracaoTexto(toInt(i['duracaoMin']))}',
              if (str(i['motivo']).isNotEmpty) str(i['motivo']),
            ].join('\n')),
            trailing: Text(toDouble(i['max']) <= 0 ? 'Na avaliação' : faixa(toDouble(i['min']), toDouble(i['max'])),
                style: const TextStyle(fontWeight: FontWeight.w800)),
          ),
        ),
      if (ads.isNotEmpty) ...[
        const Secao('Adicionais'),
        for (final a in ads)
          ListTile(
            dense: true,
            title: Text(str(a['nome'])),
            subtitle: a['aplicacao'] == 'avaliacao' ? const Text('Pode ser cobrado após a avaliação') : null,
            trailing: Text(faixa(toDouble(a['min']), toDouble(a['max'])), style: const TextStyle(fontWeight: FontWeight.w700)),
          ),
      ],
      Card(
        color: superficie2,
        child: Padding(
          padding: const EdgeInsets.all(14),
          child: Column(children: [
            if (toDouble(desc['max']) > 0) ...[
              _linha('Subtotal', faixa(toDouble(mapa(calc['subtotal'])['min']), toDouble(mapa(calc['subtotal'])['max']))),
              _linha('Desconto (${_pct(calc['descontoPct'])}%)', '- ${faixa(toDouble(desc['min']), toDouble(desc['max']))}'),
              const Divider(),
            ],
            _linha(fechado ? 'Valor total' : 'Faixa estimada', faixa(toDouble(orc['totalMin']), toDouble(orc['totalMax'])), forte: true),
            _linha('Tempo aproximado', duracaoTexto(toInt(orc['duracaoTotalMin']))),
          ]),
        ),
      ),
      StreamBuilder<List<Carac>>(
        stream: caracteristicasDe(bid),
        builder: (c, s) {
          final linhas = caracteristicasTexto(mapa(orc['caracteristicas']), s.data ?? caracteristicasPadrao);
          if (linhas.isEmpty) return const SizedBox.shrink();
          return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            const Secao('Características do cabelo'),
            for (final (k, v) in linhas) _linha(k, v),
          ]);
        },
      ),
      if (quimica.isNotEmpty) ...[
        const Secao('Histórico químico'),
        for (final p in perguntasQuimicas)
          if (quimica[p.chave] != null) _linha(p.texto, str(quimica[p.chave])),
      ],
      if (str(orc['desejado']).isNotEmpty) ...[
        const Secao('Resultado desejado'),
        Text(str(orc['desejado'])),
      ],
      if (str(orc['observacoes']).isNotEmpty) ...[
        const Secao('Observações da cliente'),
        Text(str(orc['observacoes'])),
      ],
      if (str(orc['observacaoSalao']).isNotEmpty) ...[
        const Secao('Observações do salão'),
        Text(str(orc['observacaoSalao'])),
      ],
      if (mostrarFotos) FotosOrcamento(bid: bid, oid: oid),
      if (versoes.isNotEmpty)
        ExpansionTile(
          tilePadding: EdgeInsets.zero,
          title: Text('Versões anteriores (${versoes.length})'),
          children: [
            for (final v in versoes.reversed)
              ListTile(
                dense: true,
                title: Text('Versão ${v['versao']}: ${faixa(toDouble(v['totalMin']), toDouble(v['totalMax']))}'),
                subtitle: Text([
                  v['fechado'] == true ? 'fechado' : 'estimado',
                  if (toDate(v['em']) != null) fmtDataHora(toDate(v['em'])!),
                  if (str(v['motivo']).isNotEmpty) str(v['motivo']),
                ].join(' · ')),
              ),
          ],
        ),
    ]);
  }

  static String _pct(dynamic v) => toDouble(v) == toDouble(v).roundToDouble() ? '${toDouble(v).toInt()}' : toDouble(v).toStringAsFixed(1);

  static Widget _linha(String a, String b, {bool forte = false}) => Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Expanded(child: Text(a, style: TextStyle(color: forte ? null : textoSuave, fontWeight: forte ? FontWeight.w800 : null))),
          const SizedBox(width: 10),
          Flexible(child: Text(b, textAlign: TextAlign.end, style: TextStyle(fontWeight: forte ? FontWeight.w900 : FontWeight.w600, fontSize: forte ? 17 : null))),
        ]),
      );
}

/// Fotos do orçamento (privadas: a cliente e a equipe do salão).
class FotosOrcamento extends StatelessWidget {
  final String bid, oid;
  const FotosOrcamento({super.key, required this.bid, required this.oid});

  @override
  Widget build(BuildContext context) {
    return StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
      stream: orcCol(bid, 'orcamentos').doc(oid).collection('fotos').snapshots(),
      builder: (c, s) {
        final docs = s.data?.docs ?? <Doc>[];
        if (docs.isEmpty) return const SizedBox.shrink();
        return Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          const Secao('Fotos'),
          Wrap(spacing: 8, runSpacing: 8, children: [
            for (final d in docs)
              Builder(builder: (context) {
                final b = bytesB64(str(d.data()['b64']));
                return InkWell(
                  borderRadius: BorderRadius.circular(14),
                  onTap: b == null
                      ? null
                      : () => showDialog<void>(
                            context: context,
                            builder: (c) => Dialog(
                              child: Column(mainAxisSize: MainAxisSize.min, children: [
                                Flexible(child: InteractiveViewer(child: Image.memory(b))),
                                TextButton(onPressed: () => Navigator.pop(c), child: const Text('Fechar')),
                              ]),
                            ),
                          ),
                  child: Column(children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(14),
                      child: SizedBox(width: 96, height: 96, child: b == null ? const SizedBox() : Image.memory(b, fit: BoxFit.cover)),
                    ),
                    Text(tiposFoto[str(d.data()['tipo'])] ?? '', style: const TextStyle(fontSize: 12)),
                  ]),
                );
              }),
          ]),
        ]);
      },
    );
  }
}

/// Texto do orçamento para WhatsApp e outros apps.
Future<String> textoOrcamento(String bid, Map<String, dynamic> orc) async {
  final salao = await nomeDoSalao(bid);
  final calc = mapa(orc['calculo']);
  final b = StringBuffer()
    ..writeln('*Orçamento ${orc['fechado'] == true ? 'FECHADO' : 'ESTIMADO'} — $salao*')
    ..writeln(str(orc['profissionalNome']).isEmpty ? '' : 'Profissional: ${orc['profissionalNome']}');
  for (final i in listaMapas(calc['itens'])) {
    b.writeln('• ${i['nome']}: ${toDouble(i['max']) <= 0 ? 'na avaliação' : faixa(toDouble(i['min']), toDouble(i['max']))}');
  }
  for (final a in listaMapas(calc['adicionais'])) {
    b.writeln('• ${a['nome']}: ${faixa(toDouble(a['min']), toDouble(a['max']))}');
  }
  b
    ..writeln('*Total: ${faixa(toDouble(orc['totalMin']), toDouble(orc['totalMax']))}*')
    ..writeln('Tempo aproximado: ${duracaoTexto(toInt(orc['duracaoTotalMin']))}');
  final v = toDate(orc['validoAte']);
  if (v != null) b.writeln('Válido até ${fmtData(v)}');
  if (orc['fechado'] != true) b.writeln(_avisoEstimado);
  b.writeln('Agende pelo Blyse: ${linkDoSalao(bid)}');
  return b.toString().replaceAll(RegExp(r'\n{2,}'), '\n');
}

/// PDF profissional do orçamento.
Future<Uint8List> pdfOrcamento(String bid, Map<String, dynamic> orc) async {
  final salao = await nomeDoSalao(bid);
  final normal = pw.Font.ttf(await rootBundle.load('assets/fonts/PlusJakartaSans_400Regular.ttf'));
  final negrito = pw.Font.ttf(await rootBundle.load('assets/fonts/PlusJakartaSans_700Bold.ttf'));
  final logo = pw.MemoryImage((await rootBundle.load('assets/logo_horizontal.png')).buffer.asUint8List());
  final calc = mapa(orc['calculo']);
  final rosa = PdfColor.fromInt(0xFFD00072);
  final fechado = orc['fechado'] == true;
  final caracs = caracteristicasTexto(mapa(orc['caracteristicas']), caracteristicasPadrao);
  final emissao = toDate(orc['criadoEm']) ?? DateTime.now();
  final validade = toDate(orc['validoAte']);
  pw.Widget linha(String a, String b, {bool forte = false}) => pw.Padding(
        padding: const pw.EdgeInsets.symmetric(vertical: 3),
        child: pw.Row(children: [
          pw.Expanded(child: pw.Text(a, style: pw.TextStyle(font: forte ? negrito : normal))),
          pw.Text(b, style: pw.TextStyle(font: negrito, fontSize: forte ? 14 : 11)),
        ]),
      );
  final doc = pw.Document(theme: pw.ThemeData.withFont(base: normal, bold: negrito));
  doc.addPage(pw.MultiPage(
    pageFormat: PdfPageFormat.a4,
    margin: const pw.EdgeInsets.all(36),
    build: (c) => [
      pw.Row(mainAxisAlignment: pw.MainAxisAlignment.spaceBetween, children: [
        pw.SizedBox(height: 34, child: pw.Image(logo)),
        pw.Text(fechado ? 'ORÇAMENTO FECHADO' : 'ORÇAMENTO ESTIMADO', style: pw.TextStyle(font: negrito, color: rosa, fontSize: 13)),
      ]),
      pw.SizedBox(height: 14),
      pw.Text(salao, style: pw.TextStyle(font: negrito, fontSize: 18)),
      if (str(orc['profissionalNome']).isNotEmpty) pw.Text('Profissional: ${orc['profissionalNome']}'),
      pw.Text('Cliente: ${orc['clienteNome']}'),
      pw.Text('Emitido em ${fmtDataHora(emissao)}${validade == null ? '' : ' · válido até ${fmtData(validade)}'}'
          '${toInt(orc['versao']) > 1 ? ' · versão ${orc['versao']}' : ''}'),
      pw.SizedBox(height: 14),
      pw.Text('Serviços', style: pw.TextStyle(font: negrito, color: rosa)),
      pw.Divider(color: rosa, thickness: .6),
      for (final i in listaMapas(calc['itens'])) ...[
        linha('${i['nome']} (${duracaoTexto(toInt(i['duracaoMin']))})', toDouble(i['max']) <= 0 ? 'Na avaliação' : faixa(toDouble(i['min']), toDouble(i['max']))),
        if (str(i['descricao']).isNotEmpty) pw.Text(str(i['descricao']), style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey700)),
        if (str(i['motivo']).isNotEmpty) pw.Text(str(i['motivo']), style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey700)),
      ],
      if (listaMapas(calc['adicionais']).isNotEmpty) ...[
        pw.SizedBox(height: 10),
        pw.Text('Adicionais', style: pw.TextStyle(font: negrito, color: rosa)),
        pw.Divider(color: rosa, thickness: .6),
        for (final a in listaMapas(calc['adicionais'])) linha(str(a['nome']), faixa(toDouble(a['min']), toDouble(a['max']))),
      ],
      pw.SizedBox(height: 10),
      if (toDouble(mapa(calc['desconto'])['max']) > 0)
        linha('Desconto', '- ${faixa(toDouble(mapa(calc['desconto'])['min']), toDouble(mapa(calc['desconto'])['max']))}'),
      linha(fechado ? 'Valor total' : 'Faixa estimada', faixa(toDouble(orc['totalMin']), toDouble(orc['totalMax'])), forte: true),
      linha('Tempo aproximado', duracaoTexto(toInt(orc['duracaoTotalMin']))),
      if (caracs.isNotEmpty) ...[
        pw.SizedBox(height: 12),
        pw.Text('Características do cabelo', style: pw.TextStyle(font: negrito, color: rosa)),
        pw.Divider(color: rosa, thickness: .6),
        for (final (k, v) in caracs) linha(k, v),
      ],
      if (str(orc['desejado']).isNotEmpty) ...[
        pw.SizedBox(height: 12),
        pw.Text('Resultado desejado', style: pw.TextStyle(font: negrito, color: rosa)),
        pw.Text(str(orc['desejado'])),
      ],
      if (str(orc['observacaoSalao']).isNotEmpty) ...[
        pw.SizedBox(height: 12),
        pw.Text('Observações do salão', style: pw.TextStyle(font: negrito, color: rosa)),
        pw.Text(str(orc['observacaoSalao'])),
      ],
      if (!fechado) ...[
        pw.SizedBox(height: 14),
        pw.Text(_avisoEstimado, style: const pw.TextStyle(fontSize: 9, color: PdfColors.grey700)),
      ],
      pw.SizedBox(height: 18),
      pw.Text('Agende pelo Blyse: ${linkDoSalao(bid)}', style: pw.TextStyle(color: rosa, fontSize: 10)),
    ],
  ));
  return doc.save();
}

Future<void> salvarPdfOrcamento(BuildContext context, String bid, Map<String, dynamic> orc) async {
  try {
    final bytes = await pdfOrcamento(bid, orc);
    await SharePlus.instance.share(ShareParams(
      files: [XFile.fromData(bytes, name: 'orcamento-blyse.pdf', mimeType: 'application/pdf')],
      subject: 'Orçamento',
    ));
  } catch (e) {
    if (context.mounted) aviso(context, 'Não foi possível gerar o PDF: $e');
  }
}

Future<void> compartilharOrcamento(BuildContext context, String bid, Map<String, dynamic> orc) async {
  final escolha = await showModalBottomSheet<String>(
    context: context,
    builder: (c) => SafeArea(
      child: Column(mainAxisSize: MainAxisSize.min, children: [
        ListTile(leading: const Icon(Icons.chat_outlined), title: const Text('Enviar pelo WhatsApp'), onTap: () => Navigator.pop(c, 'wa')),
        ListTile(leading: const Icon(Icons.picture_as_pdf_outlined), title: const Text('Compartilhar PDF'), onTap: () => Navigator.pop(c, 'pdf')),
        ListTile(leading: const Icon(Icons.share_outlined), title: const Text('Outros apps (texto)'), onTap: () => Navigator.pop(c, 'texto')),
      ]),
    ),
  );
  if (escolha == null || !context.mounted) return;
  if (escolha == 'pdf') return salvarPdfOrcamento(context, bid, orc);
  final t = await textoOrcamento(bid, orc);
  if (escolha == 'wa') {
    final ok = await launchUrl(Uri.parse('https://wa.me/?text=${Uri.encodeComponent(t)}'), mode: LaunchMode.externalApplication);
    if (ok) return;
  }
  await SharePlus.instance.share(ShareParams(text: t, subject: 'Orçamento'));
}

// =================================================================== TELA DA CLIENTE

/// "SEU ORÇAMENTO ESTÁ PRONTO!" — resultado e ações (agendar, salvar, compartilhar).
class ResultadoOrcamentoPage extends StatefulWidget {
  final String bid, oid;
  final bool recemCriado;
  const ResultadoOrcamentoPage({super.key, required this.bid, required this.oid, this.recemCriado = false});
  @override
  State<ResultadoOrcamentoPage> createState() => _ResultadoOrcamentoPageState();
}

class _ResultadoOrcamentoPageState extends State<ResultadoOrcamentoPage> {
  bool _ocupado = false;

  bool _enviandoEmail = false;

  @override
  void initState() {
    super.initState();
    // orçamento recém-criado: já vai para o e-mail da cliente
    if (widget.recemCriado) _email(silencioso: true);
  }

  Future<void> _email({bool silencioso = false}) async {
    if (_enviandoEmail) return;
    setState(() => _enviandoEmail = true);
    try {
      final r = await orcChamar('orcEnviarEmail', {'barbeariaId': widget.bid, 'orcamentoId': widget.oid});
      if (!mounted) return;
      if (r['enviado'] == true) {
        aviso(context, 'Orçamento enviado para ${str(r['para'])}.');
      } else if (!silencioso) {
        aviso(context, str(r['motivo']).isEmpty ? 'Não foi possível enviar o e-mail agora.' : str(r['motivo']));
      }
    } catch (e) {
      if (mounted && !silencioso) aviso(context, 'Não foi possível enviar o e-mail: $e');
    } finally {
      if (mounted) setState(() => _enviandoEmail = false);
    }
  }

  Future<void> _reconfirmar() async {
    setState(() => _ocupado = true);
    try {
      await orcChamar('orcReconfirmar', {'barbeariaId': widget.bid, 'orcamentoId': widget.oid});
      if (mounted) aviso(context, 'Valores reconfirmados com os preços de hoje.');
    } catch (e) {
      if (mounted) aviso(context, '$e');
    } finally {
      if (mounted) setState(() => _ocupado = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Orçamento')),
      body: StreamBuilder<DocumentSnapshot<Map<String, dynamic>>>(
        stream: orcCol(widget.bid, 'orcamentos').doc(widget.oid).snapshots(),
        builder: (c, s) {
          if (s.hasError) return ErroTela(s.error);
          if (!s.hasData) return const Center(child: CircularProgressIndicator());
          final m = s.data!.data();
          if (m == null) return const Vazio('Orçamento não encontrado.');
          return StreamBuilder<OrcConfig>(
            stream: orcConfig(widget.bid),
            builder: (c, sc) {
              final cfg = sc.data ?? const OrcConfig();
              final st = statusEfetivo(m);
              final avaliacao = m['precisaAvaliacao'] == true;
              final aguardando = !cfg.agendamentoImediato && str(m['status']) != 'aprovado';
              Widget acaoPrincipal;
              if (st == 'agendado') {
                acaoPrincipal = Card(
                  color: tintAzul,
                  child: const ListTile(leading: Icon(Icons.event_available), title: Text('Orçamento agendado'), subtitle: Text('Veja o horário em "Horários".')),
                );
              } else if (st == 'recusado') {
                acaoPrincipal = Card(
                  color: tintVermelho,
                  child: const ListTile(leading: Icon(Icons.info_outline), title: Text('O salão não aprovou este orçamento'), subtitle: Text('Veja as observações do salão ou fale com ele pelo chat.')),
                );
              } else if (st == 'expirado') {
                acaoPrincipal = FilledButton.icon(
                  onPressed: _ocupado ? null : _reconfirmar,
                  icon: const Icon(Icons.refresh),
                  label: const Text('Orçamento vencido: reconfirmar valores'),
                );
              } else if (aguardando && !avaliacao) {
                acaoPrincipal = Card(
                  color: tintAmarelo,
                  child: const ListTile(
                    leading: Icon(Icons.hourglass_top),
                    title: Text('Aguardando a aprovação do salão'),
                    subtitle: Text('Você recebe a resposta aqui e já pode agendar em seguida.'),
                  ),
                );
              } else {
                acaoPrincipal = FilledButton.icon(
                  onPressed: () => Navigator.push(
                    context,
                    MaterialPageRoute(builder: (_) => AgendarOrcamentoPage(bid: widget.bid, oid: widget.oid, orc: m, avaliacao: avaliacao)),
                  ),
                  icon: const Icon(Icons.event_available),
                  label: Text(avaliacao ? 'AGENDAR AVALIAÇÃO' : 'AGENDAR AGORA'),
                );
              }
              return ListView(padding: paddingFormulario(context), children: [
                Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 760),
                    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                      Container(
                        padding: const EdgeInsets.symmetric(vertical: 18, horizontal: 16),
                        decoration: BoxDecoration(
                          gradient: LinearGradient(colors: [dourado, corSecundaria]),
                          borderRadius: BorderRadius.circular(24),
                        ),
                        child: Column(children: [
                          const Icon(Icons.auto_awesome, color: Colors.white, size: 30),
                          const SizedBox(height: 6),
                          Text(widget.recemCriado ? 'SEU ORÇAMENTO ESTÁ PRONTO!' : 'SEU ORÇAMENTO',
                              textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w900, fontSize: 20)),
                          const SizedBox(height: 4),
                          Text(faixa(toDouble(m['totalMin']), toDouble(m['totalMax'])),
                              style: const TextStyle(color: Colors.white, fontWeight: FontWeight.w800, fontSize: 24)),
                          const SizedBox(height: 6),
                          SeloStatus(st),
                        ]),
                      ),
                      const SizedBox(height: 12),
                      acaoPrincipal,
                      if (avaliacao && st != 'agendado' && st != 'recusado' && st != 'expirado')
                        Padding(
                          padding: const EdgeInsets.only(top: 6),
                          child: Text('Este orçamento precisa de avaliação presencial: você agenda a avaliação e a profissional confirma o valor.',
                              style: TextStyle(color: textoSuave, fontSize: 12.5), textAlign: TextAlign.center),
                        ),
                      const SizedBox(height: 8),
                      Row(children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () => salvarPdfOrcamento(context, widget.bid, m),
                            icon: const Icon(Icons.download_outlined),
                            label: const Text('SALVAR (PDF)'),
                          ),
                        ),
                        const SizedBox(width: 8),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () => compartilharOrcamento(context, widget.bid, m),
                            icon: const Icon(Icons.share_outlined),
                            label: const Text('COMPARTILHAR'),
                          ),
                        ),
                      ]),
                      const SizedBox(height: 8),
                      OutlinedButton.icon(
                        onPressed: _enviandoEmail ? null : () => _email(),
                        icon: _enviandoEmail
                            ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                            : const Icon(Icons.email_outlined),
                        label: const Text('RECEBER POR E-MAIL'),
                      ),
                      Padding(
                        padding: const EdgeInsets.only(top: 6),
                        child: Text('Este orçamento também fica guardado em "Meus orçamentos".',
                            textAlign: TextAlign.center, style: TextStyle(color: textoSuave, fontSize: 12.5)),
                      ),
                      const SizedBox(height: 12),
                      ResumoOrcamento(bid: widget.bid, oid: widget.oid, orc: m),
                    ]),
                  ),
                ),
              ]);
            },
          );
        },
      ),
    );
  }
}

/// Orçamentos da cliente neste salão.
class MeusOrcamentosPage extends StatelessWidget {
  final String bid, uid;
  const MeusOrcamentosPage({super.key, required this.bid, required this.uid});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Meus orçamentos')),
      body: StreamBuilder<QuerySnapshot<Map<String, dynamic>>>(
        stream: orcCol(bid, 'orcamentos').where('clienteUid', isEqualTo: uid).orderBy('criadoEm', descending: true).limit(100).snapshots(),
        builder: (c, s) {
          if (s.hasError) return ErroTela(s.error);
          if (!s.hasData) return const Center(child: CircularProgressIndicator());
          final docs = s.data!.docs;
          if (docs.isEmpty) return const Vazio('Você ainda não fez orçamentos neste salão.', icone: Icons.request_quote_outlined);
          return ListView(padding: const EdgeInsets.fromLTRB(12, 10, 12, 30), children: [
            for (final d in docs)
              Card(
                child: ListTile(
                  title: Text(listaTextos(d.data()['servicoNomes']).join(' + ')),
                  subtitle: Text('${toDate(d.data()['criadoEm']) == null ? '' : fmtData(toDate(d.data()['criadoEm'])!)} · '
                      '${d.data()['fechado'] == true ? 'fechado' : 'estimado'}${toInt(d.data()['versao']) > 1 ? ' · nova versão do salão' : ''}'),
                  trailing: Column(mainAxisAlignment: MainAxisAlignment.center, crossAxisAlignment: CrossAxisAlignment.end, children: [
                    Text(faixa(toDouble(d.data()['totalMin']), toDouble(d.data()['totalMax'])), style: const TextStyle(fontWeight: FontWeight.w800)),
                    const SizedBox(height: 4),
                    SeloStatus(statusEfetivo(d.data())),
                  ]),
                  onTap: () => Navigator.push(context, MaterialPageRoute(builder: (_) => ResultadoOrcamentoPage(bid: bid, oid: d.id))),
                ),
              ),
          ]);
        },
      ),
    );
  }
}
